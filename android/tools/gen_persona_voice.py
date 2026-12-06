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
  python android/tools/gen_persona_voice.py --norm grin                   remet les répliques au niveau commun (−16 LUFS), gratuit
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
        # COLÈRE (demande du propriétaire : contrarié ou furieux = il sort de son personnage, plus grave, robot effrayant) : -3 demi-tons sans garder les formants,
        # puis le robot marqué. Répliques concernées : RAGE ci-dessous (même liste d'humeurs que le portrait, data-mood="rage" dans js/persona_talk.js).
        "fx_rage": "rubberband=pitch=0.84:tempo=1,highpass=f=70,lowpass=f=6000,aeval='val(0)*(0.65+0.35*sin(2*PI*48*t))':c=same,flanger=delay=2:depth=2:regen=30:speed=0.3:width=70,aecho=0.8:0.65:6|11:0.35|0.25,acrusher=bits=10:mix=0.25:mode=log:aa=1,equalizer=f=120:t=q:w=1:g=4,volume=1.35",
        "rage": ["grin.start.revenge.*", "grin.trap_dodged.*", "grin.brilliant_you.*", "grin.blunder_me.*", "grin.reversal_down.*", "grin.end.loss.*", "grin.end.draw.*"],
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
        # direction du propriétaire : calme, clair, presque humain, mesuré, MASCULIN, français neutre, poli mais jamais chaleureux, pas une voix d'assistant
        "desc": ("Original voice for a calm analytical android, a man in his thirties speaking French with a neutral native French accent. Clear, almost human, "
                 "mid-low masculine voice, measured pace, precise diction, polite but never warm, quietly curious, slightly cold. Not a virtual assistant, "
                 "not robotic, no effects. Leaves real silences between sentences. Clean studio recording."),
        "sample": ("Je ne sais rien de ton jeu. Pour l'instant, c'est ton plus grand avantage. ... Tu as choisi la prise. C'était la réponse que j'espérais. "
                   "... Tu m'as battu. C'est une donnée qui m'intéresse beaucoup plus qu'une victoire facile."),
        "settings": {"stability": 0.6, "similarity_boost": 0.8, "style": 0.25, "use_speaker_boost": True},
        # son nom : un reflet de la voix, deux échos courts et faibles
        "fx": "aecho=0.85:0.6:55|110:0.12|0.05",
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
LINE = {   # JEU RÉPLIQUE PAR RÉPLIQUE (Eleven v4) : émotion et ton écrits pour chaque phrase, d'après la direction d'interprétation du propriétaire ; mots inchangés
    # Mittens : deux phrases mal comprises à la transcription (« 1 Elo » -> « un halo », « Brillant… » -> « Brian »)
    "mt_524947f0f9": "[low, mysterious] Je n'ai que 1... [clearly articulated, two syllables] Élo. [pause] Tu n'as rien à craindre… [sweetly, sinister] n'est-ce pas ?",
    "mt_2eb23c731d": "[low, mysterious, clearly articulated] Brillant. [pause] Tu commences à me faire peur. [whispers] Un tout petit peu.",
    "grin.start.first.1": "[theatrical, beckoning, audible smile] Approche, approche ! [leaning in, playful] J'ai besoin de quelqu'un pour mon prochain tour.",
    "grin.start.first.2": "[amused] Tu connais les règles ? [bright] Parfait. [slow, sly, smiling] Tu sauras exactement à quel moment ça tourne mal.",
    "grin.start.first.3": "[welcoming, mock-generous] Fais comme chez toi. [chuckles] Personne n'a dit qu'il fallait bien jouer pour entrer.",
    "grin.start.rematch.2": "[delighted, theatrical] Oh, mais c'est mon partenaire de scène préféré !",
    "grin.start.rematch.3": "[surprised, amused] Encore ? [pause] [conspiratorial] Attends, je vais tâcher de ne pas faire deux fois le même tour.",
    "grin.start.revenge.1": "[smile gone, flat] Ah. [pause] C'est toi. [cold, quiet] On va reprendre là où j'ai cessé de rire.",
    "grin.start.revenge.2": "[slow, cold, no smile] J'ai repensé à notre dernière partie. [pause] Figure-toi que je n'y trouve toujours rien de drôle.",
    "grin.sac.3": "[eager whisper] Allez, prends. [smug, delighted] J'ai répété la suite toute la soirée.",
    "grin.sac.4": "[innocent, too sweet] Tu peux vérifier. [sly] Une prise tout ce qu'il y a de plus honnête…",
    "grin.hysteria.1": "[uncontrollable hysterical laughter] Ha ha ha ha ! [wheezing, out of breath] Non… non, attends… [bursts out again] je peux plus !",
    "grin.hysteria.2": "[cackling wildly] Ha ! Ha ha ha ! [gasping, delighted] Rejoue-le ! [wheezes] Rejoue-le, s'il te plaît !",
    "grin.hysteria.3": "[howling with laughter] Ha ha ha ! [crying with laughter, glitching] Mes circuits… [wheeze] mes circuits !",
    "grin.hysteria.4": "[explodes into hysterical laughter] HA HA HA ! [struggling to breathe] Tu… [giggling] tu l'as fait exprès ?",
    "grin.hysteria.5": "[laughing] Ha ha… [trying to calm down] pardon… [bursts out even harder] HA HA HA !",
    "grin.hysteria.6": "[hysterical, high-pitched laughter] Ha ha ha ! [begging, still laughing] Arrête, je vais me décrocher la mâchoire !",
    "grin.hysteria.7": "[panting, trying to stop] Attends, je respire. [cracks up] Non, je peux pas ! [laughing] Ha ha ha !",
    "grin.trap_hit.1": "[explodes with joy, shouting] OUI ! [catches himself, mock apologetic] Ah, pardon. [suppressing a giggle] Continue, je ne t'interromps plus.",
    "grin.trap_hit.2": "[ecstatic, applauding] Magnifique ! [laughs] Tu as même fait le geste tout seul.",
    "grin.trap_hit.3": "[mock bow, grand] Merci, cher volontaire. [suddenly low, menacing] À mon tour.",
    "grin.trap_dodged.1": "[mock disappointment, sighs] Oh non. [dry] Un spectateur qui connaît les trucs.",
    "grin.trap_dodged.2": "[surprised] Tu ne prends pas ? [pause] [mildly annoyed] Bon. [sighs] Il va falloir travailler un peu, alors.",
    "grin.brilliant_me.1": "[thrilled] Ah, celui-là ! [savoring, slower] Celui-là, il faut le revoir au ralenti.",
    "grin.brilliant_me.2": "[proud, theatrical whisper] Regarde bien. [smug] Il m'a fallu un sacré numéro pour faire tenir tout ça.",
    "grin.brilliant_you.1": "[long pause] [taken aback] … Attends. [realizing] Ah. [pause] [smile drops, cold] Je viens de comprendre. Je retire mon sourire.",
    "grin.brilliant_you.2": "[dry, grudging] Très joli. [bitter] Ça m'aurait fait rire si c'était moi qui l'avais joué.",
    "grin.blunder_you.1": "[gasps with delight] Oh ! [urgent whisper] Non, ne bouge plus. [savoring, dreamy] Je veux me souvenir de cette position.",
    "grin.blunder_you.2": "[bursts out laughing] Ha ! Ha ha ! [still laughing, incredulous] Attends, c'est vraiment ton coup ?",
    "grin.blunder_you.3": "[smug, mocking] D'habitude, c'est moi qui prépare la chute du numéro.",
    "grin.blunder_me.1": "[long pause] [flat, cold] … Non. [quiet, irritated] Ce coup-là, on ne le remet pas au ralenti.",
    "grin.blunder_me.2": "[icy, through clenched teeth] Pas un rire. [pause] Pas. [pause] Un. [pause] Rire.",
    "grin.reversal_up.1": "[triumphant, theatrical] Et voilà ! [grand] C'est maintenant que j'entre en scène.",
    "grin.reversal_up.2": "[mocking, sweetly cruel] J'espère que tu as bien profité de ton petit moment de gloire.",
    "grin.reversal_down.1": "[uneasy, smile fading] Ah. [pause] [dry] On s'écarte un peu du programme, là.",
    "grin.reversal_down.2": "[forced cheer, tense] Très bien ! [cold undertone] On va voir ce que ça donne quand c'est toi qui tiens la scène.",
    "grin.promo_me.1": "[ringmaster, booming, delighted] Mesdames et messieurs, une nouvelle vedette !",
    "grin.promo_you.1": "[mock surprise] Oh, une invitée de dernière minute ! [sarcastic] Fais-lui une place.",
    "grin.under_you.1": "[genuinely delighted] Ah ! [impressed, playful] Quelqu'un qui sait encore surprendre son public.",
    "grin.endgame.1": "[quiet, intimate, slightly menacing] Tout le monde est parti. [pause] Il ne reste que nous deux et ces quelques pièces.",
    "grin.endgame.2": "[wistful, then sly] Ah, la finale… [low] Plus de décor où cacher les ficelles.",
    "grin.sig.hang.1": "[amused, patronizing] Mais si, elle est bien en prise. [teasing] Tu peux te rapprocher de l'écran si tu veux.",
    "grin.sig.hang.2": "[slow, sly] Tu l'as vue. Bien. [menacing whisper] Maintenant, demande-toi pourquoi je l'ai laissée là.",
    "grin.sig.retreat.1": "[playful, quick] Hop ! On rembobine un peu. [innocent] Ne t'occupe pas de moi.",
    "grin.sig.retreat.2": "[mock farewell] Oh, je m'en vais. [pause] [sly] Enfin… presque.",
    "grin.end.win.1": "[grand, bowing] Mesdames et messieurs… [mocking, gentle] le volontaire peut regagner sa place.",
    "grin.end.win.2": "[satisfied sigh] Ah, quelle fin ! [mock regret] Dommage qu'on ne soit que deux à l'avoir vue.",
    "grin.end.win_combo.1": "[conspiratorial] Tu veux connaître le truc ? Remonte de quelques coups. [chuckles] Tu vas avoir envie de rire, toi aussi.",
    "grin.end.win_combo.2": "[savoring, smug] La meilleure partie du numéro ? [slow, delighted] Le moment où tu pensais encore que j'avais raté mon coup.",
    "grin.end.loss.1": "[long silence] [flat, quiet, final] … Rideau.",
    "grin.end.loss.2": "[cold, sincere, no smile] Bien joué. [dry] Et ne gâche pas ça en me demandant de sourire.",
    "grin.end.draw.1": "[outraged, theatrical] Comment ça, pas de gagnant ?! [indignant] Mais j'avais préparé une sortie !",
    "grin.end.draw.2": "[deadpan, sarcastic] Tout ça pour finir sur un silence gênant. [sighs] Formidable.",
    "titan.start.first.1": "[deep, calm, slow, clearly articulated] Prends. De la place. [pause] Tant qu'il en reste.",
    "titan.start.first.2": "[deep, matter-of-fact] Installe ton jeu. [pause] Je vais le démonter.",
    "titan.start.rematch.2": "[deep, dry, faint approval] Encore debout. [pause] Bien.",
    "titan.start.revenge.1": "[deep, cold, measured] Tu as trouvé la faille. [pause] Je l'ai fermée.",
    "titan.lock.1": "[deep, slow, satisfied] Le centre est fermé.",
    "titan.lock.2": "[deep, quiet satisfaction] Rien ne passe. [pause] Très bien.",
    "titan.brilliant_you.1": "[deep, grudging respect] Solide. [pause] Je l'admets.",
    "titan.brilliant_you.2": "[deep, measured] Bien vu. [pause] Continue.",
    "titan.blunder_you.1": "[deep, cold, low] Une brèche.",
    "titan.blunder_you.2": "[deep, flat, final] Mauvais choix.",
    "titan.blunder_me.1": "[deep, controlled, self-critical] Mon erreur. [pause] À moi de la réparer.",
    "titan.reversal_up.1": "[deep, slow, heavy] Je reprends le terrain.",
    "titan.reversal_down.1": "[deep, calm, unbothered] L'avantage est à toi. [pause] Garde-le.",
    "titan.promo_me.1": "[deep, matter-of-fact] Le pion est passé.",
    "titan.promo_you.1": "[deep, calm] Bien. [pause] Il faudra la garder.",
    "titan.under_you.1": "[deep, faintly curious] Un choix inhabituel.",
    "titan.endgame.1": "[deep, focused, slow] Maintenant, chaque case compte.",
    "titan.endgame.2": "[deep, measured] Moins de pièces. [pause] Moins de place pour l'erreur.",
    "titan.end.win.1": "[deep, calm, almost gentle] Tu peux relâcher la pression.",
    "titan.end.win.2": "[deep, quiet, final] C'est terminé.",
    "titan.end.loss.1": "[deep, calm, respectful] Tu m'as battu. [pause] Rien à redire.",
    "titan.end.loss.2": "[deep, steady, dignified] Défaite. [pause] Je l'assume.",
    "titan.end.draw.1": "[deep, measured] Égalité. [pause] Nous en resterons là.",
    "echo.start.nodata.1": "[calm, clear] Je ne sais rien de ton jeu. [pause] [faint cool smile] Pour l'instant, c'est ton plus grand avantage.",
    "echo.start.nodata.2": "[calm, curious] C'est notre première partie enregistrée. [measured] J'aimerais voir comment tu réagis quand tu n'as plus ton coup favori.",
    "echo.start.reset.1": "[calm, neutral] Mon historique est vide. [slightly amused] Tu as de nouveau l'avantage de la surprise.",
    "echo.opening.1": "[calm, knowing] Tu connais bien cette position. [pause] D'ordinaire, tu la regardes de l'autre côté.",
    "echo.opening.2": "[polite, quiet intent] Tu reconnais l'ouverture ? [pause] À présent, c'est à toi d'y répondre.",
    "echo.trap_hit.1": "[calm, quietly satisfied] Tu as choisi la prise. [pause] C'était la réponse que j'espérais.",
    "echo.trap_hit.2": "[analytical, interested] C'est exactement le coup que je voulais examiner.",
    "echo.trap_dodged.1": "[thoughtful] Tu as préféré attendre. [pause] Je dois en tenir compte.",
    "echo.endgame.1": "[calm, appreciative] Nous y voilà. [measured] J'aime cette phase : il est plus facile d'isoler les erreurs.",
    "echo.endgame.2": "[calm, curious] La finale. Voyons ce que tu fais quand il ne reste plus grand-chose.",
    "echo.brilliant_you.1": "[sincere, slightly surprised] Je n'avais pas accordé assez d'importance à cette possibilité. [pause] Bien vu.",
    "echo.brilliant_you.2": "[genuinely curious] Intéressant. [pause] J'aimerais savoir comment tu as trouvé ce coup.",
    "echo.brilliant_me.1": "[calm, understated pride] Je te laisse examiner celui-là. [pause] Il mérite quelques minutes.",
    "echo.blunder_you.1": "[calm, probing, genuinely curious] Qu'est-ce qui t'a fait choisir ce coup ?",
    "echo.blunder_you.2": "[measured, cool] Reviens sur cette position après la partie. [pause] Elle en vaut la peine.",
    "echo.blunder_me.1": "[candid, matter-of-fact] Mauvaise évaluation de ma part. [pause] Je ne peux pas imputer celle-là à ton jeu.",
    "echo.reversal_up.1": "[calm, analytical] L'avantage vient de changer de camp. [thoughtful] Il faudra retrouver le coup qui nous a amenés ici.",
    "echo.reversal_down.1": "[calm, self-critical] Tu as repris l'avantage. [pause] Je dois revoir ma façon de jouer cette position.",
    "echo.promo_me.1": "[calm] Promotion. [measured] Voyons ce qu'il reste à calculer.",
    "echo.promo_you.1": "[calm, attentive] Ton pion est arrivé au bout. [pause] Je vais devoir en tenir compte.",
    "echo.under_you.1": "[intrigued] Intéressant. [pause] Tu as renoncé à une dame de ton plein gré.",
    "echo.end.win.1": "[polite, cool] Merci pour la partie. [quietly ominous] La prochaine ne commencera pas tout à fait de zéro.",
    "echo.end.win.2": "[thoughtful, measured] Il y a quelque chose dans cette partie que je veux revoir. [calm, ominous] Je te retrouverai avec un peu plus d'informations.",
    "echo.end.loss.1": "[calm, genuinely interested] Tu m'as battu. [pause] C'est une donnée qui m'intéresse beaucoup plus qu'une victoire facile.",
    "echo.end.loss.2": "[sincere, composed] Bien joué. [pause] C'est à moi de comprendre où mon analyse a échoué.",
    "echo.end.draw.1": "[calm, reflective] Aucun de nous n'a trouvé mieux. [pause] Cette partie mérite d'être revue.",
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


LUFS = -16.0      # niveau commun des voix (la musique de G.R.I.N. est à −14 LUFS, jouée bien plus bas) ; crête vraie −1,5 dB


def norm_mp3(mp3):
    """normalisation de sonie en deux passes (loudnorm linéaire : aucun effet de pompage sur une phrase courte)"""
    m = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", "pipe:0", "-af", "loudnorm=I=%g:TP=-1.5:LRA=11:print_format=json" % LUFS, "-f", "null", "-"],
                       input=mp3, capture_output=True, check=True).stderr.decode("utf-8", "ignore")
    j = json.loads(m[m.rindex("{"):m.rindex("}") + 1])
    af = ("loudnorm=I=%g:TP=-1.5:LRA=11:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s:linear=true"
          % (LUFS, j["input_i"], j["input_tp"], j["input_lra"], j["input_thresh"], j["target_offset"]))
    return subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-af", af, "-ar", "44100", "-b:a", "128k", "-f", "mp3", "pipe:1"], input=mp3, capture_output=True, check=True).stdout


def norm(a):
    """remet au niveau commun les répliques déjà enregistrées (gratuit : aucun appel ElevenLabs), puis les réimporte"""
    out = os.path.join(ART, a.norm, "lignes")
    for n in sorted(os.listdir(out)):
        if not n.endswith(".mp3"): continue
        f = os.path.join(out, n); raw = open(f, "rb").read()            # lire AVANT d'ouvrir en écriture
        if raw: new = norm_mp3(raw); open(f, "wb").write(new)
    print("%s : répliques normalisées à %g LUFS" % (a.norm, LUFS))
    if VOICES[a.norm].get("mind"): return import_mittens(out)
    subprocess.run([sys.executable, os.path.join(HERE, "persona_voice.py"), "import", out], check=False)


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
        if any(fnmatch.fnmatch(k, p) for p in V.get("rage", ())): fx = V["fx_rage"]
        if fx:
            mp3 = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-af", fx, "-b:a", "128k", "-f", "mp3", "pipe:1"], input=mp3, capture_output=True, check=True).stdout
        mp3 = norm_mp3(mp3)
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
    ap.add_argument("--gen"); ap.add_argument("--check"); ap.add_argument("--only"); ap.add_argument("--force", action="store_true"); ap.add_argument("--fort", action="store_true"); ap.add_argument("--bot"); ap.add_argument("--norm")
    a = ap.parse_args()
    if a.design: a.bot = a.design; return design(a)
    if a.create: a.bot = a.create; return create(a)
    if a.gen: a.bot = a.gen; return gen(a)
    if a.check: a.bot = a.check; return check(a)
    if a.norm: return norm(a)
    return dry(a)


if __name__ == "__main__":
    main()
