#!/usr/bin/env python3
"""Version entière de l'edit E.N.O.S. × ETO : le pilote V4 (7 s, 10 plans) en BOUCLE sur toute la musique,
avec le VHS fort de la V2, plus les scènes demandées par le propriétaire (17 décembre 2026) :

  7,44 s → b2    INTRO : la vraie partie sur l'échiquier ENTIER, en couleur ; le coup brillant pile sur b0
                 (inserts.sc_board), puis noir et blanc, fouet vers la boucle ;
  b2 → E         boucle du pilote (un plan par temps) ;
  E → b26        LETTRES E, N, O, S une par temps (police Anton), puis ENOS entier sur b24 : impact frames,
                 voix « ENOS » et coup de feu (inserts.sc_letters) ;
  b26 → fin      boucle du pilote ; les derniers temps = œil → E.N.O.S. → duo → titre, fermeture papier
                 sur la fin de la musique.

Boucle : chaque temps reçoit le plan suivant du pilote (10 plans qui tournent) ; chaque plan est posé entre
ses deux temps MESURÉS (recalés à ±60 ms sur l'attaque grave) ; s'il doit durer quelques images de plus ou
de moins, les images dupliquées ou retirées sont réparties dans le plan. Les coupes tombent sur les temps.

Source de la boucle = la version PROPRE du pilote + vitesse de chaque image (pilote_V4.json) ; le VHS est
appliqué ici, plus fort quand l'image bouge vite. Les scènes insérées sont rendues ici (flou de mouvement
par sous-images comme le pilote).

  python3 android/tools/edit_duo/v4/version_finale.py --pilote <dossier du pilote> --music <mp3> \
      --beatmap <beatmap.json> --out <mp4> [--gunshot <mp3>] [--preview 30,110,940]
"""
import argparse, json, math, os, subprocess, sys, time
from multiprocessing import Pool

import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "v2"))
sys.path.insert(0, HERE)
import engine as G                                     # noqa: E402
from engine import W, H                                 # noqa: E402
import inserts as I                                     # noqa: E402

cv2.setNumThreads(1)
FPS = 60
START = 7.44                                           # « that was horrible »
GUN_AT = 0.434                                         # attaque du coup de feu dans son fichier (mesurée)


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
    """Pour chaque image de sortie : ("p", image source du pilote) ou ("s", scène, temps musique)."""
    F = [s["debut"] for s in pil["shots"]] + [pil["fermeture"]["image"]]   # 0, 41, ... 372, 412
    N_out = int(math.floor((dur - START) * FPS))
    nb = len(bm["beats"])
    out = [None] * N_out
    segs, cues = [], []
    T = lambda b: snap(bm, b)[0]                         # noqa: E731

    def fill(o0, o1, s0, s1, label):
        o1 = min(o1, N_out)
        if o1 <= o0:
            return
        n_out, n_src = o1 - o0, s1 - s0
        for k in range(n_out):
            out[o0 + k] = ("p", s0 + min(n_src - 1, int(k * n_src / n_out)))
        segs.append(dict(out=[o0, o1], src=[s0, s1], plan=label, ecart_images=n_out - n_src))

    def scene(o0, o1, name):
        for o in range(o0, min(o1, N_out)):
            out[o] = ("s", name, START + o / FPS)
        segs.append(dict(out=[o0, o1], scene=name))

    def cue(b, kind="coupe"):
        t, band = snap(bm, b)
        cues.append(dict(beat=b, t=round(t, 4), band=band, frame=fr(t), err_ms=round((fr(t) / FPS - (t - START)) * 1000, 2), kind=kind))

    def loop(b_from, b_to, t_end=None, phase=0):
        """Temps b_from .. b_to-1 : un plan du pilote par temps ; le dernier s'arrête à t_end s'il est donné."""
        for i, b in enumerate(range(b_from, b_to)):
            j = (phase + i) % 10
            o0 = fr(T(b))
            o1 = fr(t_end) if (t_end is not None and b == b_to - 1) else fr(T(b + 1))
            fill(o0, o1, F[j], F[j + 1] if j < 9 else F[10], f"{j + 1:02d}")
            cue(b)

    # 1. intro : la partie, le coup brillant sur b0
    scene(0, fr(T(2)), "board")
    cue(0, "coup brillant")
    cue(1, "noir et blanc")
    # 2. boucle jusqu'à la première lettre
    loop(2, 20, t_end=I.LET_T[0])
    # 3. lettres E N O S, puis ENOS sur b24
    scene(fr(I.LET_T[0]), fr(T(26)), "letters")
    for k, t in enumerate(I.LET_T):
        cues.append(dict(beat=20 + k, t=t, band="attaque", frame=fr(t), err_ms=round((fr(t) / FPS - (t - START)) * 1000, 2), kind="lettre " + "ENOS"[k]))
    cue(24, "ENOS + impact + coup de feu")
    # 4. boucle jusqu'à la fin, puis la sortie
    last = nb - 1                                      # dernier temps mesuré
    tail0 = last - 4                                   # œil, E.N.O.S., duo, puis le titre jusqu'à la fin
    loop(26, tail0)
    for k, j in enumerate((0, 1, 8)):
        b = tail0 + k
        fill(fr(T(b)), fr(T(b + 1)), F[j], F[j + 1], f"{j + 1:02d} (fin)")
        cue(b)
    close0 = F[10] - 9
    fill(fr(T(tail0 + 3)), N_out - (420 - close0), F[9], close0, "10 (titre final)")
    fill(N_out - (420 - close0), N_out, close0, 420, "10 (fermeture)")
    cue(tail0 + 3)
    for i in range(N_out):
        if out[i] is None:
            out[i] = out[i - 1] if i else ("p", 0)
    times = dict(b0=T(0), b1=T(1), b2=T(2), H24=T(24), b26=T(26))
    return out, segs, cues, times


SRC = None
STAT = None
TIMES = None


def _init(memmap_path, stats, times):
    global SRC, STAT, TIMES
    for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ[k] = "1"
    SRC = np.memmap(memmap_path, np.uint8, "r", shape=(420, H, W, 3)) if memmap_path else None
    STAT = stats
    TIMES = times


def draw_scene(name, tm, flat=False):
    ctx = G.Ctx(tm, False)
    ctx.layers = []
    ctx.fill((6, 6, 6))
    if name == "board":
        I.sc_board(ctx, tm, TIMES["b0"], TIMES["b1"], TIMES["b2"])
    else:
        I.sc_letters(ctx, tm, TIMES["H24"], TIMES["b26"], flat)
    return ctx


def dry_scene(name, tm):
    ctx = G.Ctx(tm, True)
    ctx.layers = []
    if name == "board":
        I.sc_board(ctx, tm, TIMES["b0"], TIMES["b1"], TIMES["b2"])
    else:
        I.sc_letters(ctx, tm, TIMES["H24"], TIMES["b26"])
    return ctx


def scene_bounds(name):
    """Bornes de flou : jamais d'échantillon d'un autre « plan » (coup brillant, chaque lettre, le mot)."""
    if name == "board":
        cuts = [START, TIMES["b0"], TIMES["b2"]]
    else:
        cuts = [I.LET_T[0], I.LET_T[1] - 0.16, I.LET_T[2] - 0.16, I.LET_T[3] - 0.16, TIMES["H24"], TIMES["b26"]]
    return cuts


def render_scene(o, name, tm):
    e = 270 / 360.0 / FPS
    cuts = scene_bounds(name)
    lo = max([c for c in cuts if c <= tm] or [cuts[0]])
    hi = min([c for c in cuts if c > tm] or [cuts[-1]])
    ta, tb = max(lo, tm - e / 2), min(hi - 1e-4, tm + e / 2)
    m = G.motion(dry_scene(name, ta).track, dry_scene(name, tb).track)
    P = dict(dry_scene(name, tm).post)
    # impact frames : les 3 images à partir de l'image la plus proche du temps 24
    if name == "letters":
        k = math.floor((tm - TIMES["H24"]) * FPS + 0.5)
        if 0 <= k < 3:
            mask = draw_scene(name, max(tm, TIMES["H24"]), flat=True).canvas
            img = I.impact_frame(k, mask)
            return G.post(img, o / FPS, o, dict(vhs=0.0, grain=0.4, contrast=1.0)).tobytes()
    n = 1 if m < 1.5 else int(min(16, max(4, math.ceil(m / 3.0))))
    if n > 1 and m > 24:
        n = max(n, 8)
    if n == 1:
        img = draw_scene(name, tm).canvas
    else:
        acc = None
        for i in range(n):
            ts = ta + (i + 0.5) / n * (tb - ta)
            c = G.to_lin(draw_scene(name, ts).canvas)
            acc = c if acc is None else acc + c
        img = G.from_lin(acc / n)
    P.pop("crt", None)
    P.setdefault("vhs", 1.0)
    P.setdefault("bw", 1.0)
    P["speed"] = min(1.0, m / 90.0)
    P["contrast"] = 1.18
    return G.post(img, o / FPS, o, P).tobytes()


def job(arg):
    o, what = arg
    if what[0] == "s":
        return render_scene(o, what[1], what[2])
    s = what[1]
    img = SRC[s].astype(np.float32) / 255
    st = STAT[s]
    sp = max(st["speed"], 0.55 * st["trans"])
    return G.post(img, o / FPS, o, dict(vhs=1.0, speed=sp, contrast=1.0, grain=1.0)).tobytes()


def audio(a, wav, n_frames, times):
    """Musique depuis 7,44 s + voix E N O S (une par lettre) + « ENOS » et coup de feu sur le temps 24 ;
    musique baissée pendant les lettres (comme la V2)."""
    V = os.path.join(G.ART, "voice")
    H24 = times["H24"]
    ev = [(t - I.VOICE_ATTACK[c], os.path.join(V, f"{c}_monstre.wav"), 2.6) for t, c in zip(I.LET_T, "ENOS")]
    ev.append((H24 - I.VOICE_ATTACK["ENOS"], os.path.join(V, "ENOS_monstre.wav"), 2.8))
    if a.gunshot and os.path.exists(a.gunshot):
        ev.append((H24 - GUN_AT, a.gunshot, 1.1))
    dur = n_frames / FPS
    duck = f"between(t,{I.LET_T[0] - START - 0.02:.3f},{H24 - START:.3f})"
    inputs = ["-ss", f"{START}", "-t", f"{dur + 0.05:.4f}", "-i", a.music]
    fc = [f"[0:a]aformat=sample_rates=48000:channel_layouts=stereo,afade=t=in:d=0.04,volume='if({duck},0.42,1)':eval=frame[m]"]
    mix = ["[m]"]
    for i, (t, f, vol) in enumerate(ev, 1):
        inputs += ["-i", f]
        ms = int(round((t - START) * 1000))
        fc.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[v{i}]")
        mix.append(f"[v{i}]")
    fc.append("".join(mix) + f"amix=inputs={len(mix)}:normalize=0,alimiter=limit=0.95,atrim=0:{dur:.4f}[out]")
    subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(fc), "-map", "[out]", "-ar", "48000",
                    "-c:a", "pcm_s16le", wav], check=True)
    return [dict(t=round(t, 4), fichier=os.path.basename(f), gain=g) for t, f, g in ev]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--pilote", required=True, help="dossier du rendu du pilote (pilote_V4_propre.mp4 + pilote_V4.json)")
    p.add_argument("--music", required=True)
    p.add_argument("--beatmap", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--gunshot", default="", help="coup de feu (son perso, hors dépôt)")
    p.add_argument("--preview", default="", help="numéros d'image de sortie : JPEG seulement (scènes insérées)")
    p.add_argument("--jobs", type=int, default=os.cpu_count() or 2)
    p.add_argument("--bitrate", default="8M")
    a = p.parse_args()
    t0 = time.time()
    pil = json.load(open(os.path.join(a.pilote, "pilote_V4.json")))
    bm = json.load(open(a.beatmap))
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.music],
                               capture_output=True, text=True).stdout)
    out, segs, cues, times = plan(pil, bm, dur)
    stats = [dict(speed=s["speed"], trans=s["trans"]) for s in pil["frames"]]
    if a.preview:
        _init(None, stats, times)
        for s in a.preview.split(","):
            o = int(s)
            w = out[o]
            if w[0] != "s":
                print(o, "image du pilote", w[1])
                continue
            im = np.frombuffer(render_scene(o, w[1], w[2]), np.uint8).reshape(H, W, 3)
            cv2.imwrite(os.path.splitext(a.out)[0] + f"_{o:05d}.jpg", cv2.cvtColor(im, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
            print(o, w[1], round(w[2], 3))
        return
    base = os.path.splitext(a.out)[0]
    mm = base + ".src.u8"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(a.pilote, "pilote_V4_propre.mp4"), "-f", "rawvideo",
                          "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    assert len(raw) == 420 * H * W * 3, len(raw)
    with open(mm, "wb") as f:
        f.write(raw)
    del raw
    wav = base + ".wav"
    voices = audio(a, wav, len(out), times)
    master = base + ".master.mp4"
    ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                           "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p",
                           "-r", str(FPS), "-fps_mode", "cfr", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
                           "-movflags", "+faststart", master], stdin=subprocess.PIPE)
    with Pool(a.jobs, initializer=_init, initargs=(mm, stats, times)) as pool:
        for i, buf in enumerate(pool.imap(job, list(enumerate(out)), chunksize=2)):
            ff.stdin.write(buf)
            if i % 600 == 0:
                print(f"{i}/{len(out)} {time.time() - t0:.0f}s", flush=True)
    ff.stdin.close()
    ff.wait()
    os.remove(wav)
    os.remove(mm)
    # fichier à envoyer : deux passes au débit visé (le grain VHS gonfle énormément le fichier en qualité constante)
    log = base + ".2pass"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", master, "-c:v", "libx264", "-preset", "medium", "-b:v", a.bitrate,
                    "-pass", "1", "-passlogfile", log, "-an", "-f", "null", "/dev/null"], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", master, "-c:v", "libx264", "-preset", "medium", "-b:v", a.bitrate,
                    "-maxrate", "12M", "-bufsize", "16M", "-pass", "2", "-passlogfile", log, "-pix_fmt", "yuv420p",
                    "-c:a", "copy", "-movflags", "+faststart", a.out], check=True)
    for f in os.listdir(os.path.dirname(os.path.abspath(a.out))):
        if f.startswith(os.path.basename(log)):
            os.remove(os.path.join(os.path.dirname(os.path.abspath(a.out)), f))
    errs = [abs(c["err_ms"]) for c in cues]
    rep = dict(frames=len(out), seconds_video=round(len(out) / FPS, 3), music_from=START, cues=len(cues),
               err_ms_max=max(errs), err_ms_mean=round(sum(errs) / len(errs), 2),
               plans_retouches=sum(1 for s in segs if s.get("ecart_images")),
               ecart_max_images=max(abs(s.get("ecart_images", 0)) for s in segs if "plan" in s and "titre" not in s["plan"]),
               render_s=round(time.time() - t0, 1))
    json.dump(dict(rapport=rep, temps=times, voix=voices, cues=cues, segments=segs), open(base + ".json", "w"), ensure_ascii=False, indent=1)
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
