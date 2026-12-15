# E.N.O.S. — Commande de dessins V3.1 (plateaux)

15 décembre 2026 · complète `CAHIER_PLATEAUX_V3.md`.

## Le principe : tu dessines, Claude assemble

Les générateurs d'images ne savent pas tenir une grille exacte de 8 × 8 (l'illustration validée avait 7 colonnes) ni
dépasser 1536 px. On sépare donc les rôles :

- **ChatGPT dessine** des morceaux à grande taille : cases, emblème, morceaux du cadre ;
- **Claude assemble** avec `skin_kit.py` : grille 2048 au pixel près, cases réparties sans que deux voisines se
  ressemblent, coins des coordonnées dégagés par rotation automatique, bandes du cadre montées bout à bout, contrôle
  complet (`verifier3`). Tout est **réduit**, jamais agrandi.

Les pièces ne changent pas. **Signature** est déjà intégré (plateau et emblème) : pour lui, seule une nouvelle bordure
du haut est éventuellement à dessiner (planche 3).

La direction artistique est celle de l'illustration validée (`references/reference_validee.png`) : peinture plate et
nette, vrai dessin dans chaque case, cadres travaillés. Interdits du cahier (§ 8) : aucun symbole religieux, **aucune
fleur de lys** (les concepts GLORIUS en ont : à remplacer), pas de cornes, pas de texte, pas de logo.

## Trois planches par skin

Pour chaque skin (`carmin`, `glorius`, `glacier`), livrer ces trois images. Chacune est une image générée seule, au
format indiqué. Pas de recadrage ni d'agrandissement après coup.

### Planche 1 — `cases_atlas.png` (1536 × 768 ou plus)

- Grille de **4 colonnes × 2 rangées** de cases carrées de même taille, séparées par un filet fin ; rien d'autre sur
  l'image.
- **Rangée du haut : 4 cases claires différentes. Rangée du bas : 4 cases foncées différentes.**
- Chaque case est un **vrai dessin** qui remplit son carré, dans le ton de la case :
  - carmin : plaques d'armure ciselées, jointures, rivets, éraflures ;
  - glorius : marqueterie de bois précieux, crinières et feuillages gravés, filets dorés ;
  - glacier : architecture en relief (façades, piliers, nervures), pierre ou verre gravés.
- **Les coins haut gauche et bas droit de chaque case restent calmes** (environ un tiers du côté, sans trait) :
  l'application y écrit les coordonnées. Le plus simple : faire courir le dessin le long de la diagonale bas gauche →
  haut droit.
- Pas de pastille ni d'anneau au centre d'une case (c'est la marque des coups possibles), pas de jaune vif ni de cyan
  vif dans les cases.
- Cases foncées **assez claires pour qu'une pièce noire s'y lise** :
  - carmin : carmin moyen (#9F2D40 environ), pas bordeaux noir ;
  - glorius : brun moyen (#655240 environ) ;
  - glacier : bleu pétrole (#18344A environ).

  Le contrôle mesure le contraste ; une correction légère de luminosité est possible à l'assemblage.
- Taille : chaque case fait **au moins 300 px** dans l'image (cases de 384 px pour une image de 1536 × 768).

### Planche 2 — `embleme.png` (1024 × 1024)

- L'emblème **seul**, centré, sur un **fond magenta uni #FF00FF** (ou transparent), sans aucun autre élément.
- Le dessin occupe au moins 700 px sur son grand côté.
- Aplats nets : pas de lueur, d'ombre portée ou de dégradé qui se fond dans le fond (le magenta est retiré automatiquement).
- Il sera posé en filigrane au centre du plateau (10 % d'opacité environ) : un dessin lisible en silhouette, sans détail fin.

### Planche 3 — `cadre_haut.png` (1536 × 1024), et `cadre_bas.png` si le bas diffère

Sur un **fond magenta uni #FF00FF**, trois morceaux **séparés** (ils ne se touchent pas), tous de **la même hauteur,
au moins 192 px** :

1. **en haut, centré : l'ornement central** de la bordure (cartouche, couronne sans croix, fleur…), environ 1024 × 192 ;
2. **en bas à gauche : l'embout gauche** de la bordure, environ 384 × 192 ; l'embout droit sera son reflet ;
3. **en bas à droite : un segment de bordure à répéter**, environ 512 × 192 ; il est posé bout à bout en alternant avec
   son reflet, donc ses bords gauche et droit doivent se raccorder en miroir (frise symétrique, filets horizontaux
   continus).

- Les trois morceaux ont les mêmes filets, aux mêmes hauteurs, pour que la bordure se lise d'une seule pièce.
- Le bord bas des morceaux (côté plateau) porte un filet sombre de 4 à 8 px.
- Sans `cadre_bas.png`, la bordure du bas est la bordure du haut retournée.
- Sur téléphone, la bordure mesure environ 18 px de haut : de grandes formes lisibles plutôt que des détails fins.

## Ce que fait Claude à la réception

```
python skin_kit.py cases   carmin/cases_atlas.png  src/carmin/cases --grille 4x2
cp carmin/embleme.png src/carmin/embleme.png
python skin_kit.py cadre   carmin/cadre_haut.png   src/carmin/cadre
python skin_kit.py assembler src/carmin  carmin  carmin  [--foncees 1.15]
python skin_kit.py apercu3 carmin
```

Le plateau 2048 au pixel près, l'emblème 1024 et les bandes 2048 × 96 sortent du kit, contrôlés par `verifier3` ;
les aperçus mobile et PC sont envoyés au propriétaire pour validation avant toute intégration.

Exemple déjà réalisé : l'atlas `atlas_cases_crimson.png` du kit V3.1 donne un plateau Carmin valide (grille exacte,
vrai dessin, coordonnées dégagées, contraste case foncée / pièce noire 1,77 après éclaircissement de 15 %).
