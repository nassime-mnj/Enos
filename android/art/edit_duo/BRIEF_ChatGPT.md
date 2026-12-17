# Edit noir et blanc « E.N.O.S. × ETO » — commande d'images pour ChatGPT

Ce dossier sert à fabriquer un **edit vertical (9:16) en noir et blanc**, dans l'esprit des fins d'edits d'échecs : silhouettes, découpes avec contour blanc, zooms extrêmes, lettres géantes, impact frames.
**ChatGPT dessine les éléments séparés ; Claude fait le montage** : il les découpe, les anime (zooms, glissés, tremblements, flashs), ajoute le grain, la trame, les sons et la voix.
L'edit sera **réutilisable** : les mêmes éléments serviront pour d'autres vidéos.

## Ce qu'il y a dans le ZIP
- `references_personnages/` : à quoi ressemblent les deux IA.
  - **E.N.O.S.** : un objectif / œil mécanique rond, anneau métallique, cœur ROUGE. Il est froid, il observe et contrôle.
  - **ETO** : un robot rond à écran, visage simple en pixels (deux yeux, un sourire) CYAN sur une grille. C'est le professeur, calme et lucide.
- `references_style/` : 5 plans tirés d'un edit qui m'a plu (silhouette dans une porte lumineuse, silhouette en costume, découpe avec contour blanc sur une trame, zooms extrêmes sur un œil).
  - **Ne reprendre que le STYLE** : cadrage, contraste, grain, trame, contour blanc.
  - Ne jamais reprendre une personne, un visage ni un logo de ces images.

## Règles pour TOUTES les images
1. **Noir et blanc, très contrasté**, grain argentique léger, rendu photo / photocopie de 1990 (pas de 3D lisse, pas de rendu « IA » brillant).
   - **Une seule couleur permise** : le rouge du cœur d'E.N.O.S. ou le cyan de l'écran d'ETO, et seulement là. Je peux l'enlever au montage.
2. **Fond transparent** (PNG). Si ce n'est pas possible : **fond magenta uni #FF00FF**, sans ombre portée sur le fond, sans dégradé.
3. **Aucun texte, aucune lettre, aucun chiffre, aucun logo, aucun filigrane** dans l'image (sauf les lettres demandées en 12).
4. **Aucune vraie personne**, aucun visage humain reconnaissable : les humains sont des silhouettes ou des corps sans visage (la tête est une télé).
5. Rien de religieux ni d'occulte (pas d'auréole, d'ailes, de symboles).
6. Grande taille : **2048 px** sur le plus grand côté. Le sujet entier dans le cadre, avec un peu de marge (je découpe moi-même).
7. Pas de contour blanc autour du sujet : je l'ajoute au montage pour régler son épaisseur.
8. **Une image par demande**, nommée comme dans la liste (ex. `A01_costume_tv_ETO.png`).

## La liste (prompts en anglais, à copier tels quels)
Commence chaque demande par la phrase de style :
> *High-contrast black and white photograph, analog film grain, 1990s photocopy collage aesthetic, cinematic lighting, no text, no logos, no real people, transparent background (or flat #FF00FF magenta if transparency is impossible), 2048 px.*
Joins les images de `references_personnages/` pour les demandes qui montrent E.N.O.S. ou ETO.

| Fichier | Prompt |
|---|---|
| **A01_costume_tv_ETO.png** | A man in a sharp black suit and tie, full body, walking slightly toward the camera, hands in pockets. Instead of a head he has an old CRT television. On the TV screen: ETO's face (simple pixel face, two eyes and a smile, cyan, on a grid — see reference). Only the screen glows cyan; everything else is black and white. |
| **A02_costume_tv_ENOS.png** | Same suited man with a CRT television for a head, standing still, facing the camera, slightly low angle (he looks powerful). On the screen: E.N.O.S.'s red mechanical eye (see reference) filling the screen. Only the eye is red. |
| **A03_ETO_dans_la_tele.png** | Front view of a single vintage CRT TV set on the floor, slightly turned. On the screen, ETO's pixel face looking straight at us, scanlines, slight glow (cyan only on the screen). |
| **A04_mur_de_teles_ENOS.png** | A wall of about 20 stacked vintage TVs of different sizes, arranged in an arc with an EMPTY space in the middle. Every screen shows E.N.O.S.'s red eye, and every eye looks TOWARD THE CENTER of the arc (the pupils point to the empty middle). |
| **A05_porte_lumineuse.png** | A dark room, an open door with blinding white light behind it, and in the doorway the silhouette of a man in a suit with a TV for a head (backlit, pure black shape). Not transparent: full frame, vertical 9:16. |
| **A06_oeil_ENOS_macro.png** | Extreme macro close-up of E.N.O.S.'s mechanical eye: concentric metal rings, aperture blades, and in the center the reflection of a chessboard. Square, fills the frame. Only the core is red. |
| **A07_ecran_ETO_macro.png** | Extreme macro close-up of ETO's screen: visible pixels and grid, one pixel eye filling the frame, scanlines, dust on the glass. Cyan only on the pixels. |
| **A08_dos_a_dos.png** | Two suited men with TV heads standing back to back, arms crossed: the left screen shows E.N.O.S.'s red eye, the right screen shows ETO's cyan pixel face. Full body, poster pose, low angle. |
| **A09_mains_robot.png** | Two mechanical robot hands reaching toward each other from the left and right edges (separate fingers, cables at the wrists), almost touching in the center. No background. |
| **A10_couloir_serveurs.png** | Endless corridor of server racks with blinking lights, one-point perspective, fog. Full frame, vertical 9:16 (background). |
| **A11_sol_damier.png** | Infinite black and white checkerboard floor in strong perspective toward a horizon, fog at the horizon, empty sky (background, vertical 9:16). |
| **A12_lettres_E_N_O_S.png** | The four capital letters E, N, O, S drawn SEPARATELY on one sheet (a 2×2 grid, lots of space between them), huge, heavy condensed font, cracked chrome-metal texture in black and white, slight red glow at the cracks. |
| **A13_planetes_echiquier.png** | Two planets floating side by side: one covered with a black and white chessboard pattern, the other with circuit-board patterns, craters, rim light. No background. |
| **A14_roi_monolithe.png** | A giant chess king piece as a monolith, cracked, cables coming out of the cracks, seen from below. No background. |
| **A15_tele_qui_se_brise.png** | A CRT TV screen shattering outward from the center (glass shards flying), the screen showing static noise. No background. |
| **A16_cables_couronne.png** | A tangle of black cables forming a crown shape, sparks at a few connectors (no religious symbol). No background. |
| **A17_foule_d_ecrans.png** | A crowd of silhouettes seen from behind, all with TV heads, all looking at a stage far away that is lit by a single spotlight. Full frame, vertical 9:16. |
| **A18_textures.png** | One sheet of overlay textures, black on white, separated: torn paper edges (6 strips), ink splatters (6), halftone dot gradients (3), scratched film strips (3). |

## Autres idées (si tu as encore des demandes, ce sont des bonus)
- ETO qui « débranche » une prise et l'écran d'E.N.O.S. s'éteint (deux images : avant et après).
- Les pièces d'échecs vues À TRAVERS l'objectif d'E.N.O.S. (déformation fish-eye).
- Un échiquier dont les cases sont des petits écrans allumés.
- Le reflet d'ETO dans l'œil d'E.N.O.S.
- Un câble qui relie la tête-télé d'ETO à celle d'E.N.O.S.

## Ce que je fais ensuite (Claude)
- Je découpe les images (ou j'enlève le magenta), j'ajoute le contour blanc et la trame, et je règle le noir et blanc.
- Je monte l'edit en 1080 × 1920, 60 images par seconde :
  - porte lumineuse et silhouette ;
  - zoom extrême dans l'œil d'E.N.O.S. ;
  - lettres **E — N — O — S** une par une, chacune sur un mot de la voix « monstre », puis **ENOS** au centre avec une **impact frame** (image inversée et flash) ;
  - mur de télés qui regardent vers ETO ;
  - ETO en costume, glissés et zooms ;
  - planètes-échiquiers, plan dos à dos, coupe au noir.
- La voix grave « monstre » (E, N, O, S puis ENOS) est générée à part (ElevenLabs), avec l'accord du propriétaire.
