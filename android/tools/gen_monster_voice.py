"""Voix « MONSTRE » de l'edit E.N.O.S. × ETO (1.181) : E — N — O — S, puis ENOS au centre (impact frame au montage).
Voix d'E.N.O.S. (ENOS3, ElevenLabs eleven_v4) enregistrée lettre par lettre, puis transformée ICI, sans rien dépenser de plus :
voix descendue d'environ 5 demi-tons, couche une octave plus bas, graves renforcés, saturation douce, écho de grande salle.

  python android/tools/gen_monster_voice.py --dry                 coût en caractères, rien n'est envoyé
  python android/tools/gen_monster_voice.py                       génère (accord du propriétaire ; garde --keep caractères, 3000 par défaut pour Terna)
  python android/tools/gen_monster_voice.py --fx FICHIER.mp3      applique seulement la chaîne « monstre » à un fichier (essai, aucun appel)
  options : --lang fr|en (lettres dites à la française « eu, enne, o, esse » ou à l'anglaise), --voice ENOS3, --keep 3000

Fait le 17 décembre 2026 (souhait du propriétaire : voix ANGLAISE, sans « mission accomplie ») avec les 14 derniers caractères du compte :
UNE seule prise « E N O S Enos » (12 caractères, ENOS3, language_code en) -> en_ENOS_brut.mp3, découpée aux creux d'énergie
(E 0,03-0,315 s · N 0,32-0,645 · O 0,655-0,865 · S 0,875-1,40 · Enos 1,74-2,45), chaque morceau passé par --fx, puis ENOS_sequence.wav :
une lettre par temps à 100 BPM, un temps de silence, ENOS sur le temps fort, coup grave sous chaque lettre et impact sous ENOS.
Sortie : android/art/edit_duo/voice/<lang>_E.wav, _N, _O, _S, _ENOS (bruts *_brut.mp3 gardés pour refaire la chaîne sans payer)."""
import argparse, json, os, subprocess, sys, tempfile, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "art", "edit_duo", "voice")
API = "https://api.elevenlabs.io"
# chaque mot est une prise séparée (le montage les place sur les coups) ; indications de jeu en v4 entre crochets
TAKES = {
    "fr": [("E", "[very deep, slow, menacing whisper-growl] E."), ("N", "[very deep, slow, menacing] N."), ("O", "[very deep, slow, menacing] O."),
           ("S", "[very deep, slow, menacing, hissing] S."), ("ENOS", "[very deep, powerful, slow, final] ÉNOS.")],
    "en": [("E", "[very deep, slow, menacing whisper-growl] E."), ("N", "[very deep, slow, menacing] N."), ("O", "[very deep, slow, menacing] O."),
           ("S", "[very deep, slow, menacing, hissing] S."), ("ENOS", "[very deep, powerful, slow, final] EE-noss.")],
}
# la chaîne « monstre » : voix principale -5 demi-tons (un peu plus lente) + couche à l'octave inférieure, graves, saturation, salle
FX = ("[0:a]aresample=48000,asplit=2[a][b];"
      "[a]asetrate=48000*0.75,aresample=48000,atempo=1.2[m];"
      "[b]asetrate=48000*0.5,aresample=48000,atempo=1.8,volume=0.55[s];"
      "[m][s]amix=inputs=2:normalize=0,bass=g=7:f=110,volume=3dB,asoftclip=type=atan,"
      "aecho=0.8:0.6:70|140|260:0.32|0.2|0.12,highpass=f=35,lowpass=f=9000,alimiter=limit=0.89,"
      "apad=pad_dur=0.6[out]")


def key():
    k = os.environ.get("ELEVENLABS_API_KEY") or "proxy"                  # en cloud, la clé est ajoutée par le proxy
    return k


def call(path, body=None):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode("utf-8"), headers={"xi-api-key": key(), "Content-Type": "application/json", "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def voice_id(name):
    for v in json.loads(call("/v1/voices"))["voices"]:
        if v["name"].strip().lower() == name.lower():
            return v["voice_id"]
    raise SystemExit("voix introuvable : " + name)


def monster(src, dst):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-filter_complex", FX, "-map", "[out]", "-ac", "1", "-ar", "48000", dst], check=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true"); ap.add_argument("--lang", default="fr", choices=["fr", "en"]); ap.add_argument("--voice", default="ENOS3")
    ap.add_argument("--keep", type=int, default=3000); ap.add_argument("--fx", default="")
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    if a.fx:
        dst = os.path.splitext(a.fx)[0] + "_monstre.wav"; monster(a.fx, dst); print("->", dst); sys.exit(0)
    takes = TAKES[a.lang]; chars = sum(len(t) for _, t in takes)
    print("%d prises, %d caractères" % (len(takes), chars))
    if a.dry:
        sys.exit(0)
    sub = json.loads(call("/v1/user/subscription")); left = sub["character_limit"] - sub["character_count"]
    print("abonnement : %s, %d caractères restants" % (sub.get("tier"), left))
    if left - chars < a.keep:
        raise SystemExit("refus : il resterait %d caractères, réserve demandée %d (--keep)" % (left - chars, a.keep))
    vid = voice_id(a.voice)
    for name, text in takes:
        mp3 = call("/v1/text-to-speech/%s?output_format=mp3_44100_128" % vid, {"text": text, "model_id": "eleven_v4", "language_code": a.lang, "voice_settings": {"stability": 0.5, "similarity_boost": 0.8}})
        raw = os.path.join(OUT, "%s_%s_brut.mp3" % (a.lang, name)); open(raw, "wb").write(mp3)
        monster(raw, os.path.join(OUT, "%s_%s.wav" % (a.lang, name))); print("  ", name, "ok")
