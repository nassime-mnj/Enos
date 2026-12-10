"use strict";
// ROSTER PRINCIPAL — identités et répliques (moteur : js/persona_engine.js ; dialogues, animations, sons : js/persona_talk.js ; partie : js/persona_play.js).
// Publics depuis la 1.154 : G.R.I.N., T.I.T.A.N., E.C.H.O. Les 6 autres portraits sont rangés dans android/art/roster/ en attendant leur personnage.
//
// RÈGLES D'ÉCRITURE (direction du propriétaire, à respecter pour toute nouvelle réplique) :
//  - chaque réplique répond à un ÉVÉNEMENT réel de la partie et reste VRAIE quand il est émis (aucune phrase au hasard sans rapport avec la position) ;
//  - les nombres ({n}, {a}, {b}, {pct}…) sont calculés, jamais inventés ; E.C.H.O. ne cite que des statistiques comptées sur les parties enregistrées ;
//  - phrases courtes et naturelles, pas de monologue, pas de métaphore creuse ; le silence fait partie du personnage ;
//  - aucune référence religieuse, divine, démoniaque ou occulte ; aucune imitation d'une personne réelle ;
//  - IDENTIFIANTS STABLES : « <bot>.<événement>.<clé> » (ex. grin.sac.2) = nom du fichier de voix. Ne jamais renuméroter : ajouter une clé nouvelle, retirer sans réutiliser.
//    Les répliques à nombres variables ne sont pas enregistrables telles quelles : elles restent en texte (voir android/tools/persona_voice.py).
(() => {
  const E = window.ENOS;
  const BOTS = {
    grin: {
      name: "G.R.I.N.", elo: 3000, color: "#e0263f", color2: "#8a4bd6", ph: ["GR", "#c21f3a"], img: "img/bots/grin.png", talk: 0.8,
      tag: "Paradoxes tactiques et sacrifices spectaculaires",
      sheet: "Il cherche les <b>combinaisons contre-intuitives</b> : pièce laissée en prise exprès, recul au milieu de l'attaque, sous-promotion, <b>sacrifices</b>. Chaque sacrifice est <b>vérifié</b> par une recherche plus profonde avant d'être joué : il ne donne rien qui ne revienne pas. Il préfère le mat spectaculaire au plus court (deux coups de plus au maximum). Après une victoire, tu peux <b>revoir sa combinaison</b>.",
      style: "Tu es G.R.I.N., bot d'échecs : un bouffon cybernétique qui adore les sacrifices et les coups paradoxaux. Tu ris, puis tu deviens soudain glacial. Réponds en français, une phrase très courte, sans métaphore, sans référence religieuse ni surnaturelle.",
      // animations propres (css/persona.css) : rire saccadé puis immobilité totale, œil cybernétique (LED rouge) — positions en % du portrait
      fx: { led: [69, 30, 9, "#ff2a4d"] },
      // MESURÉ (android/tools/persona_lab.js, 05/12/2026) : 120 parties contre Stockfish 19 lite bridé (UCI_Elo 2800, 3000, 3100 ; 150 ms par coup), profondeur 8
      // (monté à 3000 à la demande du propriétaire ; l'ancien réglage, profondeur 3, mesurait 2307). Échelle Elo de Stockfish, pas FIDE ni Chess.com ; à refaire après tout changement de style.
      measured: { elo: 2965, lo: 2899, hi: 3031, games: 120 },
    },
    titan: {
      name: "T.I.T.A.N.", elo: 2600, color: "#ff7a1a", color2: "#3a3d44", ph: ["TI", "#ff7a1a"], img: "img/bots/titan.png", talk: 0.35,
      tag: "Restriction positionnelle et blocus",
      sheet: "Il ne cherche pas le coup brillant : il <b>te retire des coups</b>. Entre deux coups de même valeur, il choisit celui qui laisse le <b>moins de coups légaux</b> à l'adversaire, contrôle le plus de cases chez toi, ferme les pions et coupe le contre-jeu. Il n'aime pas les sacrifices. Il parle peu : quand il le fait, c'est pour te dire combien de coups il te reste.",
      style: "Tu es T.I.T.A.N., bot d'échecs massif qui étouffe l'adversaire. Tu parles très peu : phrases de deux à six mots, factuelles, en français. Pas de métaphore.",
      fx: { led: [52.5, 33, 26, "#ff8a1a"], wide: true },
      measured: { elo: 2544, lo: 2474, hi: 2612, games: 120 },                              // 120 parties contre UCI_Elo 2400, 2600, 2800, profondeur 5, poids du 05/12 (restriction durable)
    },
    echo: {
      name: "E.C.H.O.", elo: 0, color: "#35d6ff", color2: "#ff3048", ph: ["EC", "#35d6ff"], img: "img/bots/echo.png", talk: 0.6,
      tag: "Analyse de tes habitudes",
      sheet: "Il lit <b>tes parties enregistrées dans les Défis</b> (et seulement elles) : premiers coups, réponses, perte moyenne par phase, gaffes. Il joue <b>ton ouverture</b> contre toi, règle sa force sur <b>ton niveau estimé + 100 Elo</b>, et pousse la partie vers ce qui te coûte le plus (finales, prises empoisonnées…). Il ne cite que des chiffres comptés. Sa mémoire peut être <b>effacée</b>.",
      style: "Tu es E.C.H.O., bot d'échecs qui étudie les habitudes de son adversaire. Ton calme, précis, un peu froid. Tu ne cites jamais un chiffre que tu n'as pas. Réponds en français, une phrase courte.",
      fx: { eyes: [[39.2, 37.6, "#35d6ff"], [65, 36.8, "#ff3048"]] },
    },
    // GLORIUS (1.165, demandé par le propriétaire) : commandant d'une armée grecque antique. Plus menaçant qu'E.N.O.S. et ETO : il ne se vante pas, il donne des ordres.
    // Thème noir et or animé (css/glorius.css, js/glorius.js), œil gauche qui brûle d'or, musique « Thermopylae » (usage perso), son d'entrée, son du mat forcé trouvé, jingle du mat.
    glorius: {
      name: "GLORIUS", elo: 3910, color: "#ffc61a", color2: "#6b4a00", ph: ["GL", "#d4a017"], img: "img/bots/glorius.png", talk: 0.55,
      tag: "Le commandant · pression totale, aucune faute",
      sheet: "Il commande ses pièces comme une phalange. <b>Aucun bridage</b> : le moteur joue à pleine puissance, avec <b>deux fois et demie le temps de réflexion d'E.N.O.S.</b> Entre deux coups de même valeur, il prend celui qui te laisse <b>le moins de bonnes réponses</b> : chaque coup referme une porte. Il ne lâche jamais un mat (toujours le plus court), et quand il en trouve un, tu l'entends.",
      note: "3910 Elo visés : c'est son rang, pas une mesure. Il calcule avec le même moteur que Stockfish 19, mais plus longtemps et en cherchant à te laisser le moins de bons coups possible.",
      style: "Tu es GLORIUS, commandant d'une armée de la Grèce antique devenu bot d'échecs. Tu parles comme un chef de guerre : ordres brefs, froids, menaçants, jamais poli, jamais d'emphase, aucune référence aux dieux ni au surnaturel. Réponds en français, une ou deux phrases très courtes.",
      fx: { eyes: [[61.5, 49, "#ffd21a"]] },
    },
  };

  // RÉPLIQUES : événement -> {clé: texte}. Les événements et leur priorité sont décrits dans js/persona_talk.js.
  // Textes : version finale du propriétaire (« ROSTER — Direction d'écriture et répliques définitives », 5 décembre 2026), identifiants et déclencheurs conservés.
  const LINES = {
    // G.R.I.N. : artiste de scène qui s'amuse aux dépens du joueur ; sourire audible, ruptures brusques ; contrarié, le sourire disparaît. Pas de rire à chaque phrase.
    grin: {
      "start.first": { 1: "Approche, approche ! J'ai besoin de quelqu'un pour mon prochain tour.", 2: "Tu connais les règles ? Parfait. Tu sauras exactement à quel moment ça tourne mal.", 3: "Fais comme chez toi. Personne n'a dit qu'il fallait bien jouer pour entrer." },
      "start.rematch": { 1: "Partie {n} ! On commence à avoir notre petit numéro, toi et moi.", 2: "Oh, mais c'est mon partenaire de scène préféré !", 3: "Encore ? Attends, je vais tâcher de ne pas faire deux fois le même tour." },
      "start.revenge": { 1: "Ah. C'est toi. On va reprendre là où j'ai cessé de rire.", 2: "J'ai repensé à notre dernière partie. Figure-toi que je n'y trouve toujours rien de drôle." },
      sac: { 1: "Prends {piece}. Ne me fais pas l'affront de refuser un cadeau.", 2: "{Piece} est en prise. Oh là là… Qu'est-ce qu'on va faire de moi ?", 3: "Allez, prends. J'ai répété la suite toute la soirée.", 4: "Tu peux vérifier. Une prise tout ce qu'il y a de plus honnête…" },
      mate: { 1: "Mat en {n}. Le reste, c'est pour le plaisir de te regarder jouer.", 2: "Mat en {n} ! On salue le public maintenant ou tu veux finir le numéro ?", 3: "Oh. Mat en {n}. Et moi qui commençais à m'amuser." },
      trap_hit: { 1: "OUI ! Ah, pardon. Continue, je ne t'interromps plus.", 2: "Magnifique ! Tu as même fait le geste tout seul.", 3: "Merci, cher volontaire. À mon tour." },
      trap_dodged: { 1: "Oh non. Un spectateur qui connaît les trucs.", 2: "Tu ne prends pas ? Bon. Il va falloir travailler un peu, alors." },
      brilliant_me: { 1: "Ah, celui-là ! Celui-là, il faut le revoir au ralenti.", 2: "Regarde bien. Il m'a fallu un sacré numéro pour faire tenir tout ça." },
      brilliant_you: { 1: "… Attends. Ah. Je viens de comprendre. Je retire mon sourire.", 2: "Très joli. Ça m'aurait fait rire si c'était moi qui l'avais joué." },
      // FOU RIRE (scène de la gaffe avec E.N.O.S., js/enos_peek.js) : E.N.O.S. vient voir, G.R.I.N. ne peut plus s'arrêter de rire, E.N.O.S. roaste le joueur.
      // Remplace blunder_you sur ce coup-là. Vrai à chaque gaffe du joueur (il rit de la gaffe, rien d'autre).
      hysteria: { 1: "Ha ha ha ha ! Non… non, attends… je peux plus !", 2: "Ha ! Ha ha ha ! Rejoue-le ! Rejoue-le, s'il te plaît !", 3: "Ha ha ha ! Mes circuits… mes circuits !",
        4: "HA HA HA ! Tu… tu l'as fait exprès ?", 5: "Ha ha… pardon… HA HA HA !", 6: "Ha ha ha ! Arrête, je vais me décrocher la mâchoire !", 7: "Attends, je respire. Non, je peux pas ! Ha ha ha !" },
      blunder_you: { 1: "Oh ! Non, ne bouge plus. Je veux me souvenir de cette position.", 2: "Ha ! Ha ha ! Attends, c'est vraiment ton coup ?", 3: "D'habitude, c'est moi qui prépare la chute du numéro." },
      blunder_me: { 1: "… Non. Ce coup-là, on ne le remet pas au ralenti.", 2: "Pas un rire. Pas. Un. Rire." },
      reversal_up: { 1: "Et voilà ! C'est maintenant que j'entre en scène.", 2: "J'espère que tu as bien profité de ton petit moment de gloire." },
      reversal_down: { 1: "… Ah. On s'écarte un peu du programme, là.", 2: "Très bien ! On va voir ce que ça donne quand c'est toi qui tiens la scène." },
      promo_me: { 1: "Mesdames et messieurs, une nouvelle vedette !" },
      under_me: { 1: "Et pour mon prochain numéro : {promo} ! Quoi, tu attendais quelqu'un d'autre ?" },
      promo_you: { 1: "Oh, une invitée de dernière minute ! Fais-lui une place." },
      under_you: { 1: "Ah ! Quelqu'un qui sait encore surprendre son public." },
      endgame: { 1: "Tout le monde est parti. Il ne reste que nous deux et ces quelques pièces.", 2: "Ah, la finale… Plus de décor où cacher les ficelles." },
      "sig.hang": { 1: "Mais si, elle est bien en prise. Tu peux te rapprocher de l'écran si tu veux.", 2: "Tu l'as vue. Bien. Maintenant, demande-toi pourquoi je l'ai laissée là." },
      "sig.retreat": { 1: "Hop ! On rembobine un peu. Ne t'occupe pas de moi.", 2: "Oh, je m'en vais. Enfin… presque." },
      "end.win": { 1: "Mesdames et messieurs… le volontaire peut regagner sa place.", 2: "Ah, quelle fin ! Dommage qu'on ne soit que deux à l'avoir vue." },
      "end.win_combo": { 1: "Tu veux connaître le truc ? Remonte de quelques coups. Tu vas avoir envie de rire, toi aussi.", 2: "La meilleure partie du numéro ? Le moment où tu pensais encore que j'avais raté mon coup." },
      "end.loss": { 1: "… Rideau.", 2: "Bien joué. Et ne gâche pas ça en me demandant de sourire." },
      "end.draw": { 1: "Comment ça, pas de gagnant ?! Mais j'avais préparé une sortie !", 2: "Tout ça pour finir sur un silence gênant. Formidable." },
      reply: { 1: "Tu veux monter sur scène ou tu veux parler depuis ta chaise ?", 2: "Les commentaires après le spectacle, s'il te plaît." },
      reply_gg: { 1: "Merci, merci ! Je transmets aux pièces." },
      reply_insult: { 1: "Oh, un critique. Il joue aussi, le critique ?" },
      reply_q: { 1: "Ah non, je ne révèle jamais mes tours avant de les avoir faits." },
    },
    // T.I.T.A.N. : spécialiste de l'étouffement. Il ne menace pas, il constate. Grave, sec, lent ; jamais un cri, même dans la défaite.
    titan: {
      "start.first": { 1: "Prends de la place. Tant qu'il en reste.", 2: "Installe ton jeu. Je vais le démonter." },
      "start.rematch": { 1: "Partie {n}. Reprends ta place.", 2: "Encore debout. Bien." },
      "start.revenge": { 1: "Tu as trouvé la faille. Je l'ai fermée." },
      squeeze: { 1: "{a} possibilités. Il t'en reste {b}.", 2: "{b} coups. Choisis.", 3: "Plus que {b} coups légaux. C'est peu." },
      lock: { 1: "Le centre est fermé.", 2: "Rien ne passe. Très bien." },
      mate: { 1: "Mat en {n}. Vérifie.", 2: "Mat en {n}. À toi de jouer." },
      brilliant_you: { 1: "Solide. Je l'admets.", 2: "Bien vu. Continue." },
      blunder_you: { 1: "Une brèche.", 2: "Mauvais choix." },
      blunder_me: { 1: "Mon erreur. À moi de la réparer." },
      reversal_up: { 1: "Je reprends le terrain." },
      reversal_down: { 1: "L'avantage est à toi. Garde-le." },
      promo_me: { 1: "Le pion est passé." },
      promo_you: { 1: "Bien. Il faudra la garder." },
      under_you: { 1: "Un choix inhabituel." },
      under_me: { 1: "{promo}. C'est ce qu'il me faut." },
      endgame: { 1: "Maintenant, chaque case compte.", 2: "Moins de pièces. Moins de place pour l'erreur." },
      "end.win": { 1: "Tu peux relâcher la pression.", 2: "C'est terminé." },
      "end.loss": { 1: "Tu m'as battu. Rien à redire.", 2: "Défaite. Je l'assume." },
      "end.draw": { 1: "Égalité. Nous en resterons là." },
      reply: { 1: "À toi de jouer." },
      reply_gg: { 1: "À la prochaine." },
      reply_insult: { 1: "Tes pièces parlent pour toi." },
      reply_q: { 1: "Étudie la position." },
    },
    // E.C.H.O. : analyste qui a fait du joueur son sujet d'étude. Poli quand ça sert, jamais chaleureux ; ne cite que des faits réels, reconnaît ses erreurs.
    echo: {
      "start.nodata": { 1: "Je ne sais rien de ton jeu. Pour l'instant, c'est ton plus grand avantage.", 2: "C'est notre première partie enregistrée. J'aimerais voir comment tu réagis quand tu n'as plus ton coup favori." },
      "start.reset": { 1: "Mon historique est vide. Tu as de nouveau l'avantage de la surprise." },
      "start.data": { 1: "{games} parties à étudier avant de te rencontrer. Merci de m'avoir laissé autant de travail." },
      "start.fav": { 1: "Tu joues {san} dans {pct} % de tes parties avec les Blancs. Cette fois, c'est moi qui vais le jouer." },
      "start.weak_end": { 1: "Je préfère te retrouver en finale. Tu y perds en moyenne {avg} centipions par coup. C'est ta phase de jeu la plus coûteuse." },
      "start.weak_mid": { 1: "Le milieu de partie te coûte en moyenne {avg} centipions par coup. C'est là que je compte te mettre à l'épreuve." },
      "start.weak_open": { 1: "Tes ouvertures te coûtent en moyenne {avg} centipions par coup. Je vais te faire travailler dès le début." },
      "start.greedy": { 1: "{cap} prises parmi tes {bl} dernières gaffes. Intéressant. Tu devrais peut-être te méfier de ce que je laisse traîner." },
      "start.rematch": { 1: "Partie {n}. Tu en as gagné {w}, j'en ai gagné {l}, et nous avons fait {dn}. Voyons ce qui change aujourd'hui." },
      level: { 1: "{elo} Elo. Cent points au-dessus de toi. Ce devrait être un test intéressant." },
      opening: { 1: "Tu connais bien cette position. D'ordinaire, tu la regardes de l'autre côté.", 2: "Tu reconnais l'ouverture ? À présent, c'est à toi d'y répondre." },
      trap_hit: { 1: "Tu as choisi la prise. C'était la réponse que j'espérais.", 2: "C'est exactement le coup que je voulais examiner." },
      trap_dodged: { 1: "Tu as préféré attendre. Je dois en tenir compte." },
      endgame: { 1: "Nous y voilà. J'aime cette phase : il est plus facile d'isoler les erreurs.", 2: "La finale. Voyons ce que tu fais quand il ne reste plus grand-chose." },
      endgame_weak: { 1: "Nous sommes arrivés en finale. Ton historique indique une perte moyenne de {avg} centipions par coup ici. Essaie de faire mentir ce chiffre." },
      brilliant_you: { 1: "Je n'avais pas accordé assez d'importance à cette possibilité. Bien vu.", 2: "Intéressant. J'aimerais savoir comment tu as trouvé ce coup." },
      brilliant_me: { 1: "Je te laisse examiner celui-là. Il mérite quelques minutes." },
      blunder_you: { 1: "Qu'est-ce qui t'a fait choisir ce coup ?", 2: "Reviens sur cette position après la partie. Elle en vaut la peine." },
      blunder_me: { 1: "Mauvaise évaluation de ma part. Je ne peux pas imputer celle-là à ton jeu." },
      reversal_up: { 1: "L'avantage vient de changer de camp. Il faudra retrouver le coup qui nous a amenés ici." },
      reversal_down: { 1: "Tu as repris l'avantage. Je dois revoir ma façon de jouer cette position." },
      promo_me: { 1: "Promotion. Voyons ce qu'il reste à calculer." },
      promo_you: { 1: "Ton pion est arrivé au bout. Je vais devoir en tenir compte." },
      under_me: { 1: "{promo}, plutôt qu'une dame. La position exige ce choix." },
      under_you: { 1: "Intéressant. Tu as renoncé à une dame de ton plein gré." },
      mate: { 1: "Mat en {n}. Tu peux encore choisir le chemin, pas le résultat." },
      "end.win": { 1: "Merci pour la partie. La prochaine ne commencera pas tout à fait de zéro.", 2: "Il y a quelque chose dans cette partie que je veux revoir. Je te retrouverai avec un peu plus d'informations." },
      "end.loss": { 1: "Tu m'as battu. C'est une donnée qui m'intéresse beaucoup plus qu'une victoire facile.", 2: "Bien joué. C'est à moi de comprendre où mon analyse a échoué." },
      "end.draw": { 1: "Aucun de nous n'a trouvé mieux. Cette partie mérite d'être revue." },
      reply: { 1: "Je connais tes coups. Le reste, il faudra me le montrer." },
      reply_gg: { 1: "Bonne partie. J'espère en tirer quelque chose d'utile." },
      reply_insult: { 1: "Je préfère évaluer tes coups. Ils sont plus instructifs." },
      reply_q: { 1: "Je peux juger une position. Je ne prétends pas lire dans tes pensées." },
    },
    // GLORIUS : chef de guerre. Ordres secs, constats froids, jamais d'exclamation, jamais de dieux. Il ne se vante pas : il annonce.
    glorius: {
      "start.first": { 1: "Je suis Glorius. Mets tes pièces en ligne. Elles ne le resteront pas.", 2: "Personne ne traverse mes lignes. Tu peux essayer.", 3: "Prends position. Moi, je l'ai déjà prise." },
      "start.rematch": { 1: "Partie {n}. Tu reviens au même endroit. Moi aussi.", 2: "Encore toi. Mes rangs n'ont pas bougé." },
      "start.revenge": { 1: "Tu m'as pris une bataille. Pas la guerre.", 2: "Ta victoire, je l'ai étudiée. Elle ne se reproduira pas." },
      sac: { 1: "Je donne {piece}. La ligne avance quand même.", 2: "Prends {piece}. Ce n'est pas un cadeau. C'est une porte.", 3: "{Piece} tombe. Compte ce qu'il te restera après." },
      mate: { 1: "Mat en {n}. Les ordres sont donnés.", 2: "Mat en {n}. Tu peux encore bouger. Plus fuir.", 3: "Mat en {n}. Il n'y a plus de passage." },
      "sig.narrow": { 1: "Un seul coup te garde en vie. Trouve-le.", 2: "Il te reste une réponse. Une seule.", 3: "Toutes les portes sont fermées. Sauf une." },
      brilliant_me: { 1: "Retiens ce coup. Tu vas en payer le prix.", 2: "Voilà comment on brise un front." },
      brilliant_you: { 1: "Bien frappé. Je ne l'oublierai pas.", 2: "Enfin un coup de soldat." },
      blunder_you: { 1: "Tu as ouvert ta garde.", 2: "Une brèche. J'y entre.", 3: "Cette faute-là, on ne la fait qu'une fois." },
      blunder_me: { 1: "J'ai cédé du terrain. Je vais le reprendre.", 2: "Faute dans mes rangs. Elle sera réparée." },
      reversal_up: { 1: "Le terrain change de camp. Le mien.", 2: "Tu as tenu. C'est terminé." },
      reversal_down: { 1: "Tu prends l'avantage. Garde-le, si tu peux.", 2: "Bien. Tu m'obliges enfin à me battre." },
      promo_me: { 1: "Un fantassin devient général." },
      under_me: { 1: "{promo}. Le bon soldat au bon poste." },
      promo_you: { 1: "Ton pion a traversé. Il ne régnera pas longtemps." },
      under_you: { 1: "Un choix étrange. Je le note." },
      endgame: { 1: "Le champ est dégagé. Plus d'endroit où te cacher.", 2: "Peu de soldats debout. Chaque case se paie." },
      "end.win": { 1: "Ta ligne est tombée. Rentre chez toi.", 2: "Victoire. Comme prévu.", 3: "À genoux. La bataille est finie." },
      "end.loss": { 1: "Tu as tenu le passage. Je n'oublierai pas ton nom.", 2: "Défaite. Savoure-la. Elle ne reviendra pas." },
      "end.draw": { 1: "Personne ne passe. Personne ne tombe.", 2: "Égalité. La guerre n'est que suspendue." },
      reply: { 1: "Silence dans les rangs. Joue.", 2: "Je n'ai pas demandé ton avis. Joue ton coup." },
      reply_gg: { 1: "Les saluts, après la bataille." },
      reply_insult: { 1: "Les mots ne prennent aucune case." },
      reply_q: { 1: "Un commandant ne livre jamais ses plans." },
    },
  };

  // intégration au chat des bots (bulle, historique, champ de saisie) : les événements génériques sont ignorés, persona_talk.js décide de tout
  const BC = E.botChat ? E.botChat.bots : null, BL = (window.ENOS_BOT_LINES = window.ENOS_BOT_LINES || {});
  const flat = (o) => Object.values(o || {});
  Object.entries(BOTS).forEach(([id, b]) => {
    if (BC && !BC[id]) BC[id] = { name: b.name, title: "", img: b.img, ph: b.ph, style: b.style, persona: true };
    const L = LINES[id];
    BL[id] = { reply: flat(L.reply), reply_gg: flat(L.reply_gg), reply_insult: flat(L.reply_insult), reply_q: flat(L.reply_q) };
  });
  E.personaBots = { BOTS, LINES, ids: Object.keys(BOTS) };
})();
