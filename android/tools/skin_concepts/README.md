# Planches concepts → skins (1.174)

Outils utilisés pour intégrer les 4 planches concepts de ChatGPT (`ENOS_4_Nouveaux_Skins.zip` : Obsidian, Arctic,
Jade Imperial, Amethyst). Ces planches ne suivent PAS la commande (fond sombre au lieu du magenta, pièces de
190 à 250 px, une ou deux cases d'exemple au lieu d'un atlas 4 × 2) : `skin_kit.py decouper` / `assembler` ne
s'appliquent pas, d'où ces scripts. Sources gardées dans `android/art/skins/<id>/concept/`
(`concept_original.png`, `pieces_natives/` détourées à leur taille d'origine, `cases/`, `skin.json`).

Toujours exécuter avec `python -I` quand on lit un fichier reçu (fichiers non fiables), sur une copie extraite
dans un dossier vide.

## Pièces (fond sombre, trait noir autour des pièces)

| Script | Méthode | Utilisé pour |
|---|---|---|
| `sombre2.py BLANCS NOIRS SORTIE kqbnrp` | silhouette lue sur les BLANCS (corps clair), contour régulier, reportée sur les noirs après recalage pièce par pièce (contrôle « corps_sur_fond ») | Arctic, Amethyst (2 camps), Obsidian et Jade (blancs) |
| `noirs.py PLANCHE SORTIE ORDRE` (`PICK=1 GAP=2` sur un recadrage) | détourage autonome de pièces sombres : fermeture des fentes, intérieur bouché | Jade (noirs) |
| `trait2.py DOSSIER SORTIE ID boites.json` | fond rempli depuis les bords entre le trait noir et le corps ; colonnes des recadrages fournis (`boites.json`) | Obsidian (noirs : dessin différent des blancs) |
| `final.py SCRATCH SORTIE` | choisit la meilleure découpe par jeu, retire miettes et pointillés du liseré | les 4 |

Puis `skin_kit.py` : normalisation 256 px (`normalize`), `verifier`, `lisibilite`.

## Plateaux provisoires

`plateau.py CASES SORTIE` (variables `KD` / `KL` = luminosité des cases foncées / claires) : 1 ou 2 cases par
couleur, 8 orientations (rotation / miroir, dessin intact), jamais la même voisine, coins des coordonnées dégagés,
**taille native** (aucun agrandissement : Obsidian 944 px, Arctic 1392, Jade 640, Amethyst 976). Cases foncées
éclaircies pour les pièces noires : Obsidian 1.45, Arctic 1.2, Jade 1.3, Amethyst 1.25.
Plateaux définitifs : demander l'atlas de cases 4 × 2 (≥ 300 px par case) de `skin_brief/COMMANDE_DESSINS_V3_1.md`
puis `skin_kit.py cases` / `assembler`.

`apercu.py SCRATCH SORTIE.png obsidian,arctic,...` : aperçu d'une position sur chaque plateau.
