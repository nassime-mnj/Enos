"use strict";
// Parcours SQL (SQLite) : de la première requête aux fonctions de fenêtre.
// Le code s'exécute dans une base en mémoire, vide à chaque lancement : chaque script crée donc ses tables.
// Dans un exercice, l'« entrée » d'un test (in) est le script qui prépare les tables ; il est exécuté juste avant la réponse.
(() => {
  const A = ACAD, L = (...a) => a.join("\n") + "\n";
  // ---------------------------------------------------------------- jeux de données des exercices
  const ELEVES = (rows) => "CREATE TABLE eleves (id INTEGER PRIMARY KEY, nom TEXT, age INTEGER, ville TEXT);\nINSERT INTO eleves VALUES " + rows + ";";
  const VENTES = (rows) => "CREATE TABLE ventes (id INTEGER PRIMARY KEY, vendeur TEXT, produit TEXT, montant INTEGER);\nINSERT INTO ventes VALUES " + rows + ";";
  const BOUTIQUE = (clients, commandes) => "CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT);\nCREATE TABLE commandes (id INTEGER PRIMARY KEY, client_id INTEGER REFERENCES clients(id), total INTEGER);\nINSERT INTO clients VALUES " + clients + ";" + (commandes ? "\nINSERT INTO commandes VALUES " + commandes + ";" : "");
  const STOCK = (rows) => "CREATE TABLE stock (ref TEXT PRIMARY KEY, nom TEXT, quantite INTEGER, prix INTEGER);\nINSERT INTO stock VALUES " + rows + ";";
  const NOTES = (rows) => "CREATE TABLE notes (eleve TEXT, matiere TEXT, note INTEGER);\nINSERT INTO notes VALUES " + rows + ";";

  A.add("sql", {
    id: "select", t: "SELECT : interroger une table", lv: 1, min: 5, why: "lire exactement les données dont tu as besoin", when: "toute application qui stocke quelque chose : comptes, commandes, scores, messages",
    stages: [{ t: "Créer, remplir, lire", code: L(
      "CREATE TABLE eleves (id INTEGER PRIMARY KEY, nom TEXT, age INTEGER, ville TEXT);",
      "INSERT INTO eleves VALUES (1, 'Ada', 21, 'Paris'), (2, 'Linus', 19, 'Lyon'), (3, 'Grace', 23, 'Paris');",
      "SELECT nom, age FROM eleves;",
      "SELECT nom FROM eleves WHERE ville = 'Paris' AND age > 21;"),
      notes: { 1: "Une **table** = des colonnes typées. `PRIMARY KEY` : identifiant **unique** de chaque ligne.", 2: "Le texte se met entre **apostrophes** `'Paris'`. Les guillemets doubles désignent un nom de colonne.", 3: "`SELECT colonnes FROM table` : on choisit les **colonnes**. `*` les prend toutes.", 4: "`WHERE` choisit les **lignes**. On combine avec `AND`, `OR`, `NOT`." },
      steps: [
        S(1, "La table `eleves` est créée, **vide** : quatre colonnes, aucune ligne.", {}, "", { h: { eleves: "(vide) colonnes : id, nom, age, ville" } }),
        S(2, "Trois lignes sont insérées d'un coup. Une ligne = un **enregistrement**.", { lignes: 3 }, "", { h: { eleves: "(1, Ada, 21, Paris) ⏎ (2, Linus, 19, Lyon) ⏎ (3, Grace, 23, Paris)" } }),
        S(3, "On ne demande que deux colonnes : la base parcourt les 3 lignes et ne garde que `nom` et `age`.", {}, "nom   | age\n------+----\nAda   | 21\nLinus | 19\nGrace | 23\n(3 lignes)\n\n"),
        S(4, "`WHERE` teste **chaque ligne** : Ada (Paris, 21) échoue car 21 n'est pas > 21 ; Linus n'est pas à Paris ; seule Grace passe.", { "lignes gardées": 1 }, "nom\n-----\nGrace\n(1 ligne)\n\n"),
      ] }],
    quiz: [
      { q: "Combien de lignes renvoie cette requête ?", code: "-- eleves : (Ada, 21), (Linus, 19), (Grace, 23)\nSELECT nom FROM eleves WHERE age >= 21;", o: ["1", "2", "3", "0"], a: 1, why: "`>=` inclut 21 : Ada (21) et Grace (23) passent le filtre." },
      { q: "Que se passe-t-il ?", code: "SELECT nom FROM eleves WHERE ville = \"Paris\";", o: ["Toujours correct", "Risqué : \"Paris\" est lu comme un nom de colonne", "Erreur de syntaxe partout", "Renvoie toutes les lignes"], a: 1, why: "En SQL standard, les guillemets doubles désignent un **identifiant**. Le texte s'écrit `'Paris'`." },
    ],
    ex: { prompt: "Table `eleves(id, nom, age, ville)`.\n\nAffiche le **nom** et la **ville** des élèves qui ont **strictement moins de 21 ans**.", starter: "-- Table : eleves(id, nom, age, ville)\nSELECT ", solution: "SELECT nom, ville FROM eleves WHERE age < 21;\n", hints: ["La forme : `SELECT colonnes FROM table WHERE condition;`", "La condition : `age < 21`"],
      tests: [{ in: ELEVES("(1, 'Ada', 21, 'Paris'), (2, 'Linus', 19, 'Lyon'), (3, 'Grace', 23, 'Paris')"), out: "nom   | ville\n------+------\nLinus | Lyon\n(1 ligne)" }, { in: ELEVES("(1, 'Alan', 18, 'Lille'), (2, 'Margaret', 20, 'Nice'), (3, 'Ken', 40, 'Lyon')"), out: "nom      | ville\n---------+------\nAlan     | Lille\nMargaret | Nice\n(2 lignes)" }], checks: [["WHERE|where", "WHERE"]] },
  });

  A.add("sql", {
    id: "tri", t: "Trier, limiter, chercher", lv: 1, min: 5, why: "présenter les résultats dans l'ordre utile", when: "classements, « les 10 derniers », recherche par début de nom",
    stages: [{ t: "ORDER BY, LIMIT, DISTINCT, LIKE", code: L(
      "CREATE TABLE eleves (id INTEGER PRIMARY KEY, nom TEXT, age INTEGER, ville TEXT);",
      "INSERT INTO eleves VALUES (1, 'Ada', 21, 'Paris'), (2, 'Linus', 19, 'Lyon'), (3, 'Grace', 23, 'Paris'), (4, 'Alan', 19, 'Lille');",
      "SELECT nom, age FROM eleves ORDER BY age DESC, nom;",
      "SELECT nom FROM eleves ORDER BY age, nom LIMIT 2;",
      "SELECT DISTINCT ville FROM eleves ORDER BY ville;",
      "SELECT nom FROM eleves WHERE nom LIKE 'A%' ORDER BY nom;"),
      notes: { 3: "Sans `ORDER BY`, l'ordre des lignes n'est **pas garanti**. `DESC` = décroissant ; la 2ᵉ clé départage les égalités.", 4: "`LIMIT n` coupe **après** le tri.", 5: "`DISTINCT` supprime les doublons du résultat.", 6: "`LIKE` : `%` = n'importe quelle suite de caractères, `_` = un seul caractère." },
      steps: [
        S(1, "Même table que dans la leçon précédente.", {}, "", { h: { eleves: "(vide)" } }),
        S(2, "Quatre élèves, dont deux de 19 ans.", { lignes: 4 }, "", { h: { eleves: "(1, Ada, 21, Paris) ⏎ (2, Linus, 19, Lyon) ⏎ (3, Grace, 23, Paris) ⏎ (4, Alan, 19, Lille)" } }),
        S(3, "Tri par âge **décroissant** ; Alan et Linus ont le même âge, donc `nom` les départage (ordre alphabétique).", {}, "nom   | age\n------+----\nGrace | 23\nAda   | 21\nAlan  | 19\nLinus | 19\n(4 lignes)\n\n"),
        S(4, "Tri par âge croissant (le nom départage les deux élèves de 19 ans), puis on ne garde que les **2 premières** lignes.", {}, "nom\n-----\nAlan\nLinus\n(2 lignes)\n\n"),
        S(5, "Paris apparaît deux fois dans la table, une seule fois dans le résultat.", {}, "ville\n-----\nLille\nLyon\nParis\n(3 lignes)\n\n"),
        S(6, "`'A%'` : tous les noms qui **commencent** par A.", {}, "nom\n----\nAda\nAlan\n(2 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "Quelle requête donne les 3 élèves les plus âgés ?", code: "-- eleves(id, nom, age, ville)", o: ["SELECT * FROM eleves LIMIT 3 ORDER BY age DESC;", "SELECT * FROM eleves ORDER BY age DESC LIMIT 3;", "SELECT TOP 3 * FROM eleves ORDER BY age;", "SELECT * FROM eleves WHERE age = MAX(age) LIMIT 3;"], a: 1, why: "L'ordre des clauses est fixe : `WHERE` → `ORDER BY` → `LIMIT`." },
      { q: "Que trouve ce filtre ?", code: "SELECT nom FROM eleves WHERE nom LIKE '_a%';", o: ["Les noms qui commencent par a", "Les noms dont la 2ᵉ lettre est a", "Les noms qui contiennent a", "Les noms de 2 lettres"], a: 1, why: "`_` remplace **exactement un** caractère, puis `a`, puis n'importe quoi." },
    ],
    ex: { prompt: "Table `eleves(id, nom, age, ville)`.\n\nAffiche le **nom** et l'**age** des **2 élèves les plus âgés**, du plus âgé au moins âgé. En cas d'égalité d'âge, ordre alphabétique du nom.", starter: "-- Table : eleves(id, nom, age, ville)\nSELECT ", solution: "SELECT nom, age FROM eleves ORDER BY age DESC, nom LIMIT 2;\n", hints: ["`ORDER BY age DESC, nom`", "Puis `LIMIT 2` tout à la fin."],
      tests: [{ in: ELEVES("(1, 'Ada', 21, 'Paris'), (2, 'Linus', 19, 'Lyon'), (3, 'Grace', 23, 'Paris')"), out: "nom   | age\n------+----\nGrace | 23\nAda   | 21\n(2 lignes)" }, { in: ELEVES("(1, 'Zoe', 30, 'Lille'), (2, 'Bob', 30, 'Nice'), (3, 'Al', 30, 'Lyon'), (4, 'Kim', 12, 'Lyon')"), out: "nom | age\n----+----\nAl  | 30\nBob | 30\n(2 lignes)" }], checks: [["ORDER BY|order by", "ORDER BY"], ["LIMIT|limit", "LIMIT"]] },
  });

  A.add("sql", {
    id: "agg", t: "Compter et regrouper : GROUP BY", lv: 2, min: 7, why: "résumer des milliers de lignes en quelques chiffres", when: "statistiques, tableaux de bord, « chiffre d'affaires par vendeur »",
    stages: [{ t: "Agrégats et groupes", code: L(
      "CREATE TABLE ventes (id INTEGER PRIMARY KEY, vendeur TEXT, produit TEXT, montant INTEGER);",
      "INSERT INTO ventes VALUES (1, 'Ada', 'clavier', 40), (2, 'Linus', 'souris', 20), (3, 'Ada', 'ecran', 150), (4, 'Grace', 'souris', 20), (5, 'Ada', 'souris', 20);",
      "SELECT COUNT(*) AS nb, SUM(montant) AS total, AVG(montant) AS moyenne FROM ventes;",
      "SELECT vendeur, COUNT(*) AS nb, SUM(montant) AS total FROM ventes GROUP BY vendeur ORDER BY vendeur;",
      "SELECT vendeur, SUM(montant) AS total FROM ventes GROUP BY vendeur HAVING SUM(montant) > 20 ORDER BY total DESC;"),
      notes: { 3: "Un **agrégat** (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) écrase plusieurs lignes en une valeur. `AS` renomme la colonne.", 4: "`GROUP BY` fait un **paquet par valeur** ; l'agrégat est calculé dans chaque paquet.", 5: "`WHERE` filtre les lignes **avant** le regroupement, `HAVING` filtre les groupes **après**." },
      steps: [
        S(1, "Une table de ventes.", {}, "", { h: { ventes: "(vide)" } }),
        S(2, "Cinq ventes : Ada en a 3, Linus 1, Grace 1.", { lignes: 5 }, "", { h: { ventes: "(1, Ada, clavier, 40) ⏎ (2, Linus, souris, 20) ⏎ (3, Ada, ecran, 150) ⏎ (4, Grace, souris, 20) ⏎ (5, Ada, souris, 20)" } }),
        S(3, "Sans `GROUP BY`, toute la table forme **un seul groupe** : 5 lignes, 250 au total, 50 de moyenne.", { groupes: 1 }, "nb | total | moyenne\n---+-------+--------\n5  | 250   | 50.0\n(1 ligne)\n\n"),
        S(4, "Les lignes sont rangées en 3 paquets (Ada, Grace, Linus) puis comptées et additionnées paquet par paquet.", { groupes: 3 }, "vendeur | nb | total\n--------+----+------\nAda     | 3  | 210\nGrace   | 1  | 20\nLinus   | 1  | 20\n(3 lignes)\n\n", { h: { "groupe Ada": "40 + 150 + 20 = 210", "groupe Grace": "20", "groupe Linus": "20" } }),
        S(5, "`HAVING` élimine les groupes dont le total ne dépasse pas 20 : il ne reste qu'Ada.", { "groupes gardés": 1 }, "vendeur | total\n--------+------\nAda     | 210\n(1 ligne)\n\n"),
      ] }],
    quiz: [
      { q: "Pourquoi cette requête est-elle refusée ?", code: "SELECT vendeur, SUM(montant) FROM ventes\nWHERE SUM(montant) > 100 GROUP BY vendeur;", o: ["Il manque ORDER BY", "Un agrégat ne peut pas être dans WHERE : il faut HAVING", "SUM ne marche que sur du texte", "GROUP BY doit être avant WHERE"], a: 1, why: "`WHERE` s'applique ligne par ligne, **avant** que les sommes existent. Les conditions sur un agrégat vont dans `HAVING`." },
      { q: "Que compte COUNT(produit) ?", code: "SELECT COUNT(produit) FROM ventes;", o: ["Les produits différents", "Les lignes où produit n'est pas NULL", "Toutes les lignes, toujours", "La longueur des noms"], a: 1, why: "`COUNT(colonne)` ignore les `NULL`. `COUNT(*)` compte toutes les lignes ; `COUNT(DISTINCT produit)` compte les valeurs différentes." },
    ],
    ex: { prompt: "Table `ventes(id, vendeur, produit, montant)`.\n\nPour chaque **produit**, affiche le produit, le nombre de ventes (colonne nommée `nb`) et le montant total (colonne nommée `total`). Trie par **total décroissant**, puis par produit.", starter: "-- Table : ventes(id, vendeur, produit, montant)\nSELECT ", solution: "SELECT produit, COUNT(*) AS nb, SUM(montant) AS total\nFROM ventes\nGROUP BY produit\nORDER BY total DESC, produit;\n", hints: ["Un paquet par produit : `GROUP BY produit`.", "Nomme les colonnes : `COUNT(*) AS nb, SUM(montant) AS total`.", "`ORDER BY total DESC, produit`"],
      tests: [{ in: VENTES("(1, 'Ada', 'clavier', 40), (2, 'Linus', 'souris', 20), (3, 'Ada', 'ecran', 150), (4, 'Grace', 'souris', 20), (5, 'Ada', 'souris', 20)"), out: "produit | nb | total\n--------+----+------\necran   | 1  | 150\nsouris  | 3  | 60\nclavier | 1  | 40\n(3 lignes)" }, { in: VENTES("(1, 'A', 'x', 5), (2, 'B', 'y', 5), (3, 'C', 'a', 7)"), out: "produit | nb | total\n--------+----+------\na       | 1  | 7\nx       | 1  | 5\ny       | 1  | 5\n(3 lignes)" }], checks: [["GROUP BY|group by", "GROUP BY"]] },
  });

  A.add("sql", {
    id: "join", t: "JOIN : relier deux tables", lv: 3, min: 8, why: "ranger chaque information à un seul endroit et la retrouver", when: "dès qu'il y a une relation : un client et ses commandes, un auteur et ses livres",
    stages: [{ t: "Clé étrangère et jointure", code: L(
      "CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT);",
      "CREATE TABLE commandes (id INTEGER PRIMARY KEY, client_id INTEGER REFERENCES clients(id), total INTEGER);",
      "INSERT INTO clients VALUES (1, 'Ada'), (2, 'Linus'), (3, 'Grace');",
      "INSERT INTO commandes VALUES (10, 1, 50), (11, 1, 30), (12, 2, 70);",
      "SELECT c.nom, o.id AS commande, o.total",
      "FROM clients AS c",
      "JOIN commandes AS o ON o.client_id = c.id",
      "ORDER BY o.id;"),
      notes: { 2: "`client_id` est une **clé étrangère** : elle contient l'`id` d'un client. Le nom du client n'est écrit qu'**une fois**, dans `clients`.", 6: "`AS c` : un **alias** pour écrire court.", 7: "`ON` dit **comment** faire correspondre les lignes des deux tables." },
      steps: [
        S(1, "Table des clients.", {}, "", { h: { clients: "(vide)" } }),
        S(2, "Table des commandes : chaque commande **pointe** vers son client par `client_id`.", {}, "", { h: { commandes: "(vide)" } }),
        S(3, "Trois clients.", {}, "", { h: { clients: "(1, Ada) ⏎ (2, Linus) ⏎ (3, Grace)" } }),
        S(4, "Trois commandes : deux pour le client 1, une pour le client 2. Grace n'a rien commandé.", {}, "", { h: { commandes: "(10, client 1, 50) ⏎ (11, client 1, 30) ⏎ (12, client 2, 70)" } }),
        S(7, "Pour chaque commande, la base cherche le client dont `id` vaut `client_id` et **colle** les deux lignes.", { paires: 3 }, "", { h: { jointure: "10↔Ada ⏎ 11↔Ada ⏎ 12↔Linus" } }),
        S(8, "Résultat : une ligne par paire. Grace **n'apparaît pas** : un `JOIN` simple ne garde que les correspondances.", {}, "nom   | commande | total\n------+----------+------\nAda   | 10       | 50\nAda   | 11       | 30\nLinus | 12       | 70\n(3 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "Clients : Ada, Linus, Grace. Commandes : 2 pour Ada, 1 pour Linus. Combien de lignes ?", code: "SELECT * FROM clients c JOIN commandes o ON o.client_id = c.id;", o: ["3", "2", "9", "6"], a: 0, why: "Une ligne par **correspondance** : 2 (Ada) + 1 (Linus). Grace, sans commande, disparaît." },
      { q: "Et si on oublie la condition ON ?", code: "SELECT * FROM clients, commandes;", o: ["Erreur", "3 lignes", "9 lignes : toutes les combinaisons", "0 ligne"], a: 2, why: "Sans condition, c'est un **produit cartésien** : 3 clients × 3 commandes = 9 lignes. Bug classique et coûteux." },
    ],
    ex: { prompt: "Tables `clients(id, nom)` et `commandes(id, client_id, total)`.\n\nAffiche, pour chaque client **ayant au moins une commande**, son `nom` et la somme de ses commandes (colonne nommée `depense`). Trie par **nom**.", starter: "-- Tables : clients(id, nom)   commandes(id, client_id, total)\nSELECT ", solution: "SELECT c.nom, SUM(o.total) AS depense\nFROM clients AS c\nJOIN commandes AS o ON o.client_id = c.id\nGROUP BY c.id, c.nom\nORDER BY c.nom;\n", hints: ["Relie les tables : `JOIN commandes AS o ON o.client_id = c.id`.", "Puis regroupe par client et additionne : `SUM(o.total) AS depense`."],
      tests: [{ in: BOUTIQUE("(1, 'Ada'), (2, 'Linus'), (3, 'Grace')", "(10, 1, 50), (11, 1, 30), (12, 2, 70)"), out: "nom   | depense\n------+--------\nAda   | 80\nLinus | 70\n(2 lignes)" }, { in: BOUTIQUE("(1, 'Zed'), (2, 'Bea')", "(1, 2, 5), (2, 2, 5), (3, 1, 1)"), out: "nom | depense\n----+--------\nBea | 10\nZed | 1\n(2 lignes)" }], checks: [["JOIN|join", "JOIN"]] },
  });

  A.add("sql", {
    id: "left", t: "LEFT JOIN et la valeur NULL", lv: 3, min: 7, why: "ne perdre personne dans une jointure et manier l'absence de valeur", when: "« les clients sans commande », les champs facultatifs, les rapports complets",
    stages: [{ t: "Garder tout le côté gauche", code: L(
      "CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT);",
      "CREATE TABLE commandes (id INTEGER PRIMARY KEY, client_id INTEGER REFERENCES clients(id), total INTEGER);",
      "INSERT INTO clients VALUES (1, 'Ada'), (2, 'Linus'), (3, 'Grace');",
      "INSERT INTO commandes VALUES (10, 1, 50), (12, 2, 70);",
      "SELECT c.nom, o.total FROM clients c LEFT JOIN commandes o ON o.client_id = c.id ORDER BY c.nom;",
      "SELECT c.nom FROM clients c LEFT JOIN commandes o ON o.client_id = c.id WHERE o.id IS NULL;",
      "SELECT c.nom, COALESCE(SUM(o.total), 0) AS depense FROM clients c LEFT JOIN commandes o ON o.client_id = c.id GROUP BY c.id ORDER BY c.nom;"),
      notes: { 5: "`LEFT JOIN` garde **toutes** les lignes de la table de gauche ; sans correspondance, les colonnes de droite valent `NULL`.", 6: "`NULL` = « valeur inconnue ». On le teste avec `IS NULL`, **jamais** avec `= NULL`.", 7: "`COALESCE(a, b)` renvoie le premier argument non NULL : pratique pour afficher 0 au lieu de NULL." },
      steps: [
        S(1, "Les clients.", {}, "", { h: { clients: "(vide)" } }),
        S(2, "Les commandes.", {}, "", { h: { commandes: "(vide)" } }),
        S(3, "Trois clients.", {}, "", { h: { clients: "(1, Ada) ⏎ (2, Linus) ⏎ (3, Grace)" } }),
        S(4, "Deux commandes ; Grace n'en a aucune.", {}, "", { h: { commandes: "(10, client 1, 50) ⏎ (12, client 2, 70)" } }),
        S(5, "Grace est **gardée** : comme aucune commande ne lui correspond, `o.total` vaut `NULL`.", {}, "nom   | total\n------+------\nAda   | 50\nGrace | NULL\nLinus | 70\n(3 lignes)\n\n"),
        S(6, "Astuce classique : après un `LEFT JOIN`, `WHERE o.id IS NULL` isole ceux qui **n'ont pas** de correspondance.", {}, "nom\n-----\nGrace\n(1 ligne)\n\n"),
        S(7, "`SUM` d'un groupe sans commande donne `NULL` ; `COALESCE` le remplace par 0.", {}, "nom   | depense\n------+--------\nAda   | 50\nGrace | 0\nLinus | 70\n(3 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "Combien de lignes renvoie cette requête ?", code: "-- 4 lignes dans t, dont une où x est NULL\nSELECT * FROM t WHERE x = NULL;", o: ["1", "0", "4", "Erreur"], a: 1, why: "Toute comparaison avec `NULL` donne « inconnu », jamais vrai. Il faut écrire `x IS NULL`." },
      { q: "Que vaut cette expression ?", code: "SELECT COALESCE(NULL, NULL, 7, 9);", o: ["NULL", "7", "9", "16"], a: 1, why: "`COALESCE` renvoie le **premier** argument qui n'est pas `NULL`." },
    ],
    ex: { prompt: "Tables `clients(id, nom)` et `commandes(id, client_id, total)`.\n\nAffiche **tous** les clients avec leur `nom` et leur nombre de commandes (colonne nommée `nb`), y compris ceux qui n'en ont **aucune** (`nb` = 0). Trie par **nom**.", starter: "-- Tables : clients(id, nom)   commandes(id, client_id, total)\nSELECT ", solution: "SELECT c.nom, COUNT(o.id) AS nb\nFROM clients AS c\nLEFT JOIN commandes AS o ON o.client_id = c.id\nGROUP BY c.id, c.nom\nORDER BY c.nom;\n", hints: ["Il faut garder tous les clients : `LEFT JOIN`.", "`COUNT(o.id)` ignore les NULL : il donne 0 pour un client sans commande (alors que `COUNT(*)` donnerait 1)."],
      tests: [{ in: BOUTIQUE("(1, 'Ada'), (2, 'Linus'), (3, 'Grace')", "(10, 1, 50), (11, 1, 30), (12, 2, 70)"), out: "nom   | nb\n------+---\nAda   | 2\nGrace | 0\nLinus | 1\n(3 lignes)" }, { in: BOUTIQUE("(1, 'Zed'), (2, 'Bea')", ""), out: "nom | nb\n----+---\nBea | 0\nZed | 0\n(2 lignes)" }], checks: [["LEFT JOIN|left join|LEFT OUTER JOIN|left outer join", "LEFT JOIN"]] },
  });

  A.add("sql", {
    id: "dml", t: "Modifier les données : INSERT, UPDATE, DELETE", lv: 2, min: 6, why: "faire vivre la base, pas seulement la lire", when: "inscription d'un utilisateur, mise à jour d'un stock, suppression d'un compte",
    stages: [{ t: "Ajouter, modifier, supprimer", code: L(
      "CREATE TABLE stock (ref TEXT PRIMARY KEY, nom TEXT, quantite INTEGER, prix INTEGER);",
      "INSERT INTO stock (ref, nom, quantite, prix) VALUES ('C1', 'clavier', 5, 40);",
      "INSERT INTO stock VALUES ('S1', 'souris', 0, 20), ('E1', 'ecran', 2, 150);",
      "UPDATE stock SET quantite = quantite - 1 WHERE ref = 'C1';",
      "UPDATE stock SET prix = prix * 2;",
      "DELETE FROM stock WHERE quantite = 0;",
      "SELECT ref, nom, quantite, prix FROM stock ORDER BY ref;"),
      notes: { 2: "Nommer les colonnes rend l'`INSERT` robuste si la table change.", 4: "`UPDATE … SET … WHERE` : le `WHERE` choisit les lignes modifiées.", 5: "**Sans `WHERE`, toutes les lignes sont modifiées.** C'est l'erreur la plus chère du SQL.", 6: "`DELETE` suit la même règle : sans `WHERE`, la table est vidée." },
      steps: [
        S(1, "Un stock de produits, identifiés par leur référence.", {}, "", { h: { stock: "(vide)" } }),
        S(2, "Une première ligne.", { lignes: 1 }, "", { h: { stock: "(C1, clavier, 5, 40)" } }),
        S(3, "Deux lignes de plus.", { lignes: 3 }, "", { h: { stock: "(C1, clavier, 5, 40) ⏎ (S1, souris, 0, 20) ⏎ (E1, ecran, 2, 150)" } }),
        S(4, "Une seule ligne correspond à `ref = 'C1'` : sa quantité passe de 5 à 4.", { "lignes modifiées": 1 }, "", { h: { stock: "(C1, clavier, 4, 40) ⏎ (S1, souris, 0, 20) ⏎ (E1, ecran, 2, 150)" } }),
        S(5, "Pas de `WHERE` : **les trois** prix doublent.", { "lignes modifiées": 3 }, "", { h: { stock: "(C1, clavier, 4, 80) ⏎ (S1, souris, 0, 40) ⏎ (E1, ecran, 2, 300)" } }),
        S(6, "La souris, en rupture, est supprimée.", { lignes: 2, "lignes modifiées": null }, "", { h: { stock: "(C1, clavier, 4, 80) ⏎ (E1, ecran, 2, 300)" } }),
        S(7, "On vérifie l'état final.", {}, "ref | nom     | quantite | prix\n----+---------+----------+-----\nC1  | clavier | 4        | 80\nE1  | ecran   | 2        | 300\n(2 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "La table stock contient 500 produits. Combien de lignes cette requête modifie-t-elle ?", code: "UPDATE stock SET prix = 0;", o: ["0", "1", "500", "Erreur : WHERE obligatoire"], a: 2, why: "Sans `WHERE`, **toutes** les lignes sont touchées. Réflexe d'expert : écrire d'abord le `SELECT … WHERE`, vérifier, puis le transformer en `UPDATE`." },
      { q: "Que fait cette requête si 'C1' existe déjà ?", code: "INSERT INTO stock (ref, nom) VALUES ('C1', 'casque');", o: ["Remplace la ligne", "Ajoute un doublon", "Échoue : la clé primaire doit être unique", "Ne fait rien, sans erreur"], a: 2, why: "Une `PRIMARY KEY` interdit les doublons : la base refuse l'insertion (contrainte UNIQUE)." },
    ],
    ex: { prompt: "Table `stock(ref, nom, quantite, prix)`.\n\nÉcris **trois requêtes** dans l'ordre :\n- augmente de **10** la quantité du produit de référence `'C1'` ;\n- supprime les produits dont le prix est **supérieur à 100** ;\n- affiche `ref` et `quantite` de tout le stock, trié par `ref`.", starter: "-- Table : stock(ref, nom, quantite, prix)\n", solution: "UPDATE stock SET quantite = quantite + 10 WHERE ref = 'C1';\nDELETE FROM stock WHERE prix > 100;\nSELECT ref, quantite FROM stock ORDER BY ref;\n", hints: ["`UPDATE stock SET quantite = quantite + 10 WHERE …`", "`DELETE FROM stock WHERE prix > 100;`", "Termine par un `SELECT ref, quantite … ORDER BY ref;`"],
      tests: [{ in: STOCK("('C1', 'clavier', 5, 40), ('S1', 'souris', 0, 20), ('E1', 'ecran', 2, 150)"), out: "ref | quantite\n----+---------\nC1  | 15\nS1  | 0\n(2 lignes)" }, { in: STOCK("('A9', 'tour', 1, 900), ('C1', 'cable', 0, 100), ('B2', 'hub', 3, 101)"), out: "ref | quantite\n----+---------\nC1  | 10\n(1 ligne)" }], checks: [["UPDATE|update", "UPDATE"], ["DELETE|delete", "DELETE"]] },
  });

  A.add("sql", {
    id: "ddl", t: "Concevoir une table : types et contraintes", lv: 3, min: 7, why: "laisser la base refuser elle-même les données incohérentes", when: "au moment de créer le schéma : c'est là que se décide la qualité des données",
    stages: [{ t: "NOT NULL, UNIQUE, CHECK, DEFAULT", code: L(
      "CREATE TABLE comptes (",
      "  id INTEGER PRIMARY KEY,",
      "  email TEXT NOT NULL UNIQUE,",
      "  age INTEGER CHECK (age >= 13),",
      "  role TEXT NOT NULL DEFAULT 'membre'",
      ");",
      "INSERT INTO comptes (email, age) VALUES ('ada@mail.fr', 21);",
      "INSERT OR IGNORE INTO comptes (email, age) VALUES ('ada@mail.fr', 30);",
      "INSERT OR IGNORE INTO comptes (email, age) VALUES ('kid@mail.fr', 9);",
      "INSERT INTO comptes (email, age, role) VALUES ('linus@mail.fr', 19, 'admin');",
      "SELECT id, email, age, role FROM comptes ORDER BY id;"),
      notes: { 2: "`INTEGER PRIMARY KEY` : SQLite attribue l'`id` **tout seul** si on ne le donne pas.", 3: "`NOT NULL` : valeur obligatoire. `UNIQUE` : pas deux fois la même.", 4: "`CHECK` : une règle que chaque ligne doit respecter.", 5: "`DEFAULT` : valeur utilisée quand la colonne n'est pas fournie.", 8: "`INSERT OR IGNORE` (SQLite) : si une contrainte est violée, la ligne est **ignorée** au lieu de déclencher une erreur." },
      steps: [
        S(1, "On déclare la table **et ses règles**. Dorénavant c'est la base qui les fait respecter, pas ton programme.", {}, "", { h: { comptes: "(vide) règles : email obligatoire et unique, age ≥ 13, role = 'membre' par défaut" } }),
        S(7, "`id` et `role` ne sont pas fournis : `id` reçoit 1 automatiquement, `role` prend sa valeur par défaut.", { lignes: 1 }, "", { h: { comptes: "(1, ada@mail.fr, 21, membre)" } }),
        S(8, "Même email : la contrainte `UNIQUE` est violée. Avec un `INSERT` normal ce serait une **erreur** ; ici la ligne est ignorée.", { refusées: 1 }, ""),
        S(9, "9 ans : la contrainte `CHECK (age >= 13)` refuse la ligne.", { refusées: 2 }, ""),
        S(10, "Ligne valide : acceptée, avec un rôle explicite.", { lignes: 2 }, "", { h: { comptes: "(1, ada@mail.fr, 21, membre) ⏎ (2, linus@mail.fr, 19, admin)" } }),
        S(11, "Seules les deux lignes cohérentes existent.", {}, "id | email         | age | role\n---+---------------+-----+-------\n1  | ada@mail.fr   | 21  | membre\n2  | linus@mail.fr | 19  | admin\n(2 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "Quelle déclaration empêche deux comptes d'avoir le même pseudo ?", code: "CREATE TABLE comptes (id INTEGER PRIMARY KEY, pseudo TEXT ???);", o: ["NOT NULL", "UNIQUE", "DEFAULT ''", "CHECK (pseudo)"], a: 1, why: "`UNIQUE` interdit les doublons. `NOT NULL` oblige seulement à fournir une valeur." },
      { q: "Pourquoi déclarer les règles dans la table plutôt que dans le code de l'application ?", code: "age INTEGER CHECK (age >= 13)", o: ["C'est plus rapide à taper", "La règle vaut pour tous les programmes et tous les chemins d'écriture", "Le code de l'application ne peut pas tester un âge", "Les CHECK accélèrent les SELECT"], a: 1, why: "Une contrainte en base protège les données **quel que soit** le programme, le script ou la personne qui écrit." },
    ],
    ex: { prompt: "Crée la table `produits` avec :\n- `id` : entier, clé primaire ;\n- `nom` : texte, **obligatoire** et **unique** ;\n- `prix` : entier, obligatoire, **strictement positif** ;\n- `stock` : entier, obligatoire, **0 par défaut**.\n\nLe correcteur insère ensuite des lignes valides et invalides et vérifie ce qui reste.", starter: "CREATE TABLE produits (\n  id INTEGER PRIMARY KEY,\n  \n);\n", solution: "CREATE TABLE produits (\n  id INTEGER PRIMARY KEY,\n  nom TEXT NOT NULL UNIQUE,\n  prix INTEGER NOT NULL CHECK (prix > 0),\n  stock INTEGER NOT NULL DEFAULT 0\n);\n", hints: ["`nom TEXT NOT NULL UNIQUE`", "`prix INTEGER NOT NULL CHECK (prix > 0)`", "`stock INTEGER NOT NULL DEFAULT 0`"],
      tests: [{ in: "", out: "nom     | prix | stock\n--------+------+------\nclavier | 40   | 0\necran   | 150  | 3\n(2 lignes)", after: "INSERT OR IGNORE INTO produits (nom, prix) VALUES ('clavier', 40);\nINSERT OR IGNORE INTO produits (nom, prix) VALUES ('clavier', 55);\nINSERT OR IGNORE INTO produits (nom, prix) VALUES ('gratuit', 0);\nINSERT OR IGNORE INTO produits (nom, prix, stock) VALUES ('ecran', 150, 3);\nSELECT nom, prix, stock FROM produits ORDER BY nom;" }, { in: "", out: "nb | stock\n---+------\n1  | 0\n(1 ligne)", after: "INSERT OR IGNORE INTO produits (nom, prix) VALUES (NULL, 5);\nINSERT OR IGNORE INTO produits (nom) VALUES ('sans prix');\nINSERT OR IGNORE INTO produits (nom, prix) VALUES ('ok', 1);\nSELECT COUNT(*) AS nb, MIN(stock) AS stock FROM produits;" }], checks: [["CHECK|check", "CHECK"], ["UNIQUE|unique", "UNIQUE"], ["DEFAULT|default", "DEFAULT"]] },
  });

  A.add("sql", {
    id: "sub", t: "Sous-requêtes et CTE (WITH)", lv: 4, min: 8, why: "répondre à une question en plusieurs étapes lisibles", when: "« ceux qui sont au-dessus de la moyenne », rapports en plusieurs passes",
    stages: [{ t: "Une requête dans une requête", code: L(
      "CREATE TABLE notes (eleve TEXT, matiere TEXT, note INTEGER);",
      "INSERT INTO notes VALUES ('Ada', 'maths', 18), ('Ada', 'c', 16), ('Linus', 'maths', 9), ('Linus', 'c', 19), ('Grace', 'maths', 12), ('Grace', 'c', 10);",
      "SELECT eleve, note FROM notes WHERE note > (SELECT AVG(note) FROM notes) ORDER BY note DESC;",
      "SELECT eleve FROM notes WHERE matiere = 'maths' AND eleve IN (SELECT eleve FROM notes WHERE note >= 18) ORDER BY eleve;",
      "WITH moyennes AS (",
      "  SELECT eleve, AVG(note) AS moy FROM notes GROUP BY eleve",
      ")",
      "SELECT eleve, moy FROM moyennes WHERE moy >= 12 ORDER BY moy DESC;"),
      notes: { 3: "La sous-requête entre parenthèses est calculée **d'abord** : elle donne une seule valeur (la moyenne).", 4: "`IN (sous-requête)` : la sous-requête donne une **liste** de valeurs.", 5: "`WITH nom AS (…)` (**CTE**) : on nomme un résultat intermédiaire, puis on l'utilise comme une table.", 8: "On ne peut pas écrire `WHERE AVG(note) >= 12` : la CTE rend le calcul disponible comme une colonne ordinaire." },
      steps: [
        S(1, "Une note par élève et par matière.", {}, "", { h: { notes: "(vide)" } }),
        S(2, "Six notes.", { lignes: 6 }, "", { h: { notes: "(Ada, maths, 18) ⏎ (Ada, c, 16) ⏎ (Linus, maths, 9) ⏎ (Linus, c, 19) ⏎ (Grace, maths, 12) ⏎ (Grace, c, 10)" } }),
        S(3, "D'abord la sous-requête : la moyenne générale vaut 14. Puis la requête externe garde les notes > 14.", { "moyenne générale": 14 }, "eleve | note\n------+-----\nLinus | 19\nAda   | 18\nAda   | 16\n(3 lignes)\n\n"),
        S(4, "La sous-requête liste ceux qui ont au moins un 18 : Ada et Linus. La requête externe affiche leur ligne de maths.", { "moyenne générale": null, liste: "Ada, Linus" }, "eleve\n-----\nAda\nLinus\n(2 lignes)\n\n"),
        S(6, "La CTE `moyennes` est calculée : une ligne par élève.", { liste: null }, "", { h: { moyennes: "(Ada, 17.0) ⏎ (Linus, 14.0) ⏎ (Grace, 11.0)" } }),
        S(8, "On interroge `moyennes` comme une table : Grace (11) est éliminée.", {}, "eleve | moy\n------+-----\nAda   | 17.0\nLinus | 14.0\n(2 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "Que renvoie cette requête ?", code: "-- notes : 18, 16, 9, 19, 12, 10\nSELECT COUNT(*) FROM notes\nWHERE note = (SELECT MAX(note) FROM notes);", o: ["19", "1", "6", "0"], a: 1, why: "La sous-requête vaut 19 ; une seule ligne a cette note, donc `COUNT(*)` vaut 1." },
      { q: "Quel est l'intérêt principal d'une CTE (WITH) ?", code: "WITH t AS (SELECT …) SELECT … FROM t;", o: ["Elle rend la requête toujours plus rapide", "Elle crée une table permanente", "Elle nomme une étape pour rendre la requête lisible et réutilisable", "Elle remplace les index"], a: 2, why: "Une CTE est un **résultat intermédiaire nommé**, qui n'existe que le temps de la requête." },
    ],
    ex: { prompt: "Table `notes(eleve, matiere, note)`.\n\nAffiche les élèves dont la **moyenne** est **strictement supérieure à la moyenne générale** de toutes les notes. Colonnes : `eleve` et sa moyenne nommée `moy`. Trie par **eleve**.", starter: "-- Table : notes(eleve, matiere, note)\n", solution: "WITH moyennes AS (\n  SELECT eleve, AVG(note) AS moy FROM notes GROUP BY eleve\n)\nSELECT eleve, moy FROM moyennes\nWHERE moy > (SELECT AVG(note) FROM notes)\nORDER BY eleve;\n", hints: ["Étape 1 : une CTE avec la moyenne de chaque élève.", "Étape 2 : compare `moy` à `(SELECT AVG(note) FROM notes)`.", "Tu peux aussi utiliser `GROUP BY eleve HAVING AVG(note) > (SELECT …)`."],
      tests: [{ in: NOTES("('Ada', 'maths', 18), ('Ada', 'c', 16), ('Linus', 'maths', 9), ('Linus', 'c', 19), ('Grace', 'maths', 12), ('Grace', 'c', 10)"), out: "eleve | moy\n------+-----\nAda   | 17.0\n(1 ligne)" }, { in: NOTES("('Zed', 'c', 20), ('Bea', 'c', 20), ('Kim', 'c', 2)"), out: "eleve | moy\n------+-----\nBea   | 20.0\nZed   | 20.0\n(2 lignes)" }], checks: [["\\(\\s*(SELECT|select)", "une sous-requête"]] },
  });

  A.add("sql", {
    id: "tx", t: "Transactions et index", lv: 4, min: 8, why: "garder des données justes même en cas de panne, et des requêtes rapides", when: "virements, paiements, réservations ; tables de plus de quelques milliers de lignes",
    stages: [{ t: "Tout ou rien", code: L(
      "CREATE TABLE comptes (nom TEXT PRIMARY KEY, solde INTEGER CHECK (solde >= 0));",
      "INSERT INTO comptes VALUES ('Ada', 100), ('Linus', 20);",
      "BEGIN;",
      "UPDATE comptes SET solde = solde - 70 WHERE nom = 'Ada';",
      "UPDATE comptes SET solde = solde + 70 WHERE nom = 'Linus';",
      "COMMIT;",
      "BEGIN;",
      "UPDATE comptes SET solde = solde + 500 WHERE nom = 'Linus';",
      "ROLLBACK;",
      "SELECT nom, solde FROM comptes ORDER BY nom;"),
      notes: { 3: "`BEGIN` ouvre une **transaction** : les modifications qui suivent forment un bloc.", 6: "`COMMIT` valide **tout** le bloc d'un coup.", 9: "`ROLLBACK` **annule** tout ce qui a été fait depuis `BEGIN`.", 1: "La contrainte `CHECK (solde >= 0)` interdit un compte à découvert." },
      steps: [
        S(1, "Des comptes bancaires qui ne peuvent pas être négatifs.", {}, "", { h: { comptes: "(vide)" } }),
        S(2, "Ada a 100, Linus 20.", {}, "", { h: { comptes: "(Ada, 100) ⏎ (Linus, 20)" } }),
        S(3, "Début du virement : rien n'est encore définitif.", { transaction: "ouverte" }),
        S(4, "Ada est débitée. Si la machine tombait **maintenant**, sans transaction 70 auraient disparu.", {}, "", { h: { comptes: "(Ada, 30) ⏎ (Linus, 20)   ← non validé" } }),
        S(5, "Linus est crédité.", {}, "", { h: { comptes: "(Ada, 30) ⏎ (Linus, 90)   ← non validé" } }),
        S(6, "`COMMIT` : les deux modifications deviennent définitives **ensemble**. C'est l'**atomicité**.", { transaction: "validée" }, "", { h: { comptes: "(Ada, 30) ⏎ (Linus, 90)" } }),
        S(7, "Nouvelle transaction.", { transaction: "ouverte" }),
        S(8, "Un crédit douteux…", {}, "", { h: { comptes: "(Ada, 30) ⏎ (Linus, 590)   ← non validé" } }),
        S(9, "`ROLLBACK` : on revient à l'état d'avant `BEGIN`, comme si rien ne s'était passé.", { transaction: "annulée" }, "", { h: { comptes: "(Ada, 30) ⏎ (Linus, 90)" } }),
        S(10, "Le virement validé est là, le crédit annulé n'a laissé aucune trace.", { transaction: null }, "nom   | solde\n------+------\nAda   | 30\nLinus | 90\n(2 lignes)\n\n"),
      ] },
    { t: "Un index pour chercher vite", code: L(
      "CREATE TABLE logs (id INTEGER PRIMARY KEY, utilisateur TEXT, action TEXT);",
      "INSERT INTO logs (utilisateur, action) VALUES ('ada', 'login'), ('linus', 'login'), ('ada', 'achat'), ('grace', 'login');",
      "EXPLAIN QUERY PLAN SELECT action FROM logs WHERE utilisateur = 'ada';",
      "CREATE INDEX idx_logs_utilisateur ON logs (utilisateur);",
      "EXPLAIN QUERY PLAN SELECT action FROM logs WHERE utilisateur = 'ada';",
      "SELECT action FROM logs WHERE utilisateur = 'ada' ORDER BY id;"),
      notes: { 3: "`EXPLAIN QUERY PLAN` montre **comment** la base va s'y prendre, sans exécuter la requête.", 4: "Un **index** est une copie triée d'une colonne (un arbre B) : il permet de sauter directement aux bonnes lignes.", 5: "`SCAN` = lire toute la table. `SEARCH … USING INDEX` = aller droit au but." },
      steps: [
        S(1, "Un journal d'événements : le genre de table qui grossit vite.", {}, "", { h: { logs: "(vide)" } }),
        S(2, "Quatre lignes ici ; imagine-en dix millions.", { lignes: 4 }, "", { h: { logs: "(1, ada, login) ⏎ (2, linus, login) ⏎ (3, ada, achat) ⏎ (4, grace, login)" } }),
        S(3, "Sans index, le plan est un `SCAN` : la base lit **toutes** les lignes pour trouver celles d'ada.", { plan: "SCAN (tout lire)" }, "id | parent | notused | detail\n---+--------+---------+----------\n2  | 0      | 216     | SCAN logs\n(1 ligne)\n\n"),
        S(4, "On crée un index sur `utilisateur`.", {}, "", { h: { idx_logs_utilisateur: "ada → 1, 3 ⏎ grace → 4 ⏎ linus → 2" } }),
        S(5, "Le plan devient un `SEARCH … USING INDEX` : la base descend dans l'arbre et ne touche que 2 lignes.", { plan: "SEARCH (index)" }, "id | parent | notused | detail\n---+--------+---------+-------------------------------------------------------------\n3  | 0      | 62      | SEARCH logs USING INDEX idx_logs_utilisateur (utilisateur=?)\n(1 ligne)\n\n"),
        S(6, "Même résultat qu'avant, mais le coût ne dépend presque plus de la taille de la table.", {}, "action\n------\nlogin\nachat\n(2 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "Quel est le solde de Linus à la fin ?", code: "-- Linus : 20\nBEGIN;\nUPDATE comptes SET solde = solde + 30 WHERE nom = 'Linus';\nROLLBACK;\nSELECT solde FROM comptes WHERE nom = 'Linus';", o: ["50", "20", "30", "NULL"], a: 1, why: "`ROLLBACK` annule tout ce qui s'est passé depuis `BEGIN`." },
      { q: "Quel est le coût d'un index ?", code: "CREATE INDEX idx ON logs (utilisateur);", o: ["Aucun, il faut en mettre partout", "Les lectures deviennent plus lentes", "Chaque écriture doit aussi mettre l'index à jour, et il prend de la place", "Il empêche les JOIN"], a: 2, why: "Un index accélère les recherches mais **ralentit** `INSERT`/`UPDATE`/`DELETE` et occupe du disque : on indexe les colonnes qu'on filtre ou joint souvent." },
    ],
    ex: { prompt: "Table `comptes(nom, solde)`.\n\nÉcris un **virement de 40** de `'Ada'` vers `'Linus'` dans **une transaction** (`BEGIN` … `COMMIT`), puis affiche `nom` et `solde` de tous les comptes, triés par `nom`.", starter: "-- Table : comptes(nom, solde)\nBEGIN;\n\nCOMMIT;\n", solution: "BEGIN;\nUPDATE comptes SET solde = solde - 40 WHERE nom = 'Ada';\nUPDATE comptes SET solde = solde + 40 WHERE nom = 'Linus';\nCOMMIT;\nSELECT nom, solde FROM comptes ORDER BY nom;\n", hints: ["Deux `UPDATE` entre `BEGIN;` et `COMMIT;` : un débit, un crédit.", "`UPDATE comptes SET solde = solde - 40 WHERE nom = 'Ada';`", "Termine par `SELECT nom, solde FROM comptes ORDER BY nom;`"],
      tests: [{ in: "CREATE TABLE comptes (nom TEXT PRIMARY KEY, solde INTEGER CHECK (solde >= 0));\nINSERT INTO comptes VALUES ('Ada', 100), ('Linus', 20);", out: "nom   | solde\n------+------\nAda   | 60\nLinus | 60\n(2 lignes)" }, { in: "CREATE TABLE comptes (nom TEXT PRIMARY KEY, solde INTEGER CHECK (solde >= 0));\nINSERT INTO comptes VALUES ('Linus', 0), ('Zoe', 7), ('Ada', 40);", out: "nom   | solde\n------+------\nAda   | 0\nLinus | 40\nZoe   | 7\n(3 lignes)" }], checks: [["BEGIN|begin", "BEGIN"], ["COMMIT|commit|END|end", "COMMIT"]] },
  });

  A.add("sql", {
    id: "win", t: "Fonctions de fenêtre : classer sans regrouper", lv: 5, min: 9, why: "calculer un rang ou un cumul en gardant chaque ligne", when: "classements, « top 3 par catégorie », cumuls, comparaison avec la ligne précédente",
    stages: [{ t: "OVER (PARTITION BY … ORDER BY …)", code: L(
      "CREATE TABLE ventes (id INTEGER PRIMARY KEY, vendeur TEXT, produit TEXT, montant INTEGER);",
      "INSERT INTO ventes VALUES (1, 'Ada', 'clavier', 40), (2, 'Linus', 'souris', 20), (3, 'Ada', 'ecran', 150), (4, 'Linus', 'ecran', 150), (5, 'Ada', 'souris', 20);",
      "SELECT vendeur, montant, RANK() OVER (ORDER BY montant DESC) AS rang FROM ventes ORDER BY rang, vendeur;",
      "SELECT vendeur, produit, montant,",
      "  ROW_NUMBER() OVER (PARTITION BY vendeur ORDER BY montant DESC) AS n,",
      "  SUM(montant) OVER (PARTITION BY vendeur) AS total_vendeur",
      "FROM ventes ORDER BY vendeur, n;",
      "WITH classe AS (",
      "  SELECT vendeur, produit, montant, ROW_NUMBER() OVER (PARTITION BY vendeur ORDER BY montant DESC) AS n FROM ventes",
      ")",
      "SELECT vendeur, produit, montant FROM classe WHERE n = 1 ORDER BY vendeur;"),
      notes: { 3: "`OVER (…)` transforme une fonction en **fonction de fenêtre** : elle est calculée pour chaque ligne, **sans** écraser les lignes comme `GROUP BY`.", 5: "`PARTITION BY` découpe en paquets, comme `GROUP BY`, mais chaque ligne reste visible.", 6: "Un agrégat avec `OVER` : chaque ligne reçoit le total de **son** paquet.", 11: "On ne peut pas filtrer une fonction de fenêtre dans `WHERE` de la même requête : on passe par une CTE." },
      steps: [
        S(1, "Les ventes.", {}, "", { h: { ventes: "(vide)" } }),
        S(2, "Cinq ventes, deux vendeurs.", { lignes: 5 }, "", { h: { ventes: "(1, Ada, clavier, 40) ⏎ (2, Linus, souris, 20) ⏎ (3, Ada, ecran, 150) ⏎ (4, Linus, ecran, 150) ⏎ (5, Ada, souris, 20)" } }),
        S(3, "`RANK()` numérote selon le montant. Les ex æquo partagent le rang 1, et le suivant est **3** (le rang 2 est sauté).", {}, "vendeur | montant | rang\n--------+---------+-----\nAda     | 150     | 1\nLinus   | 150     | 1\nAda     | 40      | 3\nAda     | 20      | 4\nLinus   | 20      | 4\n(5 lignes)\n\n"),
        S(5, "La fenêtre est découpée par vendeur : la numérotation **recommence à 1** dans chaque paquet.", { paquets: 2 }, "", { h: { "fenêtre Ada": "150 → n=1 ⏎ 40 → n=2 ⏎ 20 → n=3", "fenêtre Linus": "150 → n=1 ⏎ 20 → n=2" } }),
        S(7, "Chaque ligne garde son détail **et** reçoit le total de son vendeur : impossible avec un simple `GROUP BY`.", {}, "vendeur | produit | montant | n | total_vendeur\n--------+---------+---------+---+--------------\nAda     | ecran   | 150     | 1 | 210\nAda     | clavier | 40      | 2 | 210\nAda     | souris  | 20      | 3 | 210\nLinus   | ecran   | 150     | 1 | 170\nLinus   | souris  | 20      | 2 | 170\n(5 lignes)\n\n"),
        S(9, "Le motif « top N par groupe » : on numérote dans une CTE…", {}, "", { h: { "fenêtre Ada": null, "fenêtre Linus": null, classe: "numéro n par vendeur" } }),
        S(11, "…puis on ne garde que `n = 1` : la meilleure vente de chaque vendeur.", {}, "vendeur | produit | montant\n--------+---------+--------\nAda     | ecran   | 150\nLinus   | ecran   | 150\n(2 lignes)\n\n"),
      ] }],
    quiz: [
      { q: "Montants : 150, 150, 40. Que donnent RANK() et DENSE_RANK() pour 40 ?", code: "RANK() OVER (ORDER BY montant DESC)\nDENSE_RANK() OVER (ORDER BY montant DESC)", o: ["3 et 3", "3 et 2", "2 et 2", "2 et 3"], a: 1, why: "`RANK` saute des rangs après des ex æquo (1, 1, 3) ; `DENSE_RANK` ne saute pas (1, 1, 2)." },
      { q: "La table a 5 lignes et 2 vendeurs. Combien de lignes renvoie cette requête ?", code: "SELECT vendeur, SUM(montant) OVER (PARTITION BY vendeur) FROM ventes;", o: ["2", "5", "1", "10"], a: 1, why: "Une fonction de fenêtre **ne regroupe pas** : chaque ligne est conservée. Avec `GROUP BY vendeur` on en aurait 2." },
    ],
    ex: { prompt: "Table `ventes(id, vendeur, produit, montant)`.\n\nPour chaque **produit**, affiche la vente la plus chère : colonnes `produit`, `vendeur`, `montant`. En cas d'égalité de montant, garde le vendeur qui vient en premier dans l'ordre alphabétique. Trie par **produit**.", starter: "-- Table : ventes(id, vendeur, produit, montant)\nWITH classe AS (\n  SELECT \n  FROM ventes\n)\nSELECT ", solution: "WITH classe AS (\n  SELECT produit, vendeur, montant,\n    ROW_NUMBER() OVER (PARTITION BY produit ORDER BY montant DESC, vendeur) AS n\n  FROM ventes\n)\nSELECT produit, vendeur, montant FROM classe WHERE n = 1 ORDER BY produit;\n", hints: ["Numérote dans chaque produit : `ROW_NUMBER() OVER (PARTITION BY produit ORDER BY montant DESC, vendeur) AS n`.", "Mets ce calcul dans une CTE, puis filtre `WHERE n = 1`."],
      tests: [{ in: VENTES("(1, 'Ada', 'clavier', 40), (2, 'Linus', 'souris', 20), (3, 'Ada', 'ecran', 150), (4, 'Linus', 'ecran', 170), (5, 'Ada', 'souris', 25)"), out: "produit | vendeur | montant\n--------+---------+--------\nclavier | Ada     | 40\necran   | Linus   | 170\nsouris  | Ada     | 25\n(3 lignes)" }, { in: VENTES("(1, 'Zed', 'x', 9), (2, 'Bea', 'x', 9), (3, 'Kim', 'y', 1)"), out: "produit | vendeur | montant\n--------+---------+--------\nx       | Bea     | 9\ny       | Kim     | 1\n(2 lignes)" }], checks: [["OVER|over", "OVER (fonction de fenêtre)"]] },
  });

  // ---------------------------------------------------------------- atelier et fiche
  A.templates = A.templates || {};
  A.templates.sql = [
    { n: "Première table", code: "-- La base est vide à chaque exécution : crée tes tables, remplis-les, interroge-les.\nCREATE TABLE eleves (id INTEGER PRIMARY KEY, nom TEXT, age INTEGER, ville TEXT);\nINSERT INTO eleves VALUES (1, 'Ada', 21, 'Paris'), (2, 'Linus', 19, 'Lyon'), (3, 'Grace', 23, 'Paris');\n\nSELECT * FROM eleves ORDER BY age;\n" },
    { n: "Deux tables et une jointure", code: "CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT);\nCREATE TABLE commandes (id INTEGER PRIMARY KEY, client_id INTEGER REFERENCES clients(id), total INTEGER);\nINSERT INTO clients VALUES (1, 'Ada'), (2, 'Linus'), (3, 'Grace');\nINSERT INTO commandes VALUES (10, 1, 50), (11, 1, 30), (12, 2, 70);\n\nSELECT c.nom, COUNT(o.id) AS nb, COALESCE(SUM(o.total), 0) AS depense\nFROM clients AS c\nLEFT JOIN commandes AS o ON o.client_id = c.id\nGROUP BY c.id\nORDER BY depense DESC;\n" },
  ];
  A.sheets.sql = `### SQL en 1 page
- Lire : \`SELECT colonnes FROM table WHERE condition ORDER BY col DESC LIMIT n;\`
- Ordre d'écriture : \`SELECT\` · \`FROM\` · \`JOIN\` · \`WHERE\` · \`GROUP BY\` · \`HAVING\` · \`ORDER BY\` · \`LIMIT\`
- Ordre d'exécution : \`FROM\`/\`JOIN\` → \`WHERE\` → \`GROUP BY\` → \`HAVING\` → \`SELECT\` → \`ORDER BY\` → \`LIMIT\`
- Agrégats : \`COUNT(*)\`, \`SUM\`, \`AVG\`, \`MIN\`, \`MAX\` · \`WHERE\` filtre les lignes, \`HAVING\` filtre les groupes
- Jointures : \`JOIN … ON a.id = b.a_id\` (correspondances seulement) · \`LEFT JOIN\` (garde tout le côté gauche)
- NULL : \`IS NULL\` / \`IS NOT NULL\` (jamais \`= NULL\`) · \`COALESCE(x, 0)\`
- Écrire : \`INSERT INTO t (a, b) VALUES (1, 2);\` · \`UPDATE t SET a = 1 WHERE …;\` · \`DELETE FROM t WHERE …;\`
- Schéma : \`PRIMARY KEY\`, \`NOT NULL\`, \`UNIQUE\`, \`CHECK (…)\`, \`DEFAULT\`, \`REFERENCES autre(id)\`
- Étapes : \`WITH nom AS (SELECT …) SELECT … FROM nom;\`
- Fenêtres : \`ROW_NUMBER() OVER (PARTITION BY g ORDER BY x DESC)\`, \`RANK()\`, \`SUM(x) OVER (…)\`
### Réflexes d'expert
- Le texte entre **apostrophes** : \`'Paris'\`
- Pas de \`ORDER BY\` = pas d'ordre garanti
- Avant un \`UPDATE\` ou un \`DELETE\`, lance le \`SELECT\` avec le même \`WHERE\`
- Plusieurs écritures liées : \`BEGIN; … COMMIT;\`
- Requête lente : \`EXPLAIN QUERY PLAN\`, puis un index sur la colonne filtrée ou jointe
- Dans un programme, **jamais** de requête construite par concaténation : utilise des paramètres (\`?\`) pour éviter l'injection SQL
### À savoir
- Ici le moteur est **SQLite**. PostgreSQL et MySQL partagent l'essentiel ; les types, les dates et quelques fonctions diffèrent.`;

  // ---------------------------------------------------------------- « compilation » : le trajet d'une requête
  const Q = "SELECT nom FROM eleves WHERE age > 20 ORDER BY nom;";
  A.compile.sql = {
    title: "De ta requête au résultat", intro: "Une requête SQL dit QUOI obtenir, pas COMMENT. C'est le moteur de la base qui choisit la méthode. Suis la requête à travers SQLite.", src: Q + "\n",
    stages: [
      { ic: "🔤", n: "Analyse", sub: "texte → arbre", why: "découper la requête en mots, vérifier la grammaire, puis vérifier que la table et les colonnes existent.", cmd: "", inL: "requête (texte)", inT: Q, outL: "arbre de la requête", outT: "SELECT\n ├─ colonnes : nom\n ├─ source   : eleves\n ├─ filtre   : age > 20\n └─ tri      : nom (croissant)", when: "**Quand y penser ?** Les messages `syntax error` et `no such column` viennent d'ici : la requête n'a même pas commencé à s'exécuter." },
      { ic: "🧭", n: "Planificateur", sub: "choisir la méthode", why: "comparer les façons d'obtenir le résultat (lire toute la table, passer par un index…) et garder la moins coûteuse.", cmd: "EXPLAIN QUERY PLAN SELECT nom FROM eleves WHERE age > 20 ORDER BY nom;", inL: "arbre + statistiques des tables", inT: "filtre : age > 20\ntri    : nom\nindex disponibles : aucun", outL: "plan d'exécution", outT: "SCAN eleves\nUSE TEMP B-TREE FOR ORDER BY\n\n(avec un index sur age :\n SEARCH eleves USING INDEX idx_age (age>?))", when: "**Quand regarder ?** Quand une requête est lente. `SCAN` sur une grosse table = il manque probablement un index." },
      { ic: "⚙️", n: "Bytecode", sub: "plan → instructions", why: "traduire le plan en un petit programme pour la machine virtuelle de SQLite. La requête est donc bien « compilée ».", cmd: "EXPLAIN SELECT nom FROM eleves WHERE age > 20 ORDER BY nom;", inL: "plan d'exécution", inT: "SCAN eleves\nUSE TEMP B-TREE FOR ORDER BY", outL: "programme (extrait)", outT: "OpenRead   eleves\nRewind                  ; première ligne\n  Column   age\n  Le       20 → suivant ; filtre age > 20\n  Column   nom\n  SorterInsert          ; mise de côté pour le tri\nNext                    ; ligne suivante\nSorterSort\n  ResultRow             ; une ligne de résultat", when: "**Quand y penser ?** Une requête **préparée** garde ce programme : la relancer avec d'autres paramètres (`?`) évite de tout réanalyser, et bloque l'injection SQL." },
      { ic: "🌳", n: "Stockage", sub: "pages et arbres B", why: "lire les lignes là où elles sont rangées : dans des pages de taille fixe organisées en arbre B, sur le disque ou en cache.", cmd: "", inL: "instructions de lecture", inT: "OpenRead eleves\nRewind … Next", outL: "lignes lues", outT: "page 2 (table eleves)\n  rowid 1 → (Ada, 21, Paris)    gardée\n  rowid 2 → (Linus, 19, Lyon)   rejetée\n  rowid 3 → (Grace, 23, Paris)  gardée", when: "**Quand y penser ?** Ce qui coûte, c'est le **nombre de pages lues**. Un index réduit ce nombre ; `SELECT *` sur des lignes larges l'augmente." },
      { ic: "📤", n: "Résultat", sub: "trier et renvoyer", why: "appliquer le tri, puis renvoyer les lignes une par une au programme qui a posé la question.", cmd: "", inL: "lignes gardées", inT: "Ada\nGrace", outL: "résultat", outT: "nom\n-----\nAda\nGrace\n(2 lignes)", when: "**À retenir :** l'ordre d'exécution n'est pas l'ordre d'écriture. `FROM` et `WHERE` passent avant `SELECT`, et `ORDER BY` arrive presque en dernier." },
    ],
    extra: "### Pourquoi c'est important\n- SQL est **déclaratif** : la même requête peut être exécutée de dix façons, le planificateur choisit.\n- Deux requêtes qui donnent le même résultat peuvent avoir des coûts très différents.\n- `EXPLAIN QUERY PLAN` est ton débogueur de performances.",
  };
})();
