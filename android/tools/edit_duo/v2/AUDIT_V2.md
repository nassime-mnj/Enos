# AUDIT V2 — edit E.N.O.S. × ETO sur « Cosmico x Atomico »

Rendu du 17 décembre 2026. La V1 (`android/tools/edit_duo/render_edit.py`) est intacte. Tout ce qui suit est **mesuré par script** sur les fichiers rendus. Je n'ai rien écouté : je ne peux pas écouter, donc aucune note ne s'appuie sur une écoute. Un contrôle humain à l'oreille et à vitesse réelle reste nécessaire.

## Fichiers

| Livrable | Où |
|---|---|
| Code V2 réexécutable | `android/tools/edit_duo/v2/` : `beatmap.py`, `engine.py`, `edit_v2.py`, `audit_v2.py`, `run_v2.sh` |
| Master | `ENOS_ETO_Cosmico_Atomico_V2.mp4` : 1080×1920, 60 i/s CFR, H.264 2 passes à 8 Mb/s, AAC 48 kHz, 115,15 s |
| Aperçu léger | `apercu_540p.mp4` (540×960, 30 i/s) |
| Données | `beatmap.json`, `assets_manifest.json`, `timeline.json`, `transitionGraph.json`, `sync.json` |
| Flou ON / OFF | `flou_OFF_ON_coup_brillant.mp4`, `flou_OFF_ON_portail.mp4`, `flou_OFF_ON_casse.mp4` : côte à côte, ralenti 0,5×, 3,4 à 3,6 s ; image `casse_H-0.10_H_H+0.15.jpg` |

La musique, le coup de feu et les vidéos rendues sont des fichiers personnels du propriétaire : ils ne sont jamais dans le dépôt.

## Temps de rendu (cloud, 4 cœurs)

- Master : **2 421 s** (≈ 40 min) pour 6 910 images.
  - 2 584 images (37 %) ont un flou de mouvement réel ; les autres, immobiles, sont nettes.
  - 2,88 sous-images en moyenne par image, 16 au plus.
- Extrait test de 18 s : 6 min.
- Trois tests ON / OFF : environ 3 min.
- Encodage 2 passes : environ 6 min.

## Ce qui change par rapport à la V1

| | V1 | V2 |
|---|---|---|
| Cadre | Carré central sur fond flou | Compositions 9:16 pleines, calques 2.5D, parallaxe par profondeur (0,15 à 1,75) |
| Mouvement | Zooms et panoramiques simples | Courbes du cahier (settle, anticipate, whip, snap) ; impacts en 6 images-clés (H−0,24 … H+0,18) ; secousse amortie de 0,25 s au plus, seulement sur les coups lourds |
| Flou | Aucun vrai flou | Vrai flou de mouvement : la scène entière est recalculée à chaque sous-image, accumulée en lumière linéaire ; obturation de 180°, ou 320° pendant les fouets ; nombre de sous-images adapté au déplacement MESURÉ (4 à 16) ; aucun échantillon ne déborde du plan (pas de fantôme d'une coupe à l'autre) |
| Raccords | Remplacement d'image avec barres de glitch ou flash gris | Raccords qui ont une cause (voir plus bas) |
| Casse du CRT | Coupe vers une TV déjà cassée | L'écran d'ETO (A03) se brise SUR le kick (voir détail plus bas) |
| Lettres | E et N en affiche fixe | E, N, O, S en masses séparées, chacune par son geste du cahier (E de −0,32 W avec −7° → 0 ; N de −0,24 H avec 0,85 → 1,05 → 1 ; O sort de l'iris de 130 à 100 % ; S en diagonale), puis convergence et choc en ENOS sur le drop ; 3 impact frames noir / blanc / rouge et coup de feu |
| Look | Noir et blanc avec rouge | Demande du propriétaire en cours de travail : noir et blanc dur avec VHS fort qui brouille selon la vitesse ; SEULS le rouge d'E.N.O.S. et le jaune d'ETO ressortent ; échiquier du début en couleur jusqu'au coup brillant |

Détail de la casse du CRT :
- 22 éclats Delaunay sont découpés dans le vrai écran, et 13 éclats dessinés viennent de A15.
- Vitesses de 150 à 900 px/s selon la profondeur, traînée exp(−3t), gravité de 400 à 800 px/s².
- Un éclat proche traverse l'objectif.

Choix du propriétaire, conservés de la V1 :
- départ sur « that was horrible » (7,44 s) ;
- UN seul coup brillant au début, sur l'échiquier bois aux pièces Vecteezy ;
- lettres et voix monstre une seule fois ;
- ENOS entier = impact frame + coup de feu pile dessus ;
- aucun boom ajouté sous la musique ;
- musique baissée seulement pendant les lettres.

**Décalage de 0,2 s mentionné par le cahier :** aucune demande de ce genre n'existe dans nos échanges. Rien n'a été décalé : le départ reste à 7,44 s et l'audio est la musique d'origine à partir de 7,44 s.

## Carte des temps (`beatmap.json`)

- Méthode :
  - flux spectral par bandes (35–160, 160–1 800 et 1 800–8 500 Hz) ;
  - pas de 5 ms ;
  - pics adaptatifs (médiane + 3,5 × MAD) ;
  - grille ajustée aux moindres carrés sur 128 pics graves.
- Résultat : 87,25 BPM, phase 9,2021 s, erreur quadratique moyenne de 13,9 ms, aucune dérive (grille ajustée sur toute la durée).
- Dans la timeline, chaque impact est posé sur **l'attaque grave mesurée** la plus proche (±0,21 s, force ≥ 0,4) : c'est le cas de **42 impacts sur 48**. Les 6 autres restent sur la grille : à ces endroits, aucune attaque grave assez forte n'a été détectée (retour des basses à 39,46 s, couronne à 88,29 s, bascules des planètes…).

## Synchronisation mesurée sur la vidéo (`sync.json`)

Méthode :
- **tVisual** = image qui suit le plus grand changement visuel (différence moyenne d'images décodées depuis le master, fenêtre de ±6 images autour du temps prévu).
- **tAudio** = attaque grave mesurée (bande 35–160 Hz) la plus proche à moins de 100 ms.
- **Delta** en images à 60 i/s.

Douze impacts choisis sur toute la durée :

| Plan | Prévu (s, musique) | tAudio | tVisual | Delta (images) | Source du temps |
|---|---|---|---|---|---|
| Coup brillant (la tour se pose) | 9,2113 | 9,2113 | 9,2233 | +0,72 | attaque mesurée |
| Portail CRT → ETO | 15,3313 | 15,3313 | 15,3400 | +0,52 | attaque mesurée |
| Mains → l'écran se brise | 19,5263 | 19,5263 | 19,5400 | +0,82 | attaque mesurée |
| Le roi s'abat | 21,5413 | 21,5413 | 21,5400 | −0,08 | attaque mesurée |
| La couronne se pose | 22,1163 | 22,1163 | 22,0900 | **−1,58** | attaque mesurée |
| ENOS assemblé + impact frame + coup de feu | 25,6913 | 25,6913 | 25,7067 | +0,92 | temps n° 24 mesuré |
| Retour des basses : E.N.O.S. | 27,0863 | 27,0863 | 27,0900 | +0,22 | attaque mesurée |
| Foule → révélation du duo | 39,4599 | aucune attaque mesurée | 39,4733 | +0,81 (sur la grille) | grille |
| Drop : le roi s'abat | 67,0063 | 67,0063 | 67,0067 | +0,02 | attaque mesurée |
| Mains → casse | 86,9163 | 86,9163 | 86,9233 | +0,42 | attaque mesurée |
| Portail | 105,5063 | 105,5063 | 105,5067 | +0,02 | attaque mesurée |
| Duo | 106,1713 | 106,1713 | 106,1733 | +0,12 | attaque mesurée |

- **11 sur 12 à ±1 image**, objectif « ≥ 10/12 » atteint.
- Aucun impact n'est à plus de 2 images. Sur les 48 impacts de la vidéo : 37 sont à ±1 image, le plus gros écart est de 1,58 image, l'écart moyen de 0,60 image.
- Le seul écart notable est celui des couronnes (−1,4 à −1,6 image) : la plus grande variation visuelle arrive pendant la descente accélérée, juste avant le contact. Le contact lui-même est posé à H. Il reste à corriger en accentuant le choc au contact.
- Début et fin sans dérive : 9,2113 s → +0,72 image ; 106,17 s → +0,12 image.

## Tests des raccords (`transitionGraph.json`)

- 70 plans, 69 raccords :
  - 37 ont une cause visible (motivés) : portail ×4, casse ×7, occlusion ×4, couronne ×3, iris ×2, raccord de forme sur l'œil ×3, fouet ×8, stabilisation du signal ×3, et 3 raccords uniques (recul vers l'arche, iris → foule, extinction CRT) ;
  - 32 sont des coupes franches sur le temps.
- **Raccords motivés : 54 %, sous la cible de 60 %.** C'est à améliorer en transformant une partie des coupes de la section « domination » (temps 86 à 116) en fouets ou en occlusions.
- **Types de raccords différents : 12** (cible ≥ 6).
- **Familles de composition : 9.** Macro de l'iris, détail des mains, buste couronné, duo, monolithe, foule, couloir, arche, signal d'ETO.
- **Fouets :** 0,42 W en 130 ms, en sortie et en entrée dans la même direction, obturation 320° pendant le fouet.
- **Casse :** l'image n'est jamais « déjà cassée ». La TV est intacte jusqu'à H, puis se brise et recule de 16 px en 2 images, tandis que les éclats partent du point d'impact.
- **Échantillonnage (`taps_for`) :** les sous-images du flou sont bornées à [début, fin[ du plan, donc aucun fantôme ne traverse une coupe.
- **Flash plein cadre :** il n'y en a qu'un, les 3 impact frames d'ENOS (une fois dans la vidéo). Les autres impacts sont locaux : brûlure noire et blanche de 2 images au point de contact. Le fondu gris est supprimé.

## Flou de mouvement ON / OFF

- **Les trois comparaisons :** coup brillant (la tour fouette sur l'échiquier), portail (poussée dans l'écran), casse (mains et éclats).
- **Ce qu'on y voit :** à gauche, l'image est saccadée et les contours restent nets pendant les déplacements rapides ; à droite, une traînée suit la trajectoire, dans la direction du mouvement.
- **Au repos :** les deux côtés sont identiques, car moins de 1,5 px de déplacement = une seule sous-image, donc aucun flou généralisé.
- **Limite :** sur une image fixe à vitesse moyenne (image H−0,10 / H / H+0,15 de la casse), la différence est faible ; elle se voit surtout en mouvement et sur les fouets.

## Auto-évaluation sur les 17 axes de 02_AUDIT_COMPARATIF.md

Ces notes sont mon estimation à partir des images extraites et des mesures, pas un jugement à vitesse réelle.

| Critère | V1 (audit) | V2 | Justification |
|---|---:|---:|---|
| Synchronisation musicale | 6,5 | 8 | 11/12 à ±1 image mesuré, impacts sur les attaques réelles ; le phrasé n'a pas été écouté |
| Fréquence et durée des plans | 6,5 | 7 | Densité qui varie selon les sections (plans de 4 temps dans le creux, de 1 à 2 temps en rafale), mais la section « domination » reste régulière (2 temps) |
| Mouvements de caméra | 4 | 7,5 | Poussées, traversée de l'arche, fouets, contre-plongée sur le roi, secousses amorties ; pas de vraie rotation 3D |
| Courbes d'accélération | 3,5 | 8 | Courbes de Bézier du cahier, préparation / impact / récupération distinctes sur chaque coup |
| Speed ramping apparent | 3 | 7 | Accélération avant le choc puis stabilisation ; pas de reprise de vitesse sur une source vidéo (il n'y en a pas) |
| Raccords | 2,5 | 7 | 12 types motivés, mais seulement 54 % de raccords motivés |
| Parallaxe et profondeur | 4 | 7 | Profondeurs par calque, foule en 3 rangées, éclats au premier plan ; les décors restent des images plates |
| Animation indépendante des éléments | 3 | 7,5 | Mains, éclats, lettres, couronne, planètes, iris et écrans de l'arche bougent chacun de leur côté |
| Impact frames | 4 | 8 | Impact frame unique, nette et lisible sur ENOS ; impacts locaux ailleurs, pas de voile gris |
| Flou de mouvement | 2 | 8 | Vrai flou en sous-images, adaptatif, borné au plan ; 3 comparatifs fournis |
| Typographie cinétique | 4,5 | 8 | Quatre masses, quatre gestes, convergence, vibration en chaîne |
| Traitement noir et blanc | 7 | 8,5 | Noir et blanc dur voulu par le propriétaire, seuls le rouge et le jaune ; vérifié aussi à 270 px de large |
| VHS et CRT | 4 | 8 | VHS fort et réactif (bandes arrachées, traînée, écho, neige de tracking, commutation des têtes, rayures) ; CRT local dans les écrans |
| Grain / texture | 6 | 7 | Grain qui change à chaque image, modulé par la luminance, trame photocopie ; le VHS fort masque une partie du grain |
| Composition et contrastes | 6 | 7,5 | 9 familles de cadrage, plus de carré central ; certains plans de foule sont très sombres |
| Fluidité des enchaînements | 3 | 7 | Portail, casse, planète → sol, iris → lettres s'enchaînent ; les coupes franches restent nombreuses |
| Puissance et énergie | 3 | non évalué | Demande une écoute à vitesse réelle |

**Moyenne visuelle des 16 axes notés : ≈ 7,6.** La cible de 8,5 n'est pas atteinte. Je ne la déclare donc pas.

## Ce qui reste à faire pour viser 8,5

1. Transformer 6 à 8 coupes de la section « domination » en raccords motivés (fouets, occlusions par un éclat ou par une rangée de la foule) pour dépasser 60 %.
2. Couronne : placer le maximum de mouvement AU contact (rebond plus sec, petite secousse) pour revenir à ±1 image.
3. Assombrir moins les plans de foule (lumière qui balaie les rangées, écrans qui s'allument en vagues).
4. Écoute humaine du master à vitesse réelle et à 0,5×, puis retouches.
