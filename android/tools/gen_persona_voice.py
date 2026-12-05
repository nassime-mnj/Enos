"""Voix ORIGINALES du roster principal (G.R.I.N., T.I.T.A.N., E.C.H.O.), créées par DESCRIPTION (Voice Design d'ElevenLabs, aucune personne réelle,
aucune imitation d'acteur), puis répliques enregistrées en eleven_v4 avec un jeu propre à chaque personnage (indications entre crochets, jamais affichées).
Le texte affiché reste celui de js/persona_bots.js ; persona_voice.py import vérifie l'identifiant et garde l'empreinte du texte.

COÛTE DES CARACTÈRES ELEVENLABS : rien sans l'accord du propriétaire, toujours --dry d'abord.
  python android/tools/gen_persona_voice.py --dry                         bilan : descriptions, répliques jouées, caractères estimés
  python android/tools/gen_persona_voice.py --design grin                 3 essais de voix -> android/art/voix/grin/essai_1..3.mp3 (le propriétaire écoute)
  python android/tools/gen_persona_voice.py --create grin --pick 2        garde l'essai 2 comme voix « G.R.I.N. (roster) »
  python android/tools/gen_persona_voice.py --gen grin [--only 'grin.sac.*'] [--force]
                                                                          répliques -> android/art/voix/grin/lignes/<id>.mp3, effet de voix, import dans l'appli
  python android/tools/gen_persona_voice.py --check grin                  relit les enregistrements par transcription (je ne peux pas écouter)
Les répliques à nombre calculé ({n}, {pct}…) et les réponses du chat restent en texte.
"""
import argparse, base64, fnmatch, hashlib, json, os, re, subprocess, sys, unicodedata, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ART = os.path.join(ROOT, "art", "voix")
API = "https://api.elevenlabs.io"
KEY = os.environ.get("ELEVENLABS_API_KEY", "proxy")          # injectée par le proxy de l'environnement cloud
sys.path.insert(0, HERE)
import persona_voice as PV  # noqa: E402

# ---------------------------------------------------------------- identité vocale de chaque personnage (description en anglais : langue du Voice Design)
VOICES = {
    "grin": {
        "name": "G.R.I.N. (roster)",
        "desc": "Original voice for a theatrical clown-villain android, a man speaking French with a native French accent. A deep, rich baritone: low but clearly human, not monstrous, no growl, no gravel. Lively, quick showman delivery at a normal-to-fast pace, playful sing-song inflection, crisp articulation, mocking charm. Bursts of high cackling laughter that stop abruptly into calm. Not an impression of any existing actor. Clean studio recording.",
        "sample": ("[playful, quick] Ooh, un petit nouveau ! Assieds-toi. Ce soir, c'est moi qui offre. [whispers] Tiens. Prends ma tour. Allez, sers-toi ! "
                   "[explodes into wheezing, unhinged laughter] Ha ha ha ha ! Il l'a pris ! Il l'a vraiment pris ! [laughter cuts off dead] [flat, quiet] Pardon. Non, j'suis pas désolé."),
        "settings": {"stability": 0.3, "similarity_boost": 0.8, "style": 0.65, "use_speaker_boost": True},
        # robot ANIMATRONIQUE (demande du propriétaire, « un peu à la FNAF ») : modulation d'amplitude à 55 Hz, flanger, petit écho métallique, grain numérique.
        # --fort : version plus marquée (modulation 50 Hz plus profonde, 9 bits). Les deux restent compréhensibles (relu par transcription).
        "fx": "highpass=f=90,lowpass=f=7500,aeval='val(0)*(0.8+0.2*sin(2*PI*55*t))':c=same,flanger=delay=1.5:depth=1.2:regen=15:speed=0.25:width=50,aecho=0.8:0.55:7|13:0.25|0.15,acrusher=bits=12:mix=0.15:mode=log:aa=1,equalizer=f=1800:t=q:w=1.2:g=2",
        "fx_fort": "highpass=f=110,lowpass=f=6000,aeval='val(0)*(0.6+0.4*sin(2*PI*50*t))':c=same,flanger=delay=2:depth=2:regen=35:speed=0.35:width=70,aecho=0.8:0.7:6|11:0.4|0.3,acrusher=bits=9:mix=0.3:mode=log:aa=1,equalizer=f=1600:t=q:w=1:g=5,volume=1.3",
    },
    "titan": {
        "name": "T.I.T.A.N. (roster)",
        "desc": ("Original character voice for a massive armored machine, speaking French with a native French accent. Very deep, slow, heavy male voice, "
                 "low chest resonance, a faint metallic grit, calm and implacable, never raises his voice, long weighty pauses between very short sentences. "
                 "Clean studio recording."),
        "sample": ("T.I.T.A.N. On commence. Je prends de la place. Toute la place. Les pions sont bloqués. Plus de passage. "
                   "Tu avais trente et un coups possibles. Il t'en reste dix-neuf. Erreur. Je prends. Terminé."),
        "settings": {"stability": 0.75, "similarity_boost": 0.8, "style": 0.15, "use_speaker_boost": True, "speed": 0.9},
        # grave renforcé, petite résonance de métal (court, discret)
        "fx": "equalizer=f=110:t=q:w=1.2:g=4,aecho=0.8:0.35:18:0.18",
    },
    "echo": {
        "name": "E.C.H.O. (roster)",
        "desc": ("Original character voice for an analytical android that studies its opponent, speaking French with a native French accent. Calm, precise, "
                 "slightly cold, androgynous mid-low voice, soft and clinical, measured pace, quietly curious, never emotional. Clean studio recording."),
        "sample": ("Avec les Blancs, tu ouvres avec d4 dans quatre-vingts pour cent de tes parties. Je l'ai noté. Ton ouverture. Je la joue contre toi. "
                   "Tu n'as pas pris. Je mets ton profil à jour. Celle-là sera dans ton profil."),
        "settings": {"stability": 0.6, "similarity_boost": 0.8, "style": 0.25, "use_speaker_boost": True},
        # son nom : un reflet de la voix, deux échos courts et faibles
        "fx": "aecho=0.85:0.6:55|110:0.22|0.1",
    },
    # MITTENS (bot des Légendes, mind games : js/mind_lines.js « r_mittens ») : personnage de fiction, voix ORIGINALE par description
    "mittens": {
        "name": "Mittens (chat)",
        "desc": ("Original voice for a mysterious cat-like entity, speaking French with a native French accent. Dark, low, velvety and hushed, close to the "
                 "microphone, slow and deliberate, calm and unsettling, as if it already knows everything about you. A faint purring rasp in the voice. "
                 "Masculine, ageless, never cute, never childish. Not an impression of any existing actor or character. Clean studio recording."),
        "sample": ("[whispers] Chut. Écoute. Tu entends ? C'est moi qui ronronne dans ta tête. Je t'observe depuis le canapé. Depuis toujours. "
                   "Personne ne se méfie d'un chaton. [low, slow] Échec et mat. Je t'avais dit que je serais gentil. J'ai menti."),
        "settings": {"stability": 0.55, "similarity_boost": 0.8, "style": 0.35, "use_speaker_boost": True},
        "fx": None,
        "mind": True,
    },
}

# ---------------------------------------------------------------- jeu : indications par événement, puis retouches réplique par réplique
LAUGH = "[bursts into a high, unhinged cackle] Ha ha ha ! [laughter stops dead] [flat, cold]"
TAGS = {
    "grin": {
        "start.first": "[mischievously]", "start.rematch": "[mischievously]", "start.revenge": "[flat, cold]",
        "sac": "[gleeful, giggling]", "trap_hit": "[cackles] [then cold]", "trap_dodged": "[mock disappointment]",
        "brilliant_me": "[delighted, theatrical]", "brilliant_you": "[suddenly serious, flat]",
        "blunder_you": LAUGH, "blunder_me": "[long pause] [flat, cold, quiet]",
        "reversal_up": "[mischievously]", "reversal_down": "[flat, cold]",
        "promo_me": "[amused]", "promo_you": "[amused]", "under_you": "[delighted]",
        "endgame": "[quiet, menacing]", "sig.hang": "[giggles mischievously]", "sig.retreat": "[whispers, playful]",
        "end.win": "[laughs]", "end.win_combo": "[laughs] [then calm]", "end.loss": "[flat, cold, no laughter]", "end.draw": "[flat, bored]",
    },
    "titan": {"*": "[deep, slow, calm]", "blunder_you": "[deep, slow, final]", "lock": "[deep, slow, satisfied]", "end.win": "[deep, slow, final]"},
    "echo": {"*": "[calm, analytical]", "opening": "[calm, slightly amused]", "brilliant_you": "[curious]", "trap_hit": "[calm, quietly satisfied]",
             "end.loss": "[calm, analytical]", "blunder_me": "[calm, a little surprised]"},
    "mittens": {"*": "[low, mysterious]", "mind": "[whispers, sweet but sinister]", "haunt": "[whispers, sweet but sinister]", "doom": "[sweetly, sinister]",
                "pressure": "[purring, smug]", "winning": "[purring, smug]", "h_blunder": "[soft dark chuckle]", "bot_blunder": "[innocently]", "frustration": "[growls softly]",
                "mate_win": "[sweetly] [then cold]", "mate_lose": "[shocked, then sulky]", "predict_miss": "[surprised, annoyed]", "mate_danger": "[nervous]",
                "touch_wrong": "[soft dark chuckle]", "reply_insult": "[offended, quietly threatening]", "hesitate": "[teasing]"},
}
MEOW = {"Miaou.": "[low, slow meow] Miaou.", "Ronron.": "[deep purr] Ronron.", "Hihi.": "[soft dark chuckle] Hihi.", "Miaou ?": "[low, questioning meow] Miaou ?", "Ronron…": "[deep purr] Ronron…"}
LINE = {   # la réplique EXACTE est conservée ; seul le jeu change
    "grin.blunder_you.1": "[explodes into wheezing, unhinged laughter] Ha. Ha ha ha. [laughter cuts off dead] [flat, cold] Pardon, pardon. Non, j'suis pas désolé.",
    "grin.blunder_you.2": "[mock horror] Oh non… [gleeful] Oh si ! [cackles] Merci !",
    "grin.trap_hit.1": "[to an imaginary audience, ecstatic] Il l'a pris ! [cackling] Il l'a vraiment pris !",
    "grin.end.win.1": "[gleeful] C'est fini ! [laughs] [then flat] J'ai passé une super soirée. Toi, je sais pas.",
    "grin.brilliant_you.1": "[long pause] [flat, cold] … Ah. Bon. Ça, c'était pas drôle.",
    "grin.end.loss.1": "[flat, cold] T'as gagné. [pause] … Je ris plus.",
    "grin.sig.retreat.1": "[fake panic] Je recule. J'ai peur ! [pause] [flat] … Non, je rigole.",
    "grin.blunder_me.1": "[long pause] [flat, cold, quiet] … C'était pas prévu, ça.",
}


def mittens_lines():
    """phrases fixes de Mittens (js/mind_lines.js) : {nom du fichier: (famille, texte)} ; nom = empreinte du texte (index : js/voice_mittens_index.js)"""
    js = ("global.window = {ENOS: {}}; require(%s); const M = window.ENOS_BOT_LINES.r_mittens, o = [];"
          "for (const k in M) for (const t of M[k]) o.push([k, t]); process.stdout.write(JSON.stringify(o));") % json.dumps(os.path.join(ROOT, "assets", "mobile", "js", "mind_lines.js"))
    out = {}
    for k, t in json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout):
        if PV.dyn(t): continue
        out.setdefault("mt_" + hashlib.sha1(t.encode("utf-8")).hexdigest()[:10], (k, t))
    return out


def lines(bot):
    """répliques enregistrables du bot : {id: texte affiché} (sans nombre calculé, sans les réponses du chat)"""
    if VOICES[bot].get("mind"): return {k: t for k, (_, t) in mittens_lines().items()}
    return {k: t for k, t in PV.lines().items() if k.startswith(bot + ".") and not PV.dyn(t) and ".reply" not in k}


def directed(bot, k, text):
    if k in LINE:
        assert _same(LINE[k], text), "retouche %s : texte différent de la réplique affichée" % k
        return LINE[k]
    if bot == "mittens":
        if text in MEOW: return MEOW[text]
        ev = mittens_lines()[k][0]
    else:
        ev = ".".join(k.split(".")[1:-1])
    t = TAGS[bot]
    tag = t.get(ev) or t.get(ev.split(".")[0]) or t.get("*", "")
    return (tag + " " + text).strip()


def _norm(s):
    s = unicodedata.normalize("NFKD", re.sub(r"\[[^\]]*\]", "", s)).encode("ascii", "ignore").decode().lower()
    return [w for w in re.findall(r"[a-z]+", s) if w != "ha"]


def _same(a, b):
    return _norm(a) == _norm(b)


def call(path, body=None, accept="*/*"):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode("utf-8"),
                                 headers={"xi-api-key": KEY, "Content-Type": "application/json", "Accept": accept})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def voice_id(bot):
    name = VOICES[bot]["name"]
    for v in json.loads(call("/v1/voices"))["voices"]:
        if v["name"] == name: return v["voice_id"]
    sys.exit("voix « %s » absente : --design puis --create d'abord" % name)


def dry(a):
    tot = 0
    for b in [a.bot] if a.bot else VOICES:
        L, V = lines(b), VOICES[b]
        sel = {k: t for k, t in L.items() if not a.only or fnmatch.fnmatch(k, a.only)}
        n = sum(len(directed(b, k, t)) for k, t in sel.items())
        print("\n=== %s — %s\n  voix : %s\n  essai (%d car., 3 propositions) : %s\n  effet : %s\n  %d répliques, %d caractères avec le jeu"
              % (b, V["name"], V["desc"], len(V["sample"]), V["sample"], V["fx"] or "aucun", len(sel), n))
        for k, t in sel.items():
            print("   %-24s %s" % (k, directed(b, k, t)))
        tot += n + 3 * len(V["sample"])
    q = json.loads(call("/v1/user/subscription"))
    print("\nEstimation : ≈ %d caractères (essais de voix comptés large) ; reste du forfait : %d" % (tot, q["character_limit"] - q["character_count"]))


def design(a):
    V, d = VOICES[a.bot], os.path.join(ART, a.bot)
    os.makedirs(d, exist_ok=True)
    r = json.loads(call("/v1/text-to-voice/design", {"voice_description": V["desc"], "model_id": "eleven_ttv_v3", "text": V["sample"], "auto_generate_text": False}))
    ids = []
    for i, p in enumerate(r["previews"], 1):
        f = os.path.join(d, "essai_%d.mp3" % i)
        open(f, "wb").write(base64.b64decode(p["audio_base_64"])); ids.append(p["generated_voice_id"])
        print("essai %d -> %s" % (i, f))
    json.dump({"desc": V["desc"], "ids": ids}, open(os.path.join(d, "essais.json"), "w"), indent=1)


def create(a):
    d = os.path.join(ART, a.bot); e = json.load(open(os.path.join(d, "essais.json")))
    r = json.loads(call("/v1/text-to-voice", {"voice_name": VOICES[a.bot]["name"], "voice_description": e["desc"], "generated_voice_id": e["ids"][a.pick - 1]}))
    print("voix créée :", VOICES[a.bot]["name"], r.get("voice_id"))


def gen(a):
    V, out = VOICES[a.bot], os.path.join(ART, a.bot, "lignes")
    os.makedirs(out, exist_ok=True)
    vid, spent = voice_id(a.bot), 0
    for k, t in lines(a.bot).items():
        if a.only and not fnmatch.fnmatch(k, a.only): continue
        f = os.path.join(out, k + ".mp3")
        if os.path.exists(f) and not a.force: continue
        txt = directed(a.bot, k, t)
        mp3 = call("/v1/text-to-speech/%s?output_format=mp3_44100_128" % vid, {"text": txt, "model_id": "eleven_v4", "language_code": "fr", "voice_settings": V["settings"]})
        fx = V.get("fx_fort") if a.fort and V.get("fx_fort") else V["fx"]
        if fx:
            mp3 = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-af", fx, "-b:a", "128k", "-f", "mp3", "pipe:1"], input=mp3, capture_output=True, check=True).stdout
        open(f, "wb").write(mp3); spent += len(txt)
        print("%-26s %6d o  %s" % (k, len(mp3), txt))
    print("≈ %d caractères dépensés" % spent)
    if V.get("mind"): return import_mittens(out)
    subprocess.run([sys.executable, os.path.join(HERE, "persona_voice.py"), "import", out], check=False)


def import_mittens(src):
    """mp3 -> audio/voice/mittens/<nom>.js (format de js/voice_index.js) + index js/voice_mittens_index.js (texte exact -> nom), lu par js/bot_chat.js"""
    mob = os.path.join(ROOT, "assets", "mobile"); dst = os.path.join(mob, "audio", "voice", "mittens"); os.makedirs(dst, exist_ok=True)
    L, idx = mittens_lines(), {}
    for n in sorted(os.listdir(src)):
        k = n[:-4]
        if not n.endswith(".mp3") or k not in L: continue
        raw = open(os.path.join(src, n), "rb").read()
        if not PV.is_mp3(raw): continue
        open(os.path.join(dst, k + ".js"), "w", encoding="ascii").write('(window.ENOS_VB=window.ENOS_VB||{})["%s"]="%s";\n' % (k, base64.b64encode(raw).decode()))
        idx[L[k][1]] = k
    js = ('"use strict";\n// GÉNÉRÉ par android/tools/gen_persona_voice.py --gen mittens — phrases fixes de Mittens (js/mind_lines.js) : texte exact -> fichier (audio/voice/mittens).\n'
          "(window.ENOS_VOICE = window.ENOS_VOICE || {}).r_mittens = " + json.dumps(idx, ensure_ascii=False, indent=0) + ";\n")
    open(os.path.join(mob, "js", "voice_mittens_index.js"), "w", encoding="utf-8").write(js)
    print("Mittens : %d phrases indexées -> js/voice_mittens_index.js" % len(idx))


def check(a):
    out, L, bad = os.path.join(ART, a.bot, "lignes"), lines(a.bot), []
    for n in sorted(os.listdir(out)):
        k = n[:-4]
        if k not in L: continue
        boundary = "----enos"
        body = (("--%s\r\nContent-Disposition: form-data; name=\"model_id\"\r\n\r\nscribe_v1\r\n--%s\r\nContent-Disposition: form-data; name=\"language_code\"\r\n\r\nfr\r\n"
                 "--%s\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.mp3\"\r\nContent-Type: audio/mpeg\r\n\r\n") % (boundary, boundary, boundary)).encode() \
            + open(os.path.join(out, n), "rb").read() + ("\r\n--%s--\r\n" % boundary).encode()
        req = urllib.request.Request(API + "/v1/speech-to-text", data=body, headers={"xi-api-key": KEY, "Content-Type": "multipart/form-data; boundary=" + boundary})
        heard = json.loads(urllib.request.urlopen(req, timeout=120).read()).get("text", "")
        ok = _same(heard, L[k])
        if not ok: bad.append(k)
        print("%s %-26s entendu : %s" % ("OK  " if ok else "ÉCART", k, heard))
    print("%d écart(s) à réécouter ou refaire (--gen %s --only <id> --force) : %s" % (len(bad), a.bot, bad))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry", action="store_true"); ap.add_argument("--design"); ap.add_argument("--create"); ap.add_argument("--pick", type=int, default=1)
    ap.add_argument("--gen"); ap.add_argument("--check"); ap.add_argument("--only"); ap.add_argument("--force", action="store_true"); ap.add_argument("--fort", action="store_true"); ap.add_argument("--bot")
    a = ap.parse_args()
    if a.design: a.bot = a.design; return design(a)
    if a.create: a.bot = a.create; return create(a)
    if a.gen: a.bot = a.gen; return gen(a)
    if a.check: a.bot = a.check; return check(a)
    return dry(a)


if __name__ == "__main__":
    main()
