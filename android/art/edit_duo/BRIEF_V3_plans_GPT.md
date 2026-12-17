# Edit E.N.O.S. × ETO — V3 : commande des PLANS à ChatGPT

## Ce qui change
- **E.N.O.S. et ETO restent nos personnages détourés** (déjà faits : costume + tête-télé). Je les pose moi-même dans les plans.
- **Tout le reste devient des plans dessinés par toi (ChatGPT)** : des images pleines, verticales, avec un vrai décor, de la profondeur et de la lumière. Je ne fabrique plus de décor à partir de morceaux.
- **Le montage suit la musique à la frappe près** : un plan dure de 0,35 à 1,4 seconde. Chaque plan sera donc vu très vite, plusieurs fois et sous des cadrages différents. Il doit se lire en un coup d'œil : UN sujet fort, une composition simple, un contraste violent.
- **Les téléviseurs ne bougent pas** : ils sont posés, fixes. Seuls la caméra, les mains, les pièces, les éclats, les étincelles et la fumée bougent.

## Règles pour TOUTES les images
1. **Format vertical, la plus grande résolution possible** (idéalement 1024 × 1536 ou plus). Garde tout ce qui compte dans les 85 % du centre, en largeur, car je recadre en 9:16.
2. **Noir et blanc très contrasté.** Noirs profonds, blancs francs, grain argentique, rendu photo / photocopie des années 1990. Pas de 3D lisse ni de rendu brillant « IA ». Les références de `references/style/` montrent le rendu attendu.
3. **Deux couleurs seulement, et seulement là où on les demande** :
   - le ROUGE de l'œil d'E.N.O.S. (#D91424) ;
   - le JAUNE de l'écran d'ETO (#F7D43A).
   Partout ailleurs : noir et blanc pur.
4. **Aucun texte, aucune lettre, aucun chiffre, aucun logo, aucun filigrane.** Les écrans et les panneaux sont vides, pleins de bruit ou d'un motif.
5. **Aucune vraie personne, aucun visage humain.** Les humains sont des silhouettes de dos, ou des corps en costume dont la tête est une télé.
6. Rien de religieux ni d'occulte : pas d'auréole, d'ailes, de symboles, d'autel, de croix.
7. **Les plans « décor » (D) sont VIDES** : pas de personnage au centre. J'y pose E.N.O.S. ou ETO.
   - Sol bien visible, la place du personnage est au centre.
   - Ses pieds seront vers 85 % de la hauteur, sa tête vers 25 %.
   - Lumière principale du haut et de face, pour que mon personnage détouré colle à la scène.
8. **Les éléments « premier plan » (F) sont sur fond magenta uni #FF00FF** : aucune ombre sur le fond, aucun dégradé. Je les détoure pour les faire passer devant la caméra (volets, occlusions).
9. Une image par demande, nommée comme dans la liste (ex. `D01_salle_de_controle.png`).

Commence chaque demande par cette phrase :
> *High-contrast black and white photograph, analog film grain, 1990s photocopy collage aesthetic, deep blacks, cinematic hard light, vertical portrait format, no text, no letters, no numbers, no logos, no real people, no faces.*

Joins `references/personnages/` (pour l'échelle et la lumière) et `references/style/` à chaque demande.

## D — décors vides (j'y pose E.N.O.S. ou ETO)
| Fichier | Prompt |
|---|---|
| **D01_salle_de_controle.png** | A dark control room, a huge wall of old CRT monitors facing the camera, all showing static noise, an EMPTY space on the floor in the center foreground, low camera angle, hard top light. |
| **D02_toit_nuit.png** | A rooftop at night, antennas and cables, a city below where every window is a glowing screen, fog, EMPTY rooftop center, low angle. |
| **D03_salle_echecs_vide.png** | A long tournament hall, two rows of empty tables with chessboards and pieces set up, empty chairs, one central aisle leading to the camera, EMPTY aisle, single spotlight. |
| **D04_ascenseur.png** | Inside an old metal elevator, doors opening toward the camera, harsh light from above, EMPTY cabin. |
| **D05_escalier_spirale.png** | A spiral staircase seen from the bottom, a landing in the foreground, EMPTY, strong backlight from above. |
| **D06_plateau_tv.png** | A television studio: a big studio camera on the side, cables on the floor, a single spotlight making a circle of light on an EMPTY stage. |
| **D07_rue_pluie.png** | A narrow street at night in the rain, wet asphalt reflections, huge blank screens on the buildings (no text), EMPTY sidewalk in the center. |
| **D08_vide_echiquier_geant.png** | An infinite checkerboard floor in fog, giant chess pieces (king, queen, rook) standing far away on the horizon as silhouettes, EMPTY foreground. |
| **D09_couloir_tele.png** | A narrow corridor whose walls are made entirely of stacked CRT TVs showing static, one-point perspective, EMPTY floor in the center. |
| **D10_pont_cables.png** | A metal catwalk above a dark industrial void full of hanging cables, EMPTY catwalk leading to the camera. |

## I — inserts d'action (plans très courts, sans personnage)
| Fichier | Prompt |
|---|---|
| **I01_pendule_frappe.png** | Extreme close-up of a mechanical robot hand slamming the button of an analog chess clock, motion lines in the hand, chess pieces on the table jumping. |
| **I02_tour_pose.png** | Top-down close-up of a black rook landing hard on a square of a chessboard, a burst of dust from the impact. |
| **I03_roi_tombe.png** | Low-angle macro of a white king falling over on a chessboard, frozen mid-fall, hard rim light. |
| **I04_cavalier_macro.png** | Side macro of a black knight piece, rim light outlining it, pitch black background. |
| **I05_pion_eclate.png** | A pawn exploding into fragments on a chessboard, frozen in time, fragments flying toward the camera. |
| **I06_prise_arrachee.png** | Close-up of a thick power plug being ripped out of a socket by a robot hand, a burst of sparks. |
| **I07_poing_table.png** | A robot fist smashing a table, chess pieces flying up in the air, frozen. |
| **I08_ecran_neige.png** | Extreme close-up of a CRT screen full of static noise, visible scanlines and curved glass. |
| **I09_oscilloscope.png** | An old oscilloscope screen showing one sharp waveform peak, no numbers, dark room. |
| **I10_objectif_ferme.png** | Macro of E.N.O.S.'s mechanical lens (see reference `A06`) with its aperture blades CLOSED; the red core shows only as a thin red line. |
| **I11_oeil_ENOS_ouvert.png** | Same lens, aperture blades WIDE OPEN, the red core fully visible and glowing (red only there). |
| **I12_ETO_pixel_clin.png** | Macro of ETO's screen: big yellow pixels forming one eye that winks (half closed), scanlines, dust on the glass (yellow only on the pixels). |
| **I13_tele_fixe_ETO.png** | One vintage CRT TV standing still on the floor, facing the camera, ETO's yellow pixel smile on the screen (see reference `A03`), nothing moves. |
| **I14_verre_brise_fige.png** | A CRT screen glass shattering outward, frozen mid-air, shards flying toward the camera, static noise behind. |

## M — monde et échelle (plans larges)
| Fichier | Prompt |
|---|---|
| **M01_mur_yeux_face.png** | A huge wall of stacked vintage TVs filling the whole frame, every screen showing the same red mechanical eye looking straight at the camera (red only on the eyes). |
| **M02_stade_teles.png** | A stadium seen from behind the crowd: thousands of silhouettes with TV heads raising their arms toward a single lit stage far away. |
| **M03_ville_ecrans.png** | A night city skyline where every window is a screen; on the tallest tower a giant red mechanical eye (red only there). |
| **M04_echiquier_ecrans.png** | A chessboard seen from straight above where every square is a small glowing CRT screen; a few squares show a yellow pixel smile, one shows a red eye. |
| **M05_tunnel_cadres.png** | A tunnel made of concentric CRT TV frames going deep into darkness, perfectly centered (for a zoom through). |
| **M06_tempete_pieces.png** | A storm of chess pieces swirling in a dark sky above a checkerboard floor. |

## F — premiers plans sur magenta #FF00FF (ils passent devant la caméra)
| Fichier | Prompt |
|---|---|
| **F01_rangee_teles.png** | A horizontal row of stacked vintage TVs seen side-on, very wide strip, on a flat magenta #FF00FF background. |
| **F02_piece_silhouette.png** | A giant black chess king silhouette, very close, filling most of the image, on a flat magenta #FF00FF background. |
| **F03_main_vers_camera.png** | A mechanical robot hand reaching toward the camera, fingers spread, on a flat magenta #FF00FF background. |
| **F04_poussiere.png** | A burst of dust and smoke, white on a flat magenta #FF00FF background. |
| **F05_etincelles.png** | A burst of sparks, white, on a flat magenta #FF00FF background. |
| **F06_cables_pendants.png** | Thick black cables hanging from the top of the image, on a flat magenta #FF00FF background. |

## Ce que je fais ensuite (Claude)
- Je recadre en 1080 × 1920, je règle le noir et blanc (rouge et jaune seuls), je pose E.N.O.S. et ETO dans les décors D, avec une ombre de contact et la même lumière.
- **Rythme** :
  - un plan par temps dans les parties pleines, deux plans par temps sur les rafales, et des plans de deux temps seulement dans le creux ;
  - chaque impact (pièce posée, poing, prise arrachée, verre brisé, fermeture de l'œil) tombe sur une frappe grave mesurée de la musique ;
  - les lettres E N O S tombent une par temps sur la cassure, puis ENOS entier avec l'impact frame et le coup de feu.
- Mouvements de caméra courts (poussée, fouet, secousse amortie), flou de mouvement réel, VHS fort qui brouille selon la vitesse. **Les télés restent fixes.**
- Les éléments F passent devant la caméra pour enchaîner deux plans (volet), au lieu de couper au hasard.

## Ordre conseillé si tu ne peux pas tout faire
Fais d'abord : **D01, D03, D09, I01, I02, I05, I06, I07, I08, I10, I11, I12, I13, I14, M01, M02, M05, F01, F02, F04**. Les autres viennent ensuite.
