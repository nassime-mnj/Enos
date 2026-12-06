"""Voix d'ETO PRÉENREGISTRÉE pour les cours vidéo « Exam de C » (static/academy/cours_data.js, champ « say » de chaque scène).

COÛTE DES CARACTÈRES ELEVENLABS : rien sans l'accord du propriétaire, toujours --dry d'abord.
  python android/tools/gen_cours_voice.py --dry                 scènes à enregistrer, caractères, reste du forfait
  python android/tools/gen_cours_voice.py                       enregistre les scènes manquantes, relit chacune par transcription
  python android/tools/gen_cours_voice.py --only <clé> --force  refait une scène (clé = empreinte du texte dit)
  python android/tools/gen_cours_voice.py --check               relit toutes les scènes enregistrées (transcription, gratuit en caractères)
Sortie : static/academy/voice/<clé>.js (mp3 en base64, chargé à la demande : fetch interdit par la CSP) + static/academy/voice/index.js
(texte dit -> clé, lu par cours.js). Une scène dont le « say » change n'a plus de voix : relancer ce script. Puis : python sync_academy.py
Voix « ETO » (UsaVnQZDm0zYZ33vl5mE), Eleven v4, français, mêmes réglages que la génération sur le téléphone (js/m_academy.js)."""
import argparse, base64, hashlib, json, os, re, subprocess, sys, unicodedata, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(ROOT, "static", "academy")
OUT = os.path.join(SRC, "voice")
API = "https://api.elevenlabs.io"
KEY = os.environ.get("ELEVENLABS_API_KEY", "proxy")          # injectée par le proxy de l'environnement cloud
VOICE = "UsaVnQZDm0zYZ33vl5mE"


def scenes():
    js = ("global.window = {}; require(%s); const o = []; window.ACAD_COURS.forEach((l) => l.scenes.forEach((s, i) => o.push([l.id + '#' + (i + 1), s.say])));"
          "process.stdout.write(JSON.stringify(o));") % json.dumps(os.path.join(SRC, "cours_data.js"))
    return json.loads(subprocess.check_output(["node", "-e", js]))


key = lambda t: hashlib.sha1(t.encode("utf-8")).hexdigest()[:10]


def call(path, body):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode("utf-8"), headers={"xi-api-key": KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def stt(mp3):
    b = "----enos"
    body = (("--%s\r\nContent-Disposition: form-data; name=\"model_id\"\r\n\r\nscribe_v1\r\n--%s\r\nContent-Disposition: form-data; name=\"language_code\"\r\n\r\nfr\r\n"
             "--%s\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.mp3\"\r\nContent-Type: audio/mpeg\r\n\r\n") % (b, b, b)).encode() + mp3 + ("\r\n--%s--\r\n" % b).encode()
    req = urllib.request.Request(API + "/v1/speech-to-text", data=body, headers={"xi-api-key": KEY, "Content-Type": "multipart/form-data; boundary=" + b})
    return json.loads(urllib.request.urlopen(req, timeout=180).read()).get("text", "")


def words(s):
    s = unicodedata.normalize("NFKD", re.sub(r"\[[^\]]*\]", "", s)).encode("ascii", "ignore").decode().lower()
    return re.findall(r"[a-z0-9]+", s)


def score(heard, said):
    """part des mots du texte retrouvés dans l'ordre (plus longue sous-suite commune)"""
    a, b = words(said), words(heard)
    if not a: return 1.0
    prev = [0] * (len(b) + 1)
    for x in a:
        cur = [0]
        for j, y in enumerate(b): cur.append(prev[j] + 1 if x == y else max(prev[j + 1], cur[j]))
        prev = cur
    return prev[-1] / len(a)


def path(k): return os.path.join(OUT, k + ".js")


def mp3_of(k):
    t = open(path(k), encoding="utf-8").read()
    return base64.b64decode(t[t.index('"', t.index("] =")) + 1:t.rindex('"')])


def write(k, mp3):
    os.makedirs(OUT, exist_ok=True)
    open(path(k), "w", encoding="utf-8").write('"use strict";\n(window.ACAD_VOICE = window.ACAD_VOICE || {})["%s"] = "%s";\n' % (k, base64.b64encode(mp3).decode()))


def index(S):
    idx = {say: key(say) for _, say in S if os.path.exists(path(key(say)))}
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, "index.js"), "w", encoding="utf-8").write(
        '"use strict";\n// GÉNÉRÉ par android/tools/gen_cours_voice.py : texte dit par ETO -> voix préenregistrée (voice/<clé>.js)\n'
        "window.ACAD_VOICE_IDX = " + json.dumps(idx, ensure_ascii=False, indent=0) + ";\n")
    keep = set(idx.values()) | {"index"}
    for n in os.listdir(OUT):
        if n.endswith(".js") and n[:-3] not in keep: os.remove(os.path.join(OUT, n)); print("supprimé (texte changé) :", n)
    print("%d/%d scènes ont leur voix -> static/academy/voice/index.js ; relancer python sync_academy.py" % (len(idx), len(S)))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry", action="store_true"); ap.add_argument("--check", action="store_true")
    ap.add_argument("--only", action="append", default=[]); ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    S = scenes()
    todo = [(w, s) for w, s in S if (not a.only or key(s) in a.only or w in a.only) and (a.force or not os.path.exists(path(key(s))))]
    if a.check:
        bad = []
        for w, s in S:
            if not os.path.exists(path(key(s))): continue
            h = stt(mp3_of(key(s))); sc = score(h, s)
            if sc < 0.9: bad.append(key(s))
            print("%s %-14s %s %3d %%  entendu : %s" % ("OK  " if sc >= 0.9 else "ÉCART", w, key(s), sc * 100, h[:160]))
        print("%d écart(s) : %s" % (len(bad), bad)); return
    n = sum(len(s) for _, s in todo)
    print("%d scène(s) à enregistrer, %d caractères" % (len(todo), n))
    if a.dry:
        try:
            req = urllib.request.Request(API + "/v1/user/subscription", headers={"xi-api-key": KEY})
            d = json.loads(urllib.request.urlopen(req, timeout=60).read()); print("reste du forfait : %d" % (d["character_limit"] - d["character_count"]))
        except Exception as e: print("forfait illisible :", e)
        return
    bad = []
    for w, s in todo:
        mp3 = call("/v1/text-to-speech/%s?output_format=mp3_44100_64" % VOICE,
                   {"text": s, "model_id": "eleven_v4", "language_code": "fr", "voice_settings": {"stability": 0.5, "similarity_boost": 0.8}})
        write(key(s), mp3)
        try: h = stt(mp3); sc = score(h, s)
        except Exception as e: h, sc = "(transcription impossible : %s)" % e, 0
        if sc < 0.9: bad.append(key(s))
        print("%s %-14s %s %6d o %3d %%  %s" % ("OK  " if sc >= 0.9 else "ÉCART", w, key(s), len(mp3), sc * 100, h[:120]), flush=True)
    index(S)
    print("%d caractères dépensés ; %d écart(s) à réécouter ou refaire (--only <clé> --force) : %s" % (n, len(bad), bad))


if __name__ == "__main__":
    main()
