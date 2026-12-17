#!/usr/bin/env python3
"""Carte des temps mesurée sur la musique source (V2 de l'edit E.N.O.S. × ETO).

    python3 android/tools/edit_duo/v2/beatmap.py MUSIQUE.mp3 OUT/beatmap.json [--start 7.44]

Méthode : décodage 48 kHz mono, STFT (fenêtre 2048, pas 240 = 5 ms), flux spectral positif
par bandes 35–160 Hz (basses / kick), 160–1800 Hz (médium : clap, synthé), 1800–8500 Hz (aigus).
Pics = maxima locaux au-dessus d'un seuil adaptatif (médiane glissante + k × MAD).
Grille : période et phase ajustées par moindres carrés sur les pics de basses forts, puis chaque
temps de la grille est REMPLACÉ par le pic mesuré le plus proche (±30 ms) quand il existe.
Sections : énergie par mesure de 4 temps et part des basses / aigus (cassures passe-bas, passages
sans basses, drops). Aucune écoute : tout vient du signal (limite signalée dans le JSON).
"""
import json, subprocess, sys, argparse
import numpy as np

SR, WIN, HOP = 48000, 2048, 240
BANDS = {"low": (35, 160), "mid": (160, 1800), "high": (1800, 8500)}


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def flux(x):
    n = 1 + (len(x) - WIN) // HOP
    win = np.hanning(WIN).astype(np.float32)
    f = np.fft.rfftfreq(WIN, 1 / SR)
    out = {k: np.zeros(n, np.float32) for k in BANDS}
    rms = {k: np.zeros(n, np.float32) for k in BANDS}
    prev = None
    for s in range(0, n, 2048):                       # par blocs (mémoire)
        idx = np.arange(s, min(n, s + 2048))
        fr = np.stack([x[i * HOP:i * HOP + WIN] for i in idx]) * win
        S = np.abs(np.fft.rfft(fr, axis=1))
        L = np.log1p(S * 10)
        d = np.diff(np.vstack([L[:1] if prev is None else prev[None], L]), axis=0)
        prev = L[-1]
        for k, (a, b) in BANDS.items():
            m = (f >= a) & (f < b)
            out[k][idx] = np.maximum(d[:, m], 0).sum(1)
            rms[k][idx] = np.sqrt((S[:, m] ** 2).mean(1))
    t = (np.arange(n) * HOP + WIN / 2) / SR
    return t, out, rms


def peaks(t, e, k=3.5, gap=0.07):
    med = np.convolve(e, np.ones(201) / 201, mode="same")
    mad = np.convolve(np.abs(e - med), np.ones(201) / 201, mode="same") + 1e-6
    th = med + k * mad
    cand = np.where((e > th) & (e >= np.roll(e, 1)) & (e >= np.roll(e, -1)))[0]
    res = []
    for i in cand:
        if res and t[i] - t[res[-1]] < gap:
            if e[i] > e[res[-1]]:
                res[-1] = i
            continue
        res.append(i)
    res = np.array(res, int)
    s = e[res] / (e[res].max() + 1e-9)
    return t[res], s


def fit_grid(tp, sp, B0=0.6877, t_ref=9.2):
    """Période et phase par moindres carrés sur les pics de basses forts proches de la grille."""
    strong = tp[sp > 0.25]
    B, ph = B0, t_ref
    for _ in range(4):
        n = np.round((strong - ph) / B)
        d = strong - (ph + n * B)
        ok = np.abs(d) < 0.04
        A = np.vstack([np.ones(ok.sum()), n[ok]]).T
        ph, B = np.linalg.lstsq(A, strong[ok], rcond=None)[0]
    n = np.round((strong - ph) / B)
    res = strong - (ph + n * B)
    ok = np.abs(res) < 0.04
    return float(B), float(ph), float(np.sqrt((res[ok] ** 2).mean())), int(ok.sum())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("music"); ap.add_argument("out"); ap.add_argument("--start", type=float, default=7.44)
    a = ap.parse_args()
    x = decode(a.music)
    dur = len(x) / SR
    t, fl, rms = flux(x)
    ons = {k: peaks(t, fl[k]) for k in BANDS}
    lowt, lows = ons["low"]
    B, ph, rmse, used = fit_grid(lowt, lows)
    # premier temps de la musique pleine (avant : intro parlée)
    k0 = int(np.ceil((9.0 - ph) / B))
    beats = []
    k = k0
    while ph + k * B < dur - 0.2:
        g = ph + k * B
        j = np.argmin(np.abs(lowt - g)) if len(lowt) else None
        meas = j is not None and abs(lowt[j] - g) <= 0.02 and lows[j] >= 0.15
        tt = float(lowt[j]) if meas else float(g)
        beats.append({"i": k - k0, "t": round(tt, 4), "grid": round(float(g), 4), "measured": bool(meas),
                      "err_ms": round((tt - g) * 1000, 1), "strength": round(float(lows[j]), 3) if meas else 0.0})
        k += 1
    # sections par mesure (4 temps)
    sec = []
    for b0 in range(0, len(beats) - 4, 4):
        ta, tb = beats[b0]["grid"], beats[b0 + 4]["grid"]
        m = (t >= ta) & (t < tb)
        lo, mi, hi = (float(rms[k][m].mean()) for k in ("low", "mid", "high"))
        tot = lo + mi + hi + 1e-9
        sec.append({"beat": b0, "t": round(ta, 3), "low": round(float(lo / tot), 3), "high": round(float(hi / tot), 3),
                    "rms_db": round(float(20 * np.log10(np.sqrt((x[int(ta * SR):int(tb * SR)] ** 2).mean()) + 1e-9)), 1)})
    mh = float(np.median([s["high"] for s in sec])); ml = float(np.median([s["low"] for s in sec]))
    for s in sec:                                     # seuils relatifs au morceau
        s["kind"] = ("cassure_passe_bas" if s["high"] < 0.25 * mh else "sans_basses" if s["low"] < 0.6 * ml
                     else "creux" if s["high"] < 0.8 * mh or s["rms_db"] < -7.5 else "plein")
    def classify(band):
        tt, ss = ons[band]
        return [[round(float(a), 4), round(float(b), 3)] for a, b in zip(tt, ss) if a >= a_start]
    a_start = a.start
    out = {
        "source": {"file": a.music.split("/")[-1], "sr": SR, "duration_s": round(dur, 4), "samples": int(len(x))},
        "method": {"stft_win": WIN, "hop_samples": HOP, "hop_ms": HOP / SR * 1000, "bands_hz": BANDS,
                   "limitation": "analyse de signal uniquement, aucune écoute perceptive possible ; valider à l'oreille"},
        "edit_start_s": a.start,
        "intro_vocal": {"text": "that was horrible", "t_est": [a.start, a.start + 0.8],
                        "note": "estimé au spectrogramme ; la voix précédente (Stockfish) est coupée"},
        "grid": {"period_s": round(B, 6), "bpm": round(60 / B, 3), "phase_s": round(ph, 4), "rmse_ms": round(rmse * 1000, 2),
                 "fit_peaks": used, "first_full_beat_k": k0},
        "beats": beats,
        "bars": sec,
        "onsets": {k: classify(k) for k in BANDS},
    }
    json.dump(out, open(a.out, "w"), indent=1, ensure_ascii=False)
    print(f"durée {dur:.3f} s, période {B:.5f} s ({60 / B:.2f} BPM), phase {ph:.4f}, rmse {rmse * 1000:.1f} ms sur {used} pics,"
          f" {sum(b['measured'] for b in beats)}/{len(beats)} temps mesurés")
    for s in sec:
        if s["kind"] != "plein":
            print(" ", s["beat"], s["t"], s["kind"], s["low"], s["high"])


if __name__ == "__main__":
    main()
