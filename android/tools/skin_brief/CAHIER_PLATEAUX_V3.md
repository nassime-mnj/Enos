# E.N.O.S. — Cahier des charges technique des plateaux V3

Version 3.1 · 15 décembre 2026 · s'applique aux skins **carmin**, **glorius**, **glacier**, **signature**.

> **Retour du propriétaire sur la première livraison V3** : Signature est retenu et intégré dans l'application (plateau et
> emblème), sauf sa bordure du haut. Carmin, GLORIUS et Glacier sont **refusés** : « le design est IA, il n'y a pas de vrai
> dessin sur les cases ». Des motifs géométriques générés par programme (circuits, losanges, lignes répétées à l'identique sur
> les 64 cases) ne suffisent pas. La V3.1 demande un **vrai dessin** dans les cases (§ 2, « Dessin des cases ») et assouplit
> en conséquence les limites de variation, sans toucher aux contrastes ni aux zones calmes.

Les **pièces déjà intégrées ne changent pas** (12 pièces par skin, 256 px dans l'application). Ce cahier ne concerne que
le plateau, l'emblème, le cadre et leurs ornements. Tous les assets sont **natifs** : dessinés directement aux dimensions
ci-dessous. Aucun agrandissement, aucune reprise des anciennes illustrations 768 × 512, aucun « upscale » par IA.
Le vérificateur (`python skin_kit.py verifier3 DOSSIER`) refuse un rendu qui ne respecte pas les cotes.

---

## 1. Principe d'assemblage

L'application empile les calques dans cet ordre (du fond vers l'avant) :

1. fond de la page ;
2. **cadre** : 4 bandes + 4 coins (configuration mobile OU PC) ;
3. **ornements du cadre** (calques séparés, posés sur les bandes) ;
4. **plateau** (texture 2048 × 2048, les 64 cases) ;
5. **emblème central** (calque séparé, opacité réglée par l'application) ;
6. surbrillances de jeu (dernier coup, sélection, indices, cibles, prises, échec) — dessinées par l'application ;
7. **coordonnées** a–h / 1–8 — écrites par l'application ;
8. pièces ;
9. flèches et effets.

Conséquences :

- le plateau ne contient **ni coordonnées, ni cadre, ni emblème, ni texte** ;
- le cadre ne recouvre **jamais** le plateau : il l'entoure, bord à bord, sans chevauchement ;
- tout est mis à l'échelle **uniformément** (aucun étirement, aucune répétition en mosaïque) : une bande de 96 px
  de haut pour un plateau de 2048 px reste exactement dans ce rapport quelle que soit la taille d'écran.

---

## 2. Le plateau

| Fichier | Dimensions | Format |
|---|---|---|
| `plateau/plateau_2048.png` | **2048 × 2048 px** exactement | PNG 8 bits sRGB, **opaque** (aucune transparence) |

### Grille

- 8 × 8 cases de **256 × 256 px**, sans aucun pixel de décalage : la case de colonne `c` (0 = a) et de rangée `r`
  (0 = 1) occupe `x = 256·c … 256·c + 255`, `y = 256·(7 − r) … 256·(7 − r) + 255`.
- **a1 (en bas à gauche) est une case FONCÉE**, h1 claire, a8 claire, h8 foncée. Règle : colonne + rangée paire = foncée.
- Bords de cases **nets** : la transition claire / foncée se fait entre deux pixels (aucun dégradé, aucun liseré
  anti-crénelé de plus d'1 px, aucune ligne de grille dessinée par-dessus).
- Pas de biseau, d'ombre portée ou de relief qui déborde d'une case sur sa voisine.

### Rotation du plateau

L'application retourne l'échiquier (jeu avec les Noirs) **sans tourner la texture** : seules les pièces et les
coordonnées changent de place. Comme a1 et h8 sont toutes deux foncées, la texture reste juste dans les deux sens.
Donc :

- aucun élément qui désigne un camp (« côté Blancs », flèche, haut / bas marqués) ;
- aucun texte, chiffre, lettre ou monogramme ;
- l'éclairage peut être orienté (lumière venant d'en haut), il restera le même pour les deux camps.

### Dessin des cases (V3.1)

Chaque case porte un **vrai dessin**, comme une marqueterie, une gravure ou un bas-relief faits à la main, et pas un motif
géométrique répété :

- dessin illustré (traits, ombres, volumes, matière) : bois veiné et marqueté, plaque d'armure ciselée, pierre ou métal
  gravés, architecture vue en relief… selon le skin (§ 8) ;
- **au moins 4 variantes de case claire et 4 de case foncée**, réparties pour que deux cases voisines ne soient jamais
  identiques ; un même dessin ne se répète pas à l'identique sur les 64 cases ;
- le dessin reste dans le ton de sa case : il se voit de près, mais la case se lit d'abord comme « claire » ou « foncée » ;
- méthode conseillée : générer chaque variante comme une image carrée de 1024 × 1024 (une case), la **réduire** à 256 × 256
  (réduire est permis, agrandir est interdit), puis assembler la grille 2048 au pixel près ;
- interdits : motifs de « circuit » ou de losanges tracés par programme, dégradés vides, texture de bruit, dessin identique
  partout.

| Contrainte | Valeur |
|---|---|
| Écart de luminosité entre les cases claires et foncées (moyennes, L\*) | **≥ 30** |
| Pire case claire vs meilleure case foncée (pas de recouvrement) | **≥ 20** L\* d'écart |
| Variation interne d'une case (écart type de L\*) | **≤ 12** |
| Pixels sombres d'une case claire (5ᵉ centile) | au moins **15 L\*** au-dessus de la moyenne des cases foncées |
| Pixels clairs d'une case foncée (95ᵉ centile) | au moins **15 L\*** sous la moyenne des cases claires |
| Trait le plus fin d'un motif | **4 px** (≈ 2 pixels réels sur téléphone) |
| Couleurs interdites dans les cases | jaune saturé et cyan saturé (ce sont les couleurs des surbrillances) |
| Formes interdites | pastille ou anneau centré dans une case (ce sont les cibles et les prises) |

### Zones calmes des coordonnées

L'application écrit les coordonnées **dans les cases du bord** (chiffre en haut à gauche, lettre en bas à droite,
police 9 à 12 px à 3 px du bord, dans la couleur de la case opposée). Sur les colonnes a et h et les rangées 1 et 8
(les deux, à cause de la rotation), réserver :

- un carré de **88 × 88 px** dans le **coin haut gauche** de chaque case des colonnes a et h ;
- un carré de **88 × 88 px** dans le **coin bas droit** de chaque case des rangées 1 et 8 ;
- dans ces zones : **écart type de L\* ≤ 4**, aucun motif à fort contraste.

Recommandé : appliquer la même règle à toutes les cases pour garder un rythme régulier.

### Couleurs des cases (lisibilité des pièces actuelles)

Les pièces sont déjà livrées ; le plateau s'adapte à elles. Couleurs du corps des pièces mesurées sur les fichiers
intégrés, et teintes de cases proposées (moyenne de la case, motifs compris) :

| Skin | Corps blanc | Corps noir | Case claire | Case foncée proposée | Foncée / noir | Foncée / blanc | Claire / noir |
|---|---|---|---|---|---|---|---|
| carmin | #EFDFC9 | #343333 | #E9DFCE | **#903448** | 1,66 | 5,80 | 9,54 |
| glorius | #F2C041 | #443018 | #E4D2AB | **#655240** | 1,69 | 4,37 | 8,39 |
| glacier | #BDE9F7 | #175A7E | #CDE3E7 | **#18344A** | 1,72 | 9,92 | 5,62 |
| signature | #EFD7B6 | #3E3A39 | #E6CDAA | **#936B51** | 2,39 | 3,38 | 7,32 |

Seuils (rapport de contraste WCAG entre la moyenne d'une case et le corps de la pièce) :

- case foncée / pièce noire **≥ 1,6** ; case foncée / pièce blanche **≥ 2,4** ;
- case claire / pièce noire **≥ 4,5**.

La teinte peut varier, pas ces rapports. Les cases foncées actuelles de glacier (#285773) et de glorius (#514232)
sont trop proches des pièces noires : c'est la principale correction de la V3.

---

## 3. L'emblème central

| Fichier | Dimensions | Format |
|---|---|---|
| `plateau/embleme_1024.png` | **1024 × 1024 px** | PNG RGBA, fond transparent |

- Centré sur le plateau (sur la croisée d4 / e4 / d5 / e5), il couvre au plus les 16 cases centrales.
- Dessiné **à pleine opacité** : l'application applique l'opacité indiquée dans `skin.json` (`embleme_opacite`,
  entre 0,08 et 0,22).
- Une fois posé à cette opacité, il ne doit modifier aucun pixel du plateau de plus de **8 L\*** : il se devine, il
  ne se lit pas par-dessus les pièces.
- 32 px de marge transparente sur les quatre bords de l'image ; aucune forme qui ressemble à une pastille ou à un
  anneau centré dans une case.
- Il peut être désactivé dans les réglages : le plateau doit être complet sans lui.

---

## 4. Le cadre

Deux configurations indépendantes, livrées toutes les deux. Chaque bande, chaque coin et chaque ornement est un
fichier séparé, en **PNG RGBA** (transparence autorisée, par exemple pour des découpes de l'armure ou de la
crinière), aux cotes exactes ci-dessous.

Règles communes :

- **chaque bande doit pouvoir s'afficher seule** : ses deux extrémités sont terminées proprement (embout, biseau),
  car l'application n'affiche que les bandes qui ont la place (voir les marges) ;
- quand les quatre bandes et les quatre coins sont affichés, les raccords sont invisibles : mêmes couleurs, même
  éclairage, motifs alignés sur les jonctions ;
- le bord intérieur de chaque bande touche le plateau ; prévoir un filet de transition sombre de 2 à 4 px côté
  plateau pour détacher les cases du cadre ;
- aucun texte, aucune lettre, aucun chiffre (sauf l'emplacement réservé aux coordonnées en configuration PC).

### 4.1 Configuration mobile (compacte)

Assemblage de référence : **2112 × 2240 px**, plateau posé en (32, 96).

| Fichier | Dimensions | Position dans l'assemblage | Épaisseur à l'écran (plateau de 393 px) |
|---|---|---|---|
| `mobile/bande_haut.png` | **2048 × 96** | (32, 0) | 18 px |
| `mobile/bande_bas.png` | **2048 × 96** | (32, 2144) | 18 px |
| `mobile/bande_gauche.png` | **32 × 2048** | (0, 96) | 6 px |
| `mobile/bande_droite.png` | **32 × 2048** | (2080, 96) | 6 px |
| `mobile/coin_hg.png`, `coin_hd.png`, `coin_bg.png`, `coin_bd.png` | **32 × 96** | (0, 0), (2080, 0), (0, 2144), (2080, 2144) | — |
| `mobile/ornement_haut.png`, `ornement_bas.png` | **512 × 96** | centrés sur les bandes : (800, 0), (800, 2144) | — |

Sur un téléphone en portrait, le plateau occupe toute la largeur de l'écran : **les bandes gauche et droite et les
coins ne sont pas affichés** (le cadre ne prend aucun pixel au plateau). Seules les bandes haut / bas s'affichent,
dans la place verticale libre. Les bandes latérales servent aux tablettes et aux écrans pliables.

### 4.2 Configuration PC (monumentale)

Assemblage de référence : **2560 × 2304 px**, plateau posé en (256, 128).

| Fichier | Dimensions | Position dans l'assemblage |
|---|---|---|
| `pc/bande_haut.png` | **2048 × 128** | (256, 0) |
| `pc/bande_bas.png` | **2048 × 128** | (256, 2176) |
| `pc/bande_gauche.png` | **256 × 2048** | (0, 128) |
| `pc/bande_droite.png` | **256 × 2048** | (2304, 128) |
| `pc/coin_hg.png`, `coin_hd.png`, `coin_bg.png`, `coin_bd.png` | **256 × 128** | (0, 0), (2304, 0), (0, 2176), (2304, 2176) |
| `pc/ornement_haut.png`, `ornement_bas.png` | **768 × 128** | centrés : (896, 0), (896, 2176) |
| `pc/ornement_gauche.png`, `ornement_droite.png` | **256 × 768** | centrés : (0, 768), (2304, 768) |

**Couloir des coordonnées (PC)** : sur PC, l'application peut écrire les coordonnées dans le cadre, comme sur un
échiquier de tournoi. Réserver, contre le plateau :

- une bande calme de **72 px** de large sur le bord intérieur des bandes gauche et droite (x = 184 à 255 sur la bande
  gauche, x = 0 à 71 sur la bande droite) ;
- une bande calme de **72 px** de haut sur le bord intérieur des bandes haut et bas (y = 56 à 127 en haut,
  y = 0 à 71 en bas) ;
- dans ces couloirs : teinte unie ou très peu texturée (écart type L\* ≤ 4), ornements interdits, et la couleur
  `coord_cadre_pc` de `skin.json` doit y atteindre un contraste **≥ 4,5**.

---

## 5. Marges disponibles (mesurées sur l'application actuelle)

### Android (partie des Défis, téléphone en portrait)

Le plateau est limité par la **largeur** de l'écran : il fait toute la largeur, marge latérale nulle. La place libre
est verticale.

| Écran (px CSS) | Plateau | Place verticale libre | Bandes haut + bas (96 / 2048) | Reste |
|---|---|---|---|---|
| 360 × 780 | 360 | ≈ 90 | 2 × 17 = 34 | 56 |
| 393 × 852 | 393 | ≈ 129 | 2 × 18 = 37 | 92 |
| 412 × 915 | 412 | ≈ 173 | 2 × 19 = 39 | 134 |
| 430 × 932 | 430 | ≈ 172 | 2 × 20 = 40 | 132 |
| tablette 800 × 1280 | 800 | ≈ 150 | 2 × 38 = 75 | 75 |
| pliable 673 × 841 | 511 (limité par la hauteur) | 0 (81 px libres de chaque côté) | non affichées | bandes latérales : 2 × 8 px |

Densité réelle : 1 px CSS = 2 à 3 pixels physiques. Un plateau de 393 px CSS fait ≈ 1180 pixels réels :
le 2048 est donc net sur tous les téléphones.

### PC (Arène)

Le plateau est limité par la **hauteur** de la fenêtre (hauteur − 310 px, 900 px au plus), dans une colonne centrale.

| Fenêtre | Plateau actuel | Colonne centrale | Libre de chaque côté | Avec le cadre PC (calcul) |
|---|---|---|---|---|
| 1366 × 768 | 458 | 754 | 148 | plateau 407, bandes latérales 51, bandes haut / bas 25 |
| 1920 × 1080 | 770 | 1118 | 174 | plateau 684, bandes latérales 86, bandes haut / bas 43 |
| 2560 × 1440 | 900 | 1118 | 109 | plateau 894, bandes latérales 112, bandes haut / bas 56 |

Le cadre PC coûte environ 11 % de la taille du plateau en hauteur : c'est le prix de la version monumentale, et il
sera désactivable (réglage cadre : complet / compact / aucun).

---

## 6. Conventions de nommage

Un dossier par skin, noms en **minuscules ASCII**, sans espace ni accent :

```
carmin/
  skin.json
  plateau/plateau_2048.png
  plateau/embleme_1024.png
  mobile/bande_haut.png  bande_bas.png  bande_gauche.png  bande_droite.png
  mobile/coin_hg.png  coin_hd.png  coin_bg.png  coin_bd.png
  mobile/ornement_haut.png  ornement_bas.png
  pc/bande_haut.png  bande_bas.png  bande_gauche.png  bande_droite.png
  pc/coin_hg.png  coin_hd.png  coin_bg.png  coin_bd.png
  pc/ornement_haut.png  ornement_bas.png  ornement_gauche.png  ornement_droite.png
  sources/            masters vectoriels SVG (plateau, emblème, cadres) — vivement souhaités
  apercu/             images libres pour la présentation (non intégrées)
glorius/  glacier/  signature/   même structure
```

`hg` = haut gauche, `hd` = haut droite, `bg` = bas gauche, `bd` = bas droite.
Les ornements sont facultatifs ; tous les autres fichiers sont obligatoires.

### skin.json

```json
{
  "version": 3,
  "id": "carmin",
  "nom": "E.N.O.S. Carmin",
  "case_claire": "#E9DFCE",
  "case_foncee": "#903448",
  "coord_sur_claire": "#903448",
  "coord_sur_foncee": "#E9DFCE",
  "coord_cadre_pc": "#E9DFCE",
  "embleme_opacite": 0.16,
  "surbrillances": {
    "dernier_coup": "rgba(255,205,70,.30)",
    "arrivee": "rgba(255,205,70,.50)",
    "selection": "rgba(239,23,72,.50)",
    "indice": "rgba(26,207,214,.50)",
    "cible_sur_claire": "rgba(20,10,14,.34)",
    "cible_sur_foncee": "rgba(255,255,255,.30)"
  }
}
```

- `case_claire` / `case_foncee` = couleur moyenne des cases (le vérificateur la recalcule et signale un écart) ;
  elle sert aussi aux vues qui n'affichent pas la texture (miniatures, sélecteur).
- `surbrillances` : remplacer une valeur seulement si elle se voit mal sur ce skin. Exemple : la sélection rouge
  par défaut disparaît sur les cases carmin → proposer une sélection ivoire ou or pour **carmin**.
  Règle : chaque surbrillance posée sur chaque type de case doit s'écarter d'au moins **12** (ΔE) de la case nue.

---

## 7. Contraintes de rendu

| Point | Exigence |
|---|---|
| Format de livraison | PNG 8 bits par canal, sRGB, sans profil exotique ; RGB opaque pour le plateau, RGBA pour le reste |
| Vectoriel | Motifs construits en vectoriel (SVG maîtres dans `sources/`), rendus nativement à la taille demandée |
| Redimensionnement | Interdit : ni agrandissement, ni reprise des anciennes illustrations ; l'application fabrique elle-même ses versions WebP (1536 px pour le téléphone, 2048 px pour le PC) |
| Poids | ≤ 8 Mo par PNG maître ; le plateau doit encore tenir en ≤ 900 Ko une fois en WebP qualité 90 (éviter le bruit et le grain) |
| Bruit, grain, flou | Pas de grain photo, pas de flou de profondeur, pas de texture bruitée (illisible et lourde en WebP) |
| Lumière | Une seule source de lumière cohérente (haut gauche) pour le plateau, le cadre et les ornements |
| Transparence | Bords de découpe propres, sans halo blanc ni frange colorée ; pixels totalement transparents = RGB à 0 |
| Texte | Aucun texte, aucune signature, aucun filigrane, aucun logo de marque existante |
| Surbrillances | Rien dans le plateau qui imite une surbrillance : pas de jaune ni de cyan saturés, pas de rouge vif concentré, pas de pastille centrée |

---

## 8. Direction artistique par skin

Les motifs forts vont sur le **cadre**, les **coins** et l'**emblème** ; dans les cases, ils deviennent une gravure
dessinée, dans le ton de la case (voir le § 2, « Dessin des cases »).

| Skin | Plateau (cases) | Cadre, coins, ornements | Emblème |
|---|---|---|---|
| **carmin** (E.N.O.S.) | Ivoire et carmin, plaques d'armure ciselées en relief, jointures, rivets, éraflures | Plaques d'armure articulées, masques robotiques aux coins (visière, fente lumineuse) | Masque robotique de face |
| **glorius** | Ivoire et brun profond, marqueterie de bois précieux, crinières et feuillages gravés, filets dorés | Lions impériaux aux coins, frises et ornements dorés, bronze | Tête de lion impérial |
| **glacier** (ETO) | Bleu pétrole et ivoire froid, architecture en relief (façades, piliers, nervures) gravée dans la pierre ou le verre | Architecture cybernétique : piliers, nervures, conduits lumineux cyan | Structure géométrique (noyau, réseau) |
| **signature** | Bois clair et bois foncé, veinage, incrustations de vagues (seigaiha) | Bois laqué, fleurs (cerisier, pivoine), vagues | Fleur ou vague stylisée |

### Interdits (refus systématique)

- **Aucun symbole religieux, divin, démoniaque ou occulte** : pas de croix (y compris sur une couronne ou un
  globe), pas de fleur de lys, pas d'auréole ni de rayons « célestes » derrière une figure, pas d'ange, pas d'aile
  sacrée, pas de pentagramme ni d'étoile à cinq branches inscrite, pas d'œil dans un triangle, pas de runes.
- **carmin** : pas de cornes, pas de masque démoniaque (oni), pas de crâne.
- **glorius** : les lions et les couronnes oui, mais couronnes sans croix ni globe crucifère ; pas d'aigle
  héraldique d'un pays existant, pas d'armoiries réelles.
- **signature** : pas de torii, pas d'ensō, pas de manji, pas de mitsudomoe ni d'autre emblème de sanctuaire ou de
  temple ; pas de kanji ni de kana (c'est du texte).
- Aucun logo, aucune marque, aucune ressemblance avec un produit existant (jeu, plateforme d'échecs, studio).

---

## 9. Livraison et contrôle

**Voie conseillée depuis la V3.1 : `COMMANDE_DESSINS_V3_1.md`.** ChatGPT dessine les cases (atlas 4 × 2), l'emblème et
les morceaux du cadre (ornement, embout, segment) ; Claude assemble le plateau exact et les bandes avec `skin_kit.py`
(`cases`, `cadre`, `assembler`). La livraison d'un dossier complet (ci-dessous) reste possible.

1. Un dossier par skin, structure du § 6, zippé ensemble.
2. Contrôle : `python skin_kit.py verifier3 carmin/` (vérifie toutes les cotes, la grille, la parité des cases,
   la netteté des bords, les zones calmes, les contrastes avec les pièces, les surbrillances, l'emblème, les
   raccords du cadre) puis `python skin_kit.py apercu3 carmin/` (assemblages mobile et PC avec les pièces, les
   coordonnées et les surbrillances).
3. Gabarits fournis dans `gabarits_v3/` : plateau 2048 (grille, zones calmes, emplacement de l'emblème), assemblage
   mobile 2112 × 2240 et assemblage PC 2560 × 2304, aux cotes exactes, à utiliser comme calques de construction.
