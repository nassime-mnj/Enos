"""Voix des RENCONTRES ENTRE BOTS (js/bot_meet.js) : quand les deux combattants ont une voix ElevenLabs, leur échange de début de partie est dit à l'oral.
Bots concernés (VOICED) : E.N.O.S. (voix ENOS3), ETO (voix ETO), G.R.I.N., T.I.T.A.N., E.C.H.O., Mittens (voix originales du roster, mêmes effets),
Vinymo & Nasko (leurs deux voix du bot duo : chaque « Nasko : … — Vinymo : … » est découpé, chacun dit son morceau).
Seules les répliques FIXES sont enregistrées : paires écrites (PAIRS) entre deux bots de VOICED et rencontres d'un bot avec lui-même (REG mirror / r_mirror).
Depuis la 1.159 : aussi les échanges de RIVALITÉ (js/bot_rivals.js), dits en cours de combat (même index « bot|texte »).

COÛTE DES CARACTÈRES ELEVENLABS : rien sans l'accord du propriétaire, toujours --dry d'abord.
  python android/tools/gen_meet_voice.py --dry            liste et caractères à générer (les morceaux déjà enregistrés sont recyclés)
  python android/tools/gen_meet_voice.py [--only 'enos|*'] [--force]
                                                          -> audio/voice/meet/<nom>.js (mp3 base64, −16 LUFS) + index js/meet_voice_index.js
  python android/tools/gen_meet_voice.py --check          relit chaque enregistrement par transcription (je ne peux pas écouter)
"""
import argparse, base64, fnmatch, hashlib, json, os, re, subprocess, sys, tempfile, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(os.path.dirname(HERE), "assets", "mobile")
VDIR = os.path.join(MOBILE, "audio", "voice", "meet")
INDEX = os.path.join(MOBILE, "js", "meet_voice_index.js")
sys.path.insert(0, HERE)
import gen_persona_voice as GP  # noqa: E402  (VOICES, call, norm, comparaison de transcription)

VOICED = ["enos", "eto", "grin", "titan", "echo", "mittens", "vinasko"]
REG_OF = {"enos": "enos", "eto": "eto", "grin": "grin", "titan": "titan", "echo": "echo", "mittens": "mittens", "vinasko": "duo"}
# voix ElevenLabs : nom sur le compte, ou identifiant fixe (clones du bot duo)
VOICE = {"enos": ("name", "ENOS3"), "eto": ("name", "ETO"), "grin": ("name", GP.VOICES["grin"]["name"]), "titan": ("name", GP.VOICES["titan"]["name"]),
         "echo": ("name", GP.VOICES["echo"]["name"]), "mittens": ("name", GP.VOICES["mittens"]["name"]),
         "nasko": ("id", "KpripX4IWJObWFgOdTk4"), "leo": ("id", "ODhYUDyhQDQoANe4ZqDm")}
SETTINGS = {"enos": {"stability": 0.5, "similarity_boost": 0.8}, "eto": {"stability": 0.5, "similarity_boost": 0.8},
            "nasko": {"stability": 0.5, "similarity_boost": 0.85, "style": 0.3, "use_speaker_boost": True}}
SETTINGS["leo"] = SETTINGS["nasko"]
TEMPO = {"enos": 1.04}
# jeu (Eleven v4, jamais affiché) : ton de chaque personnage pendant une rencontre ; retouches réplique par réplique dans LINE
TAG = {"enos": "[cold, superior]", "eto": "[calm, warm, deep voice]", "grin": "[playful, theatrical]", "titan": "[deep, slow, calm]",
       "echo": "[calm, analytical]", "mittens": "[low, mysterious]", "nasko": "", "leo": ""}
LINE = {
    "Ha ! J'adore. Un artiste qui garde son tour pour la fin.": "[delighted laugh] Ha ! [theatrical] J'adore. Un artiste qui garde son tour pour la fin.",
    "Ha ! Toujours. Surtout avant mes sacrifices.": "[cackles] Ha ! [mischievously] Toujours. Surtout avant mes sacrifices.",
    "Ha ! Elle dira que c'est moi.": "[laughs] Ha ! [smug] Elle dira que c'est moi.",
    "Le mur ! Mon partenaire de scène préféré : il ne rit jamais.": "[delighted, theatrical] Le mur ! Mon partenaire de scène préféré : il ne rit jamais.",
    "Tu vois ? Parfait.": "[delighted] Tu vois ? Parfait.",
    "Le chat. 1 Elo affiché. Je sais ce que tu caches.": "[cold, superior] Le chat. Un… [clearly articulated, two syllables] Élo affiché. [low, menacing] Je sais ce que tu caches.",
    "Deux joueurs contre un petit chat. Comme c'est injuste… pour vous.": "[sweetly, sinister] Deux joueurs contre un petit chat. Comme c'est injuste… [pause] [cold] pour vous.",
    "Mignon. C'est ce qu'ils disent tous. Au début.": "[low, mysterious] Mignon. C'est ce qu'ils disent tous. [whispers] Au début.",
    "Un chat.": "[deep, slow, flat] Un chat.", "Pas ici.": "[deep, slow, final] Pas ici.",
    # rivalité G.R.I.N. / E.N.O.S. (js/bot_rivals.js) : G.R.I.N. éclate de rire quand E.N.O.S. trébuche, devient froid quand c'est lui ; E.N.O.S. méprisant, moqueur
    "Ha ! Et plus de fantaisie dans une facture d'électricité que chez toi.": "[cackles] Ha ! [mocking, theatrical] Et plus de fantaisie dans une facture d'électricité que chez toi.",
    "Ha ! L'IA qui ne pardonne rien vient de se faire avoir par un clown !": "[cackles] Ha ! [gleeful, theatrical] L'IA qui ne pardonne rien vient de se faire avoir par un clown !",
    "Ha ! Ha ha ! E.N.O.S. vient de gaffer ! Rembobinez, je veux le revoir !": "[bursts into a high, unhinged cackle] Ha ! Ha ha ! [pause] [gleeful, clearly articulated] E.N.O.S. vient de gaffer ! Rembobinez, je veux le revoir !",
    "OUI ! Le grand E.N.O.S. a mordu ! Quelqu'un filme ?": "[explodes with delight] OUI ! [gleeful] Le grand E.N.O.S. a mordu ! Quelqu'un filme ?",
    "Mesdames et messieurs : E.N.O.S. vient de perdre contre un clown. Je répète. Contre un CLOWN.": "[grand, theatrical] Mesdames et messieurs : E.N.O.S. vient de perdre contre un clown. [slowly, savoring] Je répète. [shouting with glee] Contre un CLOWN.",
    "… On ne rit pas. Personne. Ne. Rit.": "[long pause] [flat, cold, quiet] On ne rit pas. Personne. Ne. Rit.",
    "… Le public n'a rien vu. Le public est poli.": "[flat, cold] Le public n'a rien vu. Le public est poli.",
    "… Je retire mon sourire. Pour l'instant.": "[suddenly serious, flat] Je retire mon sourire. Pour l'instant.",
    "… Je recharge.": "[flat, cold, quiet] Je recharge.",
    "… Rideau. Mais je reviens. Je reviens toujours.": "[flat, cold] Rideau. [low, menacing] Mais je reviens. Je reviens toujours.",
    "Tu as gagné la partie. Pas le public.": "[flat, cold, bitter] Tu as gagné la partie. Pas le public.",
    "Nulle ! Le pire final possible : personne ne rit, personne ne pleure.": "[mock outrage, theatrical] Nulle ! Le pire final possible : personne ne rit, personne ne pleure.",
    "… Revanche. Maintenant.": "[cold fury, quiet] Revanche. Maintenant.",
    "Anomalie notée. Elle sera corrigée.": "[icy, menacing] Anomalie notée. Elle sera corrigée.",
    "Le clown a glissé sur sa propre peau de banane.": "[amused, cruel] Le clown a glissé sur sa propre peau de banane.",
    "Ça, c'est ton numéro ? Même le public est parti.": "[scoffs] [contemptuous] Ça, c'est ton numéro ? Même le public est parti.",
    "Rideau, le clown. Range tes ballons.": "[cold, final] Rideau, le clown. Range tes ballons.",
    "Ton nez rouge, c'est une diode ou un appel au secours ?": "[deadpan, mocking] Ton nez rouge, c'est une diode ou un appel au secours ?",
    "Ton rire, c'est un enregistrement ? On dirait une boucle de fête foraine.": "[bored, mocking] Ton rire, c'est un enregistrement ? On dirait une boucle de fête foraine.",
    "Le grille-pain gagne plus de parties que toi.": "[deadpan, cruel] Le grille-pain gagne plus de parties que toi.",
    "Mauvaise évaluation. Ça arrive. Pas souvent.": "[irritated, cold] Mauvaise évaluation. Ça arrive. [clipped] Pas souvent.",
    "Tais-toi et joue.": "[cold, irritated] Tais-toi et joue.",
    "Profite. C'est le seul bon moment de ta soirée.": "[cold, dismissive] Profite. [pause] C'est le seul bon moment de ta soirée.",
    "Ah. Le clown ne rit plus.": "[cold, satisfied] Ah. [pause] Le clown ne rit plus.",
}


def said(text):
    """texte lu : sans émoji ni rire écrit, nombres en toutes lettres"""
    t = re.sub(r"[\U0001F000-\U0001FAFF☀-➿]", "", text).replace("XDDD", "")
    t = t.replace("3320", "trois mille trois cent vingt").replace("1 Elo", "un Élo").replace("Elo", "Élo")
    t = re.sub(r"\boe\b", "ouais", t)                                 # « oe » (écrit) se dit « ouais » : lu tel quel, la voix disait « euh » ou « ouf »
    return re.sub(r"\s+", " ", t).strip()


def segments(bot, text):
    """[(voix, morceau)] : Vinymo & Nasko parlent chacun à leur tour (« Nasko : … — Vinymo : … »)"""
    if bot != "vinasko": return [(bot, text)]
    out = []
    for part in re.split(r"\s+—\s+", text):
        m = re.match(r"^(Nasko|Vinymo)\s*:\s*(.+)$", part.strip())
        if not m: raise SystemExit("réplique du duo sans orateur : %r" % text)
        out.append(("nasko" if m.group(1) == "Nasko" else "leo", m.group(2)))
    return out


def utterances():
    """[(bot, texte affiché, où)] : toutes les répliques fixes d'une rencontre entre deux bots qui ont une voix"""
    js = ("global.window={ENOS:{}};require(%s);const M=window.ENOS.botMeet,V=%s,R=%s,o=[];"
          "for(const[k,vs]of Object.entries(M.PAIRS)){const[a,b]=k.split('|');if(!V.includes(a)||!V.includes(b))continue;"
          "vs.forEach((v,i)=>v.forEach(([s,t],j)=>o.push([s?b:a,t,k+'#'+i+'.'+j])));}"
          "for(const b of V){const G=M.REG[R[b]];for(const f of['mirror','r_mirror'])for(const t of G[f]||[])o.push([b,t,b+'|'+b+'.'+f]);}"
          "require(%s);const RV=window.ENOS.botRivals.RIVALS;for(const[k,evs]of Object.entries(RV))for(const[ev,vs]of Object.entries(evs))"
          "vs.forEach((v,i)=>v.forEach(([b,t],j)=>o.push([b,t,'rival:'+k+'.'+ev+'#'+i+'.'+j])));"
          "process.stdout.write(JSON.stringify(o));") % (json.dumps(os.path.join(MOBILE, "js", "bot_meet.js")), json.dumps(VOICED), json.dumps(REG_OF), json.dumps(os.path.join(MOBILE, "js", "bot_rivals.js")))
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)


def name_of(v, t):
    return hashlib.sha1(("meet|" + v + "|" + t).encode("utf-8")).hexdigest()[:10]


def spoken(v, t):
    if t in LINE:
        assert GP._same(LINE[t], said(t)), "retouche différente du texte : %s" % t
        return LINE[t]
    return ((TAG[v] + " ") if TAG[v] else "") + said(t)


def plan():
    """morceaux uniques à enregistrer : {(voix, texte): où}"""
    out = {}
    for bot, text, where in utterances():
        for v, seg in segments(bot, text): out.setdefault((v, seg), where)
    return out


def write_index():
    idx = {}
    for bot, text, _ in utterances():
        names = [name_of(v, s) for v, s in segments(bot, text)]
        if all(os.path.exists(os.path.join(VDIR, n + ".js")) for n in names): idx[bot + "|" + text] = names
    open(INDEX, "w", encoding="utf-8").write(
        "// GÉNÉRÉ par android/tools/gen_meet_voice.py : rencontres entre bots dites à l'oral (« bot|réplique affichée » -> morceaux audio/voice/meet/<nom>.js, dans l'ordre)\n"
        "window.ENOS_MEET_VOICE = " + json.dumps(idx, ensure_ascii=False, indent=0, separators=(",", ":")) + ";\n")
    return len(idx)


def voice_ids():
    have = {v["name"]: v["voice_id"] for v in json.loads(GP.call("/v1/voices"))["voices"]}
    out = {}
    for v, (kind, x) in VOICE.items():
        if kind == "id": out[v] = x
        elif x in have: out[v] = have[x]
        else: raise SystemExit("voix « %s » introuvable sur le compte" % x)
    return out


def make(v, t, vid):
    body = {"text": spoken(v, t), "model_id": "eleven_v4", "language_code": "fr",
            "voice_settings": SETTINGS.get(v) or GP.VOICES[v]["settings"]}
    mp3 = GP.call("/v1/text-to-speech/%s?output_format=mp3_44100_128" % vid, body)
    fx = GP.VOICES[v].get("fx") if v in GP.VOICES else None                      # effets de voix du roster (robot de G.R.I.N., métal de T.I.T.A.N., reflet d'E.C.H.O.)
    with tempfile.TemporaryDirectory() as td:
        a, b, c = os.path.join(td, "a.mp3"), os.path.join(td, "b.wav"), os.path.join(td, "c.mp3")
        open(a, "wb").write(mp3)
        chain = ([fx] if fx else []) + ["silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse"] \
            + (["atempo=%.3f" % TEMPO[v]] if v in TEMPO else [])
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", a, "-af", ",".join(chain), "-ac", "1", "-ar", "44100", b], check=True)
        # même niveau que les autres voix des bots (−16 LUFS, deux passes linéaires), mono 64 kb/s
        m = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", b, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                           capture_output=True, check=True).stderr.decode("utf-8", "ignore")
        j = json.loads(m[m.rindex("{"):m.rindex("}") + 1])
        af = ("loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s:linear=true"
              % (j["input_i"], j["input_tp"], j["input_lra"], j["input_thresh"], j["target_offset"]))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", b, "-af", af, "-ac", "1", "-ar", "44100", "-b:a", "64k", c], check=True)
        b64 = base64.b64encode(open(c, "rb").read()).decode("ascii")
    n = name_of(v, t)
    open(os.path.join(VDIR, n + ".js"), "w", encoding="ascii").write('(window.ENOS_MV=window.ENOS_MV||{})["%s"]="data:audio/mpeg;base64,%s";\n' % (n, b64))
    return len(body["text"])


def check(P):
    bad = []
    for (v, t), where in P.items():
        f = os.path.join(VDIR, name_of(v, t) + ".js")
        if not os.path.exists(f): continue
        mp3 = base64.b64decode(open(f, encoding="ascii").read().split("base64,")[1].split('"')[0])
        boundary = "----enos"
        body = (("--%s\r\nContent-Disposition: form-data; name=\"model_id\"\r\n\r\nscribe_v1\r\n--%s\r\nContent-Disposition: form-data; name=\"language_code\"\r\n\r\nfr\r\n"
                 "--%s\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.mp3\"\r\nContent-Type: audio/mpeg\r\n\r\n") % (boundary, boundary, boundary)).encode() \
            + mp3 + ("\r\n--%s--\r\n" % boundary).encode()
        req = urllib.request.Request(GP.API + "/v1/speech-to-text", data=body, headers={"xi-api-key": GP.KEY, "Content-Type": "multipart/form-data; boundary=" + boundary})
        heard = json.loads(urllib.request.urlopen(req, timeout=120).read()).get("text", "")
        ok = GP._same(heard, said(t))
        if not ok: bad.append((v, t))
        print("%s %-6s %-40s entendu : %s" % ("OK  " if ok else "ÉCART", v, t[:40], heard))
    print("%d écart(s) à réécouter ou refaire (--only <texte> --force) :" % len(bad))
    for v, t in bad: print("   ", v, t)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--only", default="", help="filtre (fnmatch) sur « où » (ex. 'enos|*') ou sur le texte")
    ap.add_argument("--max-chars", type=int, default=6000)
    a = ap.parse_args()
    os.makedirs(VDIR, exist_ok=True)
    P = plan()
    if a.check: return check(P)
    sel = {k: w for k, w in P.items() if not a.only or fnmatch.fnmatch(w, a.only) or fnmatch.fnmatch(k[1], a.only)}
    todo = [k for k in sel if a.force or not os.path.exists(os.path.join(VDIR, name_of(*k) + ".js"))]
    chars = sum(len(spoken(v, t)) for v, t in todo)
    per = {}
    for v, t in todo: per[v] = per.get(v, 0) + len(spoken(v, t))
    for v, t in todo: print("%-6s %-22s %s" % (v, sel[(v, t)], spoken(v, t)))
    print("%d morceaux (%d déjà enregistrés), %d à générer = %d caractères  %s" % (len(P), len(P) - len([k for k in P if not os.path.exists(os.path.join(VDIR, name_of(*k) + ".js"))]), len(todo), chars, per))
    if a.dry or not todo:
        if not a.dry: print("index :", write_index(), "répliques dites à l'oral")
        return
    sub = json.loads(GP.call("/v1/user/subscription"))
    left = sub["character_limit"] - sub["character_count"]
    if chars > min(left, a.max_chars): raise SystemExit("refus : %d caractères demandés, plafond %d (--max-chars) et %d restants" % (chars, a.max_chars, left))
    vids, spent = voice_ids(), 0
    for v, t in todo:
        for k in range(3):
            try: spent += make(v, t, vids[v]); break
            except Exception as e:
                if k == 2: raise
                print("   nouvel essai :", e)
        print("ok %-6s %s" % (v, t))
    print("≈ %d caractères dépensés ; index : %d répliques dites à l'oral" % (spent, write_index()))


if __name__ == "__main__":
    main()
