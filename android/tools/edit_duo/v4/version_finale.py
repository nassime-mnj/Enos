#!/usr/bin/env python3
"""Version entière de l'edit E.N.O.S. × ETO : le pilote V4 (7 s, 10 plans) en BOUCLE sur toute la musique,
avec le VHS fort de la V2 (demande du propriétaire, 17 décembre 2026 : « garde ce mp4 de 7 s, loop le avec
un filtre VHS »).

Le pilote ne peut pas être bouclé tel quel : 10 temps de la musique ne durent pas exactement 7 s et les temps
mesurés varient de quelques millisecondes. Chaque boucle est donc RECALÉE sur les temps mesurés :
- boucle n = temps b(10n) → b(10n+10) ;
- chaque plan du pilote est posé entre ses deux temps (recalés à ±60 ms sur l'attaque grave) ;
- si un plan doit durer quelques images de plus ou de moins, les images dupliquées ou retirées sont réparties dans le plan.
Les coupes tombent donc toujours sur les temps.

Début à 7,44 s (« that was horrible ») : le gros plan de l'œil au ralenti jusqu'au premier temps.
Fin : les derniers temps reprennent œil → E.N.O.S. → duo → titre, la fermeture papier se pose sur la fin de
la musique.

Source = la version PROPRE du pilote (sans VHS) + vitesse de chaque image (pilote_V4.json) : le VHS est
appliqué ici, plus fort quand l'image bouge vite.

  python3 android/tools/edit_duo/v4/version_finale.py --pilote <dossier du pilote> --music <mp3> \
      --beatmap <beatmap.json> --out <mp4>
"""
import argparse, json, math, os, subprocess, sys, time
from multiprocessing import Pool

import numpy as np
import cv2

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "v2"))
import engine as G                                     # noqa: E402
from engine import W, H                                 # noqa: E402

cv2.setNumThreads(1)
FPS = 60
START = 7.44                                           # « that was horrible »


def snap(bm, b):
    """Temps b recalé : attaque grave la plus forte à ±60 ms, sinon médium, sinon le temps mesuré / la grille."""
    tb = bm["beats"][b]["t"]
    for band in ("low", "mid"):
        c = [(s, t) for t, s in bm["onsets"][band] if abs(t - tb) <= 0.060]
        if c:
            return max(c)[1], band
    return tb, "grille"


def fr(t):
    return int(math.floor((t - START) * FPS + 0.5))


def plan(pil, bm, dur):
    """Liste (image de sortie -> image source du pilote) et la description des boucles."""
    F = [s["debut"] for s in pil["shots"]] + [pil["fermeture"]["image"]]   # 0, 41, ... 372, 412
    N_out = int(math.floor((dur - START) * FPS))
    nb = len(bm["beats"])
    out = [None] * N_out
    segs = []

    def fill(o0, o1, s0, s1, label):
        """Pose les images source [s0, s1) sur la sortie [o0, o1) (duplications / retraits répartis)."""
        o1 = min(o1, N_out)
        if o1 <= o0:
            return
        n_out, n_src = o1 - o0, s1 - s0
        for k in range(n_out):
            out[o0 + k] = s0 + min(n_src - 1, int(k * n_src / n_out))
        segs.append(dict(out=[o0, o1], src=[s0, s1], plan=label, ecart_images=n_out - n_src))

    # intro : l'œil au ralenti jusqu'au premier temps
    b0 = fr(snap(bm, 0)[0])
    fill(0, b0, 0, F[1], "01 ralenti (intro)")
    cues = []
    n = 0
    while 10 * n + 10 < nb:                            # boucles complètes : b(10n) -> b(10n+10)
        ts = [snap(bm, 10 * n + k) for k in range(11)]
        fo = [fr(t) for t, _ in ts]
        for k in range(10):
            s1 = F[k + 1] if k < 9 else F[10]          # le plan 10 s'arrête là où la fermeture se pose
            fill(fo[k], fo[k + 1], F[k], s1, f"{k + 1:02d}")
        cues += [dict(beat=10 * n + k, t=round(t, 4), band=band, frame=fo[k], err_ms=round((fo[k] / FPS - (t - START)) * 1000, 2))
                 for k, (t, band) in enumerate(ts[:10])]
        n += 1
    # fin : œil -> E.N.O.S. -> duo -> titre, fermeture sur la fin de la musique
    bs = 10 * n
    ts = [snap(bm, b) for b in range(bs, nb)]
    fo = [fr(t) for t, _ in ts]
    tail = [(0, F[1]), (F[1], F[2]), (F[8], F[9])]
    for k, (s0, s1) in enumerate(tail[:max(0, len(fo) - 1)]):
        fill(fo[k], fo[k + 1], s0, s1, ["01", "02", "09"][k] + " (fin)")
    k = min(len(tail), len(fo) - 1)
    close0 = F[10] - 9                                 # début de la fermeture papier dans le pilote
    fill(fo[k], N_out - (420 - close0), F[9], close0, "10 (titre final)")
    fill(N_out - (420 - close0), N_out, close0, 420, "10 (fermeture)")
    cues += [dict(beat=bs + i, t=round(t, 4), band=band, frame=fo[i], err_ms=round((fo[i] / FPS - (t - START)) * 1000, 2))
             for i, (t, band) in enumerate(ts)]
    for i in range(N_out):                             # sécurité : aucun trou
        if out[i] is None:
            out[i] = out[i - 1] if i else 0
    return out, segs, cues, n


SRC = None
STAT = None


def _init(memmap_path, stats):
    global SRC, STAT
    for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ[k] = "1"
    SRC = np.memmap(memmap_path, np.uint8, "r", shape=(420, H, W, 3))
    STAT = stats


def vhs(job):
    o, s = job
    img = SRC[s].astype(np.float32) / 255
    st = STAT[s]
    sp = max(st["speed"], 0.55 * st["trans"])
    P = dict(vhs=1.0, speed=sp, contrast=1.0, grain=1.0)
    return G.post(img, o / FPS, o, P).tobytes()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--pilote", required=True, help="dossier du rendu du pilote (pilote_V4_propre.mp4 + pilote_V4.json)")
    p.add_argument("--music", required=True)
    p.add_argument("--beatmap", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--jobs", type=int, default=os.cpu_count() or 2)
    p.add_argument("--crf", type=int, default=18)
    a = p.parse_args()
    t0 = time.time()
    pil = json.load(open(os.path.join(a.pilote, "pilote_V4.json")))
    bm = json.load(open(a.beatmap))
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.music],
                               capture_output=True, text=True).stdout)
    out, segs, cues, loops = plan(pil, bm, dur)
    # images de la version propre du pilote -> fichier projeté en mémoire (partagé par les processus)
    mm = os.path.splitext(a.out)[0] + ".src.u8"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(a.pilote, "pilote_V4_propre.mp4"), "-f", "rawvideo",
                          "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    assert len(raw) == 420 * H * W * 3, len(raw)
    with open(mm, "wb") as f:
        f.write(raw)
    del raw
    stats = [dict(speed=s["speed"], trans=s["trans"]) for s in pil["frames"]]
    wav = os.path.splitext(a.out)[0] + ".wav"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{START}", "-t", f"{len(out) / FPS:.4f}", "-i", a.music,
                    "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", wav], check=True)
    ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                           "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", str(a.crf), "-pix_fmt", "yuv420p",
                           "-r", str(FPS), "-fps_mode", "cfr", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
                           "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    with Pool(a.jobs, initializer=_init, initargs=(mm, stats)) as pool:
        for i, buf in enumerate(pool.imap(vhs, list(enumerate(out)), chunksize=4)):
            ff.stdin.write(buf)
            if i % 600 == 0:
                print(f"{i}/{len(out)} {time.time() - t0:.0f}s", flush=True)
    ff.stdin.close()
    ff.wait()
    os.remove(wav)
    os.remove(mm)
    errs = [abs(c["err_ms"]) for c in cues]
    rep = dict(frames=len(out), seconds_video=round(len(out) / FPS, 3), music_from=START, loops=loops, cues=len(cues),
               err_ms_max=max(errs), err_ms_mean=round(sum(errs) / len(errs), 2),
               plans_retouches=sum(1 for s in segs if s["ecart_images"]), ecart_max_images=max(abs(s["ecart_images"]) for s in segs[1:]),
               render_s=round(time.time() - t0, 1))
    json.dump(dict(rapport=rep, cues=cues, segments=segs), open(os.path.splitext(a.out)[0] + ".json", "w"), ensure_ascii=False, indent=1)
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
