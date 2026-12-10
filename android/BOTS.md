# Refonte des bots d'échecs — audit, architecture, mesures

Direction du propriétaire (« REFONTE DES CHESS BOTS ») : un roster de personnages au niveau de finition d'E.N.O.S. et d'ETO, qui jouent aux **échecs normaux**
et se distinguent par leur **façon de choisir** parmi de bons coups, pas par des règles modifiées. Cette version (1.147) livre l'architecture commune et
**trois prototypes** : G.R.I.N., T.I.T.A.N., E.C.H.O. **Validés et publics depuis la 1.154** (section « Roster » des Défis, Combat de bots).
Les prochains bots passent d'abord par le **laboratoire** (réglage `bots.lab`, coupé par défaut ; interrupteur dans l'espace CEO) :
**rien n'est visible dans un build public tant que le développeur ne l'a pas validé.**

## 1. Audit technique du moteur existant (avant la refonte)

| Élément | Où | Constat |
|---|---|---|
| Moteur | `js/chess_local.js` | Stockfish 19 « lite single » en WASM dans un Worker (blob) ; sur téléphone, Stockfish 19 complet natif (`E.nativeEngine`) s'il répond, sinon repli WASM ; ultime repli Stockfish 10 asm.js. File d'attente sérialisée : une seule recherche à la fois. |
| API | `E.chessLocal.analyse(fen, {multipv, depth, movetime, searchmoves, skill})` | Rend `{best, lines:[{uci, pv, cp | mate, depth}]}`, score du point de vue du camp au trait. `go depth D movetime T` : la profondeur est un plafond, le temps aussi. |
| Choix des bots | `L.choose / L.decide / L.pick / L.think` | Force réglée par « Skill Level » de Stockfish (erreurs aléatoires internes au moteur) + règles maison (pas de nulle, sacrifice « brillant » via `sacrificeOf`). Les bots se distinguaient surtout par l'Elo affiché et des répliques. |
| Qualité des coups | `E.brain` (`js/brain.js`) | `judge` / `evaluate` (≈ 420 ms) : perte en centipions, classement des coups (brillant, gaffe…). Sert au bilan, aux réactions, à ETO. |
| Dialogues | `js/bot_chat.js` | `fire()` avec probabilités (`PROB`), écart minimal (`MIN_GAP`) : bavardage en partie fortement aléatoire, pas de hiérarchie d'événements. |
| Anciens bots maison | `js/house_bots.js`, `m_defis.js` | V.O.I.D. (pièces invisibles), T.I.K. (10 s par coup), M.I.R.A. (miroir), A.X.E.L. (+100 Elo par coup), K.A.R.M.A. (joue comme toi) : tous fondés sur des **règles modifiées**. |
| Elo affiché | `game_review.js` | Estimation 3100·exp(−0,01·ACPL) : indicatif, jamais mesuré contre une référence. |

Conséquences pour la refonte : un seul moteur (pas neuf clones), recherche à **profondeur fixe** pour les personnages (résultat reproductible, indépendant de la vitesse du
téléphone autant que possible), plusieurs coups candidats, et une **pondération propre au personnage** dans une **limite de perte** explicite.

## 2. Décisions sur l'ancien roster

| Bot | Décision appliquée |
|---|---|
| E.N.O.S., ETO | Intacts (identités, fonctionnalités, voix, thèmes). Aucun fichier de leur logique n'est modifié par la refonte. |
| V.O.I.D., T.I.K. | Retirés du roster principal, gardés au laboratoire en attendant d'être déplacés dans les Variantes. |
| A.X.E.L. | Supprimé (code, répliques, portrait). |
| M.I.R.A., K.A.R.M.A. | Supprimés, remplacés par E.C.H.O. |
| A.P.E.X., O.M.N.I. (niveaux 6 et 7 des Variantes) | Introduction suspendue : visibles seulement avec le laboratoire. Une configuration enregistrée sur 6/7 retombe sur 5. |

Sauvegardes : `defi.hist` (parties), statistiques et réglages existants ne sont ni effacés ni réécrits. Les nouvelles données ont leurs propres clés
(`persona.stats`, `persona.bags`, `persona.combo.<bot>`, `persona.echo.reset`, `persona.talk`, `persona.voice`, `persona.vol`).

## 3. Architecture commune

```
js/persona_engine.js   E.persona       logique pure (aucun DOM) : caractéristiques d'une position, styles, choix du coup, profil d'E.C.H.O.
js/persona_bots.js     E.personaBots   identités, fiches, répliques (identifiants stables), inscription dans le chat des bots
js/persona_talk.js     E.personaTalk   gestionnaire d'événements de dialogue, humeurs du portrait, sons propres
js/persona_voice.js    E.personaVoice  lecture des voix préenregistrées (index : js/persona_voice_index.js)
js/persona_play.js     E.personaPlay   branchement dans les Défis : coup du bot, détection des événements, fin de partie, fiche, combinaison rejouée
css/persona.css                        portraits animés propres à chaque personnage, fiche, combinaison
android/tools/persona_lab.js           laboratoire Node : distinction des styles, séries de calibration contre Stockfish
android/tools/persona_voice.py         export de la liste à enregistrer, import des mp3 fournis (aucun appel ElevenLabs)
```

### Choix du coup (`E.persona.choose`)
1. **Ouverture** : répertoire du personnage (`book`) tant que la position y figure (E.C.H.O. : le répertoire du joueur, tiré de ses parties).
2. **Candidats** : une recherche MultiPV (5 à 8 lignes) à profondeur fixe propre au personnage.
3. **Limite de perte** : seuls les candidats à moins de `maxLoss[phase] × lossScale` centipions du meilleur (et sous `hardCap`) sont admissibles.
   Phase = ouverture / milieu / finale (`P.phaseOf`). C'est l'unique limitation de force, explicite et réglable ; le style ne crée **jamais** de gaffe en dehors d'elle.
4. **Caractéristiques** (`P.features`) calculées sur la position après le coup : mobilité adverse et propre, contrôle territorial, sécurité des rois, attaque du roi,
   menaces, structure de pions, pions passés, coups forcés, prises, échanges, recul, pièce laissée en prise (appât), pions bloqués, prophylaxie…
   Normalisées entre candidats (min–max) puis pondérées par le style (`w`), plus le score du moteur (`eval`).
5. **Vérifications renforcées** : un sacrifice (matériel rendu ≥ 2 pions sans reprise immédiate) n'est joué que s'il tient à la profondeur `verifyDepth` (recherche
   dédiée avec `searchmoves`), sinon il est écarté ; un mat n'est **annoncé** que s'il est confirmé à `verifyDepth`.
6. Tirage à « température » faible entre les meilleurs totaux (`temp`) pour éviter la répétition mécanique.

### Événements de dialogue (`E.personaTalk`)
Hiérarchie (priorité) : fin de partie 100 · début 95 · mat forcé vérifié 90 · sacrifice vérifié 85 · piège réussi 80 · prédiction (réservée à N.E.X.U.S.) 75 ·
coup brillant 71-72 · piège déjoué 68 · gaffe 65-66 · renversement d'évaluation 61-62 · sous-promotion 57 · promotion 55 · entrée en finale 50 · ouverture 45 ·
niveau 44 · étranglement (T.I.T.A.N.) 42 · coups paradoxaux 41 · verrou 40.
Événements majeurs (≥ 60) : parlent presque toujours (probabilité propre au personnage pour quelques-uns). Les autres : une intervention au plus tous les 4 à 8 demi-coups, avec une probabilité propre au personnage
(T.I.T.A.N. se tait souvent). Une seule réplique par flux d'événements (la plus prioritaire), sacs sans remise (aucune répétition avant épuisement), répliques
« une fois par partie » (début, entrée en finale…). Les nombres ({n}, {pct}, {a}, {b}…) sont **calculés** ; une réplique dont un nombre manque n'est pas dite.
Réglages : dialogues (mode silencieux), voix, volume, dans la fiche de chaque bot.

Critère du « coup brillant » : sacrifice vérifié (ci-dessus) qui reste le meilleur ou à moins de `sacLoss` du meilleur à `verifyDepth`.
Piège réussi : le joueur prend l'appât et sa prise lui coûte ≥ 150 cp. Renversement : l'évaluation passe d'un camp à l'autre avec un écart ≥ 150 cp.

### Voix
Fichiers **préenregistrés**, un par identifiant stable (`grin.sac.2`) : `python android/tools/persona_voice.py export` produit `android/art/voix_persona.csv`
(106 répliques enregistrables, 3 214 caractères ; les 25 répliques à nombre calculé restent en texte). `import DOSSIER [--dry]` convertit les mp3 fournis.
L'index garde l'empreinte du texte enregistré : une réplique réécrite ensuite n'est plus jouée avec l'ancienne voix. **Aucun appel ElevenLabs pendant une partie.**

## 4. Les trois prototypes

| | G.R.I.N. | T.I.T.A.N. | E.C.H.O. |
|---|---|---|---|
| Idée | paradoxes tactiques, sacrifices spectaculaires | restriction, blocus | s'adapte au joueur |
| Profondeur / MultiPV | 3 / 7 (vérification 13) | 5 / 6 (vérification 14) | selon le niveau (tableau §5) |
| Perte admise (ouv./milieu/finale) | 30 / 70 / 35 cp | 25 / 45 / 20 cp | 30 / 50 / 30 × échelle du niveau |
| Poids marquants | sacrifice .95, paradoxe .55, initiative .45, tactique .4, attaque du roi .35 ; positions fermées −.25 | restriction .7, prophylaxie .45, territoire .45, fermeture .35, sécurité du roi .35 ; sacrifice −.6 | renforcés là où le joueur perd le plus (finales → simplifier ; gaffes en prenant → appâts ; ouverture → initiative tôt) |
| Ouverture | 1.e4, gambits | 1.d4 / 1.c4, Caro-Kann / Française | les premiers coups du joueur (le plus fréquent) |
| Portrait | rire saccadé puis **immobilité totale, coupure nette** ; œil LED rouge | visière orange qui respire, impact lourd sur un verrou | yeux cyan / rouge qui alternent ; reflet en miroir quand il apprend |
| Spécial | revoir sa combinaison signature après la partie | compte les coups légaux qu'il t'a retirés | profil visible et effaçable dans sa fiche |

E.C.H.O. ne lit **que** les parties enregistrées des Défis (`defi.hist`), depuis sa dernière réinitialisation. Il ne cite que des nombres comptés (parties lues,
fréquence d'un premier coup, perte moyenne par phase, gaffes en prenant). Sans parties : il le dit et joue à 1800. Son niveau = Elo estimé du joueur (médiane
des 10 dernières parties d'au moins 10 coups, 3 au minimum) + 100, borné 1300–2900.

## 5. Mesures

Toutes les mesures : `node android/tools/persona_lab.js` (Node, même code `persona_engine.js` que l'appli, Stockfish 19 lite en ligne de commande :
`npm i stockfish@19.0.1`, puis `--sf <chemin>/stockfish-19-lite-single.js`). Faites le 5 décembre 2026 dans le conteneur cloud (4 cœurs, 3 parties en parallèle).

### Méthode de calibration
- Adversaire de référence : Stockfish 19 lite avec `UCI_LimitStrength` + `UCI_Elo` (150 ms par coup). 40 parties par série, couleurs alternées, 21 ouvertures
  variées ; arbitrage à ±10 pions pendant 4 coups du bot ; plafond 400 demi-coups.
- Elo de performance = référence + 400·log10(score / (1 − score)) ; fourchette à 95 % par l'intervalle de Wilson. Plusieurs séries d'un même bot sont
  combinées par maximum de vraisemblance (fourchette : vraisemblance à −1,92).
- **Limites** : c'est l'échelle Elo de Stockfish (calibrée par ses auteurs contre des moteurs, sur une cadence donnée), **pas** l'Elo FIDE ni Chess.com ;
  elle dépend aussi du temps de réflexion de la référence. Une série de 40 parties laisse ±110 Elo d'incertitude. Les bots du roster jouent à profondeur
  fixe : leur force varie peu avec la vitesse du téléphone, mais le moteur natif complet et le WASM « lite » n'ont pas exactement le même réseau d'évaluation.
  À reconfirmer sur appareil, et par des parties humaines.

### Force mesurée
| Bot | Réglage | Séries (référence : score) | Elo de performance | Coups illégaux |
|---|---|---|---|---|
| G.R.I.N. (visé 3000, depuis la 1.148) | profondeur 8, 6 candidats, perte max 20/40/20 cp | 2800 : 70 % · 3000 : 46 % · 3100 : 33 % | **≈ 2965** (2899–3031), 120 parties | 0 |
| *(ancien réglage, 1.147 : visé 2300)* | profondeur 3 | 2100 : 71 % · 2300 : 49 % · 2500 : 32 % | ≈ 2307 (2238–2376), 120 parties | 0 |
| T.I.T.A.N. (visé 2600) | profondeur 5, poids corrigés | 2400 : 64 % · 2600 : 44 % · 2800 : 22,5 % | **≈ 2544** (2474–2612), 120 parties | 0 |

Avant la correction de la restriction (voir plus bas), T.I.T.A.N. mesurait ≈ 2596 (2528–2665) : la mesure a été refaite après le changement.
Essais écartés : G.R.I.N. profondeur 5 ≈ 2585, profondeur 7 ≈ 2659 ; T.I.T.A.N. profondeur 7 ≈ 2901, profondeur 9 ≈ 3112 (40 parties chacun).
Par partie, G.R.I.N. joue 0,5 à 0,9 sacrifice vérifié à 2300, 0,3 à 0,5 à 3000 (la limite de perte plus serrée ne garde que les sacrifices sains ; 4 coups paradoxaux et 5 appâts par partie) ; T.I.T.A.N. aucun (poids négatif).
Attention : Stockfish plafonne UCI_Elo à 3190 ; au-delà il ignore la valeur (une série « contre 3200 » est sans valeur).

### Niveaux d'E.C.H.O.
| Réglage (profondeur · candidats · échelle de perte) | Référence : score | Elo de performance (95 %) |
|---|---|---|
| 1 · 8 · ×5 | 1400 : 72,5 % | 1570 (1450–1687) |
| 1 · 8 · ×8 | 1300 : 84 % | 1585 (1443–1727) — n'affaiblit plus : plancher |
| 1 · 8 · ×3 | 1400 : 82,5 % | 1670 (1531–1807) |
| 2 · 8 · ×2 | 1700 : 70 % | 1850 (1732–1963) |
| 2 · 7 · ×1,2 | 2000 : 57,5 % | 2050 (1945–2160) |
| 3 · 6 · ×1 | 2300 : 57,5 % | 2350 (2245–2460) |
| 5 · 6 · ×1 | 2600 : 52,5 % | 2620 (2511–2724) |
| 8 · 5 · ×0,7 | 2900 : 65 % | 3010 (2897–3119) |

Mesuré avec ses poids de base ; en partie, ses poids sont renforcés selon les faiblesses du joueur (même limite de perte), ce qui peut décaler un peu sa force.
E.C.H.O. choisit le niveau mesuré le plus proche de « ton Elo estimé + 100 ». **Plancher connu : ≈ 1580.** En dessous, il faudrait des erreurs délibérées,
que la direction n'autorise que dans un limiteur explicitement calibré (à concevoir si le propriétaire le souhaite, par exemple des coups choisis au hasard
dans la fenêtre de perte, mesurés de la même façon). Écart entre 2620 et 3010 : un niveau intermédiaire reste à mesurer.

### Distinction des styles
300 positions communes (tirées de parties de Stockfish depuis 20 ouvertures). Chaque style est comparé à son **témoin** : même profondeur, mêmes candidats,
même limite de perte, mais seul le score du moteur compte. La différence, appariée position par position, isole l'effet de la personnalité. `*` = intervalle
à 95 % qui exclut 0.

| Effet (par coup) | G.R.I.N. | T.I.T.A.N. | E.C.H.O. |
|---|---|---|---|
| autre coup que le témoin | 35 % | 33 % | 10 % |
| coups adverses durables (hors échecs) | -0,25 ± 0,21* | -0,86 ± 0,20* | -0,16 ± 0,13* |
| coups légaux adverses juste après | -0,80 ± 0,64* | -0,90 ± 0,55* | -0,31 ± 0,28* |
| pression sur le roi adverse | +0,14 ± 0,07* | +0,11 ± 0,08* | +0,06 ± 0,04* |
| taux d'échecs | +0,02 ± 0,02 | +0,02 ± 0,02 | +0,01 ± 0,01 |
| taux de prises | +0,03 ± 0,03* | +0,02 ± 0,03 | +0,02 ± 0,02* |
| sacrifices vérifiés | +0,02 ± 0,02* | +0,00 ± 0,00 | +0,00 ± 0,00 |
| coups paradoxaux | +0,04 ± 0,02* | +0,02 ± 0,02 | +0,02 ± 0,01* |
| matériel échangé (4 demi-coups) | +0,81 ± 0,33* | +0,17 ± 0,26 | +0,11 ± 0,10* |
| perte moyenne (cp) | +6,49 ± 1,51* | +4,06 ± 0,94* | +0,43 ± 0,19* |

Lecture honnête : les personnages changent de coup dans un tiers des positions (G.R.I.N., T.I.T.A.N.) et dans le sens voulu, mais **l'effet par coup reste
modeste** : à ces niveaux, seuls 1 à 3 candidats tiennent dans la limite de perte, la force bride le style. Le caractère se voit surtout sur la durée d'une
partie (sacrifices de G.R.I.N., répertoire, étranglement de T.I.T.A.N.) et dans les dialogues. E.C.H.O. est volontairement proche du témoin : il copie le
joueur (ouverture, niveau, phases faibles) plus qu'il n'impose un style.
Correction faite pendant la mesure : T.I.T.A.N. « restreignait » d'abord en donnant des échecs (un échec réduit les coups adverses pour un demi-coup). La
restriction est maintenant mesurée hors échecs, après le coup et après le coup suivant de la ligne : ses échecs et prises en plus ont disparu.

### Effets sur E.N.O.S. et ETO
Aucun fichier de leur logique n'est modifié. Vérifié par les tests existants (liste dans MOBILE.md 1.147).

## 6. À faire
- Les six autres personnages : D.E.C.O.Y. (pièges : le détecteur d'appâts et « piège réussi / déjoué » existent déjà), N.E.X.U.S. (prédiction verrouillée
  avant le coup du joueur, compteur réussites / ratés : événement `predict` réservé), V.E.X., A.R.C.H., S.I.L.E.X. (finales ; pas de tablebases dans l'appli :
  la CSP interdit le réseau, il faudrait les embarquer), K.R.O.N.
- Voix : enregistrer `android/art/voix_persona.csv` (106 répliques) avec des voix originales créées par description (aucune personne réelle), puis importer.
- Portrait d'A.R.C.H. : l'anneau doré derrière la tête peut se lire comme une auréole (règle éditoriale) ; à faire valider par le propriétaire.
- Calibration sur un vrai téléphone et par des parties humaines ; niveau intermédiaire d'E.C.H.O. ≈ 2800.
- Déplacer V.O.I.D. et T.I.K. dans les Variantes ; décider du sort d'A.P.E.X. / O.M.N.I.



## GLORIUS (1.165)

Personnage demandé par le propriétaire : le commandant, au-dessus d'E.N.O.S. Exception assumée au principe du limiteur : **aucun bridage**.
Style `glorius` : recherche au temps (profondeur plafond 40, 4 s par coup sans pendule, 2,5 × le temps de la cadence), 4 candidats, limite de perte 6 / 10 / 0 cp,
plafond 12 cp. Critère propre : **pression pratique** (`narrow`) — pour les 3 meilleurs candidats, recherche MultiPV 5 (380 ms) dans la position après le coup,
nombre de réponses adverses à moins de 70 cp de la meilleure ; moins il en reste, mieux c'est (poids 0,9). Événement `sig.narrow` (priorité 58) seulement si une
seule réponse tient et que l'adversaire n'est pas déjà perdu (meilleure réponse ≥ −150 cp). Elo 3910 = cible affichée, **non mesurée** (au-delà de l'échelle de
Stockfish bridé utilisée par `persona_lab.js` ; une mesure demanderait un match contre Stockfish 19 complet à cadence égale).
