# Pack Rocket League (1.175, privé)

Source : planche pixel art du propriétaire `android/art/skins/rocket/concept/concept_original.png` (1536 × 1024) et ses sons
(`concept/audio_originaux/`). Pack **réservé aux offres privées** (`E.plans.isPrivate()`), sons et marque = usage perso, à retirer avant toute diffusion.

## Pièces (`img/skins/rocket/`)
1. `cut_rl.py <planche> <dossier_travail> android/tools` : rangée orange (y 150-365) = Noirs, rangée bleue (y 372-582) = Blancs ;
   fond inondé depuis les bords (écart < 16), composantes qui touchent le haut retirées (fragment d'écusson), séparation aux creux de colonnes.
2. `croix.py <dossier_travail>` : la croix des deux rois est remplacée par une pointe en losange (règle éditoriale : aucun symbole religieux).
3. `norm.py <dossier_travail> <sortie_512> android/tools <img/skins/rocket>` : hauteur et ligne de base de référence (`skin_kit.normalize`), webp 256 px.
4. `skin_kit.py verifier` (VALIDE) et `lisibilite` : fous distincts, roi / dame un peu proches (silhouette 0,71-0,73, mieux que les collections précédentes).

## Terrain (`img/skins/rocket/plateau.webp`, 1024 px)
- `board.py <planche> <plateau.png> <aperçu> <Y> <X>` : chaque case du terrain de la planche (cases de 64 × 61 px, grille mesurée) recadrée et remise à 128 px
  (Y = 113,160,220,281,343,405,466,525,569 ; X = 977,1033,1097,1161,1225,1289,1353,1417,1476).
- `patch.py` : bords (ombre du cadre) et pointes de l'écusson en haut / bas recouverts par miroir de l'herbe voisine. a1 foncée, rond central et lignes gardés.

## Sons (`audio/rl/`, 48 kHz)
| fichier | origine | retouche |
|---|---|---|
| `but.mp3` | goal | −22 → −15,7 LUFS (loudnorm), fondu final à 5 s |
| `victoire.mp3` | victory | silence initial retiré ; la coupure finale est cachée : fondu du son sec dès 7,4 s, réverbération (réponse impulsionnelle synthétique `ir_reverb.wav`, RT60 2,4 s) qui monte après 6,6 s, extinction douce vers 11,5 s |
| `brillant.mp3` | this is rocket league | écho 240 / 480 / 720 ms + réverbération (afir, 0,55), −14,4 LUFS |
| `countdown.mp3` | countdown | −35 → −15,8 LUFS ; bips à 1, 2, 3 s, « GO » à 4 s (calage de `E.rl.kickoff`) |
| `sauvetage.mp3` | what a save | extrait 0,88-3,3 s, −13,4 LUFS (un peu plus fort) |
| `gazon.mp3` | rustling grass | passe-haut 120 Hz, fondus, −21,7 LUFS (déplacements sur le terrain : `js/chess_sound.js`) |
