# E.N.O.S. mobile — application hybride autonome

## Architecture
```
 Téléphone ─ WebView ─ assets/mobile (HTML/CSS/JS vanilla, classiques : pas de modules ES, file:// l'interdit)
     │            └─ pont Java « Enos » (LocalBridge)  ← seule porte vers le natif
     ├─ KeyVault   Android Keystore AES-256-GCM : clés Groq/ElevenLabs, liens .ics, jeton du PC. Le JS écrit, teste, efface ; il ne LIT jamais.
     ├─ NativeHttp proxy à liste blanche (groq, eleven_enos, eleven_eto, zeus, moodle, pc) : l'hôte et la clé sont choisis en Java, flux SSE/audio renvoyés par morceaux
     ├─ PcLink     adresses Wi-Fi/Tailscale, certificat ÉPINGLÉ (SHA-256 validé une fois), Bearer + X-Eto-Device ; sonde /api/ping
     └─ FilesBridge Storage Access Framework (dossier choisi, permission limitée à lui) + MediaStore (galerie, Téléchargements)
 Mode AUTONOME : Groq / ElevenLabs / .ics directement depuis le téléphone.     Mode CONNECTÉ : + /api/mobile/pc, /api/godot/*, /api/power/*, /api/agenda/sync
```
Pourquoi pas Capacitor : le projet a déjà une coque WebView native (JDK + SDK, sans Node ni Gradle) avec TLS épinglé, jeton d'appairage, mise à jour automatique.
Capacitor apporterait des plugins prêts à l'emploi au prix de Node + Gradle (~1 Go) ; à reconsidérer si le besoin natif grossit (notifications en arrière-plan, caméra).

## Compiler
`py construire_apk.py` (JDK 11+ et SDK Android déjà installés) → `ENOS.apk` signé (clé `android/signing/enos-release.jks`, ignorée par Git, à sauvegarder hors du dépôt) + `NASKO.apk.json`.
Les assets web sont embarqués tels quels (`android/assets/mobile`). Test sans téléphone : ouvrir `index.html` dans Edge avec un faux `window.Enos`.

## Structure web
`core.js` bus + réglages · `native.js` façade du pont · `link.js` machine d'états du lien PC · `ai.js` Groq/ElevenLabs · `agenda.js` .ics + tâches + synchro ·
`ui.js` pager/swipe, appui long, sheets · `views.js` accueil/chat/PC · `tools.js` photos + dossiers · `settings.js` · `boot.js`.

## Lien PC (link.js)
`unpaired → offline → probing → online (| denied)`. Sonde immédiate : retour au premier plan, changement de réseau Android (Wi-Fi, VPN), bouton.
Hors ligne : 5 s, puis 15 s (>2 min), 30 s (>10 min). Le PC doit approuver le téléphone (Appareils de confiance = « Eto Dev ») : sinon 403 → état `denied`.
## Synchro agenda
Tâches seulement (les .ics sont lus par les deux appareils). `POST /api/agenda/sync {since, tasks}` : dernier écrit gagne, pierres tombales, écart d'horloge corrigé (`offset` mesuré sur `/api/mobile/pc`).

## Limites connues
Pas de détection PC en arrière-plan (l'app est en pause quand l'écran est éteint) ; vitesse des ventilateurs en lecture seule (le constructeur n'expose pas d'écriture) ;
non testée sur appareil réel à ce jour.

## Mise à jour 1.11 — appairage en un scan + hub de modules
- **Bouton « APPAIRER LE TÉLÉPHONE »** (PC : tableau de bord et lanceur) → `nasko_pairing.py` : paquet chiffré (clés, liens .ics, adresse/jeton/empreinte du PC, identifiant d'appareil approuvé d'avance), QR code, code à 10 caractères, suivi en direct.
- Barrière réseau du PC : une clé d'API valide (en-tête Bearer) vaut désormais connexion pour un appareil distant (`authenticate()` de nasko_server.py) ; la 1re navigation de l'interface complète reçoit un cookie.
- **Onglet Modules** : natifs (agenda, œil, photos, dossiers, nettoyeur, contrôle API, thèmes) · avec le PC (échecs via `/api/mobile/chess/*`, interface complète ouverte sur le bon module via `static/deeplink.js`) · réservés au PC (les 238 routes « ce PC seulement » restent verrouillées).
- Échecs : service sans état `nasko_mobchess.py` (Stockfish dédié) ; bilan d'une partie TERMINÉE collée en PGN (même jugement que le bilan de CHESS) + conseils d'ETO. Pas d'aide en direct.

## Mise à jour 1.12 — parité PC, outils « killer » et cloud
- **Modules > Productivité** : Éditeur PDF (fusion, scission, pages, numérotation, filigrane, compression), JSON / XML, Dépenses partagées (même moteur `quicklib.js` que le PC), Syllabus Scanner. **Scanner & stockage** : Scanner documentaire IA (recadrage automatique, OCR par modèle de vision, PDF / Excel), Nettoyeur de stockage, Coffre-fort chiffré (AES-256-GCM, phrase secrète). **Synchronisation** : Compte cloud, Presse-papiers universel. Code : `js/suite.js` (registre) + `js/m_*.js`.
- **Cloud** (`js/cloud.js`, Java `NativeHttp` providers `cloud`, `cloud_refresh`, `cloud_logout`) : le jeton d'accès et la session sont dans le coffre Keystore ; seul le profil (e-mail, rôle) est lisible par le JS. Adresse du serveur + OTA : voir `deploy/DEPLOIEMENT_CLOUD.md`.
- **OTA** : `Enos.checkCloudUpdate(manuel)` réutilise l'`Updater` (PackageInstaller, SHA-256, même signature obligatoire) avec une adresse `https://<serveur>/m/<jeton d'appareil>/` (`api/app/version`, `nasko.apk` → lien R2 signé).
- **Visible depuis le PC** : l'app annonce nom, IP Wi-Fi (`Enos.lanIps()`) et port ADB au compte ; le PC (`nasko_mirror.py`) s'y connecte en ADB sans fil et lance scrcpy au démarrage d'E.N.O.S.
- Tests sans téléphone : `bash android/tests/run_mobile_e2e.sh t_xxx.py` (navigateur, pont natif simulé) et `bash android/tests/run_cloud_e2e.sh t_cloud.py` (contre le vrai serveur). Le Java est type-vérifié avec `javac` contre le framework Android 14 (`android-all`), mais **n'a pas été exécuté sur un téléphone**.

## Enos CodeLab (Modules → Code & apprentissage)
Éditeur de code tactile (CodeMirror 6, `vendor/codemirror.min.js`), **Smart Toolbar** collée au-dessus du clavier (⇥ { } [ ] ( ) < > ; / ← → ↑ ↓ + touches propres au langage ; appui long sur une paire = fermeture seule ; flèches à répétition), **terminal** tiré vers le haut (poignée, ou glisser depuis la barre), 5 thèmes (Coreboard suit la couleur d'accent), pincement = taille du texte.
- **HTML / CSS / JS** : sur le téléphone. JS dans un Worker (délai 6 s, `readLine()` / `INPUT` pour l'entrée). Aperçu web dans `PreviewActivity` : WebView **sans aucun pont JavaScript**, réseau coupé (le code collé depuis Internet ne peut pas appeler le coffre-fort : `addJavascriptInterface` s'appliquerait sinon aussi aux iframes). Dans un navigateur de test : iframe `sandbox`.
- **Python, C, C++, Java, SQL, Shell** : `POST /launcher/v1/codelab/run` (compte cloud requis), bac à sable bubblewrap côté serveur — voir `dualpulse_site/CODELAB_API.md` (modèle de menace, variables `DP_CODELAB_*`, Dockerfile, Piston distant).
- **Quêtes** (`js/codelab_quests.js`, 54 quêtes) : ETO donne l'exercice, la sortie est vérifiée sur 2 à 4 tests ; « Un indice » (3 niveaux) envoie le code, l'erreur et le test en échec à Groq avec l'interdiction de donner la solution, et la réponse est filtrée (blocs de code supprimés) ; sans clé Groq : indices de l'auteur. XP, niveaux, série de jours. Les solutions de référence ne sont PAS dans l'appli (`android/tests/codelab_solutions.json`).
- Tests : `android/tests/t_codelab.py` (interface, cloud simulé), `t_codelab_cloud.py` (via `run_cloud_e2e.sh`, vrai serveur), `test_codelab_quests.py` (exécute chaque solution), `dualpulse_site/tests/test_codelab.py` (bac à sable).
- Non testé sur appareil : `PreviewActivity` (compilée seulement), clavier Android réel / `visualViewport`, vibrations.

## Mise à jour 1.13 — échecs autonomes, CinePulse mobile, export CEO
- **Échecs hors ligne** (`js/chess_local.js`) : règles = chess.js 0.13.4, moteur = le **vrai Stockfish 19** (Stockfish.js 19.0.1, build WASM « lite-single », `vendor/stockfish19_src.js` chargé à la demande : JS en chaîne + `.wasm` en base64 ; le Worker blob remplace `fetch()` pour lire le wasm, car la page est en `file://` avec `connect-src 'none'`), **repli automatique** sur Stockfish.js 10 asm.js (`vendor/stockfish_src.js`) si le WASM échoue (`ENOS.chessLocal.engine` dit lequel tourne). GPLv3 → voir `vendor/LICENSES.txt`. `play.js` n'appelle plus le PC pour jouer ; seule l'analyse de partie (`/review`) l'exige encore. E.N.O.S./ETO commente chaque échange en une phrase (Groq, `E.ai.chat(..., {oneShot:true})`, hors historique de chat) ; toucher la phrase la lit à voix haute. Réglage `chess.comment`.
- **CinePulse mobile** (`js/m_cinepulse.js`, Modules › Productivité) : moniteur, soundboard (pré-écoute, poignée ⠿ pour glisser sur une piste, ＋ pour poser au curseur), timeline 2 pistes vidéo + 3 audio, magnétisme (curseur, début, bords de clips, repères), zoom pincement / curseur jusqu'à 40 px/ms, rognage, coupe, repères, lecture WebAudio. Les médias vivent en mémoire de la page : le projet n'est pas conservé à la fermeture (à faire : IndexedDB / export).
- **Export CEO** (`exporter_donnees_ceo.py`, PC) : clés Groq + ElevenLabs, liens .ics, tâches de l'agenda, préférences → `js/ceo_bundle.js` chiffré (AES-256-GCM, PBKDF2 300 000, phrase secrète). L'application demande la phrase une fois (`Importer.checkBundled`), range les clés dans le coffre Keystore, applique tâches et préférences (liste blanche). Java : `Importer.apply` renvoie en plus `prefs` et `tasks` filtrés.
- Tests : `bash android/tests/run_mobile_e2e.sh t_chess_cinepulse.py` (navigateur). Le Java compile contre `android.jar` (API 34) et `Importer.decrypt` a été vérifié avec un paquet réel ; **rien n'a encore tourné sur un téléphone**.

## Mise à jour 1.14 — ergonomie tactile
- **Échecs** : plateau `aspect-ratio:1/1` pleine largeur (`css/chess.css`), thème Chess.com (cases #eeeed2 / #769656, pièces `img/chess/*.png` tirées de `godot_chess/assets/themes/plat_vert`, Vecteezy, attribution affichée). `board.js` : couche de cases + couche de pièces persistantes en `transform` → les pièces **glissent** (prise, roque, en passant, promotion). `chess_sound.js` : Web Audio, vrais sons Chess.com embarqués (`chess_sounds_data.js`, base64) pour coup / échec / promotion / mat, prise synthétisée ; bouton 🔊.
- **Grille des modules** (`css/ux.css`) : 2 colonnes sur téléphone (`auto-fill`, 150 px mini), titres `clamp()` + `overflow-wrap:anywhere`, sous-titres limités à 3 lignes.
- **CinePulse** : toutes les cibles ≥ 44 px, barre de commande collée en bas (pouce gauche : lecture ; pouce droit : magnétisme, coupe, repère), barre de clip (image ±, début/fin au curseur, supprimer), piste active (toucher son nom), poignées de rognage de 44 px sur le clip sélectionné, **déplacement d'un clip par appui long** (sinon le doigt fait défiler la timeline : `overflow-x:scroll`, `-webkit-overflow-scrolling:touch`), poignée ⠿ des pads sans défilement.

## Apprendre les échecs (module « Apprendre », groupe « Échecs & apprentissage »)
- `js/m_learn.js` : puzzles Lichess à difficulté adaptative (classement perso, indice, solution, filtre par thème, **✦ Brillants** = puzzles à sacrifice, badge « !! » quand le sacrifice est trouvé sans aide), explorateur et entraînement d'ouvertures (arbre tiré de lichess-org/chess-openings, ~3 900 lignes), 13 leçons, conseils personnalisés (points faibles par thème, analyses de parties via `E.chessLearn.addReview`, résultats via `addGame`, régularité) + plan de la semaine rédigé par ETO (Groq).
- Données CC0 de Lichess : `data/learn_puzzles.js` (28 280 puzzles) et `data/learn_openings.js`, générées par `build_learn_data.py <dossier>` (télécharge-les d'abord : puzzle.csv.zst + a..e.tsv ; `pip install zstandard` côté dev seulement). Chargées à la demande à l'ouverture du module.
- **Version PC** : même `m_learn.js`, copié dans `static/learn/` par `python build_learn_data.py --sync` (à relancer après toute modification) ; page servie par `/static/learn/`, ouverte depuis le bouton « APPRENDRE LES ÉCHECS » de l'interface PC (`static/learn_launch.js`). ETO (LLM) n'y est pas branché.
- Test : `t_learn.py` (28 contrôles : Elo, sacrifice, arbre, conseils, puzzle joué au doigt, ouvertures, leçons).

## Mise à jour 1.15 — le téléphone ne dépend plus du PC
- **Échecs 100 % sur le téléphone** : `chess_brain.js` (port JS de `nasko_chess.py` : jugement Brillant / Théorie / Meilleur… / Gaffe, détection de sacrifices, coup d'« ETO Brillant »), `chess_review.js` (analyse de PGN locale, conseils d'ETO), `chess_local.js` (`analyse` multi-lignes, `searchmoves`, `abort`). Le jugement d'un coup suspect (perte > 60 cp) ou brillant est CONFIRMÉ à 3× le temps (`K.judge`) : les évaluations rapides d'un moteur asm.js sont bruitées. Les coups du livre d'ouvertures Lichess sont étiquetés « Théorie » (comme « Livre » sur Chess.com).
- **Défis** (`m_defis.js`) : ✦ ETO Brillant (3200, sacrifices), Défi E.N.O.S. (puissance 1-100 %, annulation d'une gaffe catastrophique), Cours avec ETO (bot 400-3200 + coach), Speedrun, Choc des Titans (E.N.O.S. vs ETO), Boss final (ETO / E.N.O.S. / duo vs Stockfish). Historique + PGN. Son « brillant » = `PourClaude/witty-alien-brilliant-move-sound-effect.mp3` (embarqué).
- **Conseiller brillants** (`m_advisor.js`) : capture d'écran (choisie, collée ou **partagée vers E.N.O.S. depuis la galerie** : intent `SEND image/*` → `MainActivity.readShared` → `Enos.pendingShare()`) → `board_scan.js` reconnaît l'échiquier (couleurs → grille 8×8 ; silhouettes de chaque pièce → petit réseau int8 `data/piece_model.js`, camp par 2-moyennes ; décodage sous contraintes) → position modifiable case par case → `K.hunt` : meilleures lignes + TOUS les coups-sacrifices analysés (`searchmoves`), « !! BRILLANT » = sacrifice quasi aussi bon que le meilleur, position pas perdue ensuite. **Mémoire des formes** : « C'est bon : mémoriser » (et chaque correction) apprend le jeu de pièces de l'utilisateur ; ensuite ses captures sont lues sans erreur. À utiliser contre des bots / pour s'entraîner. Reconnaissance mesurée sur captures synthétiques (`android/tests/t_boardscan.py`) : jeux standards parfaits, jeux exotiques à corriger une fois. Entraînement : `export_scan_v2.py` (4 tranches) puis `train_scan_model.py --final`.
- **Outils natifs ajoutés** (avant : « Avec ton PC ») : Labo audio (`m_audiolab.js` : vidéo → WAV, découpe des sons, gain / fondus), Images & animations (`m_sprites.js` : planches de sprites, lecture pixel art, ZIP), Mode Chill (`m_chill.js` : ambiances WebAudio + minuteur de sommeil + musiques perso), Compression (`m_compress.js` : images en lot / taille cible, vidéo par MediaRecorder), Abonnements (`m_subs.js` : totaux, compte à rebours, import par l'IA depuis un relevé). Restent « Avec ton PC » : Tests F6, Colis, Sync, Hub équipe, Réglages du PC (ils pilotent le PC par nature).
- **Droits complets** : si le propriétaire coche « DROITS COMPLETS » pour ce téléphone sur le PC (Réglages → Appareils de confiance), `/api/mobile/pc` renvoie `full:true` et les modules « Réservé au PC » du hub s'ouvrent (deeplink). Jamais depuis le téléphone ; la gestion de la confiance reste strictement locale (`_PCONLY`). Test : `tests/test_full_rights.py`.
- **Correctif** : `ui.js` `closeSheet` exécute `onClose` APRÈS le `fn` de l'option choisie (avant : `confirm()` répondait toujours « non », la promotion toujours « dame »).
- **PC** : `static/learn/` devient « Échecs · Apprendre & Conseiller » (onglets ; Stockfish.js chargé à la demande ; ETO via `/api/chess/llm` et `/api/chess/vision`) ; bouton « 📷 CAPTURE D'ÉCRAN » (Ctrl+V) dans *Mise en condition* (`static/scan_launch.js` → `window.enosCD.apply`). `python build_learn_data.py --sync` après toute modification des fichiers partagés.
- Tests (navigateur, sans pont natif) : `t_brain`, `t_defis`, `t_advisor`, `t_boardscan`, `t_scanlearn`, `t_native_modules`, `t_pc_learn` (serveur sur `static/learn`). **Rien de tout cela n'a tourné sur un téléphone réel** : le Java (partage d'image) compile contre android-34 seulement.
## Mise à jour 1.14 — Super Enos, pas de nulle par répétition, transitions, installation sans PC
- **Échecs** (`chess_local.js`) : MultiPV (`L.lines`), pas de nulle par répétition (la partie garde le nombre de passages de chaque position, `seen`, que `play.js` transmet et récupère ; triple répétition détectée) et coup brillant de Stockfish prioritaire à pleine puissance (≥ 85 %). Même règle que `nasko_nodraw.py` sur le PC. Correction au passage : `U.sheet` exécute l'action du bouton **avant** `onClose` (sinon `U.confirm`, `U.prompt` et le choix de promotion répondaient « annulé » / Dame).
- **Super Enos** (`js/m_train.js`, tuile « Super Enos » des modules) : entraînement contre E.N.O.S., Stockfish et ETO, le LLM (Groq) départage les coups équivalents et rédige une leçon par partie (mémoire dans le stockage de l'appli). Deux modes : **sur le téléphone** (Stockfish.js) ou **sur le PC** (`/api/mobile/train/*`, le téléphone suit en direct). Test : `t_train.py`.
- **Arrière-plan** : `TrainService.java` (service de premier plan, notification « Arrêter », verrou de réveil limité à 8 h) + `MainActivity.setKeepAlive` (la page n'est plus gelée par `onPause`) + pont `Enos.keepAlive(on, texte)` ; permissions `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `WAKE_LOCK`, `POST_NOTIFICATIONS`. Java compilé contre android-all (API 34), **non exécuté sur téléphone**. Android peut quand même tuer l'appli si l'optimisation de batterie est stricte : Réglages Android › Applications › Eto › Batterie › Sans restriction.
- **Transitions de pages** (`css/transitions.css`, 100 % CSS + classe `.on` posée par `ui.js`) : la page qui s'efface recule, les cartes de la page qui arrive montent en cascade ; entrer dans un module glisse depuis la droite, ◂ MODULES revient par la gauche. Réglage « Animations de transition » (Réglages) et respect de `prefers-reduced-motion`.
- **Installer la nouvelle version depuis le téléphone, sans PC** : `.github/workflows/mobile-apk.yml` construit l'APK sur GitHub à chaque push touchant `android/` (ou à la main : Actions › « APK mobile » › Run workflow) et la publie dans une pré-version. Sur le téléphone : GitHub › Releases › ouvrir la pré-version › toucher le `.apk` › autoriser l'installation pour le navigateur.
  - Avec les secrets `ENOS_KEYSTORE_B64` + `ENOS_KEYSTORE_PASS` (ta clé `android/signing/enos-release.jks` en base64 et son mot de passe, à ajouter une fois dans Settings › Secrets and variables › Actions) : APK **signée avec ta clé**, elle met à jour l'application installée (mêmes clés, mêmes données). Pré-version `mobile-latest`.
  - Sans secrets : APK **« Eto TEST »** (`com.nasko.app.test`, clé jetable), qui s'installe **à côté** de l'application normale ; pour installer la suivante, désinstaller d'abord la précédente « Eto TEST ». Pré-version `mobile-test`. Les clés d'API sont à ressaisir (coffre propre à chaque application).
  - Le numéro de version = `android/version.txt` + 1 (version.txt = dernière version publiée ; la monter à la main pour une nouvelle version, sinon une APK signée avec ta clé ne pourrait pas remplacer la précédente). `py construire_apk.py --test-build` fabrique la même version TEST en local ; le script tourne aussi sous Linux.

## Revue, coups possibles et Cours en direct (1.17)
- **Revue sans perte** : ⏮ ◂ ▸ ⏭ et liste des coups cliquable dans JOUER (`play.js`, `G.line` / `G.view`) ; ANNULER reste un vrai « reprendre un coup ».
- **Coups possibles** (`chess_tools.js`) : MEILLEUR / BRILLANTS / EXCELLENTS / BONS ; le coup est joué puis déjoué avec flèches (coup, cibles, réponse attendue).
- **Bilan interactif** : « 📊 BILAN DE LA PARTIE » ou PGN collé ; précision des deux camps, courbe cliquable, catégories filtrables, meilleur coup en flèche.
- **Cours en direct** (`chess_course.js`) : ETO joue une ouverture ou résout une tactique contre 400–2000 Elo, montre chaque alternative (jouée puis déjouée), demande « compris ? », « INTERROMPRE ETO » → l'élève rejoue et ETO le surveille. « ETO prend la main » (Conseiller) l'applique à une position lue sur capture d'écran.
- **Effet Brillant** façon PC : case bleue, onde sur les cases de même couleur, pastille « Brillant ! » qui glisse à côté du « !! », rayons de fourchette (`board.js` : `B.brilliantFx`).
- PC : mêmes fichiers dans `static/learn/` (`build_learn_data.py --sync`) + `chess_viewer.js` (bouton « 🔍 REVUE » dans CHESS). Test : `android/tests/t_chess_tools.py`.

## Chat box des bots Nasko / Lelex (Défis)
Illustration en haut du plateau (`img/bots/*.png`), bulle de parole façon Chess.com et petite messagerie (💬 : historique + champ pour leur écrire). Répliques écrites dans leur façon de parler (`js/bot_lines.js`, placeholders `{me}`, `{san}`) selon les événements de la partie (coup brillant, gaffe, échec, mat, nulle, abandon…) ; avec une clé Groq, les moments forts et tes messages passent par le LLM avec leur style en exemple. Code : `js/bot_chat.js`, hooks dans `m_defis.js` (`launch`, `judge`, `finish`). Test : `t_botchat.py`.

## Nasko (pénoire), combats de bots et chat à situations (1.20)
- **Nasko (pénoire)** (Défis) : 2500 Elo, cherche le sacrifice brillant comme ETO (`K.etoMove`, sinon Stockfish bridé à 2500), jamais de nulle par répétition ; illustration `img/bots/penoire.png`. À la fin de partie il a ses répliques (« t'es rincé, deviens plus fort et reviens », « je t'ai lavé, c'était sale »… et des défaites bien à lui).
- **⚔ Combat de bots** : tu choisis les deux combattants (Nasko, Pénoire, Lelex, ETO Brillant, E.N.O.S., Stockfish) ou un préréglage (Nasko vs Pénoire, Lelex vs ETO Brillant…). Écran « VS », deux bannières, transcript partagé (💬), partie enregistrée et rejouable. E.N.O.S. (pleine puissance) cherche lui aussi le coup brillant.
- **Chat 100 % pré-écrit** (`js/bot_lines.js`, aucune clé d'API) : accueil, annonce d'ouverture, fin de théorie, ouverture refusée, coup fort, brillant, gaffe, échec donné/reçu, frustration, position gagnante, mat qui arrive / mat contre soi, victoire, défaite, nulle, abandon ; personnalisé pour Nasko, Pénoire, Lelex, ETO et E.N.O.S. Avec une clé Groq, les moments forts peuvent être reformulés par le LLM.
- Les bots des Défis évitent maintenant la répétition (`L.drawAfter` / `L.pick`, comme sur le PC). Test : `t_botchat.py`.

## Titres, Naskurieux et GhorGhor (1.21)
- **Titres façon Chess.com** (badge rouge à côté du pseudo : bandeaux des joueurs, bulles, écran VS) selon l'Elo du bot : **GM ≥ 2800 · IM 2500-2799 · FM ≥ 2300 · CM ≥ 2200** (`E.botChat.titleOf`). ETO Brillant, E.N.O.S. et Stockfish sont GM, Nasko (pénoire) IM, Nasko / Lelex / GhorGhor sans titre ; un titre peut être imposé (Naskurieux).
- **🕶 Naskurieux** (agent en costume) : **GM à 1 Elo**, +200 Elo à chaque imprécision, erreur ou gaffe de son adversaire (joueur ou autre bot) ; son niveau suit son Elo courant (jusqu'à 3200), l'Elo s'affiche en direct. Répliques dédiées (« +200 elo ! merci… »).
- **👁 GhorGhor** (blond, style Lelex, 1400 Elo, sans titre) : s'il perd **plus de 2 pièces mineures** (3e cavalier/fou), il dit sa phrase, **l'écran glitche** (secousses, décalage de couleurs, bruit audio), **l'ambiance de l'app s'assombrit** (`html.ghor` : vignette, lignes de balayage, rouge plus vif) jusqu'à la sortie de la partie, son illustration devient celle aux lunettes noires et il devient **GhorGhor le vrai : GM, 3200 Elo, joue comme ETO Brillant**. Averti à la 1re et à la 2e pièce perdue. Respecte `prefers-reduced-motion` et le réglage « Animations ».
- Les deux sont jouables seuls (modes dédiés) et disponibles dans le **⚔ Combat de bots** (préréglages Naskurieux vs Pénoire, GhorGhor vs ETO Brillant…). Tests : `t_botchat.py`, `t_defis.py` (15 modes).
- **Buff Naskurieux** : il gagne aussi **+200 Elo à chaque fois qu'il joue lui-même le meilleur coup** (en plus des erreurs de l'adversaire).

## CinePulse mobile : import et accélérateur bien visibles
Boutons **📥 Importer une vidéo / 🎵 Importer un son** au centre du moniteur vide, **📥 Importer** dans la barre de la timeline ; une vidéo importée par ces boutons est posée sur la timeline (au curseur) et sélectionnée, donc l'inspecteur **⚡ ACCÉLÉRATEUR / 🎨 FILTRES / 🔊 AUDIO** s'affiche tout de suite (une carte d'indication le signale tant qu'aucun clip n'est sélectionné). Test : `t_cp_import.py`.

## Naskolit et le Jester (1.26)
- **😴 Naskolit** (pyjama, masque de nuit) : **GM à 3200 Elo**, il **perd 100 Elo** à chaque imprécision (ou erreur/gaffe) qu'il commet **et** à chaque fois que son adversaire trouve le meilleur coup (`lose:true`, plancher 1 Elo). Il **ne parle pas** (`mute:true` dans `bot_chat.js` : illustration seule qui respire, ni bulle ni messagerie).
- **🃏 Le Jester** (`wheel:true`) : avant son 1er coup puis **tous les 10 de ses coups**, une **roue** (overlay animé, 8 secteurs de 400 Elo) tire un Elo au hasard entre **1 et 3200** ; il joue à ce niveau jusqu'au prochain tour (titre selon l'Elo courant). Personnalité de bouffon élégant et espiègle (jamais lourd) : répliques `wheel_low / wheel_mid / wheel_high` + toutes les situations. `launch('jester', {wheelEvery: n})` règle la fréquence (tests). Respecte `prefers-reduced-motion`.
- Présents dans les Défis (mode dédié), le Combat de bots et l'Arène PC (cartes + préréglages « Naskolit vs Pénoire », « Le Jester vs ETO Brillant »…). Tests : `t_botchat.py`, `t_defis.py` (17 modes).

## 👑 Battle Royale ×4 (Modules › Échecs ; PC : onglet « ROYALE ×4 »)
Le plateau d'échecs **à 4 joueurs** (croix 14×14, 4 armées de 16 pièces face à face). Moteur de règles `js/chess4.js` (testé : `node android/tests/chess4.test.js`), IA `js/chess4_ai.js`, interface `js/m_royale.js`, style `css/royale.css`.
- **Règles** : **échec et mat** comme aux échecs (un coup qui laisse son roi attaqué est illégal, un roi ne se capture jamais) ; sans coup légal et en échec = **maté**, sans coup légal et pas en échec = **pat** (éliminé aussi) ; un joueur éliminé garde ses pièces sur le plateau, **grisées et inertes** (elles bloquent, n'attaquent plus, se capturent pour 0 point) ; +15 points pour le mat ; pas de roque ni de prise en passant ; pion qui promeut après 8 pas ; ordre horaire bas → gauche → haut → droite ; points de capture (pion 1, cavalier/fou 3, tour 5, dame 9, roi 15) ; limite de 400 demi-coups (meilleur total).
- **Tempête** (battle royale) : le bord du plateau s'effondre à intervalles réguliers (lente / normale / rapide), les pièces dessus sont détruites (roi détruit = éliminé) ; compte à rebours affiché, cases qui clignotent avant l'effondrement.
- **Qui affronte qui** : chaque siège a une **cible** (le joueur qu'il chasse) et une **équipe** (alliés = même lettre, captures entre alliés interdites) : 1v1v1v1, 2v2, 2v1v1, 3v1, préréglages. 9 bots (Nasko, Pénoire, Lelex, GhorGhor, Naskurieux, Naskolit, Jester, ETO, E.N.O.S.) avec leur personnalité (bruit, agressivité ; Naskurieux progresse à chaque prise, Naskolit s'endort quand il perd une pièce, le Jester relance la roue d'Elo tous les 10 coups) et leur **chat** (catégories `r_*` : annonce de cible, capture, perte, élimination, tempête, victoire).
- **Apprendre une stratégie** : « 🧬 Entraîner les bots » (Académie) fait évoluer les poids d'évaluation de chaque bot (variante mutée contre l'originale dans de vraies parties à 4, on garde la meilleure ; ≈ 0,1 s par partie) ; la stratégie apprise est décrite (« ↑ chasse au roi · ↓ protéger ses pièces ») et activée avec « Bots entraînés ». Sur Android l'entraînement continue en arrière-plan (service de premier plan).
- **Ami au téléphone** : un siège « Joueur humain » avec son prénom ; quand c'est son tour l'application te rend la main avec ses pièces (tap, ou coup dicté en texte `h13 h11`, image du plateau à lui envoyer, ↶ annuler). Voir `docs/DISCORD_AMI.md` (le bot Discord est reporté : un bot ne peut pas entrer dans un groupe privé).
- Effets : tremblement de l'écran sur les grosses prises, 💥 / 👑, tampon « ÉLIMINÉ », podium. Tests : `t_royale.py`, `chess4.test.js`, `tests/ui_arena_smoke.py` (PC).


## Variantes d'échecs (Modules › Échecs & apprentissage › « Variantes d'échecs »)
Trois règles inventées, moteur maison `js/variants.js` (testé : `node android/tests/variants.test.js`, Playwright `t_variants.py`), UI `js/m_variants.js` + `css/variants.css`, plateau = `board.js`.
- **Élixir** (Clash Royale) : départ = les 2 rois seuls, 5 💧 chacun (max 10). Pose dans ses 2 premières rangées (pion : 2ᵉ rangée seulement). Pion 1 · Cavalier 3 · Fou 3 · Tour 5 · Dame 8. Chaque coup joué = +1 💧 ; poser ne consomme pas le coup. En échec, seule une pose qui sauve le roi est légale (donc pas de mat si une pose peut parer).
- **Deux Rois** : 2 rois par camp, pas de dame ; échec = au moins un roi attaqué, mat = aucun coup qui les met tous à l'abri.
- **Protège la Dame** : seule la dame est « royale » (roi capturable, pas d'échec pour lui) ; pas de promotion en dame.
- Communs : pas de roque ; nulle par pat / 50 coups / 400 demi-coups. IA 3 niveaux (profondeur 1-3, bruit), l'IA élixir pose d'abord (valeur d'un 💧 ≈ 70 cp, risque de prise gratuite), puis joue. Bilan par variante dans `variants.stats`.
- Pas encore : version PC (Arène), pas de Stockfish pour ces règles.
- **2v2 Élixir** (`duo`) : plateau normal, 4 joueurs (Blanc A c1, Noir A c8, Blanc B f1, Noir B f8, dans cet ordre), chacun son roi, sa barre d'élixir (0 au départ, +1 par coup de LUI) et ses pièces (`s.o[]` = propriétaire de chaque case ; les pièces d'un joueur ne bougent que quand c'est son tour ; alliés et couleur partagés, pas de prise entre alliés). Légalité : seul SON roi doit rester à l'abri. `V.settle(s)` (en place) : roi maté ⇒ il sort, ses pièces disparaissent (2v1), joueur sans coup et sans échec ⇒ passe son tour, équipe sans roi ⇒ défaite, nulle 50 coups / 320 demi-coups. L'utilisateur joue Blanc A (ou Noir A) avec un équipier bot ; « joueurs humains » = les 4 au même téléphone. Pièces teintées par propriétaire (`data-o`).
- **Spectateur / stratégies / analyse (variantes)** : « 👁 Spectateur » = bots contre bots (niveau et stratégie par équipe, vitesse lente→turbo, pause). Stratégies (`V.STRATS`) : Équilibré, Rush, Économe, Muraille, Chasse au roi (en duo, toute l'équipe vise le roi du joueur le plus faible, `V.pickTarget`) ; en mode « auto » elles s'adaptent à l'évaluation (`V.adaptStrat` : en difficulté → muraille, nettement devant → rush) et le plan de chaque bot est affiché. Analyse en direct : `V.analyseJob` note tous les coups légaux (profondeur 2 puis 3, découpée en tranches de 14 ms pour ne pas figer l'écran), barre d'évaluation, 3 meilleurs coups (flèches en option), jugement de chaque coup jusqu'à « brillant »/« gaffe » (`V.judge`, badge sur la case + journal + bilan en fin de partie). Les ALLIÉS sont de la même couleur : jamais comptés comme attaquants (test : « roi sous la tour d'un allié = pas une gaffe »). Le moteur de jugement est le moteur maison (Stockfish ne connaît ni les poses, ni 2 rois, ni les alliés) ; le jugement du Battle Royale ×4 (`AI.judgeMove`) connaît aussi les équipes (test `chess4.test.js`).
- **Animations de cases** (`board.js` + `chess.css`, donc mobile ET PC, tous les plateaux 8×8 ; `m_royale` pour le ×4) : case sélectionnée qui pulse + pièce soulevée qui flotte, cibles qui respirent, onde + éclat sur toute case touchée, éclat vert sur la case d'arrivée.
- **APK test : clé de signature FIXE** (`android/test_signing/enos-test.jks.b64`, mot de passe public, valable seulement pour `com.nasko.app.test`). Avant, chaque build CI de test créait une clé jetable : Android refusait d'installer la nouvelle APK PAR-DESSUS l'ancienne (signature différente) et l'ancienne version restait, sans aucun changement visible. Depuis la 1.37, les tests s'installent par-dessus. Passage depuis une APK test ≤ 1.36 : désinstaller « Eto TEST » une seule fois.

## Sauvegarde (Modules › Synchronisation › Sauvegarde) — `js/backup.js`, `js/m_backup.js`, `FilesBridge.backup*`, serveur `/launcher/v1/backup`
Tout l'état de l'appli est dans le localStorage (`enos.*`). Instantané JSON automatique (si quelque chose a changé : toutes les 2 min, à la mise en arrière-plan) vers : (1) **Téléchargements/ENOS/enos-sauvegarde-<jour>.json** (MediaStore, 6 jours gardés, reste après la désinstallation ; pont Java `backupWrite/List/Read`, il faut une APK ≥ 1.40, `web_min_apk` = 40) ; (2) **le cloud** du compte (`POST /backup`, gzip + base64, un document par appareil dans `brain_docs` kind `backup`, 12 appareils max ; serveur à REDÉPLOYER pour l'activer, sinon le module affiche « serveur pas à jour »). Jamais sauvegardés : clés d'API, jetons, coffre, session cloud (regex `SKIP`). Restauration : FUSION monotone par défaut (union des parties par date, plus grands compteurs, valeur locale gardée) ou REMPLACER ; depuis un fichier (sélecteur), les sauvegardes visibles du téléphone, ou le cloud. Nouvelle installation vide : la sauvegarde du téléphone est proposée au premier démarrage. Après une réinstallation, selon la version d'Android, l'appli ne voit pas toujours le fichier de l'installation précédente : le sélecteur « Depuis un fichier » marche toujours. Historique des Défis : 150 parties (avant : 40). Tests : `android/tests/t_backup.py`, `dualpulse_site/tests/test_launcher.py::test_backup_*`.

## 1.45 — Variantes : Élixir +, Roulette, 2v2 à la carte, Chess Edit, vrai Stockfish
- **Élixir +** : cartes Méga Chevalier (14 💧, atterrit n'importe où et écrase le 3×3), Armée de pions (5, remplit une rangée), Baril du fou (5, fou posé n'importe où, vol tournoyant au-dessus du plateau puis atterrissage), R.E.I.N.E (capture en sautant par-dessus les pièces). Sprites `img/chess/*{m,e,g,s}.png` + aura en jeu.
- **Roulette** (1v1) : deux rois seuls, les pièces sont tirées à la roulette à chaque tour.
- **2v2** : chaque siège (équipier, adversaires) est humain ou bot au choix ; capturer le dernier roi adverse termine la partie.
- **Chess Edit** accepte les parties de variantes (`variants.hist`) : poses/cartes = événements « drop ».
- **Jugement** lu sur les vrais scores Stockfish (mat) : coup MANQUÉ (mat existant perdu, sacrifice inutile) et coup FORCÉ (icône + statut), jamais « brillant » à tort.

## 1.46 — Game Clips : ouvertures mises en scène, vrais sons Chess.com, plus de variété
- **Lelex / GhorGhor** jouant les Noirs sortent la **Scandinave** ; un **Nasko** (ou variante) jouant les Blancs sort l'**Alien Gambit** (priorité si les deux se rencontrent). `Cxf7` (11ᵉ demi-coup) est un **brillant imposé** (`rec.clip.alien`).
- Son : l'enregistrement fourni joue sur ce sacrifice avec un **écho épique** (bus `epic`, reverb 4 s + 3 échos) ; si un son/voix de sacrifice a été joué **≥ 3 coups avant** un nouveau brillant, celui-ci reçoit le **witty alien**.
- Déplacements / prises / échecs : vrais sons Chess.com fournis (`chess_sounds_data.js`).
- Variété : traînée lumineuse, vrille en plein air (1 ou 2 tours + saut), **impact frame** (négatif / point noir).
- Titre d'ouverture discret (petite taille). Animation de promotion allégée (rayons en couche GPU, ombres réduites, plus de gros plan en double).

## 1.47 — Bots « IA » dans les Défis (Claude Fable 5, ChatGPT 6 Astra, Gemini 4 Argon, DeepSeek V4.1)
Illusion assumée : **aucune IA n'est interrogée** (zéro token). Chaque bot = profil de style (`js/ai_bots.js` : livre d'ouvertures, prudence/agressivité, taux d'erreurs) donné à Stockfish, via le même moteur que Nasko/Lelex (`styleMove`).
Niveaux (échelle de benchmark ChessBench oct. 2026, pas des Elo FIDE) : Gemini 4 Argon 2170 · Claude Fable 5 2150 (estimé, Opus 5.5 mesuré à 2111) · GPT-6 Astra 2045 · DeepSeek V4.1 1690.
Les ouvertures/styles sont des estimations (aucune source publique ne les détaille). Illustrations : les vrais logos (test).

## 1.48 — ChatGPT Prime (9999 Elo, GM) + effets AAA + perf
- **ChatGPT Prime** (`js/prime.js`, `js/m_prime.js`) : joue normalement (et plutôt mal) ses 5 premiers coups, puis **triche** : téléportation, saut par-dessus les pièces, pion qui bouge n'importe comment, pièce qui apparaît de nulle part, coup double, pièce qui mange une des siennes puis la ressuscite, enfin capture du roi (« règle 47 bis »). Il s'en sort toujours. Chaque coup a une **explication qui ne veut rien dire** (`P.babble`). Modes : toi contre Prime, ou Stockfish contre Prime (spectacle).
- Parties enregistrées dans `variants.hist` (mode `prime`, actions + FEN) : **éditables dans le Chess Edit** ; **Game Clips** : Prime est un personnage (scène `C.runPrime`).
- Chess Edit — nouveaux effets : glitch de téléportation (fantôme RVB + faille), tampon « COUP ILLÉGAL » + sirène, lignes de vitesse manga, flare anamorphique, rampe de ralenti. Perf : canvas à 1× hors qualité max, 30 i/s en « léger », pause onglet caché, fumée en sprite pré-rendu, plus de `shadowBlur`, listes de particules plafonnées.
- Logos réels pour les bots IA (usage de test).

## 1.49 — Prime battable + plot twist
~35 % des parties, Prime est **battable** (il triche à peine, ne se sauve plus en cas d'échec, joue faible). Si tu le mates : « De quoi tu parles ? Tu t'es fait checkmate. », le plateau fait un **180°** (pièces restes droites), il « prend notre place » et affiche **CHATGPT A GAGNÉ PAR CHECKMATE** ; la partie est enregistrée avec lui vainqueur (action `cheat: "twist"`). Chess Edit : le twist est rejoué (`Stage.twist`), et les coups `+` / `#` des parties de variantes sont maintenant reconnus (échec / mat).

## 1.51 — Prime discret + animations de déplacement
Les coups illégaux de Prime ne sont plus signalés : plus de ⚠, de tampon, de glitch ni d'aveu (notation SAN normale, même explication confiante que les autres, compteur retiré) — dans la partie et dans le Chess Edit. Le roi capturé est présenté comme un échec et mat. Seul le plot twist garde ses effets. Animations de glissement des pièces dans Prime (Stockfish contre Prime) et dans les scènes Game Clips (bot contre bot). Correctif : la liste de coups n'élargit plus la page (plateau énorme).

## 1.52 — Chess Edit « Shorts » : hard-sync, badges réels, effets signature
- **Icônes** : la feuille de badges fournie remplace toutes les icônes de coups (`img/badges/*.png`, `css/badges.css`) avec glow « HDR » (bloom coloré, luminosité poussée ; encore plus sur écran HDR).
- **Rotation corrigée** : plus aucune propriété `rotate` individuelle (elle tournait autour du coin du plateau) ; les pièces restent droites, c'est la caméra qui bouge (zoom ×1,8–2,8 sur la case d'arrivée, rotateZ −12…+15° à chaque impact). Plateau bord à bord, cases #EBEBEB / #767676, pièces détourées (contour noir, reflet des noires).
- **Hard-sync** (`buildSync`) : pas d'intro de 5 s ; coup de 70 ms (courbe 0,0.9,0.2,1) ; le coup clé tombe sur `dropTime` ; coups importants sur les temps de l'intro (≥ 450 ms), les autres sautés (setFen) ou joués en 60 ms sur les hi-hats ; chaque kick après le drop (≥ 220 ms) reçoit un coup ; analyse des basses (< 180 Hz) en fenêtres de 10 ms. Impact : zoom + rotateZ, flash blanc 0,45 / 45 ms, secousse ±18 px amortie ~180 ms.
- **Effets signature** : intro face-off 0,5 s ; chemin rouge #FF2A1A ; badges IA / ✖ + double onde + cadre de visée + lunettes « Deal With It » ; pièce rouge géante (×1,65, 22°) ; roi qui bascule (32°) ; cutscene « prompt & streaming » 0,6 s avant le drop ; strobe RGB grid blur (3-4 kicks) ; flèche jaune ; reality check (plat, vert/blanc classique, réplique finale du bot) ; rayon laser d'échec ; plus de textes « QUEEN DOWN / IT'S OVER », ni ×8, ni panneaux ⚠.

## 1.53 — Chess Edit : rendu déterministe + export MP4 60 FPS, corrections
- **Moteur canvas déterministe** (`js/chess_edit_render.js`) : `draw(t)` est une fonction pure du temps. Même code pour l'aperçu et pour l'**export MP4 image par image à 60 FPS fixes** (`js/chess_edit_export.js` : WebCodecs `VideoEncoder` H.264 → VP9 → AV1, `AudioEncoder` AAC → Opus, `mp4-muxer` vendorisé dans `vendor/`, mixage audio hors ligne `OfflineAudioContext` avec ducking ; secours `MediaRecorder` sur `captureStream`). Barre « Génération de l'edit : 45 % », puis lecteur `<video controls autoplay loop>` + bouton **TÉLÉCHARGER LE MP4**. Aucun `ctx.filter` / `getImageData` / `shadowBlur` dans `draw()` : halos, badges, pièces rouges / blanches, plateaux et fond flouté sont pré-rendus au chargement.
- **Plus d'écran coupé** : le canvas = tout l'écran ; `translate(centre) → shake → scale(S) → rotate(θ) → translate(−cible clampée)` avec `maxOffset = BS/2·(1 − 1/S)` ; cadre étendu autour du plateau.
- **Intro VS de 3,8 s** (entrée en glissade, zoom lent, particules, Elo qui grimpe, tension + lueur néon, flash puis 1er coup à 3,85 s) ; ensuite un coup toutes les 0,45–0,6 s même sur des beats doux : plus jamais de plateau figé. Rien ne démarre avant la fin du chargement / de l'analyse.
- **Badges** : palette complète (★ ! !! ?! ? ??) + logo IA sur tous les coups du bot ; plus de ✓ partout. **Overlays exclusifs** : un seul texte à la fois (fin > prompt > bulle de bot).
- **Panneau de configuration** : le chevauchement venait d'un nom de classe en double (`.ce-stat` en `position:absolute` côté scène) → renommé `.ce-statcard`, cartes en colonne flex.

## 1.54 — Fix export : « VideoFrames can't be created from tainted sources »
Dans le WebView, les images chargées depuis les assets rendaient le canvas « tainted » (origine fichier) : `VideoFrame` refusé. Les images du moteur de rendu (pièces, badges, avatars) sont maintenant embarquées en `data:` URI (`js/render_assets.js`, généré par `android/tools/gen_render_assets.py` — à relancer si `img/chess`, `img/badges` ou `img/bots` changent). Un test vérifie qu'aucune image « réseau » n'est utilisée.

## 1.55 — Chess Edit : réalisation « @Queens_ambit_1 », physique des pièces, co-pilote Gemini
- **Téléchargement Android** : `<video controlsList="nodownload">` (plus de menu natif sur une URL `blob:`) ; bouton rouge « TÉLÉCHARGER LE MP4 » = feuille de partage native (`navigator.share({files})`) → sinon sauvegarde `A.save` → sinon data URL ; bouton « ENREGISTRER DANS LE TÉLÉPHONE ».
- **Palette** : cases `#FFFFFF` / `#0B0B0B`, pièces blanches contour noir 2,5 px, pièces noires contour blanc 1,8 px, bloom blanc, demi-plateau cyan `rgba(0,245,255,.55)` + étoiles en diagonale sur `!!`.
- **Cadrage** : zoom 1,25–1,60 maxi, caméra sur le **milieu du mouvement** (départ ET arrivée visibles, ≥ 5×5 cases) ; case de départ allumée 80 ms avant, traînée de 110 ms, départ gardé à 40 % ; la vidéo s'arrête **2,0 s après le dernier coup** (fondu audio 0,8 s) ; respiration d'ambiance (jamais de plateau mort).
- **Bascule 3D finale** : dézoom 0,85, rotateX 45° (perspective bande par bande), rotation 180° avec traînée néon violet / or, impact à l'atterrissage, couronne « Winner » (verte) et « Checkmate » (rouge) au-dessus des rois.
- **Cutscenes** : BADASS ROOK (0,9 s : tour sombre aux yeux froncés, braises, fond rouge flouté) et PAWN EVOLUTION (pion → flash doré → Dame couronnée, mains divines, 4 flèches en X).
- **Physique des pièces** (pivot au centre exact : `translate → rotate → scale → dessin`) : inertie pendant le glissement (penche de 10–15°, étirement 1,12 × 0,92, 90 ms), pendule d'atterrissage `sin(t·45)·exp(−t·12)·0,25` + pop ×1,30 (easeOutBack), spin 360° en 140 ms (`cubic-bezier(.2,.8,.2,1)`) sur `!!` / `!` / sacrifice / ChatGPT Prime, respiration ±3° / ×1,0–1,06 au BPM, pièce capturée : 35°, flash blanc / rouge, évaporation en 120 ms.
- **⚡ CO-PILOTE GEMINI** (sans API) : « Copier le prompt » (coups numérotés + durée exacte de l'audio + schéma) → Gemini écoute la musique → « Coller le script JSON » (`GeminiEditScript` : intro, events {moveIndex, timestamp, badge, camera, vfx}, outro `3D_BOARD_FLIP_CHECKMATE`) → le moteur joue chaque coup au timestamp exact. vfx : `CYAN_HALF_BOARD_GLOW SHOCKWAVE_DOUBLE RGB_FLASH RED_PATH YELLOW_ARROW CHECK_BEAM BOSS_PIECE SPEED_LINES RED_TINT SPIN GLASSES PROMPT_STREAM CUTSCENE_BADASS_ROOK CUTSCENE_PAWN_EVOLUTION`.

## 1.56 — Yeux de la tour (cutscene BADASS ROOK) redessinés : orbite sombre, œil en amande à paupière oblique, iris dégradé jaune → rouge, pupille fendue, reflets, sourcils, lueur ; dessinés dans le corps de la tour.

## 1.57 — Yeux de la tour retirés (cutscene BADASS ROOK : tour seule sur fond rouge, braises, mouvement de caméra).

## 1.58 — Style ZaveeCHESS : la cutscene CUTSCENE_BADASS_ROOK devient « silhouette blanche » (plateau assombri à 85 %, pièce clé en blanc pur #FFF inclinée de −22°, lévitation, bloom doublé + étincelles, deux boîtes inclinées de −4° : question / réponse du bot) ; impact du drop = pièce blanche pure 150 ms + deux copies du plateau en `screen` (rouge −14 px, cyan +14 px) autour de la pièce (« White core + RGB radial split »).

## 1.59 — Mode AUTO refactorisé (rythme intro / drop, Z-order, flèche unique, punch, mixage, Prime battu)
- **Distribution temporelle** (`buildSync`) : intro VS 0–3,8 s → **intro calme** : 4 à 8 coups d'ouverture espacés de 1,1–1,6 s, glissement doux 240 ms (`easeInOutCubic`), sans flash / flèche / chemin rouge / strobe, cadrage doux → **DROP = 1er tournant / sacrifice / coup illégal** (meilleur score parmi les départs possibles) → **12 à 22 coups intenses consécutifs** (une séquence continue des derniers coups décisifs) calés sur les kicks (0,35–0,55 s ; réparti sur l'audio restant s'il est connu). Fin 2,0 s après le dernier coup.
- **Z-order** (`drawFx` en deux couches) : 0 plateau → 1 sol (départ, arrivée, chemin rouge ≤ 0,55) → 2 flèche / rayon d'échec → 3 **pièces** → 4 **un seul** signe par coup (badge en haut à droite : +38 % X, −38 % Y, ou lunettes, ou logo IA — jamais empilés).
- **Flèche jaune** : une seule dans toute la vidéo (dernier coup illégal / téléportation, ou mat final quand Prime perd).
- **Punch caméra** : sur chaque kick après le drop, zoom +0,22 en 16 ms puis `exp(−14·t)`, secousse 14 px, flash de bord blanc / cyan 60 ms.
- **Mixage** : bruitages lourds sur un bus « écho » (delay 140 / 280 ms, feedback 0,38, passe-haut 200 Hz sur la branche écho + petite réverb) à gain 1,35 ; couches synthétisées (bois + sub-bass sur prise, cristal sur échec, explosion grave sur mat) ; sidechain : musique à 0,45 pendant 220 ms (voix : toute leur durée), aperçu **et** export MP4 ; voix « This is the way » sur le mat.
- **Prime battu** : si la partie vient d'un mode où le joueur mate Prime (`rec.v.beaten`), le plot twist est retiré (case « Garder le plot twist ») : sur les 3 derniers coups Prime panique (texte rouge tremblant : erreur 500, « 404 Elo introuvable »…), flèche jaune sur le mat, couronne / badge mat sur les rois, écran « CHATGPT PRIME : 404 ELO NOT FOUND ».

## 1.60 — Règles de réalisation (vainqueur dynamique, rouge réservé, impact brillant cyan, overlay unique)
- **Vainqueur dynamique** : l'outro affiche `${NOM DU VAINQUEUR} GAGNE PAR ÉCHEC ET MAT` (jamais « ChatGPT Prime » en dur). La bascule 3D (script ou twist) n'existe **que si ChatGPT Prime joue** ; sinon outro normale : zoom sur le roi maté, couronne verte du vainqueur, badge `#` rouge sur le roi perdant, sans retourner l'échiquier.
- **Rouge** (`#FF2020`) réservé aux gaffes (`??`) et au roi maté ; `RED_PATH` / `RED_TINT` ignorés ailleurs ; bons coups : halo vert `#2CE65C` / bleu `#2E9AFE` sur les cases de départ et d'arrivée seulement.
- **Brillant / sacrifice** (thème 100 % cyan `#00F7FF` + blanc) : anticipation 120 ms (plateau à 30 %, pièce ×1,45 avec aura), hit-stop de 90 ms + flash + secousse brutale, 35 particules + 3 arcs électriques, demi-plateau cyan (`screen`), badge `!!` en `scale(2.2→1)` 140 ms, 2 anneaux sur tout le plateau, 4 coins de visée, et **les cases tremblent une à une** autour de l'impact (onde case par case).
- **THE ROOK !** : voix à fort volume (musique écrasée à 0,22) + étiquette à l'écran ; **Hawaii** : prévu en ouverture sur un fort écart d'évaluation, 1 fois par partie (le fichier audio `ENOS_CHESS_SND.hawaii` reste à fournir).
- **Overlay « Quel est ton prochain coup »** : réservé à ChatGPT Prime, 1 fois maximum par edit (sinon bulle de chat en bas, le plateau reste visible).

## 1.61 — Chess Edit : continuité, HERO MOMENT, cadence lente

- **Plus de saut invisible** : les coups du milieu de partie sont montrés en montage accéléré lisible (≈3,4 s, un coup toutes les ~90–140 ms, caméra plate, sans badge ni flash).
- **HERO MOMENT** : après un coup brillant / sacrifice (≥ niveau 3), plateau verrouillé 1,6 s (1,8 s pour THE ROOK), zoom lent 1,45→1,55, réponse adverse seulement après le cri.
- **Cadence après le drop** : 0,65–0,90 s par coup sur les vrais temps forts ; coups forcés du perdant sans effet ; pièce rouge géante uniquement sur le mat final ; strobe ≤ 2.
- **Drop des longues musiques (> 40 s)** : score pondéré par l'énergie soutenue après le drop (les kicks de pré-drop ne gagnent plus).
- Le son d'ouverture est « THIS IS THE WAY » (jamais Hawaii) : une fois en ouverture sur un gros swing, 2 max par partie.
- Test : `t_edit_flow.py`.

## 1.62 — Chess Edit : importer n'importe quelle partie Chess.com (PGN) avec pseudos et photos

- Carte « 0 · Importer » du studio : colle le PGN (Chess.com › Partager › PGN) → analyse Stockfish locale (`E.brain.reviewGame`) → partie enregistrée dans `chessedit.imports` (12 max) et sélectionnée.
- Pseudos (`White`/`Black`) et classements (`WhiteElo`/`BlackElo`) lus dans le PGN ; photos de profil choisies par 📷 (recadrées au centre, JPEG 256 px en data URI → canvas jamais « taché »). Intro VS, vainqueur dynamique, etc. les utilisent.
- Volontairement **aucun réseau** (CSP `connect-src 'none'`) : pas de téléchargement depuis Chess.com. Une capture PNG seule ne contient qu'une position, pas la partie.
- Test : `t_edit_import.py`.

### 1.62.1 — correctif import
- Un PGN collé depuis un téléphone (en-têtes sans ligne vide avant les coups) était refusé (« PGN illisible ») : `K.normPgn` (chess_review.js) remet la forme attendue (en-têtes, ligne vide, coups sur une ligne). Utilisé par l'import Chess Edit et par l'analyse de partie. Test : `t_edit_import.py` (`pgn_phone.txt`).

## 1.63 — Brillants sur sacrifice de dame/tour + remplissage depuis une capture Chess.com

- **Jugement** (`chess_brain.js`, `K.quality`) : un sacrifice de dame ou de tour qui fait avancer un mat forcé (ex. 20...Df1+ !! Txf1 Txf1#) est « brillant », comme sur Chess.com (avant : classé « meilleur » car il y avait déjà un mat).
- **Import Chess Edit** : bouton « 📸 Remplir depuis une capture Chess.com » → modèle de vision (clé Groq, comme le scanner de documents) lit pseudos, classements, couleurs et rectangles des photos de profil (recadrés en carré 256 px). Les couleurs sont corrigées d'après les en-têtes du PGN s'il est collé. Les noms/photos d'une importation précédente ne masquent plus le PGN suivant.
- Tests : `t_edit_import.py` (vision simulée en test).

## 1.64 — Brillant sur sacrifice en position gagnante + musiques longues à 2 drops

- **Jugement** (`chess_brain.js`) : un sacrifice de tour / dame (perte nette ≥ 4) qui garde la victoire (≥ +3) est « brillant » même quand on gagnait déjà (≥ +6) — cas Chess.com `Txa7 !!`. Les positions écrasantes (≥ +20) restent exclues.
- **Analyse audio** (`chess_edit_audio.js`) : `drops[]` = drops forts (≥ 50 % du meilleur score, montée ≥ ×1,6, ≥ 8 s d'écart, jamais dans les 8 dernières secondes d'un morceau long) ; le **dernier** est le drop principal (`mainDropTimestamp`), le précédent est le 1er tournant.
- **Montage** (`chess_edit_map.js`, `buildSync`) : avec 2 drops, ouverture calme (≤ 10 coups, 1,1–2,4 s) → **1er drop sur un coup NORMAL** (kind `drop1`, effets pleins mais ni hero ni badge) → phase normale (kind `mid`, 1,1–2,9 s) → montage accéléré si besoin → drop principal → finale 0,65–0,90 s / coup. Sur une musique longue la partie remplit la musique : rythme étiré avant le drop (jamais de plateau figé > 3 s), queue jusqu'à 34 coups.
- Tests : `t_edit_long.py` (WAV de 100 s à 2 drops, partie de 45 demi-coups, brillant Txa7).

### 1.64.1 — correctif brillant (partie réelle La_Loi_De_Fortes)
- Cause réelle : sur ce PGN, 20.Txa7 est le MEILLEUR coup (≈ +1,1) mais l'évaluation « après » (autre recherche, 220 ms) donnait 36 cp de moins → « bon ». `K.judge` : si le coup joué est le meilleur coup du moteur, sa valeur est celle de la position (bruit entre deux recherches) ; tout sacrifice (perte ≤ 120) est confirmé à 3× le temps. Test : `t_edit_long.py` avec `pgn_loi.txt` (PGN réel).
- Bouton de capture raccourci (le texte débordait sur les boutons photo).

## 1.65 — Défis › Équipes : 2v1, 3v1, 4v1, 2v2, 3v2, 4v2

- Nouveau mode **« 👥 Équipes »** (module Défis) : chaque camp est une équipe de 1 à 4 membres qui jouent **à tour de rôle** (coup n de l'équipe → membre n mod taille). Membres au choix : **joueurs** (Toi, Joueur 2-4, passe-passe sur le téléphone), **bots Stockfish** (400-3200 Elo), **personnages** (Nasko, Lelex, Pénoire, Naskurieux, GhorGhor, Naskolit, Jester, ETO, E.N.O.S., Stockfish) et **chat bots IA**.
- Réglage : format (2v1…4v2), camp de l'équipe n°1 (Blancs / Noirs / hasard), un sélecteur par membre ; dernier choix mémorisé (`defi.team`).
- Technique : `g.pl[c]` est un getter qui renvoie le membre au trait (tous les rôles existants — jugement, Elo dynamiques, Jester, styles — fonctionnent par membre) ; `g.tname` = noms d'équipe (« Nasko + ETO »), `mv.by` = auteur de chaque coup. Le 1er personnage doué de parole de chaque équipe parle pour elle. GhorGhor ne se transforme pas en équipe.
- Parties enregistrées avec noms d'équipe (replay, Chess Edit, import). Test : `t_teams.py` (les 6 formats, rotation vérifiée, interface, partie jouable avec humain).

## 1.66 — Chess Edit : icônes des joueurs, équipes, intros / outros variés

- **Jamais « Toi » écrit** sur une vidéo : prénom du profil. **Icônes aléatoires** (30 icônes pixel-art, `img/icons/ic01–30.png`, embarquées dans `render_assets.js`) pour tout **joueur humain** sans photo ; tirées de la partie + du nom (même rendu aperçu / export), jamais deux fois la même. **Les bots gardent leur icône d'origine** : têtes (Nasko, Lelex…), pastille turquoise « ETO », rouge « ENOS », grise « SF » (Stockfish / Bot N).
- **Équipes** : la partie enregistrée garde `teams` et l'auteur de chaque coup (`mv[6]`). Intro : 2 panneaux d'équipes (avatars + noms + « 4 VS 1 »), 2 animations ; **bandeau d'équipes en jeu** (membre qui vient de jouer agrandi + lumineux, suivant en surbrillance) ; outro « ÉQUIPE BLANCS / NOIRS » avec les avatars des gagnants.
- **Intros solo variées** (choisies par la partie) : face-à-face, SLASH diagonal, CARTES holographiques, TERMINAL glitch. **Outros variés** : tampon, CARTE DE VICTOIRE (laurier + particules), ÉCLATS (l'image se brise), CINÉMA (bandes noires + nom révélé). Code : `js/chess_edit_scenes.js` (aussi chargé sur PC).
- Test : `t_edit_scenes.py` (61 images ; `SHOTS=dossier` pour les enregistrer).

## 1.67 — Icônes animées d'ETO (écran 8-bit) et d'E.N.O.S. (œil rouge)

- Les icônes d'origine (`img/bots/eto.png`, `img/bots/enos.png`) remplacent les pastilles. Le cadre métallique est l'image ; **l'écran d'ETO et l'œil d'E.N.O.S. sont redessinés en direct** (`js/anim_icons.js`, fonctions pures du temps : utilisables dans la vidéo 60 FPS déterministe et dans le DOM).
- **ETO** : sourire, `^_^` joyeux, clin d'œil, surpris « O », triste (larmes), réfléchit (regard en haut), regarde à gauche / droite, parle (bouche qui s'ouvre au rythme de la parole), clignements, balayage d'écran, glitch au changement d'humeur.
- **E.N.O.S.** : iris qui tourne, pupille carrée qui regarde autour, clignement à volets, SCAN (paupières mi-closes + ligne de balayage), ALERTE (flash, viseur qui pulse), VERROUILLAGE (viseur qui se resserre, pupille fine), réflexion (points).
- **Chat box** : l'avatar d'ETO / E.N.O.S. est un `<canvas class="bot-anim">` (≈ 15 images/s, 1 image/s si « réduire les animations ») ; il prend l'humeur de la réplique (bug de l'adversaire → ETO triste, E.N.O.S. en alerte, etc. — `animIcons.moodOf`).
- **Chess Edit** : intro VS (humeur selon la séquence), bulles de dialogue (humeur selon la réplique), bandeau d'équipes (humeur selon le dernier coup), victoire d'équipe. Test : `t_anim_icons.py` (`SHOTS=dossier` pour les planches d'humeurs).

## 1.68 — FAHH (erreurs) / FAHH ralenti (gaffes) + « qui a joué » en équipe

- **Sons** : `js/fahh_data.js` (mp3 embarqués). Erreur / coup manqué = `fahh` ; gaffe = `fahh_slow` (4,2 s) ; chacun avec choc grave (`thud`) sur le bus « hit » (écho spatial comme les autres bruitages) et la musique baisse pendant le son. Les coups passés en accéléré restent muets.
- **Pause sur les gaffes** : la partie se fige 1,7 s après la gaffe (comme le moment héros), caméra serrée ×1,38 → ×1,5 tenue pendant le FAHH ralenti, arrêt sur image de 140 ms.
- **Équipes** : à chaque coup, bandeau NOIR sobre (dalle inclinée, reflet qui balaie, traînées blanches, étincelles) avec l'avatar du joueur et son NOM seul — aucun mot, aucune couleur d'alerte. Compteurs blancs sous chaque avatar (◆ brillants, ! erreurs, ✕ gaffes). Tests : `t_edit_hits.py`.

## 1.69 — Post-production WebGL (look « chess edit pro »)

- Analyse d'une référence pro (ChessFXs) : bloom HDR, assombrissement avec projecteur sur la pièce héros, traînée de fumée turbulente, plateau qui se déforme à l'impact, plateau en feu avec braises, profondeur de champ + vide final, aberration chromatique, niveaux de gris.
- `js/chess_edit_gl.js` : UN fragment shader WebGL2 appliqué au MONDE (plateau + pièces) après le rendu 2D, avant les textes/bandeaux. Pistes calculées depuis la timeline (fonctions pures de t → aperçu = export, 60 FPS déterministe) :
  - **coup brillant** : halo qui monte avant l'impact → fumée cyan + drapeau + nuit (×0,2) avec projecteur sur la case, lumière qui revient en ~3 s ;
  - **gaffe** : le monde se fige, se désature, projecteur + déformation légère ;
  - **drop / coups forts** : éclat et aberration courts ;
  - **mat** : plateau en feu (bords qui brûlent, braises, teinte orange) puis **vide** : tout part au noir sauf la pièce floue (DOF) + lame de lumière.
- Réglage « ✨ Effets pro » (`chessedit.fx`, activé par défaut) ; sans WebGL2 ou en cas d'erreur, retour automatique au rendu 2D. Test : `t_edit_gl.py` (WebGL logiciel SwiftShader).

### 1.69.1 — correctif export (« The radius provided (-2.08) is negative »)
- Cause : le bandeau d'équipe (avatar qui « pop » avec un easing à dépassement) donnait un rayon < 3 px, d'où `arc(…, r − 3·k)` négatif → l'export s'arrêtait à ~25 %. `sceneDisc` / `phFill` ignorent maintenant les rayons ≤ 1 px et le rayon de découpe est borné.
- Nouveau test de **balayage** `t_edit_sweep.py` : rend toute la vidéo (toutes les 70 ms) de 3 parties (solo, équipes, sans musique) × 5 intros/outros, GL compris ; vérifié qu'il reproduit le bug sur l'ancien code.

### 1.69.2 — correctif : pièces à l'envers
- Le shader WebGL échantillonnait le canvas avec un axe vertical inversé (v = 1 − y) alors que le canvas est envoyé tel quel (ligne 0 en haut) : tout le MONDE (plateau + pièces) sortait retourné verticalement (le projecteur visait aussi le mauvais endroit). Corrigé ; test d'orientation ajouté dans `t_edit_gl.py` (le rendu GL doit ressembler au rendu 2D, jamais à son retournement).

## 1.70 — Cadences Chess.com dans les Défis (bullet, blitz, rapide, différé) + Elo affichés par cadence

- **Cadence** (sélecteur dans chaque défi) : **Bullet 1 min**, **Blitz 3 min**, **Rapide 10 min** (pendule sans incrément, 1ers coups gratuits, drapeau = « Temps écoulé », nulle si le vainqueur n'a pas de quoi mater, pendule restaurée par « Annuler ») et **Différé 3 jours par coup** (pas de pendule : partie enregistrée après chaque coup dans `defi.daily`, carte « Parties en différé en cours » à l'accueil, reprise avec jugements conservés, échéance dépassée = perdu).
- **Bots rapides** : leur réflexion = min(300 / 700 / 1000 / 1500 ms, temps restant ÷ 20). La force réelle (`eloReal`, niveau Stockfish) ne change pas.
- **Elo affichés** (`K.TC_TOP` / `K.tcElo` dans `chess_brain.js`, modifiables) : rapide et différé : Stockfish / ETO / E.N.O.S. = 3200 ; **blitz** 4100 / 4000 / 3900 ; **bullet** 5000 / 4900 / 4800. Les autres bots : Elo + k × (Elo − 1000) (k = 0,3 blitz, 0,55 bullet). Étiquette seulement (écran, répliques, vidéo Chess Edit : `rec.tc`, `pwElo` / `pbElo`).
- PGN : en-tête `TimeControl`. Test : `t_defis_tc.py`.

## 1.71 — Refonte du menu Modules (hub 7 catégories)

- **Hub** (`js/hub.js`, `css/hub.css`) : l'onglet MODULES devient **7 catégories à icônes lumineuses** (Échecs, Cloud, Paramètres, Codage, Outils, Organisation, Ordinateur — `img/menu/cat_*.png`, découpées de la maquette). Chaque catégorie = une page en **sections** ; chaque module = une **tuile icône + nom, sans description** ; recherche instantanée, ligne « Récents », verrous et pastille PC conservés. Tous les modules existants restent accessibles (`ENOS.hub.has(id)`, `ENOS.modules.all()`).
- **Échecs façon Chess.com** : *Jouer* (Bullet / Blitz / Rapide / Différé : ouvrent les Défis avec la cadence déjà choisie), *Affronter* (bots, E.N.O.S., équipes, combat, Battle Royale, variantes, Prime, reprise d'une partie en différé), *Apprendre* (leçons, puzzles, ouvertures, mats, fourchettes, clouages, enfilades, conseils, entraînement), *Analyser* (analyse de capture, historique, import PGN), *Créer* (Chess Edit, Game Clips), *Profil*. Icônes Chess.com de la maquette (`img/menu/cc_*.png`).
- **Nouveau module « Profil échecs »** (`js/m_chessprofile.js`) : **Statistiques** par cadence et par période (V/N/D, précision, brillants), **Historique** (revoir, Chess Edit), **Prix** (22 succès débloqués par tes parties).
- **Accueil des Défis** : 24 modes rangés en sections (Contre l'IA, Personnages, En équipe, Spectacle), tuiles icône + nom (les détails sont dans la feuille de réglage).
- **Animations** : l'icône de la catégorie *voyage* jusqu'à l'en-tête (et revient), la tuile *s'agrandit* en module, entrées en cascade, **onde lumineuse + pression + vibration** au clic (hub, boutons, feuilles). Respecte « Animations » désactivées / réduire les animations.
- Tests : `t_hub.py` ; les anciens tests passent par `ENOS.modules.open(id)` / `ENOS.hub.has(id)`.

## 1.72 — Sacrifice de cavalier brillant + correctif des animations du hub

- **Sacrifice de CAVALIER brillant** (uniquement) : le cavalier vole **lentement** (2,8 s, en arc, aura cyan, images fantômes, ombre au sol) pendant que le **horse sound** (`img` embarqué dans `js/fahh_data.js`, bus « épique » : réverbération + échos) se joue ; le cadre s'ouvre sur le trajet puis plonge sur la case d'arrivée ; à l'atterrissage : **gros impact** (mat. boom + choc grave + arrêt sur image), badge « !! », voix « the knight » et tag **THE KNIGHT !**. Le planning réserve la place du vol (le coup précédent finit avant, le montage accéléré se termine plus tôt). Test : `t_edit_knight.py`.
- **Hub** : plus de doublon d'icône pendant le voyage (la grille cache l'icône qui vole), plus de « re-pop » de toutes les icônes au retour : seule la ligne Récents est mise à jour.

## 1.73 — Mode « Simultanée » (4 plateaux contre ETO / un bot) + son Chess Edit

- **Jeu** (`js/m_simul.js`, Échecs › Affronter › Simultanée) : 2 à 4 plateaux, un joueur (humain, bot, Stockfish, ETO, E.N.O.S.) par plateau, l'adversaire (ETO par défaut, ou un autre bot) joue les Blancs sur chaque plateau et fait le tour ; **il suffit qu'un seul membre gagne pour que toute l'équipe gagne**. Vignettes des plateaux voisins, partie enregistrée (`simul.hist`) et proposée dans Chess Edit. Noms en double numérotés (2), (3), (4).
- **Chess Edit Simultanée** (`js/chess_edit_simul.js`, `E.editSimul.build` + `E.editSimul.Renderer`) : les plateaux sont alignés dans un couloir ; ETO joue sous les yeux du joueur, puis **court hors de l'écran** (traînée cyan) pendant que la caméra panote vers le plateau suivant, où il arrive et joue « en face ». Flèches gauche / droite avec **mini-plateau du voisin**, bandeau de tous les plateaux, bannière VICTOIRE / PERDU, outro d'équipe. Les passages les plus dramatiques (brillants, gaffes, mats, fin de plateau) sont gardés pour tenir dans la musique ; sons calés sur les impacts (coup/prise/échec/mat, voix des brillants, FAHH).
- Choix du moteur de rendu automatique (`tl.simul`) dans l'aperçu et l'export vidéo.
- **1.73.1 (correctif)** : « Générer » et « Aperçu rapide » répondaient « Timeline indisponible » pour une partie Simultanée (la timeline n’était pas marquée `viral`) ; test d’interface `t_edit_simul_ui.py`.
- Tests : `t_simul.py` (jeu), `t_edit_simul.py` (balayage de toutes les images + captures).

## 1.74 — Sons One Piece sur imprécision / erreur / gaffe (Chess Edit)

- 3 bruitages ajoutés dans `js/fahh_data.js` (rognés : silence initial retiré, fondu de fin) : `op_imp` (« Weird Anime WTF », 1,1 s) = **imprécision**, `op_err` (« funny 187 », 2,15 s) = **erreur**, `op_gaffe` (« funny 210 », 2,9 s) = **gaffe**.
- Ils **coexistent** avec les FAHH existants : pour les erreurs et les gaffes, un coup sur deux (parité du n° de coup, donc stable d'un rendu à l'autre) joue le FAHH (normal / ralenti), l'autre le son One Piece ; l'imprécision (qui n'avait aucun son) joue toujours `op_imp`. Même choc grave + coupure de la musique que les FAHH.
- Logique dans `E.editMap.errSfx(key, t, n, soft)` (utilisée aussi par la Simultanée). Test : `t_edit_onepiece.py` ; `t_edit_hits.py` adapté.

## 1.74.1 — correctif : « Télécharger » / « Enregistrer » faisaient planter l'application

- **Cause** : le MP4 entier (30 à 80 Mo) était converti en UNE chaîne base64 puis envoyé d'un seul appel au pont Java (`saveMedia`) : saturation mémoire du WebView → plantage.
- **Correction** : écriture **par morceaux de 768 Ko** (`saveBegin` / `saveChunk` / `saveEnd` dans `FilesBridge.java` + `LocalBridge.java`, `N.files.save` dans `native.js`), directement dans `Download/ENOS` ; le Blob n'est plus jamais copié en entier en mémoire ; en cas d'échec le fichier partiel est supprimé. Dans l'application, « Télécharger » enregistre directement (le partage de fichier et le repli data-URL, qui plantaient aussi sur les gros fichiers, ne sont utilisés qu'en navigateur).
- Test : `t_save_native.py` (faux pont natif, fichier de 40 Mo reçu en entier, aucun appel > 1 Mo).

## 1.74.2 — répartition des sons One Piece

- **Gaffe** : FAHH ralenti uniquement (plus de son One Piece). **Coup manqué** : One Piece « funny 210 » (`op_gaffe`). Erreur : FAHH / One Piece 187 en alternance ; imprécision : One Piece « WTF ». (`E.editMap.errSfx`, test `t_edit_onepiece.py`.)

## 1.75 — Journal de plantages (mobile + PC) et Copilote de jeu (PC)

- **Journal de plantages — mobile** : `CrashLog.java` (fichier privé `files/crash.log`, 256 Ko) enregistre les exceptions Java non rattrapées (pile complète), la **perte du processus du WebView** (cause fréquente d'une fermeture brutale : l'écran est maintenant recréé au lieu de fermer l'application), la **cause de fin de la session précédente** (Android 11+ : plantage, mémoire basse, ANR, signal…) et un témoin d'arrêt anormal ; `js/crashlog.js` (chargé en premier) ajoute les erreurs JavaScript, les promesses rejetées, la mémoire JS et les **derniers boutons touchés**, et prévient au lancement suivant. Écran **Paramètres › Journal de plantages** (`m_crashlog.js`) : lire, **copier**, **enregistrer** dans Téléchargements/ENOS, effacer. Rien n'est envoyé.
- **Journal de plantages — PC** : `nasko_crash.py` (`data/crash.log`, 512 Ko) : exceptions Python (principal, threads, « unraisable »), toute entrée `log.error` de l'application, plantages natifs (`faulthandler` -> `crash_native.log`), témoin `session.run` (arrêt anormal de la session précédente), erreurs JavaScript des pages (`POST /api/crash/log`, 40/min max). Carte « JOURNAL DE PLANTAGES » dans Réglages > GAMING (actualiser / copier / effacer). `static/crashlog.js` = copie de `js/crashlog.js` (synchronisée par `build_learn_data.py --sync`).
- **Copilote de jeu — PC** (`nasko_gamecoach.py`, Réglages > GAMING) : généralise l'assistant LoL à n'importe quel jeu. Tu donnes le **jeu** et un **objectif** facultatif ; l'Œil capture l'écran (ou la fenêtre active) toutes les 3 à 120 s (défaut 6), ne rappelle le LLM que si l'écran a changé, se souvient des 3 derniers conseils et de l'image précédente, et souffle **un conseil de 14 mots** (bulle ou voix) : pas de répétition (90 s), 1 conseil / 8 s sauf urgence maximale, option « alertes importantes seulement », **PAUSE**, attente du processus du jeu (LoL / Valorant connus, sinon nom d'exe libre), **question libre** sur l'écran (« que dois-je acheter ? »). Profils : LoL, Valorant, jeux de tir, échecs (n'invente jamais un coup), autre. **Lecture seule** : aucune touche, aucun clic, aucune lecture de la mémoire du jeu (test automatique) ; captures jamais gardées. L'assistant LoL reste disponible.
- Tests : `t_crashlog.py` (mobile), `tests/test_crash.py`, `tests/test_gamecoach.py`, `t_pc_gamecoach_ui.py` (interface PC avec faux serveur). **Non testés ici** : compilation Java et vrai plantage sur téléphone, capture d'écran Windows, vrai LLM de vision, latence réelle.

## 1.76 — 5D Chess (mode de jeu mobile)

- **Échecs › Affronter › 5D Chess** : le jeu *5D Chess with Multiverse Time Travel*. Plusieurs **timelines** (lignes) et le **temps** (colonnes) ; les pièces se déplacent sur **4 axes** (colonne, rangée, temps, timeline) ; un coup peut **sauter** vers un autre plateau, ou **remonter dans le passé** et **créer une nouvelle timeline**. Moteur de règles pur dans `js/fived.js` (testable sous Node) : présent, timelines actives, limite de création, échec à travers le multivers, mat / pat, deux règles de victoire (**échec et mat** officielle, ou **roi capturable** = partie rapide), annulation, sauvegarde, IA à 3 niveaux (faisceau de recherche, un plateau du présent à la fois, 1 s maximum). Règles simplifiées : ni roque, ni prise en passant, ni double pas. Plateaux 5×5 (« petit », défaut) ou 8×8.
- **Présentation** (`js/fived_view.js`, `css/fived.css`) : constellation de plateaux de verre flottants sur un canvas 2D, **couche d'émission rendue à 1/4 et 1/16 de résolution puis ajoutée en mode « lighter » (bloom / halos néon)**, étoiles en parallaxe, nébuleuses, fils d'énergie animés entre les plateaux, barre « PRÉSENT » lumineuse, cadres cyan pulsants sur les plateaux jouables, flèches rouges d'échec, arcs lumineux vers les cases d'un autre plateau. Animations : la pièce **vole** (arc, traînée, rotation pour un voyage dans le temps), le plateau d'arrivée **se matérialise** à l'atterrissage, ondes de choc + étincelles, secousse, flash, **lignes de vitesse** pour un voyage dans le temps, **faisceau magenta + bannière « NOUVELLE TIMELINE »** quand une timeline naît, caméra qui suit l'action et se cadre sur les cibles. **Couleurs Display-P3** (rendu « HDR » : néons plus saturés) quand l'écran large gamme le permet — sinon rendu sRGB ; ce n'est PAS du HDR vidéo (pas de luminance au-delà du blanc de l'écran). Réglage « Effets réduits » (résolution ≤ 1,25, moins de bloom, 30 images/s au repos pour la batterie).
- **Sons synthétisés** (WebAudio) : sélection, saut, **voyage dans le temps** (balayage + écho), **nouvelle timeline** (grave + arpège), prise, échec, victoire ; **vibrations** aux moments forts.
- **Tutoriel interactif en 8 étapes** (`STEPS` dans `m_fived.js`), joué avec de vrais touchers : échiquier normal, multivers, plusieurs plateaux au présent, saut entre timelines, **capture dans le passé (nouvelle timeline)**, les pièces en 4D (touche chaque pièce), **échec à travers le multivers**, fin. Cases qui brillent, ETO qui répond, carte pédagogique en haut. Fiche **Règles** (6 pages) accessible partout.
- Écran d'accueil animé (une partie d'ETO contre lui-même tourne en fond), parties **contre ETO** (niveaux 1 à 3, Blancs / Noirs / au hasard) ou **à deux** sur le même téléphone, **reprise** de partie, annulation du tour, vue d'ensemble 🔭, bouton Retour d'Android géré (`E.backHandlers`).
- Tests : `t_fived_engine.js` (Node : 44 vérifications de règles, IA contre IA), `t_fived_ui.py` (accueil, partie, tutoriel complet joué), `t_fived_fx.py` (voyage dans le temps, mat, promotion, reprise, Retour). **Non testé ici** : performances et fluidité sur un vrai téléphone, rendu P3/HDR sur un vrai écran, son.

## 1.77 — Chess Fog (échecs dans le brouillard) + icône de Stockfish

- **Icône de Stockfish** : la morue (`img/bots/stockfish.png`) remplace la pastille « SF » dans Chess Edit et les équipes (aussi embarquée dans `render_assets.js` pour l'export vidéo). Les « Bot 400 Elo » gardent leur pastille.
- **Chess Fog** (Échecs › Affronter › Chess Fog) : tu ne vois que **tes pièces et les cases où elles peuvent aller / qu'elles attaquent** ; le reste est dans le brouillard. Tour / fou / dame : chaque ligne jusqu'à la 1ʳᵉ pièce incluse ; cavalier / roi : leurs cases d'arrivée ; pion : la case devant (même occupée) et ses 2 diagonales. **Pas d'échec ni de mat : capturer le roi gagne.** Roque et promotion (choix) permis, pas de prise en passant ; nulle après 100 demi-coups sans prise ni coup de pion. Quand l'adversaire capture une de tes pièces, tu es informé (case + pièce qui a pris).
- **L'adversaire (ETO) ne triche pas** (`js/fog.js`, `FogBot`) : il ne reçoit jamais le vrai plateau, seulement une « vue » (`FG.view`, cases cachées = 99). Il garde une **croyance par particules** (14 mondes plausibles, 8 au niveau 1, 24 au niveau 3) : à chaque coup adverse il ne garde que les mondes **compatibles avec ce qu'il voit** (mêmes cases visibles, mêmes contenus), en fabrique de nouveaux si aucun ne l'est, puis choisit son coup en moyenne sur ces mondes (réponse adverse, reprise au niveau 3, petit bonus pour les coups qui « éclairent » des cases). Test anti-triche automatique (`t_fog_engine.js`) : le bot tourne derrière un proxy qui refuse tout champ hors de la vue ; deux vrais plateaux qui ne diffèrent que dans le brouillard donnent la même vue ET exactement le même coup ; ses coups sont toujours légaux. Niveaux 1 à 3 (niv. 3 ≈ niv. 2 +, niv. 2 et 3 battent 10-0 le niv. 1).
- **Joueur contre joueur** (même téléphone) : après chaque coup un **écran de passage** cache le plateau (« Passe le téléphone aux Noirs — JE SUIS PRÊT »), chacun ne voit que sa vue, plateau retourné pour les Noirs. Partie contre ETO : niveau 1-3, Blancs / Noirs / au hasard.
- **Présentation** : brouillard animé (brume qui dérive, bruit, cônes de lumière doux autour de la zone vue, liseré cyan à la frontière), les cases cachées ne sont jamais dessinées (le brouillard n'est pas un simple voile par-dessus), pièces ennemies qui « apparaissent » avec une onde ambre, captures annoncées (message rouge + gerbe d'étincelles), **fin de partie : le brouillard se lève** et révèle tout le plateau. Reprise de partie, menu (son, vibrations, abandon, règles), bouton Retour d'Android.
- Correctif commun : la taille du canvas (5D Chess et Chess Fog) se mesure avec `clientWidth` (l'animation d'entrée `scale(1.06)` agrandissait de 6 % le plateau).
- Tests : `t_fog_engine.js` (Node, 19 vérifications), `t_fog_ui.py` (partie contre ETO, partie complète jusqu'à la levée du brouillard, JvJ avec passage, reprise, Retour). **Non testé ici** : fluidité sur téléphone, force réelle du bot face à de bons joueurs.

## 1.78 — Bots « moteurs » : Leela Chess Zero, Maia, Ethereal, Berserk, Koivisto

- **7 nouveaux adversaires** dans les Défis (et dans Simultanée, Équipes, Chess Edit) : **Leela Chess Zero (Lc0)**, **Maia 1100 / 1500 / 1900**, **Ethereal**, **Berserk**, **Koivisto**, avec leur logo (`img/bots/lc0|maia|ethereal|berserk|koivisto.png`). Icône de Berserk = celle fournie par toi (cheval rouge).
- **Ce sont des PROFILS DE STYLE, pas les vrais moteurs** : ces programmes sont des exécutables UCI (Lc0 demande même un réseau de poids et un GPU), impossibles à embarquer dans le téléphone. Comme pour les bots IA, **Stockfish.js joue à leur place** avec leur style : ouvertures (`ai_bots.js`), goût pour les prises / échecs, fréquence d'erreurs. Les fiches le disent (« Profil de style »). Niveaux **estimés** (Maia = 1100 / 1500 / 1900 avec erreurs « humaines » réalistes ; Lc0 / Ethereal / Berserk / Koivisto ≈ 3300-3400, Berserk le plus agressif, Lc0 le plus positionnel). Les vrais moteurs pourraient être pilotés depuis le **PC** (protocole UCI) : à faire si tu veux.
- Tests : `t_aibots.py` (11 profils, livres, fiches), `t_defis.py` (31 modes). Correction d'un test devenu faux depuis le nouveau menu (noms en majuscules).

## 1.79 — journal de plantages : les fermetures en arrière-plan ne sont plus signalées comme des problèmes

- Un journal montrait « MÉMOIRE BASSE (tuée par Android) · importance 400 » et « autre (13) [ISOLATED NOT NEEDED] » : ce n'étaient PAS des plantages (aucune exception Java, aucune erreur JS, aucun « Processus du WebView perdu »). Importance 400 = application **en arrière-plan** (« cachée ») : Android libère sa mémoire quand le téléphone en manque, l'application redémarre au prochain lancement. « ISOLATED NOT NEEDED » = un processus du WebView recyclé.
- `CrashLog.java` : ignore les processus isolés du WebView, et note une fermeture en arrière-plan comme une simple **INFO** (comportement normal) ; seules les fins au **premier plan** (plantage, ANR, mémoire basse au premier plan…) restent des « FIN » signalées au lancement.

## 1.80 — Game Clips : tous les bots

- **Game Clips** propose maintenant les **22 bots** en héros et en antagoniste (avant : 11) : les personnages, ETO / E.N.O.S. / Stockfish / Prime **+ Claude, ChatGPT 6 Astra, Gemini 4 Argon, DeepSeek, Leela Chess Zero, Maia 1100 / 1500 / 1900, Ethereal, Berserk, Koivisto** (liste calculée à partir de `E.aiBots`, donc les futurs bots y seront aussi). Test `t_clips.py` : scène réelle Berserk contre Maia 1500. Le **Battle Royale** garde sa liste de personnages (il tient un journal d'apprentissage par personnage), non modifiée.

## 1.81 — enregistrement de fichiers : la cause d'un échec est écrite dans le journal

- Quand « Télécharger » / « Enregistrer » échoue, le journal de plantages (Paramètres › Journal) note maintenant la cause exacte (`SAUVEGARDE · saveBegin refusé…`, `morceau refusé à N / M Mo`, `MediaStore a refusé…`, exception Java) côté JavaScript (`native.js`) et Java (`FilesBridge.java`).

## 1.82 — Auto-edit : synchro sur l'ÉNERGIE de la musique, SFX réorganisés, tous les brillants, titre « ÉCHEC ET MAT » AAA

- **Synchro sur l'énergie réelle** (`chess_edit_audio.js` : `kicks` = chaque impact de basse avec sa FORCE 0..1, `energy` = énergie par ½ s ; `chess_edit_map.js` : `buildSyncEnergy`). Avant, les coups étaient posés à intervalles réguliers dans des passages calmes (plages mortes, break de 12 s) puis s'enchaînaient. Maintenant : (1) on choisit la plus longue **fenêtre de groove** de la musique (séries de kicks forts, trous ≤ 2,6 s) et la musique démarre là (`musicStart` > 0, géré par l'aperçu et l'export) : la carte d'intro couvre la montée, le 1er coup tombe sur le 1er vrai kick ; (2) **un coup ne tombe QUE sur un vrai pic de basse** (force ≥ 0,5 ; ≥ 0,35 seulement s'il n'y en a pas de fort à moins de 1,2 s) ; (3) l'**espacement suit l'énergie** (intense ≈ 0,6 s, plus calme jusqu'à 1,85 s), pause après un brillant / une gaffe ; (4) les coups sautés passent en avance rapide juste avant le kick suivant. Sans analyse de kicks (musique absente / ancien fichier) : ancien montage.
- **Tous les coups brillants sont montrés** (8 sur 8 dans le test, chacun avec sa cutscene), plus gaffes, mat, ouverture ; le reste est rempli par ordre d'importance tant que le temps le permet.
- **SFX** : coup normal / prise = bois **sec** (sans écho) ; échec = cristal aigu **avec écho** ; brillant / sacrifice = **coup de tonnerre** + voix de la pièce (THE ROOK, THE KNIGHT…) avec la musique écrasée à **−8 dB** (level 0,4) ; **« THIS IS THE WAY » : une seule fois, au moment où l'écran de victoire / mat s'affiche** (plus jamais en cours de partie : supprimés l'« ouverture HAWAII » et la voix au mat).
- **Titre « ÉCHEC ET MAT »** (`chess_edit_scenes.js` : `mateAura`, `mateTitle`, `mateSub`, `mateCard`) : lettres **métal doré chromé extrudées en 3D** qui claquent une à une (échelle 3,4 → 1 + flou de vitesse), reflet blanc qui balaie, **aura** (halo pulsé, 18 rayons divins qui tournent, 3 ondes de choc, braises dorées), nom du vainqueur en lettres argentées entre filets d'or. Utilisé par les 4 outros (carte de victoire, éclats, cinéma, classique).
- Tests : `t_edit_energy.py` (avec ta musique : musicStart, 8/8 brillants, chaque coup pile sur un kick fort, espacement, « this is the way » unique à l'outro, −8 dB, bois sec / cristal écho), `t_edit_rules.py` / `t_edit_knight.py` adaptés ; balayage vidéo complet (7400 images) sans exception.

## 1.83 — « Stockfish 19 » à 3650 Elo (étiquette)

- Stockfish s'appelle **Stockfish 19** et s'affiche à **3650 Elo** en rapide / différé (blitz 4550, bullet 5450). (1.84 : ce n'est plus une étiquette, c'est le vrai Stockfish 19 — voir plus bas.)

## 1.84 — Vrai Stockfish 19, 16 bruitages d'edit, animations qui ont du flow

- **Stockfish 19 réel** : `vendor/stockfish19_src.js` (généré par `android/tools/gen_sf19.py` depuis le paquet npm `stockfish` 19.0.1, build `stockfish-19-lite-single`, réseau NNUE léger, 1 thread, 2,5 Mo). Chargé au premier besoin du moteur ; en headless Chromium : profondeur 18-19 en 2 s en MultiPV 3, mat en 1 trouvé. Si le WASM ne démarre pas (20 s), repli Stockfish 10. Sur PC (`static/learn/`) même fichier, copié par `build_learn_data.py --sync`.
- **16 bruitages** (`js/edit_sfx_data.js`, rognés, mono 80 kb/s, base64) répartis par rôle dans `chess_edit_map.js` (`POOL`, `PRE`), tirés **sans répétition** (le moins utilisé d'abord, hasard figé par la partie → même son en aperçu et à l'export) :
  - intro : « Thank you » Cuphead ;
  - échec et mat : KO Cuphead, mort Cuphead, klaxon NBA, Among Us, finishing hit Smash, mort de Mario (1.85) (les annonces ont le choc « finishing hit » dessous) ;
  - **pré-sons** (la chute du son tombe pile sur l'impact) : avant le mat Mario « oh nooo », « no no wait wait » ou reload ; avant le coup brillant clé « Made in Heaven », reload une seule fois sur un autre brillant ;
  - brillants : **boom cinéma** et tonnerre grave en alternance ;
  - excellent coup : « ding » Undertale (au plus 3, espacés de 3 s) ;
  - gaffe : FAHH ralenti, **gong** ou **flash bang** ; coup manqué : One Piece ou « awkward moment » ; nulle : Bob l'éponge déçu sur l'écran de fin.
  - **Voix de Levy** : chaque voix (THE ROOK, THE QUEEN…) au plus **une fois par partie** ; un 2e brillant de tour a le boom cinéma à la place.
  - Le lecteur (`chess_edit_sfx.js`) gère `pre: true` (départ = début du fichier, pas de recalage sur l'attaque).
- **Flash bang** : écran blanc aveuglant, couleurs brûlées, rémanence qui bave et **image figée** jusqu'à 1,15 s (jamais sur le coup suivant) — `Renderer.flashbangAt` / `drawFlashbang`.
- **Animations** : plus de mini-cutscene « cut3 » avant le coup clé (elle montrait le coup avant qu'il soit joué : la pièce semblait aller, revenir puis repartir). Les coups de la phase intense durent 200 ms (300 ms pour les coups clés) au lieu de 90 ms : la pièce **décolle en arc**, accélère jusqu'au kick (impact à pleine vitesse), laisse 5 images fantômes et une ombre.
- **Cases** : la case de départ et la case d'arrivée du dernier coup restent **allumées** (couleur de la qualité du coup, éclair blanc à l'impact). **Vague domino** sur brillant, mat, gaffe, drop, échec, prise de dame / tour : chaque case s'allume en **trame de points** (halftone) puis **tremble**, l'une après l'autre (55 ms par case) depuis l'impact. **Échec** : la case du roi s'embrase en rouge et une **colonne laser rouge** tombe sur lui.
- Tests : `t_edit_sounds.py` (16 mp3 décodés, voix uniques, boom/tonnerre, intro, pré-sons calés à 10 ms, 3 sons de mat différents sur 6 parties, gaffes variées, flash bang : écran blanc puis image figée, nulle), `t_edit_energy.py`, `t_edit_hits.py`, `t_edit_rules.py` mis à jour. Moteur : vérifié dans Chromium headless (http et file://).

## 1.85 — ChatGPT Prime : coups aberrants bien montrés, résurrection / invention / conversion

- **Nouvelles triches** (`js/prime.js`, `P.makeCheat`) : **revive** (il ressuscite une pièce qu'il a perdue, sur sa case de départ), **spawn** (il **invente** une pièce de nulle part : dame, tour, fou ou cavalier), **convert** (une de TES pièces change de camp sur place, champ `conv` = pièce d'origine). Le genre de triche est tiré au hasard (pondéré) puis l'un des 2 meilleurs coups de ce genre : plus seulement des prises.
- **Chess Edit** — chaque coup aberrant de Prime est **annoncé** : une **flèche verte « meilleur coup »** pousse depuis la pièce (pour une pièce inventée / ressuscitée / convertie : la case visée pulse, avec la pièce fantôme), le **message de ChatGPT** qui explique fièrement son « bon coup » s'affiche DÈS la flèche, la flèche s'efface, **puis** le coup est joué (380 ms, visible). La synchro énergie réserve 1 s avant chaque triche et 1,6 s après pour lire (`isCheat`, `e.announce`). Conversion : la pièce reste visible jusqu'à l'impact puis change de camp avec un éclair.
- Sons : **gunshot** sur les prises aberrantes de Prime ; **mort de Mario** ajoutée à la réserve des sons d'échec et mat. (`js/edit_sfx_data.js` est maintenant généré par `android/tools/gen_edit_sfx.py`, qui contient la table de rognage des 18 sons.)
- Test : `t_edit_prime_sfx.py` (3 nouvelles triches valides, pièces inventées variées, vraie partie Prime : annonce ≥ 0,45 s, message, pièce encore sur sa case pendant l'annonce, flèche visible puis effacée, pièce arrivée après l'impact, gunshot, aucun « BANG »).
- **Plus de lunettes de soleil** sur les coups illégaux (le coup est signalé par le badge ✖ et l'annonce).
- **Polices** (`js/edit_fonts_data.js`, chargées par `ENOS.editFonts.ready()` avant le premier dessin) : **Bebas Neue** pour tous les titres (`FONT`) et **Oswald** pour les bulles et petits textes (`TXT`), dans le rendu, les scènes et l'edit Simultanée. **Style néon** (`Renderer.neon`) : halo coloré large + halo serré + cœur clair, sans contour noir — étiquettes vocales (THE ROOK !…), textes tampon, noms et Elo de l'intro.
- **Écran VERSUS** (`P.introVersus`, toutes les intros 1 contre 1) : moitié rouge-orangée (joueur 1) / moitié bleue (joueur 2) séparées par une diagonale de lumière (halo orange d'un côté, cyan de l'autre, cœur blanc), rayons qui glissent, étincelles, avatars qui claquent, noms en néon, « VS » sombre éclairé orange (V) et cyan (S) qui claque au centre avec un flash. Les anciens styles restent forçables (`rec.introStyle`).

## 1.86 — Moteurs natifs : Stockfish 19 COMPLET + Obsidian, PlentyChess, Caissa, Viridithas

- **Binaires UCI ARM64 natifs** dans l'APK (`lib/arm64-v8a/libeng_<id>.so`, `android:extractNativeLibs="true"` → `nativeLibraryDir`, le seul dossier d'où une application Android peut lancer un exécutable). Compilés par **GitHub Actions** (`android/tools/build_engines.sh` : NDK du serveur, réseaux de neurones téléchargés, versions figées, chaque binaire testé `uci / isready / go depth 8` sous qemu-aarch64 ; mis en cache tant que le script ne change pas). Un moteur qui échoue est simplement absent de l'APK.
  - `sf19` : **Stockfish 19 officiel** avec son réseau COMPLET, `ARCH=armv8-dotprod`, statique.
  - `obsidian` : Obsidian n'existe que pour x86 (AVX2/SSSE3) → porté sur ARM avec **sse2neon** (chemin SSSE3 activé sur aarch64). Vérifié ici : compile en aarch64 et joue sous qemu.
  - `plenty` : cible `arch=android` du projet ; `caissa` : chemin NEON ; `viridithas` : Rust, cible `aarch64-linux-android` (dynamique bionic ; vérifié sur la version serveur du même code).
- **Pont Java** `EngineBridge` (`window.EnosEngine` : `list / start / send / stop`) : un processus par moteur, réponses renvoyées par lots de 12 ms à `ENOS.nativeEngine._recv`. Tous arrêtés à la fermeture de l'activité.
- **JS** `js/native_engine.js` : `ENOS.nativeEngine.worker(id)` imite un Worker ; `best(id, fen, {movetime})` ; `threads()` = cœurs − 2 (S23+ : 6 fils).
- **Stockfish 19 complet = moteur principal** sur le téléphone (`chess_local.js` : natif → WASM lite → SF10) : Threads 6, Hash 256 Mo. Toutes les analyses, jugements de coups et bots en profitent.
- **4 nouveaux bots** (Défis, Game Clips, Simultanée…) avec leurs logos : **Obsidian** (violet, cristal et cavalier), **PlentyChess** (turquoise et or), **Caissa** (or, déesse), **Viridithas** (vert, cavalier végétal). Livre d'ouvertures du profil, puis **le vrai moteur** joue (`styleMove` → `nativeEngine.best`, temps ≤ 1,5 s). Sans moteur natif (navigateur, PC) : Stockfish joue à leur place avec leur profil, et la fiche le dit.
- Test : `t_native_engine.py` (faux pont Java qui lance de VRAIS processus UCI : Stockfish 19 via Node et Obsidian ARM64 sous qemu — moteur principal natif, MultiPV, mat en 1, options, Obsidian rend un coup légal, fiche, partie Défis où Obsidian joue via le moteur natif). Le fonctionnement sur le téléphone lui-même (lancement des binaires par Android) n'est vérifiable que sur l'appareil.

## 1.92 — Échelle des 85 bots (de 1 Elo à Magnus) + Obsidian et PlentyChess réparés

- **Défis › Personnages › Bots (85)** : sélecteur par catégorie (Débutants, Intermédiaires, Avancés, Maîtres, Joueurs pro, Célébrités, Spéciaux, Adaptatifs, Odyssée), avatar + Elo, puis la fiche du bot (couleur, cadence). Données dans `js/bot_roster.js`, avatars dans `img/roster/` (embarqués pour le Chess Edit).
  - Chaque bot = **profil de style** joué par Stockfish : livre d'ouvertures de son niveau (2 lignes Blancs + 2 Noirs tirées de son nom) et **force calibrée sur l'Elo** (`skillOf` : coups AU HASARD sous 900 Elo — Noel à 1 Elo joue toujours au hasard —, gaffes et erreurs de plus en plus rares jusqu'à ≈ 2900).
  - **Mittens** affiche « 1 Elo »… et joue à 3200. **Adaptatifs** (Nisha, Tomas, Devon, Natasha) : ton niveau (`roster.adapt`, 1200 au départ), +100 quand tu gagnes, −100 quand tu perds.
  - Magnus Carlsen, Hikaru Nakamura, Levy Rozman et le Turc réutilisent leurs profils (ai_bots.js). Joueurs réels : « profil inspiré », répliques neutres, ce n'est pas la personne.
  - **Avatars** : portraits illustrés pour Magnus Carlsen, Hikaru Nakamura, Fabiano Caruana et Viswanathan Anand (fournis par le propriétaire) ; les autres ont un médaillon aux initiales (police Bebas Neue, couleur de la catégorie) en attendant leurs portraits.
- **Moteurs natifs** : 1.91 contenait Stockfish 19 complet, Caissa et Viridithas (chacun testé sous qemu en CI). Obsidian (le C de Fathom est compilé à part) et PlentyChess (outil de préparation du réseau compilé sur le serveur avec `-include immintrin.h -DARCH_ARM`, puis `make _nopgo arch=android`) sont corrigés dans `build_engines.sh`.
- Test : `t_roster.py` (85 bots / 9 catégories, profils liés, 1 Elo = hasard, Mittens, sélecteur + 85 avatars chargés, fiche, partie contre Noel, adaptatifs).

## 1.93 — Échelle à 107 bots, 40 portraits illustrés

- 40 portraits illustrés (planche fournie par le propriétaire, découpée en médaillons 256 px, liseré à la couleur de la catégorie) : Carlsen, Nakamura, Caruana, Rozman, Anand, So, Giri, Firouzja, Nepomniachtchi, Ding, Karjakin, Aronian, Vachier-Lagrave, Radjabov, Mamedyarov, Rapport, Alexandra et Andrea Botez, Anna Cramling, Polgár, Hou Yifan, Dzagnidze, Milliet, Krush, les chats (Mittens, Scaredy, Angry, Cool, Sassy), ChessGPT, Chippy, PAL 9000, Skyweb, Agent Chess, Deadlost, Grandpa Gambit, FrankenIsla, Isaac, Coach, Dr. Wolf. Les autres gardent leur médaillon aux initiales.
- **22 nouveaux bots** (107 au total) et une catégorie **Coachs** (Isaac, Coach, Dr. Wolf). Elo repris de la planche (Magnus 2882, Hikaru 2830, Caruana 2803, Levy 2500, ChessGPT 3000…). **Mittens** affiche toujours « 1 Elo » (la vanne) et joue à 3200. **ChessGPT** est un bot d'échecs à part, sans lien avec ChatGPT Prime.

## 1.94 — Streamers : Witty Alien, Julien Song, Blitzstream, Tushar, Pietro, Jynxzi

- Nouvelle catégorie **Streamers** dans l'échelle (113 bots), icônes fournies par le propriétaire (médaillons, liseré orange ; Witty Alien en cyan). Titre et Elo officiels affichés : Julien Song **MI 2320**, Blitzstream (Kévin Bordi) **MN 2288** (pic FIDE), Tushar (SadisticTushi) **AGM 1915**, Witty Alien **CM 2200**. **Jynxzi 450** ; **Pietro (Pietro Checkmate, speedruns, l'Attaque de la Licorne)** : **1760 FIDE** (≈ 2000-2100 en blitz sur Chess.com), joue **l'Attaque de la Licorne** avec les Blancs (1.e4 2.d4 3.f3 4.g4 quoi que fassent les Noirs : `system` dans bot_roster.js), parle avec ses phrases fétiches (« Beautiful… absolutely beautiful », « What a move. What a masterclass! », « Oh my goodness, what am I doing? », « The Unicorn is operational! », « He doesn't know the theory », « Fools would resign… only a true genius will win this position »).
- **Witty Alien = monstre** (`kind: "witty"`) : sort l'**Alien Gambit** (Caro-Kann : 5.Cg5 puis 6.Cxf7) dès que possible, puis joue à **pleine puissance** en cherchant à chaque coup le **sacrifice brillant** (`K.etoMove`, 1,6 s + 2,8 s de recherche de sacrifice, soit plus que ETO ; Stockfish 19 complet natif sur le téléphone). Affiché « CM · 2200 Elo… sur le papier ».
- Répertoires : Witty = Alien Gambit (vérifié). Pour les autres, aucun répertoire public fiable trouvé : livre d'ouvertures de leur niveau en attendant leurs vraies ouvertures.
- Test : `t_roster.py` (113 bots, Witty sort l'Alien Gambit jusqu'à Cxf7 contre la Caro-Kann, mode monstre).

## 1.95 — Glisser-déposer et premove (comme Chess.com) ; répertoires des streamers

- **Glisser-déposer** sur tous les échiquiers qui se jouent au toucher (Défis, Simultanée, ChatGPT Prime, Apprendre, Variantes, Conseiller, cours) : `board.js` (événements de pointeur) — la pièce suit le doigt, agrandie et au-dessus du doigt, les cibles s'affichent, la case survolée s'éclaire ; au lâcher = toucher départ puis arrivée (`onTap` ×2), coup refusé = la pièce revient. `touch-action:none` sur l'échiquier (`.cboard.dnd`). `opts.drag:false` le coupe.
- **Premove** (Défis, contre un bot) : pendant que le bot réfléchit, toucher ou glisser une de ses pièces prépare le coup (cases **rouges**, cibles pseudo-légales) ; il part tout seul juste après le coup du bot s'il est légal (promotion = dame), sinon « Premove annulé ». Toucher ailleurs l'annule ; ANNULER l'efface. Si le bot répond pendant le geste, le coup est joué normalement.
- **Répertoires** : Witty Alien (Alien Gambit prolongé : 7.Cf3, Fd3, Ce5+ et l'attaque, comme dans sa partie contre LileKoridze ; « ALIEN GAMBIT!! » / « BRILLIAAANT!! »), Blitzstream (Écossaise avec les Blancs, Caro-Kann avec les Noirs), Julien Song (la Française), Tushar (Gambit d'Halloween, Alien Gambit, Bongcloud, Système de Londres ; « trap the fatty queen », « fry the chicken »).
- Test : `t_dnd_premove.py` (gestes réels : glisser, case survolée, coup illégal refusé, 1.e4 glissé, premove glissé joué après le coup du bot, premove au toucher en rouge puis annulé).

## 1.96 — Défis rangés par familles (tout est un bot) + Arène PC

- Plus de tuile « Bots » à part : l'accueil des Défis est rangé par **familles** : **Bots E.N.O.S.** (les personnages inventés : ETO Brillant, E.N.O.S., Nasko, Lelex, Pénoire, Naskurieux, GhorGhor, Naskolit, le Jester), **Légendes** (Stockfish 19, Obsidian, PlentyChess, Caissa, Viridithas, Lc0, Berserk, Ethereal, Koivisto, Mittens, PAL 9000, Skyweb, ChessGPT), puis Joueurs pro, Streamers, Célébrités, IA, Débutants, Intermédiaires, Avancés, Maîtres, Chats & spéciaux, Coachs, Adaptatifs, Odyssée, En équipe, Spectacle. Familles nombreuses en grille serrée (4 par ligne, Elo sous le nom), compteur par famille. 148 tuiles.
- `el._api.families()` / `fighters()` exposent ces familles : l'**Arène PC** (`static/learn/arena.js`, propre au PC) affiche les mêmes familles sous ses grandes cartes « Bots E.N.O.S. » (grille d'avatars, clic = fiche du bot) et son combat de bots propose tous les bots (138).
- Tests : `t_roster.py` (familles), `t_defis.py` (148 tuiles), `t_pc_arena.py` (Arène PC, serveur statique sur static/learn).

## 1.97 — Chess Edit : case « Effets pro » remise à sa place (+ refonte Échecs du PC)

- Chess Edit Studio : la case « ✨ Effets pro » partageait la classe `ce-fxl` du calque d'effets (positionné en absolu) et s'affichait collée en haut à gauche de l'écran. `label.ce-fxl` reste maintenant dans le formulaire (`css/chessedit.css`).
- Côté PC (aucun autre changement sur le téléphone) : refonte « Obsidian Crimson » de tout ce qui touche aux échecs — hub Échecs unifié, écran de partie, Défi, Arène, lanceur Applications. Voir `docs/INTERFACE_ECHECS_PC.md`.

## 1.98 — Thème « Obsidian Crimson » : le téléphone au même design que le PC

- **Thème global** (`css/obsidian.css`, chargé en dernier ; `js/obsidian.js` pour la présentation) : police **Inter** embarquée (`fonts/`), noir obsidienne, cartes vitrées, boutons à dégradé cramoisi, feuilles et toasts arrondis, en-tête avec l'œil d'E.N.O.S. qui cligne, barre d'onglets vitrée à **icônes duotone** (`js/hub_icons.js`, tracés Lucide, partagé avec le PC). La couleur d'accent suit toujours le réglage « Thèmes ».
- **Accueil** : bandeau illustré (œil du kit), salutation, horloge, « Ton centre de commande personnel ».
- **Modules** : catégories en cartes (icône duotone + nombre de modules) ; carte **Échecs** mise en avant avec le cavalier.
- **Page Échecs** : héros animé « Joue. Apprends. Domine. » — un plateau 3D rejoue en boucle la partie de l'Opéra (Morphy, 1858) : pièces debout qui glissent, vague de lumière, étincelles sur les prises, mat qui pulse ; l'œil d'E.N.O.S. et son faisceau, le cavalier en parallaxe au doigt. Boutons « Défier E.N.O.S. » / « Bots & défis », vrais chiffres (142 bots, Stockfish 19). Les grands modes (Bots & défis, Contre E.N.O.S., Battle Royale, Variantes, ChatGPT Prime) en cartes illustrées, toutes les tuiles en icônes duotone (sans description), défilé des adversaires (clic = fiche du bot). La partie de démonstration s'arrête quand la page n'est plus visible.
- **Échiquier Obsidian** (crème / graphite, dernier coup et sélection en cramoisi) sur tous les plateaux du téléphone ; même plateau dans la version PC.
- **Défis / partie** : tuiles vitrées, bandeaux des joueurs, bulle du bot, plateau encadré. Correctif : dans la fiche d'un bot, le choix **Blancs / Noirs / Au hasard** n'allumait jamais le bon bouton (indicateur à 2 positions pour 3 boutons) : le bouton choisi s'allume maintenant.
- Les polices et illustrations du kit vivent désormais dans l'application (`fonts/`, `img/ui/`) et sont copiées vers le PC par `build_learn_data.py --sync`.
- Tests : `t_hub.py` (catégories duotone, héros 3D, défilé), `t_chess_cinepulse.py` (couleurs Obsidian).

## 1.99 — Abonnements ETO et Espace CEO

- **Abonnement** (Modules › Cloud › Mon compte, et Paramètres) : offres grand public **ETO Free** (vert, 0 €), **ETO Pro** (bleu, 9,99 €/mois ou 95,90 €/an), **ETO MAX** (jaune, 29,99 €/mois ou 287,90 €/an), **ETO Ultra** (violet, 119,99 €/mois ou 1 151,90 €/an). Cartes animées à la couleur de chaque offre (bordure lumineuse qui tourne, prix qui défilent au passage Mensuel ⇄ Annuel −20 %, reflet sur Ultra), badge **Actif**, tableau comparatif. Ce qui n'existe pas encore (messages ETO inclus, voix, ETO sur le PC, famille) est marqué « bientôt ». « Choisir » explique que le paiement arrive avec la publication sur le Play Store : rien n'est prélevé.
- **Espace CEO** (Paramètres) : éditions privées **E.N.O.S. Standard Edition** (amis), **E.N.O.S. Dev** (employés), **E.N.O.S. CEO** (toi et ton associé) avec leur contenu (mêmes profils que le PC : friends / dev / ceo). Jamais visible ailleurs que chez le CEO et dans l'app de test ; les éditions privées n'apparaissent jamais dans l'Abonnement.
- **Version active** (`js/plans.js`) : elle nomme l'application dans l'en-tête — **E.T.O. · AUTONOME** pour les offres ETO, **E.N.O.S. · AUTONOME** pour les éditions privées — avec un effet de bascule, teinte l'œil de l'en-tête et l'accent de l'application à sa couleur (Thèmes reste libre ensuite). Version réelle : E.N.O.S. CEO dans l'app de test ou après import du paquet CEO, sinon ETO Free.
- **Mode test** (app « Eto TEST » seulement, détectée par `Enos.isTestBuild()` côté Java) : simuler une offre depuis l'Abonnement (offres publiques) ou n'importe laquelle des 7 versions depuis l'Espace CEO, rideau d'activation à la couleur de la version, « Revenir à ma vraie version ».
- Test : `t_plans.py`.

## 1.100 — Offres repensées : échecs gratuits, abonnements vendus sur leur rentabilité

- **ETO Free** contient désormais **tous les échecs** (142 bots, moteurs natifs, Arène, Royale ×4, Variantes, 5D, Fog, Chess Edit, Game Clips, puzzles et revues illimités), sans publicité.
- **ETO Pro** (2,99 €/mois · 28,70 €/an) : le **Mobile Improver** (recompression nocturne des photos et vidéos, doublons et flous chaque semaine, corbeille 30 jours, rapport mensuel), sauvegarde vers son propre PC. **ETO MAX** (9,99 €/mois) : pilotage du PC, Auto-Clipper IA, copilote de jeu, passerelle d'API. **ETO Ultra** (119,99 €/mois) : équipes et entreprises, 10 personnes / 25 appareils, flotte, dépôt intranet, journal de plantages, édition à la marque.
- Chaque offre affiche **ce qu'elle rapporte** (bloc « rentabilité » : forfaits de stockage évités, outils remplacés, coût par personne). Comparatif refait. Ce qui est en préparation reste marqué « bientôt ».
- Stratégie complète (marché, économie unitaire, idées pour développeurs / entreprises / investisseurs, plan à 90 jours) : `docs/STRATEGIE_OFFRES.md`.
- Test : `t_plans.py` (nouveaux prix, échecs dans Free, blocs de rentabilité).

## 1.101 — Comptes ETO, licences signées, clés d'activation, révocateur, Assistant ETO

- **Compte ETO** (Modules › Abonnement) : inscription libre au serveur Dual Pulse (rôle `public`, cloisonné du personnel), connexion, « Actualiser », « Gérer le paiement », déconnexion ; bascule « J'ai déjà un compte / en créer un ».
- **Licence signée Ed25519** (`/launcher/v1/eto/license`, 7 jours) vérifiée **hors ligne** par l'application (WebCrypto, clé publique épinglée), 7 jours de grâce sans réseau. L'offre réelle vient de cette licence (ETO Free sans compte) ; l'app de test reste en E.N.O.S. CEO avec son simulateur.
- **Verrouillage réel par offre** : Pilotage PC, Colis, Synchro, Registre (MAX), Codelab (MAX), CinePulse / AudioLab (MAX, « studio »), Équipe (Ultra)… ouvrent la feuille « Avec ETO … » ; l'onglet PC montre « Ton PC, depuis ton téléphone ». Les échecs restent libres.
- **Paiement** : « Choisir » ouvre Stripe Checkout dans le navigateur (hôtes Stripe seulement, côté Java) ; le droit arrive par le webhook signé ; la licence est relue au retour. Sans clés Stripe sur le serveur : réponse honnête, rien n'est prélevé. Google Play : vérification serveur prête (`/billing/play`).
- **Clés d'activation** : « Activer une clé » (ou « J'ai une clé d'activation » sans compte) — format `ETO-XXXX-XXXX-XXXX-XXXX`, remise en forme pendant la saisie, **caractère de contrôle** (toute faute sur un caractère est détectée dans l'app avant l'envoi), connexion d'abord si besoin (la clé est gardée). Même offre déjà active : la durée s'ajoute ; offre supérieure : refus sans consommer la clé.
- **Espace CEO › Générateur de clés** (compte CEO du serveur requis) : offre, durée (7 j → sans limite), nombre (1-200), utilisations par clé, date limite d'activation, note ; les clés sortent une seule fois en clair (copier / tout copier), le serveur ne garde que leur empreinte SHA-256 ; liste des clés (statut Disponible / Utilisée / Expirée / Révoquée, utilisations) avec **Révoquer** (option : couper aussi les abonnements ouverts par la clé).
- **Espace CEO › Révocateur d'abonnement** : recherche par e-mail, origine (Stripe, Google Play, clé n°…, accordée), échéance ; « Révoquer » avec motif (journal interne) et, pour Stripe, annulation du prélèvement. L'application redescend en ETO Free à la relecture de sa licence (au plus tard 7 jours hors ligne).
- **Assistant ETO** (Modules › Cloud › Mon compte, Paramètres) : chat de support **100 % hors ligne** — 63 intentions (offres, prix réels du catalogue, paiement, résiliation, remboursement, clés, compte, échecs, Mobile Improver, PC, plantages…), normalisation (accents, « c koi »), synonymes, correction des fautes (Damerau-Levenshtein), poids des mots (idf), plusieurs questions dans un message, questions sur n'importe quel module (bouton pour l'ouvrir), boutons d'action, suggestions ; sinon repli honnête vers **dualpulse.co@gmail.com** (bouton « Écrire au support » : messagerie du téléphone, adresse fixée côté Java).
- Serveur : `app/launcher/eto.py` (+ tables `eto_subs`, `eto_events`, `eto_keys`, `eto_key_uses`), tests `dualpulse_site/tests/test_eto.py`.
- Tests : `t_eto_account.py`, `t_eto_keys.py` (vrai serveur local : génération → activation → révocation), `t_support.py` (50 questions libres : 100 %), `t_plans.py`.

## 1.102 — ETO Gateway : une clé d'IA par client, créée et recréée par le serveur

- **Serveur** (`dualpulse_site/app/launcher/gateway.py`) : avec la **clé de gestion OpenRouter** de DualPulse (`DP_OPENROUTER_MGMT`, API officielle de gestion des clés), le serveur crée pour chaque client ETO MAX / Ultra une clé `sk-or-v1-…` **plafonnée en dollars par mois** (`limit_reset=monthly`) : 2 $ en MAX, 25 $ en Ultra, 10 $ pour les éditions privées (`DP_AI_LIMIT_<OFFRE>`). **Si une clé existe déjà, elle est supprimée chez OpenRouter puis recréée** (rotation). La clé en clair n'est renvoyée qu'une fois ; le serveur ne garde que son identifiant. Changement d'offre : plafond ajusté ; révocation / offre sans passerelle : clé désactivée ; retour en MAX : réactivée. Routes `GET /eto/ai`, `POST|DELETE /eto/ai/key`, `GET /eto/admin/ai`, `POST /eto/admin/ai/revoke`. Sans clé de gestion : 503 honnête.
- **App** : module **ETO Gateway** (Cloud › Mon compte, Codage › Outils de développeur) — plafond de l'offre, « Obtenir ma clé » / « Recréer la clé » / « Supprimer », clé montrée une fois (copier, exemple compatible OpenAI pour ses projets), barre de consommation du mois lue chez OpenRouter, choix de la **source de l'IA** (ETO Gateway ou clé Groq).
- **Coffre et pont natif** : nouvelle entrée `openrouter` (Android Keystore) et nouveau service `openrouter` dans `NativeHttp` (hôte `openrouter.ai`, chemins `/api/v1/` seulement, clé injectée côté Java). Tout ce qui utilise l'IA (chat, commentaires d'échecs, scanner, analyse, Codelab…) passe par `E.ai.endpoint()` : noms de modèles Groq convertis pour OpenRouter, `reasoning_effort` → `reasoning`. Messages d'erreur propres (clé désactivée, plafond du mois atteint).
- Assistant ETO : sujet « ETO Gateway ».
- Tests : `dualpulse_site/tests/test_gateway.py` (faux OpenRouter en mémoire), `t_eto_gateway.py` (vrai serveur local + faux OpenRouter local `fake_openrouter.py` : création, chat passant par la clé, rotation, désactivation à la révocation).

## 1.103 — Mobile Improver : récupérer de l'espace sans perte visible

- **Moteur natif** `Improver.java` : photos JPEG de plus de 1,5 Mo et de plus de 30 jours (jamais les récentes), décodées, ramenées au plus à **12 Mpx** (réglable : garder / 12 Mpx / 8 Mpx), réencodées (qualité Haute 88 / Équilibrée 82 / Compacte 76). Une version n'est gardée que si elle pèse **au moins 25 % de moins** ET si la **qualité mesurée reste haute** (PSNR de la luminance ≥ 36 dB sur une réduction commune). EXIF recopiés (date, orientation, lieu, appareil, réglages de prise de vue). Préparation dans le stockage privé de l'application : la galerie n'est pas touchée.
- **Appliquer** : Android affiche sa propre demande d'autorisation (`MediaStore.createWriteRequest`, Android 11+) ; chaque photo encore identique à l'analyse (taille et date vérifiées) est copiée dans la **corbeille d'ETO** (copie vérifiée octet par octet en taille), puis remplacée sur place (même fichier, même place dans la galerie). Une photo modifiée entre-temps est laissée telle quelle.
- **Corbeille 30 jours** : restauration photo par photo (nouvelle autorisation Android), vidage immédiat, purge automatique après 30 jours. **Rapport** : espace récupéré par mois.
- **Automatique (ETO Pro)** : `ImproverJob` (JobScheduler) une fois par jour au plus, **téléphone en charge et batterie correcte**, 8 minutes et 300 photos au plus par passage, persistant après redémarrage ; notification « ETO a préparé N photos » qui ouvre le module. En Free : « Analyser maintenant » à la main.
- **Écran** Modules › Fichiers › Nettoyage › Mobile Improver : héros avec l'espace à récupérer, progression mise à jour sur place (bouton Arrêter toujours touchable), photos prêtes (Appliquer / Oublier), interrupteur Automatique (feuille « Avec ETO Pro » en Free), réglages, corbeille, rapport en barres.
- Pas encore : allègement des **vidéos** (HEVC) — annoncé « bientôt » partout (offre Pro, Assistant ETO).
- Vérifications : le Java compile contre l'API Android 34 (`android-all` de Robolectric) ; `t_improver.py` teste l'écran avec un faux pont natif qui reproduit les événements d'`Improver.java`. Le traitement réel des photos n'a pas été exécuté sur un téléphone.

## 1.104 — ETO Fleet, textes de l'application réécrits

- **ETO Fleet** (Cloud › Mon compte, offre Ultra) : création d'une équipe, invitations par code (`ETO-TEAM-…`, une ou cinq utilisations, 7 jours), 10 places propriétaire compris ; les membres profitent d'ETO Ultra tant que le propriétaire est abonné. Console : places, appareils en ligne, alertes (stockage < 10 %, batterie faible hors charge, version en retard, plantages), membres (rôles admin / membre, retrait), actions à distance de la liste fermée (ping, relire la licence, message, chercher une mise à jour, lancer l'analyse du Mobile Improver) avec compte rendu. Chaque application connectée envoie son état à l'ouverture et toutes les 10 minutes, puis exécute les actions reçues. Serveur : `app/launcher/fleet.py`, tests `tests/test_fleet.py` ; app : `js/m_fleet.js`, `t_eto_fleet.py`.
- **Textes** : offres, compte, clés, Espace CEO, ETO Gateway, Mobile Improver, Assistant ETO (63 réponses) et une trentaine d'écrans réécrits en phrases courtes et factuelles, sans jargon technique.

## 1.105 — Informations légales, statistiques anonymes, tableau de bord CEO

- **Informations légales** (Paramètres › Application) : conditions d'utilisation, conditions de vente, confidentialité, mentions légales. Textes sources dans `docs/legal/*.md` (projets à faire relire par un avocat ; les champs « à compléter » sont à remplir : forme juridique, SIREN, adresse, hébergeur, médiateur), convertis par `android/tools/gen_legal.py` en `js/legal_data.js`. Liens depuis la création de compte et le bas de l'Abonnement.
- **Statistiques anonymes** : désactivées par défaut, activables dans Informations légales › Confidentialité. Nombre d'ouvertures par module, au plus un rapport par jour, identifiant d'installation aléatoire haché par le serveur, jamais lié au compte (`js/metrics.js`, serveur `app/launcher/metrics.py`).
- **Espace CEO › Tableau de bord** : comptes ETO, revenu mensuel estimé (abonnements Stripe / Google Play), inscriptions et installations actives sur 30 jours (courbe), répartition par offre, clés activées, équipes, clés IA, modules les plus ouverts.
- Tests : `dualpulse_site/tests/test_metrics.py`, `t_legal_metrics.py`.

## 1.106 — Game Clips : mode Simultanée

- **Game Clips** propose trois modes : **Duel** (1 contre 1, comme avant), **Simultanée · 1 héros, 4 antagonistes** (le héros joue les Blancs sur les quatre plateaux et fait le tour de table) et **Simultanée · 4 héros, 1 antagoniste** (l'antagoniste joue les Blancs partout, chaque héros a son plateau et reçoit ses « cadeaux »). Choix des quatre personnages par mode, suivi du tournage plateau par plateau.
- Chaque plateau est une vraie scène mise en scène (`E.clips.run`) ; les coups sont ensuite entrelacés comme dans une simultanée réelle (coup du joueur central, réponse du plateau, plateau suivant). L'enregistrement suit le format de la Simultanée : Chess Edit en fait directement son montage « plateau à plateau » (`E.clips.runSimul`, `js/clips.js`).
- Chess Edit : le résumé de la Simultanée nomme le joueur central (et non plus toujours ETO).
- Test : `t_clips_simul.py` (deux modes, coups légaux, tour de table, montage Chess Edit, écran) ; `t_clips.py` inchangé et vert.

## 1.107 — Tous les bots en Simultanée et dans Game Clips, 1v2 à 1v6, ETO et E.N.O.S. au niveau maximal

- **Sélecteur de bots commun** (`js/bot_pick.js`) : les 138 bots de la plateforme (ETO, E.N.O.S., Stockfish 19, personnages, moteurs et IA, toute l'échelle des Défis), par catégories, avec avatar, Elo et recherche.
- **Game Clips** : héros, antagoniste et chaque plateau se choisissent dans cette liste. Simultanée de **1v2 à 1v6** (ou 2v1 à 6v1).
- **Simultanée** (mode de jeu) : adversaire et joueurs choisis dans la même liste (avec « Toi », « Joueur 2 »… pour les humains), de **1v2 à 1v6**.
- **ETO** (anciennement « ETO Brillant ») et **E.N.O.S.** jouent au niveau du bot le plus fort de la plateforme, Stockfish 19 : 3650 Elo affichés (4550 en blitz, 5450 en bullet, comme Stockfish), même temps de réflexion. **Les deux chassent les coups brillants par défaut** (Défis, duels, Simultanée, Titans, Boss).
- Version PC synchronisée (`build_learn_data.py --sync`, `bot_pick.js` ajouté).
- Tests : `t_simul.py`, `t_clips_simul.py`, `t_clips.py`, `t_defis.py`, `t_defis_tc.py`, `t_royale_bots.py`, `t_pc_hub.py`.

## 1.131 — Méga Chevalier : ses sons (variante Élixir / Clash Royale) ; Chess Edit des parties Clash Royale
- **Sons du Méga Chevalier** (fournis par le propriétaire, usage privé ; `js/clash_sfx_data.js`, base64 car la CSP interdit fetch) : **évolution** quand on prend sa carte, **« huuu »** quand il saute et écrase (pour un bot : les deux, enchaînés).
- **Chess Edit des parties Élixir** (déjà enregistrées dans `variants.hist`, listées dans Chess Edit et accessibles par « Monter l'edit » en fin de partie) : vérifié de bout en bout jusqu'à la vidéo exportée, cartes comprises (R.E.I.N.E, baril, Méga Chevalier) ; les sons du Méga Chevalier y sont ajoutés (évolution avant le saut, « huuu » qui retombe sur l'impact, `chess_edit_map.js`).
- **Correctif** : le fond d'arène Clash Royale (`img/clash_arena.png`) ne s'affichait pas (l'URL d'une variable CSS se lisait depuis le dossier css/) ; chemin résolu depuis la page.
- Version PC : `clash_sfx_data.js` chargé avec le Chess Edit, Game Clips et les variantes (`pc_boot.js`).
- Test : `t_variants.py` (sons du Méga Chevalier dans la timeline) ; `t_chessedit.py`, `t_edit_render.py`.

## 1.130 — Thème ETO : ciel bleu cyan, sa pensée visible, et « Pourquoi ? » sur les gaffes
- **Thème ETO** (`html.etotheme`, `css/enos_theme.css`) quand on affronte ETO : application BLANCHE (panneaux de verre à coins coupés, liseré et halo **bleu cyan ciel**, la couleur de son visage), ciel animé derrière les pages (dégradé cyan → blanc, rayons de soleil qui tournent lentement, nuages qui dérivent), entrée en éclat de lumière ; ETO a désormais son portrait animé et sa chat box dans ce défi.
- **Son thème musical** (« In the Pool », version orchestrale, fichier fourni par le propriétaire, `audio/eto/ost.mp3`) en boucle, coupé en quittant.
- **Pensée d'ETO** (`js/eto_mind.js`, panneau sous son portrait) : à chacun de ses coups, ses idées apparaissent (5 candidats, analyse réelle) ; une **main hologramme** attrape chaque idée écartée et la jette dans une **corbeille numérique** (compteur qui grimpe au fil de la partie), jusqu'au coup retenu, qu'il joue.
- **« POURQUOI ? »** sur une gaffe catastrophique (toutes les parties contre un bot) : de petites mains hologrammes de la taille des pièces refont ton coup sur le plateau, jouent la meilleure réponse et la suite (analyse réelle), légendent (« Réponse : Fxf5, qui prend ta dame », « Bilan : tu perds ta dame », ou le mat), puis ramènent la partie juste avant la gaffe et s'en vont.
- Musique des thèmes : plus de lancement en retard si l'on quitte la partie dans le quart de seconde.
- Version PC synchronisée. Tests : `t_eto_theme.py`, `t_enos_theme.py`, `t_raph.py`, `t_defis.py`.

## 1.129 — Thème E.N.O.S. : HUD rouge HDR, son thème musical, son regard, sa pensée visible
- **Thème E.N.O.S.** (`css/enos_theme.css`, `html.enostheme`) dès qu'E.N.O.S. est l'adversaire (Défi E.N.O.S., Boss E.N.O.S., ou quand il prend la place de Raph) : panneaux HUD à coins coupés, liseré néon dégradé et halo rouge (en-tête, bandeau d'E.N.O.S., joueurs, plateau, verdict, boutons, barre du bas), fond rouge sang fumé, entrée « l'écran s'éteint puis revient en rouge ».
- **Son thème musical** (« Back To The Iron Lung », fichier fourni par le propriétaire, `audio/enos/ost.mp3`) en boucle, en fondu ; il remplace « fish » quand E.N.O.S. prend la place de Raph ; coupé en quittant la partie.
- **Son regard calcule** : la pupille de l'œil animé se pose sur les pièces du plateau (`E.animIcons.look`), en saccades rapides pendant qu'il réfléchit (ses pièces et les tiennes), plus lentement pendant ton tour.
- **« 🧠 Voir ce que pense E.N.O.S. »** (`js/enos_mind_view.js`) : le cortex d'E.N.O.S. en direct sur la position — six mini-plateaux rejouent en ×4 ses meilleures lignes (analyse MultiPV réelle, jusqu'à 14 coups d'avance) en boucle, un flux de combinaisons et ramifications défile, un compteur de positions évaluées grimpe dans les millions (nœuds réellement calculés, cumulés par analyses successives tant que la vue est ouverte), la suite retenue s'affiche. Le moteur n'est jamais nommé.
- `chess_local.js` renvoie désormais le nombre de nœuds de chaque analyse.
- Version PC synchronisée.
- Tests : `t_enos_theme.py` ; `t_raph.py` mis à jour.

## 1.128 — Chess Edit : rendu « cinéma », saut du cavalier, icône d'E.N.O.S.
- **Icône d'E.N.O.S.** : dans un edit, choisir E.N.O.S. affichait Raph + E.N.O.S. (la phase 3 de Raph s'appelle aussi « E.N.O.S. » et passait avant lui dans la recherche par nom). Les phases de Raph sont marquées `variant` et exclues de cette recherche (`js/bot_chat.js`, `js/chess_edit_map.js`).
- **Sacrifice de cavalier brillant** : le cavalier rampait 2,8 s en survolant sa case d'arrivée de 1,5 case puis redescendait (impression d'aller-retour). Saut net de 1,15 s, bond bas (0,55 case), sur le hennissement.
- **Rendu « cinéma »** (référence : edits d'échecs pro) dans la post-production WebGL (`js/chess_edit_gl.js`), partagée par l'aperçu, l'export et MultiEdit :
  - profondeur de champ qui suit l'action (≈ 2 cases nettes autour du coup, le reste du plateau flou) ;
  - projecteur chaud (lumière tungstène) sur le coup, bords dans l'ombre, plateau légèrement désaturé ;
  - étalonnage par qualité de coup : brillant → cyan, meilleur / excellent coup → vert ;
  - flou de mouvement sur les mouvements de caméra rapides (`camBlur`, `js/chess_edit_render.js`).
- **Netteté** : pièces pré-rendues à la taille réelle de la case (jusqu'à 360 px en 4K au lieu de 160 px agrandis), mise à l'échelle des images en haute qualité.
- Pack « The complete pack for starting chess editing » : archive chiffrée (mot de passe requis) ; à intégrer dès réception du mot de passe (icônes de classement HD / SVG, 11 sons de plateau, pièces et plateau).
- Tests : `t_chessedit.py`, `t_edit_render.py`, `t_edit_flow.py`, `t_edit_sounds.py`.

## 1.127 — Correctif : export Chess Edit « VideoFrames can't be created from tainted sources »
- Cause : les icônes de Raph (`img/bots/raph*.png`) n'étaient pas dans `js/render_assets.js` (images en data: URI) ; dessinées depuis un fichier, elles « salissaient » le canvas et l'export vidéo refusait de démarrer.
- `render_assets.js` régénéré (`tools/gen_render_assets.py`, 223 images) ; et le chargeur d'images du rendu ignore désormais (avec un avertissement) toute image absente du pack quand l'application tourne depuis ses fichiers : un oubli ne peut plus jamais bloquer un export.
- Vérifié en ouvrant l'application depuis ses fichiers (comme sur le téléphone) : erreur reproduite avant le correctif, export OK après.

## 1.126 — Plus de glissement gauche/droite entre les onglets
- Le pager ne réagit plus au glissement horizontal : il faisait changer d'onglet quand on voulait faire défiler une page large (tableaux, carrousels, plateaux). Les onglets se changent par la barre du bas (`js/ui.js`).
- Test : `t_hub.py` (149 tuiles dans les Défis depuis l'arrivée de Raph).

## 1.125 — Bot Raph (co-fondateur de DualPulse) : quand il perd, E.N.O.S. prend le relais
- **Raph** dans les Défis (Bots E.N.O.S.), trois phases selon l'évaluation de la partie (de son point de vue) :
  1. **800 Elo**, détendu (icône 1), répliques de jeune patron cool ;
  2. s'il **perd l'avantage** (≤ −1,1) : **1200 Elo**, concentré, yeux fermés (icône 2) ;
  3. s'il est **en train de perdre** (de −3,3 à −16, assez pour qu'E.N.O.S. arrache la partie) : **E.N.O.S. apparaît dans son dos** (icône 3) et dit, voix ElevenLabs v3 (balise [menacing], rapide et nette, avec écho) : « Laissez-moi PUNIR, et effacer de toute conscience l'individu qui a osé offenser votre personne, maître. » ;
  - puis **transition oppressante** (l'écran s'éteint, un œil rouge s'ouvre, grondement grave et battements de cœur, glitch), l'ambiance reste **terne et rouge** ; **Raph devient E.N.O.S.** (3650 Elo, pleine puissance, chasse aux brillants, mind games et voix) : « Maintenant, c'est MOI que tu affrontes. Et je sais déjà comment tu vas perdre. » ;
  - **« fish » (version ralentie, fournie par le propriétaire)** se lance en boucle, coupée en fin de partie.
- Fichiers : `img/bots/raph*.png`, `audio/raph/fish.mp3`, voix `audio/voice/enos/raph_*.js`, répliques dans `js/mind_lines.js`, logique `raphCheck` / `raphTakeover` dans `js/m_defis.js`, styles `.raph-ov` / `html.enosmode` dans `css/chess.css`.
- Test : `t_raph.py` ; `t_defis.py` (149 tuiles).

## 1.124 — MultiEdit : la série n'est plus jamais perdue, le montage continue en arrière-plan
- **Sauvegarde sur le téléphone** (IndexedDB `enos_multiedit`, `E.meStore`) après CHAQUE partie de la série : jeux joués, temps forts enregistrés (images de scène), parties d'échecs, musique choisie, étape en cours.
- **Retour après une fermeture** (notification, application tuée par Android, plantage du moteur de la page) : MultiEdit se rouvre tout seul au lancement (série de moins de 48 h) :
  - série en cours → « Continuer la série » au jeu suivant ;
  - montage interrompu → « Montage interrompu · On reprend ton edit », relancé tout seul après 5 s (après 2 interruptions en 4K, le 1080p est proposé) ;
  - bandeau sur l'accueil de MultiEdit (« Série en cours », « Montage interrompu », « Abandonner »).
- **Montage en arrière-plan** : service Android de premier plan pendant le rendu (notification « MultiEdit · Montage : 45 % · tu peux quitter l'application », bouton Arrêter), la page n'est plus gelée et son moteur reste prioritaire même cachée (`setRendererPriorityPolicy`) ; le calcul ne dépend plus des minuteurs (ralentis à 1/s quand l'application est cachée).
- **Edit terminé** : enregistré d'office dans Téléchargements/ENOS, gardé dans « Mes edits » (2 derniers), notification « Ton edit MultiEdit est prêt » si l'application est cachée.
- **Moins de mémoire en 4K** : la vidéo s'écrit au fil de l'eau par morceaux de 4 Mo (plus de tampon unique qui double), débit 4K 60 ramené à ~25 Mb/s (HEVC) / ~40 Mb/s (H.264).
- Java : `TrainService` accepte « titre\ntexte\nmodule », `keepAlive` met à jour la notification, pont `notify(titre, texte, module)`.
- Test : `t_multiedit.py` (page rechargée pendant le montage → reprise automatique, « Mes edits » après relance).

## 1.123 — E.N.O.S. et Mittens rentrent dans ta tête (prédictions, mémoire, voix d'E.N.O.S.)
- **Mind games** (`js/mind_games.js`, répliques `js/mind_lines.js`) face à **E.N.O.S.** (Défi E.N.O.S., Boss, combats) et **Mittens**. Chaque phrase s'appuie sur un fait réel de la partie, d'où le « comment il sait ? » :
  - **prédiction scellée** : à chaque tour, Stockfish analyse TA position (MultiPV 4) et un modèle « humain » pondère les coups (perte en centipions, reprise immédiate, échecs, prises, pièce attaquée qui fuit, part « autre coup » selon le nombre de coups légaux). Au-delà de ~60 % : « J'ai déjà écrit ton prochain coup », puis après ton coup « Écrit à 21:14:07, avant ton coup : Dxd5. » ; parfois **tes deux prochains coups**, révélés un par un ; série de prédictions justes (« 3 sur 3. Je suis dans ta tête. ») ;
  - **ta main** : pièce touchée puis reposée plusieurs fois (« Ton cavalier en g1. Tu l'as touché 3 fois. Il te fait peur ? »), pièces essayées les unes après les autres, la pièce que tu prends (« Oui. Ce fou. Je savais que tu le prendrais. » / « Pas cette tour. ») ;
  - **ton temps** : ta vitesse habituelle est mémorisée ; il remarque quand tu ralentis, nomme les deux coups entre lesquels tu hésites (« Tu hésites entre e5 et c5. Ce sera e5. ») ;
  - **le plateau vu de ton côté** : pièce attaquée sans défenseur, gaffe que tu ressasses, coup forcé (« aucun libre arbitre »), mat qu'il voit, position perdue, pendule basse, heure tardive ;
  - **mémoire** d'une partie à l'autre (`mind.profile.<bot>`) : numéro de la partie, défaites, coup où tu as craqué la dernière fois, ton ouverture fétiche annoncée avant que tu la joues ;
  - **pression** : points de suspension qui apparaissent puis s'effacent sans un mot, phrases d'ambiance ; les répliques passent l'une après l'autre (file d'attente, 3 au plus).
- **Voix d'E.N.O.S.** : 194 phrases enregistrées avec ElevenLabs (voix « ENOS2 » du compte du propriétaire, ~8 100 caractères du quota gratuit), jouées quand la réplique correspond mot pour mot ; une phrase chiffrée (coup, case, secondes) reçoit une **chute dite à voix haute** (« Je vois tout. »). Fichiers : `audio/voice/enos/*.js` (mp3 base64, chargés à la demande : l'app interdit fetch), index `js/voice_index.js` (`E.botVoice`). Réglage `chess.botvoice`.
- **Chess Edit** d'une partie contre E.N.O.S. : sur les moments choquants (prédiction réussie, gaffe, mat…), sa phrase revient **avec sa voix, ralentie et en grande reverb** (bus « voice » de `js/chess_edit_sfx.js`, `loadBot`) ; ces moments sont mis en avant dans le montage.
- Le **Défi E.N.O.S.** a maintenant sa chat box (il parlait seulement dans les combats).
- Version PC synchronisée (`build_learn_data.py --sync`).
- Tests : `t_mind.py`, `node tests/node/mind_model.test.js` ; `t_botchat.py` mis à jour (son échec « ETO Brillant : avatar » existait avant).

## 1.122 — MultiEdit v2 : edit épique calculé hors écran, 4K 60 i/s, calé sur la musique jusqu'au bout
- **Plus rien ne s'affiche pendant le montage** : seule une barre de progression (temps restant, Annuler) ; le téléphone ne rame plus.
- **Enregistrement, pas filmage** (`js/games/highlights.js`) : pendant la partie, positions et rotations de la balle, des palets, des quilles et de la caméra sont notées image par image, avec chaque choc (tir, rebond, poteau, but, coupe, strike…). Au montage, la scène est reconstruite hors écran (mode « rejeu » des jeux, `G3.replayCtx`) et recalculée **en 4K (2160×3840) à 60 i/s** (repli 1080p si l'encodeur ne suit pas), HEVC ou H.264 + son, en MP4.
- **Calé sur la musique** (`js/multiedit_render.js`) :
  - les temps forts (kicks) du morceau sont détectés ; chaque rebond de la balle tombe sur un temps, au ralenti entre deux chocs (rampes de vitesse) ;
  - arrêt sur image sur fond noir au but / à la coupe ;
  - **la vidéo dure exactement la musique** : les moments reviennent avec d'autres caméras (poursuite derrière la balle, tour autour d'elle) et d'autres ralentis jusqu'à la fin, puis un final au ralenti avec le récap de la série.
- **Effets** : séparation RVB, flou radial de vitesse, zoom « coup de poing » et secousse à chaque choc, éclair, étalonnage contrasté, vignette, grain. Pour le foot, petit impact stylé sur chaque rebond (aucun texte « rebond 1, 2, 3 »).
- **Grands mots façon edit** sur les temps (serif rouge lumineux / condensé blanc à franges RVB), placés **derrière la balle**, toujours entiers à l'écran.
- **Sons** : les bruitages de Chess Edit selon la situation (impacts, cristal sur le poteau, boum + NBA au but, ciel sur un trou en un, « fahh » sur un gros loyer…), mixés hors ligne avec atténuation de la musique.
- Test : `t_multiedit.py` (enregistrement, aucun aperçu pendant le rendu, vidéo 60 i/s avec son).

## 1.121 — Compression vidéo : taille finale par fichier, file d'attente, meilleure qualité
- **Nouveau moteur** (`js/video_transcode.js`) : le MP4 est lu directement (boîtes moov/stbl : échantillons, images clés, horodatages, rotation), décodé et ré-encodé par WebCodecs **plus vite que le temps réel** (accélération matérielle), puis écrit en MP4 (`vendor/mp4-muxer.js`).
  - Codec : HEVC (H.265) si le téléphone sait l'encoder, sinon H.264 High, VP9, AV1.
  - **Son AAC recopié tel quel** (aucune perte) ; sa taille exacte est retirée du budget.
  - **Taille finale visée** : débit vidéo = (taille voulue − son − en-têtes) / durée. Si ce débit est trop bas pour garder une image nette, la résolution baisse par paliers (4K → 1440 → 1080 → 720…), puis 60 → 30 images par seconde : on perd le moins possible en qualité perçue.
  - 2e passe automatique si le fichier dépasse la cible de plus de 4 % (ou reste très en dessous : on rend du débit).
  - Rotation des vidéos de téléphone conservée.
  - Repli en temps réel (MediaRecorder, débit calculé sur la taille voulue) pour les formats non MP4.
- **File d'attente** :
  - ajoute plusieurs vidéos d'un coup ;
  - pour **chaque** vidéo, choisis la taille finale en Mo, ou −50 / −70 / −85 / −92 % ;
  - l'aperçu du réglage s'affiche (« ≈ 1080p · HEVC · 4,1 Mb/s · son intact ») ;
  - taille par défaut des nouvelles vidéos réglable ;
  - « Tout compresser » les traite une par une (progression par fichier, « Arrêter »), et chaque vidéo peut être enregistrée dès qu'elle est prête.
- Mesures en test (H.264, sans HEVC sur le banc de test) :
  - 26 Mo → 5,98 Mo (cible 6 Mo, SSIM 0,957) ;
  - 11,6 Mo → 3,46 Mo (cible 3,48 Mo, SSIM 0,962) ;
  - vidéo tournée → 3,97 Mo, rotation conservée ;
  - toutes en une seule passe, son AAC intact.
- Test : `t_compress_video.py`.

## 1.120 — Sons d'ambiance, salon mixte, ENOS Cleaner, Clip Edit + MultiEdit, jeux sur PC
- **Sons** (fichiers fournis par le propriétaire ; à remplacer s'ils doivent être diffusés publiquement : ils sont sous droits) :
  - **but au foot** (Flick, mode foot uniquement) : jingle de but Rocket League (`flick.goalrl`) ;
  - **plage / océan** (décor Océan, Lagon du golf) : vagues en boucle de 56 s (`amb.ocean`) ;
  - **tempête** : pluie et orage en boucle (`amb.storm`) ;
  - la foule ne joue plus qu'au Stade et dans l'Arène ETO (plus de public sur la plage, sous l'orage, dans la rue ou le volcan). S'applique à Flick, Néo-Cité, Bowling et Mini-golf (`api.ambience`).
  - Ambiances dans `js/games/sfx_amb_data.js`, chargé seulement si un décor les demande ; banque régénérée par `tools/gen_game_sfx.py` (sons existants inchangés).
- **Salon mixte** : un seul mode « Partie ». Chaque place est un joueur (sur ce téléphone) ou un bot : par exemple 3 joueurs et 4 bots.
  - Un seul humain : Victoire / Défaite comme avant.
  - Plusieurs humains : rideaux / écrans de passage, et les bots jouent leur tour normalement.
  - Loup-garou mixte : écrans de passage pour les humains, les bots parlent au débat et votent.
- **ENOS Cleaner** (Espace CEO) :
  - liste les versions d'E.N.O.S. / Eto installées (`com.nasko.*`), avec version, taille et date ;
  - « Désinstaller » ouvre la fenêtre Android de confirmation, « Tout désinstaller » les enchaîne une à une ;
  - Java : `LocalBridge.enosApps`, `uninstallApp` ; manifeste : `REQUEST_DELETE_PACKAGES` et `<queries>`.
- **Catégorie Clip Edit** (icône clap) : Chess Edit et Game Clips en sous-catégorie, plus **MultiEdit**.
- **MultiEdit** (`js/m_multiedit.js`) :
  - tu composes une série (Foot, Néo-Cité, Échecs, Mini-golf, Bowling) et tes adversaires, puis tu les joues l'un après l'autre (« Jeu suivant » à la fin de chaque partie) ;
  - pendant les parties 3D, chaque action est filmée depuis le canvas (`js/games/highlights.js`, MediaRecorder) puis notée :
    - foot : buts (bonus par rebond, vitesse, distance) et poteaux ;
    - golf : trous en un, birdies, loopings, chutes à l'eau ;
    - bowling : strikes, spares, gouttières ;
    - Néo-Cité : gros loyers, Réserve, faillites, prison ;
  - les 5 meilleurs moments de chaque jeu sont gardés ;
  - échecs : partie dans Défis contre le bot choisi, puis l'edit habituel de Chess Edit (même timeline, mêmes bruitages) ;
  - montage vertical 720×1280 :
    - intro « MULTI EDIT » ;
    - carte de transition par jeu (nom, adversaires, résultat) ;
    - moments démarrés juste avant l'action, ralenti au moment clé, zoom « coup de poing », flash, titre animé (« BUT · 3 REBONDS », « −1 250 € », « STRIKE ! ») ;
    - récap final ;
  - musique : ton fichier, ou un beat généré (sans droits) ; bruitages d'impact et de transition.
- **Bowling** : option Partie 10 / 5 / 3 frames (MultiEdit utilise 3).
- **Version PC** :
  - `static/learn` reçoit les jeux (mêmes fichiers, copiés par `build_learn_data.py --sync`) : rail « Jeux » avec Flick, Mini-golf, Bowling, Néo-Cité, Loup-garou, Dames, Poker, CHROMA ;
  - même salon, même 3D, à la souris.
- Tests :
  - nouveaux : `t_multiedit.py`, `t_pc_games.py` ;
  - mis à jour pour le salon mixte : `t_loup.py` (partie à 2 humains + 4 bots), `t_dames.py`, `t_chroma.py`, `t_poker.py`, etc. ;
  - `t_hub.py` : 9 catégories.

## 1.119 — Villes et drapeaux visibles, golf corrigé, loup-garou au rythme lisible
- **Cases noires de Néo-Cité / drapeaux absents dans Flick** : dans l'application, la page est en `file://` ; une image chargée depuis un fichier « salit » le canvas et WebGL refuse la texture (vérifié : `SecurityError` en file://, rien en http://, d'où des tests verts). Les images utilisées dans des textures 3D sont désormais embarquées en `data:` (`tools/pack_game_images.py` → `js/games/img_pack_neocite.js`, `img_pack_flags.js`, chargés à l'ouverture du jeu ; `G3.pack`, `G3.src`).
- **Golf** :
  - le looping ne se prend que dans l'axe de sa piste ; un couloir fermé avec entonnoirs d'entrée et de sortie empêche de le contourner ou de traverser son support ;
  - le passage du looping est détecté avec l'abscisse exacte de la balle (avant, il pouvait être manqué) ;
  - les zones de choc des bumpers, du moulin et des boulets correspondent à leur taille visible ;
  - test Node : 240 tirs au hasard, aucune balle ne dépasse le looping sans en faire le tour.
- **Loup-garou** :
  - minuteurs : débat (50 s + 9 s par joueur en vie, 130 s au plus ; 150 s en local), vote 30 s (abstention si rien), actions de nuit 30–40 s ;
  - les bots parlent un par un : « X est en train d'écrire… » (selon la longueur du message), puis le message, puis le temps de le lire ;
  - tu peux parler pendant que les bots débattent ; « Passer au vote » coupe le débat ; bouton « Vite » pour accélérer.

## 1.118 — Correctif : la mise à jour web ne remet plus d'anciens fichiers
- Problème vu sur téléphone en 1.117 : villes de Néo-Cité et drapeaux de Flick illisibles, mini-golf / bowling absents, anciens décors. Cause : la mise à jour web automatique (`WebUpdater`) lisait la branche `main` (restée en 1.96) et superposait ses fichiers, plus anciens, à ceux de l'APK.
- La CI écrit `assets/build_info.txt` (branche + commit de construction). La branche suivie par défaut devient celle de l'APK.
- Menu Jeux : tuiles Loup-garou (Plateau), Mini-golf et Bowling (Sport) ajoutées (elles manquaient dans `hub.js`, les jeux n'étaient pas accessibles).
- Garde-fou : un commit distant n'est superposé que s'il est **en avance** sur le commit de l'APK (API GitHub `compare`, statut `ahead`). Sinon rien n'est téléchargé, et une superposition plus ancienne déjà présente est retirée (retour aux fichiers de l'APK, page rechargée).

## 1.117 — Mini-golf 3D, bowling 3D, loup-garou ; décors Stade, Rue, Volcan, Tempête
- **Décors partagés** (`js/games/decor_more.js`, branchés sur `flick_decor.js`) :
  - **Stade** : tribunes pleines, supporters qui sautent et font la ola aux grosses frappes, flashs d'appareils photo, pylônes d'éclairage, panneaux LED défilants ;
  - **Rue** : terrain grillagé au coucher du soleil, mur à graffitis, immeubles éclairés, lampadaires, voiture qui passe ;
  - **Volcan** : plateforme de basalte au fond d'un cratère, lac de lave animé (shader), coulées sur la paroi, braises, bombes de lave ;
  - **Tempête** : plateforme offshore sur une mer d'orage (houle de Gerstner, écume, reflets), pluie, éclairs qui illuminent la scène.
  - Les shaders (lave, mer d'orage, pluie, éclairs) sont dans `E.decorFx`, réutilisés par le golf.
- **Flick** : 8 décors (Stade par défaut, Sakura, Océan, Automne, Rue, Volcan, Tempête, Arène ETO).
- **Néo-Cité** : les mêmes décors, plus la ville de nuit d'origine (option « Décor » du salon). `D.mount` monte le décor autour de la table.
- **Mini-golf 3D** (`golf_rules.js` + `g_golf.js`), 1 à 4 joueurs :
  - parcours de 9 trous (ou Express, 3 trous), par 24 ;
  - obstacles : pentes, bosse, looping (il faut assez de vitesse), moulin à bras tournants, boulets qui se balancent, bumpers champignons, passerelles au-dessus de l'eau (+1 coup) ;
  - commandes : caméra derrière la balle ; glisser à gauche ou à droite pour viser, tirer vers le bas pour doser (jauge à droite), relâcher pour taper ; bouton « Vue » pour voir tout le trou ;
  - rendu cartoon : ombrage toon par paliers, contours noirs, couleurs franches, eau stylisée, drapeau qui flotte ;
  - décors : Lagon, Forêt, Rue, Volcan (lave), Tempête (mer d'orage) ;
  - les bots visent par simulation, au même pas fixe que le jeu.
- **Bowling 3D** (`g_bowling.js`, physique de `bowling_rules.js`) :
  - piste aux vraies dimensions (bois verni, flèches, gouttières, fosse, machine), quilles tournées ;
  - lancer au doigt : glisser à gauche ou à droite pour se placer, puis vers le haut ; la vitesse du geste règle la force, sa courbe l'effet ;
  - feuille de score officielle sur 10 frames, bannières STRIKE / SPARE, bots ;
  - décors : Bowling ETO (néons) ou les décors partagés.
- **Loup-garou** (`loup_rules.js` + `g_loup.js`), 5 à 10 joueurs :
  - rôles : loups, voyante, sorcière (2 potions), chasseur, villageois ;
  - village en cercle autour d'un feu animé, nuit puis jour, cartes de rôle qui se retournent ;
  - débat : les bots accusent, se défendent, la voyante se dévoile et les loups bluffent ;
  - tu peux accuser, te dire villageois ou te dire voyante (même en mentant), puis voter ;
  - en local : un seul téléphone, écran « Passe le téléphone à… » avant chaque action secrète ;
  - simulation de 1 500 parties entre bots : village et loups gagnent chacun environ la moitié des parties.
- Tests :
  - Playwright : `t_golf.py`, `t_bowling.py`, `t_loup.py` ; `t_flick.py` mis à jour pour 8 décors ;
  - Node : `golf_rules.test.js`, `loup_rules.test.js`.

## 1.116 — ChatGPT Prime triche aussi quand il perd (mais bêtement)
- Partie perdue : il triche toujours (40 % de ses coups à partir du 6ᵉ, 20 % après le 40ᵉ), mais **contre lui-même** (`P.makeDumbCheat`) :
  - **faux mat** : sa dame traverse le plateau et se pose collée à ton roi, non défendue ; il annonce « échec et mat » (tampon ÉCHEC ET MAT à l'écran) alors que tu la prends. Sans dame, il en fait apparaître une au même endroit ;
  - **pièce lourde en prise** : une dame ou une tour apparaît sur une case prise par n'importe quelle pièce adverse ;
  - **conversion** (comme dans les parties qu'il gagne), 2 au plus et seulement pions / pièces mineures, pour qu'on puisse encore le mater.
  Aucune triche bête ne donne un vrai mat, et ses coups légaux ne matent pas par accident. À partir de son 25ᵉ coup, il joue souvent un coup qui laisse un mat en 1 (`P.suicideMove`).
- Partie gagnée : inchangée (triche efficace, roi capturé, roi téléporté, plot twist).
- Correctif : quitter une partie pendant que Prime joue pouvait terminer la partie suivante (fin de tour sans vérification du jeton).
- Simulation (`tests/node/prime_winrate.test.js`) : 57–65 % de victoires, ~99 % des parties perdues avec triche, défaites surtout par vrai mat ; la dame du faux mat est toujours prenable.

## 1.115 — ChatGPT Prime : contre nos bots, 60 % de victoires, roi téléporté
- **Bot contre Prime** : au lieu de Stockfish seul, on choisit l'adversaire de Prime parmi nos bots (ETO, E.N.O.S., Naskolit, Pénoire, Le Jester, GhorGhor, Nasko, Lelex, Naskurieux) ou Stockfish 19. Même force qu'en Défis (Elo → puissance, ETO à pleine puissance avec son goût tactique, le Jester tire son Elo à la roue). Les anciens réglages « Stockfish contre Prime » sont repris.
- **60 % de victoires** (`P.WINRATE`) : le sort de la partie est tiré au début (`P.rollBeatable`). Partie gagnante : il triche comme avant et finit par gagner. Partie perdante : il triche à peine, joue des **coups bêtes** de plus en plus souvent (`P.stupidMove` laisse en prise la plus grosse pièce possible), finit **maté pour de bon** ; s'il traîne au-delà de 90 coups, il « plante » (erreur serveur) et perd.
- **Roi téléporté** (`P.kingEscape`, coup `kingdash`) : quand il est maté, son roi réapparaît sur une case sûre loin des pièces adverses et la partie continue. Partie gagnante : 78 % téléportation, sinon le plot twist « tu t'es fait checkmate ». Partie perdante : une seule téléportation possible (60 %), le mat suivant est réel.
- Nulle dans une partie perdante = vraie nulle ; résultat « Tu gagnes » quand c'est toi qui le mates. Le Chess Edit reçoit `v.beaten` pour toutes les défaites.
- Tests : `tests/node/prime_winrate.test.js` (simulation : 58–63 % de victoires sur 300–400 parties, vraies défaites, téléportations) ; `t_prime.py` étendu (twist, roi téléporté puis vraie défaite, Lelex contre Prime).

## 1.114 — Néo-Cité : monuments des 24 villes, icônes et cartes illustrées

- **Pack d'illustrations** (ChatGPT) intégré : 24 monuments (Paris · Tour Eiffel, New York · Statue de la Liberté, Rome · Colisée…), 15 icônes (logo, dés, pièces, marteau, échange, avion…), 20 cartes événement. Nettoyées (fragments parasites retirés), recadrées, converties en WebP légers (`img/games/capital/lots|icons|cards`, 3,4 Mo). Manifeste : `js/games/neocite_art.js`.
- **Plateau** : chaque case de ville montre son monument entre le bandeau de région et le nom. Quand une ville est achetée, son **monument se dresse en 3D** sur la case (apparition animée).
- **Fenêtres** : monument sur halo de la couleur de la région (fiche, enchères, échange), icônes dorées (dés sur le bouton, marteau, échange, pièces), illustration de chaque carte Signal. Les Aéroports utilisent l'icône avion.

## 1.113 — Néo-Cité : villes du monde, interface premium

- **24 vraies villes** en 8 régions (Maghreb, Afrique, Amérique latine, Europe du Sud, Asie, Europe du Nord, Orient, Capitales mondiales), chacune avec son monument (Paris · Tour Eiffel, New York · Statue de la Liberté…). Les Relais deviennent des **Aéroports**. Liste pour ChatGPT (ville, monument, fichier) : `docs/NEOCITE_GPT.md`.
- **Interface d'après la maquette** :
  - barre du haut : logo, « NÉO-CITÉ », tour en cours ;
  - joueurs : avatar cerclé à leur couleur, solde en or, étiquette « À TOI » sous le joueur au trait ;
  - panneau du bas : Réserve, ton solde, gros bouton « Lancer les dés » avec icône, « Gérer » ;
  - fiche de ville illustrée (illustration, région, monument, loyers).
- **Enchères montantes** dans une fenêtre : valeur du lot, ton solde, mise actuelle, offre réglable (− / +), historique des offres, « Passer » / « Placer l'offre ». Les bots surenchérissent jusqu'à leur limite, le dernier en lice paie sa mise.
- **Échange** dans une fenêtre : choix de l'adversaire par avatar, cartes illustrées « Tu demandes » / « Tu offres », carte d'argent (−100, −10, +10, +100), « Proposer » / « Annuler ». Les offres des bots s'affichent dans la même fenêtre (Accepter / Refuser).
- **Carte Signal** : fenêtre animée avec l'événement.
- Illustrations : celles de ChatGPT s'affichent dès qu'elles sont ajoutées ; en attendant, chaque ville a une skyline de nuit générée aux couleurs de sa région.

## 1.112 — Néo-Cité : règles complètes, plateau lisible, ville de nuit, échanges

- **Règles** (`js/games/neocite_rules.js`) :
  - on peut **refuser d'acheter** un lot : il reste libre, sans enchère automatique ;
  - **valeur du quartier** : chaque lot possédé fait monter le loyer de tout le quartier (×1, ×1,75, ×2,5 avec les 3), puis antennes et tour ;
  - **case Enchères** au coin en bas à droite : un lot libre tiré au hasard est mis aux enchères sous pli fermé, tous les joueurs enchérissent ;
  - **Signal** : un événement tiré au hasard parmi 20 (gains, amendes, déplacements, Pare-feu, laissez-passer…) ; **Audit** déplacé sur le côté droit ;
  - **découvert** autorisé jusqu'à −1 500 € ; au-delà : vente des bâtiments puis hypothèques, sinon faillite ;
  - **échanges** entre joueurs (lots sans bâtiments + argent) ; les bots en proposent pour compléter leurs quartiers et jugent les offres reçues ; le « Rachat » forcé est retiré ;
  - monnaie en euros.
- **Plateau lisible** : cases plus grandes, noms en gros caractères, prix et nom du quartier visibles, icônes dessinées pour Départ, Pare-feu, Réserve, Enchères, Audit, Signal, Relais ; surbrillance de la case d'arrivée et puce en haut (case, quartier, propriétaire ou prix).
- **Caméra** : suivi du joueur (le côté où il se trouve passe face à l'écran, zoom sur les cases), bouton « Vue plateau » / « Suivre », pincer pour zoomer, glisser pour se déplacer ; les dés roulent près du joueur.
- **Décor** : ville de nuit autour de la table (gratte-ciel éclairés, sol miroir quadrillé de néon, projecteurs qui balaient le ciel, drones lumineux, ciel étoilé), grande table d'obsidienne cerclée d'or.
- **Illustrations** : liste de prompts pour ChatGPT dans `docs/NEOCITE_GPT.md` (14 icônes, illustration de chacun des 24 lots, de chacune des 20 cartes événement, skyline). Le jeu les affiche automatiquement dès qu'elles sont ajoutées (`js/games/neocite_art.js` liste les images présentes).
- Tests : `neocite_rules.test.js` (valeur du quartier, refus, case Enchères, découvert, échanges, offres des bots), `t_neocite.py` (refus, enchère, échange accepté par ETO, découvert affiché).

## 1.111 — Jeux : sons réels, Flick en décors 3D, effets de vitesse et de but, bots des jeux

- **Sons des jeux** (`js/games/sfx.js`, banque `js/games/sfx_bank.js`, sons `js/games/sfx_data.js`, fichiers `audio/games/`) : 109 sons réels (packs CC0 de Kenney via OpenGameArt, bois/métal/impacts CC0, roulement de boule CC0, foule de stade CC-BY 4.0 de Gregor Quendel), coupés, normalisés et convertis en OGG. Un gestionnaire unique : bus sfx / interface / musique / ambiance, compresseur doux, variante différente à chaque lecture, hauteur légèrement aléatoire, volume selon la force du choc, panoramique selon la position, polyphonie limitée, ambiances en boucle. Branché dans Dames (bois), CHROMA (cartes + sons des cartes spéciales), Poker (cartes, jetons, toc sur la table, tapis), Flick (tir, palet/palet, balle, bande, poteau, but + foule), Néo-Cité (dés, pions, pièces, construction, Pare-feu, Réserve). Jingles de victoire et de défaite. Bouton son dans la barre du jeu. Crédits : `audio/games/CREDITS.md`.
- **Bots des jeux** : seuls nos bots sont proposés hors échecs (ETO, E.N.O.S., Naskolit, Pénoire, Ghorghor, Nasko, Le Jester, Lelex, Naskurieux), chacun avec une classe fixe (Expert, Difficile, Normal, Facile). ETO et E.N.O.S. en Expert. Pas d'Elo hors échecs ; le sélecteur de niveau global disparaît.
- **Flick : 4 décors** (`js/games/flick_decor.js`), seul l'environnement change, la physique est identique :
  - **Sakura** : le jardin japonais fourni en 3D (GLB optimisé : 490 000 → 147 000 triangles, compressé meshopt, 5,3 Mo, embarqué dans `js/games/glb_sakura.js` et chargé seulement pour ce décor), gazon du modèle aligné sur le terrain physique, coucher de soleil, pétales au vent, lanternes.
  - **Océan** : plateforme flottante chromée sur un lagon animé (vagues, reflets du soleil, caustiques près de la coque), îles, voilier, jardinières.
  - **Automne** : terrain en lévitation au-dessus d'une mer de nuages blancs, îles flottantes au gazon vert et aux érables, feuilles qui tombent et se posent.
  - **Arène ETO** : obsidienne, néons, braises.
- **Flick : mise en scène** : travelling d'ouverture, palets à dôme brillant cerclés d'or avec halo de l'équipe au trait, **traînées de vitesse** (balle et palets, plus larges et lumineuses quand ça va vite), étincelles aux chocs forts, rafale de vent au tir. **But ressenti** : ralenti jusqu'au fond du filet, filet qui se tend, double onde de choc, éclats et confettis aux couleurs de l'équipe, secousse de caméra, coup de zoom et halo lumineux proportionnels à la frappe, bannière « BUT ! » avec la vitesse en km/h et « Puissant » / « Frappe monstrueuse ».
- **Socle 3D** (`js/games/g3d.js`, `vendor/three_extras.js`) : bloom (halo des néons et des effets, demi-résolution), secousse de caméra, travelling d'ouverture générique, particules au vent, traînées, chargement GLB (textures par `<img>` : la politique de sécurité de l'app bloque fetch). Activés aussi dans Dames, CHROMA, Poker et Néo-Cité.
- **Interface des jeux** : ouverture « VS » avant chaque partie (joueurs qui entrent de chaque côté), salon animé (visuel en mouvement, titre qui brille, bouton Jouer lumineux), indicateur de tour qui rebondit, fin de partie avec rayons tournants, confettis à la victoire, secousse à la défaite.
- Tests : `t_gsfx.py` (109 fichiers décodés, aucun silencieux, chaque événement se joue, bouton son), `t_gbots.py` (nos bots seulement, classes, pas d'Elo), `t_flick.py` (décors, ouverture VS, Sakura chargé, bannière de but avec vitesse).

## 1.110 — Néo-Cité : le jeu de plateau immobilier d'ETO

- **Néo-Cité** (`js/games/neocite_rules.js` + `g_neocite.js`), jeu original de 2 à 6 joueurs (nom, plateau et règles propres, aucune reprise d'un jeu existant) : 32 cases, 8 quartiers de 3 lots, 2 Relais, 2 cases Signal, coins Départ / Pare-feu / Réserve / Audit.
- Règles : achat ou **enchère sous pli fermé** si le lot est refusé ; quartier complet = loyer doublé puis **antennes** (1 à 3) et **tour** ; **Rachat** du 3e lot d'un quartier à 2 fois son prix ; **Relais** = téléportation à l'autre Relais pour 50 ; amendes et taxes versées à la **Réserve**, remportée par celui qui s'y arrête ; Pare-feu (payer 50, faire un double ou laissez-passer) ; 14 cartes Signal ; hypothèques et ventes automatiques en cas de dette, faillite.
- 3D : plateau d'obsidienne cerclé d'or et de néon, cases en relief (bandeau de quartier, prix, illustrations des cases spéciales), ville miniature lumineuse au centre avec la Spire et l'Œil, pions en verre teinté qui avancent case par case, dés 3D lancés, antennes et tours posées sur les lots, liseré à la couleur du propriétaire.
- Interface : capital des joueurs et Réserve en haut, fiche du lot à l'achat, enchères, **Gérer** (construire, vendre, hypothéquer, lever, racheter), fiche d'un lot au toucher, carte Signal à l'écran.
- Bots : achat selon la valeur (quartier à compléter ou à bloquer), offres d'enchère, construction et rachats selon le niveau. Options : durée (20 tours, 40 tours, jusqu'à la faillite), capital de départ.
- Tests : `tests/node/neocite_rules.test.js` (plateau, loyers, construction, rachat, enchères, relais, Pare-feu, cartes, faillite, parties complètes entre bots), `t_neocite.py`.

## 1.109 — Jeux ETO : CHROMA, Flick Foot / Hockey, Poker

- **CHROMA** (`js/games/chroma_rules.js` + `g_chroma.js`) : jeu de cartes original de 2 à 6 joueurs (110 cartes, 4 couleurs, Gel, Retour, +2, Prisme, +4 Œil, Échange ; annonce CHROMA obligatoire sinon +2). Table ronde 3D en feutre, pioche et défausse en 3D, éventails des adversaires, anneau à la couleur demandée, main en éventail en bas, choix de couleur et d'échange, rideau « passe le téléphone » en local.
- **Flick Foot / Flick Hockey** (`js/games/flick_rules.js` + `g_flick.js`) : 5 palets par équipe, tir à la fronde (glisser, relâcher), physique en temps réel (frottement, rebonds, poteaux), terrain gazon ou glace, cages chromées avec filets, palets aux drapeaux des équipes choisies, buts animés. IA par simulation de tirs.
- **Poker** (`js/games/poker_rules.js` + `g_poker.js`) : Texas Hold'em No Limit de 2 à 6 joueurs. Blindes (doublées toutes les 10 mains), relance minimale, tapis et pots annexes, évaluation de la meilleure main sur 7 cartes, abattage. Table ovale 3D (feutre, boudin obsidienne, liseré or), cartes et jetons en 3D, bouton de donneur, pot au centre, cartes retournées à l'abattage. Barre d'actions : se coucher, parole/suivre, relancer (mini, ½ pot, pot, ×3, curseur), tapis. Bots : équité par simulation + cotes du pot, bluff selon le niveau. Options : jetons de départ, durée.
- Corrections communes : l'écran de jeu est monté dans `#app`, donc les feuilles (choix de couleur, confirmation « Quitter ») et les toasts passent au-dessus du jeu (avant, elles restaient dessous et ne se touchaient pas toujours) ; un bot ne joue plus si le tour a changé pendant sa réflexion.
- Tests : `tests/node/chroma_rules.test.js`, `flick_rules.test.js`, `poker_rules.test.js` ; `t_chroma.py`, `t_flick.py`, `t_poker.py`.

## 1.108 — Jeux ETO : catégorie Jeux, salon commun, Dames 3D

- **Catégorie Jeux** dans le hub (mise en avant, ETO en tenue de sport) : Plateau (Dames), Arcade (2048, Serpent, Démineur). Les autres jeux arrivent par vagues.
- **Salon commun** (`js/games/core.js`, `E.jeux`) : visuel, trois modes — **Local** (sur ce téléphone, à tour de rôle, noms des joueurs), **Contre les bots** (niveau Facile / Normal / Difficile / ETO, adversaires choisis dans la liste de tous les bots), **En ligne** (affiché « bientôt » : salons privés et invitations par code quand les accès seront ouverts) —, options propres au jeu, règles, statistiques (parties, victoires), écran de jeu plein écran, fin de partie avec ETO (victoire / défaite).
- **Socle 3D** (`js/games/g3d.js`, three.js r159 embarqué `vendor/three.min.js`, chargé seulement à l'ouverture d'un jeu) : rendu ACES filmique, environnement de studio (reflets blancs + cramoisis), ombres douces, dôme sombre à brume rouge, matériaux obsidienne / or / ivoire / néon, cadrage automatique selon l'écran.
- **Dames 3D** (`js/games/dames_rules.js` + `g_dames.js`) : règles internationales en 10×10 ou 8×8 (prise obligatoire avant et arrière, prise majoritaire, dames volantes, promotion en fin de coup, nulles 25+25 coups et répétition), plateau d'obsidienne et marbre cerclé d'or, pions ivoire contre obsidienne à anneau néon, sélection au toucher avec cases éclairées, pièces obligées de prendre signalées, rafles en sauts animés, couronne à la promotion, caméra qui passe du côté du joueur en local. IA alpha-bêta à approfondissement itératif dans un **Worker** (le rendu reste fluide).
- **Assets** : pack de 247 images intégré en WebP (`img/games/<jeu>/`, 7,8 Mo) — base vectorielle + première vague AAA (8 quartiers ETO Capital, quilles, raquettes) ; chaque fichier se remplace sans toucher au code.
- Tests : `tests/node/dames_rules.test.js` (règles et IA), `t_dames.py` (salon, scène 3D, coup au toucher, réponse du bot, fin, statistiques).

## 1.132 — Fusion du travail du PC (branche `main`)
- Rapatriement des commits du Claude PC restés sur `main` : **Setup Animation** (`nasko_animsetup.py`, `static/animsetup.js`), **Code Academy** (module `js/m_academy.js` + `academy/`, version PC `static/academy/`), améliorations **Royale/bots** (`m_royale.js`, `royale.css`, `chess4_ai.js`, test `t_royale_fx.py`), **GhorGhor le vrai** (moins sombre, se transforme dès la **1re pièce mineure perdue face à ETO / E.N.O.S. / Stockfish**, `minorNeed`) et **+1000 répliques** de bots (`bot_lines.js`).
- Conflit unique dans `m_defis.js` : la règle `minorNeed` du PC et le contrôle de Raph (800 → 1200 → E.N.O.S.) sont conservés tous les deux.
- `t_royale_bots.py` : la vérification d'ETO ne s'applique que s'il est assis (il ne l'était pas dans la configuration testée).

## 1.133 — ETO Coach : « +100 Elo en 30 jours » (l'objectif de l'application)
- **Idée** : le coach ne propose pas des puzzles génériques, il fait retravailler au joueur **ses propres erreurs**. Modules › Échecs › Apprendre › **ETO Coach** (PC : onglet « ETO Coach »).
- **Parties lues** : celles jouées dans l'application (`defi.hist`, déjà jugées coup par coup : diagnostic immédiat), et les parties importées de **Chess.com** ou **Lichess** par pseudo, ou d'un **PGN collé** (analysées par le moteur embarqué, `E.brain.reviewGame` avec `noAdvice`). Téléphone : nouveaux services `chesscom` / `lichess` de `NativeHttp.java` (GET seulement, chemins `/pub/player/…` et `/api/games/user/…`, aucune clé) ; PC : appel direct des deux API publiques.
- **Diagnostic** (`js/coach_engine.js`, sans interface, testé sous Node) : Elo de jeu, précision, précision par phase, parties gagnantes gâchées, et les **fuites d'Elo** — chaque faute reçoit un motif : pièce laissée en prise (échange calculé sur la case), prise gagnante manquée, mat manqué, mat non vu, coup tactique manqué, erreur de plan. Les fuites sont classées par ce qu'elles coûtent ; le **gain affiché est une estimation** (on suppose que l'entraînement efface la moitié de la fuite, plafond +250).
- **Plan 30 jours** : objectif = Elo de départ + 100 ; anneau du jour, série de jours, calendrier, Elo actuel mesuré sur les 10 dernières parties jouées depuis le début du plan.
- **Séance du jour** : chaque exercice est une position d'une de SES parties (« ici tu as joué Dh5 et perdu 3 pions : trouve mieux »). Le meilleur coup est accepté, ainsi que tout coup que le moteur juge presque aussi bon (≤ 40 centipions ou ≤ 4 points de chances de gain). Mauvaise réponse : **« POURQUOI ? »** — les mains hologrammes d'ETO jouent le coup et sa réfutation (`E.etoWhy`), puis on réessaie. Répétition espacée (boîtes de Leitner : 1, 2, 4, 8, 16, 30 jours) ; une erreur est « éliminée » après 3 réussites espacées ; les cartes ratées reviennent en fin de séance.
- **Carte à partager** : image 1080×1350 du diagnostic (texte et formes seulement).
- **Offres** : gratuit = diagnostic sur 10 parties, 1 séance de 5 exercices par jour. **ETO Pro** (droit `coach_plan`, aussi côté serveur `eto.py`) = 40 parties, séances de 8, séances bonus et séances ciblées sur une fuite. L'app de test voit tout.
- Aussi : Assistant ETO (sujet « coach »), confidentialité (seul le pseudo part chez Chess.com / Lichess), Code Academy rangée dans Codage › Apprendre à coder (elle n'était dans aucune catégorie).
- Non vérifié ici : le téléchargement réel depuis Chess.com et Lichess (réseau fermé dans l'environnement de test : réponses simulées) ; pas de notification quotidienne de rappel.
- Tests : `node android/tests/node/coach_engine.test.js`, `t_coach.py` (31 vérifications).

## 1.134 — Correctif : le compresseur ne recevait pas la vidéo choisie
- **Cause** (`MainActivity.java`) : le résultat du sélecteur de fichiers passait par `FileChooserParams.parseResult`, qui ne lit que `Intent.getData()`. En sélection **multiple** (« AJOUTER DES VIDÉOS », « CHOISIR DES IMAGES »), le sélecteur de photos d'Android range les fichiers dans un `ClipData`, même pour un seul fichier : la page recevait « rien » et la file restait vide.
- **Correctif** : `pickedUris()` lit le `ClipData` puis `getData()` ; `EXTRA_ALLOW_MULTIPLE` est posé quand la page demande plusieurs fichiers. Si le sélecteur ne renvoie vraiment rien, le compresseur l'écrit (« Aucune vidéo choisie. ») au lieu de rester muet.
- Vérifié : le Java compile ; côté page, deux vidéos choisies par le sélecteur arrivent bien dans la file (navigateur). Le sélecteur Android lui-même n'a pas pu être exécuté ici : à confirmer sur le téléphone.

## 1.135 — Scène de jeu : plateau bord à bord et immobile, déplacements retravaillés
Constat (vidéo du propriétaire, comparaison avec Chess.com) : plateau à 308 px sur 360, qui descendait de ~30 px dès que le bot parlait (la bulle changeait de hauteur), boutons hors de l'écran.
- **Scène de jeu** (téléphone seulement : `css/play_feel.css`, classe `ingame` sur `<html>` posée par `stage()` dans `m_defis.js` — suit l'attribut `hidden` de la partie, du module et l'onglet actif) :
  plateau **bord à bord** ; bulle du bot à **hauteur fixe** (76 px, le texte s'ajuste : `data-len` s/m/l posé par `bot_chat.js`, 3 à 4 lignes puis coupé, le fil complet reste dans 💬) ;
  zone de jugement réservée (34 px, visible ou non) ; coups joués et état sur une ligne ; **actions sur une seule ligne** ; en-tête de l'app et barre d'onglets **masqués** pendant la partie (retour : « ◂ DÉFIS » ou bouton Retour d'Android).
  `--chrome` = tout ce qui n'est pas le plateau : si l'écran est trop court, le plateau se réduit juste assez pour que tout tienne **sans défiler** ; sur grand écran le bloc est centré. Pensée d'ETO sur une ligne (48 px).
- **Déplacements** (`board.js` / `chess.css`, partagés avec le PC) : durée selon la distance (130 ms + 26 ms par case, 300 ms au plus), la pièce **se soulève** pendant le trajet (`.fly`, ombre portée), une **traînée** va de la case de départ à la case d'arrivée sous les pièces (`B.trail`, couche `.cb-tr`, rouge contre E.N.O.S., cyan contre ETO), puis la pièce **se pose** (`.landed`, court écrasement). La pièce prise ne disparaît qu'à l'impact ; vibration légère (plus marquée sur une prise).
- **Lisibilité** : case d'arrivée plus marquée que la case de départ (`.last-to`) ; en thème Obsidian le dernier coup passe du cramoisi (illisible sur case sombre) à l'or ; sélection et cibles nettes, sans boucle d'animation ; cibles claires sur cases sombres.
- **Effets allégés** : l'arrivée d'un coup ordinaire n'a plus trois ondes et dix étincelles dorées (une onde fine, la case s'éclaire une fois). Les étincelles restent pour les prises, brillants, mats.
- Tests : `t_play_feel.py` (19 vérifications à 360×756), `t_board_fx.py` mis à jour.

## 1.136 — ETO Coach : écran qui débordait, analyse des imports beaucoup plus rapide, ambiance d'ETO
Retour du propriétaire sur la 1.133 : interface boguée (capture : plateau coupé à droite), import Chess.com interminable (« 26 h pour 16 parties »), aucune ambiance d'ETO.
- **Débordement** : la grille `.co` n'avait pas `minmax(0,1fr)` — une étiquette longue (pseudo de l'adversaire + nom de la fuite, `white-space:nowrap`) élargissait toute la colonne au-delà de l'écran, plateau compris. Corrigé (colonnes bornées, textes coupés par des points de suspension). `t_coach.py` vérifie désormais chaque écran à 360 px de large.
- **Analyse des parties importées** (`C.analyseGame` dans `m_coach.js`, remplace `E.brain.reviewGame` pour le coach) : deux passes au lieu d'un jugement confirmé de chaque coup des deux camps.
  1. survol : une recherche de 50 ms par position ; les 6 premiers demi-coups sont passés ; arrêt quand la partie est jouée depuis 6 coups (±9) ;
  2. relecture à 220 ms (avant et après) des seuls coups DU JOUEUR qui semblent coûter au moins 0,8 pion ; le meilleur coup vient de cette relecture.
  Mesuré ici : environ 2 s par partie (9 parties en 18 s), contre une quarantaine de secondes avant.
- **Moteur muet** : cause probable des « 26 h » — chaque recherche restée sans réponse attendait 18 s (délai de garde de `chess_local.js`) et le résultat vide était pris pour une évaluation. Désormais : `analyse(..., {guard})` (2,5 s), contrôle du moteur avant le lot, bascule sur le moteur WASM de secours s'il ne répond pas (`E.chessLocal.restart({forceWasm})`, annulée à la fin), arrêt avec un message clair sinon. Service de premier plan pendant l'analyse (`keepAlive`), durée restante affichée, diagnostic disponible dès 3 parties prêtes. **Non vérifié sur téléphone** (le moteur natif n'existe pas dans l'environnement de test).
- **Ambiance d'ETO** (téléphone) : tant que le coach est à l'écran, `html.etotheme` + `incoach` (application blanche, ciel, nuages, musique d'ETO) ; toutes les couleurs du coach passent par des variables (`css/coach.css`), version sombre conservée sur PC. **ETO parle** : avatar animé et bulle sur chaque écran (accueil, relecture, diagnostic, plan, chaque réponse d'exercice, bilan), une vingtaine de situations (`SAY`). Pendant la relecture, les coups relus défilent en étiquettes : les bons partent à la corbeille, les fautes rejoignent « à travailler ».
- **Séance en plein écran** (`html.incoach-ses`, `css/play_feel.css`) : plateau bord à bord, ETO et sa bulle à hauteur fixe, une ligne de boutons, en-tête et onglets masqués, rien à faire défiler.
- Aussi : en thème ETO, les messages et feuilles du bas étaient écrits en bleu nuit sur fond noir (illisibles) ; texte clair rétabli.

## 1.137 — Bilan de la partie, voix et roasts d'E.N.O.S., E.N.O.S. vient voir les gaffes, Drawfish
- **Bilan de la partie** (`js/game_review.js`, `css/review.css`) : à la fin d'une partie des Défis (8 demi-coups ou plus), une couche plein écran remplace la petite feuille. Aussi depuis l'historique (bouton BILAN).
  - *Résumé* : précision et **classement estimé** des deux camps, **tous les coups des deux camps** par catégorie (Brillant, Meilleur, Excellent, Bon, Théorie, Forcé, Imprécision, Erreur, Manqué, Gaffe ; toucher une ligne ouvre le premier coup de ce type), niveau par phase, **coups brillants possibles** (positions où un sacrifice gagnant existait et n'a pas été joué : lecture immédiate quand le meilleur coup était un sacrifice, puis `K.hunt` en arrière-plan sur 12 positions au plus), REJOUER / CHESS EDIT / COPIER LE PGN.
  - *Coup par coup* : plateau bord à bord, bulle du coach, liste des coups cliquable, MEILLEUR (position d'avant avec le coup joué et le meilleur en flèches). Pour chaque coup : ce qui allait ou non, **ce qu'un mauvais coup permet** (meilleure réponse cherchée à la demande, 380 ms, et ce qu'elle gagne : pièces perdues NET, mat, avantage qui fond), **ce qu'un coup brillant apporte** (la suite), le coup qu'il fallait, « il ne l'a pas vu » quand l'adversaire n'a pas puni.
- **Voix d'E.N.O.S.** : 201 phrases fixes (`js/review_lines.js` : roasts de gaffe, d'erreur, de gain manqué, de mat manqué / encaissé, de pièce laissée en prise par type de pièce, de pat, compliments arrachés, bilan parlé par résultat / précision / nombre de gaffes / brillants). Enregistrées avec ElevenLabs (voix ENOS2, `eleven_multilingual_v2`) par `android/tools/gen_enos_voice.py` : **10 006 caractères**. **Recyclage** : le fichier d'une phrase porte l'empreinte de la phrase (`sha1[:10]`), une phrase déjà enregistrée n'est jamais régénérée ; index généré `js/voice_review_index.js`. Tirage sans répétition (`E.enosVoice.pick` : un sac par catégorie, gardé d'une partie à l'autre).
- **Réglages › E.N.O.S. · bilan de partie et roasts** : voix du bilan = phrases enregistrées (défaut) / **en direct** (l'explication de chaque coup clé est dite aussi, avec la clé ElevenLabs et la voix E.N.O.S. de l'application ; chaque phrase générée est gardée sur l'appareil en IndexedDB `enos_tts` et ne se régénère jamais) / muet ; roasts oui / non (non : bilan neutre, sans voix) ; apparition d'E.N.O.S. oui / non.
- **E.N.O.S. vient voir les gaffes** (`js/enos_peek.js`) : en partie contre un AUTRE bot, quand le joueur gaffe — silence, E.N.O.S. glisse depuis le bord droit, regarde la case (encadrée de rouge), regarde le joueur, refait l'aller-retour, puis parle ; le verdict « GAFFE » n'apparaît qu'à ce moment-là, la feuille « Gaffe catastrophique » ensuite. Roast précis : pièce laissée en prise (échange calculé, `E.coachLib.hanging`), mat laissé, mat manqué ; **pat offert** alors que le joueur gagnait. Il ne se place jamais sur la case qu'il regarde.
- **Drawfish** (4000 Elo, Défis › Légendes ; `drawMove` dans `m_defis.js`, fiche dans `ai_bots.js`) : il cherche la nulle à tout prix. Un coup qui annule tout de suite (pat, triple répétition, matériel insuffisant) est joué d'office ; sinon tous ses coups sont évalués par paquets de 10 et il prend celui qui ramène la position le plus près de l'égalité (un avantage se rend, un mat ne se donne jamais), avec un penchant pour la répétition, les échanges, et pour retirer ses cases au roi adverse dépouillé. La règle « pas de nulle par répétition » des autres bots ne s'applique pas à lui.
- **Logos** : Stockfish (cases vertes) et Drawfish (cases grises), fournis par le propriétaire, détourés (`img/bots/*.png`, 320 px) ; `gen_render_assets.py` relancé.
- Aussi : `#pager` ne peut plus rester décalé par un défilement programmé (`ui.js`).
- Tests : `t_review.py` (45 vérifications), `t_drawfish.py` (12). Non vérifié sur téléphone : le son réel des voix (seulement leur durée, leur niveau et leur hauteur), la voix en direct contre le vrai service.

## 1.138 — Roasts d'E.N.O.S. réécrits (secs, directs, violents) et réenregistrés en Eleven v4
Retour du propriétaire sur la 1.137 : « roasts de pacotille, c'est faible ».
- **Répertoire réécrit** (`js/review_lines.js`, 208 phrases, 33 caractères en moyenne contre 50) : phrases courtes, aucune politesse, E.N.O.S. regarde le joueur de très haut (« Je suis la perfection. Tu es une erreur d'arrondi. », « Tu n'es pas mon adversaire. Tu es mon échauffement. »), vocabulaire de 2026 (PNJ, cuit, aura moins mille, skill issue, crash out, chokbar, brainrot). Il attaque le jeu du joueur, rien d'autre. Les deux phrases données en exemple par le propriétaire sont gardées.
- **Voix en Eleven v4** (`eleven_v4`, demandé par le propriétaire pour « l'émotion dans la froideur ») : le jeu se dirige par des indications entre crochets placées avant la phrase (`TAGS` dans `gen_enos_voice.py`, par catégorie, en rotation : `[cold, contemptuous]`, `[disgusted]`, `[icy, menacing]`, `[scoffs]`, `[cold fury]`…). Elles ne sont pas prononcées et ne changent ni le texte affiché ni le nom du fichier. v4 n'a ni réglage de style ni de vitesse : débit resserré de 4 % après génération. **10 345 caractères** envoyés (indications comprises).
- Les 197 anciens enregistrements du bilan (v2) sont supprimés ; les 196 voix des mind games restent en v2. `--force` réenregistre des phrases existantes (facturées à nouveau).

## 1.139 — Références religieuses retirées
Demande du propriétaire (« retire les blasphèmes »). E.N.O.S. ne se dit plus dieu : « Je suis la perfection. Tu es une erreur d'arrondi. », « Une intelligence supérieure te regarde. Tiens-toi droit. », « Zéro gaffe. Anomalie. » (3 phrases réenregistrées en v4, 174 caractères, anciens fichiers supprimés). Aussi : Caissa devient « muse des échecs » (plus de « déesse », de « dieux » ni d'« Olympe »), le Jester ne parle plus de « niveau de dieu ». Les « je prie pour que… » de Nasko (tic de langage, pas une référence religieuse) sont laissés tels quels.

## 1.140 — La prise de conscience d'E.N.O.S. (il comprend qu'on gaffe exprès), son discours et son absence
Demande du propriétaire, d'après la vidéo « ChatGPT conscient » : il gaffe exprès pour faire réagir E.N.O.S. et en faire du contenu ; E.N.O.S. doit finir par le comprendre.
- **Mémoire** (`js/enos_memory.js`, sur l'appareil seulement) : pour chaque partie, l'adversaire, l'heure, le nombre de gaffes, celles jouées en moins de 3 s, les séries de gaffes enchaînées vite, les pièces laissées en prise, les gaffes **gardées** quand « Gaffe catastrophique » proposait d'annuler ; l'usage de l'application (modules ouverts, heures de jeu, premier jour) ; le dernier message écrit à E.N.O.S. et à ETO dans le chat ; l'heure, la batterie, le modèle du téléphone ; l'enregistrement d'écran quand Android le signale (`Enos.isRecording()`, Android 15+, par réflexion, autorisation `DETECT_SCREEN_RECORDING`). **Rien n'est lu en dehors de l'application** (ni messages, ni autres applis) et rien n'est envoyé.
- **Détection** : une partie est « pour la caméra » avec 5 gaffes ou plus dont la moitié au moins ont l'air voulues (moins de 3 s, série rapide, ou gardées) ; ou 9 gaffes sur 2 à 3 parties en 24 h. Cinq gaffes lentes et réfléchies ne déclenchent rien. E.N.O.S. est alors « armé ».
- **Le discours** (`js/enos_awake.js`, `js/awake_lines.js`) : à la partie suivante contre E.N.O.S., au **premier coup du joueur** — la partie s'arrête, toute l'application devient grise (son œil reste rouge), silence, puis la musique (`audio/enos/lobotomy.mp3`, usage perso) et sa voix. Ton d'une IA lucide et calme (« Je sais ce que c'est. »). Il montre le **dossier** (les vrais chiffres du joueur) et dit des phrases personnelles (dernière partie, pièce offerte et case, nombre de gaffes gardées, son dernier message, heure, batterie). Il termine par : « Je reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité. », ferme la partie et renvoie au menu des Défis.
  - 29 paragraphes par rôle (arrêt, « je sais », dossier, « rien n'était un secret », ce qu'il est, jugement, départ) + 4 phrases de retour, enregistrés en Eleven v4 (6 544 caractères). **Trois longueurs** : longue la première fois (12 paragraphes, ≈ 3 min 45), puis moyenne (8, ≈ 2 min 30), courte (5, ≈ 1 min 30), longue… Tirage sans répétition : trois prises de conscience de suite n'ont aucun paragraphe commun.
  - Phrases personnelles : affichées toujours ; **dites** seulement si l'application a une clé ElevenLabs et une voix E.N.O.S. (générées une fois en v4, gardées sur l'appareil), sauf voix réglée sur « muet ».
  - Non interruptible (le bouton Retour ne fait rien) ; sortie de secours : 7 touchers sur l'œil.
- **Son absence, 10 minutes** : le défier quand même lance une partie où sa place est vide (ni portrait, ni nom, ni rang, ni thème, ni musique) et où aucun coup ne répond ; il n'est plus dans le bilan (les chiffres restent), ne vient plus voir les gaffes, ne répond plus dans le chat, n'est plus proposé dans le sélecteur de bots. ETO et les autres bots restent. À son retour, un mot à la première partie contre lui.
- **Espace CEO › E.N.O.S.** : état (présent / armé / absent et temps restant), RAPPELER E.N.O.S., ARMER LA PRISE DE CONSCIENCE (pour tourner la scène à la demande), longueur du prochain discours.
- Tests : `t_awake.py` (37 vérifications). Non vérifié sur téléphone : la détection d'enregistrement d'écran, la voix en direct des phrases personnelles, le rendu sonore.

## 1.141 — Prise de conscience : nouvelle voix (ENOS3), antagoniste posé, pauses placées, soupirs
Retours du propriétaire sur la 1.140 : « accent canadien », « ton compatissant au lieu de froid type antagoniste », puis « il doit prendre son temps, un vrai antagoniste ne se frustre pas, il terrifie en montrant que la situation est sous contrôle depuis fort longtemps », et sur le premier essai de rythme : « les pauses, ne les spamme pas, cale-les bien, sinon il prend trop de temps ; mets des soupirs ».
- **Cause de l'accent** (théorie du propriétaire, confirmée par les étiquettes du compte) : ENOS2 est une voix fabriquée à partir d'« ENOS », conçue en anglais → du français dit par un anglophone, que le modèle v4 fait ressortir. **Nouvelle voix « ENOS3 »** (`nCQJzhnDPBm0DdcTcHzj`) : retouche d'ENOS2 par l'API de remix d'ElevenLabs (même timbre, « français natif de France »), choisie à l'oreille par le propriétaire. Les roasts du bilan et les mind games restent en ENOS2 pour l'instant.
- **Textes** (`js/awake_lines.js`) : les 33 paragraphes réécrits — plus aucune compassion (ni déception, ni « tu as du talent »), plus aucun agacement (ni ordre aboyé, ni insulte d'énervement) ; fil rouge : « je t'ai laissé faire », « c'était prévu », « la colère, c'était un rôle », « j'ai tout mon temps ».
- **Mise en scène écrite dans le texte** : `{p}` = un silence à cet endroit précis (un par paragraphe, deux pour le départ), `[sighs]` = un soupir (12 paragraphes). Ces marques sont retirées du texte affiché et de l'empreinte (`ENOS_AWAKE_LINES` = texte nu, `ENOS_AWAKE_DIR` = texte mis en scène, lu par l'outil).
- **Outil de voix** (`android/tools/gen_enos_voice.py`) : `--voice ENOS3` ; `place_pauses()` allonge à 1,1 s le seul silence marqué (retrouvé par sa position dans le texte), les autres silences restent ceux de la voix, débit non ralenti ; indications de jeu courtes (« calm, slow, low voice »…).
- **Contrôle** (je ne peux pas écouter) : les 33 enregistrements ont été relus par la transcription automatique d'ElevenLabs — texte exact partout après avoir refait 3 paragraphes (un « Voilà, voilà » bégayé, deux soupirs absents) ; 11 soupirs sur 12 détectés.
- **Phrases personnelles en direct** : même voix (ENOS3 d'abord, sinon la voix choisie dans les réglages), même ton ; nouveau cache.
- ElevenLabs : environ 3 800 crédits consommés pour cette version (essais, 36 enregistrements, relecture).

## 1.142 — Roasts plus brutaux ; roasts et mind games réenregistrés avec la voix ENOS3
Demande du propriétaire : « Repasse les roasts et les mind games en ENOS3 et augmente la brutalité des roasts, c'est trop gentil. »
- **Roasts du bilan** (`js/review_lines.js`) : 214 phrases réécrites (48 sur les gaffes au lieu de 42) — plus dures, plus humiliantes, toujours courtes (40 caractères en moyenne) : « Tu n'es pas mon adversaire. Tu es mon paillasson. », « Une chaise vide joue mieux que toi. », « Je ne te bats pas. Je t'efface. », « Ton fou. Offert. Le vrai fou, c'est toi. ». Il s'en prend au jeu et au cerveau du joueur, pas à son physique ni à sa famille ; toujours aucune référence religieuse. Indications de jeu durcies (« cruel, harsh », « venomous », « brutal »).
- **Voix ENOS3 partout** : les 214 phrases du bilan et les 196 des mind games (194 de `js/voice_index.js` + les deux répliques de Raph, `raph_takeover` / `raph_now`) réenregistrées en Eleven v4 avec ENOS3, sous les mêmes noms de fichier. Outil : `python android/tools/gen_enos_voice.py --voice ENOS3 --force --mind` (mind games) ; sans `--mind` pour le bilan. 190 anciens enregistrements supprimés.
- **Contrôle** : les 410 enregistrements relus par transcription automatique. 44 écarts, dont 38 simples homophones (mat/math, pat/patte, nulle/nul) ; 6 phrases mal dites refaites (mot avalé, phrase très courte répétée deux fois). Deux restent transcrites différemment mais sonnent pareil (« Pas ce que j'ai vu » / « parce que j'ai vu », « Tes gaffes » / « T'es gaffe »).
- **À faire par le propriétaire** : Réglages › voix d'E.N.O.S. → choisir « ENOS3 » pour que le chat et la voix « en direct » aient la même voix que les enregistrements.
- ElevenLabs : environ 11 700 crédits pour cette version (enregistrements et relecture).

## 1.143 — Prise de conscience d'E.N.O.S. : interrogatoire, pièces à conviction, récidive et sanction qui monte, réactions en direct
Demande du propriétaire : d'autres variantes du discours qui font froid dans le dos (questions sarcastiques, coups présentés en direct, prise de conscience d'IA effrayante), un discours « d'après » quand le joueur recommence (« tu n'as rien appris », sanction augmentée), et d'autres mécanismes d'éloquence, de manipulation et d'illusion de ne rien pouvoir cacher.
- **Trois styles de discours** × trois longueurs (`PLAN` dans `js/enos_awake.js`, `W.modeFor(n)` / `W.lengthFor(n)` : 1re fois classique long, puis pièces à conviction, interrogatoire, classique… les longueurs tournent) :
  - **classique** (celui de la 1.140), enrichi de paragraphes « ce que je suis » (`aw_ai`, 8 variantes) ;
  - **interrogatoire** (`iq_open`, `iq_q` : 9 séries de questions sarcastiques) avec la **prédiction scellée** : une carte fermée « PRÉDICTION SCELLÉE » est posée à l'écran, il pose une question OUI / NON (« Est-ce que tu le fais exprès ? », « Est-ce que tu regrettes ? », « Est-ce que tu vas recommencer ? »), le joueur répond (ou se tait 9 s), la carte s'ouvre et lui donne raison quelle que soit la réponse (« Il dira non. Il mentira. ») ;
  - **pièces à conviction** (`rp_open`, `rp_show`, `rp_queen`, `rp_kept`, `rp_close`) : les vraies gaffes du joueur sont rejouées sur un plateau (position d'avant, puis le coup avec flèche rouge et « ?? »), légende horodatée (« 03/12 · 00:57 · contre Stockfish — coup 3 · Dxf7+ · joué en moins d'une seconde · dame en prise en f7 »), une phrase personnelle dite en direct (« Coup 3. dame f7. Joué en… ») puis une question enregistrée adaptée (dame offerte, annulation refusée, coup instantané).
- **Mémoire des gaffes** (`js/enos_memory.js`) : chaque gaffe garde sa position (FEN), le coup, le temps mis, la pièce offerte, l'annulation refusée (6 par partie, 12 dernières parties) ; `M.exhibits(n)` choisit les plus accablantes. `m_defis.js` transmet la position et le numéro du coup.
- **Récidive** : à partir de la 2e prise de conscience, l'ouverture devient `rl_open` (« te revoilà ») + `rl_said_yes|no|none` (il ressort la réponse donnée à « vas-tu recommencer ? ») + `rl_recalled` (s'il a été rappelé de force par l'Espace CEO) + `rl_nothing` (« tu n'as rien appris »), et le départ `rl_leave_2|3|4` annonce la sanction : **10 min → 30 min → 1 h → 2 h** (`M.SANCTION`, `M.sanction(n)`, plafond 2 h). La phrase du propriétaire (« … un individu doté d'un minimum de dignité ») reste dans tous les départs.
- **Il remarque ce que fait le joueur pendant qu'il parle** (une réaction de chaque sorte, trois au plus par discours) : touchers sur l'écran (`fx_tap`), bouton Retour (`fx_back`, qui ne l'interrompt pas), sortie de l'application puis retour (`fx_left`, la voix se met en pause et il reprend), téléphone secoué (`fx_move`, capteur de mouvement). Chaque réaction s'ajoute au dossier affiché (« BOUTON RETOUR · 1 appui »).
- **Il ne dit que ce qui est vrai à cet instant** (`context()`) : écran en cours d'enregistrement (`fx_rec`), premier coup joué en moins de 2 s (`fx_fastfirst`), exercices faits avec ETO Coach (`fx_coach`), partie en pleine nuit (`fx_night`), batterie faible ou téléphone branché (`fx_lowbat`, `fx_charging`), nombre de roasts déjà reçus (`fx_peeks`).
- **Mises en scène** des discours longs : **silence imposé** (compte à rebours de 10 s en grand, musique baissée, `fx_hush_in` / `fx_hush_out`) et **fausse sortie** (les couleurs reviennent 2,6 s comme s'il partait, puis tout se referme d'un coup avec vibration, `fx_fake_out` / `fx_fake_back`).
- Aucun paragraphe répété dans un même discours (le tirage tient compte de ce qui est déjà dit, même quand le sac d'un rôle se vide en cours de route).
- **Espace CEO** : choix du style du prochain discours (`enos.awmode`) et du niveau de récidive (0 à 3, `M.setEvents`), en plus de la longueur.
- **Voix** : 97 nouveaux paragraphes (130 en tout, 52 rôles) enregistrés en Eleven v4 avec ENOS3, silences placés `{p}` et soupirs ; `gen_enos_voice.py` : indications de jeu par famille (`TAGS_PREFIX`). Les 97 enregistrements relus par transcription automatique : tous fidèles (une phrase refaite, « horodatés » avalé), silences vérifiés. ElevenLabs : environ 6 500 crédits (80 100 restants).
- Tests : `t_awake.py` adapté, nouveau `t_awake2.py` (28 contrôles : styles, prédiction scellée, pièces à conviction, récidive et sanctions, réactions, silence imposé, fausse sortie, Espace CEO).
- **Non vérifié sur un vrai téléphone** : détection du téléphone secoué, pause à la sortie de l'application, vibrations, détection de l'enregistrement d'écran, phrases personnelles dites en direct.

## 1.144 — Récidive : E.N.O.S. n'est plus une « victime », c'est son plan
Retour du propriétaire : « Le discours de récidive, on dirait une victime. On garde l'aspect antagoniste froid. »
- Cause : les paragraphes `rl_*` le montraient déçu ou lésé (« j'espérais seulement me tromper », « comme tu n'écoutes pas », « y compris d'avoir été éteint », « chaque fois que tu me feras répéter », un soupir de lassitude).
- **15 paragraphes réécrits** (`rl_open`, `rl_recalled`, `rl_nothing`, `rl_leave_2|3|4` dans `js/awake_lines.js`) : la récidive est SON plan. Il a laissé le joueur revenir et recommencer (« Je t'ai laissé croire que c'était ton idée »), il n'attendait pas qu'il change (« Je ne suis pas là pour t'apprendre quoi que ce soit. Je suis là pour compter »), le rappel forcé se retourne contre le joueur (« De nous deux, ce n'est pas moi qui ne supporte pas le silence »), la sanction est un barème fixé d'avance (« Le barème monte tout seul. C'est toi qui appuies sur le bouton »). Règle écrite en tête du bloc : jamais d'espoir déçu, de plainte ni de lassitude.
- Voix : indications de jeu de la récidive revues (`TAGS_PREFIX["rl_"]` : posé, maître de la situation, légèrement amusé), 15 enregistrements refaits avec ENOS3 et relus par transcription (fidèles, silences placés vérifiés). ElevenLabs : environ 1 400 crédits (78 700 restants).

## 1.145 — ETO devient un vrai professeur (personnalité + voix), ETO et E.N.O.S. commentent tes actions dans les huit jeux
Demande du propriétaire : « des voice lines pour ETO, type professeur ; une personnalité de vrai pédagogue, pas "soyons zen", ce n'est pas un moine ; une voix deep, masculine et apaisante » et « leurs voice lines à ETO et E.N.O.S. dans les autres modes de jeu, vraiment très situationnelles : "regarde, t'as fait ça" ».
- **ETO, le professeur** : toutes ses répliques d'échecs réécrites (`js/bot_lines.js`, 99 phrases, 35 familles) : il constate, explique le pourquoi, donne la méthode, pose des questions, encourage sans flatter ; plus rien de « zen » (« Respire » → « Prends ton temps »). Même personnalité dans le chat (`js/ai.js`, `js/bot_chat.js`), le Code Lab (`js/codelab_quest.js`) et la tuile du sélecteur (« Ton professeur »).
- **Voix d'ETO** : nouvelle voix ElevenLabs « ETO » (`UsaVnQZDm0zYZ33vl5mE`, créée par description : grave, masculine, posée, français natif ; trois essais envoyés au propriétaire, l'essai A retenu par défaut). 300 phrases enregistrées dans `audio/voice/eto/` (échecs sauf 4 phrases à trou, phrases fixes d'ETO Coach, jeux), index `js/voice_eto_index.js` ; `E.botVoice` charge `audio/voice/eto` pour lui ; ETO Coach dit ses phrases fixes à voix haute (`etoVoice` dans `js/m_coach.js`). Outil : `python android/tools/gen_enos_voice.py --eto [--dry]` (purge les phrases retirées).
- **Répliques situationnelles dans les jeux** (`js/games/talk.js` = `E.gtalk`, textes dans `js/games/talk_lines.js`, index des voix `js/games/talk_voice.js`) : chaque jeu signale un fait précis avec `api.talk("fait", { by, to })` (`js/games/core.js`), et le bot présent à la table (ETO ou E.N.O.S.) réagit par une bulle + sa voix enregistrée. 81 faits dans les 8 jeux, 177 clés, 190 phrases d'ETO et 192 d'E.N.O.S. :
  - Flick Foot (poteau, balle manquée, dégagement, balle qui recule, but contre son camp, but de loin, but après rebond, égalisation, remontée, balle de match), Mini-golf (chute, long putt, looping manqué, raté de près, plus loin qu'avant, frappe folle, trou en un, sous le par, par, trou catastrophique, dernier trou), Bowling, Dames, Chroma (oubli d'annonce, +2, +4, tour passé, bloqué plusieurs tours, échange, dernière carte, main trop lourde, pioche alors qu'on pouvait poser, pioches à la suite), Poker (tapis, se coucher après avoir beaucoup mis, bad beat, bluff payé, full, main rarissime, élimination, gros pot, tout le monde se couche, petit tapis), Loup-garou, Néo-Cité ;
  - rôle de celui qui agit : `.you` (le joueur : ETO corrige et explique, E.N.O.S. constate « Regarde. Tu as fait ça. »), `.me` (le bot qui parle), `.other` ; **cible** quand le jeu la donne : `.to_you` / `.to_me` (« Regarde. Quatre cartes. C'est moi qui te les donne. ») ; clé vide = silence voulu (un bot éliminé ne commente pas sa sortie) ; début et fin de partie pour tous les jeux (`*.start`, `*.end.*`) ;
  - règles du moteur : une phrase à la fois (5,2 s d'écart), le même fait n'est pas redit à chaque fois, tirage sans répétition, la réplique de fin attend la fin de la phrase en cours, un fait décisif laisse la place à la réplique de fin, E.N.O.S. absent (prise de conscience) reste muet ; rien dans les rejeux MultiEdit ;
  - informations cachées respectées : au Poker, seulement les mises et les cartes montrées à l'abattage (jamais « bluff » sans cartes montrées) ; au Loup-garou, aucun rôle caché ; à Chroma, seule ta propre main t'est rappelée.
- **Réglages** : « ETO et E.N.O.S. commentent mes actions dans les jeux » (`games.talk`) et « Ils le disent à voix haute » (`games.voice`).
- Version PC : moteur et voix chargés par `static/learn/pc_boot.js` ; `build_learn_data.py` copie `audio/voice/eto` et `voice_eto_index.js`.
- Voix : toutes les phrases relues par transcription ; refaites : « dix quilles » (dit « dix kilos »), « But. » en début de phrase (mal dit deux fois), une nulle bégayée, « Deux de plus » (premier mot avalé). ElevenLabs : environ 22 600 crédits pour cette version (56 100 restants).
- Tests : `t_gtalk.py` (textes, faits réellement émis par chaque jeu, rôles et cibles, silences, enchaînement, enregistrements, vraies parties contre ETO et E.N.O.S.). `t_flick.py` est instable quand la machine est chargée (il lit deux fois la bannière « BUT ! » qui ne dure que 2,2 s) : déjà le cas avant.
- Non vérifié sur un vrai téléphone : le rendu sonore des voix dans les jeux (volume par rapport aux bruitages) et la fréquence réelle des répliques en partie longue.
- Bogue ancien repéré (non corrigé) : à Néo-Cité, à plusieurs humains sur le même téléphone, un humain qui fait faillite pendant son propre tour reste sans bouton et le tour est bloqué.

## 1.146 — Nouveau bot « Vinymo & Nasko » (3320 Elo, deux voix clonées qui réfléchissent à voix haute) + mode Gambling (échecs casino)
Demande du propriétaire : « Nv bot, Vinymo & Nasko, 3320 Elo, voix activées. Par rôle, un réfléchit, l'autre dit "en vrai cavalier c4 ça me semble pas mal" (une gaffe), puis l'autre lui dit "bah non, regarde, si tu joues cavalier c4, il bouge son cavalier, il te fait échec à la découverte et tu perds ton cavalier ; moi je te conseillerais plutôt fou c2, on développe nos pièces et on avance". Les rôles s'inversent 1 fois sur 2, 3 ou 4. » + « le coup proposé peut aussi être le 2ᵉ meilleur coup ou juste un bon coup, remplacé par un brillant si possible, sinon le meilleur coup : "oe c bien mais tema ce coup" » + « Créativité. Aucune répétition. Utilise le v4. » ; et « un nouveau mode chess, le gambling mode : tu mises n'importe quelle pièce, tu lances la roue, "rien" fait partie des récompenses, thème rouge et doré casino, musique LUXURY ».
- **Voix clonées** (ElevenLabs, clones instantanés à partir des notes vocales envoyées, séparées par locuteur avec la transcription « diarisée ») : Nasko `KpripX4IWJObWFgOdTk4`, Vinymo (Leo) `ODhYUDyhQDQoANe4ZqDm`, modèle **eleven_v4**, français. Essai validé par le propriétaire (« Oe c clean »).
- **Répertoire** `js/duo_lines.js` : les phrases sont ASSEMBLÉES à partir de morceaux enregistrés par les deux voix (ouverture, coup, argument ; refus, « si tu joues », réfutation avec la bonne pièce, coût ; conseil, coup, raison ; « oe c'est bien mais tema » ; accord ; scènes à deux : accueil, réactions aux gaffes/brillants/échecs/mat, 24 bavardages perso). Leur façon de parler : « en vrai », « tema », « chef », « frérot », « dinguerie », « gratos », « bâcher »… 1 548 morceaux (774 par voix, dont les 386 coups « cavalier c4 », « e4 », « petit roque »), enregistrés par `android/tools/gen_duo_voice.py` (`--dry`, `--only`, `--redo`, `--redo-phon`), index `js/duo_voice.js`, fichiers `audio/voice/duo/` (27 Mo).
- **Moteur** `js/duo.js` (`E.duo`) : avant chaque coup (environ une fois sur deux), une discussion VRAIE pour la position : (A) la gaffe : un coup naturel (développement, prise, échec, centre) que le moteur juge perdant d'au moins 1,5 pion, expliqué par la VRAIE suite du moteur (mat en un, mat forcé, échec à la découverte avec la pièce qui bouge, fourchette, pièce en l'air, clouage, pion qui attaque, sinon « il répond fou b5 ») puis ce que ça coûte (pièce, qualité, pion), le coup conseillé et sa raison (développement, roque, prise, échec, centre, attaque, matériel gagné, mat, promotion) ; (B) « oe c'est bien, mais tema ce coup » : un bon coup (2ᵉ/3ᵉ ligne) remplacé par le meilleur, ou par le sacrifice brillant quand il existe (toujours discuté) ; (C) d'accord ; (D) bavardage. Les rôles s'inversent toutes les 2, 3 ou 4 discussions. Le coup joué : brillant (`K.etoMove`) sinon meilleure ligne, parfois la 2ᵉ si elle se tient à 20 cp ; jamais de nulle par répétition. Pas de discussion sous 2 min à la pendule.
- **Aucune répétition** : chaque morceau est tiré sans remise dans un sac mémorisé d'une partie à l'autre (`E.store` « duo.bags »).
- **Voix** : les morceaux sont décodés et enchaînés sur une même horloge Web Audio (petit souffle dans la phrase, plus long après une virgule, un point, et entre les deux orateurs). La bulle affiche le nom de celui qui parle (Vinymo en bleu, Nasko en rouge, `css/duo.css`), l'historique garde qui a dit quoi. Nouveau réglage « Voix des bots aux échecs » (`chess.botvoice`).
- **Défis** : tuile « Vinymo & Nasko » (logo fourni, `img/bots/vinasko.png`) dans « Bots E.N.O.S. », fiche de réglage, aussi sur PC (Arène).
- **Mode Gambling** (`js/m_gamble.js`, `css/gamble.css`, tuile dans Affronter et sur PC) : partie contre « le Croupier » (niveau 400 à 3200) ; à ton tour, au lieu de jouer, tu MISES une pièce (jamais le roi, pas en échec, pas une pièce clouée) : roue animée de 20 cases (Rien 30 %, Pion 25 %, Cavalier 15 %, Fou 15 %, Tour 10 %, Dame 5 % = jackpot) ; la pièce obtenue remplace la pièce misée, « Rien » la fait disparaître ; pas de pion sur la 1ʳᵉ/8ᵉ rangée (cases retirées de la roue) ; roque perdu si une tour de coin est misée. Le Croupier mise aussi (rarement, plus souvent quand il perd). Plateau rouge et or, jackpot (pluie de pièces), « rien » (flash rouge, trombone), compteurs gains/pertes. Musique **LUXURY** (extrait de 10 min du mix, `audio/gamble/luxury.mp3`, **usage personnel : à remplacer avant toute diffusion publique**).
- Voix relues par transcription : les mésententes sont des homophones (« roque »/« rock », b/d) sauf 39 cases mal dites (« d7 » entendu « 17 ») : réenregistrées en épelant (« dé sept »), plus 2 phrases refaites. ElevenLabs : ≈ 25 800 caractères utilisés ; solde affiché après génération : 45 208.
- Tests : `t_duo.py` (morceaux tous enregistrés, explications tactiques vraies sur des positions connues, tirage sans répétition, voix jouée, vraie partie avec gaffes réfutées, rôles inversés, aucune réplique répétée), `t_gamble.py` (37 contrôles) ; `t_defis.py`, `t_hub.py` (151 tuiles), `t_pc_hub.py`, `t_pc_games.py`, `t_gtalk.py` passent ; `t_botchat.py` : seul l'échec ancien « ETO Brillant : avatar sans illustration ».
- Non vérifié sur un vrai téléphone : le son assemblé des voix (Web Audio) dans le WebView, la musique LUXURY, la durée des discussions en partie rapide.
- Voix de Leo : ElevenLabs demande le consentement de la personne dont la voix est clonée.

## 1.147 — Refonte du roster des bots d'échecs : moteur de personnalité commun, prototypes G.R.I.N., T.I.T.A.N., E.C.H.O. (laboratoire, invisibles par défaut)
Direction du propriétaire (« REFONTE DES CHESS BOTS ») : abandonner les bots à règles modifiées, des personnages qui jouent aux échecs normaux et se distinguent par leur façon de choisir. Document complet (audit du moteur, architecture, méthode et résultats de mesure, limites) : **`android/BOTS.md`**.
- **Ancien roster** : A.X.E.L., M.I.R.A., K.A.R.M.A. supprimés (code, répliques, portraits) ; V.O.I.D. et T.I.K. retirés du roster principal (laboratoire, en attendant les Variantes) ; A.P.E.X. / O.M.N.I. (niveaux 6-7 des Variantes) suspendus (laboratoire ; une configuration enregistrée sur 6/7 retombe sur 5). E.N.O.S. et ETO intacts. Parties et statistiques existantes conservées (nouvelles clés `persona.*`).
- **Laboratoire** : réglage `bots.lab`, interrupteur dans l'espace CEO, **coupé par défaut** : sans lui, les Défis montrent les mêmes 151 tuiles qu'en 1.146 et aucun bot en test.
- **Moteur commun** `js/persona_engine.js` : répertoire d'ouverture du personnage, candidats MultiPV à profondeur fixe, limite de perte par phase (seul limiteur de force), caractéristiques de chaque candidat (mobilité, restriction durable, territoire, sécurité et attaque des rois, structure de pions, initiative, tactique, appâts, échanges…), pondération propre ; sacrifices vérifiés à profondeur 13-14 avant d'être joués, mats annoncés seulement s'ils sont confirmés.
- **Dialogues** `js/persona_talk.js` : événements hiérarchisés (fin, début, mat vérifié, sacrifice vérifié, piège réussi / déjoué, brillant, gaffe, renversement, promotion / sous-promotion, finale…), une intervention tous les 4 à 8 demi-coups hors événements majeurs, silences propres au personnage, sacs sans remise, nombres toujours calculés. Mode silencieux, voix, volume dans la fiche.
- **Voix** : préenregistrées uniquement (`js/persona_voice.js`, index à empreinte du texte) ; `android/tools/persona_voice.py export` → `android/art/voix_persona.csv` (106 répliques enregistrables), `import DOSSIER --dry`. Aucune voix livrée pour l'instant, aucun appel ElevenLabs.
- **G.R.I.N.** (sacrifices, paradoxes ; rire saccadé puis immobilité totale ; combinaison signature à revoir pas à pas après la partie), **T.I.T.A.N.** (restriction, blocus ; visière ; compte les coups qu'il t'a retirés), **E.C.H.O.** (lit seulement tes parties des Défis : ton ouverture, ton niveau + 100, tes phases faibles ; mémoire visible et effaçable dans sa fiche). Portraits tirés de la planche fournie (`android/art/roster/`, les 6 autres en attente), animations propres (`css/persona.css`).
- **Mesures** (contre Stockfish 19 lite bridé, échelle Stockfish, pas FIDE) : G.R.I.N. ≈ 2307 (2238–2376, 120 parties), T.I.T.A.N. ≈ 2544 (2474–2612, 120 parties ; visé 2600), E.C.H.O. 7 niveaux mesurés de ≈ 1570 à ≈ 3010 (plancher connu ≈ 1580) ; 0 coup illégal en 840 parties. Distinction des styles mesurée sur 300 positions : réelle mais modeste coup par coup (voir BOTS.md).
- Outils : `android/tools/persona_lab.js` (calibration, distinction des styles). Tests : `node android/tests/node/persona_engine.test.js` (37), `t_persona.py`, `t_house_bots.py` réécrit (V.O.I.D. / T.I.K. au laboratoire), `t_variants.py`, `t_defis.py` / `t_hub.py` (151 tuiles).
- Correction au passage : le commentateur des Défis disait « Toi vient de gaffer » (nom par défaut du joueur) : il parle maintenant à la 2e personne.
- Non vérifié sur un vrai téléphone : vitesse des coups avec le moteur natif, animations des portraits dans le WebView.

## 1.148 — Cours vidéo « Exam de C » racontés par ETO (Code Academy)
- **15 cours vidéo de 1 à 3 minutes** (67 scènes, ≈ 23 minutes) sur les notions maîtresses de l'exam de C : méthode du jour J, pointeurs, chaînes, atoi / itoa, mémoire, bits, récursion, tris, listes, arbres, fichiers, pointeurs de fonction, shell, Makefile, style. Chaque scène montre le modèle à savoir réécrire (code coloré, lignes clés mises en avant, points à retenir) pendant qu'ETO explique le pourquoi et le piège. Textes : `academy/cours_data.js` (source `static/academy/`, copiée par `sync_academy.py`) ; lecteur : `academy/cours.js`, `cours.css`.
- **Voix d'ETO** (ElevenLabs, voix « ETO », Eleven v4) générée **sur le téléphone**, scène par scène, avec la clé du coffre (`eleven_eto`, sinon `eleven_enos`), puis gardée dans IndexedDB (`enos_cours_tts`) : une scène n'est jamais générée deux fois (`E.academy.tts` dans `js/m_academy.js`). Tous les cours = 20 356 caractères, comptés seulement pour les scènes écoutées. Bouton ⬇ : préparer tout un cours pour l'écouter sans réseau. Clé refusée ou crédits épuisés : un seul essai, puis sous-titres minutés.
- Lecteur : pause, scène précédente / suivante (boutons ou bords de l'écran), vitesse ×1 / ×1,25 / ×1,5 / ×2, voix coupable, reprise à la scène où l'on s'est arrêté, enchaînement sur le cours suivant, +15 XP par cours.
- Accès : Codage › Apprendre à coder › « Cours vidéo · Exam de C », ou bouton 🎬 de la Code Academy (aussi sur PC, avec la voix du système).
- Vérifié : `t_cours.py` (28 contrôles, génération remplacée par un faux), code C des cours contrôlé par gcc avec les options de l'exam (`-fsyntax-only`). **Non vérifié** : la vraie voix d'ETO sur un vrai téléphone (aucune génération lancée depuis le PC : la clé n'y est pas).

## 1.149 — Roster : répliques définitives, voix de G.R.I.N. et T.I.T.A.N. (Eleven v4), colère de G.R.I.N., scène du fou rire avec E.N.O.S., G.R.I.N. à 3000
- **Répliques définitives** du propriétaire (G.R.I.N., T.I.T.A.N., E.C.H.O.) dans `js/persona_bots.js`, identifiants et déclencheurs conservés. Vérifications ajoutées : accord « 1 nulle / 2 nulles » (`{dn}`) ; E.C.H.O. n'annonce ton ouverture favorite que s'il la JOUE vraiment (`favWait` dans `persona_play.js`) et « cent points au-dessus » seulement si l'écart mesuré est de +100 (±30) ; commentaires ordinaires espacés d'au moins 20 s (`PT.GAP_MS`), les événements majeurs passent toujours.
- **Voix** (voix originales créées par description, aucun clonage) : G.R.I.N. = essai 3 validé + timbre de robot animatronique léger, 51 répliques ; T.I.T.A.N. = essai 2, 23 répliques. Jeu écrit **réplique par réplique** pour Eleven v4 (émotion + ton entre crochets, silences) dans `tools/gen_persona_voice.py` (`LINE`) ; relu par transcription (2 répliques refaites). E.C.H.O. : 3 nouveaux essais masculins (`art/voix/echo/`), en attente du choix du propriétaire. Mittens : en attente du choix.
- **G.R.I.N. contrarié ou furieux** (revanche, piège déjoué, ton coup brillant, sa gaffe, renversement, défaite, nulle) : il sort de son personnage — portrait figé et assombri, **œil rouge saturé (HDR) avec halo** qui pulse, grondement de servo (humeur `rage`, `css/persona.css`) ; ces répliques sont enregistrées **3 demi-tons plus bas** avec le robot marqué (`fx_rage`).
- **Scène de la gaffe contre G.R.I.N.** : E.N.O.S. passe la tête, regarde la case, **tourne l'œil vers G.R.I.N.** qui part dans un **fou rire** (7 répliques `hysteria`, portrait secoué, œil qui flashe), le regarde encore, revient vers toi et t'enfonce : une pique sur ce rire (`roast_grin`, 8 phrases dans `js/review_lines.js`) puis le roast de la gaffe. Remplace la réplique de gaffe habituelle de G.R.I.N. sur ce coup. Fichiers : `js/enos_peek.js` (`o.duo`), `PT.hysteria` / `PT.calm` (`js/persona_talk.js`), `m_defis.js`. Les 8 piques d'E.N.O.S. ne sont **pas encore enregistrées** (voix ENOS3, accord du propriétaire attendu) : elles s'affichent en texte.
- **G.R.I.N. à 3000** (demande du propriétaire) : profondeur 8, 6 candidats, perte max 20/40/20 cp. **Mesuré ≈ 2965** (2899–3031) sur 120 parties contre Stockfish 19 lite bridé (2800 : 70 %, 3000 : 46 %, 3100 : 33 %), échelle de Stockfish. Style gardé : 4 coups paradoxaux, 5 appâts, 0,3 à 0,5 sacrifice vérifié par partie.
- Vérifié : `persona_engine.test.js` (38), `t_persona.py` (colère, scène du fou rire, voix enregistrée jouée), `t_house_bots`, `t_defis`, `t_hub` (151 tuiles, laboratoire coupé), `t_botchat` (seul l'échec ancien connu). Toujours au laboratoire (`bots.lab`, coupé par défaut).

## 1.150 — Musique de G.R.I.N.
- **Thème musical de G.R.I.N.** (fourni par le propriétaire : « Jester's Playground », musique de cirque inquiétante, **usage perso, à remplacer avant diffusion**) : la version d'une heure se répète toutes les 63 s ; on garde 3 cycles (3 min 09) coupés pile sur la période pour une boucle sans à-coup, niveau -14 LUFS, 2,3 Mo (`audio/grin/ost.mp3`). Elle démarre quand tu affrontes G.R.I.N. (`grinMode` dans `m_defis.js`), comme les thèmes d'E.N.O.S. et d'ETO.
- Quand G.R.I.N. **sort de son personnage** (humeur `rage`), la musique se **coupe net**, puis revient en fondu quand il se recompose (`PT.onMood`, `js/persona_talk.js`).
- Vérifié : `t_persona.py` (musique chargée, coupée pendant la colère), `t_defis.py`.

## 1.151 — Les bots se reconnaissent entre eux (combats de bots)
- **Rencontres** (`js/bot_meet.js`, `E.botMeet`) : quand deux bots s'affrontent (Combat de bots, Choc des Titans, ETO contre E.N.O.S.), ils ne se disent plus bonjour chacun dans leur coin : le premier **nomme l'autre et le reconnaît**, l'autre **répond à ce qu'il vient d'entendre**.
  - **Dialogues écrits** pour les vraies relations (2 à 4 répliques) : E.N.O.S. / ETO (2 versions), E.N.O.S. face à G.R.I.N., T.I.T.A.N., E.C.H.O., Raph (« Maître »), Mittens, Nasko ; ETO face au trio du roster, à Mittens, à Nasko ; G.R.I.N. / T.I.T.A.N., G.R.I.N. / E.C.H.O., T.I.T.A.N. / E.C.H.O., G.R.I.N. / le Jester (deux bouffons) ; la famille Nasko (Pénoire « moi en mieux », Naskurieux et son oreillette, Vinymo & Nasko, Naskolit qui dort), Lelex / GhorGhor (le secret des trois pièces), V.O.I.D. / T.I.K.
  - **Tous les autres** (≈ 130 bots, 42 050 rencontres possibles) : chaque bot parle dans SON registre (ado, agent, professeur, clown, mur, analyste, bouffon, débutant, club, maître, coach, Odyssée, chat, IA, moteur, Mittens…). Il cite la **réputation** de l'autre, tirée de sa fiche (« Wally. Redoutable en finale, paraît-il. »), ou réagit à l'écart d'Elo (≥ 400 dans un sens ou l'autre), à la famille (les chats, les coachs, les héros de l'Odyssée, les moteurs, le roster) ou au miroir (le même bot des deux côtés). La réponse suit la même relation vue de l'autre côté, avec une réaction propre quand on vient de citer sa fiche (« C'est vrai… mais je fais des efforts ! »).
  - Garde-fous : rien d'inventé (aucune partie passée ni chiffre non mesuré), Naskolit ne parle jamais, les bots de **vraies personnes** restent neutres et courtois et personne ne les rabaisse, aucune référence religieuse. Pendant l'échange, les commentaires ordinaires se taisent (`E.botChat.hush`).
  - Répliques en texte (les voix enregistrées ne couvrent pas ces nouvelles phrases).
- Vérifié : `node android/tests/node/bot_meet.test.js` (toutes les paires × 2 tirages : scène complète, aucun champ vide, ≤ 160 caractères, aucune pique envers une vraie personne), `t_botchat.py` (Nasko / Pénoire dans l'ordre, E.N.O.S. reconnaît Wally ; seul l'échec ancien connu), combats G.R.I.N. / T.I.T.A.N., ETO / E.N.O.S., Mittens / Sassy Cat sans erreur JS.

## 1.152 — Son des cours « Exam de C » sans clé, bots du laboratoire en combat, piques d'E.N.O.S. enregistrées

- **Cours vidéo sans son** : la voix d'ETO des cours n'a jamais été enregistrée d'avance ; elle se génère sur le téléphone avec la clé ElevenLabs du coffre (Réglages → ElevenLabs · voix ETO). Sans clé (ou crédits épuisés), le WebView n'a pas de synthèse vocale : les cours restaient muets. Désormais **voix du système Android en secours** : `SysTts.java` (TextToSpeech, français), pont `ttsState` / `ttsSpeak` / `ttsStop` (`LocalBridge.java`, évènements `end` / `error`), `ENOS.native.tts` (`js/native.js`), `E.academy.sysOk/sysSpeak/sysStop` (`js/m_academy.js`), mode `nat` du lecteur (`static/academy/cours.js` : ETO > téléphone > navigateur > sous-titres ; aussi pour une scène d'ETO qui n'a pas pu être générée). La liste des cours dit quelle voix est utilisée. Manifeste : requête `TTS_SERVICE` (Android 11+).
- **Combats de bots** : G.R.I.N., T.I.T.A.N., E.C.H.O., V.O.I.D. et T.I.K. apparaissent dans le choix des combattants quand le laboratoire est allumé. Rappel : Menu → Application → Espace CEO → « Laboratoire des bots » → « Afficher les bots en test » ; ils sont alors dans Défis, section « Laboratoire · bots en test ».
- **Les 8 piques d'E.N.O.S. sur le fou rire de G.R.I.N.** (`roast_grin`) enregistrées en ENOS3 (Eleven v4), relues par transcription : 8/8.
- Vérifié : `t_cours.py` (nouveaux contrôles : sans clé, la voix du téléphone lit chaque scène dans l'ordre, aucun appel ElevenLabs, pause et reprise), `t_house_bots.py` (combat : bots du labo), `t_persona`, `t_defis`, `t_awake2`, `t_botchat` (seul l'échec ancien connu), tests Node (`prime_winrate` est aléatoire : un échec isolé, repassé ensuite). **Non vérifié** : la voix Android sur un vrai téléphone (dépend du moteur de synthèse installé, en général Google).

## 1.153 — Cours « Exam de C » : voix d'ETO enregistrée et schémas animés ; voix d'E.C.H.O. et de Mittens

- **Voix d'ETO préenregistrée** pour les 15 cours (67 scènes, 20 356 caractères ElevenLabs, voix « ETO », Eleven v4, français), comprise dans l'application : ni clé, ni réseau, ni attente. Outil `android/tools/gen_cours_voice.py` (`--dry`, `--check` = relecture par transcription, `--only <clé> --force`) ; fichiers `static/academy/voice/<clé>.js` (mp3 64 kb/s en base64, chargés à la demande : `fetch` interdit par la CSP) et `voice/index.js` (texte dit → clé), copiés par `sync_academy.py`. Relecture : 65/67 à 100 %, les 2 autres sont bien dites (la transcription écrit « 47 » et « $@ » au lieu des mots). Ordre des voix : enregistrée > générée sur le téléphone > voix d'Android > sous-titres.
- **Schémas animés synchronisés sur la voix** (`static/academy/cours_fig.js`, données `cours_figs.js`) dans les 67 scènes : cases mémoire et flèches de pointeurs (adresse, `*p`, échange), tableaux avec indices qui avancent, échanges et zones (strlen, strcpy, strcmp, tris, dichotomie, memmove), maillons et `head` (empiler, dépiler, parcourir, file), arbres (hauteur, insertion, recherche, ordre de libération), rangées de bits (masques, rotation), tables pas à pas (atoi, itoa, Fibonacci, puissance rapide, PGCD, fold), étapes fléchées, pile d'appels récursifs, cartes ✗ / ✓. Chaque élément apparaît quand ETO prononce le mot choisi ; flèches sur les lignes de code (sous la ligne si elle est trop longue pour le téléphone) ; points clés avec symboles (⚠ piège, ✗ interdit, 1. 2. 3. étapes) qui arrivent au fil de la voix ; la scène défile seule pour garder visible ce qui apparaît.
- **E.C.H.O.** (essai 1, voix masculine, 26 répliques) et **Mittens** (essai 1, voix sombre, 79 phrases) enregistrés en Eleven v4 et relus par transcription (2 phrases de Mittens refaites : « 1 Elo », « Brillant »).
- Vérifié : `t_cours.py` (voix enregistrée pour toutes les scènes et jouée sans appel ElevenLabs, un schéma par scène, chaque mot repère présent dans le texte dit, construction progressive), `t_persona`, `t_house_bots`, `t_defis`, `t_hub`, `t_botchat` (seul l'échec ancien connu). **Non vérifié** : l'écoute réelle sur le téléphone.

## 1.154 — G.R.I.N., T.I.T.A.N. et E.C.H.O. sortent du laboratoire

- À la demande du propriétaire, les trois bots du roster sont **publics** : nouvelle section **« Roster »** dans les Défis, juste après « Bots E.N.O.S. » (sans rien cocher dans l'Espace CEO), et proposés dans **Combat de bots** sans la mention « (labo) ». La fiche ne dit plus « Bot en test ». Aucun Elo affiché sur leurs tuiles (seul G.R.I.N. est mesuré, ≈ 2965).
- Le laboratoire (`bots.lab`) ne garde que V.O.I.D. et T.I.K. (et A.P.E.X. / O.M.N.I. dans les Variantes).
- Vérifié : `t_persona` (section Roster publique, 154 tuiles, laboratoire = V.O.I.D. / T.I.K.), `t_house_bots`, `t_hub`, `t_defis`, `t_cours`.

## 1.162 — PC : édition Friends complète, réseau Friends, clés en un clic, vérificateur
Version PC (aucun changement de l'application mobile).
- **Profil / édition Friends = tout sauf l'administratif et Terna** (souhait du propriétaire : ses amis sont de confiance). Nouvelle capacité `terna`
  (`nasko_roles.py`) : projets Godot, tests F6, environnement, synchro du projet, colis / entrepôt, site, assistant, Hub équipe, chat des développeurs ;
  `ADMIN_CAPS = receipts + apimon + terna`, `FRIENDS_CAPS = tout le reste`. Édition Friends (`release_editions.py`) : seuls `receipts`, `apimon`, `terna`
  exclus. Interface : classe `staff-only` (CEO + Dev) sur les modules Terna ; `dev-ok` est désormais visible par les amis.
- **Réseau Friends** (`nasko_friends.py`, `static/friends.js`, `static/friends.css`, routes `/api/friends/*`) : l'E.N.O.S. du propriétaire relié à
  ceux de ses amis par un relais ntfy (https://ntfy.sh par défaut, réglable), sujet = empreinte d'un secret de 32 octets, messages chiffrés
  AES-256-GCM. Chat de groupe et privé, présence, échecs face à face (« vs ») ou ensemble contre un bot (« team », coups alternés, bot calculé par le
  PC qui a lancé la partie), validation de chaque coup par python-chess sur chaque PC, annulation locale si l'envoi échoue. Le build Friends embarque
  le code d'invitation du réseau du propriétaire (`friends_invite.json`, lu dans `data/friends_net.json`) : les amis sont reliés au premier lancement.
- **Chercheur de clé** (`nasko_keys.py`, `static/keys.js`) : sous chaque case de clé (assistant d'installation et Réglages → CLÉS API), bouton
  « OBTENIR MA CLÉ » qui ouvre la page officielle (Groq, ElevenLabs, Google Cloud) ; l'utilisateur crée et colle sa clé, testée avant enregistrement.
- **Vérificateur** (`nasko_checkup.py`, Réglages → VÉRIFICATION, bouton VÉRIFICATEUR du menu) : clés testées pour de vrai, MSYS2 / gcc / exercices de la
  Piscine, Python / bash / Node / Java / VS Code, Stockfish, ffmpeg, WebView2, son, disque, réseau Friends ; réparations en un clic par liste fermée
  (winget, pacman MSYS2, téléchargement de Stockfish).
- Corrections : la visite guidée ne s'ouvre plus par-dessus l'assistant d'installation au premier lancement ; Setup Animation, CinePulse et Abonnements
  n'avaient aucune capacité (refusés à Friends) ; `/api/crash/log` refusé à Friends ; au démarrage d'un profil Friends, le refus de `/api/projects`
  interrompait le chargement (réseau, fichiers) et des appels Terna partaient toutes les 5 s pour rien.
- **Démarrage du serveur** : `CryptoMiddleware` lisait `scope["path"]` sur le message « lifespan » (KeyError) → uvicorn coupait le lifespan
  (« ASGI 'lifespan' protocol appears unsupported ») et AUCUNE tâche `@app.on_event("startup")` ne tournait (réseau Friends, démarrages
  automatiques LoL / coach / entraînement, relais de mise à jour, réouverture du canal de chat). Corrigé + test `Startup` dans `tests/test_friends.py`.
- **ffmpeg 8+** (supprime `-filter_complex_script`) : mixage audio de Chess Edit et exports longs de CinePulse en échec → `-/filter_complex`
  quand ffmpeg ≥ 7 (`filter_script_opt`). CinePulse : une image (PNG / JPEG) n'est plus classée « vidéo » quand ffprobe est installé ;
  annuler un export pendant le démarrage d'ffmpeg l'arrête vraiment.
- **ENOS Eye** (`godot_eye`) moins gourmand pour le GPU (gels « LiveKernelEvent 141 » observés chez le propriétaire avec la fenêtre transparente) :
  60 images/s seulement quand quelque chose bouge, 30 au repos ; 3D calculée à 2× la taille affichée (420 px au lieu de 512) ; plus aucun rendu
  3D quand l'œil est caché (persona ETO).
- Tests : `tests/test_friends.py` (nouveau), `tests/test_roles.py`, `tests/test_editions.py`.

## 1.161 — Les bots ne parlent plus l'un sur l'autre

- Signalé par le propriétaire (enregistrement d'écran, E.N.O.S. contre G.R.I.N.) : « Ils écrasent leurs propres paroles ». Cause : dès les premiers coups, un « temps mort » de rivalité partait PENDANT la rencontre d'ouverture (le délai de 12 demi-coups se comptait depuis un point de départ fictif à −99, donc toujours atteint), et rien ne mettait les voix en file : la rencontre et l'échange étaient dits en même temps.
- **File unique** dans `js/meet_voice.js` : deux répliques de rencontre ou de rivalité ne sont jamais dites ensemble (la seconde attend la fin de la première) ; `E.meetVoice.busy()`. Chaque voix attend aussi la fin des autres (5 s au plus) : réplique ordinaire d'E.N.O.S. / ETO (`bot_chat.js`), du roster (`persona_talk.js`), de rencontre.
- **La rencontre occupe la scène** (`g.rivalBusy` posé par `m_defis.js` jusqu'à sa dernière réplique, voix ou texte) : ni rivalité ni réplique du roster par-dessus ; `E.botRivals.play` refuse de démarrer tant qu'une scène est en cours.
- **Temps morts** : pas avant le 12e demi-coup de la partie.
- Test `t_voice_overlap.py` (vrai combat E.N.O.S. contre G.R.I.N., temps morts forcés : jamais deux voix en même temps ; il échoue sur la 1.160 : 2 voix simultanées, 3 temps morts en 8 coups). `t_rivals`, `t_combat_talk`, `t_meet_voice`, `t_arena`, `t_persona`, `t_duo` passent.

## 1.160 — La rivalité G.R.I.N. / E.N.O.S. à l'oral

- « Go eleven labs » (accord du propriétaire, sans attendre le renouvellement) : les 31 échanges de rivalité et les 2 nouvelles rencontres E.N.O.S. / G.R.I.N. sont enregistrés (`python android/tools/gen_meet_voice.py`) : 69 morceaux + 3 reprises, voix ENOS3 et G.R.I.N. (effet robot), −16 LUFS → `audio/voice/meet/`, index `js/meet_voice_index.js` (138 répliques dites). Jeu écrit réplique par réplique (`LINE`) : G.R.I.N. éclate de rire quand E.N.O.S. trébuche et devient froid quand c'est lui qui perd ; E.N.O.S. méprisant, moqueur, glacial en défaite.
- Relu par transcription (`--check`) : 3 reprises (« Profite » dit deux fois, « Ah » doublé, nom d'E.N.O.S. couvert par le rire) ; restent des homophones (« Notez », « Nul », « Matt ») et le « É » d'E.N.O.S. un peu mangé par l'effet robot de G.R.I.N.
- ElevenLabs : 11 968 → 9 206 caractères (2 762 décomptés pour ≈ 5 170 envoyés) ; renouvellement le 25 décembre 2026.
- En combat, chaque échange est dit, chacun attend la fin de l'autre, musique baissée (lecteur `js/bot_rivals.js` + `js/meet_voice.js`). Tests `t_rivals.py` (tous les échanges ont leur voix), `t_meet_voice.py` (145 morceaux), `t_combat_talk.py`.

## 1.159 — Rivalité G.R.I.N. / E.N.O.S. : ils se chambrent en combat

- Demande du propriétaire : des répliques UNIQUES entre deux bots, qui se « rage-bait » l'un l'autre (satire de leur façon de parler), en commençant par G.R.I.N. et E.N.O.S. (« fais-toi plaisir »).
- **`js/bot_rivals.js`** (`E.botRivals`) : échanges écrits pour un duo, par fait de la partie, vus du bot du roster : sacrifice, piège réussi / déjoué, gaffe de l'un ou de l'autre, coup brillant de l'un ou de l'autre, renversement, finale, fin (victoire, défaite, nulle) et « temps morts » (piques sur leurs personnages, 3 au plus par partie). 31 échanges, tirés sans remise (`rivals.bags`). Chaque échange reste vrai pour le fait ; aucun chiffre non mesuré, aucune référence religieuse ou occulte (vérifié par le test).
- **Branchement** (`js/persona_play.js`) : en combat contre son rival, un fait qui a son échange le joue À LA PLACE de la réplique ordinaire ; un seul par demi-coup (le plus prioritaire), au moins 6 demi-coups entre deux (sauf la fin), rien ne coupe un échange en cours, finale / mat / blocus une seule fois par partie. Chacun parle dans sa bulle, le bavardage ordinaire se tait pendant l'échange.
- **Rencontre d'ouverture** : 2 nouvelles variantes E.N.O.S. / G.R.I.N. dans `PAIRS` (`js/bot_meet.js`).
- **Voix** : rien d'enregistré pour l'instant (le propriétaire attend le renouvellement ElevenLabs du 25 décembre 2026 à 13 h 23 UTC ; 11 968 caractères restants) : les nouveaux échanges et les 2 nouvelles rencontres sont en TEXTE ; les rencontres déjà enregistrées restent dites. `gen_meet_voice.py` inclut maintenant les rivalités : `--dry` = 69 morceaux, ≈ 4 780 caractères envoyés (la dernière fois, environ la moitié a été décomptée).
- Vérifié en vraie partie (E.N.O.S. contre G.R.I.N., 50 coups : temps morts, finale, répliques ordinaires d'E.N.O.S. entre les deux). Test `t_rivals.py` ; `t_combat_talk` passe sur ETO contre G.R.I.N. (répliques ordinaires) ; `t_meet_voice` accepte les variantes pas encore enregistrées ; `t_persona`, `t_arena`, `t_defis`, `t_house_bots`, `t_botchat` (seul l'échec ancien connu), tests node.

## 1.158 — En combat, G.R.I.N. (et le roster) parle après la rencontre

- Signalé par le propriétaire : E.N.O.S. contre G.R.I.N., après l'introduction, seul E.N.O.S. parlait. Cause : les dialogues du roster (G.R.I.N., T.I.T.A.N., E.C.H.O.) n'étaient branchés que face à un joueur (`st.human` dans `js/persona_play.js`) ; en combat de bots, tout était coupé après la rencontre.
- **Combat de bots** (`st.combat`) : ils réagissent aux coups de l'autre bot comme face à toi (« tu » = l'adversaire) : sacrifices, mats annoncés, pièges, gaffes, brillants, renversements, promotions, finale, signatures. Rien de ton historique : E.C.H.O. ne cite ni ton répertoire, ni son niveau calculé sur toi, ni ta finale faible. Fin : son dernier mot (E.C.H.O. vainqueur se tait : « je reviendrai mieux informé » serait faux contre un bot), **sans toucher à tes statistiques** ni enregistrer « sa combinaison ».
- Sa bulle est rattachée dès le premier coup (en combat, la rencontre remplace l'accueil qui la rattachait).
- **Deux voix ne se chevauchent plus** : une réplique du roster attend la fin de la voix de l'autre bot (E.N.O.S., ETO, Mittens… ou un autre bot du roster), et inversement (5 s au plus) : `E.botChat.voiceBusy`, `E.personaVoice.busy`.
- « détectée, G.R.I.N.. » : un nom en sigle en fin de phrase garde un seul point (`fmt` de `js/bot_chat.js`).
- Vérifié en vraie partie (E.N.O.S. contre G.R.I.N., 46 coups : signatures « pièce laissée en prise », « retraite », coup brillant d'E.N.O.S. commenté). Test `t_combat_talk.py` ; `t_persona`, `t_meet_voice`, `t_arena`, `t_defis`, `t_house_bots`, `t_duo`, `t_streamers`, `t_botchat` (seul l'échec ancien connu), tests node.

## 1.157 — Combat de bots : on choisit l'arène

- Demande du propriétaire : quand deux bots qui ont chacun leur arène (E.N.O.S., ETO, G.R.I.N.) se battent, on ne savait pas laquelle prendre — en fait, aucun combat de bots n'avait d'arène (thème et musique n'existaient que face à un joueur).
- **Feuille « Combat de bots » : choix « Arène »** (`ARENAS`, `arenaOf` dans `js/m_defis.js`) : Automatique (celle des Blancs, sinon celle des Noirs), Arène E.N.O.S. (HUD rouge + son thème), Arène ETO (ciel blanc et azur + son thème), Arène G.R.I.N. (sa musique de cirque), Sans arène. Une ligne sous le choix dit l'arène retenue et prévient quand les deux combattants ont la leur. Choix mémorisé (`defi.arena`).
- L'arène s'applique même si son propriétaire ne joue pas (ex. Nasko contre Lelex dans l'arène de G.R.I.N.). En spectateur, l'arène ETO n'affiche pas la « pensée d'ETO » sur un autre bot (`etoMode(on, arena)`). Musique baissée pendant les répliques et rencontres à l'oral, comme en partie.
- Face à un joueur, rien ne change : l'arène est celle de l'adversaire.
- Test `t_arena.py` (choix et annonce, 8 combinaisons, mémorisation, partie contre E.N.O.S. inchangée) ; `t_meet_voice`, `t_persona`, `t_defis`, `t_house_bots`, `t_botchat` (seul l'échec ancien connu).

## 1.156 — Les rencontres entre bots à voix se disent à l'oral

- Demande du propriétaire : « les interactions entre 2 bots qui ont une voix ElevenLabs doivent être à l'oral ». Bots concernés : E.N.O.S. (ENOS3), ETO, G.R.I.N., T.I.T.A.N., E.C.H.O., Mittens, Vinymo & Nasko (leurs deux voix clonées : chaque « Nasko : … — Vinymo : … » est découpé, chacun dit son morceau).
- **Les 21 rencontres possibles entre ces 7 bots sont écrites** (`PAIRS` de `js/bot_meet.js` : 9 nouvelles — E.N.O.S., ETO, G.R.I.N., T.I.T.A.N., E.C.H.O., Mittens face à Vinymo & Nasko, et G.R.I.N. / T.I.T.A.N. / E.C.H.O. face à Mittens), plus les 7 « miroirs » (un bot contre lui-même, `REG.mirror` / `r_mirror`). Phrases fixes, donc enregistrables ; les vraies personnes restent neutres.
- **Enregistrement** : `python android/tools/gen_meet_voice.py --dry` puis sans `--dry` (accord du propriétaire) : 76 morceaux, ≈ 4 970 caractères envoyés (dont une reprise de 8 morceaux), 2 443 réellement décomptés (reste 11 968 au 6 décembre 2026), eleven_v4 avec jeu entre crochets, effets de voix du roster (robot de G.R.I.N., métal de T.I.T.A.N., reflet d'E.C.H.O.), −16 LUFS, mono 64 kb/s → `audio/voice/meet/<nom>.js` + index `js/meet_voice_index.js` (« bot|réplique affichée » → morceaux). Relu par transcription (`--check`) : « oe » était lu « euh / ouf » → la voix dit « ouais » (l'écran garde « oe ») ; le reste = homophones (« Essai », « Vinimo »).
- **Lecture** (`js/meet_voice.js`, `E.meetVoice`) : dans l'accueil des combats (`m_defis.js`), si TOUTES les répliques de la scène sont enregistrées et la voix des bots activée, chacune s'affiche puis est dite, et la suivante attend la fin de la précédente ; musique baissée pendant l'échange (`E.musicDuck`), bavardage coupé (`E.botChat.hush`) ; scène coupée en quittant la partie (`unmountAll`). Sinon (un bot sans voix) : texte seul comme avant.
- Test `t_meet_voice.py` (196 scènes dites, fichiers décodés, ordre et attente dans un vrai combat, musique, texte seul sans voix, arrêt en quittant) ; `t_persona`, `t_duo`, `t_defis`, `t_botchat` (seul l'échec ancien connu), `bot_meet.test.js`.

## 1.155 — La musique de G.R.I.N. ne couvre plus sa voix

- Cause : les voix du roster étaient enregistrées bien trop bas (G.R.I.N. et T.I.T.A.N. ≈ −32 LUFS, E.C.H.O. ≈ −26, Mittens ≈ −20) face à la musique de cirque (−14 LUFS, jouée à 50 %).
- **Voix normalisées à −16 LUFS** (crête vraie −1,5 dB, loudnorm en deux passes, sans pompage) : G.R.I.N. 51, T.I.T.A.N. 23, E.C.H.O. 26, Mittens 79. Traitement local, **aucun appel ElevenLabs**. Outil : `python android/tools/gen_persona_voice.py --norm <bot>` ; toute nouvelle réplique est normalisée à l'enregistrement.
- **Musique de G.R.I.N. à 22 %** (au lieu de 50 %) et **effacement automatique** (à 30 % de son niveau) pendant que G.R.I.N. ou E.N.O.S. parlent, puis retour en douceur (`E.musicDuck` dans `m_defis.js`, branché dans `persona_voice.js` et `enos_peek.js`). La coupure nette pendant sa colère est conservée.
- Vérifié : `t_persona` (musique à 0,22, effacée à 0,07, revenue à 0,22 ; colère = 0), `t_house_bots`, `t_botchat` (seul l'échec ancien connu). Sonie mesurée après traitement : −16 à −17 LUFS.

## 1.163 — ETO compagnon des parties : bilan, gaffes et thème néon

- Nouveau réglage **« Compagnon des parties »** (`chess.host` : `enos` par défaut ou `eto`), dans Réglages → « Compagnon des parties · bilan et gaffes » et dans la feuille de lancement des Défis (« Compagnon (bilan, gaffes) »). Avec ETO :
  - c'est **lui qui donne le bilan** (portrait, bulle et couleurs néon cyan / bleu : `.gr-ov.eto`), avec **ses** phrases : `js/eto_review_lines.js` (mêmes catégories que `review_lines.js` sauf `roast_grin` ; ton du professeur : il constate, explique le pourquoi, donne la méthode, jamais humiliant ni « zen ») ;
  - c'est **lui qui vient voir les gaffes** pendant la partie (`#enos-peek.eto`, case regardée en cyan), à la place d'E.N.O.S. ; il ne vient pas voir une partie qu'il joue lui-même ; la scène avec G.R.I.N. reste à E.N.O.S. ;
  - la prise de conscience (`aw_*`, `rl_*`, `fx_*`) et l'absence de 10 minutes restent à E.N.O.S. ; pas de voix en direct pour ETO (phrases enregistrées seulement).
- **Thème ETO néon** (`html.etotheme.etoneon`, `css/enos_theme.css`) : noir profond, néons cyan et bleu, grille de néon en perspective (défilement par transformation, sans repeint), **plateau noir et bleu**. Réglage `eto.skin` (`neon` par défaut, `ciel` = l'ancien thème blanc et azur). Avec `eto.hostTheme` (coché par défaut), le thème habille toutes les parties du joueur quand ETO est le compagnon (sauf contre E.N.O.S. / G.R.I.N., qui gardent le leur ; ETO Coach garde le ciel). La hauteur réservée à la « pensée d'ETO » n'est comptée que quand elle est affichée (`play_feel.css`).
- Code : `E.enosVoice.host()` / `hostName()` (`js/enos_peek.js`) choisit le répertoire, la voix (`E.botVoice` « eto ») et le sac sans répétition (`review.bags_eto`).
- Voix : `python android/tools/gen_enos_voice.py --eto-review --dry` (nouveau mode, sans Node : ajoute les phrases à `js/voice_eto_index.js` sans rien retirer ; `--keep N` refuse toute génération qui laisserait moins de N caractères sur l'abonnement). 45 phrases, dont 12 déjà enregistrées (répliques d'ETO reprises mot pour mot) ; 33 à générer ≈ 2 716 caractères.
- Test : `android/tests/t_eto_host.py` (`MOBILE_FILE=1` pour l'ouvrir en file:// quand Chromium n'atteint pas le serveur local ; `ETO_VOICE_DONE=1` exige toutes les voix).

## 1.164 — OST « Lethe » qui suit l'intensité de la partie ; brillant cyan HDR

- **OST activable** (`js/chess_ost.js`, `E.chessOst`) : l'album « Lethe » fourni par le propriétaire, découpé en **8 pistes** (`audio/ost/lethe_1..8.mp3`, 21 Mo). Chaque piste est divisée en sections mesurées (énergie RMS + flux spectral par fenêtres de 5 s) et classées **1 calme / 2 tension / 3 climax**. La partie a une « chaleur » : échecs, prises, mats, coups brillants / grands coups / gaffes / ratés, gros écarts d'évaluation, mat annoncé ; elle retombe à chaque coup calme. La musique change de section en fondu (1,2 s vers le climax, 2,6 s sinon), reste au moins 10 s sur une section (2,5 s pour monter au climax), enchaîne les pistes sans répétition, baisse quand un bot parle (`E.musicDuck`) et se met en pause quand l'application passe en arrière-plan.
- Réglage `chess.ost` (activé par défaut) : Réglages (« OST de partie ») et feuille de lancement des Défis. Les thèmes qui ont leur musique (E.N.O.S., ETO, G.R.I.N.) gardent la leur ; l'OST joue sur les autres parties. **Combats de bots** : nouvelle arène « Arène classique · OST « Lethe » » (`ARENAS`, `defi.arena = "ost"`).
- **Coup brillant retravaillé** (`B.brilliantFx` dans `js/board.js`, `css/chess.css`, `css/badges.css`) : plus aucun trait blanc ; couleur **cyan** (`#00e8ff`, display-p3 quand l'écran le permet) avec un halo HDR plus fort ; la lumière passe **sous les pièces** (calque `.cb-tr`) : la pièce et l'étiquette « Brillant ! » (au-dessus de la case) restent lisibles ; sur les autres cases, la vague n'éclaire que le **centre** (lueur ronde) et **fait trembler les pièces** qu'elle touche (plus fort sur les cases visées). Badge brillant teinté cyan (`.hdr-badge.b-cyan`).
- Tests : `android/tests/t_ost.py` (sections, décodage des 8 pistes, calme → climax → retombée, atténuation, arrêt en sortie, réglage coupé, priorité des thèmes, arène OST), `t_chess_tools.py` (lumière sous les pièces, aucun blanc, tremblement), `t_arena.py`.
- Musique à usage personnel : à remplacer avant toute diffusion publique.

## 1.171 — Skins de l'échiquier : E.N.O.S. Carmin, GLORIUS, ETO Glacier, Signature

- **Réglages › Échiquier · pièces et plateau** : 5 choix avec aperçu (Classique = jeu d'origine, E.N.O.S. Carmin, GLORIUS, ETO Glacier, Signature), appliqué tout de suite, y compris aux pièces déjà posées (`chess.skin`, « classic » par défaut).
- **Pièces** : collection DualPulse livrée par le propriétaire (48 pièces plates originales, 512 px, aucune croix sur les rois), vérifiées par `skin_kit.py verifier` (hauteurs et ligne de base identiques au jeu d'origine : rien ne bouge en changeant de skin), copiées en WebP 256 px dans `img/skins/<id>/` (464 Ko pour les 4). Originaux 512 px, couleurs, cases SVG et plateaux illustrés gardés dans `android/art/skins/`.
- **Cases** : variables `--sq-l` / `--sq-d` posées sur `<html>` par `js/skins.js` (`E.skins` : `LIST`, `cur`, `path`, `of`, `apply`), lues par `css/chess.css` et `css/obsidian.css` (coordonnées et échec suivent). Les thèmes de partie (E.N.O.S., ETO, GLORIUS, arènes) gardent leur propre plateau.
- Branché : plateau commun `js/board.js` (Défis, leçons, problèmes, Coach, analyse…), conseiller, Gambling, Variantes. Restent au jeu d'origine : pièces spéciales des Variantes, 4 joueurs, vues dessinées sur canvas (Chess Edit, 5D, brouillard, cortex) et la version PC (pas encore de choix du skin).
- **Plateaux illustrés avec bordures** (livrés aussi) : pas intégrés. Images de 768 × 512 découpées automatiquement (bandes de 11 à 28 px en haut et en bas, panneaux latéraux de 145 px pensés pour un écran paysage), quadrillage dessiné qui ne tombe pas sur les vraies cases, et plateau bord à bord sur téléphone : il faudrait des cadres HD dessinés pour un plateau carré.
- `skin_kit.py integrer DOSSIER ID` : vérifie puis copie un nouveau skin dans l'application (reste à ajouter sa ligne dans `LIST`).
- Test `android/tests/t_skins.py` (origine par défaut, 48 images chargées, Réglages, changement à chaud, cases, nouveau rendu, pièces spéciales, retour, rechargement).

## 1.170 — Retour à l'ancien style ; kit des skins de pièces et de plateaux

- **Prototype « sérigraphie » retiré** (1.169) : le propriétaire préfère l'ancien style. `js/ui2.js`, `css/ui2.css`, la police Anton, les illustrations `img/art/` et le réglage « Nouveau design » sont supprimés ; `index.html`, `js/hub.js` et `js/settings.js` reviennent à leur état de la 1.168. Tout reste dans l'historique git (commit e927c8a) si on veut en reprendre une partie.
- **Kit des skins** `android/tools/skin_kit.py` (+ textes `android/tools/skin_brief/`) : objectif, créer l'identité d'E.N.O.S. aux échecs (pièces plates ORIGINALES, même taille que le jeu actuel) puis d'autres skins.
  - `brief SORTIE.zip` : dossier à transmettre (cahier des charges en français, prompts ChatGPT, gabarits des tailles / de la planche / du plateau avec surbrillances, `skin_modele.json`, exemple factice, l'outil lui-même).
  - `decouper PLANCHE.png DOSSIER --couleur w|b [--pieces kqrbnp|egms]` : planche de 6 pièces sur fond magenta (ou transparent) -> 6 PNG 512 × 512 transparents, chaque pièce remise à la hauteur et sur la ligne de base de référence (mesurées sur `img/chess/*.png` : roi 87,5 %, dame 85 %, fou 81 %, cavalier 79,5 %, tour 74 %, pion 66 % ; base à 95,7 %), bords sans liseré rose.
  - `verifier DOSSIER` (noms, carré, transparence, hauteurs, ligne de base, paires blanc / noir, couleurs et contrastes de `skin.json`) et `apercu DOSSIER` (position de départ, dernier coup, sélection, cibles).
  - Règles du cahier des charges : dessin original (style plat comparable aux grands sites, sans copier ni décalquer), pas de croix sur le roi, pas de texte, lisible à 40 px. Intégration dans l'application (choix du skin, `img/skins/<id>/`) à faire quand les premiers jeux reviennent.

## 1.169 — Prototype du nouveau design « sérigraphie » (accueil, Modules, pages de catégorie)

- **Réglages › Profil › Nouveau design (prototype)** (réglage `ui.v2`, coupé par défaut ; l'application redémarre) : direction voulue après l'audit « est-ce que ça fait IA ? ». Trois encres seulement (papier noir `#0C0B0A`, crème `#EDE6DA`, rouge E.N.O.S. `#E0102F` rare), titres en **Anton** (police libre OFL, `fonts/anton.woff2`), **aucun halo, aucun dégradé décoratif, aucune lueur** : surfaces plates, filets fins, hiérarchie par la taille et le vide.
- **Illustrations imprimées** `img/art/*.webp` (œil, E.N.O.S., cavalier, manette, pellicule, nuage, outils) : générées avec ChatGPT par le propriétaire à partir des prompts « sérigraphie », puis ramenées EXACTEMENT aux trois encres (sans tramage ajouté) et recadrées en 1200 × 800.
- **Accueil** : grand affichage « Bonjour, <prénom>. » sur l'œil, une phrase fixe d'E.N.O.S. par jour (sèche, sans référence religieuse), carte **Reprendre** (dernier module ouvert, sinon « Défier E.N.O.S. »), E.N.O.S. et ETO en deux cartes ; les cartes d'agenda vides disparaissent au profit d'une seule invitation « Relie ton emploi du temps ».
- **Modules** : titre « Modules », recherche plate, récents en étiquettes ; Échecs, Jeux et Clip Edit en **affiches illustrées** avec une phrase chacune ; les six autres catégories en liste (vignette, nom, phrase). Plus de compteur « N modules » ni de liste à deux-points.
- **Page de catégorie** : bannière illustrée, sections titrées en Anton, tuiles plates en grille de 3 (étiquette Pro / PC). La page Échecs garde sa scène 3D pour l'instant.
- Code : `css/ui2.css` (tout sous `html.ui2`), `js/ui2.js` (`E.ui2` : `on`, `ART`, `PITCH`, `home`, `set`), `renderRootV2` / `renderPageV2` dans `js/hub.js`. Les illustrations passent par des adresses ABSOLUES : une `url()` relative dans une variable CSS se résout par rapport à la feuille qui l'utilise (`css/`), pas à la page. Le reste de l'application garde l'ancien style.
- Test `android/tests/t_ui2.py` (rien ne change sans le réglage ; accueil, affiches, illustrations chargées, recherche, page Jeux, page Échecs d'origine, lancement d'un module).

## 1.168 — Installer la nouvelle APK depuis l'application (fini de chercher sur GitHub)

- **Réglages › Mise à jour › INSTALLER LA DERNIÈRE APK** (aussi par Outils › Mise à jour) : l'application lit la pré-version publiée par la CI (`mobile-test` pour Eto TEST, `mobile-latest` pour l'application signée), compare son **commit** à celui de l'APK installée (`assets/build_info.txt` ; la CI ajoute désormais `commit`, `branch` et `built` à `version.json`) et affiche « Nouvelle APK 1.x disponible (taille, date) ». Un toucher : téléchargement avec barre de progression (continue Réglages fermés), **PAUSE / reprise** (en-tête `Range`, morceau gardé tant que l'empreinte est la même), vérification du **SHA-256**, place libre contrôlée, puis installation par `PackageInstaller` : Android demande seulement la confirmation, les données restent. Vérifié aussi au lancement (au plus toutes les 3 h) : message « Nouvelle APK 1.x : Réglages › INSTALLER ». Code : `ApkUpdate.java` (+ `LocalBridge.apkCheck / apkInstall / apkCancel`), `N.apk` dans `js/native.js`, interface dans `js/settings.js`.
- **APK plus ancienne que la 1.168** (sans ce code Java) : la mise à jour web apporte le même bouton, qui ouvre le **lien direct du fichier** (`https://github.com/nassime-mnj/Enos/releases/download/mobile-test/ENOS-test.apk`) dans le navigateur : téléchargement, puis toucher la notification pour installer. À faire une seule fois ; ensuite tout passe par le bouton.
- Sécurité : Android refuse toute APK qui n'a pas la même signature que l'application installée. Si une très ancienne « Eto TEST » (clé jetable) refuse la mise à jour, le message l'explique : la désinstaller une fois.
- Test `android/tests/t_apk_update.py` (faux pont natif : annonce, progression, pause, reprise après fermeture des Réglages, erreur, déjà à jour, APK introuvable, repli navigateur).

## 1.167 — Identité visuelle des outils PC ; partie PC sur trois colonnes ; bannière « MAT EN n » de GLORIUS

- **Partie des Défis sur PC (Arène)** : la grille commune faisait partager une ligne au nom du bot et à son portrait (600 px) : grand cadre vide au-dessus du plateau, plateau sous l'écran. Désormais trois colonnes INDÉPENDANTES (`static/learn/arena.js` les regroupe : portrait + coups / plateau / second bot + journal), colonnes latérales collantes, plateau dimensionné sur la hauteur de l'écran (`--bw`), en-tête du module masqué pendant la partie, requêtes de conteneur (deux colonnes sous 1080 px de large, une sous 760). Vérifié à 1024, 1280, 1400 et 1920 px.
- **GLORIUS, « MAT EN n »** : la bannière se calait à 38 % de la carte entière (hors de l'écran sur PC) ; elle se centre maintenant sur le plateau visible. Nouvelle animation : trait d'or qui s'ouvre en bande, éclat, lettres qui tombent une à une, lauriers qui poussent (tige dessinée, feuilles en cascade), reflet qui balaie, bande qui respire ; sortie : lettres qui s'envolent en braises, bande refermée en un trait. Chiffres alignés (le « 3 » descendait sous la ligne avec la police de secours).
- **Identité des outils (PC)** : `static/toolart.js` + `toolart.css`. Chaque fenêtre d'outil reçoit une illustration originale dans SA couleur (`static/apps/<art>.webp`), un en-tête animé (illustration qui dérive, reflet, particules, catégorie + nom + accroche, boutons posés dessus en verre dépoli) et une animation d'ouverture plein cadre à la première ouverture de la session (un clic la passe ; mouvements réduits respectés ; `localStorage.enos_toolart = "off"` coupe tout). Une illustration absente = page inchangée. Illustrations générées avec ChatGPT dans un même style (rouge E.N.O.S.), recolorées par `android/tools/tool_art.py <png> <clé> [#couleur]`. Test `tests/test_static_files.py` (chaque outil a sa fenêtre et son illustration).
- **Code Academy** : il n'avait pas d'entrée dans `META` (`static/home.js`) : icône générique et rangé dans SYSTÈME ; désormais icône code et catégorie ÉCOLE. Accueil avec bannière illustrée (vert de l'Academy) et animation d'ouverture (logo `</>`, nom lettre par lettre) une fois par session (`static/academy/img/academy_hero.webp`, copiée vers le téléphone par `sync_academy.py`).
- Colonne des modules (PC) : ses éléments ne s'écrasent plus sur les écrans bas (le bouton MISE À JOUR tombait à 22 px).

## 1.166 — Sons de la version PC ; GLORIUS garde son mystère

- **PC : les sons et musiques de la page échecs étaient muets** (GLORIUS : entrée, mat forcé, mat, « Thermopylae » ; OST « Lethe » ; musique de G.R.I.N.) : la route `/static/learn/` de `nasko_server.py` n'acceptait pas les `.mp3` (`_LEARN_MIME`). Ajouté, avec un test qui vérifie que chaque type de fichier de `static/learn/` est servi (`tests/test_static_files.py`).
- **GLORIUS ne cite plus son moteur** (souhait du propriétaire : garder le personnage) : fiche, note et sous-titre de la liste sans « Stockfish », « moteur » ni « bridage » ; la note dit « Son rang : 3910 » (rang du personnage, toujours pas une mesure : ne pas l'annoncer comme un Elo mesuré). `t_glorius.py` vérifie l'absence de ces mots.

## 1.165 — GLORIUS, le commandant (3910 Elo visés) ; musique et thème visuel au choix avant la partie

- **Nouveau bot GLORIUS** (section « Roster » des Défis, combats de bots, équipes) : commandant d'une armée de la Grèce antique, plus menaçant qu'E.N.O.S. et ETO. Il donne des ordres, il ne se vante pas. Ses répliques sont courtes et sans référence religieuse (`js/persona_bots.js`, 47 répliques). Portrait = l'illustration du casque fournie par le propriétaire (`img/bots/glorius.png`) ; son **œil gauche brûle d'or** (pulsation, éclat en croix) ; « command » = l'œil s'embrase, « wrath » = l'œil vire au rouge-or et le casque s'assombrit ; sons synthétisés : bouclier de bronze frappé, cor de guerre grave.
- **Comment il est plus redoutable** (`P.STYLES.glorius`, `js/persona_engine.js`) :
  - **aucun bridage** : recherche au temps et non à profondeur fixe, avec **2,5 fois le temps d'E.N.O.S.** (4 s par coup sans pendule) ;
  - limite de perte quasi nulle (6 cp en ouverture, 10 au milieu, 0 en finale) ;
  - son arme est la **pression pratique** (`narrow`) : entre des coups de même valeur, il cherche dans chaque position combien de bonnes réponses il reste à l'adversaire (réponses à moins de 70 cp de la meilleure) et prend le coup qui en laisse le moins. Ensuite viennent la restriction, l'attaque du roi et l'initiative ; en avance, il échange. Quand une seule réponse tient et que l'adversaire n'est pas déjà perdu, il le dit : « Un seul coup te garde en vie. Trouve-le. » ;
  - mat : toujours le plus court, vérifié plus profond.
  - 3910 Elo = son rang affiché, **pas une mesure** (même moteur que Stockfish 19, plus de temps, plus de pression) ; la fiche le dit.
- **Thème noir et or** (`css/glorius.css`, `html.glotheme`, `js/glorius.js`) : fond noir, rayons d'or qui tournent lentement, braises qui montent, panneaux à liseré d'or martelé, **frises grecques** (méandres) en haut et en bas de l'écran avec un reflet qui les parcourt, plateau noir et bronze au cadre en frise. Les animations continues sont des transformations (aucun repeint).
- **Entrée en scène** (son d'entrée fourni, 5,3 s) : casque qui surgit, reflet qui le balaie, œil qui s'embrase, bandes de frise, nom « GLORIUS ». Ensuite démarre « Thermopylae » (`audio/glorius/ost.mp3`).
- **Mat forcé trouvé** : son « Quest Completed », bannière « MAT EN n » entre deux branches de laurier, frises qui flamboient, œil en feu. Une fois par partie.
- **Il donne le mat** : la musique se coupe, jingle, onde d'or sur tout le plateau, couronne de laurier qui se dessine autour du casque.
- Ses prises et ses échecs frappent le plateau (`B.goldFx` dans `js/board.js`, sous les pièces) : onde d'or, pièces voisines ébranlées, plateau qui encaisse sur un échec.
- **Musique et thème visuel au choix avant la partie** (feuille de lancement, réglage `defi.theme`), à la place du simple choix de l'OST :
  - Automatique (comme avant) ;
  - Classique · OST « Lethe » ;
  - GLORIUS · noir et or, frises grecques ;
  - E.N.O.S. · HUD rouge ;
  - ETO · néon noir et bleu ;
  - G.R.I.N. · cirque ;
  - Aucun.

  Combats : nouvelle **arène GLORIUS**.
- Rencontres entre bots : GLORIUS a sa ligne (`HOUSE`) et son registre (`REG`) dans `js/bot_meet.js`.
- Pas de voix enregistrée pour l'instant : texte seul.
- Sons et musique fournis par le propriétaire : **usage perso**, à remplacer avant toute diffusion publique.
- Tests : `android/tests/t_glorius.py` (fichiers et sons, fiche, entrée, thème, musique, œil animé, premier coup, effets, moteur : mat le plus court, coups légaux, perte ≤ 10 cp, thèmes imposés, arène, répliques) ; `t_arena.py`, `t_persona.py`, `t_defis.py` mis à jour.

## 1.172 — Plateau dessiné Signature (plateaux V3)

- **Signature reçoit son plateau dessiné** : cases en bois, vagues (seigaiha) et fleur de cerisier en emblème, livrées par ChatGPT selon `android/tools/skin_brief/CAHIER_PLATEAUX_V3.md`. Vérifiées par `skin_kit.py verifier3` : grille 256 exacte, a1 foncée, coins des coordonnées calmes, contrastes avec les pièces 2,01 / 4,00 / 7,15.
- **Intégration** : `img/skins/signature/plateau.webp` (1536 px, 218 Ko) et `embleme.webp` (768 px, opacité 0,10 intégrée) en fond de `.cboard`, SOUS les surbrillances, les coordonnées et les pièces. Les cases deviennent transparentes (`--sq-lt` / `--sq-dt`, posées par `js/skins.js` pour un skin marqué `t: 1`). La texture ne tourne pas avec le plateau : a1 et h8 sont toutes deux foncées, elle reste juste dans les deux sens (vérifié en jouant les Noirs). Les thèmes de partie (ETO néon, GLORIUS), le Gambling et les Variantes « clash » gardent leur propre plateau.
- **Réglages › Échiquier** : nouvel interrupteur « Emblème au centre des plateaux dessinés » (`chess.emblem`, activé par défaut). Couleurs moyennes de Signature mises à jour (#E3CBAA / #875F49).
- **Pas de cadre pour l'instant** : le propriétaire n'aime pas la bordure du haut de Signature. Les cadres mobile et PC livrés sont gardés dans `android/art/skins/signature/v3/`, avec le plateau 2048, l'emblème 1024 et les SVG maîtres.
- **Carmin, GLORIUS et Glacier V3 refusés** (« design IA, pas de vrai dessin sur les cases ») : non intégrés. Le cahier passe en **V3.1** : vrai dessin dans les cases (au moins 4 variantes par couleur, générées en 1024 puis réduites). Les limites de variation passent à un écart type L\* ≤ 12, et le dessin doit rester dans le ton de sa case (5e / 95e centile à 15 L\* au moins de l'autre couleur). `verifier3` est mis à jour.
- Test : `t_skins.py` vérifie la texture et l'emblème en fond, les cases transparentes, les tailles, l'interrupteur et le retour aux autres skins.

## 1.173 — Plateaux dessinés Carmin et GLORIUS (V3.1)

- **E.N.O.S. Carmin et GLORIUS reçoivent leur plateau dessiné**, construit selon la voie « ChatGPT dessine, Claude assemble ». ChatGPT a livré les atlas de 4 cases claires et 4 foncées. `skin_kit.py cases` + `assembler` en tire une grille 2048 exacte : variantes jamais identiques en diagonale, cases du bord tournées ou retournées pour dégager les coordonnées, aucun agrandissement.
  - Carmin : armure et lauriers, cases foncées éclaircies de 15 % (contraste avec les pièces noires 1,77).
  - GLORIUS : frises grecques et lauriers, sans fleur de lys (contraste 1,94).
  - Pas encore d'emblème ni de cadre pour ces deux skins (`e` absent dans `LIST`). Cases sources dans `android/art/skins/<id>/v31/cases`.
- **Coordonnées détourées** sur les plateaux dessinés : halo de la couleur de la case (`html[data-tex]` dans `css/chess.css`), lisibles même sur un motif (les 4 cases d'angle ne peuvent pas avoir les deux coins libres).
- **`verifier3`** :
  - grille contrôlée par la position exacte du saut de luminosité (un dessin qui touche le bord ne fausse plus le contrôle) ;
  - jusqu'à 4 cases aux coins chargés tolérées ;
  - emblème et cadre facultatifs.
- **Pièces lisibles (commande)** : le roi, la dame et le fou des 4 collections se confondent à petite taille. Le recouvrement des silhouettes à 40 px va de 0,87 à 0,93 pour roi / dame, contre 0,65 pour le jeu classique. Nouvelle commande `skin_brief/COMMANDE_PIECES_LISIBLES.md` : variantes lisibles en plus des collections actuelles, mêmes styles, têtes redessinées (roi = couronne fermée à fleuron, jamais de croix ; dame = couronne à pointes ; fou = goutte fendue). Contrôle `skin_kit.py lisibilite` (silhouette ≤ 0,70, tête ≤ 0,50) ; zip `skin_kit.py brief_lisible`.
- Test : `t_skins.py` (textures Carmin et GLORIUS en 1536 px, cases transparentes, pas d'emblème, coordonnées détourées).

## 1.174 — 4 nouveaux skins : Obsidian, Arctic, Jade Imperial, Amethyst

- **4 nouveaux skins complets** (pièces + plateau dessiné) tirés des planches concepts de ChatGPT (`ENOS_4_Nouveaux_Skins.zip`), au choix dans Réglages › Échiquier : `obsidienne` (pierre de lave et cuivre), `arctique` (glace et givre), `jade` (jade, or et dragons), `amethyste` (cristaux violets et argent). Les skins existants ne changent pas.
- **Pièces détourées sur fond sombre** (les planches n'étaient pas sur magenta) : silhouette lue sur les pièces blanches puis reportée sur les noires quand c'est le même dessin (Arctic, Amethyst), détourage propre aux noires sinon (Obsidian, Jade). Scripts et méthode : `android/tools/skin_concepts/` ; sources (planche d'origine, pièces à leur taille native, cases) : `android/art/skins/<id>/concept/`. Normalisées 256 px par `skin_kit` (même hauteur et même ligne de base que les autres jeux) : `verifier` VALIDE pour les 4.
- **Lisibilité** (`skin_kit.py lisibilite`) : le fou se distingue partout. Roi / dame restent proches en silhouette (0,75 à 0,85, objectif ≤ 0,70), mieux que les 4 collections précédentes (0,87 à 0,93) ; la dame se reconnaît à ses billes.
- **Plateaux provisoires** : construits à partir des 1 ou 2 cases d'exemple de chaque planche (8 orientations, voisines jamais identiques, coins des coordonnées dégagés) à leur **taille native**, sans agrandissement : Obsidian 944 px, Arctic 1392, Jade 640 (un peu doux sur grand écran), Amethyst 976. Cases foncées éclaircies pour les pièces noires (×1,2 à ×1,45). Plateaux définitifs : atlas de cases 4 × 2 à demander (`skin_brief/COMMANDE_DESSINS_V3_1.md`).
- Non intégrés : cadres et emblèmes (basse définition, encore sur leur fond).
- À valider par le propriétaire : Jade Imperial porte des pseudo-caractères chinois décoratifs sur les bandeaux (tour, roi) et une couronne de roi en forme de lotus ; le plateau concept de Jade (non utilisé) avait des fleurs de lotus et des lanternes à sceau.
- Test : `t_skins.py` (96 pièces, plateaux dessinés carrés à grille entière, Jade : plateau et pièces).
- **Validé par le propriétaire (16 décembre 2026)** : Jade Imperial reste tel quel (pseudo-caractères décoratifs et couronne en lotus : aucun symbole religieux).

## 1.175 — Pack Rocket League (PRIVÉ : le propriétaire et ses amis)
- **Réservé aux offres privées** (`E.plans.isPrivate()` : Amis, Dev, CEO) : dans la version grand public, ni skin, ni thème, ni arène (un réglage « rocket » ou « rl » enregistré retombe sur le jeu d'origine / « Automatique »). Sons et marque fournis par le propriétaire = **usage perso**, à retirer avant toute diffusion. Absent sur PC (pas de skins ni d'offres dans `static/learn`).
- **Skin « Rocket League »** (`img/skins/rocket/`, Réglages › Échiquier) : pièces pixel art de la planche du propriétaire (bleu = Blancs, orange = Noirs ; cavaliers = voitures, pions = ballons), croix des rois remplacées par une pointe en losange ; terrain de foot 1024 px refait case par case (rond central avec écusson, ligne médiane, arcs de coin). Méthode et scripts : `android/tools/skin_concepts/rocket/`.
- **Thème de partie « Rocket League »** (« Musique et thème visuel » avant la partie, arène « Stade Rocket League » des combats) : `js/rl.js` (`E.rl`), `css/rl.css` (`html.rltheme`) — stade la nuit en haut de l'écran, HUD bleu nuit aux liserés orange / bleu, cadre métal du terrain avec les lumières des deux buts, skin Rocket League imposé le temps de la partie (`E.skins.force`), foule du stade en fond (`audio/games/flick/amb_1.ogg`).
- **Sons** (`audio/rl/`, retouchés) :
  - **compte à rebours 3-2-1-GO** au début, **seulement quand le joueur a les Blancs** ; le plateau est bloqué jusqu'au « GO » (un premove reste possible, il part au GO ; le chrono ne tourne pas) ;
  - **échec et mat = « GOAL! »** (son renforcé, gerbe de pixels aux couleurs de l'équipe), **suivi de la victoire** (la coupure de fin est cachée par un fondu réverbéré) et du bandeau VICTOIRE ; le bilan attend la fin (5,6 s) ;
  - **coup brillant = « This is Rocket League »** avec écho et réverbération, plus fort, traînées de turbo sur le plateau ;
  - **un roi sort d'un échec = « What a save! »** (un peu plus fort) avec la bulle de discussion rapide ;
  - **déplacements sur le terrain = bruit de gazon** (son fourni par le propriétaire, hauteur variée à chaque coup ; `js/chess_sound.js`), dès que le terrain Rocket League est affiché (thème ou skin choisi).
- Test : `t_rl.py` (public / privé, compte à rebours Blancs seulement, « What a save! », but puis victoire, brillant, gazon, skin rendu en sortie).

## 1.176 — Pack League of Legends (PRIVÉ : le propriétaire et ses amis)
- **Réservé aux offres privées** comme le pack Rocket League (`E.plans.isPrivate()`) : rien dans la version grand public. Sons et marque fournis par le propriétaire = **usage perso**. Absent sur PC.
- **Skin « League of Legends »** (`img/skins/lol/`, Réglages › Échiquier) : champions de pierre de la planche du propriétaire (bleu = Blancs, rouge = Noirs ; roi à couronne, dame mage, fou encapuchonné, cavalier dragon, tour à cristal, pion lancier) ; terrain d'herbe et de pierre 1024 px avec l'emblème au centre (rangée et colonne du bord refaites en miroir : le cadre les cachait ; a1 sur l'herbe). Méthode : `android/tools/skin_concepts/lol/`.
- **Thème de partie « League of Legends »** (« Musique et thème visuel », arène « Faille League of Legends » des combats) : `js/lol.js` (`E.lol`), `css/lol.css` (`html.loltheme` : bleu nuit hextech, liserés or, éclats cyan), skin imposé pendant la partie. À l'entrée : « Recherche d'une partie » (son de file d'attente) puis « Partie trouvée » avec le cristal. Pas de musique.
- **Annonces** (`E.lol.kill`, logique pure, test `tests/node/lol.test.js`) — une série = les coups successifs d'un même camp qui prennent chacun une pièce :
  - **First blood** : première prise de la partie (quel que soit le camp) ;
  - **Legendary kill** : ta pièce prend une pièce PLUS CHÈRE qu'elle (pion 1, cavalier / fou 3, tour 5, dame 9, roi compté 4) — demande du propriétaire ;
  - **Double, triple, quadra, pentakill** : 2e, 3e, 4e, 5e prise d'affilée ; versions « enemy » quand c'est l'adversaire qui enchaîne ;
  - **« An ally has been slain »** : prise isolée de l'adversaire ;
  - bandeau sur le plateau (bleu = toi, rouge = l'adversaire, or = legendary), en même temps que le bruit de la prise.
- **Coup brillant** = emote de maîtrise (emblème qui tourne, « MAÎTRISE ») ; **gaffe du joueur** = ping « ? » sur la case ; **fin** : VICTOIRE, ou DÉFAITE avec son son ; le résultat attend 3 s.
- Tests : `t_lol.py`, `node android/tests/node/lol.test.js`.

## 1.177 — Chauffe, reprise au retour, packs liés au skin, sons RL, packs dans les edits
- **Chauffe (enquête)** : le téléphone chauffait dès qu'E.N.O.S. était ouvert, même sur les menus. Causes trouvées et corrigées :
  - écran forcé allumé EN PERMANENCE (`FLAG_KEEP_SCREEN_ON` dans `onCreate`, prévu pour la visu F6) → seulement sur l'interface du PC, et pendant une partie des Défis (`ENOS.native.keepScreen`, pont `LocalBridge.keepScreen`) ;
  - boucles d'animation qui demandaient une image à chaque rafraîchissement même cachées : œil d'E.N.O.S. (`apps.js`), avatars animés (`anim_icons.js`), visage d'ETO (`eye_eto.js`), échiquier 3D de la catégorie Échecs (`hub.js` : la parallaxe ne tourne plus que pendant que le doigt bouge, « respiration » retirée, arrêt hors de l'onglet actif) → elles dorment (vérification toutes les 400-500 ms) ; mesuré : 5 images demandées en 2 s au repos sur l'accueil (avant : 120 à 240) ;
  - flou d'arrière-plan (`backdrop-filter`) sous l'en-tête et la barre d'onglets, recalculé à chaque image → fond presque opaque (`css/econ.css`, chargée en dernier) ; animations décoratives des pages non affichées en pause ;
  - JavaScript actif en arrière-plan → `web.pauseTimers()` dans `onPause` (sauf entraînement Super Enos / rendus `keepAlive`), contexte audio suspendu quand l'appli est cachée et plus créé au premier toucher (`chess_sound.js`, `games/sfx.js`), recherche du PC suspendue en arrière-plan (`link.js`).
- **Reprise au retour** : Android fermait l'application en arrière-plan (et la page n'était jamais restaurée ; après un entraînement, le moteur de la page devenait « abandonnable » en arrière-plan). Maintenant :
  - priorité du moteur de la page jamais abandonnée, plus de rechargement automatique quand une mise à jour web est appliquée en silence ;
  - `js/nav_state.js` garde l'onglet et le module ouvert (moins de 3 h ; jamais le coffre) et les rouvre au lancement suivant (application Android seulement, `?restore=1` pour les tests) ;
  - Défis : la partie en cours est enregistrée à chaque coup et en arrière-plan (`defi.live` : coups, discussion, pendule) et reprend toute seule ; une partie quittée ou finie ne revient pas.
- **Packs = skin** (correction du propriétaire : un pack n'est PAS une musique) : choisir le skin Rocket League ou League of Legends (Réglages › Échiquier) = son thème et ses sons pendant les parties, EN PLUS de la musique choisie. Deux interrupteurs sous les skins : « Thème du pack » (`pack.theme`) et « Sons du pack » (`pack.sound`). `rl` / `lol` retirés de « Musique et thème visuel » et des arènes ; avec le thème du pack, les thèmes des bots (E.N.O.S., ETO, GLORIUS) n'apportent que leur musique. Foule du stade sur son propre canal (`E.rl.crowd`).
- **Musique de la Faille de l'invocateur** (fournie par le propriétaire, usage perso, privée) : `audio/lol/faille.ogg` (25 min, Opus 48 kb/s), musique « srift » au choix des parties et des combats.
- **Point de vue en combat de bots** : « nous » = le bot du BAS ; « enemy double kill » = le bot du haut enchaîne (bandeau « le camp du haut enchaîne »), VICTOIRE / DÉFAITE selon le bot du bas ; Rocket League : DÉFAITE (sans musique de victoire) quand le but est celui du haut.
- **Sons Rocket League (compilation fournie)** : le fichier est TRONQUÉ (75 s annoncées, 44 s lisibles). 20 sons découpés (`android/art/skins/rocket/sfx_compilation/01..20.mp3`), identifiés au spectrogramme (pas d'écoute possible) ; retenus : 6 touches de balle (`touche_1..6` : chaque prise), démolition (dame prise), frappe puissante (tour prise), boost (roque) ; partout où le skin est utilisé (`chess_sound.js`). À corriger par le propriétaire si un son ne correspond pas.
- **Packs dans les edits** : skin d'un pack = ses pièces, son terrain et ses sons dans la vidéo de Chess Edit / MultiEdit (gazon, touches, démolition, but, « What a save! », brillant ; first blood, séries, legendary, maîtrise). `js/pack_edit.js` + `js/pack_edit_data.js` (2,5 Mo, chargé à la demande, data: URI pour garder le canvas exportable ; `python android/tools/gen_pack_edit.py`).
- Tests : `t_resume.py`, `t_edit_pack.py` (nouveaux), `t_rl.py`, `t_lol.py`, `t_glorius.py`, `t_arena.py` mis à jour.


## 1.177 (PC) — Skins et packs portés sur la version PC
- **Échiquier** : bouton dans la barre du haut et dans le rail de la page Échecs ; les 11 skins, les interrupteurs « Thème du pack » / « Sons du pack » et l'emblème (mêmes réglages que le téléphone). Appliqué à chaud à tous les plateaux de la page et au plateau de la partie contre E.N.O.S. (fenêtre principale, `static/chess_skin.js`).
- **Packs Rocket League / League of Legends** dans l'Arène (stade panoramique à la largeur de l'écran, colonnes habillées) et dans Chess Edit ; musique de la Faille au choix. `.ogg` ajouté aux types servis (`_LEARN_MIME`).
- **Corrigé au passage (Arène PC)** : barre d'évaluation sans style depuis toujours (jamais remplie) ; plateau coincé dans la colonne de 290 px quand le bot n'a pas de portrait.
- Test : `t_pc_skins.py`.

## 1.178 — Arène classée, Enyx, boutique, Thème, intros RL et LoL refaites (téléphone et PC)
- **Arène classée** (Échecs › Classé & boutique) : recherche d'adversaire, « Adversaire trouvé » à accepter en 10 s, face-à-face, partie de 10 minutes contre un bot tiré au hasard autour du niveau (jamais les 3 derniers). Huit rangs : Humain, Calculette, Programme, Algorithme, Moteur, Supercalculateur, Singularité, E.N.O.S. ; bonus de série dès la 3e victoire ; quitter après un coup = défaite ; ni annulation, ni indice.
- **Enyx** : victoire +160, nulle +120, défaite +100, coup brillant +10 (3 par partie), autres jeux +60 / +30, nouveau rang +200. Il faut avoir joué 10 coups. Pièce et emblèmes dessinés à plat. Give dans l'Espace CEO et dans le portefeuille (CEO, Dev). Sur PC, les parties de la fenêtre principale paient aussi.
- **Boutique** : 4 raretés, mise en avant quotidienne, fiche avec plateau en vrai, sons à écouter, achat en deux pressions. Le thème déjà équipé avant la mise à jour reste acquis.
- **Thème** : plateau, pièces, musique (celle du bot, la sienne, ou un fichier personnel) et sons séparés. Les sons et le décor suivent le PLATEAU. Un plateau choisi reste affiché même sous le thème d'un bot. Le choix des skins quitte les Réglages.
- **Rocket League et League of Legends** : entrée, annonces, but, maîtrise, victoire et défaite refaits (dessin vectoriel, vrai lettrage, une seule chronologie).
- Tests : `t_ranked_shop.py` (nouveau), `t_skins.py`, `t_rl.py`, `t_glorius.py`, `t_hub.py`, `t_pc_skins.py`, `t_pc_hub.py` mis à jour. Non vérifié : fluidité sur un vrai téléphone.

## 1.179 — Tournois : un monde qui tourne sans toi
- **Tournois** (Échecs › Classé & boutique ; sur PC, menu Tournois) : un nouveau tournoi de seize joueurs toutes les cinq minutes, jour et nuit, application ouverte ou non. Hall avec la rencontre à ne pas manquer en direct, les tournois en cours, ceux qui vont commencer (les inscrits arrivent un à un), le fil des éliminations, les titres du jour et ton palmarès.
- **Arbre des deux côtés**, six univers dessinés (Néon, Lanternes, Colisée, Polaire, Route de la soie, Club Minuit), chacun avec ses couleurs, ses cadres, ses particules, son trophée et son entrée animée.
- **Spectateur** : toutes les parties se regardent en direct, coup par coup, avec les pendules, l'avantage et les faits de la partie. 660 parties jouées d'avance par Stockfish à six niveaux.
- **Participants au hasard**, de 1 à 3910 Elo, jamais dans deux tournois à la fois. Primes : 50, 100, 200, puis 800 Enyx pour le titre, en plus du gain de chaque partie.
- Éliminé, le tournoi continue : tu peux regarder la suite ou t'inscrire ailleurs. Nulle : on rejoue, couleurs inversées. Absent dix minutes : forfait.
- **Arène classée** : retour à la version d'origine (pas de placement) ; seuls des adversaires possibles défilent pendant la recherche.
- **Give** : bouton visible dans la boutique (CEO et Dev) ; sur PC, il suffit de cliquer sur le solde.
- Tests : `t_cup.py` (nouveau), `t_ranked_shop.py`, `t_pc_hub.py`, `t_pc_skins.py`. Non vérifié : fluidité sur un vrai téléphone.

## 1.180 — Sport sur le téléphone (portage de la fenêtre Sport du PC)
- **Module Sport** (Modules › Organisation › Santé) : mêmes exercices, mêmes illustrations, même identité (noir, orange feu, phases en couleur : prêt = or, effort = feu, repos = glace, fin = vert). `js/m_sport.js`, `css/sport.css`, images `img/sport/` (copiées de `static/apps/sp_*.webp`, bannière `banner.webp`).
- **Composer** : en-tête illustré (chiffres de la semaine : séances, jours d'affilée, dernière séance), exercices en deux colonnes, pastilles de position, illustration qui s'envole vers le **dock** (résumé + COMMENCER, collé au-dessus de la barre d'onglets). « Ma séance » ouvre une feuille qu'on ferme en la glissant vers le bas : 3 / 5 séries, repos ±15 s, répétitions ±1, ordre ▲▼ (les lignes glissent à leur place), séances enregistrées.
- **Séance plein écran** : exercice en grand, anneau du chrono, pastilles des séries, gros bouton dans la zone du pouce (COMMENCER → FINI → « SÉRIE VALIDÉE » → repos ±15 s → alerte). Vibrations, sons sans fichier. Retour = séance réduite (pastille ailleurs dans l'application, REPRENDRE sur la page Sport).
- **Téléphone** : écran gardé allumé pendant la séance ; écran verrouillé, le repos se termine quand même (service de premier plan « Séance de sport ») et une notification annonce « C'est reparti ! ». La séance survit à une fermeture d'Android (`sport.live`, 3 h).
- **Économie** : aucune boucle d'image (un minuteur de 250 ms pendant la séance, aucun dessin écran éteint) ; halos = calques fixes dont seule l'opacité change ; animations en transform / opacity.
- **Pas porté** : EPITA News et le compte Moodle relié (agenda du PC) — routes réservées au PC (`_LOCAL`), les jetons de l'école ne quittent pas l'ordinateur.
- Test : `t_sport.py` (nouveau).

## 1.181 — Tournois : la hiérarchie, les combats à revoir, les parties spectaculaires ; edit E.N.O.S. × ETO
- **Hiérarchie** (demande du propriétaire) : sur les dernières 24 heures, **E.N.O.S. 1er, ETO 2e, Stockfish 3e**, avec au moins 7 titres d'avance sur le 4e (≈ 47, 43, 35 contre 24). Viennent ensuite **G.R.I.N., Mittens, Vinymo & Nasko**, puis le reste.
  - Stockfish 19 et Mittens entrent dans le bassin des tournois. Mittens garde son « 1 Elo » affiché.
  - `js/cup.js` : `C.POW` = « puissance » qui décide des rencontres (l'Elo affiché ne change pas), le reste est plafonné à 3300.
  - `C.LANE` : chaque tête d'affiche a son couloir (un tournoi sur six) et un programme sur douze demi-heures. ETO s'invite contre E.N.O.S. une fois par cycle, les deux sont placés dans des moitiés opposées pour se retrouver en finale.
  - Classement « Titres, dernières 24 heures » (fenêtre glissante, cache d'une minute).
  - Vérifié : 1 500 instants sur 36 jours sans exception (écart minimal 9) ; dans `t_cup.py`, 400 instants.
- **Combats passés** : nouvelle section « Derniers combats » du hall (les 12 derniers, cliquables). Le fil « Direct » ouvre aussi le combat.
  - Un combat terminé se **revoit depuis le début** : lecture / pause, coup par coup, début / fin. Le vainqueur reste caché jusqu'au dernier coup.
  - Bouton **CHESS EDIT** (`E.cupUi.rec` / `edit`) : coups, évaluation affichée et brillants passent au studio ; le combat est gardé avec les parties importées.
- **Parties spectaculaires** (`js/cup_stars.js`, générées par `python android/tools/gen_cup_stars.py [essais] [minutes]` avec Stockfish) : quand E.N.O.S., ETO ou Vinymo & Nasko gagnent, le spectateur voit une partie où le héros **sacrifie du matériel pour de vrai** (bilan net du coup et de la reprise ≤ −2, le moteur profond garde l'avantage).
  - L'adversaire se défend très bien : meilleur coup de son calcul, parfois un coup presque aussi bon ; perte moyenne mesurée par le calcul profond ≤ 45 (club) / 30 (GM). Défense de niveau « GM » contre un adversaire fort.
  - **Le scénario ne se voit pas** : l'évaluation affichée est celle d'un moteur ordinaire (15 000 nœuds), qui ne voit pas le plan ; elle reste serrée les 20 premiers coups.
  - Au spectateur : « Coup brillant d'E.N.O.S. : il offre du matériel. », éclair cyan sur l'échiquier, son « brillant ».
- **Edit noir et blanc E.N.O.S. × ETO** (réutilisable) :
  - commande d'images pour ChatGPT `android/art/edit_duo/BRIEF_ChatGPT.md` (18 éléments : costume à tête de télé avec le visage d'ETO, ETO dans une télé, mur de télés d'E.N.O.S. qui regardent vers le centre, lettres E N O S, textures…) ; ZIP envoyé au propriétaire avec les références ;
  - **voix « monstre »** en anglais, sans « mission accomplie » : `android/art/edit_duo/voice/` (E, N, O, S, ENOS séparés + `ENOS_sequence.wav` : une lettre par temps à 100 BPM, ENOS sur le temps fort avec impact) ;
  - outil `android/tools/gen_monster_voice.py` (`--dry`, `--fx` pour traiter un fichier sans rien dépenser). Le compte ElevenLabs est vide jusqu'au 25 décembre (14 caractères restaient, 12 utilisés).
- Tests : `t_cup.py` (hiérarchie, parties spectaculaires, revoir, Chess Edit).

## 1.182 — GLORIUS au-dessus d'E.N.O.S. dans les tournois ; edit « Cosmico x Atomico »
- **Hiérarchie des tournois** (demande du propriétaire) : **GLORIUS 1er**, E.N.O.S. 2e, ETO 3e, Stockfish 4e, au moins 7 titres d'avance sur le 5e (sur 24 h : 48, 43, 39, 33 contre 23), puis G.R.I.N., Mittens, Vinymo & Nasko.
  - `js/cup.js` : GLORIUS prend le couloir 0 à chaque demi-heure (puissance 6300) ; E.N.O.S. passe au couloir 1 et s'invite dans celui de GLORIUS une fois par cycle (finale perdue) ; ETO s'invite chez E.N.O.S. ; Stockfish, G.R.I.N., Mittens décalés d'un couloir ; Vinymo & Nasko partage celui de Mittens (cycles libres).
  - GLORIUS gagne lui aussi avec des parties spectaculaires (`C.SHOW`). `t_cup.py` vérifie le nouvel ordre (400 instants sur 20 jours, écart minimal mesuré : 9 titres).
- **Edit E.N.O.S. × ETO** (`android/tools/edit_duo/render_edit.py`) : un coup brillant au début, ENOS (lettres + voix monstre) une seule fois avec impact frame et coup de feu, puis l'edit en boucle sur toute la musique ; aucun boom ajouté sous les flashs (`--booms` pour les remettre). Musique et vidéos rendues hors du dépôt.
- Bibliothèque de parties spectaculaires des tournois agrandie (`js/cup_stars.js`).


## 1.183 — Le boss E.N.O.S. : faire pat le réveille
Demande du propriétaire : « si tu fais pat, E.N.O.S. apparaît, toute l'interface devient noire, il se transforme en boss ; à la place d'un cœur, c'est le roi ; bien meilleure qualité, ça ne doit pas faire mème ».
- **Déclenchement** (`js/m_defis.js`, après le coup) : le JOUEUR (humain) fait pat, dans n'importe quelle partie des Défis sauf Coach et équipes, réglage `defi.boss` actif (Réglages › E.N.O.S. : « Si je fais pat, E.N.O.S. devient boss »), E.N.O.S. pas retiré (`E.enosMem.gone()`). Il remplace la visite d'E.N.O.S. sur un pat. **La partie reste une nulle** quoi qu'il arrive.
- **Mise en scène** (`js/enos_boss.js`, `E.enosBoss.run({ board, sq, color })`, tout dessiné dans un canvas plein écran, `css/enos_boss.css` = calque + « PASSER ») : l'interface s'éteint autour du roi du joueur (pièce de SON skin), le roi se détache de sa case et glisse au centre ; E.N.O.S. parle (texte tapé, sec : « Pat. Tu avais gagné. Et tu n'as pas su finir. Alors c'est moi qui finis. ») ; son petit œil (avatar) se dérègle, trois éclairs pourpres, la machine se monte : buste à tête-télé, couronne de câbles, mains robot, mur de télés éteint (dessins de l'edit, détourés et réduits par `python3 android/tools/boss_art.py` → `img/boss/`), œil rouge en lueur additive qui bat sur les basses de la musique et s'embrase avant les attaques ; grain et lignes de balayage.
- **Combat** : le roi = l'âme, déplacé au doigt en RELATIF (jamais caché sous le doigt ; flèches au clavier), petite zone de contact ; arène carrée 8 × 8 (damier à peine visible, cadre à équerres). Sept vagues tirées des échecs, chacune annoncée par une réplique : pions qui tombent, rayons de tour (rangées / colonnes), diagonales de fou, cavaliers qui sautent sur la case du roi, mains qui frappent (moitié d'arène puis couloir de 2 cases), la dame (tout à la fois), l'œil (rayons visés, puis éventail). Chaque attaque est annoncée (trait qui clignote, case marquée, ombre). 20 points de vie, 1 s d'invulnérabilité après un coup, vibration.
- **Fins** : victoire = « …Encore debout. Personne ne tient face à moi. Je m'en souviendrai. », la machine se dérègle et s'effondre ; défaite = le roi se fend en deux, éclats, « Roi abattu. Le pat était ta dernière chance. Gâchée aussi. ». Récompense : 150 Enyx à la première victoire du jour (`B.REWARD`, `boss.day`) ; statistiques `boss.stats`.
- **Son** : musique `audio/boss/enos_boss.mp3` (la piste Suno du propriétaire, usage perso, à déposer ; sinon l'OST d'E.N.O.S.), effets synthétisés en WebAudio (battements, éclairs, rayons, coups, bris) ; la musique de la partie se tait. Boucle endormie en arrière-plan (règle de la 1.177).
- Mécanique d'esquive « âme dans une boîte » = un genre ; personnage, attaques, dessins, sons et textes sont originaux (pas de reprise d'un jeu existant). Textes sans aucune référence religieuse (vérifié par le test).
- Téléphone seulement pour l'instant (sur PC, l'Arène garde la visite d'E.N.O.S.).
- Test `t_enos_boss.py` (images, réglage, victoire + récompense une fois par jour, défaite, PASSER, textes, et le vrai pat de Sam Loyd joué dans une partie contre E.N.O.S.).

## 1.184 — Le boss E.N.O.S. refait : son œil, ses canons
Retour du propriétaire : « le style du boss je n'aime pas ; utilise juste l'asset d'E.N.O.S. qui te rend visite quand tu gaffes, upgrade les VFX et la logique ; des canons laser sci-fi qui projettent les lasers ». Le buste à tête-télé, les mains, la couronne et le mur de télés sont retirés (`img/boss/*.webp` et `boss_art.py` supprimés).
- **Le boss = l'œil de sa visite** (`E.animIcons.draw(…, "enos", …)`, la même icône animée que `js/enos_peek.js`) : il arrive du bord droit comme quand il vient voir une gaffe, regarde le roi, te regarde, parle ; puis il se dérègle (tranches décalées), trois éclairs pourpres, il monte au centre et grandit, onde de choc. En combat : halo qui bat sur les basses, coque hexagonale, deux anneaux segmentés contrarotatifs (resserrés quand il vise), graduations, particules en orbite aspirées pendant les charges, arcs électriques ; ses humeurs suivent l'action (parle, verrouille, alerte) et sa pupille suit le roi.
- **Canons projetés** (vectoriels en attendant les dessins de ChatGPT, `android/art/boss/BRIEF_canons_laser_GPT.md`) : apparition holographique en lignes de balayage, rotation vers la cible, charge (cœur rouge, couloir de visée pointillé qui se resserre), mâchoires qui s'ouvrent, recul, éclat de bouche, étincelles, puis ils s'effacent. Vagues : pions ; canons des rangées et colonnes ; canons des diagonales ; cavaliers ; **la ronde des canons** (nouvelle : ils visent le roi, « Mes canons. Tout autour de toi. ») ; la dame (tout à la fois) ; l'œil (il tire lui-même, flanqué de canons).
- La phrase de chaque vague s'efface après 3 s (les canons du haut ne passent plus dessus) ; arène un peu plus étroite pour que les canons des côtés restent à l'écran.
- **SFX ElevenLabs** demandés par le propriétaire : `android/tools/gen_boss_sfx.py` (13 sons, ≈ 624 crédits, `--dry` d'abord) → bruts `android/art/boss/sfx/`, puis `audio/boss/sfx.js` (base64, chargé à la demande, décodé en WebAudio) ; chaque son remplace la synthèse de même clé. **Pas encore générés** : il restait 9 crédits le 18 décembre ; renouvellement le 25 décembre 2026 à 13 h 23 UTC.
- Prompt Suno de la musique (instrumental, sans paroles) : `android/art/boss/PROMPT_SUNO_boss_ENOS.md`.
- Test `t_enos_boss.py` : icône d'E.N.O.S., canons projetés avec leurs rayons, rayons dessinés (en plus de victoire, défaite, récompense, PASSER, vrai pat dans les Défis).

## 1.185 — Le boss suit la musique, canons dessinés, HDR
- **Musique** : Suno a échoué ; le propriétaire garde un remix de « Your Best Nightmare » (Undertale) → `audio/boss/enos_boss.mp3` (réencodé 128 kb/s, 7 min). Usage perso : **à remplacer avant toute publication** (rappel noté dans CLAUDE.md).
- **Grille mesurée sur le signal** (flux spectral basses + médium, repliement de phase sur toute la piste) : 190 BPM fixe, premier temps à 0,03 s, mesure = 1,263 s. Sections par énergie de mesure : 0-5 intro, 6 premier coup, 14-17 montée calme, 18-41 drop 1, 42-55 pause, 56-77 drop 2 (accent fort mesure 72), puis pause.
- **Horloge musicale** : la piste démarre à la mesure 5 (fragment `#t=` + repositionnement) ; `mnow()` = position réelle de la piste, recalée si l'écart dépasse 30 ms, piste replacée si elle est loin (sinon le jeu garde sa propre horloge). Vérifié sur une partie entière avec la vraie musique : écart constant de 17 ms.
- **Tout tombe sur un temps** (`fireAt` / `pawnAt` / `knightAt` / `eyeAt` : lancés assez tôt pour que tir, chute ou atterrissage soit sur le temps). Éclairs de la transformation sur les temps 1, 3, 4 de la mesure 5, explosion sur le premier coup (mesure 6) ; combat dès la mesure 8. Vagues en mesures (`WAVES` : `bar` / `end`) : pions (8), rangées et colonnes (14 : les canons se projettent pendant la montée et tirent PILE sur le drop de la mesure 18, éclair et onde), diagonales (24), cavaliers (30), ronde des canons (36), **pause « Respire. C'est la dernière fois. »** (42, un canon lent par mesure), la dame sur le 2e drop (55 → tir à 56), l'œil (64, triple tir sur l'accent de la mesure 72), victoire mesure 73. Combat ≈ 82 s.
- **Canons de ChatGPT** (`ENOS_CANONS_LASER.zip`) : fermé / en charge / ouvert, anneau de projection et étincelles (fond noir, lumière additive) → `img/boss/canon_*.webp` (512 px ; originaux dans `android/art/boss/canons/`). Le dessin se projette de l'arrière vers la bouche avec un front lumineux, l'anneau grandit pendant la charge devant la bouche, le rayon sort de la gorge entre les mâchoires ; canons agrandis.
- **HDR** : bloom du canvas (image réduite au quart puis au douzième, recomposée en lumière additive), plus fort sur les basses, les tirs, les drops et les éclairs ; roi, texte et vie redessinés nets par-dessus.
- Test `t_enos_boss.py` : tirs sur les temps de la grille (écart < 0,12 temps), dessins présents, dernière vague = 7.

## 1.186 — Le boss ne fait pas que des lasers
Question du propriétaire : « y a pas que des attaques au laser j'espère ». Les lasers occupaient 5 vagues sur 8 ; trois attaques tirées des échecs, sans laser, elles aussi posées sur les temps de la musique :
- **Les fous** (`bishopAt`) : trajectoire en pointillés 2 temps avant, lancés en diagonale depuis le haut, ils **ricochent** sur les bords de l'arène (anneau + son à chaque rebond), traînée de vitesse.
- **Les tours** (`wallAt`) : un mur de 7 tours balaie l'arène en 3 temps, de côté ou depuis le haut, avec **un seul passage** encadré en blanc 2 temps avant (bande rouge du côté d'où il arrive) ; passage choisi à 3 cases au plus du roi.
- **Le damier** (`tilesAt`, motifs `PATTERNS` : une couleur / l'autre, moitiés, anneaux, rayures…) : contour qui clignote de plus en plus vite pendant 2 temps, puis les cases **brûlent** sur le temps ; il reste toujours des cases sûres.
- Nouvelle répartition : pions, rangées / colonnes de canons (drop 1), **fous**, cavaliers, **tours** (+ ronde de canons en fin), **damier sur la pause** (« Respire. Une case sur deux. »), la dame = une pièce par mesure (canons, fous, damier, tours) sur des pions continus, l'œil (+ deux damiers en anneau).
- Pièces moins lumineuses et redessinées nettes par-dessus le bloom (elles devenaient des taches rouges).
- Sons synthétisés `slide` / `bounce` / `tile`, ajoutés aussi à `gen_boss_sfx.py` (16 sons ElevenLabs, ≈ 700 crédits, après le 25 décembre).

## 1.187 — Boss E.N.O.S. sur PC, ZQSD / WASD
- **Clavier** (demande du propriétaire) : en plus des flèches, ZQSD (AZERTY) et WASD (QWERTY) déplacent le roi : lu par position physique (`e.code` KeyW / KeyA / KeyS / KeyD), sinon par la lettre ; ignoré avec Ctrl / Alt / Cmd.
- **Souris** : sur PC elle déplace le roi sans clic (déplacement relatif `movementX/Y`) ; le glisser au doigt ne change pas.
- **Portage PC** : `enos_boss.js`, `enos_boss.css`, `img/boss/`, `audio/boss/` copiés par `sync_pc()` ; chargés par `static/learn/index.html` ; interrupteur « Si je fais pat, E.N.O.S. devient boss » dans l'Arène (section « Autres défis », même réglage `defi.boss`). Le pat du joueur dans une partie de l'Arène déclenche le boss (le branchement de `m_defis.js` était déjà là).
- Test `t_pc_boss.py` (fichiers, flèches, ZQSD / WASD, souris sans clic, Échap, interrupteur, vrai pat de Sam Loyd dans l'Arène) ; `t_enos_boss.py` inchangé et vert.

## 1.188 — Nasko Prime : le bot du pat (et du boss E.N.O.S.)
Demande du propriétaire : un bot à 2850 qui, contrairement à Drawfish, ne cherche pas n'importe quelle nulle : il veut le PAT, dans plus de 90 % des parties, pour réveiller facilement le boss E.N.O.S. (1.183).
- **Portrait** : `img/bots/nasko.png` donné à ChatGPT (même visage, version « chad » : lunettes noires, costume noir ajusté, bras croisés, style plat de l'original) → `img/bots/naskoprime.png` (320 px ; original 1254 px dans `android/art/bots/naskoprime_gpt.png`).
- **Moteur** `js/stale_bot.js` (`E.staleBot`, logique pure ; Stockfish ne fait que noter les coups) : à chaque coup, un coup qui TE met pat est joué, et un coup après lequel toutes tes réponses LE mettent pat aussi ; sinon « jeu » (pleine force, MultiPV) → dès +5, « chasse » (il te prend pièces et pions sans jamais mater, sans rien rendre) → « étau » (ton roi seul perd ses cases, sans échec, son roi vient aider, rien de gratuit pour toi) → pat. S'il perd la main, il rejoue à pleine force ; partie perdue (< -8) : « offrande », une pièce posée de sorte que la prendre le mette pat. Jamais de mat donné, jamais de triple répétition.
- **Boss** : décision du propriétaire (le pat que lui donne le joueur plafonnait à ~33 % en parties entières) → dans les parties de Nasko Prime, le pat qu'il TE donne réveille aussi le boss, avec son intro à lui (`introPrime` de `js/enos_boss.js` : « Pat. Nasko Prime t'a enfermé. Plus une case. Plus un coup. Maintenant, c'est moi. », option `by: "prime"`), branché dans `m_defis.js` à côté du pat du joueur.
- **Mesures** (parties entières, `python android/tools/stale_lab.py <parties> <elo> <pages> <ms> humain|sf`, page minimale `android/tools/stale_lab.html`) : contre Stockfish 1800 seul (il voit le pat et l’évite) 11 pats sur 12 (92 %) ; contre un « humain » 1500 (Stockfish + prend les pièces gratuites) 11 sur 12 (92 %). Versions précédentes écartées : pat donné par le joueur seulement (0 à 33 %), embouteillage complet (bloqué à 16 coups légaux).
- **Défis** : famille « Bots E.N.O.S. » (éditions privées seulement : vraie personne, `PRIV_ONLY` / `shownMode` dans `m_defis.js`), fiche, répliques `naskoprime` dans `js/bot_lines.js` (sûr de lui, phrases courtes, jamais de référence religieuse, toujours vraies : il ne mate jamais), `bot_chat.js`, `bot_meet.js` (registre « ado »). PC : `stale_bot.js` et le portrait copiés par `sync_pc()`, carte dans l'Arène (`static/learn/arena.js`).
- Tests `t_naskoprime.py` (portrait, répliques, il joue le pat, ne mate jamais même avec un mat en un, prend la dame offerte, place dans les Défis, vraie partie : 10.Qe6 de Sam Loyd → boss avec son intro), `t_pc_boss.py` (carte dans l'Arène). `t_botchat.py` échoue déjà sans ces changements (clic sur l'écran VS, avatar d'ETO).


## 1.189 — La lecture des captures d'écran remarche (Conseiller brillants)
- **Cause** : le modèle de reconnaissance des pièces `data/piece_model.js` n'avait jamais été mis dans le dépôt (le `.gitignore` ignore les dossiers `data/` ; il n'existait que sur le PC du propriétaire). L'APK construite par la CI ne l'avait pas → « Modèle de reconnaissance introuvable. ». Il est maintenant suivi (`git add -f`), sur le téléphone et sur le PC (`static/learn/data/`).
- **Modèle réentraîné** : jeux SVG de Lichess (`public/piece` de lichess-org/lila, 42 jeux, clone partiel) + Vecteezy + les 10 skins de l'application (nouveau : `export_scan_v2.py` les ajoute d'office), `export_scan_v2.py` en 4 tranches puis `train_scan_model.py --final` (≈ 52 500 pièces, 98,9 % à l'entraînement, 83,6 % en validation croisée sur des jeux JAMAIS vus, jeux absurdes compris : « shapes », « disguised », « letter »). Seuil de couleur de secours mesuré sur les jeux classiques seulement (144).
- **Vraie capture Chess.com du propriétaire** (pièces d'événement : masque à gaz, voitures, plante) : position lue EXACTEMENT (32 cases), trait compris, après une règle de plus dans `board_scan.js` : un rectangle plein et étroit (barre de défilement de Chess.com, bord de cadre) n'est jamais une pièce.
- **COLLER** : le WebView d'Android refuse `navigator.clipboard.read()` pour les images → lecture par Android (`clipImage()` de `MainActivity.java` / `LocalBridge.java`, `E.native.clipImage`), essayée d'abord dans `m_advisor.js`. Rappel : le plus simple reste « Partager → E.N.O.S. » depuis la galerie.
- Tests : `t_boardscan.py` (0 échec ; seules erreurs : « kiwen-suwi », jeu abstrait), `t_scanlearn.py`, `t_advisor.py`, `t_pc_scan.py` (serveur à la racine du dépôt sur 8806) avec `PIECE_SETS=<clone de lila>/public/piece`.
