#!/usr/bin/env python3
"""Mesures de l'edit V2 : synchronisation image / son des impacts et manifeste des calques.

    python3 audit_v2.py sync VIDEO.mp4 beatmap.json timeline.json OUT.json [--start 7.44]
    python3 audit_v2.py manifest beatmap.json OUT.json

« sync » : pour chaque impact, tAudio = attaque grave détectée la plus proche (beatmap, bande 35-160 Hz),
tVisual = image où le changement visuel est maximal (différence d'images MESURÉE sur la vidéo rendue,
fenêtre ±12 images autour du temps prévu). Delta en images à la cadence de la vidéo.
"""
import json, math, subprocess, sys, os
import numpy as np


def frames(video, t0, t1, w=135, h=240):
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{max(0, t0)}", "-t", f"{t1 - t0}", "-i", video, "-vf", f"scale={w}:{h},format=gray", "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32)


def fps_of(video):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", video], capture_output=True, text=True).stdout.strip()
    a, b = r.split("/")
    return float(a) / float(b)


def sync(video, bm, tl, out, start):
    bm, tl = json.load(open(bm)), json.load(open(tl))
    fps = fps_of(video)
    low = [t for t, s in bm["onsets"]["low"]]
    hits = [s for s in tl["shots"] if s["hit"]]
    vid_from = tl.get("render_from", start)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video], capture_output=True, text=True).stdout)
    rows = []
    for s in hits:
        H = s["hit"]
        tv = H - vid_from                              # temps prévu dans la vidéo
        if tv < 0.3 or tv > dur - 0.3:
            continue
        cand = [x for x in low if abs(x - H) <= 0.10]
        a = min(cand, key=lambda x: abs(x - H)) if cand else None
        n0 = int(round(tv * fps)) - 6                   # fenêtre de ±6 images, alignée sur la grille des images
        F = frames(video, n0 / fps, (n0 + 13) / fps)
        d = np.abs(np.diff(F, axis=0)).mean((1, 2))
        i = int(np.argmax(d)) + 1                       # image qui arrive après le plus grand changement
        t_vis = (n0 + i) / fps + vid_from
        ref = a if a is not None else H
        rows.append(dict(shot=s["i"], kind=s["kind"], planned=round(H, 4), source=s.get("hit_source"),
                         tAudio=(round(a, 4) if a is not None else None), tVisual=round(t_vis, 4),
                         delta_frames=round((t_vis - ref) * fps, 2), change=round(float(d.max()), 1)))
    ok = sum(1 for r in rows if r["tAudio"] is not None and abs(r["delta_frames"]) <= 1.0)
    json.dump(dict(fps=fps, impacts=rows, within_1_frame=ok, total=len(rows)), open(out, "w"), indent=1, ensure_ascii=False)
    for r in rows:
        print(r)
    print(f"{ok}/{len(rows)} à ±1 image")


def manifest(bm, out):
    sys.path.insert(0, os.path.dirname(__file__))
    import edit_v2 as V, engine as G
    V.load_beatmap(bm)
    roles = {
        "A01": ("ETO plein pied", ["figure eto", "crown (rappel)"]), "A02": ("E.N.O.S. plein pied", ["corridor", "figure enos", "crown"]),
        "A03": ("ETO dans un téléviseur (écran intact)", ["hands : TV intacte, source des éclats Delaunay"]),
        "A04": ("arche de téléviseurs", ["arch : 17 écrans séparés (Voronoï autour des yeux), portail", "final"]),
        "A05": ("porte lumineuse", ["door", "fond crown"]), "A06": ("macro de l'œil", ["eye : fond + iris séparé", "letters : tunnel"]),
        "A07": ("macro de l'écran d'ETO", ["portail", "eto_signal"]), "A08": ("dos à dos", ["duo : 2 calques séparés"]),
        "A09": ("mains", ["hands : 2 calques séparés"]), "A10": ("couloir de serveurs", ["fonds"]), "A11": ("sol en damier", ["fonds, raccord planètes"]),
        "A12": ("lettres E N O S", ["letters : 4 masses séparées"]), "A13": ("planètes", ["planets : 2 calques séparés"]),
        "A14": ("roi monolithe", ["king"]), "A15": ("TV brisée", ["hands : corps + éclats dessinés"]), "A16": ("couronne câblée", ["crown"]),
        "A17": ("foule de téléviseurs", ["crowd : 3 rangées en parallaxe", "fonds"]), "A18": ("textures", ["non utilisée en V2 (grain procédural)"]),
    }
    items = []
    for k, (desc, use) in roles.items():
        a = G.asset(k)
        lst, _ = G.comps(k)
        items.append(dict(id=k, description=desc, size=[a.shape[1], a.shape[0]], alpha=bool((a[..., 3] < 250).any()),
                          components=[dict(bbox=list(map(int, c[:4])), px=int(c[4])) for c in lst[:8]], used_by=use))
    tvs = V.arch_tvs()
    layers = {n: list(V.L(n).shape[1::-1]) for n in ["enos", "eto", "duo_enos", "duo_eto", "hand_l", "hand_r", "planet_c", "planet_e", "king", "crown", "tv_eto", "tv_broken", "E", "N", "O", "S"]}
    json.dump(dict(assets=items, layers=layers, arch_screens=[dict(eye=[round(q["ex"]), round(q["ey"])], origin=[q["x0"], q["y0"]]) for q in tvs],
                   glass_shards=len(V.glass_shards()), drawn_shards=len(V.shards_broken()),
                   depths={"fond": "0.15-0.4", "décor": "0.5-0.7", "sujet": "1.0", "premier plan": "1.2-1.5", "objectif": "1.75"},
                   anchors={"oeil_rouge_A06": [797, 774], "oeil_A02": [512, 182], "sourire_A01": [510, 181], "impact_ecran_A03": [560, 470]}),
              open(out, "w"), indent=1, ensure_ascii=False)
    print("manifeste", out)


if __name__ == "__main__":
    if sys.argv[1] == "sync":
        st = float(sys.argv[sys.argv.index("--start") + 1]) if "--start" in sys.argv else 7.44
        sync(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], st)
    else:
        manifest(sys.argv[2], sys.argv[3])
