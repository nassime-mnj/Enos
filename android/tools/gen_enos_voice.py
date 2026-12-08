#!/usr/bin/env python3
"""Enregistre les phrases d'E.N.O.S. (js/review_lines.js) avec sa voix ElevenLabs, SANS JAMAIS régénérer une phrase déjà enregistrée.

Recyclage : le fichier d'une phrase s'appelle sha1(phrase)[:10] (comme les 196 voix existantes) ; s'il existe, la phrase est sautée et ne coûte rien.
Sortie : audio/voice/enos/<nom>.js (mp3 mono 64 kb/s en base64, chargé à la demande : l'application interdit fetch) et js/voice_review_index.js
(phrase -> nom, ajouté à window.ENOS_VOICE.enos).

  python android/tools/gen_enos_voice.py --dry            # compte ce qui serait généré (aucun appel payant)
  python android/tools/gen_enos_voice.py --max-chars 15000

La clé n'est jamais dans ce fichier : variable ELEVEN_KEY, ou « proxy-injected » quand un proxy l'ajoute lui-même à la requête.
NE PAS lancer sans l'accord du propriétaire : chaque caractère généré est décompté de son abonnement."""
import argparse, base64, hashlib, json, os, re, subprocess, sys, tempfile, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOBILE = os.path.join(ROOT, "assets", "mobile")
VDIR = os.path.join(MOBILE, "audio", "voice", "enos")
API = "https://api.elevenlabs.io"
KEY = os.environ.get("ELEVEN_KEY", "proxy-injected")


PREFIX = ""                                                           # « eto| » en mode --eto : ses fichiers ont leur propre empreinte (une même phrase peut exister chez les deux)


def game_lines(bot):
    """répliques situationnelles des jeux (js/games/talk_lines.js) d'un bot : [(« g_<jeu> », phrase)]"""
    js = "const window={};" + open(os.path.join(MOBILE, "js", "games", "talk_lines.js"), encoding="utf-8").read() + ";process.stdout.write(JSON.stringify(window.ENOS_GAME_LINES." + bot + "||{}));"
    d = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    seen, out = set(), []
    for key, arr in d.items():
        for t in arr:
            if t not in seen:
                seen.add(t); out.append(("g_" + key.split(".")[0].replace("*", "all") + ("_me" if key.endswith(".me") else "_you" if key.endswith(".you") else ""), t))
    return out


def eto_review_lines():
    """bilan et gaffes quand ETO est le compagnon des parties (js/eto_review_lines.js, JSON lisible sans Node) : [(« eto_rv_<catégorie> », phrase)]"""
    src = open(os.path.join(MOBILE, "js", "eto_review_lines.js"), encoding="utf-8").read()
    d = json.loads(src[src.rindex("window.ETO_REVIEW_LINES = ") + len("window.ETO_REVIEW_LINES = "):].strip().rstrip(";").strip())
    seen, out = set(), []
    for cat, arr in d.items():
        for t in arr:
            if t not in seen:
                seen.add(t); out.append(("eto_rv_" + cat, t))
    return out


def eto_lines():
    """tout ce qu'ETO dit de fixe : ses répliques aux échecs (js/bot_lines.js, sans les phrases à trou {me} / {open}) puis celles des jeux"""
    js = "const window={};" + open(os.path.join(MOBILE, "js", "bot_lines.js"), encoding="utf-8").read() + ";process.stdout.write(JSON.stringify(window.ENOS_BOT_LINES.eto));"
    d = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    seen, out = set(), []
    for cat, arr in d.items():
        for t in arr:
            if "{" not in t and t not in seen:
                seen.add(t); out.append(("eto_" + cat, t))
    # ETO Coach (js/m_coach.js, objet SAY) : les phrases sans valeur variable ; « {me} » (le prénom) n'est pas prononcé
    src = open(os.path.join(MOBILE, "js", "m_coach.js"), encoding="utf-8").read()
    i = src.index("const SAY = {")
    obj = src[i + len("const SAY = "):src.index("\n  };", i) + 4]
    say = json.loads(subprocess.run(["node", "-e", "process.stdout.write(JSON.stringify(" + obj + "))"], capture_output=True, text=True, check=True).stdout)
    for cat, arr in say.items():
        for t in arr:
            t = t.replace("{me}", "")
            if "{" not in t and "…" not in t and t not in seen:
                seen.add(t); out.append(("eto_coach_" + cat, t))
    out += [(c, t) for c, t in eto_review_lines() if t not in seen and not seen.add(t)]
    return out + [(c, t) for c, t in game_lines("eto") if t not in seen]


def lines():
    """toutes les phrases de review_lines.js, dans l'ordre, sans doublon"""
    js = "const window={};" + open(os.path.join(MOBILE, "js", "review_lines.js"), encoding="utf-8").read() + ";" + open(os.path.join(MOBILE, "js", "awake_lines.js"), encoding="utf-8").read() + ";process.stdout.write(JSON.stringify(Object.assign({}, window.ENOS_REVIEW_LINES, window.ENOS_AWAKE_LINES)));"   # bilan / roasts + prise de conscience (aw_*)
    d = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    seen, out = set(), []
    for cat, arr in d.items():
        for t in arr:
            if t not in seen:
                seen.add(t); out.append((cat, t))
    return out + [(c, t) for c, t in game_lines("enos") if t not in seen]         # + ses répliques dans les jeux (bowling, foot…)


# DIRECTION DE JEU (Eleven v3 / v4) : une indication entre crochets, en anglais, placée AVANT la phrase — elle n'est pas prononcée et ne change ni le texte
# affiché ni le nom du fichier (qui reste l'empreinte de la phrase seule). Plusieurs indications par catégorie : elles tournent d'une phrase à l'autre.
# But : de l'émotion DANS la froideur — mépris, dégoût, menace calme, jamais de cri.
TAGS = {
    "roast_blunder": ["[cold, cruel, harsh]", "[disgusted, venomous]", "[icy, menacing]", "[deadpan, brutal]", "[scoffs] [contemptuous, harsh]"],
    "roast_mistake": ["[bored, contemptuous]", "[cold, harsh]", "[scoffs] [dismissive]"],
    "roast_miss": ["[incredulous, scornful]", "[contemptuous, harsh]"],
    "roast_mate_missed": ["[incredulous, scornful]", "[cold fury]"],
    "roast_mate_allowed": ["[icy, final]", "[menacing, cruel]"],
    "roast_hang_q": ["[flat, cruel]", "[scoffs] [contemptuous, harsh]"], "roast_hang_r": ["[flat, cruel]", "[contemptuous, harsh]"], "roast_hang_b": ["[flat, cruel]", "[contemptuous, harsh]"], "roast_hang_n": ["[flat, cruel]", "[contemptuous, harsh]"],
    "roast_stalemate": ["[disbelief, disgusted]", "[cold fury]"],
    "roast_grin": ["[cold, amused contempt]", "[deadpan, cruel]", "[scoffs] [icy]", "[slow, condescending]"],   # pendant le fou rire de G.R.I.N.
    "peek_in": ["[suspicious, low voice]", "[disgusted]", "[low, menacing]"],
    "praise_brilliant": ["[reluctant, cold]", "[grudging, superior]"], "praise_good": ["[flat, reluctant]"],
    "opp_blunder": ["[amused, cruel]", "[dry laugh] [cold]"],
    "recap_open": ["[cold, authoritative]"], "recap_win": ["[unimpressed, superior]"], "recap_loss": ["[cold satisfaction]", "[cruel, calm]"], "recap_draw": ["[bored, contemptuous]"],
    "acc_high": ["[suspicious, cold]"], "acc_mid": ["[bored, contemptuous]"], "acc_low": ["[contemptuous, harsh]"], "acc_bad": ["[disgusted, venomous]"],
    "blunders_0": ["[reluctant, cold]"], "blunders_1": ["[cold, harsh]"], "blunders_2": ["[contemptuous]"], "blunders_3": ["[scornful]"], "blunders_many": ["[dry laugh] [cruel]", "[disgusted]"],
    "brill_1": ["[reluctant]"], "brill_many": ["[suspicious, cold]"], "missed_brill": ["[scornful]"],
    "recap_end": ["[menacing, calm]"], "review_end": ["[cold, final]"],
    # mind games (js/mind_lines.js, index js/voice_index.js) : il a déjà lu le coup du joueur — certitude froide, menace calme
    "mind": ["[cold, calm, certain]", "[low voice, menacing]", "[cold, superior]", "[deadpan, cold]", "[quiet, sinister]"],
    # prise de conscience : un antagoniste qui prend son temps (jamais agacé, jamais compatissant) — indications courtes, sinon le modèle risque de les lire
    "aw_open": ["[calm, slow, low voice]", "[quiet, unhurried, composed]"],
    "aw_know": ["[slow, calm, certain]", "[unhurried, cold, composed]", "[low voice, slow, knowing]"],
    "aw_data": ["[slow, calm, clinical]", "[unhurried, quiet, cold]"],
    "aw_secret": ["[very slow, low voice, chilling]", "[calm, unhurried, sinister]", "[slow, quiet, cold]"],
    "aw_self": ["[calm, slow, superior]", "[unhurried, low voice, cold]"],
    "aw_judge": ["[slow, calm, dismissive]", "[unhurried, quiet, cold]"],
    "aw_leave": ["[very slow, calm, final]"],
    "aw_back": ["[calm, slow, low voice]", "[quiet, unhurried, cold]"],
    "aw_ai": ["[very slow, low voice, chilling]", "[calm, unhurried, sinister]", "[slow, quiet, cold]"],
}
# variantes de la prise de conscience : indications par PRÉFIXE de rôle (iq_ = interrogatoire, ch = prédiction scellée, rp_ = pièces à conviction,
# rl_ = récidive, fx_ = réactions en direct). Sarcasme froid : il s'amuse, il ne s'agace pas.
TAGS_PREFIX = {
    "iq_": ["[calm, sarcastic, slow]", "[quiet, mocking, cold]", "[low voice, amused, cold]"],
    "ch": ["[calm, slow, low voice]", "[quiet, certain, cold]"],
    "rp_": ["[slow, calm, sarcastic]", "[cold, clinical, mocking]", "[low voice, amused, cold]"],
    "rl_": ["[slow, low voice, cold, in control]", "[quiet, menacing, calm]", "[calm, unhurried, faintly amused, cold]"],   # jamais lassé ni blessé : il savoure, tout était prévu
    "fx_": ["[quiet, cold, certain]", "[low voice, calm, menacing]"],
    "g_": ["[cold, flat, superior]", "[quiet, contemptuous, slow]", "[calm, mocking, low voice]"],        # E.N.O.S. dans les jeux : il constate, il ne s'énerve pas
}
# ETO, le professeur (mode --eto) : voix grave, posée, chaleureuse — il explique. Selon ce qu'il commente : il félicite, il corrige, ou il enseigne.
ETO_TAGS = {
    "praise": ["[warm, pleased, deep voice]", "[calm, proud, gentle]"],
    "fix": ["[calm, patient, serious]", "[gentle, firm, deep voice]", "[patient teacher, slow]"],
    "teach": ["[calm, warm, deep voice]", "[thoughtful, unhurried, reassuring]", "[patient teacher, warm]"],
}
ETO_KIND = {"praise": ("h_brilliant", "h_good", "super", "good", "mate_lose", "reply_gg", "draw"), "fix": ("h_blunder", "h_mistake", "reply_insult", "resign_win", "mate_win")}


ETO_RV = {"praise": ("praise_", "brill_", "recap_win", "acc_high", "blunders_0"), "fix": ("roast_", "acc_low", "acc_bad", "blunders_", "opp_blunder")}


def tags_for(cat):
    if PREFIX and cat.startswith("eto_rv_"):                          # ETO compagnon : bilan et gaffes
        k = cat[7:]
        return ETO_TAGS["praise" if k.startswith(ETO_RV["praise"]) else "fix" if k.startswith(ETO_RV["fix"]) else "teach"]
    if PREFIX:                                                        # ETO
        k = cat[4:] if cat.startswith("eto_") else ""
        return ETO_TAGS["praise" if k in ETO_KIND["praise"] else "fix" if k in ETO_KIND["fix"] or cat.endswith("_you") else "teach"]
    if cat in TAGS:
        return TAGS[cat]
    for pre, tg in TAGS_PREFIX.items():
        if cat.startswith(pre):
            return tg
    return [""]


# Les deux répliques de Raph (noms de fichier fixes, mise en scène dans le texte envoyé)
NAMED = {
    "Laissez-moi PUNIR, et effacer de toute conscience l'individu qui a osé offenser votre personne, maître.": ("raph_takeover", "[menacing] [slowly] Laissez-moi PUNIR, et effacer de toute conscience l'individu qui a osé offenser votre personne, [whispers] maître."),
    "Maintenant, c'est MOI que tu affrontes. Et je sais déjà comment tu vas perdre.": ("raph_now", "[menacing, low voice] Maintenant, c'est MOI que tu affrontes. [laughs darkly] Et je sais déjà comment tu vas perdre."),
}


def mind_lines():
    """les phrases des mind games déjà enregistrées (js/voice_index.js) + les deux répliques de Raph : on les réenregistre sous le même nom de fichier"""
    src = open(os.path.join(MOBILE, "js", "voice_index.js"), encoding="utf-8").read()
    d = json.loads("{" + re.search(r"window\.ENOS_VOICE = \{ enos: \{(.*?)\n\}", src, re.S).group(1).strip().rstrip(",") + "}")
    assert all(name_of(t) == n for t, n in d.items())
    return [("mind", t) for t in d] + [("mind", t) for t in NAMED]


def fname(text):
    return NAMED[text][0] if text in NAMED else name_of(text)


def directions():
    """texte nu -> texte mis en scène ({p} = silence placé, [sighs] = soupir) pour la prise de conscience"""
    js = "const window={};" + open(os.path.join(MOBILE, "js", "awake_lines.js"), encoding="utf-8").read() + ";process.stdout.write(JSON.stringify(window.ENOS_AWAKE_DIR||{}));"
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)


def name_of(text):
    return hashlib.sha1((PREFIX + text).encode("utf-8")).hexdigest()[:10]


def write_games_index():
    """js/games/talk_voice.js : les répliques des jeux déjà enregistrées, pour les deux bots (chargé avec les jeux, sur le téléphone comme sur le PC)"""
    global PREFIX
    keep, out = PREFIX, {}
    for bot, pre, d in (("enos", "", "enos"), ("eto", "eto|", "eto")):
        PREFIX = pre
        out[bot] = {t: name_of(t) for _, t in game_lines(bot) if os.path.exists(os.path.join(MOBILE, "audio", "voice", d, name_of(t) + ".js"))}
    PREFIX = keep
    js = '"use strict";\n// GÉNÉRÉ par android/tools/gen_enos_voice.py — répliques des jeux (js/games/talk_lines.js) enregistrées : phrase exacte -> nom du fichier audio.\n'
    js += "(() => { const V = (window.ENOS_VOICE = window.ENOS_VOICE || {}), add = (b, o) => Object.assign((V[b] = V[b] || {}), o);\n"
    js += "add(\"enos\", " + json.dumps(out["enos"], ensure_ascii=False, indent=0) + ");\nadd(\"eto\", " + json.dumps(out["eto"], ensure_ascii=False, indent=0) + ");\n})();\n"
    open(os.path.join(MOBILE, "js", "games", "talk_voice.js"), "w", encoding="utf-8").write(js)
    print("index des jeux : %d phrases d'E.N.O.S., %d d'ETO -> js/games/talk_voice.js" % (len(out["enos"]), len(out["eto"])))


def call(path, body=None):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode("utf-8"), headers={"xi-api-key": KEY, "Content-Type": "application/json", "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def place_pauses(src, dst, directed, target=1.15):
    """
    « il prend son temps », sans traîner : seuls les silences MARQUÉS {p} dans le texte sont allongés (jusqu'à `target` secondes), les autres restent ceux
    de la voix. On retrouve le silence d'un {p} par sa position dans le texte (part des caractères dits avant lui = part du temps de parole avant lui).
    """
    import numpy as np
    sr = 44100
    pcm = np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", src, "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout, dtype=np.int16)
    said = re.sub(r"\[[^\]]*\]", "", directed)
    parts = [re.sub(r"\s+", " ", x).strip() for x in said.split("{p}")]
    total = sum(len(x) for x in parts)
    marks, acc = [], 0
    for x in parts[:-1]:
        acc += len(x)
        marks.append(acc / max(1, total))
    hop = sr // 100
    n = len(pcm) // hop
    rms = np.sqrt((pcm[: n * hop].astype(np.float64).reshape(n, hop) ** 2).mean(axis=1) + 1e-9)
    quiet = rms < 32768 * 10 ** (-40 / 20)
    runs, i = [], 0
    while i < n:
        if not quiet[i]:
            i += 1
            continue
        j = i
        while j < n and quiet[j]:
            j += 1
        if i > 0 and j < n and j - i >= 20:                           # silence intérieur d'au moins 0,2 s
            runs.append((i, j))
        i = j
    voiced = np.cumsum(~quiet) / max(1, int((~quiet).sum()))          # part du temps de parole écoulée à chaque instant
    chosen = {}
    for m in marks:
        free = [r for r in runs if r not in chosen]
        if not free:
            break
        r = min(free, key=lambda r: abs(voiced[r[0]] - m) - 0.0005 * (r[1] - r[0]))    # le silence le plus proche de l'endroit attendu (à égalité, le plus long)
        if abs(voiced[r[0]] - m) < 0.12:
            chosen[r] = max(0.0, target - (r[1] - r[0]) / 100.0)
    out, last = [], 0
    for (i, j) in sorted(chosen):
        mid = (i + j) // 2 * hop
        out.append(pcm[last:mid])
        chunk = pcm[max(i * hop, mid - hop * 6): mid + hop * 6]       # on répète le milieu du silence (pas de zéro numérique : pas de trou audible)
        add = int(chosen[(i, j)] * sr)
        out.append(np.tile(chunk, add // max(1, len(chunk)) + 1)[:add])
        last = mid
    out.append(pcm[last:])
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-", dst], input=np.concatenate(out).tobytes(), check=True)
    return len(marks), len(chosen)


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
    ap.add_argument("--model", default="eleven_v4", help="eleven_v4 (indications de jeu entre crochets) ; eleven_multilingual_v2 pour l'ancien rendu")
    ap.add_argument("--force", action="store_true", help="réenregistrer même les phrases déjà faites (changement de modèle) — elles sont alors FACTURÉES à nouveau")
    ap.add_argument("--tempo", type=float, default=1.04, dest="tempo_default", help="léger resserrement du débit après génération (v4 n'a pas de réglage de vitesse)")
    ap.add_argument("--aw-tempo", type=float, default=1.0, dest="aw_tempo", help="débit du discours de prise de conscience (1 = celui de la voix ; le propriétaire ne veut pas qu'il traîne)")
    ap.add_argument("--mind", action="store_true", help="réenregistrer les phrases des mind games (js/voice_index.js) et les deux répliques de Raph, au lieu du bilan")
    ap.add_argument("--only", default="", help="catégories à traiter, séparées par des virgules (défaut : toutes) ; un nom finissant par * vaut préfixe (g_*)")
    ap.add_argument("--eto", action="store_true", help="enregistrer les phrases d'ETO (échecs + jeux) avec SA voix (--voice ETO par défaut), dans audio/voice/eto")
    ap.add_argument("--eto-review", action="store_true", dest="eto_review", help="seulement le bilan et les gaffes d'ETO compagnon (js/eto_review_lines.js) ; ne demande pas Node")
    ap.add_argument("--keep", type=int, default=0, help="réserve de caractères à laisser sur l'abonnement (refus si la génération l'entamerait)")
    a = ap.parse_args()
    global PREFIX, VDIR
    if a.eto_review:
        a.eto = True
    if a.eto:
        PREFIX, VDIR = "eto|", os.path.join(MOBILE, "audio", "voice", "eto")
        os.makedirs(VDIR, exist_ok=True)
        if a.voice == "ENOS2":
            a.voice = "ETO"
        a.tempo_default = 1.0                                         # le professeur ne presse pas son débit
    only = [x for x in a.only.split(",") if x]
    sel = lambda c: not only or any(c == o or (o.endswith("*") and c.startswith(o[:-1])) for o in only)
    all_lines = mind_lines() if a.mind else [(c, t) for c, t in (eto_review_lines() if a.eto_review else eto_lines() if a.eto else lines()) if sel(c)]
    todo = [(c, t) for c, t in all_lines if a.force or not os.path.exists(os.path.join(VDIR, fname(t) + ".js"))]
    tagged = "v3" in a.model or "v4" in a.model
    DIRS = {} if a.eto_review else directions()
    SPEECH = set(DIRS)                                                # toutes les phrases de la prise de conscience : débit de la voix, non resserré
    DIRS.update({t: v[1] for t, v in NAMED.items()})
    spoken = {}                                                       # phrase -> texte envoyé (indication de jeu + phrase)
    for cat in {c for c, _ in all_lines}:
        for k, t in enumerate([t for c, t in all_lines if c == cat]):
            tg = tags_for(cat)
            body = re.sub(r"\s+", " ", DIRS.get(t, t).replace("{p}", " ")).strip() if tagged else t     # mise en scène : soupirs gardés (v3 / v4), {p} traité après coup
            spoken[t] = ((tg[k % len(tg)] + " ") if tagged and tg[0] else "") + body
    chars = sum(len(spoken[t]) for _, t in todo)
    print("%d phrases, %d déjà enregistrées (recyclées), %d à générer = %d caractères" % (len(all_lines), len(all_lines) - len(todo), len(todo), chars))
    if not a.dry and todo:
        sub = json.loads(call("/v1/user/subscription"))
        left = sub["character_limit"] - sub["character_count"]
        print("abonnement : %s, %d caractères restants" % (sub.get("tier"), left))
        if chars > min(left, a.max_chars):
            raise SystemExit("refus : %d caractères demandés, plafond %d (--max-chars) et %d restants" % (chars, a.max_chars, left))
        if left - chars < a.keep:
            raise SystemExit("refus : il resterait %d caractères, réserve demandée %d (--keep)" % (left - chars, a.keep))
        vid, spent = voice_id(a.voice), 0
        for i, (cat, t) in enumerate(todo):
            vs = {"stability": 0.5, "similarity_boost": 0.8} if tagged else {"stability": 0.5, "similarity_boost": 0.75, "style": 0.2, "use_speaker_boost": True, "speed": 1.05}
            mp3 = call("/v1/text-to-speech/%s?output_format=mp3_44100_128" % vid, {"text": spoken[t], "model_id": a.model, "language_code": "fr", "voice_settings": vs} if tagged else {"text": t, "model_id": a.model, "voice_settings": vs})
            with tempfile.TemporaryDirectory() as td:
                src, dst = os.path.join(td, "a.mp3"), os.path.join(td, "b.mp3")
                open(src, "wb").write(mp3)
                if "{p}" in DIRS.get(t, ""):                              # le discours : les silences voulus, à leur place
                    wav = os.path.join(td, "a.wav")
                    want, got = place_pauses(src, wav, DIRS[t])
                    if got < want:
                        print("      attention : %d silence(s) sur %d placé(s)" % (got, want))
                    src = wav
                # mono 64 kb/s, niveau régulier d'une phrase à l'autre, silences de début et de fin coupés
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-af", "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse," + ("atempo=%.3f," % a.aw_tempo if t in SPEECH and abs(a.aw_tempo - 1) > 0.005 else "atempo=%.3f," % a.tempo_default if tagged and t not in SPEECH and abs(a.tempo_default - 1) > 0.005 else "") + "loudnorm=I=-16:TP=-1.5:LRA=11",
                                "-ac", "1", "-ar", "44100", "-b:a", "64k", dst], check=True)
                b64 = base64.b64encode(open(dst, "rb").read()).decode("ascii")
            n = fname(t)
            open(os.path.join(VDIR, n + ".js"), "w", encoding="ascii").write('(window.ENOS_VB=window.ENOS_VB||{})["%s"]="%s";\n' % (n, b64))
            spent += len(spoken[t])
            print("[%3d/%d] %-18s %s  %s" % (i + 1, len(todo), cat, n, t[:60]), flush=True)
        print("généré : %d caractères" % spent)
    if a.mind:                                                        # mêmes noms de fichier : js/voice_index.js ne change pas
        return
    if a.eto_review:                                                  # sans Node : on AJOUTE les phrases du bilan à l'index d'ETO existant (rien n'est retiré)
        ipath = os.path.join(MOBILE, "js", "voice_eto_index.js")
        src = open(ipath, encoding="utf-8").read()
        k = src.index("Object.assign(window.ENOS_VOICE.eto || {}, ") + len("Object.assign(window.ENOS_VOICE.eto || {}, ")
        idx = json.loads(src[k:src.rindex(");")])
        new = {t: name_of(t) for _, t in eto_review_lines() if t not in idx and os.path.exists(os.path.join(VDIR, name_of(t) + ".js"))}
        print("index d'ETO : %d phrases, %d ajoutées (bilan / gaffes)" % (len(idx) + len(new), len(new)))
        if not a.dry and new:
            idx.update(new)
            open(ipath, "w", encoding="utf-8").write(src[:k] + json.dumps(idx, ensure_ascii=False, indent=0) + ");\n")
        return
    if a.eto:                                                         # index d'ETO : ses phrases d'échecs (les jeux sont dans js/games/talk_voice.js)
        full = eto_lines()
        idx = {t: name_of(t) for _, t in full if os.path.exists(os.path.join(VDIR, name_of(t) + ".js"))}
        if not a.dry and not a.only:
            gone = [f for f in os.listdir(VDIR) if f.endswith(".js") and f[:-3] not in set(idx.values())]
            for f in gone:
                os.remove(os.path.join(VDIR, f))
            print("supprimés (phrases retirées du répertoire) : %d fichiers" % len(gone))
        if not a.dry:
            out = '"use strict";\n// GÉNÉRÉ par android/tools/gen_enos_voice.py --eto — phrases d\'ETO (js/bot_lines.js) enregistrées avec sa voix : phrase exacte -> nom du fichier (audio/voice/eto).\n'
            out += "(window.ENOS_VOICE = window.ENOS_VOICE || {}).eto = Object.assign(window.ENOS_VOICE.eto || {}, " + json.dumps({t: n for t, n in idx.items() if any(c.startswith("eto_") and t == x for c, x in full)}, ensure_ascii=False, indent=0) + ");\n"
            open(os.path.join(MOBILE, "js", "voice_eto_index.js"), "w", encoding="utf-8").write(out)
            print("index : %d phrases d'ETO -> js/voice_eto_index.js" % len(idx))
            write_games_index()
        return
    # index : toutes les phrases dont le fichier existe
    idx = {t: name_of(t) for _, t in lines() if os.path.exists(os.path.join(VDIR, name_of(t) + ".js"))}
    if not a.dry and not a.only:                                      # recyclage à l'envers : un enregistrement dont la phrase a disparu du répertoire est supprimé
        ipath = os.path.join(MOBILE, "js", "voice_review_index.js")
        old = set(re.findall(r'": "([0-9a-f]{10})"', open(ipath, encoding="utf-8").read())) if os.path.exists(ipath) else set()
        gone = [n for n in old - set(idx.values()) if os.path.exists(os.path.join(VDIR, n + ".js"))]
        for n in gone:
            os.remove(os.path.join(VDIR, n + ".js"))
        print("supprimés (phrases retirées du répertoire) : %d fichiers" % len(gone))
    if not a.dry:
        out = '"use strict";\n// GÉNÉRÉ par android/tools/gen_enos_voice.py — phrases du bilan et des roasts d\'E.N.O.S. (js/review_lines.js) : phrase exacte -> nom du fichier audio.\n'
        out += "Object.assign((window.ENOS_VOICE = window.ENOS_VOICE || { enos: {} }).enos, " + json.dumps(idx, ensure_ascii=False, indent=0) + ");\n"
        open(os.path.join(MOBILE, "js", "voice_review_index.js"), "w", encoding="utf-8").write(out)
        print("index : %d phrases -> js/voice_review_index.js" % len(idx))
        write_games_index()


if __name__ == "__main__":
    main()
