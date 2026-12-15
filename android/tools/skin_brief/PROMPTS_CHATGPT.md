# Prompts pour ChatGPT (génération d'images)

Mode d'emploi : une conversation par skin. Envoyer d'abord le **prompt de style**, puis la planche des blancs en joignant
`gabarits/2_planche_a_joindre_1536x1024.png`, puis celle des noirs **dans la même conversation** (mêmes silhouettes).
Format demandé : **1536 × 1024 (paysage)**. Si une pièce déborde, se colle à une autre ou si le fond n'est pas uni, redemander juste cette planche.
Le gabarit sert à montrer l'emplacement et la taille de chaque pièce : les traits blancs et les noms ne doivent PAS apparaître sur l'image finale.

---

## 1. Prompt de style (à envoyer en premier)

```
We are designing an ORIGINAL chess piece set for a mobile chess app. Style rules for every image in this conversation:
- Flat 2D vector illustration, like modern flat chess-site piece sets, but an original design: do not copy or trace any existing set (not Chess.com Neo, not Lichess, not stock sets).
- Solid flat fills, one dark outline of constant thickness, at most ONE flat shadow tone on one side of each piece.
- No gradients, no glow, no texture, no gloss, no drop shadow, no text, no letters, no logos.
- Simple bold silhouettes that stay readable at 40 pixels.
- The king's crown has NO cross: use a small diamond, a ball or a spike as the finial.
- The knight faces left.
- Both colors share exactly the same silhouettes.
Reply "OK" and wait for the first sheet.
```

## 2. Planche des blancs (joindre le gabarit)

```
Sheet 1, WHITE pieces. Image 1536x1024, landscape. Solid pure magenta background (#FF00FF) everywhere, nothing else in the background.
Six pieces on a 3x2 grid, exactly where the attached template shows them, each one the size of its white box in the template, all standing on the same baseline:
top row: King, Queen, Rook ; bottom row: Bishop, Knight, Pawn.
Colors: ivory #F3EEE4 body, shadow side #D9D0C1, outline #2A2623. Do not use magenta or pink anywhere in the pieces.
Do not draw the template lines or labels. Pieces must not touch each other.
```

## 3. Planche des noirs (même conversation)

```
Sheet 2, BLACK pieces: exactly the same six silhouettes and the same layout as sheet 1, same sizes, same baseline.
Colors: charcoal #3B3835 body, shadow side #2A2725, outline #141211, plus a thin light rim #8E8780 just inside the outline so they stay visible on dark squares.
Solid pure magenta background (#FF00FF). No magenta or pink in the pieces. No template lines, no labels.
```

## 4. Identité E.N.O.S. (variante du prompt 2)

Remplacer la ligne « Colors » des blancs par :
```
Colors: ivory #F3EEE4 body, shadow side #D9D0C1, outline #2A2623, and ONE small accent in E.N.O.S. red #D71F3A on each piece (the king's finial, the queen's top ball, a band on the rook, the bishop's slit, the knight's eye, the pawn's collar).
```
et pour les noirs : même accent rouge `#D71F3A`.

## 5. Pièces spéciales (facultatif, planche 1024 × 1024, 2 × 2)

```
Special pieces sheet, WHITE (then repeat for BLACK). Image 1024x1024. Solid magenta background (#FF00FF). Same flat style and outline as the set.
2x2 grid, each piece centered in its quarter, all on the same baseline:
top-left: "Electric Queen" (the queen with a few flat zigzag sparks around the crown, no glow);
top-right: "Barrel Bishop" (the bishop coming out of a flat wooden barrel);
bottom-left: "Mega Knight" (a bigger armored knight with a flat helmet crest);
bottom-right: "Army Pawn" (the pawn wearing a soldier helmet).
No text, no labels, no magenta in the pieces.
```
Découpe : `python outils/skin_kit.py decouper speciales_blancs.png mon_skin --couleur w --pieces egms`

## 6. Couleurs du plateau

```
Propose 5 flat chessboard palettes that suit this piece set (light square hex, dark square hex, coordinate color on light squares, coordinate color on dark squares).
Rules: both piece colors must read clearly on both squares; the yellow last-move highlight (#FFFF33 at 45%) and the red check highlight must stay visible; no green-and-cream "classic" palette. Answer as a JSON list.
```
Recopier la palette choisie dans `skin.json`.
