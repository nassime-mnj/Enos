# Commande ChatGPT — canons laser du boss E.N.O.S.

Colle ce texte dans ChatGPT (génération d'images). Un fichier par image, mêmes cadrage et échelle pour C01 à C03.

---

Crée des images pour un jeu mobile sombre et futuriste. Le boss est un **œil rouge mécanique** (E.N.O.S.) et il fait apparaître autour du joueur des **canons laser volants** qui se projettent comme des hologrammes, pivotent, chargent puis tirent un rayon.

**Style** : science-fiction futuriste, net et premium (pas cartoon, pas rétro, pas pixel art). Armure **noire obsidienne mate**, arêtes fines **blanc cassé (#efeadf)**, un **cœur émissif rouge (#ff2236)** assorti à l'œil d'E.N.O.S. Silhouette **originale** : un drone-émetteur allongé, avec deux **mâchoires / plaques** (haut et bas) qui s'écartent pour libérer le rayon, des ailettes et un petit propulseur à l'arrière.

**Interdit** : crâne, visage, tête d'animal ou de monstre, dents, yeux sur le canon, texte, logo, chiffres, symbole religieux.

**Cadrage commun** : le canon **pointe vers la DROITE**, vue de profil légèrement de trois quarts, centré, occupant 85 % de la largeur. Fond **transparent** (sinon **magenta plat #FF00FF** sans dégradé ni ombre portée). Format **1024 × 512**. Lisible même réduit à 64 px de large.

1. **C01_canon_ferme** — au repos : mâchoires fermées, cœur rouge faible.
2. **C02_canon_charge** — en charge : mâchoires entrouvertes, cœur rouge vif, fines lignes d'énergie rouges sur les arêtes.
3. **C03_canon_ouvert** — au tir : mâchoires grandes ouvertes, bouche incandescente blanche au centre et rouge autour (SANS le rayon lui-même).
4. **C04_anneau_projection** — vu de face : anneau holographique rouge de projection / éclat de bouche, sur **fond NOIR pur**, 512 × 512 (sera ajouté en lumière).
5. **C05_etincelles** (facultatif) — gerbe d'étincelles rouges et blanches sur **fond NOIR pur**, 512 × 512.

---

À l'arrivée (Claude) : contrôle de la transparence, WebP dans `android/assets/mobile/img/boss/canon_*.webp`, puis `CANON_IMG` dans `js/enos_boss.js` (les canons vectoriels actuels servent de secours).
