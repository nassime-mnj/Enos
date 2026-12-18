"""SFX du boss E.N.O.S. (1.184) par ElevenLabs (effets sonores, /v1/sound-generation), demande du propriétaire : « utilise ElevenLabs pour des SFX puissants ».
Chaque son a la même clé que le son synthétisé de js/enos_boss.js (Snd) : quand le fichier existe, il remplace la synthèse ; sinon la synthèse joue.

  python android/tools/gen_boss_sfx.py --dry                 liste, durées et coût estimé ; rien n'est envoyé
  python android/tools/gen_boss_sfx.py                       génère (ACCORD du propriétaire ; garde --keep crédits, 3000 par défaut pour Terna)
  python android/tools/gen_boss_sfx.py --only beam,boom      seulement ces sons ; --force : refait ceux déjà présents
  python android/tools/gen_boss_sfx.py --pack                refait seulement audio/boss/sfx.js à partir des bruts (aucun appel)

Bruts : android/art/boss/sfx/<clé>.mp3 (gardés pour retravailler sans payer) ; traités (silence coupé, niveau, mono 44,1 kHz, 112 kb/s) puis
regroupés en base64 dans android/assets/mobile/audio/boss/sfx.js (script chargé à la demande : fetch est interdit par la CSP de l'application).
Coût : 40 crédits par seconde demandée (barème ElevenLabs des effets à durée fixée). Le 18 décembre 2026 il restait 9 crédits : à lancer après
le renouvellement du 25 décembre 2026 (13 h 23 UTC)."""
import argparse, base64, json, os, subprocess, sys, tempfile, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "art", "boss", "sfx")
OUT = os.path.join(HERE, "..", "assets", "mobile", "audio", "boss", "sfx.js")
API = "https://api.elevenlabs.io"
CREDITS_PER_S = 40
# clé : (durée en secondes, description). Ton voulu : sombre, cinéma, science-fiction, PUISSANT, jamais rétro 8 bits ni « mème ».
SFX = {
    "heart":   (1.2, "single deep heavy heartbeat thump in a dark empty room, sub bass, cinematic horror, dry, no music"),
    "whoosh":  (1.0, "dark sci-fi drone flying past fast, electric hum whoosh, cinematic, no music"),
    "flash":   (1.5, "massive cinematic red alarm hit, distorted sub boom with a sharp electric crack, horror trailer, no music"),
    "boom":    (3.0, "colossal machine awakening impact, huge sub-bass explosion, metal groan and deep rumble tail, dark sci-fi trailer, no music"),
    "warp":    (0.6, "holographic sci-fi weapon projecting into existence, digital shimmer materialize, short, no music"),
    "charge":  (0.9, "futuristic laser cannon charging up, rising electric whine, energy build-up, no music"),
    "beam":    (1.0, "powerful sci-fi laser cannon blast, thick plasma beam firing with crackling electricity, punchy, no music"),
    "big":     (1.6, "enormous energy beam fired from a giant machine eye, deep distorted plasma roar, overwhelming, no music"),
    "thud":    (0.6, "heavy armored chess knight landing on stone, short deep metal stomp impact, no music"),
    "hit":     (0.5, "player takes damage, sharp digital glitch crunch with a low thump, short, no music"),
    "eye":     (1.6, "giant machine eye powering up, ominous rising electric hum, dark sci-fi, no music"),
    "shatter": (1.6, "crystal king piece shattering into pieces, glass break with dark reverb tail, no music"),
    "glitch":  (0.5, "short digital glitch burst, corrupted data stutter, electronic, no music"),
    "slide":   (0.9, "wall of heavy stone chess rooks sliding fast across a marble floor, grinding whoosh, short, no music"),
    "bounce":  (0.5, "short metallic ricochet ping, chess piece bouncing off an energy wall, no music"),
    "tile":    (0.5, "floor panel energizing with a sharp electric zap, sci-fi floor trap, short, no music"),
}


def call(path, body=None):
    k = os.environ.get("ELEVENLABS_API_KEY") or "proxy"                   # en cloud, la clé est ajoutée par le proxy
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode("utf-8"), headers={"xi-api-key": k, "Content-Type": "application/json", "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def remaining():
    d = json.loads(call("/v1/user/subscription"))
    return d["character_limit"] - d["character_count"]


def treat(src, dst):
    # silence du début coupé, fin adoucie, niveau ramené (crête -1 dB), mono
    f = "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-14:TP=-1:LRA=11,areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-af", f, "-ac", "1", "-ar", "44100", "-b:a", "112k", dst], check=True)


def pack():
    keys = [k for k in SFX if os.path.exists(os.path.join(RAW, k + ".mp3"))]
    data = {}
    with tempfile.TemporaryDirectory() as td:
        for k in keys:
            t = os.path.join(td, k + ".mp3"); treat(os.path.join(RAW, k + ".mp3"), t)
            data[k] = base64.b64encode(open(t, "rb").read()).decode("ascii")
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("// généré par android/tools/gen_boss_sfx.py --pack (SFX ElevenLabs du boss E.N.O.S.) : ne pas modifier à la main\n")
        f.write("(window.ENOS = window.ENOS || {}).bossSfx = " + json.dumps(data, separators=(",", ":")) + ";\n")
    print(f"{OUT} : {len(keys)} sons, {os.path.getsize(OUT) // 1024} Ko")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true"); ap.add_argument("--only", default=""); ap.add_argument("--force", action="store_true")
    ap.add_argument("--keep", type=int, default=3000); ap.add_argument("--pack", action="store_true")
    a = ap.parse_args()
    if a.pack:
        pack(); sys.exit(0)
    os.makedirs(RAW, exist_ok=True)
    only = [s for s in a.only.split(",") if s]
    todo = [k for k in SFX if (not only or k in only) and (a.force or not os.path.exists(os.path.join(RAW, k + ".mp3")))]
    cost = sum(round(SFX[k][0] * CREDITS_PER_S) for k in todo)
    for k in todo:
        print(f"  {k:8s} {SFX[k][0]:4.1f} s  {SFX[k][1]}")
    try:
        left = remaining()
    except Exception as e:  # noqa: BLE001
        left = None; print("solde illisible :", e)
    print(f"{len(todo)} sons, ≈ {cost} crédits ; solde {left} ; réserve gardée {a.keep}")
    if a.dry:
        sys.exit(0)
    if left is not None and left - cost < a.keep:
        sys.exit(f"pas assez de crédits : il en faut {cost} et il faut en garder {a.keep} (solde {left})")
    for k in todo:
        d, txt = SFX[k]
        audio = call("/v1/sound-generation", {"text": txt, "duration_seconds": d, "prompt_influence": 0.6})
        open(os.path.join(RAW, k + ".mp3"), "wb").write(audio); print("ok", k, len(audio) // 1024, "Ko")
    pack()
