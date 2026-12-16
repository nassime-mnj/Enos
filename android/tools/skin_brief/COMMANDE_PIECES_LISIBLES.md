# E.N.O.S. — Commande : variantes LISIBLES des pièces

16 décembre 2026 · pour les quatre collections : **carmin**, **glorius**, **glacier**, **signature**.

## Le problème

Les pièces actuelles sont belles, mais **le roi, la dame et le fou se confondent** sur un téléphone, où une case fait
45 à 55 px. Leurs corps se ressemblent et leurs têtes aussi. Dans un jeu classique, on reconnaît une pièce **à sa
tête seule** : couronne fermée pour le roi, couronne à pointes pour la dame, tête en goutte fendue pour le fou.

Mesure (recouvrement des silhouettes réduites à 40 px, 1 = identiques) :

| Jeu | Roi / Dame : silhouette · tête | Roi / Fou | Dame / Fou |
|---|---|---|---|
| jeu classique de référence | 0,65 · 0,45 | 0,53 · 0,38 | 0,59 · 0,22 |
| carmin | 0,87 · 0,77 | 0,74 · 0,60 | 0,77 · 0,63 |
| glorius | 0,87 · 0,84 | 0,77 · 0,65 | 0,82 · 0,68 |
| glacier | **0,93 · 0,88** | 0,74 · 0,58 | 0,79 · 0,66 |
| signature | 0,89 · 0,80 | 0,78 · 0,68 | 0,76 · 0,63 |

**Objectif pour chaque paire : silhouette ≤ 0,70 et tête (45 % du haut) ≤ 0,50.**
Contrôle : `python skin_kit.py lisibilite DOSSIER`.

## Ce qu'on garde, ce qu'on refait

- Les collections actuelles **restent** : ce seront des skins au choix. On ajoute une **variante lisible** de chaque
  collection.
- **Même style** que la collection : mêmes couleurs, même épaisseur de contour, mêmes accents (carmin, or, cyan,
  bois), même socle, même éclairage. Quelqu'un qui voit les deux doit reconnaître la même famille.
- **À redessiner : le roi, la dame et le fou** (blancs et noirs). La tour, le cavalier et le pion peuvent rester tels
  quels ; une retouche est permise si elle garde l'ensemble cohérent.

## Les trois silhouettes à rendre évidentes

Chaque pièce doit se reconnaître **par sa tête seule, en ombre chinoise, à 40 px**.

| Pièce | Tête | Hauteur (fraction de la case) |
|---|---|---|
| **Roi** | La plus haute. **Couronne FERMÉE** au sommet plat ou bombé, surmontée d'**un seul fleuron central** bien détaché : losange, gemme taillée ou petit bloc. **Jamais de croix**, ni de globe surmonté d'une croix. | 0,875 |
| **Dame** | **Couronne OUVERTE à pointes** : 5 à 7 pointes nettes, chacune terminée par une perle ou une bille, plus large que la tête du roi, sans fleuron central. | 0,85 |
| **Fou** | La plus fine des trois. **Tête en goutte** (ogive étroite) avec une **fente en biais** bien visible, une petite bille au sommet et un col marqué. Corps plus mince que la dame. | 0,81 |

Règles de contraste :
- le roi a le sommet **plat / bloc**, la dame a le sommet **en dents de scie**, le fou a le sommet **pointu** ;
- **largeurs différentes** : la tête de la dame est la plus large, celle du fou la plus étroite ;
- un écart visible entre la tête et le corps (col) pour la dame et le fou ;
- aucun ornement fin qui disparaît à petite taille : de grandes formes nettes, puis les détails de la collection.

## Interdits

- **Aucune croix**, sur le roi ni ailleurs. Aucun symbole religieux, divin ou occulte.
- Pas de texte, de lettre ni de logo.
- Ne pas changer la ligne de base, ni la taille globale : les pièces se posent à la place des actuelles sans que rien
  ne bouge (gabarit `gabarits/tailles_des_pieces.png`).

## Livraison

Pour chaque collection, **deux planches** (blancs, noirs) au format du gabarit `gabarits/planche_a_joindre_1536x1024.png` :

- fond **magenta uni #FF00FF** ;
- **dans l'ordre de lecture : roi, dame, fou**, puis, si elles sont retouchées, tour, cavalier, pion ;
- chaque pièce entière, séparée des autres par le fond, sans ombre portée ni reflet au sol.

Noms : `carmin_lisible/blancs.png`, `carmin_lisible/noirs.png`, et de même pour `glorius_lisible`, `glacier_lisible`,
`signature_lisible`.

Ou bien, directement, les pièces en PNG transparent carré de 512 px : `wk.png`, `wq.png`, `wb.png`, `bk.png`,
`bq.png`, `bb.png` (+ `wr`, `wn`, `wp`, `br`, `bn`, `bp` si retouchés).

Les pièces actuelles en 512 px sont dans `pieces_actuelles/<collection>/`, comme référence de style.

## Ce que fait Claude à la réception

```
python skin_kit.py decouper carmin_lisible/blancs.png carmin_lisible --couleur w --pieces kqb
python skin_kit.py decouper carmin_lisible/noirs.png  carmin_lisible --couleur b --pieces kqb
(tour, cavalier, pion repris de la collection actuelle s'ils ne sont pas livrés)
python skin_kit.py verifier   carmin_lisible      (tailles, ligne de base, transparence)
python skin_kit.py lisibilite carmin_lisible      (roi, dame, fou distincts)
python skin_kit.py apercu     carmin_lisible
```

Les variantes validées deviennent de nouveaux skins dans Réglages › Échiquier (par exemple « E.N.O.S. Carmin ·
lisible »), avec le même plateau que leur collection.
