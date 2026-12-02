#!/usr/bin/env python3
"""Enregistre les phrases d'E.N.O.S. (js/review_lines.js) avec sa voix ElevenLabs, SANS JAMAIS régénérer une phrase déjà enregistrée.

Recyclage : le fichier d'une phrase s'appelle sha1(phrase)[:10] (comme les 196 voix existantes) ; s'il existe, la phrase est sautée et ne coûte rien.
Sortie : audio/voice/enos/<nom>.js (mp3 mono 64 kb/s en base64, chargé à la demande : l'application interdit fetch) et js/voice_review_index.js
(phrase -> nom, ajouté à window.ENOS_VOICE.enos).

  python android/tools/gen_enos_voice.py --dry            # compte ce qui serait généré (aucun appel payant)
  python android/tools/gen_enos_voice.py --max-chars 15000

La clé n'est jamais dans ce fichier : variable ELEVEN_KEY, ou « proxy-injected » quand un proxy l'ajoute lui-même à la requête.
NE PAS lancer sans l'accord du propriétaire : chaque caractère généré est décompté de son abonnement."""
import argparse, base64, hashlib, json, os, subprocess, sys, tempfile, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOBILE = os.path.join(ROOT, "assets", "mobile")
VDIR = os.path.join(MOBILE, "audio", "voice", "enos")
API = "https://api.elevenlabs.io"
KEY = os.environ.get("ELEVEN_KEY", "proxy-injected")


def lines():
    """toutes les phrases de review_lines.js, dans l'ordre, sans doublon"""
    js = "const window={};" + open(os.path.join(MOBILE, "js", "review_lines.js"), encoding="utf-8").read() + ";process.stdout.write(JSON.stringify(window.ENOS_REVIEW_LINES));"
    d = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    seen, out = set(), []
    for cat, arr in d.items():
        for t in arr:
            if t not in seen:
                seen.add(t); out.append((cat, t))
    return out


def name_of(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:10]


def call(path, body=None):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode("utf-8"), headers={"xi-api-key": KEY, "Content-Type": "application/json", "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def voice_id(wanted):
    for v in json.loads(call("/v1/voices")).get("voices", []):
        if v.get("name") == wanted:
            return v["voice_id"]
    raise SystemExit("voix « %s » introuvable sur ce compte" % wanted)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="ne rien générer : compter seulement")
    ap.add_argument("--max-chars", type=int, default=15000, help="plafond de caractères générés pendant ce lancement")
    ap.add_argument("--voice", default="ENOS2")
    ap.add_argument("--model", default="eleven_multilingual_v2")
    ap.add_argument("--only", default="", help="catégories à traiter, séparées par des virgules (défaut : toutes)")
    a = ap.parse_args()
    all_lines = [(c, t) for c, t in lines() if not a.only or c in a.only.split(",")]
    todo = [(c, t) for c, t in all_lines if not os.path.exists(os.path.join(VDIR, name_of(t) + ".js"))]
    chars = sum(len(t) for _, t in todo)
    print("%d phrases, %d déjà enregistrées (recyclées), %d à générer = %d caractères" % (len(all_lines), len(all_lines) - len(todo), len(todo), chars))
    if not a.dry and todo:
        sub = json.loads(call("/v1/user/subscription"))
        left = sub["character_limit"] - sub["character_count"]
        print("abonnement : %s, %d caractères restants" % (sub.get("tier"), left))
        if chars > min(left, a.max_chars):
            raise SystemExit("refus : %d caractères demandés, plafond %d (--max-chars) et %d restants" % (chars, a.max_chars, left))
        vid, spent = voice_id(a.voice), 0
        for i, (cat, t) in enumerate(todo):
            mp3 = call("/v1/text-to-speech/%s?output_format=mp3_44100_128" % vid, {"text": t, "model_id": a.model, "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "style": 0.2, "use_speaker_boost": True, "speed": 1.05}})
            with tempfile.TemporaryDirectory() as td:
                src, dst = os.path.join(td, "a.mp3"), os.path.join(td, "b.mp3")
                open(src, "wb").write(mp3)
                # mono 64 kb/s, niveau régulier d'une phrase à l'autre, silences de début et de fin coupés
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-af", "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse,loudnorm=I=-16:TP=-1.5:LRA=11",
                                "-ac", "1", "-ar", "44100", "-b:a", "64k", dst], check=True)
                b64 = base64.b64encode(open(dst, "rb").read()).decode("ascii")
            n = name_of(t)
            open(os.path.join(VDIR, n + ".js"), "w", encoding="ascii").write('(window.ENOS_VB=window.ENOS_VB||{})["%s"]="%s";\n' % (n, b64))
            spent += len(t)
            print("[%3d/%d] %-18s %s  %s" % (i + 1, len(todo), cat, n, t[:60]), flush=True)
        print("généré : %d caractères" % spent)
    # index : toutes les phrases dont le fichier existe
    idx = {t: name_of(t) for _, t in lines() if os.path.exists(os.path.join(VDIR, name_of(t) + ".js"))}
    if not a.dry:
        out = '"use strict";\n// GÉNÉRÉ par android/tools/gen_enos_voice.py — phrases du bilan et des roasts d\'E.N.O.S. (js/review_lines.js) : phrase exacte -> nom du fichier audio.\n'
        out += "Object.assign((window.ENOS_VOICE = window.ENOS_VOICE || { enos: {} }).enos, " + json.dumps(idx, ensure_ascii=False, indent=0) + ");\n"
        open(os.path.join(MOBILE, "js", "voice_review_index.js"), "w", encoding="utf-8").write(out)
        print("index : %d phrases -> js/voice_review_index.js" % len(idx))


if __name__ == "__main__":
    main()
