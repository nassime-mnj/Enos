# Edit E.N.O.S. × ETO — V5 : commande d'images ciblées à ChatGPT (plus sombres)

## Contexte
Le pilote V4 (7 s) est validé par le propriétaire. La version entière reprend sa grammaire :
- un plan par temps de la musique ;
- raccords causaux : iris → œil, roi qui passe devant la caméra, caméra qui traverse un décor, fouet dans un écran, volet en blocs de pixels.

**Ce que je demande à ChatGPT, ce sont des IMAGES FIXES séparées en calques.** C'est moi (Claude) qui les anime :
- caméra 2.5D, parallaxe et zoom ;
- volets et éclats ;
- flou de mouvement, VHS.

Tout ce qui doit bouger doit donc exister SÉPARÉMENT (personnage sans décor, objet sans table, éclats sans écran…). Ne jamais dessiner le résultat d'une action à la place de ses morceaux.

**Nouveau : tout est PLUS SOMBRE que les images précédentes.**
- Environ 75 % de l'image en noir profond.
- La lumière vient seulement des écrans et de liserés blancs fins (contre-jour, lumière rasante).
- Plus de grandes surfaces blanches : pas de damier blanc éclatant, pas de ciel clair, pas de sol brillant sur toute la largeur.

## Règles pour TOUTES les images
1. **Format vertical, la plus grande résolution possible** (1024 × 1536 ou plus). Tout ce qui compte tient dans les 85 % du centre en largeur.
2. **Noir et blanc low-key très contrasté.**
   - Noirs profonds, quelques blancs francs.
   - Grain argentique, texture photocopie des années 1990.
   - Jamais de 3D lisse ou brillante « IA ».
3. **Deux couleurs seulement, et seulement là où c'est demandé** :
   - le ROUGE de l'œil d'E.N.O.S. (#D91424) ;
   - le JAUNE de l'écran d'ETO (#F7D43A).
4. **Aucun texte, aucune lettre, aucun chiffre, aucun logo, aucun filigrane.** Aucune vraie personne, aucun visage humain.
5. **Rien de religieux ni d'occulte** : pas de croix (le roi n'a PAS de croix), pas d'auréole, d'ailes, d'autel ni de symbole.
6. **E.N.O.S. et ETO sont TOUJOURS identiques aux références** (`references/personnages/`).
   - Même costume noir, cravate fine.
   - Même télé : E.N.O.S. = télé à l'œil mécanique rouge ; ETO = télé au sourire en pixels jaunes.
   - Mêmes proportions. Seule la pose change.
7. **Calques « alpha »** : PNG avec VRAIE transparence (comme `F02_piece_silhouette.png` livré pour le pilote). Aucune ombre portée, aucun sol, aucun fond.
   - Si la transparence est impossible : fond magenta uni #FF00FF, sans ombre ni dégradé.
8. **Paires « avant / après » (états)** : même cadrage, même perspective, même position au pixel près. Seul l'état change.
9. **Décors (D)** : VIDES au centre, sol visible. J'y pose le personnage : pieds vers 85 % de la hauteur, tête vers 25 %.
10. Une image par demande, nommée exactement comme dans la liste.

Commence chaque demande par :
> *Low-key high-contrast black and white analog photograph, about 75% of the frame in deep black, light only from screens and thin hard white rim lights, silver film grain, 1990s photocopy texture, vertical portrait format, no text, no letters, no numbers, no logos, no real people, no faces, no religious symbols.*

Joins à chaque demande `references/personnages/` et `references/style/` (images du pilote V4 : c'est le rendu final visé).

---

## LOT 1 — indispensable (16 images)

### P — poses des personnages (alpha, corps entier sauf mention)
| Fichier | Prompt | Usage dans le montage |
|---|---|---|
| **P01_ENOS_autorite.png** | E.N.O.S. (TV head with red mechanical eye, black suit) in three-quarter view, one mechanical robot hand raised toward the camera in a commanding gesture, charismatic stance, full body, transparent background. | Plan héros, punch-in sur la frappe |
| **P02_ETO_narquois.png** | ETO (TV head with yellow pixel smile, black suit) in three-quarter view, leaning slightly, arms open in a mocking shrug, full body, transparent background. Silhouette clearly different from E.N.O.S. | Plan héros d'ETO, réponse à P01 |
| **P03_ENOS_de_dos.png** | E.N.O.S. seen from behind, standing still, shoulders and the back of the TV head, full body, transparent background. | Plans par-dessus l'épaule (il regarde ETO) |
| **P04_ETO_de_dos.png** | ETO seen from behind, standing still, full body, transparent background. | Contrechamp |
| **P05_ENOS_assis.png** | E.N.O.S. seated at a chess table seen from the side (facing right), one hand above the board, chair included, NO table, transparent background. | Partie face à face (avec O02) |
| **P06_ETO_assis.png** | ETO seated seen from the side (facing left), chair included, NO table, transparent background. | Partie face à face (avec O02) |

### S — états des écrans (même cadrage dans chaque paire)
| Fichier | Prompt | Usage |
|---|---|---|
| **S01_iris_ferme.png** | Extreme macro of E.N.O.S.'s mechanical lens (see reference A06), aperture blades CLOSED, only a thin red line in the center, dark metal, perfectly centered. | Ouverture de l'œil (S01 → S02) |
| **S02_iris_ouvert.png** | SAME framing, perspective and position as S01, aperture blades WIDE OPEN, red core fully visible and glowing (red only there). | Ouverture de l'œil |
| **S03_ETO_sourire.png** | Extreme macro of ETO's CRT screen, big yellow pixels forming the full smile (see reference A03 / A07), visible pixel grid, scanlines, dust on the glass, perfectly centered. | Réponse d'ETO (S03 → S04) |
| **S04_ETO_clin.png** | SAME framing, grid and position as S03, the yellow pixels now form a WINK (one eye a horizontal line), everything else identical. | Clin d'œil sur une frappe |

### O — objets isolés (alpha)
| Fichier | Prompt | Usage |
|---|---|---|
| **O01_poing_mecanique.png** | An isolated mechanical robot fist, dark metal with white rim light, seen from slightly above, ready to strike down, transparent background. | Frappe sur la table (impact en mouvement) |
| **O02_table_pendule.png** | A dark chess table seen from the side at eye level, a chessboard with pieces set up and an analog chess clock, low-key light from above, transparent background around the table. | Partie face à face, frappe du poing |
| **O03_pieces_isolees.png** | A contact sheet of 12 separate chess pieces standing upright, NOT touching each other, evenly spaced in a 4 × 3 grid: black king (no cross), queen, rook, bishop, knight, pawn; then the same six in white. Transparent background. | Pièces qui sautent, tombent, volent |
| **O04_verre_crt_intact.png** | The curved glass front of a vintage CRT screen alone, intact, with reflections and scanlines, transparent background. | Avant l'éclatement |
| **O05_eclats.png** | A contact sheet of 10 separate shards of broken CRT glass of different sizes and shapes, NOT touching each other, white edges, transparent background. | Éclatement avec trajectoires (pas une substitution) |
| **O06_ecran_parasites.png** | The inside of a vintage CRT screen showing only analog static noise, perfectly frontal, filling the image. | Derrière le verre brisé, raccords « signal » |

## LOT 2 — décors sombres et premiers plans (12 images)

### D — décors vides, sombres (opaques)
| Fichier | Prompt | Usage |
|---|---|---|
| **D02_damier_sombre.png** | An infinite checkerboard floor made of black and dark grey squares (no bright white), wet reflections, fog, a single hard spotlight from above making a circle of light in the EMPTY center, black sky. | Remplace le damier blanc trop clair |
| **D03_couloir_teles_sombre.png** | A narrow corridor whose walls are stacked vintage CRT TVs, most screens dark, a few showing faint static, one-point perspective, EMPTY floor in the center, very dark. | Plans héros et traversées |
| **D04_salle_echecs_noire.png** | A long dark tournament hall, two rows of empty tables with chessboards, a single spotlight on the EMPTY central aisle, everything else in black. | Partie face à face, plans larges |
| **D05_tunnel_cadres.png** | A tunnel made of concentric vintage CRT TV frames going deep into darkness, PERFECTLY centered, symmetrical, black screens. | Zoom à travers (comme l'arche) |
| **D06_vide_faisceau.png** | Almost total darkness, one narrow vertical shaft of hard white light falling onto a small EMPTY spot of floor in the center, dust in the light. | Isolement d'un héros, final |
| **D07_toit_ville_ecrans.png** | A dark rooftop at night, antennas and cables, a city below where windows are dim screens, fog, EMPTY rooftop center, low angle. | Plans larges, respiration |

### F — premiers plans qui passent devant la caméra (alpha)
| Fichier | Prompt | Usage |
|---|---|---|
| **F03_main_vers_camera.png** | A mechanical robot hand reaching toward the camera, fingers spread, very close, filling most of the image, transparent background. | Volet occultant (comme le roi) |
| **F04_cavalier_geant.png** | A towering black chess KNIGHT piece, matte ebony with silver rim light, entire piece, filling most of a tall portrait canvas, transparent background. | Deuxième volet occultant (forme différente du roi) |
| **F05_rangee_teles.png** | A horizontal row of stacked vintage TVs seen side-on, a very wide strip, screens dark, transparent background. | Volet horizontal |
| **F06_cables_pendants.png** | Thick black cables hanging from the top of the image, transparent background. | Avant-plan de parallaxe |
| **F07_fumee.png** | A burst of dark smoke with a few white highlights, transparent background. | Après les impacts |
| **F08_etincelles.png** | A burst of white sparks, transparent background. | Impacts métal (poing, prise) |

---

## Ce que je fais à la réception
1. Contrôle de chaque image :
   - taille, vraie transparence ;
   - paires S01/S02 et S03/S04 superposables au pixel ;
   - aucune couleur hors rouge et jaune, aucun texte.
2. Conversion en WebP dans `android/art/edit_duo/assets/` (même nommage).
3. **Version entière** : la grammaire du pilote V4 sur toute la musique.
   - Un plan par temps, deux sur les rafales.
   - Le coup brillant au début, puis les lettres E N O S une par temps et ENOS + impact + coup de feu.
   - Les nouveaux raccords : iris qui s'ouvre, clin d'œil d'ETO, poing → pièces qui sautent, écran qui éclate en vrais éclats, main et cavalier en volets.
