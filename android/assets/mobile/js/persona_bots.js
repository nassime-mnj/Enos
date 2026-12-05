"use strict";
// ROSTER PRINCIPAL — identités et répliques (moteur : js/persona_engine.js ; dialogues, animations, sons : js/persona_talk.js ; partie : js/persona_play.js).
// Prototypes en test (laboratoire) : G.R.I.N., T.I.T.A.N., E.C.H.O. Les 6 autres portraits sont rangés dans android/art/roster/ en attendant leur personnage.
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
      name: "G.R.I.N.", elo: 2300, color: "#e0263f", color2: "#8a4bd6", ph: ["GR", "#c21f3a"], img: "img/bots/grin.png", talk: 0.8,
      tag: "Paradoxes tactiques et sacrifices spectaculaires",
      sheet: "Il cherche les <b>combinaisons contre-intuitives</b> : pièce laissée en prise exprès, recul au milieu de l'attaque, sous-promotion, <b>sacrifices</b>. Chaque sacrifice est <b>vérifié</b> par une recherche plus profonde avant d'être joué : il ne donne rien qui ne revienne pas. Il préfère le mat spectaculaire au plus court (deux coups de plus au maximum). Après une victoire, tu peux <b>revoir sa combinaison</b>.",
      style: "Tu es G.R.I.N., bot d'échecs : un bouffon cybernétique qui adore les sacrifices et les coups paradoxaux. Tu ris, puis tu deviens soudain glacial. Réponds en français, une phrase très courte, sans métaphore, sans référence religieuse ni surnaturelle.",
      // animations propres (css/persona.css) : rire saccadé puis immobilité totale, œil cybernétique (LED rouge) — positions en % du portrait
      fx: { led: [69, 30, 9, "#ff2a4d"] },
      // MESURÉ (android/tools/persona_lab.js, 05/12/2026) : 120 parties contre Stockfish 19 lite bridé (UCI_Elo 2100, 2300, 2500 ; 150 ms par coup), profondeur 3.
      // Échelle Elo de Stockfish, pas FIDE ni Chess.com ; à refaire après tout changement de style.
      measured: { elo: 2307, lo: 2238, hi: 2376, games: 120 },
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
  };

  // RÉPLIQUES : événement -> {clé: texte}. Les événements et leur priorité sont décrits dans js/persona_talk.js.
  const LINES = {
    grin: {
      "start.first": { 1: "Enchanté. G.R.I.N. Surveille tes pièces. Et surtout les miennes.", 2: "Première partie. Je te préviens : je donne beaucoup. Rien n'est gratuit.", 3: "Tu vas voir des coups bizarres. Ils sont tous calculés." },
      "start.rematch": { 1: "Partie numéro {n}. On reprend.", 2: "Encore toi. Bien. J'ai d'autres idées.", 3: "On recommence. Autres coups, mêmes pièges." },
      "start.revenge": { 1: "La dernière, tu l'as gagnée. Je n'ai pas trouvé ça drôle.", 2: "Tu m'as battu la dernière fois. On efface ça." },
      "sac": { 1: "Prends {piece}. Je t'en prie.", 2: "Oui. {Piece} est en prise. Exprès.", 3: "Je l'ai vérifié deux fois. Ce sacrifice tient.", 4: "Cadeau. Regarde bien ce qu'il y a derrière." },
      "mate": { 1: "Mat en {n}. Vérifié.", 2: "Il te reste {n} coups. Après, plus rien.", 3: "Mat en {n}. Tu peux jouer, ça ne change rien." },
      "trap_hit": { 1: "Tu l'as pris. Évidemment.", 2: "C'était un appât. Tu as mordu.", 3: "Merci. C'est exactement ce coup-là que j'attendais." },
      "trap_dodged": { 1: "Tu n'as pas pris. Bien vu.", 2: "Prudent. Dommage." },
      "brilliant_me": { 1: "Joli, celui-là. Même moi, j'ai souri.", 2: "Tu as vu ce coup ? Moi, oui." },
      "brilliant_you": { 1: "Bien vu. Je ne rigole plus.", 2: "Pas mal du tout. Je note." },
      "blunder_you": { 1: "Ha. Ha ha. Pardon. Non, pas pardon.", 2: "Tu viens de me faire un cadeau.", 3: "Celle-là, je vais la garder longtemps." },
      "blunder_me": { 1: "… Ce n'était pas prévu.", 2: "Je me suis trompé. Ça ne m'amuse pas." },
      "reversal_up": { 1: "Tu étais devant. Tu ne l'es plus.", 2: "La partie vient de changer de camp." },
      "reversal_down": { 1: "Tu reprends l'avantage. Intéressant.", 2: "Tu es devant. Profite, ça peut tourner vite." },
      "promo_me": { 1: "Une dame de plus. Pourquoi pas." },
      "under_me": { 1: "Pas une dame. Un {promo}. Regarde pourquoi." },
      "promo_you": { 1: "Une nouvelle dame. Garde-la bien." },
      "under_you": { 1: "Sous-promotion. Tu commences à me plaire." },
      "endgame": { 1: "Moins de pièces. Plus de place pour les erreurs.", 2: "La finale. Ici, chaque pion compte." },
      "sig.hang": { 1: "Oui, elle est en prise. Non, ce n'est pas une bonne idée de la prendre.", 2: "Ce coup a l'air faux. Il ne l'est pas." },
      "sig.retreat": { 1: "Je recule. Regarde pourquoi.", 2: "Un pas en arrière. Ça a l'air timide, hein ?" },
      "end.win": { 1: "C'est fini. J'ai bien ri.", 2: "Gagné. Tu reviens quand tu veux." },
      "end.win_combo": { 1: "Gagné. Tu veux revoir la combinaison ? Moi, oui.", 2: "Fini. La combinaison est à revoir, elle en vaut la peine." },
      "end.loss": { 1: "Tu as gagné. Je ne ris plus.", 2: "Bien joué. Vraiment." },
      "end.draw": { 1: "Nulle. Personne ne rit.", 2: "Partage. Pas très drôle." },
      reply: { 1: "Joue. On parlera après.", 2: "Concentre-toi sur mes pièces, pas sur moi." }, reply_gg: { 1: "Bonne partie. Ha." }, reply_insult: { 1: "Dis-le sur l'échiquier." }, reply_q: { 1: "Regarde le plateau. La réponse y est." },
    },
    titan: {
      "start.first": { 1: "T.I.T.A.N. On commence.", 2: "Je prends de la place. Toute la place." },
      "start.rematch": { 1: "Partie {n}. Même méthode.", 2: "Encore. D'accord." },
      "start.revenge": { 1: "Tu as gagné la dernière. Pas celle-ci." },
      "squeeze": { 1: "Tu avais {a} coups possibles. Il t'en reste {b}.", 2: "{b} coups légaux. Ça baisse.", 3: "Ton jeu rétrécit : {b} coups." },
      "lock": { 1: "Les pions sont bloqués. Plus de passage.", 2: "Position fermée. Elle me va." },
      "mate": { 1: "Mat en {n}.", 2: "Mat en {n}. Fini." },
      "brilliant_you": { 1: "Bon coup. Ça ne suffira pas.", 2: "Bien." },
      "blunder_you": { 1: "Erreur.", 2: "Je prends." },
      "blunder_me": { 1: "Erreur de ma part. Une seule." },
      "reversal_up": { 1: "La position est à moi." },
      "reversal_down": { 1: "Tu es devant. Je resserre." },
      "promo_me": { 1: "Dame." },
      "promo_you": { 1: "Une dame de plus. Noté." },
      "under_you": { 1: "Sous-promotion. Noté." },
      "under_me": { 1: "Un {promo}. Suffisant." },
      "endgame": { 1: "Finale. Je connais.", 2: "Peu de pièces. Assez pour moi." },
      "end.win": { 1: "Terminé.", 2: "C'est fini." },
      "end.loss": { 1: "Tu as gagné. Bien joué.", 2: "Défaite. Je retiens." },
      "end.draw": { 1: "Nulle." },
      reply: { 1: "Joue." }, reply_gg: { 1: "Bonne partie." }, reply_insult: { 1: "Inutile." }, reply_q: { 1: "Regarde la position." },
    },
    echo: {
      "start.nodata": { 1: "Je n'ai encore aucune de tes parties. Je commence à prendre des notes.", 2: "Aucune partie enregistrée. Je vais apprendre pendant celle-ci." },
      "start.reset": { 1: "Mémoire effacée. Je repars de zéro." },
      "start.data": { 1: "J'ai lu tes {games} parties enregistrées. On peut commencer." },
      "start.fav": { 1: "Avec les Blancs, tu ouvres avec {san} dans {pct} % de tes parties. Je l'ai noté." },
      "start.weak_end": { 1: "Tes finales te coûtent plus que le reste : {avg} centipions par coup en moyenne. On va essayer d'en jouer une." },
      "start.weak_mid": { 1: "C'est au milieu de partie que tu perds le plus : {avg} centipions par coup. Je vais compliquer." },
      "start.weak_open": { 1: "Tes ouvertures te coûtent plus que le reste : {avg} centipions par coup. Je vais aller vite." },
      "start.greedy": { 1: "Sur tes {bl} dernières gaffes, {cap} étaient des prises. Regarde bien ce que tu prends." },
      "start.rematch": { 1: "Partie {n} contre moi. Toi {w}, moi {l}, {d} nulle(s)." },
      "level": { 1: "Je joue autour de {elo} Elo : ton niveau estimé, plus cent." },
      "opening": { 1: "Ton ouverture. Je la joue contre toi.", 2: "Tu reconnais ce coup ? C'est le tien." },
      "trap_hit": { 1: "Tu as pris. Comme dans tes parties enregistrées.", 2: "L'appât a marché." },
      "trap_dodged": { 1: "Tu n'as pas pris. Je mets ton profil à jour." },
      "endgame": { 1: "La finale.", 2: "Nous y sommes." },
      "endgame_weak": { 1: "La finale. Dans tes parties, tu y perds en moyenne {avg} centipions par coup." },
      "brilliant_you": { 1: "Joli. Je le note.", 2: "Ça, c'est nouveau." },
      "brilliant_me": { 1: "Coup brillant. Pour une fois, c'est moi." },
      "blunder_you": { 1: "Noté.", 2: "Celle-là sera dans ton profil." },
      "blunder_me": { 1: "Erreur de ma part." },
      "reversal_up": { 1: "Ça tourne pour moi." },
      "reversal_down": { 1: "Tu reprends la main." },
      "promo_me": { 1: "Promotion." },
      "promo_you": { 1: "Promotion. Noté." },
      "under_me": { 1: "Un {promo}, pas une dame. C'est le meilleur coup ici." },
      "under_you": { 1: "Sous-promotion. Je note." },
      "mate": { 1: "Mat en {n}." },
      "end.win": { 1: "Partie enregistrée. Je m'adapte encore.", 2: "Terminé. Elle rejoint ton profil." },
      "end.loss": { 1: "Tu as gagné. Ton profil sera mis à jour.", 2: "Bien joué. Je recalcule." },
      "end.draw": { 1: "Nulle. Enregistrée." },
      reply: { 1: "Je t'écoute. Mais je regarde surtout tes coups." }, reply_gg: { 1: "Bonne partie. Elle est enregistrée." }, reply_insult: { 1: "Noté aussi." }, reply_q: { 1: "Je ne réponds qu'avec des chiffres que j'ai." },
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
