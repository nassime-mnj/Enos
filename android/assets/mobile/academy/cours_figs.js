"use strict";
// SCHÉMAS des cours vidéo, scène par scène (« <cours>#<n° de scène> ») : fig (schémas, voir cours_fig.js), ann (flèches sur le code),
// pts: null pour cacher les points quand le schéma les montre déjà. Les « at » / « until » en texte sont des MOTS du texte dit (say) :
// le dessin arrive quand ETO les prononce. Ajouter ou modifier un schéma ne coûte rien (la voix ne change pas) ; test : t_cours.py.
(() => {
  const Z = "\\0";
  window.ACAD_FIGS = {
    // ================================================================ méthode
    "methode#1": { pts: null, fig: [
      { t: "flow", items: [{ t: "hello_world", s: "points gratuits", c: "ok", at: "hello world" }, { t: "bon dossier", c: "ok", at: "le bon dossier" }, { t: "bon fichier", c: "ok", at: "le bon nom" }, { t: "bon envoi", c: "ok", at: "le bon envoi" }] },
      { t: "flow", items: [{ t: "① facile", c: "ok", at: "du plus facile" }, { t: "② moyen", at: "du plus facile" }, { t: "③ dur", c: "hot", at: "plus dur" }] },
      { t: "flow", items: [{ t: "l'ordre du sujet", c: "bad", at: "pas dans l'ordre" }] }] },
    "methode#2": { fig: [
      { t: "tbl", head: ["Dans le rendu", "Règle"], rows: [{ v: ["ex00/", "nom EXACT du dossier"], c: "ok", at: "nom exact du dossier" }, { v: ["fichier.c", "nom EXACT du fichier"], c: "ok", at: "et du fichier" },
        { v: ["#include", "seulement ceux autorisés"], at: "fonctions autorisées" }, { v: ["main()", "jamais dans le rendu"], c: "bad", at: "pas de fonction main" }] },
      { t: "flow", items: [{ t: "code parfait", c: "ok", at: "Un code parfait" }, { t: "fichier mal nommé", c: "bad", at: "mal nommé" }, { t: "0 point", c: "bad", at: "vaut zéro" }] }] },
    "methode#3": { ann: [[1, "avertissement = erreur", "Werror"], [3, "fautes de mémoire + ligne", "fsanitize"], [4, "ton main.c : jamais rendu", "ne rends jamais"]], fig: [
      { t: "flow", items: [{ t: "1ʳᵉ erreur affichée", c: "hot", at: "première erreur" }, { t: "corriger", at: "première erreur" }, { t: "recompiler", c: "ok", at: "recompile" }] }] },
    "methode#4": { fig: [
      { t: "tbl", head: ["Cas limite", "À tester"], rows: [{ v: ['""', "chaîne vide"], at: "la chaîne vide" }, { v: ["0", "le zéro"], at: "le zéro" }, { v: ["-42", "un négatif"], at: "le nombre négatif" }, { v: ["tab, 0", "taille zéro"], at: "taille zéro" }] },
      { t: "vs", at: "cat moins e", bad: { h: "./a.out", c: "Bonjour \nBonjour", s: "l'espace en trop ne se voit pas" }, good: { h: "./a.out | cat -e", c: "Bonjour $\nBonjour$", s: "$ = fin de ligne : l'espace se voit" } }] },
    "methode#5": { pts: null, fig: [
      { t: "flow", items: [{ t: "bloqué > 10 min", c: "warn", at: "plus de dix minutes" }, { t: "exercice suivant", c: "ok", at: "exercice suivant" }, { t: "retour à la fin", at: "reviens à la fin" }] },
      { t: "vs", at: "Une petite fonction", bad: { h: "gros exercice à moitié fini", s: "0 point" }, good: { h: "petite fonction qui marche", s: "des points" } },
      { t: "flow", items: [{ t: "exercice réussi", c: "ok", at: "après chaque exercice" }, { t: "je rends", c: "ok", at: "après chaque exercice" }, { t: "pas à la dernière minute", c: "bad", at: "dernière minute" }] }] },

    // ================================================================ pointeurs
    "pointeurs#1": { ann: [[2, "p garde l'adresse de x", "et p la garde"]], fig: { t: "graph", cw: 120, nodes: [
      { id: "x", n: "x", v: "42", a: "adresse 0x1000", c: 0, at: "une variable vit" },
      { id: "p", n: "p", v: "0x1000", a: "adresse 0x2000", c: 2, at: "et p la garde" }],
      edges: [{ from: "p", to: "x", l: "pointe sur", at: "p pointe sur x" }],
      notes: [{ t: "&x  ⟶  0x1000 (l'adresse de x)", c: "hot", at: "et commercial" }] } },
    "pointeurs#2": { ann: [[3, "on va à l'adresse", "Avec l'étoile"]], fig: { t: "graph", cw: 120, nodes: [
      { id: "x", n: "x", v: "42", a: "0x1000", c: 0 }, { id: "p", n: "p", v: "0x1000", a: "0x2000", c: 2 }],
      set: [{ id: "x", v: "7", c: "ok", at: "Écrire sept" }],
      edges: [{ from: "p", to: "x", l: "*p", at: "Avec l'étoile" }],
      hi: [{ id: "x", c: "hot", at: "tu touches la case" }],
      notes: [{ t: "*p = 7   ⟶   x vaut 7", c: "acc", at: "Écrire sept" }] } },
    "pointeurs#3": { ann: [[3, "① garder *a", "variable temporaire"], [4, "②", "puis trois lignes"], [5, "③", "puis trois lignes"]], fig: { t: "graph", cw: 110, rh: 68, nodes: [
      { id: "x", n: "x (chez toi)", v: "3", c: 0 }, { id: "y", n: "y (chez toi)", v: "5", c: 2 },
      { id: "a", n: "a", nl: 1, v: "3", c: 0, r: 1, at: "reçoit des copies" }, { id: "b", n: "b", nl: 1, v: "5", c: 2, r: 1, at: "reçoit des copies" },
      { id: "t", n: "tmp", v: "3", c: 1, r: 1, at: "variable temporaire" }],
      set: [{ id: "a", v: "5", at: "échange deux copies" }, { id: "b", v: "3", at: "échange deux copies" },
        { id: "a", v: "&x", c: "hot", at: "deux adresses" }, { id: "b", v: "&y", c: "hot", at: "deux adresses" },
        { id: "x", v: "5", c: "ok", at: "modifie les originaux" }, { id: "y", v: "3", c: "ok", at: "modifie les originaux" }],
      edges: [{ from: "a", to: "x", c: "cy", at: "deux adresses" }, { from: "b", to: "y", c: "cy", at: "deux adresses" }],
      notes: [{ t: "✗ des copies : x et y n'ont pas bougé", c: "bad", at: "rien ne change", until: "deux adresses" }, { t: "✓ des adresses : les originaux sont échangés", c: "acc", at: "modifie les originaux", same: true }] } },
    "pointeurs#4": { fig: { t: "arr", name: "tab", cells: ["10", "20", "30"], cw: 54,
      marks: [{ i: 0, l: "tab = p", at: "première case" }, { i: 1, l: "p + 1", c: "hot", at: "la case numéro un" }],
      hi: [{ i: 1, c: "hot", at: "la case numéro un" }],
      notes: [{ t: "p[1]  ⟺  *(p + 1)  ⟶  20", c: "hot", at: "veulent dire la même chose" }, { t: "⚠ la taille n'est pas dans p : on la passe à côté", c: "bad", at: "ne connaît pas la taille" }] } },
    "pointeurs#5": { pts: null, fig: [
      { t: "flow", dir: "col", sep: false, items: [{ t: "① pointeur NULL", s: "le vérifier avant de le suivre", c: "bad", at: "Un : suivre" },
        { t: "② hors du tableau", s: "une case qui n'est pas à toi", c: "bad", at: "Deux :" }, { t: "③ adresse d'une variable locale", s: "elle disparaît à la fin de la fonction", c: "bad", at: "Trois :" }] },
      { t: "graph", at: "Trois :", cw: 130, nodes: [{ id: "p", n: "pointeur renvoyé", v: "0x7ff0", c: 0 }, { id: "l", n: "variable locale", v: "42", c: 2 }],
        set: [{ id: "l", v: "✗", c: "bad", at: "qui disparaît" }], edges: [{ from: "p", to: "l", c: "bad", at: "renvoyer l'adresse" }] }] },

    // ================================================================ chaînes
    "chaines#1": { fig: { t: "arr", name: "s", cells: ["'a'", "'b'", "'c'", "'" + Z + "'"], cw: 50, zero: [3],
      hi: [{ i: 3, c: "ok", at: "le zéro final" }],
      marks: [{ i: 0, l: "i", at: "avancer case" }, { i: 1, l: "i", at: "par case" }, { i: 2, l: "i", at: "jusqu'à ce zéro" }, { i: 3, l: "i", c: "hot", at: 0.93 }],
      notes: [{ t: "'\\0' : la fin de la chaîne", c: "acc", at: "C'est lui qui marque" }] } },
    "chaines#2": { ann: [[4, "tant que ce n'est pas la fin", "on avance tant"], [6, "i = la longueur", "renvoyer l'indice"]], fig: { t: "arr", name: "s", cells: ["h", "e", "l", "l", "o", Z], zero: [5],
      marks: [{ i: 0, l: "i", at: "part de zéro" }, { i: 1, l: "i", at: 0.24 }, { i: 2, l: "i", at: 0.29 }, { i: 3, l: "i", at: 0.34 }, { i: 4, l: "i", at: 0.39 }, { i: 5, l: "i", c: "hot", at: "le zéro final" }],
      notes: [{ t: "return i   ⟶   5", c: "acc", at: "renvoyer l'indice" }] } },
    "chaines#3": { ann: [[9, "le '\\0' : à la main !", "toi-même"], [10, "renvoie dest", "renvoie la destination"]], fig: [
      { t: "arr", name: "src", cells: ["a", "b", "c", Z], zero: [3], idx: false,
        marks: [{ i: 0, l: "i", at: 0.08 }, { i: 1, l: "i", at: 0.13 }, { i: 2, l: "i", at: 0.18 }, { i: 3, l: "i", c: "hot", at: "s'arrête sur le zéro" }] },
      { t: "arr", name: "dest", cells: ["", "", "", ""],
        set: [{ i: 0, v: "a", at: 0.09 }, { i: 1, v: "b", at: 0.14 }, { i: 2, v: "c", at: 0.19 }, { i: 3, v: "?", c: "bad", at: "pas copié" }, { i: 3, v: Z, c: "ok", at: "toi-même" }],
        hi: [{ i: 3, c: "bad", at: "pas copié", until: "toi-même" }, { i: 3, c: "ok", at: "toi-même" }] }] },
    "chaines#4": { fig: [
      { t: "arr", name: "s1", cells: ["c", "h", "a", "t", Z], zero: [4], idx: false,
        marks: [{ i: 0, l: "i", at: "on avance" }, { i: 1, l: "i", at: "sont identiques" }, { i: 2, l: "i", c: "hot", at: "première différence" }],
        hi: [{ i: [0, 1], c: "ok", at: "sont identiques" }, { i: 2, c: "hot", at: "première différence" }] },
      { t: "arr", name: "s2", cells: ["c", "h", "i", "e", "n", Z], zero: [5], idx: false,
        hi: [{ i: [0, 1], c: "ok", at: "sont identiques" }, { i: 2, c: "hot", at: "première différence" }],
        notes: [{ t: "'a' − 'i' = −8   ⟶   négatif : « chat » avant « chien »", c: "hot", at: "différence des deux" }, { t: "0 ⟶ égales · seul le SIGNE compte", c: "acc", at: "seul le signe" }] }] },
    "chaines#5": { ann: [[1, "majuscule ?", "le test que tu vois"], [2, "+ 32 ⟶ minuscule", "le test que tu vois"]], fig: [
      { t: "arr", name: "s", cells: ["t", "e", "x", "t", "e", Z], zero: [5],
        marks: [{ i: 0, l: "i", at: "même boucle" }, { i: 1, l: "i", at: 0.1 }, { i: 2, l: "i", c: "acc", at: "si tu le trouves" }],
        hi: [{ i: 2, c: "ok", at: "si tu le trouves" }],
        notes: [{ t: "cherché 'x' : trouvé ⟶ return s + 2", c: "acc", at: "son adresse" }, { t: "absent ⟶ return NULL", c: "bad", at: "le pointeur nul" }] },
      { t: "flow", items: [{ t: "'A' … 'Z'", s: "majuscule", at: "ramènes chaque lettre" }, { t: "+ ('a' − 'A')", s: "+ 32", c: "hot", at: "ramènes chaque lettre" }, { t: "'a' … 'z'", c: "ok", at: "le test que tu vois" }] }] },

    // ================================================================ conversions
    "conversions#1": { fig: [
      { t: "tbl", at: "les chiffres se suivent", head: ["caractère", "code", "valeur"], rows: [{ v: ["'0'", "48", "0"] }, { v: ["'1'", "49", "1"] }, { v: ["…", "…", "…"] }, { v: ["'7'", "55", "7"] }] },
      { t: "flow", items: [{ t: "'7'", at: "si tu soustrais" }, { t: "− '0'", c: "hot", at: "si tu soustrais" }, { t: "7", s: "nombre", c: "ok", at: "tu obtiens le nombre" }] },
      { t: "flow", items: [{ t: "7", at: "si tu ajoutes" }, { t: "+ '0'", c: "hot", at: "si tu ajoutes" }, { t: "'7'", s: "caractère", c: "ok", at: "tu obtiens le caractère" }] }] },
    "conversions#2": { ann: [[4, "décaler (× 10) puis ajouter", "multiplie le résultat"]], fig: [
      { t: "arr", name: "s", cells: ["'4'", "'7'", "'2'", "'" + Z + "'"], cw: 50, zero: [3], idx: false,
        marks: [{ i: 0, l: "i", at: "on obtient quatre" }, { i: 1, l: "i", at: "quarante-sept" }, { i: 2, l: "i", at: "quatre cent" }] },
      { t: "tbl", head: ["chiffre", "res × 10 + chiffre", "res"], rows: [{ v: ["'4'", "0 × 10 + 4", "4"], at: "on obtient quatre" }, { v: ["'7'", "4 × 10 + 7", "47"], at: "quarante-sept" }, { v: ["'2'", "47 × 10 + 2", "472"], c: "ok", at: "quatre cent" }] }] },
    "conversions#3": { ann: [[1, "① les blancs", "sauter les espaces"], [3, "② UN signe", "un seul signe"], [10, "③ × le signe", "multiplié par le signe"]], fig: { t: "arr", name: "s", cells: ["␣", "␣", "-", "4", "2", Z], zero: [5],
      hi: [{ i: [0, 1], c: "dim", at: "sauter les espaces" }, { i: 2, c: "hot", at: "un seul signe" }, { i: [3, 4], c: "ok", at: "accumuler les chiffres" }],
      marks: [{ i: 0, l: "i", at: "sauter les espaces" }, { i: 2, l: "i", at: "un seul signe" }, { i: 3, l: "i", at: "accumuler les chiffres" }, { i: 5, l: "i", c: "hot", at: "renvoyer le résultat" }],
      notes: [{ t: "sign = −1", c: "hot", at: "un seul signe" }, { t: "res = 42   ⟶   return −1 × 42 = −42", c: "acc", at: "multiplié par le signe" }] } },
    "conversions#4": { ann: [[6, "le DERNIER chiffre", "le dernier chiffre"], [7, "on l'enlève", "l'enlève"]], fig: [
      { t: "tbl", head: ["n", "n % 10", "n / 10"], rows: [{ v: ["472", "2", "47"], at: "le dernier chiffre" }, { v: ["47", "7", "4"], at: "l'enlève" }, { v: ["4", "4", "0"], at: "à l'envers" }] },
      { t: "arr", name: "s", cells: ["", "", "", ""], at: "compter d'abord",
        brk: [{ from: 0, to: 2, l: "3 chiffres ⟶ len = 3", at: "compter d'abord" }],
        set: [{ i: 3, v: Z, c: "ok", at: "poser le zéro final" }, { i: 2, v: "2", at: "droite vers la gauche" }, { i: 1, v: "7", at: 0.92 }, { i: 0, v: "4", at: 0.96 }],
        marks: [{ i: 3, l: "pos", at: "poser le zéro final" }, { i: 2, l: "pos", at: "droite vers la gauche" }, { i: 1, l: "pos", at: 0.92 }, { i: 0, l: "pos", at: 0.96 }] }] },
    "conversions#5": { fig: { t: "tbl", head: ["entrée", "sortie attendue"], rows: [
      { v: ["0", '"0"   (pas "")'], c: "ok", at: "Le zéro" }, { v: ["-42", '"-42"'], c: "ok", at: "Le nombre négatif" },
      { v: ["255, base \"01\"", '"11111111"'], at: "les autres bases" }, { v: ["255, base \"0123456789ABCDEF\"", '"FF"'], at: "dans la chaîne qui décrit" }] } },

    // ================================================================ mémoire
    "memoire#1": { ann: [[1, "n cases × taille d'une case", "multiplié par la taille"], [2, "NULL ? on s'arrête", "Vérifier que le retour"], [5, "un malloc = un free", "avec free"]], fig: { t: "arr", name: "tab", cells: ["", "", "", "", ""], at: "tu demandes de la mémoire",
      marks: [{ i: 0, l: "tab", at: "tu demandes de la mémoire" }],
      brk: [{ from: 0, to: 4, l: "5 × sizeof(int) = 5 × 4 = 20 octets", at: "nombre de cases multiplié" }],
      hi: [{ i: [0, 1, 2, 3, 4], c: "dim", at: "avec free" }],
      notes: [{ t: "free(tab) : la mémoire est rendue", c: "acc", at: "avec free" }, { t: "sans free : fuite", c: "bad", at: "c'est une fuite" }] } },
    "memoire#2": { ann: [[3, "sans cast : le C convertit seul", "sans conversion forcée"], [6, "le pointeur REÇU", "le pointeur reçu"]], fig: [
      { t: "flow", items: [{ t: "void *s", s: "adresse sans type", c: "warn", at: "pointeur sans type" }, { t: "unsigned char *p = s", s: "des octets", c: "ok", at: "pointeur sur des octets" }, { t: "p[i] = c", s: "n fois", at: "simple boucle" }, { t: "return s", c: "ok", at: "pointeur reçu" }] },
      { t: "arr", name: "s", cells: ["?", "?", "?", "?", "?", "?"], at: "simple boucle", set: [0, 1, 2, 3, 4, 5].map((i) => ({ i, v: "0", c: "ok", at: 0.66 + i * 0.03 })),
        marks: [0, 1, 2, 3, 4, 5].map((i) => ({ i, l: "i", at: 0.66 + i * 0.03 })), notes: [{ t: "memset(s, 0, 6)", c: "cy", at: "simple boucle" }] }] },
    "memoire#3": { fig: [
      { t: "arr", name: "src", cells: ["12", "34", "00", "56", "78"], idx: false, brk: [{ from: 0, to: 4, l: "exactement n = 5 octets", at: "exactement n octets" }],
        hi: [{ i: 2, c: "hot", at: "pas de zéro final" }] },
      { t: "arr", name: "dest", cells: ["", "", "", "", ""], set: [0, 1, 2, 3, 4].map((i) => ({ i, v: ["12", "34", "00", "56", "78"][i], c: "ok", at: 0.62 + i * 0.035 })),
        notes: [{ t: "un 00 au milieu ? on continue : on compte, on ne cherche pas de fin", c: "hot", at: "pas de zéro final" }] }] },
    "memoire#4": { ann: [[5, "de la fin vers le début", "deuxième boucle"]], fig: { t: "arr", name: "buf", cells: ["A", "B", "C", "D", "E", "", ""], cw: 40,
      marks: [{ i: 0, l: "s", c: "cy" }, { i: 2, l: "d", c: "hot" }],
      brk: [{ from: 0, to: 4, l: "source", c: "cy" }, { from: 2, to: 6, l: "destination", c: "hot", row: 1 }],
      set: [{ i: 2, v: "A", c: "bad", at: "peut écraser" }, { i: 2, v: "C", at: "La solution" },
        { i: 6, v: "E", c: "ok", at: "part de n" }, { i: 5, v: "D", c: "ok", at: "et descend" }, { i: 4, v: "C", c: "ok", at: 0.8 }, { i: 3, v: "B", c: "ok", at: 0.84 }, { i: 2, v: "A", c: "ok", at: 0.88 }],
      hi: [{ i: 2, c: "bad", at: "peut écraser", until: "La solution" }],
      notes: [{ t: "✗ de gauche à droite : le C est écrasé avant d'être lu", c: "bad", at: "peut écraser", until: "La solution" }, { t: "✓ d après s : on copie depuis la fin", c: "acc", at: "placée après la source", same: true }] } },
    "memoire#5": { pts: null, fig: { t: "flow", dir: "col", sep: false, items: [
      { t: "calloc", s: "= malloc + tout à zéro", c: "ok", at: "calloc est" }, { t: "free dans TOUS les chemins", s: "même quand tu sors sur une erreur", c: "warn", at: "tous les chemins" },
      { t: "après free : on n'y touche plus", c: "bad", at: "N'utilise jamais" }, { t: "-fsanitize=address", s: "te montre chaque fuite", c: "cy", at: "te signale" }] } },

    // ================================================================ bits
    "bits#1": { fig: { t: "bits", rows: [
      { l: "5", b: "00000101", r: "= 5" }, { l: "5 << 1", b: "00001010", r: "= 10   (× 2)", c: "acc", at: "Décaler à gauche" }, { l: "5 >> 1", b: "00000010", r: "= 2   (÷ 2)", c: "cy", at: "Décaler à droite" }],
      notes: [{ t: "⚠ toujours des types NON signés (unsigned)", c: "hot", at: "non signés" }] } },
    "bits#2": { fig: { t: "bits", rows: [
      { l: "n", b: "01000100" }, { l: "m = 1u << 3", b: "00001000", hi: [3], r: "masque", c: "hot", at: "un masque" },
      { l: "n | m", b: "01001100", hi: [3], r: "allumé", c: "acc", at: "tu allumes" }, { l: "n & ~m", b: "01000100", hi: [3], r: "éteint", c: "cy", at: "tu l'éteins" },
      { l: "n ^ m", b: "01001100", hi: [3], r: "inversé", c: "hot", at: "tu l'inverses" }, { l: "(n >> 3) & 1", b: "00000000", hi: [0], r: "bit 3 = 0", c: "acc", at: "pour lire un bit" }] } },
    "bits#3": { ann: [[4, "0, 8, 11 ⟶ 0, 0, 3", "modulo huit"]], fig: { t: "bits", rows: [
      { l: "value", b: "10010110", hi: [7, 6, 5] }, { l: "value << 3", b: "10110000", c: "hot", at: "un vers la gauche" },
      { l: "value >> 5", b: "00000100", hi: [2], c: "cy", at: "complément à huit" }, { l: "les deux ( | )", b: "10110100", hi: [2, 1, 0], r: "rotation de 3", c: "acc", at: "Le modulo" }],
      notes: [{ t: "les 3 bits sortis à gauche reviennent à droite", c: "acc", at: "reviennent de l'autre" }] } },
    "bits#4": { ann: [[4, "le dernier bit", "le dernier bit"], [5, "on décale", "on décale"]], fig: { t: "tbl", head: ["n", "n & 1", "count"], rows: [
      { v: ["1011", "1", "1"], at: "le dernier bit" }, { v: ["101", "1", "2"], at: "on décale" }, { v: ["10", "0", "2"], at: "On recommence" }, { v: ["1", "1", "3"], at: "n'est pas nul" }, { v: ["0", "fin", "3 bits à un"], c: "ok", at: "la même logique" }] } },

    // ================================================================ récursion
    "recursion#1": { ann: [[3, "① le cas d'arrêt", "le cas d'arrêt"], [5, "② plus petit", "plus petit"]], fig: [
      { t: "stack", frames: [{ t: "fact(3)", w: "3 × fact(2)", r: "6", rAt: "plus petit" }, { t: "fact(2)", w: "2 × fact(1)", r: "2", rAt: "Ensuite l'appel", at: "s'appelle elle-même" },
        { t: "fact(1)", w: "cas d'arrêt", r: "1", rAt: "sans calcul", at: "le cas d'arrêt" }] },
      { t: "flow", items: [{ t: "pas de cas d'arrêt", c: "bad", at: "Si tu oublies" }, { t: "appels sans fin", c: "bad", at: "sans fin" }, { t: "plantage", c: "bad", at: "programme plante" }] }] },
    "recursion#2": { fig: [
      { t: "tbl", head: ["tour", "a", "b"], rows: [{ v: ["départ", "0", "1"], at: "deux variables" }, { v: ["1", "1", "1"], at: "leur somme" }, { v: ["2", "1", "2"], at: "avancer d'un cran" }, { v: ["3", "2", "3"], at: "variable temporaire" }, { v: ["4", "3", "5"], c: "ok", at: "même mouvement" }] },
      { t: "flow", items: [{ t: "t = a + b", at: "leur somme" }, { t: "a = b", at: "avancer d'un cran" }, { t: "b = t", c: "ok", at: "avancer d'un cran" }] }] },
    "recursion#3": { fig: [
      { t: "tbl", head: ["b (en bits)", "dernier bit ?", "res", "a"], rows: [{ v: ["101", "", "1", "3"], at: "méthode rapide" }, { v: ["101", "1 ⟶ res × a", "3", "9"], at: "dernier bit est allumé" },
        { v: ["10", "0", "3", "81"], at: "au carré" }, { v: ["1", "1 ⟶ res × a", "243", "6561"], at: "décale l'exposant" }, { v: ["0", "fin", "243 = 3⁵", ""], c: "ok", at: "Vérifie le cas" }] },
      { t: "flow", items: [{ t: "exposant 0", at: "exposant zéro" }, { t: "la boucle ne tourne pas", at: "exposant zéro" }, { t: "1", c: "ok", at: "le résultat vaut un" }] }] },
    "recursion#4": { ann: [[3, "le dernier chiffre", "donne le dernier chiffre"], [4, "on l'enlève", "l'enlève"]], fig: [
      { t: "tbl", head: ["n", "n % 10", "n / 10"], rows: [{ v: ["472", "2", "47"], at: "donne le dernier chiffre" }, { v: ["47", "7", "4"], at: "l'enlève" }, { v: ["4", "4", "0"], at: "compter les chiffres" }] },
      { t: "tbl", at: "Le second", head: ["a", "b", "a % b"], rows: [{ v: ["48", "18", "12"], at: "Le second" }, { v: ["18", "12", "6"], at: "on remplace" }, { v: ["12", "6", "0"], at: "et le reste" }, { v: ["6", "0", "PGCD = 6"], c: "ok", at: "jusqu'à zéro" }] }] },

    // ================================================================ tris
    "tris#1": { fig: { t: "vs", bad: { h: "i < size - 1", c: "size = 0\nsize - 1 = 18446744073709551615", s: "un nombre énorme : la boucle sort du tableau", at: "un nombre énorme" },
      good: { h: "i + 1 < size", c: "size = 0\n0 + 1 < 0 : faux", s: "la boucle ne tourne pas", at: "La parade" } } },
    "tris#2": { ann: [[7, "voisins mal rangés", "deux voisins"], [12, "le drapeau", "Un drapeau"]], fig: { t: "arr", name: "arr", cells: ["5", "1", "4", "2"], cw: 46,
      marks: [{ i: 0, l: "i", at: 0.04 }, { i: 1, l: "i", at: 0.12 }, { i: 2, l: "i", at: 0.2 }, { i: 1, l: "i", at: "Il recommence", until: "Un drapeau" }],
      swap: [{ a: 0, b: 1, at: 0.06, until: 0.12 }, { a: 1, b: 2, at: 0.14, until: 0.2 }, { a: 2, b: 3, at: 0.22, until: 0.28 }, { a: 1, b: 2, at: "Il recommence", until: "Un drapeau" }],
      set: [{ i: 0, v: "1", at: 0.09 }, { i: 1, v: "5", at: 0.09 }, { i: 1, v: "4", at: 0.17 }, { i: 2, v: "5", at: 0.17 }, { i: 2, v: "2", at: 0.25 }, { i: 3, v: "5", c: "ok", at: 0.25 },
        { i: 1, v: "2", at: "passage après passage" }, { i: 2, v: "4", at: "passage après passage" }],
      hi: [{ i: [0, 1, 2, 3], c: "ok", at: "n'a rien échangé" }],
      notes: [{ t: "swapped = 1 : il y a eu un échange", c: "hot", at: "Un drapeau", until: "n'a rien échangé" }, { t: "passage sans échange ⟶ trié ✓", c: "acc", at: "n'a rien échangé", same: true }] } },
    "tris#3": { ann: [[3, "l'INDICE du plus petit", "son indice"]], fig: { t: "arr", name: "arr", cells: ["4", "2", "5", "1"], cw: 46,
      marks: [{ i: 0, l: "i", at: "Pour chaque position" }, { i: 0, l: "min", c: "hot", low: true, at: "il cherche" }, { i: 1, l: "min", c: "hot", low: true, at: "le plus petit" }, { i: 3, l: "min", c: "hot", low: true, at: "son indice", until: "définitivement" }],
      brk: [{ from: 1, to: 3, l: "la partie qui reste", c: "cy", at: "la partie qui reste", until: "définitivement" }],
      swap: [{ a: 0, b: 3, at: "Puis il l'échange", until: "définitivement" }],
      set: [{ i: 0, v: "1", c: "ok", at: "case courante" }, { i: 3, v: "4", at: "case courante" }],
      hi: [{ i: 0, c: "ok", at: "définitivement trié" }],
      notes: [{ t: "min = 3 : on retient l'indice, pas la valeur", c: "hot", at: "pas sa valeur", until: "définitivement" }, { t: "le début est trié pour de bon", c: "acc", at: "définitivement trié", same: true }] } },
    "tris#4": { ann: [[5, "j > 0 AVANT arr[j − 1]", "on vérifie d'abord"]], fig: { t: "arr", name: "arr", cells: ["2", "5", "7", "4"], cw: 46,
      brk: [{ from: 0, to: 2, l: "déjà rangé (ta main)", c: "acc", at: "ranges des cartes", until: "dans le trou" }],
      marks: [{ i: 3, l: "v = 4", c: "hot", at: "Tu prends un élément", until: "tu décales" }, { i: 3, l: "j", at: "tu décales" }, { i: 2, l: "j", at: "plus grands que lui" }, { i: 1, l: "j", c: "acc", at: "dans le trou" }],
      set: [{ i: 3, v: "7", at: "tu décales" }, { i: 2, v: "5", at: "plus grands que lui" }, { i: 1, v: "4", c: "ok", at: "dans le trou" }],
      hi: [{ i: 1, c: "hot", at: "plus grands que lui", until: "dans le trou" }, { i: [0, 1, 2, 3], c: "ok", at: "Regarde la condition" }],
      notes: [{ t: "on décale 7 et 5 d'un cran, puis on pose 4 dans le trou", c: "acc", at: "dans le trou" }] } },
    "tris#5": { fig: { t: "arr", name: "arr", cells: ["1", "3", "4", "7", "9", "11", "15"], cw: 40, idx: false,
      marks: [{ i: 0, l: "lo", c: "cy", low: true }, { i: 7, l: "hi", c: "cy", low: true },
        { i: 3, l: "mid", c: "hot", at: "l'élément du milieu" }, { i: 4, l: "lo", c: "cy", low: true, at: "moitié droite" },
        { i: 5, l: "mid", c: "hot", at: "dans la moitié gauche" }, { i: 5, l: "hi", c: "cy", low: true, at: "divisée par deux" }, { i: 4, l: "mid", c: "acc", at: "La boucle s'arrête" }],
      hi: [{ i: [0, 1, 2, 3], c: "dim", at: "moitié droite" }, { i: [5, 6], c: "dim", at: "divisée par deux" }, { i: 4, c: "ok", at: "La boucle s'arrête" }],
      notes: [{ t: "on cherche 9", c: "cy" }, { t: "7 < 9 ⟶ la moitié gauche est éliminée", c: "hot", at: "trop petit", until: "dans la moitié gauche" },
        { t: "11 > 9 ⟶ la moitié droite est éliminée", c: "hot", at: "dans la moitié gauche", until: "La boucle s'arrête", same: true }, { t: "arr[4] = 9 : trouvé en 3 coups", c: "acc", at: "La boucle s'arrête", same: true }] } },

    // ================================================================ listes
    "listes#1": { ann: [[4, "l'adresse du suivant", "l'adresse du maillon suivant"]], fig: { t: "graph", kind: "node", cw: 92, rh: 54, nodes: [
      { id: "p", kind: "lbl", v: "p", c: 1, r: 0, at: "à travers un pointeur" },
      { id: "a", v: "3", c: 0, r: 1, at: "faite de maillons" }, { id: "b", v: "8", c: 1, r: 1, at: "faite de maillons" }, { id: "c", v: "5", c: 2, r: 1, at: "faite de maillons" }, { id: "z", kind: "null", c: 3, r: 1, at: "pointe sur nul" }],
      edges: [{ from: "a", to: "b", at: "maillon suivant" }, { from: "b", to: "c", at: "maillon suivant" }, { from: "c", to: "z", c: "bad", at: "pointe sur nul" }, { from: "p", to: "b", c: "cy", at: "à travers un pointeur" }],
      hi: [{ id: "b", c: "cy", at: "la flèche" }],
      notes: [{ t: "p->data  ⟶  8   (le champ data du maillon pointé par p)", c: "cy", at: "la flèche" }] } },
    "listes#2": { ann: [[7, "suivant = ancienne tête", "Brancher son suivant"], [8, "la NOUVELLE tête", "renvoyer ce maillon"]], fig: { t: "graph", kind: "node", cw: 88, rh: 54, nodes: [
      { id: "h1", kind: "lbl", v: "head", c: 1, r: 0, until: "nouvelle tête" }, { id: "h2", kind: "lbl", v: "head", c: 0, r: 0, c2: "acc", at: "nouvelle tête" },
      { id: "n", v: "3", c: 0, r: 1, c2: "hot", at: "Créer un maillon" }, { id: "a", v: "8", c: 1, r: 1 }, { id: "b", v: "5", c: 2, r: 1 }, { id: "z", kind: "null", c: 3, r: 1 }],
      edges: [{ from: "h1", to: "a", c: "cy", until: "nouvelle tête" }, { from: "h2", to: "n", c: "acc", at: "nouvelle tête" }, { from: "n", to: "a", c: "hot", at: "Brancher son suivant" }, { from: "a", to: "b" }, { from: "b", to: "z", c: "bad" }],
      notes: [{ t: "head = push(head, 3) : ranger le résultat !", c: "hot", at: "ranger le résultat" }] } },
    "listes#3": { pts: null, ann: [[5, "① sauver le suivant", "sauvegardes d'abord"], [6, "② libérer", "tu libères la tête"]], fig: [
      { t: "graph", kind: "node", cw: 92, rh: 54, nodes: [
        { id: "h", kind: "lbl", v: "head", c: 0, r: 0, until: "tu libères la tête" }, { id: "nx", kind: "lbl", v: "next", c: 1, r: 0, c2: "acc", at: "sauvegardes d'abord" },
        { id: "a", v: "3", c: 0, r: 1, until: "tu libères la tête" }, { id: "b", v: "8", c: 1, r: 1 }, { id: "z", kind: "null", c: 2, r: 1 }],
        edges: [{ from: "h", to: "a", c: "cy", until: "tu libères la tête" }, { from: "a", to: "b", until: "tu libères la tête" }, { from: "nx", to: "b", c: "acc", at: "sauvegardes d'abord" }, { from: "b", to: "z", c: "bad" }],
        notes: [{ t: "return next : la nouvelle tête", c: "acc", at: "tu libères la tête" }] },
      { t: "vs", at: "Si tu fais l'inverse", bad: { h: "free(head) puis head->next", s: "lecture dans un maillon libéré" }, good: { h: "next = head->next puis free(head)", s: "l'adresse est déjà sauvée" } },
      { t: "flow", items: [{ t: "liste vide (NULL)", c: "warn", at: "liste vide" }, { t: "return NULL", c: "ok", at: "liste vide" }] }] },
    "listes#4": { ann: [[1, "de suivant en suivant", "de suivant en suivant"], [6, "sauver le suivant", "sauver le suivant"]], fig: [
      { t: "graph", kind: "node", cw: 88, rh: 54, nodes: [
        { id: "p0", kind: "lbl", v: "p", c: 0, r: 0, at: "tu pars de la tête", until: "de suivant" }, { id: "p1", kind: "lbl", v: "p", c: 1, r: 0, at: "de suivant", until: "en suivant" },
        { id: "p2", kind: "lbl", v: "p", c: 2, r: 0, at: "en suivant", until: "jusqu'à nul" }, { id: "p3", kind: "lbl", v: "p", c: 3, r: 0, c2: "acc", at: "jusqu'à nul" },
        { id: "a", v: "3", c: 0, r: 1 }, { id: "b", v: "8", c: 1, r: 1 }, { id: "c", v: "5", c: 2, r: 1 }, { id: "z", kind: "null", c: 3, r: 1 }],
        edges: [{ from: "p0", to: "a", c: "cy", at: "tu pars de la tête", until: "de suivant" }, { from: "p1", to: "b", c: "cy", at: "de suivant", until: "en suivant" }, { from: "p2", to: "c", c: "cy", at: "en suivant", until: "jusqu'à nul" },
          { from: "p3", to: "z", c: "acc", at: "jusqu'à nul" }, { from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "z", c: "bad" }],
        notes: [{ t: "p = NULL : fin · count = 3", c: "acc", at: "compter" }] },
      { t: "flow", items: [{ t: "next = p->next", c: "hot", at: "sauver le suivant" }, { t: "free(p)", at: "libérer le maillon" }, { t: "p = next", c: "ok", at: "puis avancer" }] }] },
    "listes#5": { fig: [
      { t: "flow", items: [{ t: "PILE", s: "on ajoute et on retire du même côté", c: "cy", at: "La pile" }, { t: "dernier arrivé = premier sorti", at: "le dernier arrivé" }] },
      { t: "graph", kind: "node", cw: 84, rh: 52, at: "La file", nodes: [
        { id: "h", kind: "lbl", v: "head (sortie)", c: 0, r: 0, at: "deux pointeurs" }, { id: "t", kind: "lbl", v: "tail (entrée)", c: 2, r: 0, at: "deux pointeurs" },
        { id: "a", v: "1", c: 0, r: 1 }, { id: "b", v: "2", c: 1, r: 1 }, { id: "c", v: "3", c: 2, r: 1 }, { id: "z", kind: "null", c: 3, r: 1 }],
        edges: [{ from: "h", to: "a", c: "cy", at: "deux pointeurs" }, { from: "t", to: "c", c: "hot", at: "deux pointeurs" }, { from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "z", c: "bad" }],
        notes: [{ t: "FILE : premier arrivé = premier sorti", c: "cy", at: "le premier arrivé" }, { t: "la file se vide ⟶ tail = NULL aussi", c: "hot", at: "quand elle se vide" }] }] },

    // ================================================================ arbres
    "arbres#1": { fig: { t: "graph", kind: "tree", cw: 50, rh: 50, nodes: [
      { id: "r", v: "8", c: 2 }, { id: "a", v: "3", c: 1, r: 1, at: "deux suivants" }, { id: "b", v: "10", c: 3, r: 1, at: "deux suivants" },
      { id: "c", v: "1", c: 0.5, r: 2, at: "deux suivants" }, { id: "d", v: "6", c: 1.5, r: 2, at: "deux suivants" }, { id: "e", v: "14", c: 3.5, r: 2, at: "deux suivants" }],
      edges: [{ from: "r", to: "a", c: "mut", l: "left", lx: -14, at: "l'enfant gauche" }, { from: "r", to: "b", c: "mut", l: "right", lx: 16, at: "l'enfant droit" },
        { from: "a", to: "c", c: "mut", at: "deux suivants" }, { from: "a", to: "d", c: "mut", at: "deux suivants" }, { from: "b", to: "e", c: "mut", at: "deux suivants" }],
      hi: [{ id: "a", c: "cy", at: "lui-même un arbre" }, { id: "c", c: "cy", at: "lui-même un arbre" }, { id: "d", c: "cy", at: "lui-même un arbre" }],
      notes: [{ t: "le sous-arbre de 3 est un arbre, plus petit", c: "cy", at: "lui-même un arbre" }, { t: "cas d'arrêt : l'arbre vide (NULL)", c: "hot", at: "l'arbre vide" }] } },
    "arbres#2": { ann: [[3, "① vide : réponse directe", "on répond directement"], [5, "② à gauche", "au côté gauche"], [6, "② à droite", "au côté droit"], [7, "③ combiner", "on combine"]], fig: { t: "graph", kind: "tree", cw: 50, rh: 50, nodes: [
      { id: "r", v: "8", c: 2 }, { id: "a", v: "3", c: 1, r: 1 }, { id: "b", v: "10", c: 3, r: 1 }, { id: "c", v: "1", c: 0.5, r: 2 }, { id: "d", v: "6", c: 1.5, r: 2 }, { id: "e", v: "14", c: 3.5, r: 2 },
      { id: "hc", kind: "txt", v: "h 0", c: 0.5, r: 2.55, c2: "cy", at: "au côté gauche" }, { id: "hd", kind: "txt", v: "h 0", c: 1.5, r: 2.55, at: "au côté gauche" }, { id: "he", kind: "txt", v: "h 0", c: 3.5, r: 2.55, at: "au côté gauche" },
      { id: "ha", kind: "txt", v: "h 1", c: 0.45, r: 1, at: "on combine" }, { id: "hb", kind: "txt", v: "h 1", c: 3.55, r: 1, at: "on combine" }, { id: "hr", kind: "txt", v: "h 2", c: 2.75, r: 0, at: "on ajoute un" }],
      edges: [{ from: "r", to: "a", c: "mut" }, { from: "r", to: "b", c: "mut" }, { from: "a", to: "c", c: "mut" }, { from: "a", to: "d", c: "mut" }, { from: "b", to: "e", c: "mut" }],
      notes: [{ t: "vide ⟶ −1 · sinon 1 + max(gauche, droite)", c: "hot", at: "on répond directement" }] } },
    "arbres#3": { ann: [[13, "plus petit : à gauche", "plus petit qu'un nœud"], [16, "rebrancher le résultat", "on rebranche"]], fig: { t: "graph", kind: "tree", cw: 50, rh: 46, nodes: [
      { id: "r", v: "8", c: 2 }, { id: "a", v: "3", c: 1, r: 1 }, { id: "b", v: "10", c: 3, r: 1 }, { id: "c", v: "1", c: 0.5, r: 2 }, { id: "d", v: "6", c: 1.5, r: 2 }, { id: "e", v: "14", c: 3.5, r: 2 },
      { id: "n", v: "7", c: 2, r: 3, c2: "hot", at: "on crée le nœud" }],
      edges: [{ from: "r", to: "a", c: "mut" }, { from: "r", to: "b", c: "mut" }, { from: "a", to: "c", c: "mut" }, { from: "a", to: "d", c: "mut" }, { from: "b", to: "e", c: "mut" },
        { from: "d", to: "n", c: "acc", l: "right", lx: 14, at: "on rebranche" }],
      hi: [{ id: "r", c: "hot", at: "Pour insérer" }, { id: "a", c: "hot", at: "on descend" }, { id: "d", c: "hot", at: "une place vide" }, { id: "n", c: "ok", at: "on crée le nœud" }],
      notes: [{ t: "insérer 7 :  7 < 8 gauche · 7 > 3 droite · 7 > 6 droite ⟶ place vide", c: "hot", at: "Pour insérer" }] } },
    "arbres#4": { fig: { t: "graph", kind: "tree", cw: 50, rh: 50, nodes: [
      { id: "r", v: "8", c: 2 }, { id: "a", v: "3", c: 1, r: 1 }, { id: "b", v: "10", c: 3, r: 1 }, { id: "c", v: "1", c: 0.5, r: 2 }, { id: "d", v: "6", c: 1.5, r: 2 }, { id: "e", v: "14", c: 3.5, r: 2 }],
      edges: [{ from: "r", to: "a", c: "mut" }, { from: "r", to: "b", c: "mut" }, { from: "a", to: "c", c: "mut" }, { from: "a", to: "d", c: "mut" }, { from: "b", to: "e", c: "mut" }],
      hi: [{ id: "r", c: "hot", at: "tu compares" }, { id: "a", c: "hot", at: "tu descends à gauche" }, { id: "d", c: "ok", at: "quand tu as trouvé" }],
      notes: [{ t: "chercher 6 :  6 < 8 gauche · 6 > 3 droite · trouvé", c: "hot", at: "tu compares" }, { t: "absent ⟶ on tombe sur NULL", c: "bad", at: "un arbre vide" }] } },
    "arbres#5": { pts: null, ann: [[5, "① gauche", "d'abord les deux enfants"], [6, "② droite", "d'abord les deux enfants"], [7, "③ le nœud, en dernier", "en dernier"]], fig: [
      { t: "graph", kind: "tree", cw: 50, rh: 46, nodes: [
        { id: "r", v: "8", c: 2 }, { id: "a", v: "3", c: 1, r: 1 }, { id: "b", v: "10", c: 3, r: 1 }, { id: "c", v: "1", c: 0.5, r: 2 }, { id: "d", v: "6", c: 1.5, r: 2 }, { id: "e", v: "14", c: 3.5, r: 2 }],
        set: [{ id: "c", v: "①", c: "bad", at: 0.05 }, { id: "d", v: "②", c: "bad", at: 0.08 }, { id: "a", v: "③", c: "bad", at: 0.11 }, { id: "e", v: "④", c: "bad", at: 0.14 }, { id: "b", v: "⑤", c: "bad", at: 0.17 }, { id: "r", v: "⑥", c: "bad", at: "en dernier" }],
        edges: [{ from: "r", to: "a", c: "mut" }, { from: "r", to: "b", c: "mut" }, { from: "a", to: "c", c: "mut" }, { from: "a", to: "d", c: "mut" }, { from: "b", to: "e", c: "mut" }],
        notes: [{ t: "ordre des free : les enfants d'abord, la racine en dernier", c: "hot", at: "en dernier" }] },
      { t: "flow", dir: "col", sep: false, items: [{ t: "0 enfant", s: "libérer le nœud", at: "Aucun enfant" }, { t: "1 enfant", s: "il prend sa place", at: "Un enfant" },
        { t: "2 enfants", s: "copier le plus petit du côté droit, puis le supprimer là-bas", c: "hot", at: "Deux enfants" }] }] },

    // ================================================================ fichiers
    "fichiers#1": { pts: null, ann: [[2, "② tester", "Vérifier"], [5, "③ lire jusqu'à EOF", "Lire dans une boucle"], [9, "④ fermer", "Fermer"]], fig: [
      { t: "flow", items: [{ t: "fopen", c: "cy", at: "Ouvrir" }, { t: "NULL ?", s: "tester", c: "warn", at: "Vérifier" }, { t: "fgetc … EOF", s: "boucle", at: "Lire dans une boucle" }, { t: "fclose", c: "ok", at: "Fermer" }] },
      { t: "vs", bad: { h: "char c", s: "EOF (−1) se confond avec un vrai caractère", at: "pas un caractère" }, good: { h: "int c", s: "les 256 caractères + EOF : aucune confusion", at: "valeur spéciale" } }] },
    "fichiers#2": { ann: [[2, "le drapeau", "un drapeau"], [7, "un mot COMMENCE", "un nouveau mot commence"], [10, "on compte", "on compte"]], fig: { t: "arr", name: "texte", cells: ["␣", "l", "e", "␣", "␣", "c", "h", "a", "t"], cw: 32, idx: false,
      marks: [{ i: 0, l: "c", at: "on baisse" }, { i: 1, l: "c", c: "hot", at: "un nouveau mot commence" }, { i: 2, l: "c", at: 0.72 }, { i: 3, l: "c", at: 0.76 }, { i: 4, l: "c", at: 0.8 }, { i: 5, l: "c", c: "hot", at: "Plusieurs espaces" }, { i: 8, l: "c", at: "aucun problème" }],
      hi: [{ i: [1, 2], c: "ok", at: "un nouveau mot commence" }, { i: [3, 4], c: "dim", at: 0.76 }, { i: [5, 6, 7, 8], c: "ok", at: "Plusieurs espaces" }],
      notes: [{ t: "in_word = 1 · count = 1", c: "hot", at: "un nouveau mot commence", until: "Plusieurs espaces" }, { t: "in_word = 1 · count = 2 : les 2 espaces n'ont rien compté", c: "acc", at: "Plusieurs espaces", same: true }] } },
    "fichiers#3": { ann: [[1, "−1 si erreur", "moins un"], [6, "0 = fin", "zéro signifie la fin"], [7, "n, pas sizeof(buf)", "exactement ce nombre"]], fig: [
      { t: "flow", items: [{ t: "open", s: "fd = 3, ou −1", c: "cy", at: "La fonction open" }, { t: "read", s: "n octets lus · 0 = fin", at: "La fonction read" }, { t: "write(1, buf, n)", s: "n octets", c: "hot", at: "exactement ce nombre" }] },
      { t: "arr", name: "buf", cells: ["B", "o", "n", "j", "o", "?", "?", "?"], cw: 34, idx: false, at: "remplit un tampon",
        brk: [{ from: 0, to: 4, l: "n = 5 octets lus", c: "acc", at: "nombre d'octets lus" }, { from: 5, to: 7, l: "pas à écrire", c: "bad", at: "pas la taille du tampon", row: 1 }],
        hi: [{ i: [5, 6, 7], c: "dim", at: "pas la taille du tampon" }] }] },
    "fichiers#4": { fig: [
      { t: "tbl", head: ["option", "effet"], rows: [{ v: ["O_WRONLY", "écriture"], at: "écriture" }, { v: ["O_CREAT", "le créer s'il n'existe pas"], at: "création" }, { v: ["O_TRUNC", "le vider s'il existe"], at: "remise à zéro" }, { v: ["0644", "rw-r--r--"], c: "ok", at: "donne les droits" }] },
      { t: "flow", items: [{ t: "le système retire parfois des droits", c: "warn", at: "en retire" }, { t: "chmod après la création", c: "ok", at: "applique-les avec chmod" }] }] },

    // ================================================================ pointeurs de fonction
    "fonctions#1": { ann: [[6, "f : fonction int ⟶ int", "troisième paramètre"], [9, "appel normal", "normalement"], [12, "sans ( )", "sans parenthèses"]], fig: { t: "arr", name: "tab", cells: ["1", "2", "3"], cw: 50, at: "normalement",
      set: [{ i: 0, v: "2", c: "ok", at: "normalement" }, { i: 1, v: "4", c: "ok", at: 0.84 }, { i: 2, v: "6", c: "ok", at: 0.88 }],
      marks: [{ i: 0, l: "f(tab[i])", at: "normalement" }, { i: 1, l: "f(tab[i])", at: 0.84 }, { i: 2, l: "f(tab[i])", at: 0.88 }],
      notes: [{ t: "map(tab, 3, twice) : chaque case est doublée", c: "acc", at: "sans parenthèses" }] } },
    "fonctions#2": { pts: null, fig: [
      { t: "tbl", head: ["sur [1, 2, 3, 4]", "fait", "résultat"], rows: [{ v: ["map(twice)", "applique à chaque élément", "[2, 4, 6, 8]"], at: "Map applique" },
        { v: ["filter(pair)", "garde si le test est vrai", "[2, 4]"], at: "Filter garde" }, { v: ["fold(+)", "réduit à une valeur", "10"], at: "Fold réduit" }] },
      { t: "flow", items: [{ t: "filter : compter", s: "2 éléments gardés", c: "hot", at: "on compte d'abord" }, { t: "malloc(2 × sizeof(int))", at: "réserve la mémoire" }, { t: "remplir", c: "ok", at: "réserve la mémoire" }] }] },
    "fonctions#3": { ann: [[3, "valeur de départ : lis le sujet", "valeur de départ"], [5, "acc = f(acc, élément)", "range le résultat"]], fig: { t: "tbl", head: ["tab[i]", "acc = f(acc, tab[i])   avec f = +"], rows: [
      { v: ["départ", "acc = 0"], at: "un accumulateur" }, { v: ["1", "0 + 1 = 1"], at: "À chaque élément" }, { v: ["2", "1 + 2 = 3"], at: "avec l'accumulateur et l'élément" }, { v: ["3", "3 + 3 = 6"], at: "et on range" }, { v: ["4", "6 + 4 = 10"], c: "ok", at: "Lis la valeur" }] } },
    "fonctions#4": { ann: [[4, "la fonction à lancer", "associe un nom"], [8, "une ligne = une commande", "ajouter une ligne"]], fig: [
      { t: "tbl", head: ["name", "fn"], rows: [{ v: ['"add"', "add"], at: "associe un nom" }, { v: ['"sub"', "sub"], c: "ok", at: "associe un nom" }] },
      { t: "flow", items: [{ t: '"sub"', s: "commande reçue", at: "exécuter une commande" }, { t: "strcmp ligne par ligne", at: "on compare les noms" }, { t: "cmds[1].fn(a, b)", c: "ok", at: "on appelle la fonction" }] }] },

    // ================================================================ shell
    "shell#1": { ann: [[1, "le programme qui lit le script", "première ligne"], [2, "exactement 1 paramètre ?", "exactement un"], [3, "code 1 = erreur", "le code un"]], fig: { t: "tbl", head: ["./script.sh monde", "vaut"], rows: [
      { v: ["$1", "monde"], at: "dollar un" }, { v: ["$#", "1 (le nombre de paramètres)"], at: "dollar dièse" }, { v: ["exit 0", "succès"], c: "ok", at: "Zéro veut dire" }, { v: ["exit 1 (ou autre)", "erreur"], c: "bad", at: "tout le reste" }] } },
    "shell#2": { pts: null, fig: [
      { t: "vs", bad: { h: "rm $f", c: 'f="mon fichier.txt"\nrm mon fichier.txt', s: "coupé en 2 : « mon » et « fichier.txt »", at: "Sans eux" }, good: { h: 'rm -- "$f"', c: 'rm "mon fichier.txt"', s: "un seul fichier, le bon", at: "La règle d'or" } },
      { t: "flow", items: [{ t: "*.txt", s: "aucun fichier", c: "warn", at: "aucun fichier ne correspond" }, { t: 'f = "*.txt"', s: "le motif tel quel", c: "bad", at: "garde le motif" }, { t: '[ -e "$f" ] || continue', c: "ok", at: "on vérifie" }] }] },
    "shell#3": { fig: [
      { t: "tbl", head: ["écriture", "sens"], rows: [{ v: ["-eq", "égal"], at: "e q" }, { v: ["-lt", "plus petit"], at: "l t" }, { v: ["-gt", "plus grand"], at: "g t" }, { v: ["=", "chaînes égales"], at: "le signe égal" }, { v: ["$((i + 1))", "calcul"], at: "double parenthèse" }] },
      { t: "vs", at: "pas d'espace autour", bad: { h: "i = 1", s: "erreur : « i » est lu comme une commande" }, good: { h: "i=1", s: "affectation" } }] },
    "shell#4": { pts: null, fig: [
      { t: "tbl", head: ["outil", "rôle"], rows: [{ v: ["grep -E 'x'", "garde les lignes qui correspondent"], at: "Grep garde" }, { v: ["tr -d 'r'", "supprime ou remplace des caractères"], at: "Tr supprime" },
        { v: ["cut -d, -f2", "garde une colonne"], at: "Cut garde" }, { v: ["sed 's/a/b/'", "remplace un texte"], at: "Sed remplace" }, { v: ["find . -name", "cherche des fichiers"], at: "Find cherche" }] },
      { t: "flow", items: [{ t: "sort", at: "Sort et uniq" }, { t: "uniq -c", s: "compte", at: "Sort et uniq" }, { t: "sort -rn", s: "du plus fréquent", c: "ok", at: "Sort et uniq" }] },
      { t: "flow", items: [{ t: "commande 1", at: "la barre verticale" }, { t: "|", c: "hot", at: "la barre verticale" }, { t: "commande 2", s: "lit la sortie de la 1", c: "ok", at: "devient l'entrée" }] }] },

    // ================================================================ makefile
    "makefile#1": { ann: [[1, "cible : dépendances", "ce que je veux fabriquer"], [2, "TABULATION devant", "précédée d'une tabulation"]], fig: [
      { t: "flow", items: [{ t: "cible", s: "ce qu'on fabrique", c: "ok", at: "ce que je veux fabriquer" }, { t: "dépendances", s: "ce dont elle a besoin", at: "de quoi j'ai besoin" }, { t: "commande", s: "comment la fabriquer", c: "cy", at: "la commande à lancer" }] },
      { t: "vs", bad: { h: "des espaces", c: "main: main.o\n····gcc -o main main.o", s: "« missing separator »", at: "Avec des espaces" }, good: { h: "une tabulation", c: "main: main.o\n⇥   gcc -o main main.o", s: "ça marche", at: "précédée d'une tabulation" } }] },
    "makefile#2": { ann: [[5, "la 1ʳᵉ règle : make tout court", "par défaut"], [7, "assemble le programme", "assemble le programme"]], fig: { t: "graph", cw: 100, rh: 50, nodes: [
      { id: "all", v: "all", c: 1, r: 0, at: "la règle all" }, { id: "m", v: "main", c: 1, r: 1, at: "assemble le programme" },
      { id: "o1", v: "main.o", c: 0, r: 2, at: "fichiers objets" }, { id: "o2", v: "hello.o", c: 2, r: 2, at: "fichiers objets" },
      { id: "c1", v: "main.c", c: 0, r: 3, at: "tout seul" }, { id: "c2", v: "hello.c", c: 2, r: 3, at: "tout seul" }],
      edges: [{ from: "all", to: "m", at: "assemble le programme" }, { from: "m", to: "o1", at: "assemble le programme" }, { from: "m", to: "o2", at: "assemble le programme" },
        { from: "o1", to: "c1", c: "mut", l: "règle implicite", lx: 52, at: "tout seul" }, { from: "o2", to: "c2", c: "mut", at: "tout seul" }],
      hi: [{ id: "all", c: "ok", at: "par défaut" }],
      notes: [{ t: "flèche = « a besoin de »  ·  .o depuis .c : make sait faire", c: "mut", at: "tout seul" }] } },
    "makefile#3": { fig: [
      { t: "tbl", head: ["", "pour  main: main.o hello.o"], rows: [{ v: ["$@", "main (la cible)"], at: "Dollar arobase" }, { v: ["$<", "main.o (la 1ʳᵉ dépendance)"], at: "Dollar chevron" }, { v: ["$^", "main.o hello.o (toutes)"], at: "accent circonflexe" }] },
      { t: "flow", items: [{ t: ".PHONY: all clean", s: "pas des fichiers", at: "La ligne phony" }, { t: "make -n", s: "affiche sans lancer", c: "cy", at: "moins n" }, { t: "comparer au sujet", c: "ok", at: "comparer avec" }] }] },

    // ================================================================ style
    "style#1": { ann: [[2, "accolade seule", "seules sur leur ligne"], [3, "4 espaces", "quatre espaces"]], fig: { t: "vs", at: "Une seule déclaration", bad: { h: "int* p, q;", s: "deux déclarations, étoile mal placée" }, good: { h: "int *p;\nint q;", s: "une par ligne, étoile collée au nom" } } },
    "style#2": { pts: null, fig: { t: "tbl", head: ["règle", "limite"], rows: [
      { v: ["lignes par fonction", "≈ 25 (30 au plus)"], at: "vingt-cinq" }, { v: ["arguments", "4 au plus"], at: "quatre arguments" }, { v: ["trop long ?", "découper en fonctions static"], c: "ok", at: "découpe-la" },
      { v: ["cast", "✗ interdit"], c: "bad", at: "aucune conversion forcée" }, { v: ["goto", "✗ interdit"], c: "bad", at: "pas de goto" }, { v: ["variable globale", "✗ sauf si le sujet l'impose"], c: "bad", at: "variable globale" }] } },
    "style#3": { ann: [[1, "garde", "protégé par une garde"], [2, "garde", "deux premières lignes"], [6, "fin de la garde", "et la dernière"]], fig: [
      { t: "flow", items: [{ t: '#include "foo.h" deux fois', c: "warn", at: "inclus deux fois" }, { t: "FOO_H déjà défini", s: "le 2ᵉ passage est sauté", c: "ok", at: "inclus deux fois" }] },
      { t: "vs", at: "détails invisibles", bad: { h: "invisible mais compté", c: "int foo(int n);····\n\n\n", s: "espaces en fin de ligne, lignes vides en double" }, good: { h: "propre", c: "int foo(int n);\n#endif ⏎", s: "le fichier finit par un retour à la ligne" } }] },
    "style#4": { pts: null, fig: { t: "flow", dir: "col", sep: false, items: [
      { t: "un main laissé dans le rendu", c: "bad", at: "Un main oublié" }, { t: "une fonction ou un en-tête non autorisés", c: "bad", at: "Une fonction ou un en-tête" }, { t: "une fuite de mémoire", c: "bad", at: "Une fuite" },
      { t: "un avertissement ignoré", c: "bad", at: "Un avertissement" }, { t: "un mauvais nom de fichier", c: "bad", at: "Un mauvais nom" }, { t: "vérifie ces 5 points avant chaque rendu", c: "ok", at: "Vérifie ces cinq points" }] } },
  };
})();
