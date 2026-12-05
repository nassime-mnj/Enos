"use strict";
// COURS VIDÉO « Exam de C » : les notions maîtresses, expliquées par ETO (le professeur) en scènes courtes.
// Une scène = ce qu'on VOIT (h : titre, code, hl : lignes mises en avant à partir de 1, pts : points clés) + ce qu'ETO DIT (say).
// « say » est écrit pour être PRONONCÉ (voix ElevenLabs « ETO », générée sur le téléphone puis gardée, voir m_academy.js) :
// pas de symboles ni de code lu tel quel, 400 caractères au plus par scène. Changer un « say » = une nouvelle génération (payante) de cette scène.
// Lecteur : cours.js. Les codes sont des modèles originaux de fonctions classiques, pas des sujets d'école.
(() => {
  const R = String.raw;
  window.ACAD_COURS = [
    {
      id: "methode", ic: "🧭", t: "Le jour J : la méthode", sub: "Ce qui rapporte des points avant même de coder",
      scenes: [
        { h: "Commence par le plus facile", pts: ["hello_world d'abord : points gratuits", "Il vérifie ton rendu : dossier, nom du fichier, git", "Ensuite : du plus facile au plus dur"],
          say: "Le jour de l'examen, tu commences par l'exercice le plus simple, le hello world. Pourquoi ? Parce qu'il donne des points gratuits, et surtout parce qu'il prouve que ton rendu fonctionne : le bon dossier, le bon nom de fichier, le bon envoi. Ensuite, tu avances du plus facile au plus dur, pas dans l'ordre du sujet." },
        { h: "Lis le rendu avant de coder", pts: ["Nom EXACT du dossier et du fichier", "Pas de main dans le rendu", "En-têtes et fonctions autorisés", "Un mauvais nom de fichier = zéro"],
          say: "Avant d'écrire une seule ligne, lis la partie rendu du sujet. Tu y trouves le nom exact du dossier et du fichier, les fonctions autorisées, et une règle qui piège beaucoup de monde : pas de fonction main dans ce que tu rends. Un code parfait dans un fichier mal nommé vaut zéro." },
        { h: "Compile avec les vrais drapeaux", code: R`gcc -std=c99 -pedantic -Werror \
    -Wall -Wextra -Wvla \
    -fsanitize=address -g \
    ex.c main.c`, hl: [1, 3], pts: ["Ton main de test : dans un fichier À PART", "-Werror : un avertissement = une erreur", "-fsanitize=address : montre les fautes de mémoire"],
          say: "Pour tester, tu écris ton propre main dans un fichier à part, que tu ne rends jamais. Et tu compiles avec les mêmes options que la correction. L'option Werror transforme chaque avertissement en erreur. L'option fsanitize te montre les fautes de mémoire, avec la ligne exacte. Corrige toujours la première erreur affichée, puis recompile." },
        { h: "Teste les cas limites", code: R`./a.out | cat -e`, pts: ["Chaîne vide, 0, négatif, taille 0", "Un seul élément, NULL si le sujet en parle", "La sortie est comparée AU CARACTÈRE PRÈS"],
          say: "Un exercice se perd rarement sur le cas normal. Il se perd sur les cas limites : la chaîne vide, le zéro, le nombre négatif, le tableau de taille zéro. Teste-les à chaque fois. Et comme la correction compare ta sortie au caractère près, affiche-la avec la commande cat moins e : elle rend visibles les espaces et les retours à la ligne en trop." },
        { h: "La règle des dix minutes", pts: ["Bloqué plus de 10 minutes : exercice suivant", "Tu y reviens à la fin", "Rends après CHAQUE exercice réussi"],
          say: "Dernière règle de méthode. Si tu es bloqué depuis plus de dix minutes, tu passes à l'exercice suivant et tu reviens à la fin. Une petite fonction qui marche rapporte plus qu'un gros exercice à moitié fini. Et tu rends ton travail après chaque exercice réussi, pas à la dernière minute." },
      ],
    },
    {
      id: "pointeurs", ic: "📍", t: "Pointeurs : la notion numéro un", sub: "Adresse, étoile, échange, tableaux",
      scenes: [
        { h: "Un pointeur = une adresse", code: R`int x = 42;
int *p = &x;`, hl: [2], pts: ["&x : l'adresse de x", "p : une variable qui contient cette adresse"],
          say: "Tout l'examen repose sur une idée : le pointeur. Une variable vit quelque part dans la mémoire, à une adresse. Un pointeur est simplement une variable qui contient cette adresse. Ici, le symbole et commercial donne l'adresse de x, et p la garde. On dit que p pointe sur x." },
        { h: "L'étoile : aller voir à l'adresse", code: R`int x = 42;
int *p = &x;
*p = 7;
/* maintenant x vaut 7 */`, hl: [3], pts: ["*p : la case pointée par p", "Écrire dans *p, c'est écrire dans x"],
          say: "Avec l'étoile devant le pointeur, tu vas à l'adresse et tu touches la case qui s'y trouve. Écrire sept dans étoile p, c'est écrire sept dans x. C'est exactement pour ça que les pointeurs existent : modifier une variable qui n'est pas à toi." },
        { h: "Pourquoi : modifier depuis une fonction", code: R`void swap(int *a, int *b)
{
    int tmp = *a;
    *a = *b;
    *b = tmp;
}

swap(&x, &y);`, hl: [3, 4, 5], pts: ["Une fonction reçoit des COPIES", "Avec les adresses, elle modifie les originaux"],
          say: "En C, une fonction reçoit des copies de ses arguments. Si tu lui donnes deux entiers, elle échange deux copies, et rien ne change chez toi. Si tu lui donnes deux adresses, elle modifie les originaux. Retiens l'échange par cœur : une variable temporaire, puis trois lignes. Tu le réutiliseras dans tous les tris." },
        { h: "Un tableau, c'est déjà une adresse", code: R`int tab[3] = { 10, 20, 30 };
int *p = tab;

p[1]        /* 20 */
*(p + 1)    /* 20 aussi */`, hl: [4, 5], pts: ["Le nom du tableau = l'adresse de la première case", "p + 1 avance d'UNE CASE, pas d'un octet", "La taille n'est pas dans le pointeur : on la passe à côté"],
          say: "Le nom d'un tableau, c'est l'adresse de sa première case. Voilà pourquoi une fonction qui reçoit un tableau reçoit en réalité un pointeur. Les deux écritures que tu vois veulent dire la même chose : la case numéro un. Attention : le pointeur ne connaît pas la taille du tableau. C'est pour ça qu'on la passe toujours en plus." },
        { h: "Les trois fautes classiques", pts: ["Utiliser un pointeur NULL : plantage", "Sortir du tableau : case qui n'est pas à toi", "Renvoyer l'adresse d'une variable locale"],
          say: "Trois fautes font planter un programme. Un : suivre un pointeur nul. Vérifie-le avant, dès que le sujet dit qu'il peut l'être. Deux : lire ou écrire une case en dehors du tableau. Trois : renvoyer l'adresse d'une variable locale, qui disparaît à la fin de la fonction. Si tu comprends ces trois-là, tu comprends la majorité des plantages." },
      ],
    },
    {
      id: "chaines", ic: "🔤", t: "Chaînes : la boucle réflexe", sub: "strlen, strcpy, strcmp, strchr",
      scenes: [
        { h: "Une chaîne = des caractères + un zéro final", code: R`char s[] = "abc";
/*  'a'  'b'  'c'  '\0'  */`, hl: [2], pts: ["Le '\\0' marque la fin", "Sans lui, on ne sait pas où s'arrêter"],
          say: "En C, une chaîne n'est pas un type à part. C'est un tableau de caractères qui se termine par un caractère spécial, le zéro final. C'est lui qui marque la fin. Toutes les fonctions de chaînes font donc la même chose : avancer case par case jusqu'à ce zéro." },
        { h: "La boucle à connaître par cœur", code: R`size_t my_strlen(const char *s)
{
    size_t i = 0;
    while (s[i] != '\0')
        i++;
    return i;
}`, hl: [3, 4, 5], pts: ["Le type d'une taille : size_t", "Cette boucle sert dans presque tous les exercices de chaînes"],
          say: "Voici la boucle réflexe. Un indice qui part de zéro, et on avance tant qu'on n'a pas atteint le zéro final. Pour calculer la longueur, il suffit de renvoyer l'indice. Retiens cette boucle par cœur : copier, comparer, chercher, tout se construit dessus." },
        { h: "Copier : ne pas oublier la fin", code: R`char *my_strcpy(char *dest, const char *src)
{
    size_t i = 0;
    while (src[i] != '\0')
    {
        dest[i] = src[i];
        i++;
    }
    dest[i] = '\0';
    return dest;
}`, hl: [9, 10], pts: ["On copie caractère par caractère", "PUIS on écrit le '\\0' final", "On renvoie dest"],
          say: "Pour copier, tu reprends la même boucle et tu recopies chaque caractère. Le piège est à la sortie : la boucle s'arrête sur le zéro final, donc elle ne l'a pas copié. Tu dois l'écrire toi-même, juste après. C'est l'oubli le plus fréquent à l'examen. Et la fonction renvoie la destination." },
        { h: "Comparer : s'arrêter à la première différence", code: R`int my_strcmp(const char *s1, const char *s2)
{
    size_t i = 0;
    while (s1[i] != '\0' && s1[i] == s2[i])
        i++;
    return s1[i] - s2[i];
}`, hl: [4, 6], pts: ["Résultat 0 : chaînes égales", "Négatif ou positif : seul le SIGNE compte"],
          say: "Pour comparer deux chaînes, on avance tant que les caractères sont identiques et qu'on n'est pas à la fin. Quand la boucle s'arrête, on est soit sur la première différence, soit à la fin des deux chaînes. On renvoie la différence des deux caractères : zéro si elles sont égales, sinon un nombre dont seul le signe compte." },
        { h: "Chercher, et passer en minuscule", code: R`if (c >= 'A' && c <= 'Z')
    c += 'a' - 'A';`, pts: ["Chercher un caractère : renvoyer l'adresse s + i, ou NULL", "Chercher '\\0' renvoie l'adresse de la fin", "Deux boucles imbriquées pour chercher un mot dans un texte"],
          say: "Pour chercher un caractère, même boucle : si tu le trouves, tu renvoies son adresse, sinon le pointeur nul. Pour chercher un mot dans un texte, il faut deux boucles : pour chaque position de départ, tu compares. Et pour ignorer les majuscules, tu ramènes chaque lettre en minuscule avec le test que tu vois à l'écran." },
      ],
    },
    {
      id: "conversions", ic: "🔢", t: "Conversions : atoi et itoa", sub: "Du texte au nombre, et l'inverse",
      scenes: [
        { h: "Un chiffre est un caractère", code: R`'7' - '0'    /* donne 7 */
'0' + 7      /* donne '7' */`, pts: ["Les chiffres se suivent dans la table des caractères", "Soustraire '0' : caractère vers nombre", "Ajouter '0' : nombre vers caractère"],
          say: "Le caractère sept et le nombre sept sont deux choses différentes. Mais dans la table des caractères, les chiffres se suivent. Donc si tu soustrais le caractère zéro, tu obtiens le nombre. Et si tu ajoutes le caractère zéro à un nombre, tu obtiens le caractère. Toute la leçon tient dans ces deux lignes." },
        { h: "atoi : le cœur", code: R`int res = 0;
while (s[i] >= '0' && s[i] <= '9')
{
    res = res * 10 + (s[i] - '0');
    i++;
}`, hl: [4], pts: ["On décale à gauche (× 10), puis on ajoute le chiffre", "\"472\" : 4, puis 47, puis 472"],
          say: "Pour transformer un texte en nombre, on lit les chiffres de gauche à droite. À chaque chiffre, on multiplie le résultat par dix, ce qui le décale d'un cran, puis on ajoute le nouveau chiffre. Avec quatre, sept, deux, on obtient quatre, puis quarante-sept, puis quatre cent soixante-douze." },
        { h: "atoi : les trois étapes", code: R`while (s[i] == ' ')
    i++;
if (s[i] == '-' || s[i] == '+')
{
    if (s[i] == '-')
        sign = -1;
    i++;
}
/* ... les chiffres ... */
return sign * res;`, hl: [1, 3, 10], pts: ["1. sauter les blancs", "2. lire UN signe, s'il y en a un", "3. accumuler les chiffres", "Lis le sujet : il dit quoi faire d'un caractère parasite"],
          say: "Une fonction complète a trois étapes, toujours dans cet ordre. D'abord, sauter les espaces du début. Ensuite, lire un seul signe, s'il y en a un. Enfin, accumuler les chiffres, et renvoyer le résultat multiplié par le signe. Lis bien le sujet : il précise ce qu'il faut renvoyer quand un caractère inattendu apparaît." },
        { h: "itoa : remplir depuis la fin", code: R`size_t len = (value <= 0) ? 1 : 0;
for (int t = value; t != 0; t /= 10)
    len++;
s[len] = '\0';
/* puis, de droite à gauche : */
s[pos] = '0' + n % 10;
n /= 10;`, hl: [6, 7], pts: ["n % 10 : le DERNIER chiffre", "n / 10 : on l'enlève", "Compter les chiffres d'abord, écrire depuis la fin"],
          say: "Dans l'autre sens, du nombre vers le texte, le reste de la division par dix te donne le dernier chiffre, et la division par dix l'enlève. Les chiffres sortent donc à l'envers. La méthode : compter d'abord combien il y a de chiffres, poser le zéro final, puis écrire de la droite vers la gauche." },
        { h: "Les cas qui tombent", pts: ["0 : il faut écrire \"0\"", "Négatif : écrire '-' puis les chiffres", "Autre base : remplacer 10 par la longueur de la base", "Chiffre en base b : base[n % b]"],
          say: "Trois cas tombent toujours dans les tests. Le zéro, qui doit donner le texte zéro et pas une chaîne vide. Le nombre négatif, où il faut écrire le signe moins avant les chiffres. Et les autres bases : c'est exactement la même méthode, tu remplaces dix par la longueur de la base, et le chiffre se lit dans la chaîne qui décrit la base." },
      ],
    },
    {
      id: "memoire", ic: "🧱", t: "Mémoire : malloc, memset, memcpy", sub: "Réserver, remplir, copier, libérer",
      scenes: [
        { h: "Réserver et rendre", code: R`int *tab = malloc(n * sizeof(int));
if (!tab)
    return NULL;
/* ... tab[0] à tab[n - 1] ... */
free(tab);`, hl: [1, 2, 5], pts: ["malloc : nombre de cases × taille d'une case", "Toujours tester le retour", "Un malloc = un free"],
          say: "Quand tu ne connais pas la taille à l'avance, tu demandes de la mémoire avec malloc. Tu lui donnes un nombre d'octets : le nombre de cases multiplié par la taille d'une case. Deux réflexes. Vérifier que le retour n'est pas nul. Et rendre la mémoire avec free quand tu as fini. Chaque malloc doit avoir son free, sinon c'est une fuite." },
        { h: "Travailler octet par octet", code: R`void *my_memset(void *s, int c, size_t n)
{
    unsigned char *p = s;
    for (size_t i = 0; i < n; i++)
        p[i] = c;
    return s;
}`, hl: [3], pts: ["void * : une adresse sans type", "On passe par un unsigned char * (sans cast)", "On renvoie le pointeur REÇU"],
          say: "Les fonctions de mémoire reçoivent un pointeur sans type. On ne peut pas l'utiliser directement. On le range donc dans un pointeur sur des octets, sans conversion forcée : le C le fait tout seul. Ensuite c'est une simple boucle sur les n octets. Et on renvoie le pointeur reçu au départ, pas un pointeur qui a avancé." },
        { h: "Copier une zone", code: R`void *my_memcpy(void *dest, const void *src, size_t n)
{
    unsigned char *d = dest;
    const unsigned char *s = src;
    for (size_t i = 0; i < n; i++)
        d[i] = s[i];
    return dest;
}`, hl: [5, 6], pts: ["Exactement n octets : pas de '\\0' à chercher", "La source est const"],
          say: "Copier une zone de mémoire ressemble à copier une chaîne, avec une différence : on ne cherche pas de zéro final. On copie exactement n octets, ni plus ni moins. Deux pointeurs sur des octets, une boucle, et on renvoie la destination. Si tu sais écrire celle-ci, tu sais écrire les autres." },
        { h: "Quand les zones se chevauchent", code: R`if (d < s)
    for (size_t i = 0; i < n; i++)
        d[i] = s[i];
else
    for (size_t i = n; i > 0; i--)
        d[i - 1] = s[i - 1];`, hl: [5, 6], pts: ["Destination après la source : copier DE LA FIN vers le début", "Sinon on écrase ce qu'on n'a pas encore lu"],
          say: "Si la source et la destination se chevauchent, la copie simple peut écraser des octets avant de les avoir lus. La solution : quand la destination est placée après la source, on copie en partant de la fin. Regarde la deuxième boucle : l'indice part de n et descend, parce qu'un indice sans signe ne peut pas devenir négatif." },
        { h: "Zéro fuite", pts: ["calloc = malloc + tout mettre à 0", "Libérer dans tous les chemins, même en cas d'erreur", "Ne jamais utiliser une zone après son free", "-fsanitize=address te montre la fuite"],
          say: "Pour finir, calloc est un malloc suivi d'une mise à zéro. Et la règle qui coûte des points : libérer dans tous les chemins de ta fonction, y compris quand tu sors à cause d'une erreur. N'utilise jamais une zone après l'avoir libérée. L'option de compilation vue dans la première leçon te signale chaque fuite." },
      ],
    },
    {
      id: "bits", ic: "💡", t: "Les bits", sub: "Tester, allumer, éteindre, tourner",
      scenes: [
        { h: "Un nombre, c'est une rangée de bits", code: R`5       /* 0000 0101 */
5 << 1  /* 0000 1010 = 10 */
5 >> 1  /* 0000 0010 = 2  */`, hl: [2, 3], pts: ["<< décale à gauche : × 2", ">> décale à droite : ÷ 2", "Toujours sur des types NON SIGNÉS"],
          say: "Un entier est une rangée de bits, des zéros et des uns. Décaler à gauche d'un cran, c'est multiplier par deux. Décaler à droite, c'est diviser par deux. Une consigne pour tout le chapitre : travaille avec des types non signés. Avec un nombre négatif, les décalages réservent des surprises." },
        { h: "Les quatre gestes", code: R`(n >> i) & 1      /* lire le bit i   */
n |= 1u << i;     /* le mettre à 1   */
n &= ~(1u << i);  /* le mettre à 0   */
n ^= 1u << i;     /* l'inverser      */`, pts: ["1u << i : un masque avec un seul bit allumé", "ET pour lire ou éteindre, OU pour allumer, OU exclusif pour inverser"],
          say: "Quatre gestes suffisent. Tout part d'un masque : le nombre un décalé de i crans, qui n'a qu'un seul bit allumé. Avec le ou, tu allumes ce bit. Avec le et, appliqué au masque inversé, tu l'éteins. Avec le ou exclusif, tu l'inverses. Et pour lire un bit, tu décales le nombre vers la droite puis tu gardes le dernier bit." },
        { h: "La rotation", code: R`unsigned char rol(unsigned char value,
                  unsigned char roll)
{
    roll %= 8;
    return (value << roll) | (value >> (8 - roll));
}`, hl: [4, 5], pts: ["Ce qui sort d'un côté revient de l'autre", "Le modulo 8 règle les cas 0, 8 et plus"],
          say: "Dans une rotation, les bits qui sortent d'un côté reviennent de l'autre. On l'obtient en collant deux décalages : un vers la gauche, et un vers la droite du complément à huit. Le modulo huit au début est indispensable : il règle d'un coup le cas zéro et les valeurs plus grandes que huit." },
        { h: "Compter les bits allumés", code: R`unsigned count = 0;
while (n)
{
    count += n & 1;
    n >>= 1;
}`, hl: [4, 5], pts: ["On regarde le dernier bit, puis on décale", "La boucle s'arrête quand il ne reste que des zéros"],
          say: "Dernier modèle : compter les bits à un. On regarde le dernier bit, on l'ajoute au compteur, puis on décale le nombre vers la droite. On recommence tant que le nombre n'est pas nul. C'est la même logique que pour lire les chiffres d'un nombre, mais en base deux." },
      ],
    },
    {
      id: "recursion", ic: "🔁", t: "Récursion et calcul", sub: "Factorielle, Fibonacci, puissance",
      scenes: [
        { h: "Récursion : l'arrêt d'abord", code: R`unsigned long fact(unsigned n)
{
    if (n <= 1)
        return 1;
    return n * fact(n - 1);
}`, hl: [3, 4], pts: ["1. le cas d'arrêt", "2. l'appel sur un problème PLUS PETIT", "Sans cas d'arrêt : appels sans fin, plantage"],
          say: "Une fonction récursive s'appelle elle-même. Elle s'écrit toujours en deux temps. D'abord le cas d'arrêt, celui dont on connaît la réponse sans calcul. Ensuite l'appel sur un problème plus petit. Si tu oublies le cas d'arrêt, ou si le problème ne rétrécit pas, la fonction s'appelle sans fin et le programme plante." },
        { h: "La version itérative", code: R`unsigned long a = 0;
unsigned long b = 1;
for (unsigned long i = 0; i < n; i++)
{
    unsigned long t = a + b;
    a = b;
    b = t;
}
return a;`, hl: [5, 6, 7], pts: ["Deux variables qui avancent ensemble", "Beaucoup plus rapide que la récursion double"],
          say: "Le sujet demande parfois la version sans récursion. Pour la suite de Fibonacci, on garde deux variables : le terme courant et le suivant. À chaque tour, on calcule leur somme, puis on les fait avancer d'un cran, avec une variable temporaire. C'est le même mouvement que l'échange." },
        { h: "La puissance rapide", code: R`int res = 1;
while (b > 0)
{
    if (b & 1)
        res *= a;
    a *= a;
    b >>= 1;
}
return res;`, hl: [4, 6, 7], pts: ["L'exposant est divisé par 2 à chaque tour", "Bit de droite allumé : on multiplie le résultat", "Exposant 0 : le résultat vaut 1"],
          say: "Pour une puissance, multiplier b fois est trop lent quand les tests sont chronométrés. La méthode rapide divise l'exposant par deux à chaque tour. Si son dernier bit est allumé, on multiplie le résultat par a. Puis on met a au carré, et on décale l'exposant. Vérifie le cas de l'exposant zéro : le résultat vaut un." },
        { h: "Les chiffres d'un nombre", code: R`while (n > 0)
{
    int digit = n % 10;
    n /= 10;
}

while (b)
{
    int t = a % b;
    a = b;
    b = t;
}`, hl: [3, 4], pts: ["% 10 et / 10 : compter les chiffres, palindrome, somme", "Deuxième boucle : le plus grand diviseur commun"],
          say: "Deux modèles reviennent sans cesse. Le premier lit les chiffres d'un nombre : le reste de la division par dix donne le dernier chiffre, la division par dix l'enlève. Il sert à compter les chiffres, ou à tester un palindrome. Le second calcule le plus grand diviseur commun : on remplace le couple par le diviseur et le reste, jusqu'à zéro." },
      ],
    },
    {
      id: "tris", ic: "📊", t: "Tableaux et tris", sub: "Bulles, sélection, insertion, dichotomie",
      scenes: [
        { h: "Le piège des tailles", code: R`for (size_t i = 0; i + 1 < size; i++)`, pts: ["size_t ne peut pas être négatif", "size - 1 avec size = 0 : un nombre ÉNORME", "On écrit i + 1 < size, jamais i < size - 1"],
          say: "Avant les tris, un piège qui fait planter beaucoup de copies. Une taille est un nombre sans signe. Si le tableau est vide et que tu calcules la taille moins un, tu n'obtiens pas moins un, mais un nombre énorme, et ta boucle sort du tableau. La parade est simple : écris i plus un inférieur à la taille." },
        { h: "Le tri à bulles", code: R`int swapped = 1;
while (swapped)
{
    swapped = 0;
    for (size_t i = 0; i + 1 < size; i++)
    {
        if (arr[i] > arr[i + 1])
        {
            int tmp = arr[i];
            arr[i] = arr[i + 1];
            arr[i + 1] = tmp;
            swapped = 1;
        }
    }
}`, hl: [7, 12], pts: ["On échange les VOISINS mal rangés", "On s'arrête quand un passage n'a rien échangé"],
          say: "Le tri à bulles parcourt le tableau et échange deux voisins quand ils sont dans le mauvais ordre. Il recommence, passage après passage. Un drapeau retient si un échange a eu lieu. Quand un passage complet n'a rien échangé, le tableau est trié et on s'arrête. C'est le tri le plus simple à écrire sans erreur." },
        { h: "Le tri par sélection", code: R`for (size_t i = 0; i + 1 < size; i++)
{
    size_t min = i;
    for (size_t j = i + 1; j < size; j++)
        if (arr[j] < arr[min])
            min = j;
    int tmp = arr[i];
    arr[i] = arr[min];
    arr[min] = tmp;
}`, hl: [3, 5, 6], pts: ["Chercher l'INDICE du plus petit du reste", "L'échanger avec la case i"],
          say: "Le tri par sélection procède case par case. Pour chaque position, il cherche le plus petit élément dans la partie qui reste, en retenant son indice, pas sa valeur. Puis il l'échange avec la case courante. Après chaque tour, le début du tableau est définitivement trié." },
        { h: "Le tri par insertion", code: R`for (size_t i = 1; i < size; i++)
{
    int v = arr[i];
    size_t j = i;
    while (j > 0 && arr[j - 1] > v)
    {
        arr[j] = arr[j - 1];
        j--;
    }
    arr[j] = v;
}`, hl: [5, 7, 10], pts: ["Comme ranger des cartes dans sa main", "On décale les plus grands, puis on pose la valeur"],
          say: "Le tri par insertion fonctionne comme quand tu ranges des cartes dans ta main. Tu prends un élément, tu décales vers la droite tous ceux qui sont plus grands que lui, puis tu le poses dans le trou. Regarde la condition de la boucle : on vérifie d'abord que j est plus grand que zéro, avant de lire la case de gauche." },
        { h: "Chercher dans un tableau trié", code: R`size_t lo = 0;
size_t hi = size;
while (lo < hi)
{
    size_t mid = lo + (hi - lo) / 2;
    if (arr[mid] == v)
        return mid;      /* trouvé */
    if (arr[mid] < v)
        lo = mid + 1;
    else
        hi = mid;
}
return -1;               /* absent */`, hl: [5, 9, 11], pts: ["On regarde le milieu", "On garde la moitié qui peut contenir la valeur", "Seulement si le tableau est TRIÉ"],
          say: "Quand le tableau est déjà trié, inutile de tout parcourir. On regarde l'élément du milieu. S'il est trop petit, la valeur ne peut être que dans la moitié droite. Sinon, dans la moitié gauche. À chaque tour, la zone de recherche est divisée par deux. La boucle s'arrête quand la zone est vide." },
      ],
    },
    {
      id: "listes", ic: "⛓️", t: "Structures et listes chaînées", sub: "Maillon, pile, file",
      scenes: [
        { h: "Le maillon", code: R`struct node
{
    int data;
    struct node *next;
};`, hl: [4], pts: ["Une valeur + l'adresse du maillon suivant", "Le dernier maillon pointe sur NULL", "p->data : le champ data du maillon pointé par p"],
          say: "Une liste chaînée est faite de maillons. Chaque maillon contient une valeur, et l'adresse du maillon suivant. Le dernier pointe sur nul, c'est ce qui marque la fin. Pour lire un champ à travers un pointeur, on utilise la flèche. Un conseil qui vaut pour tout le chapitre : dessine les flèches sur papier avant de coder." },
        { h: "Empiler : ajouter en tête", code: R`struct node *push(struct node *head, int v)
{
    struct node *n = malloc(sizeof(struct node));
    if (!n)
        return head;
    n->data = v;
    n->next = head;
    return n;
}`, hl: [7, 8], pts: ["Créer le maillon", "Son suivant = l'ancienne tête", "Renvoyer la NOUVELLE tête"],
          say: "Pour ajouter en tête, trois gestes. Créer un maillon avec malloc, et vérifier le retour. Brancher son suivant sur l'ancienne tête. Puis renvoyer ce maillon : c'est lui, la nouvelle tête. Celui qui appelle doit donc ranger le résultat. Si tu oublies ça, la liste ne change jamais." },
        { h: "Dépiler : retirer la tête", code: R`struct node *pop(struct node *head)
{
    if (!head)
        return NULL;
    struct node *next = head->next;
    free(head);
    return next;
}`, hl: [5, 6], pts: ["Sauver le suivant AVANT le free", "Liste vide : rien à faire"],
          say: "Pour retirer la tête, l'ordre est essentiel. Tu sauvegardes d'abord l'adresse du suivant. Ensuite seulement, tu libères la tête. Si tu fais l'inverse, tu lis dans un maillon qui n'existe plus. Et tu commences toujours par le cas de la liste vide." },
        { h: "Parcourir et tout libérer", code: R`for (struct node *p = head; p; p = p->next)
    count++;

while (p)
{
    struct node *next = p->next;
    free(p);
    p = next;
}`, hl: [1, 6, 7], pts: ["Parcours : avancer de suivant en suivant jusqu'à NULL", "Libération : même règle, sauver le suivant d'abord"],
          say: "Pour parcourir une liste, tu pars de la tête et tu avances de suivant en suivant, jusqu'à nul. Cette boucle sert à compter, à chercher, à afficher. Pour tout libérer, c'est le même parcours avec la règle de tout à l'heure : sauver le suivant, libérer le maillon, puis avancer." },
        { h: "Pile ou file", pts: ["Pile : on ajoute et on retire du MÊME côté", "File : on ajoute à la queue, on retire à la tête", "File : garder head ET tail", "File qui se vide : remettre tail à NULL", "Liste double : mettre à jour prev ET next"],
          say: "Deux structures se construisent avec ces maillons. La pile : on ajoute et on retire du même côté, le dernier arrivé sort en premier. La file : on ajoute à la queue et on retire à la tête, le premier arrivé sort en premier. Pour la file, on garde deux pointeurs, et quand elle se vide, on remet la queue à nul." },
      ],
    },
    {
      id: "arbres", ic: "🌳", t: "Les arbres", sub: "Hauteur, arbre de recherche, libération",
      scenes: [
        { h: "Un nœud, deux enfants", code: R`struct node
{
    int data;
    struct node *left;
    struct node *right;
};`, hl: [4, 5], pts: ["Chaque enfant est lui-même un arbre", "Donc presque tout s'écrit en RÉCURSIF", "Le cas d'arrêt : l'arbre vide, NULL"],
          say: "Un arbre binaire ressemble à une liste, mais chaque nœud a deux suivants : l'enfant gauche et l'enfant droit. Chaque enfant est lui-même un arbre, plus petit. Voilà pourquoi presque toutes les fonctions d'arbre sont récursives. Et le cas d'arrêt est toujours le même : l'arbre vide." },
        { h: "Le modèle : la hauteur", code: R`int height(const struct node *t)
{
    if (!t)
        return -1;
    int l = height(t->left);
    int r = height(t->right);
    return 1 + (l > r ? l : r);
}`, hl: [3, 5, 6, 7], pts: ["Arbre vide : la réponse directe", "Demander la réponse à gauche et à droite", "Combiner les deux"],
          say: "Voici le modèle de toutes les fonctions d'arbre. Un : si l'arbre est vide, on répond directement. Deux : on demande la réponse au côté gauche et au côté droit. Trois : on combine. Pour la hauteur, on garde le plus grand des deux et on ajoute un. Vérifie dans le sujet la valeur attendue pour l'arbre vide." },
        { h: "Arbre de recherche : insérer", code: R`struct node *add(struct node *t, int v)
{
    if (!t)
    {
        t = malloc(sizeof(struct node));
        if (!t)
            return NULL;
        t->data = v;
        t->left = NULL;
        t->right = NULL;
        return t;
    }
    if (v < t->data)
        t->left = add(t->left, v);
    else if (v > t->data)
        t->right = add(t->right, v);
    return t;
}`, hl: [13, 14, 16], pts: ["Plus petit : à gauche. Plus grand : à droite", "Place vide : on crée le nœud", "On rebranche le résultat sur l'enfant"],
          say: "Dans un arbre binaire de recherche, tout ce qui est plus petit qu'un nœud est à sa gauche, tout ce qui est plus grand est à sa droite. Pour insérer, on descend du bon côté jusqu'à une place vide, et là on crée le nœud. Le point important : la fonction renvoie l'arbre, et on rebranche ce résultat sur l'enfant." },
        { h: "Chercher", code: R`while (t && t->data != v)
    t = (v < t->data) ? t->left : t->right;
return t;`, hl: [2], pts: ["À chaque nœud, on élimine la moitié de l'arbre", "Résultat : le nœud trouvé, ou NULL"],
          say: "Chercher une valeur est encore plus simple. À chaque nœud, tu compares : plus petit, tu descends à gauche, plus grand, à droite. Tu t'arrêtes quand tu as trouvé, ou quand tu arrives sur un arbre vide. C'est le même principe que la recherche dans un tableau trié." },
        { h: "Libérer et supprimer", code: R`void tree_free(struct node *t)
{
    if (!t)
        return;
    tree_free(t->left);
    tree_free(t->right);
    free(t);
}`, hl: [5, 6, 7], pts: ["Libérer : les enfants D'ABORD, le nœud ensuite", "Supprimer, 0 enfant : libérer le nœud", "1 enfant : l'enfant prend sa place", "2 enfants : copier le plus petit du côté droit, puis le supprimer là-bas"],
          say: "Pour libérer un arbre, on libère d'abord les deux enfants, et le nœud en dernier. Sinon on perd leur adresse. Pour supprimer une valeur, il y a trois cas. Aucun enfant : on libère le nœud. Un enfant : il prend sa place. Deux enfants : on recopie le plus petit du côté droit, puis on supprime celui-là." },
      ],
    },
    {
      id: "fichiers", ic: "📂", t: "Fichiers et appels système", sub: "fopen, fgetc, open, read, write",
      scenes: [
        { h: "Lire un fichier caractère par caractère", code: R`FILE *f = fopen(path, "r");
if (!f)
    return -1;
int c;
while ((c = fgetc(f)) != EOF)
{
    /* traiter c */
}
fclose(f);`, hl: [2, 4, 5, 9], pts: ["Ouvrir, tester, lire, fermer", "c est un INT, pas un char", "EOF : la fin du fichier"],
          say: "Lire un fichier, c'est toujours quatre étapes. Ouvrir. Vérifier que l'ouverture a réussi. Lire dans une boucle jusqu'à la fin du fichier. Fermer. Un détail qui compte : la variable qui reçoit le caractère est un entier, pas un caractère. C'est ce qui permet de reconnaître la valeur spéciale de fin de fichier." },
        { h: "Compter des mots : le drapeau", code: R`int count = 0;
int in_word = 0;
while ((c = fgetc(f)) != EOF)
{
    if (c == ' ' || c == '\n' || c == '\t')
        in_word = 0;
    else if (!in_word)
    {
        in_word = 1;
        count++;
    }
}`, hl: [2, 7, 9, 10], pts: ["Un drapeau : « je suis dans un mot »", "On compte au moment où un mot COMMENCE"],
          say: "Compter des mots est un grand classique. L'idée : un drapeau qui dit si on est en train de lire un mot. Quand on voit un séparateur, on baisse le drapeau. Quand on voit un autre caractère alors que le drapeau est baissé, un nouveau mot commence : on lève le drapeau et on compte. Plusieurs espaces de suite ne posent donc aucun problème." },
        { h: "Les appels système", code: R`int fd = open(path, O_RDONLY);
if (fd == -1)
    return 1;
char buf[4096];
ssize_t n;
while ((n = read(fd, buf, sizeof(buf))) > 0)
    write(1, buf, n);
close(fd);`, hl: [1, 6, 7], pts: ["open renvoie un numéro (descripteur), -1 si erreur", "read renvoie le nombre d'octets LUS, 0 à la fin", "write(1, ...) : écrire sur la sortie standard"],
          say: "Certains sujets imposent les appels système. Le principe est identique, avec un numéro à la place du fichier. La fonction open renvoie ce numéro, ou moins un en cas d'erreur. La fonction read remplit un tampon et renvoie le nombre d'octets lus : zéro signifie la fin. Et tu écris exactement ce nombre d'octets, pas la taille du tampon." },
        { h: "Créer un fichier", code: R`int fd = open(path,
              O_WRONLY | O_CREAT | O_TRUNC,
              0644);`, hl: [2, 3], pts: ["O_CREAT : le créer s'il n'existe pas", "O_TRUNC : le vider s'il existe", "Droits exacts demandés : chmod après la création", "Fermer tout ce qui est ouvert, même en cas d'erreur"],
          say: "Pour créer un fichier, tu combines trois options : écriture, création, et remise à zéro s'il existe déjà. Le dernier argument donne les droits. Si le sujet exige des droits précis, applique-les avec chmod après la création, car le système en retire parfois. Et vérifie chaque retour : ouverture, lecture, écriture." },
      ],
    },
    {
      id: "fonctions", ic: "🎛️", t: "Pointeurs de fonction", sub: "map, filter, fold, table de commandes",
      scenes: [
        { h: "Passer une fonction en argument", code: R`int twice(int x)
{
    return 2 * x;
}

void map(int *tab, size_t len, int (*f)(int))
{
    for (size_t i = 0; i < len; i++)
        tab[i] = f(tab[i]);
}

map(tab, 3, twice);`, hl: [6, 9, 12], pts: ["int (*f)(int) : f pointe sur une fonction", "On l'appelle normalement : f(x)", "On la passe SANS parenthèses : twice"],
          say: "Une fonction a une adresse, elle aussi. On peut donc la donner à une autre fonction. Regarde le troisième paramètre : il se lit, f est un pointeur sur une fonction qui prend un entier et renvoie un entier. À l'intérieur, on l'appelle normalement. Et à l'appel, on écrit le nom de la fonction sans parenthèses." },
        { h: "Les trois outils", pts: ["map : appliquer f à CHAQUE élément", "filter : garder ceux où le test est vrai", "fold : tout réduire à UNE valeur", "filter : compter d'abord, malloc ensuite"],
          say: "Trois outils reviennent. Map applique la fonction à chaque élément. Filter garde seulement les éléments pour lesquels un test répond vrai : comme on ne connaît pas la taille du résultat, on compte d'abord, puis on réserve la mémoire. Fold réduit tout le tableau à une seule valeur, comme une somme." },
        { h: "fold : l'accumulateur", code: R`int foldl(int *tab, size_t len, int (*f)(int, int))
{
    int acc = 0;
    for (size_t i = 0; i < len; i++)
        acc = f(acc, tab[i]);
    return acc;
}`, hl: [3, 5], pts: ["acc garde le résultat partiel", "foldl : de gauche à droite", "foldr : de droite à gauche", "Si le sujet impose de réutiliser map ou fold : pas de boucle à la place"],
          say: "Fold utilise un accumulateur, une variable qui garde le résultat partiel. À chaque élément, on appelle la fonction avec l'accumulateur et l'élément, et on range le résultat dans l'accumulateur. Lis la valeur de départ dans le sujet. Et s'il impose de réutiliser ces outils, n'écris pas une boucle à la place : c'est vérifié." },
        { h: "La table de commandes", code: R`struct cmd
{
    const char *name;
    int (*fn)(int, int);
};

struct cmd cmds[] = {
    { "add", add },
    { "sub", sub },
};`, hl: [4, 8], pts: ["Un nom + la fonction à lancer", "On cherche le nom dans le tableau, puis on appelle fn", "Remplace une longue série de if"],
          say: "Dernier usage : la table de commandes. Chaque ligne associe un nom à une fonction. Pour exécuter une commande, on parcourt le tableau, on compare les noms, et on appelle la fonction trouvée. Ça remplace une longue série de conditions, et ajouter une commande revient à ajouter une ligne." },
      ],
    },
    {
      id: "shell", ic: "🐚", t: "Le shell", sub: "Paramètres, boucles, tests, outils",
      scenes: [
        { h: "Le squelette d'un script", code: R`#!/bin/sh
if [ "$#" -ne 1 ]; then
    exit 1
fi
echo "Bonjour $1"`, hl: [1, 2], pts: ["Première ligne : #!/bin/sh", "$1 : premier paramètre, $# : leur nombre", "$? : le code de retour de la dernière commande", "chmod +x script.sh pour le rendre exécutable"],
          say: "Un script commence toujours par la même première ligne, qui dit quel programme va le lire. Les paramètres s'appellent dollar un, dollar deux, et dollar dièse donne leur nombre. Ici, on vérifie qu'il y en a exactement un, sinon on sort avec le code un. Zéro veut dire succès, tout le reste veut dire erreur." },
        { h: "Des guillemets, toujours", code: R`for f in *.txt; do
    [ -e "$f" ] || continue
    rm -- "$f"
done`, hl: [2, 3], pts: ["\"$f\" : sinon un espace dans un nom casse tout", "Aucun fichier trouvé : le motif reste écrit tel quel", "D'où le test d'existence -e"],
          say: "La règle d'or du shell : des guillemets autour de chaque variable. Sans eux, un nom de fichier qui contient un espace est coupé en deux. Deuxième piège dans cette boucle : si aucun fichier ne correspond au motif, le shell garde le motif tel quel. C'est pour ça qu'on vérifie que le fichier existe avant d'agir." },
        { h: "Tests et compteur", code: R`i=1
while [ "$i" -le "$n" ]; do
    echo "$i"
    i=$((i + 1))
done`, hl: [2, 4], pts: ["Nombres : -eq -ne -lt -le -gt -ge", "Chaînes : = et !=", "-f fichier, -d dossier, -z chaîne vide", "Pas d'espace autour du = d'une affectation"],
          say: "Les tests s'écrivent entre crochets, avec des espaces de chaque côté. Pour les nombres, on utilise des lettres : e q pour égal, l t pour plus petit, g t pour plus grand. Pour les chaînes, le signe égal. Et pour un calcul, la double parenthèse précédée d'un dollar. Attention : pas d'espace autour du égal quand tu donnes une valeur à une variable." },
        { h: "Les outils qui tombent", code: R`grep -E 'motif' fichier
tr -d 'rR'
cut -d, -f2
sed -E 's/ancien/nouveau/'
sort | uniq -c | sort -rn
find . -name '*.c' -type f`, pts: ["grep : garder les lignes qui correspondent", "tr : supprimer ou remplacer des caractères", "cut : garder une colonne", "sed : remplacer du texte", "| : la sortie de gauche devient l'entrée de droite"],
          say: "Six outils couvrent presque tous les exercices. Grep garde les lignes qui correspondent à un motif. Tr supprime ou remplace des caractères. Cut garde une colonne. Sed remplace un texte par un autre. Sort et uniq trient et comptent. Find cherche des fichiers. Et la barre verticale les enchaîne : la sortie de l'un devient l'entrée du suivant." },
      ],
    },
    {
      id: "makefile", ic: "🛠️", t: "Le Makefile", sub: "Règles, variables, clean",
      scenes: [
        { h: "Une règle", code: R`cible: dependances
    commande`, hl: [2], pts: ["La cible : ce qu'on veut fabriquer", "Les dépendances : ce dont elle a besoin", "Devant la commande : une TABULATION, jamais des espaces"],
          say: "Un Makefile est une liste de règles. Chaque règle dit trois choses : ce que je veux fabriquer, de quoi j'ai besoin pour ça, et la commande à lancer. Make ne relance la commande que si une dépendance a changé. Le piège numéro un : la commande doit être précédée d'une tabulation. Avec des espaces, rien ne marche." },
        { h: "Le modèle complet", code: R`CC = gcc
CFLAGS = -std=c99 -pedantic -Werror -Wall -Wextra -Wvla
OBJ = main.o hello.o

all: main

main: $(OBJ)
    $(CC) -o $@ $^

.PHONY: all clean
clean:
    $(RM) main $(OBJ)`, hl: [5, 7, 8, 11], pts: ["La PREMIÈRE règle est celle de make tout court", "make sait déjà fabriquer un .o à partir d'un .c", "clean supprime ce qui a été fabriqué"],
          say: "Voici le modèle à savoir réécrire. En haut, des variables : le compilateur, ses options, la liste des fichiers objets. Ensuite la règle all, placée en premier parce que c'est elle que make lance par défaut. Puis la règle qui assemble le programme. Pas besoin d'écrire la règle de chaque fichier objet : make sait la faire tout seul." },
        { h: "Les variables automatiques", code: R`$@    # la cible
$<    # la premiere dependance
$^    # toutes les dependances`, pts: [".PHONY : pour les cibles qui ne sont pas des fichiers", "make -n : affiche les commandes sans les lancer", "Compare cet affichage à l'exemple du sujet"],
          say: "Trois raccourcis à connaître. Dollar arobase désigne la cible. Dollar chevron, la première dépendance. Dollar accent circonflexe, toutes les dépendances. La ligne phony déclare les cibles qui ne sont pas des fichiers, comme all et clean. Et l'option moins n affiche les commandes sans les lancer : parfait pour comparer avec l'exemple du sujet." },
      ],
    },
    {
      id: "style", ic: "✅", t: "Le style et les pièges de la correction", sub: "Ce qui fait perdre des points bêtement",
      scenes: [
        { h: "La forme", code: R`int my_abs(int n)
{
    if (n < 0)
        return -n;
    return n;
}`, hl: [2, 6], pts: ["Accolades seules sur leur ligne", "4 espaces d'indentation, 80 colonnes au plus", "Une déclaration par ligne, étoile collée au nom : int *p"],
          say: "Le style est noté, et ces points sont faciles à garder. Les accolades sont seules sur leur ligne. L'indentation fait quatre espaces. Une ligne ne dépasse pas quatre-vingts colonnes. Une seule déclaration par ligne, et l'étoile d'un pointeur se colle au nom de la variable." },
        { h: "Les limites et les interdits", pts: ["Fonction : 25 lignes conseillées, 30 au plus", "4 arguments au plus, (void) s'il n'y en a aucun", "Aucun cast, pas de goto", "Pas de variable globale, sauf imposée", "Fonction trop longue : la découper en fonctions static"],
          say: "Viennent ensuite les limites. Une fonction reste courte, vingt-cinq lignes environ, avec quatre arguments au plus. Si elle grossit, découpe-la en petites fonctions déclarées static. Les interdits : aucune conversion forcée, pas de goto, pas de variable globale sauf si le sujet l'impose." },
        { h: "L'en-tête", code: R`#ifndef FOO_H
#define FOO_H

int foo(int n);

#endif /* ! FOO_H */`, hl: [1, 2, 6], pts: ["La garde empêche une double inclusion", "Pas d'espace en fin de ligne", "Une ligne vide à la fin du fichier"],
          say: "Un fichier d'en-tête est toujours protégé par une garde : les deux premières lignes et la dernière. Elle empêche le fichier d'être inclus deux fois. Surveille aussi les détails invisibles : pas d'espace en fin de ligne, pas deux lignes vides de suite, et une ligne vide à la fin du fichier." },
        { h: "Les erreurs qui coûtent cher", pts: ["Un main laissé dans le rendu", "Un en-tête ou une fonction non autorisés", "Une fuite de mémoire", "Un avertissement ignoré", "Un mauvais nom de fichier"],
          say: "Pour finir, les cinq erreurs qui transforment un bon code en zéro. Un main oublié dans le rendu. Une fonction ou un en-tête non autorisés. Une fuite de mémoire. Un avertissement que tu as ignoré. Un mauvais nom de fichier. Vérifie ces cinq points avant chaque rendu. Tu connais les notions, applique la méthode, et ça va bien se passer." },
      ],
    },
  ];
})();
