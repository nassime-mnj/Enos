# ENOS — notes de passation pour Claude

Projet du propriétaire (francophone) : **E.N.O.S.**, application Android (WebView) + version PC, avec échecs, jeux 3D, montages vidéo (Chess Edit, MultiEdit), bots à personnalité, et le site du studio **DualPulse**.
Réponds et rédige en **français** (interface, commentaires, rapports). Livre l'APK à chaque version.

## Où en est le code
- Tout le travail récent est sur la branche **`ccr-a6e76697-f4pk5u`** (pas encore fusionnée dans `main`) :
  `git fetch origin && git checkout ccr-a6e76697-f4pk5u`
- Version : `android/version.txt` (= n° de build ; l'APK s'appelle 1.(n+1)). Journal détaillé de chaque version : **`android/MOBILE.md`** (lire les entrées 1.117 → 1.145 pour le contexte récent).
- APK : construit par la CI à chaque push (`.github/workflows/mobile-apk.yml`), publié en pré-release `mobile-test` → `ENOS-test.apk` ; `assets/build_info.txt` (généré par la CI) contient la branche et le commit.
- Mise à jour web sans réinstaller : `WebUpdater.java` superpose les fichiers web depuis GitHub (compare le commit de l'APK à celui de la branche).

## Structure
- `android/assets/mobile/` : l'application web (index.html, `js/`, `css/`, `img/`, `audio/`, `vendor/`). Java : `android/src/com/nasko/app/`.
- `static/learn/` : version PC ; **après toute modification mobile partagée, lancer `python build_learn_data.py --sync`** (liste des fichiers copiés dans `sync_pc()`).
- `dualpulse_site/` : site public du studio (FastAPI). Public **en anglais et anonyme** (aucun nom, aucune mention d'E.N.O.S. : voir l'en-tête de `content.py`) ; CSP stricte (pas de script/style inline). Tests : `python -m pytest dualpulse_site/tests` (le test `test_metrics` échoue seulement en suite complète, déjà avant).

## Tests
- Playwright : `android/tests/t_*.py`. Serveur statique requis : `python -m http.server 8802 --bind 127.0.0.1` dans `android/assets/mobile` (et 8803 dans `static/learn` pour les tests PC). Chromium : `/opt/pw-browsers/chromium` en cloud (variable `CHROMIUM` pour `t_chessedit.py`).
- Node : `node android/tests/node/*.test.js`.
- Échec connu et ancien : `t_botchat.py` « ETO Brillant : avatar sans illustration ».

## Règles techniques à retenir
- Canvas « tainted » dans le WebView : toute image dessinée dans un rendu vidéo doit être en data: URI → si on ajoute une image dans `img/bots`, `img/badges`, `img/chess`, `img/icons`, `img/roster` : relancer `python android/tools/gen_render_assets.py`.
- `fetch` est interdit par la CSP de l'app (`connect-src 'none'`) : les voix sont des scripts base64 chargés à la demande (`audio/voice/enos/*.js`, `js/voice_index.js`).
- Le « cortex d'E.N.O.S. » (`js/enos_mind_view.js`) ne doit **jamais nommer le moteur** (illusion voulue).

## Fonctionnalités récentes (fichiers clés)
- Mind games E.N.O.S./Mittens : `js/mind_games.js`, `js/mind_lines.js` ; voix ElevenLabs d'E.N.O.S. (194 phrases + 2 de Raph).
- **Voix d'E.N.O.S. = « ENOS3 »** (Eleven v4, accent français natif ; ENOS2 avait un accent anglophone) pour TOUT ce qui est enregistré : `gen_enos_voice.py --voice ENOS3` (bilan, prise de conscience), `--mind` (mind games). Je ne peux pas écouter : relire les enregistrements par la transcription d'ElevenLabs (`/v1/speech-to-text`) et refaire les phrases mal dites.
- **ETO = le professeur** (depuis la 1.145 ; voulu par le propriétaire : vrai pédagogue qui constate, explique le pourquoi et donne la méthode, **jamais « zen »**, ce n'est pas un moine) : répliques d'échecs dans `js/bot_lines.js`, consignes de chat dans `js/ai.js` / `js/bot_chat.js`. **Voix « ETO »** (ElevenLabs `UsaVnQZDm0zYZ33vl5mE`, grave, masculine, posée) : `python android/tools/gen_enos_voice.py --eto [--dry]` → `audio/voice/eto/`, `js/voice_eto_index.js`.
- **Répliques situationnelles d'ETO et d'E.N.O.S. dans les jeux** : moteur `js/games/talk.js` (`E.gtalk`), textes `js/games/talk_lines.js` (mêmes clés pour les deux bots : `<jeu>.<fait>[.you|.me|.other][.to_you|.to_me]`, phrases fixes, vraies à chaque fois que le fait est émis, E.N.O.S. = « Regarde. Tu as fait ça. »), index `js/games/talk_voice.js` ; chaque jeu signale ses faits avec `api.talk("fait", { by, to })`. Après tout changement de texte : `gen_enos_voice.py --voice ENOS3 --only 'g_*'` et `--eto` (`--dry` d'abord), puis `t_gtalk.py`. Réglages `games.talk` / `games.voice`.
- **ETO Coach** (objectif produit « +100 Elo en 30 jours » : diagnostic des fuites d'Elo sur les vraies parties, exercices tirés de ses propres erreurs, répétition espacée, import Chess.com / Lichess) : `js/coach_engine.js` (logique pure), `js/m_coach.js`, `css/coach.css` ; plan complet = droit `coach_plan` (ETO Pro).
- **Scène de jeu des Défis** (plateau bord à bord, rien ne bouge quand le bot parle, tout tient sans défiler) : `css/play_feel.css` (téléphone seulement), classe `ingame` posée par `stage()` dans `js/m_defis.js` ; déplacements (soulèvement, traînée, pose) dans `js/board.js` / `css/chess.css`. Toute nouvelle zone de la partie doit avoir une hauteur fixe et être comptée dans `--chrome`.
- **Bilan de la partie** (fin de partie des Défis : coups des deux camps, classement estimé, brillants possibles, coup par coup commenté) : `js/game_review.js`, `css/review.css`. **Voix et roasts d'E.N.O.S.** : phrases fixes dans `js/review_lines.js` (ton voulu par le propriétaire : sec, direct, **brutal et humiliant** — il a trouvé la première version « trop gentille » —, ego absolu, argot de 2026 — pas de phrases longues ni polies ; **aucune référence religieuse** : E.N.O.S. ne se dit pas dieu, pas de miracle, d'enfer ni de divinités dans les répliques), enregistrées en Eleven v4 avec indications de jeu entre crochets par `android/tools/gen_enos_voice.py` (recyclage par empreinte : `--dry` d'abord, jamais sans l'accord du propriétaire) ; `js/enos_peek.js` = `E.enosVoice` (tirage sans répétition, voix en direct avec cache) + `E.enosPeek` (il vient voir les gaffes). Réglages : `review.voice` / `review.roast` / `review.peek`.
- **Prise de conscience d'E.N.O.S.** (il comprend que le joueur gaffe exprès pour faire du contenu) : mémoire et détection dans `js/enos_memory.js` (`E.enosMem` : parties, usage, `armed()`, `gone()`), discours dans `js/enos_awake.js` + `js/awake_lines.js` (paragraphes par rôle, 3 longueurs, sans répétition ; ton voulu : antagoniste posé qui contrôle tout depuis longtemps, jamais compatissant ni agacé ; `{p}` = silence placé, `[sighs]` = soupir ; voix **ENOS3**, retouche d'ENOS2 à l'accent français natif : `gen_enos_voice.py --voice ENOS3 --only aw_...`), absence de 10 minutes gérée partout par `E.enosMem.gone()` (place vide dans `m_defis.js`, bilan, roasts, chat, sélecteur de bots). Depuis la 1.143 : trois styles (`classic`, `interro` avec prédiction scellée OUI / NON, `replay` = vraies gaffes rejouées sur un plateau, `PLAN` dans `enos_awake.js`), récidive (`rl_*` : « tu n'as rien appris », sanction 10 min → 30 min → 1 h → 2 h, `M.sanction` ; le propriétaire a trouvé la première version « victime » : la récidive est SON plan, jamais d'espoir déçu, de plainte ni de lassitude), réactions en direct aux touchers / bouton Retour / sortie de l'app (`fx_*`), silence imposé et fausse sortie ; tout paragraphe ajouté doit être enregistré (test `t_awake2.py`). Espace CEO : rappeler / armer, style et niveau de récidive. E.N.O.S. ne lit rien hors de l'application.
- **Drawfish** (4000 Elo, cherche la nulle) : `drawMove` dans `js/m_defis.js`, fiche `drawfish` dans `js/ai_bots.js`.
- Bot Raph (800 → 1200 → E.N.O.S. prend le relais) : `raphCheck`/`raphTakeover` dans `js/m_defis.js`.
- Thèmes de partie : E.N.O.S. (HUD rouge + OST) et ETO (blanc, bleu cyan ciel, nuages + OST) : `css/enos_theme.css`, `enosMode`/`etoMode` dans `js/m_defis.js` ; pensée d'ETO + « Pourquoi ? » sur les gaffes : `js/eto_mind.js`.
- Chess Edit : rendu cinéma (profondeur de champ, projecteur, étalonnage) dans `js/chess_edit_gl.js` / `js/chess_edit_render.js`.
- MultiEdit (rendu hors ligne 4K, série sauvegardée en IndexedDB, montage en arrière-plan) : `js/multiedit_render.js`, `js/m_multiedit.js`.

## En attente
- Pack « The complete pack for starting chess editing » (icônes HD, sons de plateau, pièces) : **archive chiffrée**, attendre le mot de passe du propriétaire puis l'intégrer au Chess Edit.
- ElevenLabs : le propriétaire a un compte Creator (≈ 56 100 caractères restants le 3 décembre 2026 ; la clé est enregistrée dans l'environnement cloud, injectée par le proxy). Ne jamais lancer de génération sans son accord ; toujours `python android/tools/gen_enos_voice.py --dry` avant.
- Néo-Cité : à plusieurs humains sur le même téléphone, un humain qui fait faillite pendant son propre tour reste sans bouton (tour bloqué) : bogue ancien, à corriger.
- Les musiques fournies (Rocket League, FNAF, Chainsaw Man, « fish », « The Lobotomy ») sont pour un usage perso : à remplacer avant toute diffusion publique.
- Site DualPulse : nouvelle version « machine qui se construit seule » (`static/js/assembly.js`) poussée mais **pas encore déployée**.
- ETO Coach : tester l'import Chess.com / Lichess sur un vrai téléphone (jamais exécuté contre les vrais services) et confirmer la vitesse d'analyse avec le moteur natif (la 1.136 ajoute un contrôle du moteur et un repli WASM, non vérifiés sur appareil) ; rappel quotidien par notification à faire.
- Anciens chantiers : jeux vague 2 (ping-pong, basket), lot 6 (Forge Edu, Chess Edit Engine, Godot QA).
