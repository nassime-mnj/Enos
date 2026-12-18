"""Prépare les données d'apprentissage d'échecs (puzzles + ouvertures) à partir des bases LIBRES de Lichess (CC0).

Usage : python build_learn_data.py <dossier_telechargements>
  puzzle.csv.zst  <- https://database.lichess.org/lichess_db_puzzle.csv.zst
  a.tsv .. e.tsv  <- https://github.com/lichess-org/chess-openings (dossier raw)
Sortie : android/assets/mobile/data/learn_puzzles.js et learn_openings.js (scripts classiques : file:// interdit fetch/modules),
puis copie tout (données + m_learn.js, plateau, sons, pièces) dans static/learn/ pour la version PC : la source reste android/assets/mobile.
`python build_learn_data.py --sync` ne refait que la copie (après une modification de m_learn.js). Outil de développement : zstandard n'est PAS embarqué dans ENOS.exe.
"""
import csv, io, json, os, random, re, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(ROOT, "android", "assets", "mobile")
PC = os.path.join(ROOT, "static", "learn")
OUT_DIRS = [os.path.join(MOBILE, "data")]
PER_BUCKET = 38                      # puzzles gardés par (tranche de 100 Elo x thème principal)
MIN_PLAYS, MIN_POP = 400, 85
# thèmes enseignés (id Lichess -> libellé français) ; l'ordre fixe l'indice stocké dans les puzzles
THEMES = {
    "mateIn1": "Mat en 1", "mateIn2": "Mat en 2", "mateIn3": "Mat en 3", "fork": "Fourchette", "pin": "Clouage", "skewer": "Enfilade",
    "discoveredAttack": "Attaque à la découverte", "hangingPiece": "Pièce en prise", "trappedPiece": "Pièce piégée", "sacrifice": "Sacrifice",
    "backRankMate": "Mat du couloir", "smotheredMate": "Mat étouffé", "deflection": "Déviation", "attraction": "Attraction", "clearance": "Dégagement",
    "intermezzo": "Coup intermédiaire", "doubleCheck": "Double échec", "quietMove": "Coup tranquille", "endgame": "Finale", "advancedPawn": "Pion avancé",
    "promotion": "Promotion", "zugzwang": "Zugzwang", "defensiveMove": "Défense", "exposedKing": "Roi exposé", "xRayAttack": "Rayons X",
    "capturingDefender": "Prise du défenseur", "interference": "Interférence", "kingsideAttack": "Attaque à l'aile roi", "queensideAttack": "Attaque à l'aile dame",
    "opening": "Ouverture", "middlegame": "Milieu de partie", "short": "Court", "long": "Long", "crushing": "Écrasant", "advantage": "Avantage", "equality": "Égalité",
}
KEEP = list(THEMES)


def puzzles(path):
    import zstandard
    rnd = random.Random(1337)
    buckets = {}
    with open(path, "rb") as fh, zstandard.ZstdDecompressor().stream_reader(fh) as rd:
        for row in csv.DictReader(io.TextIOWrapper(rd, encoding="utf-8")):
            try:
                rating, pop, plays = int(row["Rating"]), int(row["Popularity"]), int(row["NbPlays"])
            except ValueError:
                continue
            if plays < MIN_PLAYS or pop < MIN_POP:
                continue
            th = [t for t in row["Themes"].split() if t in THEMES]
            if not th:
                continue
            main = next((t for t in th if t not in ("opening", "middlegame", "endgame", "short", "long", "crushing", "advantage", "equality")), th[0])
            buckets.setdefault((rating // 100, main), []).append((row["PuzzleId"], row["FEN"], row["Moves"], rating, th, row["OpeningTags"].split()[0] if row["OpeningTags"] else ""))
    out = []
    for key in sorted(buckets):
        lst = buckets[key]
        rnd.shuffle(lst)
        out += lst[:PER_BUCKET]
    out.sort(key=lambda p: p[3])
    return out


def openings(folder):
    seen, out = set(), []
    for f in "abcde":
        with open(os.path.join(folder, f + ".tsv"), encoding="utf-8") as fh:
            for row in csv.DictReader(fh, delimiter="\t"):
                moves = re.sub(r"\d+\.\s*", "", row["pgn"]).split()
                key = " ".join(moves)
                if key in seen:
                    continue
                seen.add(key)
                out.append([row["eco"], row["name"], key])
    return out


def write(name, var, data):
    for d in OUT_DIRS:
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, name), "w", encoding="utf-8") as fh:
            fh.write("window." + var + "=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")


def sync_pc():
    """Copie les fichiers partagés mobile -> PC (m_learn.js est le même code des deux côtés)."""
    files = [("vendor/chess.js", "chess.js"), ("js/chess_sounds_data.js", "chess_sounds_data.js"), ("js/chess_sound.js", "chess_sound.js"),
             ("js/board.js", "board.js"), ("js/m_learn.js", "m_learn.js"), ("css/chess.css", "chess.css"),
             ("data/learn_puzzles.js", "data/learn_puzzles.js"), ("data/learn_openings.js", "data/learn_openings.js"),
             # Conseiller brillants (chargé à la demande par pc_boot.js) : moteur, cerveau, reconnaissance de capture d'écran
             ("vendor/stockfish_src.js", "stockfish_src.js"), ("vendor/stockfish19_src.js", "stockfish19_src.js"), ("js/chess_local.js", "chess_local.js"), ("js/chess_brain.js", "chess_brain.js"), ("js/chess_review.js", "chess_review.js"),
             ("js/chess_tools.js", "chess_tools.js"), ("js/chess_course.js", "chess_course.js"), ("js/board_scan.js", "board_scan.js"), ("js/m_advisor.js", "m_advisor.js"), ("data/piece_model.js", "data/piece_model.js"),
             # ARÈNE DES BOTS (onglet ⚔ ARÈNE : m_defis.js est le même code que sur le téléphone ; static/learn/arena.js + arena.css sont propres au PC)
             ("img/elixir.png", "img/elixir.png"), ("img/clash_arena.png", "img/clash_arena.png"), ("audio/clash_battle.mp3", "audio/clash_battle.mp3"), ("vendor/mp4-muxer.js", "mp4-muxer.js"), ("js/render_assets.js", "render_assets.js"), ("js/chess_edit_render.js", "chess_edit_render.js"), ("js/chess_edit_scenes.js", "chess_edit_scenes.js"), ("js/chess_edit_simul.js", "chess_edit_simul.js"), ("js/chess_edit_gl.js", "chess_edit_gl.js"), ("js/chess_edit_export.js", "chess_edit_export.js"), ("js/chess_edit_audio.js", "chess_edit_audio.js"), ("js/chess_edit_map.js", "chess_edit_map.js"), ("js/chess_edit_fx.js", "chess_edit_fx.js"), ("js/chess_edit_sfx.js", "chess_edit_sfx.js"), ("js/levy_data.js", "levy_data.js"), ("js/fahh_data.js", "fahh_data.js"), ("js/edit_sfx_data.js", "edit_sfx_data.js"), ("js/edit_fonts_data.js", "edit_fonts_data.js"), ("js/m_chessedit.js", "m_chessedit.js"), ("css/chessedit.css", "chessedit.css"),
             ("js/clips.js", "clips.js"), ("js/m_clips.js", "m_clips.js"), ("js/backup.js", "backup.js"), ("js/m_backup.js", "m_backup.js"), ("js/variants.js", "variants.js"), ("js/m_variants.js", "m_variants.js"), ("css/variants.css", "variants.css"), ("css/badges.css", "badges.css"), ("js/chess4.js", "chess4.js"), ("js/chess4_ai.js", "chess4_ai.js"), ("js/m_royale.js", "m_royale.js"), ("css/royale.css", "royale.css"),
             ("js/m_defis.js", "m_defis.js"), ("js/bot_chat.js", "bot_chat.js"), ("js/bot_meet.js", "bot_meet.js"), ("js/anim_icons.js", "anim_icons.js"), ("js/bot_lines.js", "bot_lines.js"), ("js/ai_bots.js", "ai_bots.js"), ("js/streamer_lines.js", "streamer_lines.js"), ("js/bot_roster.js", "bot_roster.js"), ("js/bot_pick.js", "bot_pick.js"), ("js/m_simul.js", "m_simul.js"), ("js/prime.js", "prime.js"), ("js/m_prime.js", "m_prime.js"), ("data/style_bots.js", "data/style_bots.js")]
    # MIND GAMES d'E.N.O.S. / Mittens (prédictions, répliques) + voix enregistrées d'E.N.O.S. (petits scripts base64 chargés à la demande)
    files += [("js/mind_lines.js", "mind_lines.js"), ("js/voice_index.js", "voice_index.js"), ("js/mind_games.js", "mind_games.js")]
    files += [("audio/raph/fish.mp3", "audio/raph/fish.mp3")]
    files += [("css/enos_theme.css", "enos_theme.css"), ("js/enos_mind_view.js", "enos_mind_view.js"), ("audio/enos/ost.mp3", "audio/enos/ost.mp3"), ("js/eto_mind.js", "eto_mind.js"), ("js/clash_sfx_data.js", "clash_sfx_data.js"), ("audio/eto/ost.mp3", "audio/eto/ost.mp3"), ("audio/grin/ost.mp3", "audio/grin/ost.mp3"), ("js/chess_ost.js", "chess_ost.js")] + [("audio/ost/" + n, "audio/ost/" + n) for n in sorted(os.listdir(os.path.join(MOBILE, "audio", "ost"))) if n.endswith(".mp3")]   # OST « Lethe » des parties (usage perso)   # thème E.N.O.S. + cortex                       # Raph -> E.N.O.S. : musique « fish » (ralenti)
    files += [("js/coach_engine.js", "coach_engine.js"), ("js/m_coach.js", "m_coach.js"), ("css/coach.css", "coach.css")]   # ETO Coach
    files += [("js/m_gamble.js", "m_gamble.js"), ("css/gamble.css", "gamble.css"), ("audio/gamble/luxury.mp3", "audio/gamble/luxury.mp3")]   # GAMBLING (casino) + musique LUXURY (usage perso)
    # BOT « VINYMO & NASKO » : répertoire, index et morceaux de voix (deux voix clonées), moteur, couleurs des orateurs
    files += [("js/duo_lines.js", "duo_lines.js"), ("js/duo_voice.js", "duo_voice.js"), ("js/duo.js", "duo.js"), ("css/duo.css", "duo.css"), ("js/house_bots.js", "house_bots.js"), ("js/persona_engine.js", "persona_engine.js"), ("js/persona_bots.js", "persona_bots.js"), ("js/persona_voice_index.js", "persona_voice_index.js"), ("js/persona_voice.js", "persona_voice.js"), ("js/persona_talk.js", "persona_talk.js"), ("js/persona_play.js", "persona_play.js"), ("css/persona.css", "persona.css"), ("js/glorius.js", "glorius.js"), ("css/glorius.css", "glorius.css"), ("img/glorius/helm.webp", "img/glorius/helm.webp")] + [("audio/glorius/" + n, "audio/glorius/" + n) for n in sorted(os.listdir(os.path.join(MOBILE, "audio", "glorius"))) if n.endswith(".mp3")]   # GLORIUS (1.165) : thème, effets, sons (usage perso)
    # SKINS DE L'ÉCHIQUIER + packs Rocket League / League of Legends (1.171 -> 1.177 ; PC : sélecteur static/learn/pc_skins.js). Les feuilles des packs vont dans css/
    # (elles visent ../img/) et pack_edit_data.js dans js/ (chemin demandé par pack_edit.js). Sons et marques : usage perso (éditions privées seulement).
    files += [("js/skins.js", "skins.js"), ("js/rl.js", "rl.js"), ("js/lol.js", "lol.js"), ("js/pack_edit.js", "pack_edit.js"), ("js/pack_edit_data.js", "js/pack_edit_data.js"),
              ("css/rl.css", "css/rl.css"), ("css/lol.css", "css/lol.css"), ("audio/games/flick/amb_1.ogg", "audio/games/flick/amb_1.ogg")]
    # ENYX, BOUTIQUE, THÈME, ARÈNE CLASSÉE (1.178) : css/eco.css vise ../img/, elle garde donc son sous-dossier
    files += [(n, n.split("/")[1]) for n in ("js/eco.js", "js/rank.js", "js/m_ranked.js", "js/m_shop.js", "js/m_theme.js", "js/cup_games.js", "js/cup_stars.js", "js/cup.js", "js/m_cup.js")] + [("css/eco.css", "css/eco.css"), ("css/cup.css", "css/cup.css")]
    # BOSS E.N.O.S. (1.183 -> 1.186 : faire pat le réveille) : module, calque, canons dessinés, musique (usage perso) et sons ElevenLabs s'ils existent
    files += [("js/stale_bot.js", "stale_bot.js"), ("js/enos_boss.js", "enos_boss.js"), ("css/enos_boss.css", "enos_boss.css"), ("audio/boss/enos_boss.mp3", "audio/boss/enos_boss.mp3"), ("audio/boss/sfx.js", "audio/boss/sfx.js")]
    for d in ("img/boss", "img/skins", "img/rl", "img/lol", "img/eco", "img/rank", "img/cup", "audio/rl", "audio/lol"):
        for root_, _, names in os.walk(os.path.join(MOBILE, *d.split("/"))):
            rel = os.path.relpath(root_, MOBILE).replace(os.sep, "/")
            files += [(rel + "/" + n, rel + "/" + n) for n in sorted(names) if n.endswith((".webp", ".mp3", ".ogg"))]
    files += [("audio/voice/duo/" + n, "audio/voice/duo/" + n) for n in os.listdir(os.path.join(MOBILE, "audio", "voice", "duo")) if n.endswith(".js")]
    # BILAN DE LA PARTIE + voix et roasts d'E.N.O.S. + E.N.O.S. vient voir les gaffes (mêmes fichiers que le téléphone)
    files += [("js/game_review.js", "game_review.js"), ("js/enos_peek.js", "enos_peek.js"), ("js/review_lines.js", "review_lines.js"), ("js/eto_review_lines.js", "eto_review_lines.js"), ("js/voice_review_index.js", "voice_review_index.js"), ("css/review.css", "review.css")]
    files += [("audio/voice/enos/" + n, "audio/voice/enos/" + n) for n in os.listdir(os.path.join(MOBILE, "audio", "voice", "enos")) if n.endswith(".js")]
    # voix d'ETO le professeur (échecs, Coach, jeux) : son index et son dossier
    files += [("js/voice_eto_index.js", "voice_eto_index.js")]
    # voix de Mittens (mind games) : index et dossier (android/tools/gen_persona_voice.py --gen mittens)
    files += [("js/voice_mittens_index.js", "voice_mittens_index.js")]
    if os.path.isdir(os.path.join(MOBILE, "audio", "voice", "mittens")):
        files += [("audio/voice/mittens/" + n, "audio/voice/mittens/" + n) for n in os.listdir(os.path.join(MOBILE, "audio", "voice", "mittens")) if n.endswith(".js")]
    if os.path.isdir(os.path.join(MOBILE, "audio", "voice", "eto")):
        files += [("audio/voice/eto/" + n, "audio/voice/eto/" + n) for n in os.listdir(os.path.join(MOBILE, "audio", "voice", "eto")) if n.endswith(".js")]
    # rencontres entre bots dites à l'oral (android/tools/gen_meet_voice.py) : lecteur, index et morceaux
    files += [("js/meet_voice.js", "meet_voice.js"), ("js/meet_voice_index.js", "meet_voice_index.js"), ("js/bot_rivals.js", "bot_rivals.js")]   # + rivalités entre bots
    if os.path.isdir(os.path.join(MOBILE, "audio", "voice", "meet")):
        files += [("audio/voice/meet/" + n, "audio/voice/meet/" + n) for n in os.listdir(os.path.join(MOBILE, "audio", "voice", "meet")) if n.endswith(".js")]
    # voix préenregistrées du roster principal (android/tools/persona_voice.py import) : audio/voice/persona/<bot>/<identifiant>.js
    PV = os.path.join(MOBILE, "audio", "voice", "persona")
    if os.path.isdir(PV):
        files += [("audio/voice/persona/%s/%s" % (b, n), "audio/voice/persona/%s/%s" % (b, n)) for b in os.listdir(PV) for n in os.listdir(os.path.join(PV, b)) if n.endswith(".js")]
    files += [("img/bots/" + n, "img/bots/" + n) for n in os.listdir(os.path.join(MOBILE, "img", "bots")) if n.endswith(".png")]
    files += [("img/roster/" + n, "img/roster/" + n) for n in os.listdir(os.path.join(MOBILE, "img", "roster")) if n.endswith(".png")]
    # THÈME « OBSIDIAN CRIMSON » partagé téléphone / PC : icônes duotone, polices Inter + Rajdhani, illustrations du kit
    files += [("js/hub_icons.js", "hub_icons.js")] + [("fonts/" + n, "fonts/" + n) for n in os.listdir(os.path.join(MOBILE, "fonts"))] + [("img/ui/" + n, "img/ui/" + n) for n in os.listdir(os.path.join(MOBILE, "img", "ui"))]
    files += [("img/menu/" + n, "img/menu/" + n) for n in os.listdir(os.path.join(MOBILE, "img", "menu")) if n.startswith("cc_") and n.endswith(".png")]
    files += [("img/badges/" + n, "img/badges/" + n) for n in os.listdir(os.path.join(MOBILE, "img", "badges")) if n.endswith(".png")]
    files += [("img/chess/" + n, "img/chess/" + n) for n in os.listdir(os.path.join(MOBILE, "img", "chess")) if n.endswith(".png")]
    # JEUX (mêmes fichiers que le téléphone, mêmes chemins relatifs : js/games/, vendor/three*, img/games/, css/games.css) — rail « Jeux » de la page PC
    files += [("js/games/" + n, "js/games/" + n) for n in os.listdir(os.path.join(MOBILE, "js", "games")) if n.endswith(".js")]
    files += [("vendor/three.min.js", "vendor/three.min.js"), ("vendor/three_extras.js", "vendor/three_extras.js"), ("css/games.css", "css/games.css")]
    for root_, _, names in os.walk(os.path.join(MOBILE, "img", "games")):
        rel = os.path.relpath(root_, MOBILE).replace(os.sep, "/")
        files += [(rel + "/" + n, rel + "/" + n) for n in names if n.endswith((".webp", ".png", ".jpg"))]
    for a, b in files:
        if not os.path.isfile(os.path.join(MOBILE, a)):                  # fichier généré absent de ce poste (ex. data/piece_model.js) : on garde la copie PC existante
            print("ignoré (absent) :", a)
            continue
        os.makedirs(os.path.dirname(os.path.join(PC, b)), exist_ok=True)
        shutil.copyfile(os.path.join(MOBILE, a), os.path.join(PC, b))
    shutil.copyfile(os.path.join(MOBILE, "js", "crashlog.js"), os.path.join(PC, "..", "crashlog.js"))   # journal de plantages : même script pour l'interface du PC (static/crashlog.js)
    print(len(files), "fichiers copiés dans static/learn")


if __name__ == "__main__":
    if sys.argv[1:] == ["--sync"]:
        sync_pc()
        raise SystemExit(0)
    src = sys.argv[1]
    P = puzzles(os.path.join(src, "puzzle.csv.zst"))
    ids = {t: i for i, t in enumerate(KEEP)}
    write("learn_puzzles.js", "ENOS_PUZZLES", {
        "themes": [[t, THEMES[t]] for t in KEEP],
        "p": [[p[0], p[1], p[2], p[3], [ids[t] for t in p[4]], p[5]] for p in P],
    })
    O = openings(src)
    write("learn_openings.js", "ENOS_OPENINGS", O)
    print(len(P), "puzzles,", len(O), "ouvertures")
    sync_pc()
