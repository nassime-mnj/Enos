"""Enregistre les morceaux de phrase du bot « Vinymo & Nasko » (js/duo_lines.js) avec les voix clonées de Vinymo (Leo) et de Nasko, ElevenLabs eleven_v4.

  python android/tools/gen_duo_voice.py --dry            # ce qui manque et le coût (caractères), sans rien générer
  python android/tools/gen_duo_voice.py                  # génère ce qui manque (jamais sans l'accord du propriétaire)
  python android/tools/gen_duo_voice.py --only mv.       # seulement les clés qui commencent ainsi (ex. « mv. », « t_hang », « scene ») ; --voice leo|nasko
  python android/tools/gen_duo_voice.py --redo "texte"   # refait une phrase (les deux voix, ou --voice)

Chaque morceau : audio/voice/duo/<sha1("duo|voix|texte")[:10]>.js (mono 64 kb/s, silences de bord coupés, niveau régulier) ;
index : js/duo_voice.js (window.ENOS_DUO_VOICE = {leo: {texte: nom}, nasko: {...}}). Les textes entre crochets ([laughs]…) sont des indications de jeu :
dites à la voix, retirées de l'écran. La clé ElevenLabs est lue dans ELEVENLABS_API_KEY (ou injectée par le proxy de l'environnement)."""
import argparse, base64, concurrent.futures as cf, hashlib, json, os, re, subprocess, sys, tempfile, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MOBILE = os.path.join(ROOT, "android", "assets", "mobile")
VDIR = os.path.join(MOBILE, "audio", "voice", "duo")
INDEX = os.path.join(MOBILE, "js", "duo_voice.js")
API = "https://api.elevenlabs.io"
KEY = os.environ.get("ELEVENLABS_API_KEY", "proxy")
SETTINGS = {"stability": 0.5, "similarity_boost": 0.85, "style": 0.3, "use_speaker_boost": True}
# cases mal dites à la relecture (« d7 » entendu « 17 ») : la voix lit l'épellation (« dé sept »), l'écran garde « d7 »
PHON = {"leo": "bc7 bd1 be3 bg7 kd1 kd3 kd4 nd1 nd8 pb5 pd1 pd7 pg2 pg7 qb1 qb2 qb6 qb7 qc2 qd1 qd7 qd8 rd1 rd7".split(),
        "nasko": "bd1 be3 kd1 kd3 nd1 pa1 pb5 pd1 pf2 qb6 qb7 qc7 qd1 rd1 rd7".split()}
LET = dict(zip("abcdefgh", ["a", "bé", "cé", "dé", "eu", "èfe", "gé", "ache"]))
NUMW = dict(zip("12345678", ["un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit"]))


def said(v, k, t):
    """texte lu par la voix (épellation des cases pour les coups de PHON)"""
    if k.startswith("mv.") and k[3:] in PHON.get(v, []): return re.sub(r"\b([a-h])([1-8])\b", lambda m: LET[m.group(1)] + " " + NUMW[m.group(2)], t)
    return t


def lines():
    """[(voix, clé, texte)] : tout ce que chaque voix doit dire"""
    js = "const window={};" + open(os.path.join(MOBILE, "js", "duo_lines.js"), encoding="utf-8").read() + \
        ";const D=window.ENOS_DUO_LINES;process.stdout.write(JSON.stringify({x:D.expand(),s:D.SCENES,v:D.VOICES}));"
    d = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    out, seen = [], set()
    def add(v, k, t):
        if t == "{mv}" or (v, t) in seen: return
        seen.add((v, t)); out.append((v, k, t))
    for v, S in d["x"].items():
        for k, arr in S.items():
            if k == "mv":
                for mk, t in arr.items(): add(v, "mv." + mk, t)
            else:
                for t in arr: add(v, k, t)
    for kind, scenes in d["s"].items():
        for sc in scenes:
            for row in sc:
                for t in row[1:]: add(row[0], "scene." + kind, t)
    return out, d["v"]


def name_of(v, t):
    return hashlib.sha1(("duo|" + v + "|" + t).encode("utf-8")).hexdigest()[:10]


def tts(voice_id, text):
    body = {"text": text, "model_id": "eleven_v4", "language_code": "fr", "voice_settings": SETTINGS}
    req = urllib.request.Request(API + "/v1/text-to-speech/%s?output_format=mp3_44100_128" % voice_id, data=json.dumps(body).encode("utf-8"),
                                 headers={"xi-api-key": KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    for k in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r: return r.read()
        except Exception as e:
            if k == 3: raise
            time.sleep(2 + k * 3)


def make(item, vids):
    v, k, t = item
    n = name_of(v, t)
    raw = tts(vids[v], said(v, k, t))
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = os.path.join(tmp, "a.mp3"), os.path.join(tmp, "b.mp3")
        open(src, "wb").write(raw)
        # morceau de phrase : silences de bord coupés court (ils seront enchaînés), niveau régulier
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-af",
                        "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse,loudnorm=I=-16:TP=-1.5:LRA=11",
                        "-ac", "1", "-ar", "44100", "-b:a", "64k", dst], check=True)
        b64 = base64.b64encode(open(dst, "rb").read()).decode("ascii")
    open(os.path.join(VDIR, n + ".js"), "w", encoding="ascii").write('(window.ENOS_VB=window.ENOS_VB||{})["%s"]="%s";\n' % (n, b64))
    return item


def write_index(items):
    idx = {"leo": {}, "nasko": {}}
    for v, k, t in items:
        if os.path.exists(os.path.join(VDIR, name_of(v, t) + ".js")): idx[v][t] = name_of(v, t)
    open(INDEX, "w", encoding="utf-8").write("// GÉNÉRÉ par android/tools/gen_duo_voice.py : morceaux de phrase enregistrés du bot Vinymo & Nasko (texte -> fichier audio/voice/duo/<nom>.js)\n"
                                             "window.ENOS_DUO_VOICE = " + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";\n")
    return sum(len(x) for x in idx.values())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true"); ap.add_argument("--only", default=""); ap.add_argument("--voice", default=""); ap.add_argument("--redo", default="")
    ap.add_argument("--redo-phon", action="store_true", help="refait les coups de PHON")
    ap.add_argument("--jobs", type=int, default=4); ap.add_argument("--max-chars", type=int, default=0)
    a = ap.parse_args()
    os.makedirs(VDIR, exist_ok=True)
    items, vids = lines()
    if a.redo:
        for v, k, t in items:
            if t == a.redo and (not a.voice or v == a.voice):
                p = os.path.join(VDIR, name_of(v, t) + ".js")
                if os.path.exists(p): os.remove(p)
    if a.redo_phon:
        for v, k, t in items:
            if said(v, k, t) != t and os.path.exists(os.path.join(VDIR, name_of(v, t) + ".js")): os.remove(os.path.join(VDIR, name_of(v, t) + ".js"))
    todo = [x for x in items if x[1].startswith(a.only) and (not a.voice or x[0] == a.voice) and not os.path.exists(os.path.join(VDIR, name_of(x[0], x[2]) + ".js"))]
    chars = sum(len(t) for _, _, t in todo)
    print("%d morceaux au total (%d Vinymo, %d Nasko), %d à générer = %d caractères" % (len(items), sum(1 for x in items if x[0] == "leo"), sum(1 for x in items if x[0] == "nasko"), len(todo), chars))
    if a.dry:
        by = {}
        for v, k, t in todo: by[k.split(".")[0]] = by.get(k.split(".")[0], 0) + len(t)
        print("  par famille : " + ", ".join("%s %d" % kv for kv in sorted(by.items(), key=lambda x: -x[1])))
        return
    if a.max_chars and chars > a.max_chars: sys.exit("refusé : %d caractères > --max-chars %d" % (chars, a.max_chars))
    done = 0
    with cf.ThreadPoolExecutor(a.jobs) as ex:
        for f in cf.as_completed([ex.submit(make, x, vids) for x in todo]):
            try: f.result(); done += 1
            except Exception as e: print("ÉCHEC", e)
            if done % 50 == 0 and done: print("  ", done, "/", len(todo), flush=True)
    print("généré : %d morceaux, %d caractères" % (done, chars))
    print("index : %d morceaux -> js/duo_voice.js" % write_index(items))


if __name__ == "__main__":
    main()
