# Pack League of Legends (1.176, privé)

Source : planche du propriétaire `android/art/skins/lol/concept/concept_original.png` (1448 × 1086) et ses sons (`concept/audio_originaux/`).
Pack **réservé aux offres privées** (`E.plans.isPrivate()`), sons et marque = usage perso, à retirer avant toute diffusion.

## Pièces (`img/skins/lol/`) — rouge = Noirs (rangée du haut), bleu = Blancs
1. `cut_lol.py <planche> <dossier> android/tools/skin_concepts` : fond sombre dégradé reconnu par luminance < 46 et saturation < 16, rempli depuis les bords ;
   le halo bleuté de la flamme (dame), du cristal (tour) et de la pointe du chapeau (fou) est retiré dans ces zones seulement (`HALO`) ; coupes aux creux de colonnes.
2. Normalisation 256 px : `../rocket/norm.py` (`skin_kit.normalize`). `skin_kit.py verifier` VALIDE ; `lisibilite` : fous distincts, roi / dame 0,67-0,70.
   Aucune croix ni symbole religieux sur la planche (couronnes à gemme).

## Terrain (`img/skins/lol/plateau.webp`, 1024 px)
- `board.py` (Y = 127,189,250,312,374,436,497,559,621 ; X = 897,959,1021,1082,1143,1204,1266,1327,1388 : cases de 62 px remises à 128 px).
- `bords.py` : la rangée et la colonne du bord, cachées par le cadre (bannières, lianes, cristaux), sont refaites en miroir de leurs voisines
  (le terrain est symétrique : lignes dorées et cercle continus), puis le plateau est retourné pour que a1 soit sur l'herbe (foncée).
- `objets.py` : emblème (`img/lol/etoile.webp`) et cristal (`img/lol/cristal.webp`) détourés pour les effets.

## Sons (`audio/lol/`, 48 kHz) : niveaux harmonisés (loudnorm −13 LUFS pour les annonces, −14 à −16 pour le reste)
`first_blood`, `double`, `triple`, `quadra`, `penta`, `legendary` (le joueur) ; `e_double` … `e_penta` (l'adversaire enchaîne) ; `ally_slain` ;
`brillant` (emote de maîtrise) ; `defaite` ; `missing` (ping « ? ») ; `file` (file d'attente, 2,4 s) ; `partie_trouvee` (extrait 0,35-5,2 s, fondu).
