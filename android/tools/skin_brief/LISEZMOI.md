# Skins de pièces et de plateaux pour E.N.O.S.

Ce dossier explique ce qu'il faut produire pour habiller l'échiquier de l'application E.N.O.S. (Android et PC) :
**des jeux de pièces plats, nets et lisibles**, dans l'esprit des jeux « plats » des grands sites d'échecs, et **les couleurs de plateau** qui vont avec.
Le premier jeu sera **l'identité d'E.N.O.S.** ; les suivants seront des variantes (autres couleurs, autres ambiances).

## 1. Règles à respecter absolument

- **Dessin original.** Le style peut ressembler à celui des sites connus (plat, contour net, une seule ombre), mais **ne copie ni ne décalque** aucun jeu existant (Chess.com « Neo », Lichess, jeux vendus sur les banques d'images…). Silhouettes à nous.
- **Pas de croix sur le roi** (règle de la maison : aucun symbole religieux) : couronne avec un fleuron, un losange, une boule ou une pointe.
- **Pas de texte, de lettre ni de logo** dans les pièces.
- **Même taille que le jeu actuel** : chaque pièce occupe la même hauteur et pose sur la même ligne de base (voir §3). C'est ce qui permet de changer de skin sans que rien ne bouge.
- **Lisible à 40 pixels** (petit téléphone) : formes simples, pas de détails fins, contour assez épais.

## 2. Style « plat »

- Aplats de couleur, **un contour foncé d'épaisseur constante** (≈ 3 % de la case), **une seule nuance d'ombre** au maximum (un côté de la pièce un peu plus sombre).
- Aucun dégradé, aucune lueur, aucune texture, aucun reflet brillant, pas d'ombre portée sur le sol (l'application gère les effets).
- Blancs : clairs (crème, ivoire…) avec contour foncé. Noirs : foncés (anthracite, encre…) avec un contour encore plus sombre et un petit liseré clair si besoin pour rester visibles sur les cases foncées.
- Les deux camps ont **exactement les mêmes silhouettes** ; seules les couleurs changent.
- Pièces vues de face, légèrement de trois quarts autorisé pour le cavalier (tourné vers la gauche).

## 3. Format des fichiers

| Fichier | Pièce |
|---|---|
| `wk.png` / `bk.png` | Roi blanc / noir |
| `wq.png` / `bq.png` | Dame |
| `wr.png` / `br.png` | Tour |
| `wb.png` / `bb.png` | Fou |
| `wn.png` / `bn.png` | Cavalier |
| `wp.png` / `bp.png` | Pion |

- PNG **carré, fond transparent, 512 × 512 px** (256 au minimum). Une pièce par fichier, centrée.
- **Tailles** : voir `gabarits/1_tailles_des_pieces.png`. Hauteur de la pièce en fraction du côté de la case :
  roi 87,5 %, dame 85 %, fou 81 %, cavalier 79,5 %, tour 74 %, pion 66 %.
  **Ligne de base commune** : le bas de chaque pièce est à 95,7 % depuis le haut (≈ 22 px de marge en bas sur 512).
- Si les pièces sont dessinées en vectoriel (Figma, Illustrator, Inkscape), joindre aussi les **SVG** : c'est le mieux.

**Pièces spéciales (facultatives)**, utilisées par le mode Variantes : `we`/`be` R.E.I.N.E (dame « électrique »), `wg`/`bg` Baril du fou (un fou qui sort d'un tonneau), `wm`/`bm` Méga Chevalier (cavalier cuirassé, plus grand), `ws`/`bs` Armée de pions (pion soldat casqué). Même style, tailles dans le gabarit.

## 4. Le plateau

Plateau **plat** : deux couleurs de cases, rien d'autre. Remplir `skin_modele.json` (le renommer `skin.json`) :

- `case_claire`, `case_foncee` : couleurs `#RRGGBB` des cases ;
- `coord_claire`, `coord_foncee` : couleur des coordonnées écrites sur les cases claires / foncées (en général la couleur de la case opposée) ;
- facultatif : `dernier_coup`, `selection` (jaune par défaut), `indice` (cyan), `echec` (rouge) si le skin demande d'autres teintes.

À vérifier sur `gabarits/3_plateau_et_surbrillances.png` : le jaune du dernier coup, le cyan de l'indice et le rouge de l'échec doivent rester visibles sur les deux couleurs de cases, et **les pièces blanches comme noires doivent se lire sur les deux cases**.
Une texture (bois plat, papier…) est possible en option : deux carrés `case_claire.png` / `case_foncee.png` de 256 × 256 px, **raccordables** (sans couture).

## 5. Idées de skins (après l'identité)

| Nom | Cases claires / foncées | Ambiance des pièces |
|---|---|---|
| **E.N.O.S.** (identité) | crème `#E9E2D4` / bordeaux `#7A1F2B` | ivoire et anthracite, une touche de rouge E.N.O.S. `#D71F3A` |
| ETO Néon | glacier `#CFE9F2` / bleu nuit `#1D5C7A` | blanc et bleu marine, liseré cyan |
| GLORIUS | sable `#E8D9B0` / brun noir `#3A2F1E` | ivoire et noir avec filets dorés plats |
| Obsidienne (mode sombre) | gris `#6E6A75` / quasi noir `#2B2930` | perle et charbon, contour clair sur les noirs |
| Bois plat | `#EBD3AE` / `#A87A55` | crème et brun chocolat |

Ce ne sont que des points de départ : proposer d'autres palettes est bienvenu.

## 6. Comment livrer

Un dossier par skin : les 12 PNG (+ SVG si possible) + `skin.json`, puis un zip.
Avec ChatGPT, il est plus simple de livrer **des planches** (voir `PROMPTS_CHATGPT.md`) : une planche des 6 pièces blanches, une des 6 noires, sur fond magenta uni. L'outil découpe la planche, retire le fond et remet chaque pièce exactement à la bonne taille :

```
pip install pillow numpy
python outils/skin_kit.py decouper planche_blancs.png mon_skin --couleur w
python outils/skin_kit.py decouper planche_noirs.png  mon_skin --couleur b
python outils/skin_kit.py verifier mon_skin
python outils/skin_kit.py apercu   mon_skin        # -> mon_skin/apercu.png (position de départ)
```

`exemple/` montre le résultat attendu avec un jeu factice (formes géométriques, uniquement pour la mise en page).
