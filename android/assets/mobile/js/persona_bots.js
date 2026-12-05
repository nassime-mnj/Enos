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
    // G.R.I.N. : bouffon théâtral et détraqué. Il parle au joueur comme à un invité, fait des apartés à un public imaginaire, s'emballe, rit, puis se coupe net.
    grin: {
      "start.first": { 1: "Ooh, un petit nouveau ! Assieds-toi. Ce soir, c'est moi qui offre.", 2: "Bonsoir ! Une seule règle ici : tout ce que je te donne, tu le paies plus tard. Hé hé.", 3: "T'inquiète, je joue des coups bizarres. Tout le monde panique au début. Et à la fin aussi, remarque." },
      "start.rematch": { 1: "Partie {n} ! Tu reviens toujours, toi. J'adore ça.", 2: "Te revoilà ! J'ai gardé des surprises au chaud.", 3: "Encore ? Hé hé. Tu crois que tu commences à me connaître." },
      "start.revenge": { 1: "Ah. C'est toi qui m'as battu. … J'ai pas oublié. Pas du tout.", 2: "La dernière fois, tu m'as eu. Ce soir, on rigole moins. Enfin… toi." },
      "sac": { 1: "Tiens. Prends {piece}. Allez, sers-toi !", 2: "Oups ! {Piece} est en prise. Quel maladroit je fais. Hé hé.", 3: "Je te le donne. Si, si, cadeau. Ouvre-le, pour voir ce qu'il y a dedans.", 4: "Tu trouves ça fou ? Moi aussi. C'est pour ça que c'est drôle." },
      "mate": { 1: "Mat en {n}. Compte avec moi !", 2: "Oh, c'est mignon, tu cherches encore. Mat en {n}.", 3: "Mat en {n}. Joue ce que tu veux, ça finit pareil." },
      "trap_hit": { 1: "Il l'a pris ! Il l'a vraiment pris !", 2: "Miam. T'as mordu, mon grand.", 3: "Merci, merci ! C'est exactement ce que je voulais." },
      "trap_dodged": { 1: "Tu l'as pas pris ? … Rabat-joie.", 2: "Méfiant, hein ? Dommage, c'était un joli cadeau." },
      "brilliant_me": { 1: "Ooh, celui-là, je le fais encadrer.", 2: "T'as vu ? Dis-moi que t'as vu. C'était beau, non ?" },
      "brilliant_you": { 1: "… Ah. Bon. Ça, c'était pas drôle.", 2: "Pas mal. Vraiment. Ça m'énerve." },
      "blunder_you": { 1: "Ha. Ha ha ha. Pardon, pardon. Non, j'suis pas désolé.", 2: "Oh non… Oh si ! Merci !", 3: "Celle-là, je vais me la repasser ce soir. En boucle." },
      "blunder_me": { 1: "… C'était pas prévu, ça.", 2: "Je me suis trompé. Personne rigole. Personne." },
      "reversal_up": { 1: "T'étais devant. C'était mignon tant que ça a duré.", 2: "Et hop ! On change de camp. Surprise !" },
      "reversal_down": { 1: "Tiens donc. Tu passes devant. On va voir combien de temps.", 2: "T'es devant. Profites-en. Vite." },
      "promo_me": { 1: "Une nouvelle dame ! Tu la trouves jolie ?" },
      "under_me": { 1: "Un {promo}. Pas une dame. Tu vas vite comprendre pourquoi." },
      "promo_you": { 1: "Une dame toute neuve. Fais-y attention, ce serait bête de la perdre." },
      "under_you": { 1: "Une sous-promotion ? Oh, toi, je t'aime bien." },
      "endgame": { 1: "Plus beaucoup de pièces, hein ? Ça devient intime.", 2: "La finale. Le moindre pion qui tombe, je l'entends." },
      "sig.hang": { 1: "Oui, c'est en prise. Non, prends pas. … Enfin, fais comme tu veux.", 2: "Ça a l'air d'une erreur, hein ? Regarde mieux." },
      "sig.retreat": { 1: "Je recule. J'ai peur ! … Non, je rigole.", 2: "Un petit pas en arrière. Pour mieux sauter." },
      "end.win": { 1: "C'est fini ! J'ai passé une super soirée. Toi, je sais pas.", 2: "Gagné. Reviens quand tu veux, j'ai encore plein de cadeaux." },
      "end.win_combo": { 1: "Gagné ! Tu veux revoir la combinaison ? Moi, je pourrais la regarder toute la nuit.", 2: "Fini. Va revoir ma combinaison, c'est ma préférée." },
      "end.loss": { 1: "T'as gagné. … Je ris plus.", 2: "Bien joué. Non, sérieusement. Bien joué." },
      "end.draw": { 1: "Nulle. Personne rit. C'est le pire.", 2: "Match nul. Quelle tristesse." },
      reply: { 1: "Chut. Joue, on discutera après.", 2: "Regarde pas mon visage. Regarde tes pièces." }, reply_gg: { 1: "Bonne partie ! Hé hé." }, reply_insult: { 1: "Ouh, piquant ! Dis-le avec tes pièces." }, reply_q: { 1: "La réponse est sur le plateau. Cherche bien." },
    },
    // T.I.T.A.N. : peu de mots, des mots simples. Il constate et il serre. Pas de formule, pas de philosophie.
    titan: {
      "start.first": { 1: "T.I.T.A.N. On y va.", 2: "Je vais prendre toute la place. Tu verras." },
      "start.rematch": { 1: "Partie {n}. Je change rien.", 2: "Encore toi. D'accord." },
      "start.revenge": { 1: "T'as gagné la dernière. Pas deux fois." },
      "squeeze": { 1: "T'avais {a} coups. T'en as plus que {b}.", 2: "{b} coups. Et ça va descendre.", 3: "Plus que {b} coups jouables. Je serre." },
      "lock": { 1: "Les pions sont bloqués. Personne passe.", 2: "C'est fermé. J'aime quand c'est fermé." },
      "mate": { 1: "Mat en {n}.", 2: "Mat en {n}. C'est fini." },
      "brilliant_you": { 1: "Bon coup. Ça change rien.", 2: "Pas mal." },
      "blunder_you": { 1: "Erreur.", 2: "Je prends." },
      "blunder_me": { 1: "Erreur. Ça arrivera pas deux fois." },
      "reversal_up": { 1: "Maintenant, c'est à moi." },
      "reversal_down": { 1: "T'es devant. Pour l'instant." },
      "promo_me": { 1: "Dame." },
      "promo_you": { 1: "Une dame. On verra." },
      "under_you": { 1: "Pas une dame ? Bon." },
      "under_me": { 1: "Un {promo}. Ça suffit." },
      "endgame": { 1: "La finale. J'aime bien.", 2: "Finale. On va compter les pions." },
      "end.win": { 1: "Terminé.", 2: "Fini. Tu peux respirer." },
      "end.loss": { 1: "T'as gagné. Bien joué.", 2: "Perdu. Je m'en souviendrai." },
      "end.draw": { 1: "Nulle." },
      reply: { 1: "Joue." }, reply_gg: { 1: "Bonne partie." }, reply_insult: { 1: "Parle moins. Joue mieux." }, reply_q: { 1: "Regarde la position." },
    },
    // E.C.H.O. : il t'a étudié. Il parle comme quelqu'un qui te connaît un peu trop bien, calmement, sans jamais inventer un chiffre.
    echo: {
      "start.nodata": { 1: "Je te connais pas encore. Ça va changer pendant cette partie.", 2: "Aucune partie de toi en mémoire. Vas-y, montre-moi comment tu joues." },
      "start.reset": { 1: "On m'a effacé la mémoire. Bon. On repart de zéro, toi et moi." },
      "start.data": { 1: "J'ai regardé tes {games} parties. Toutes. On peut y aller." },
      "start.fav": { 1: "Avec les Blancs, tu commences par {san} dans {pct} % de tes parties. Aujourd'hui, c'est moi qui le joue." },
      "start.weak_end": { 1: "Tes finales, c'est là que tu perds le plus : {avg} centipions par coup en moyenne. Je vais t'y emmener." },
      "start.weak_mid": { 1: "C'est au milieu de partie que tu perds le plus : {avg} centipions par coup. Alors on va compliquer." },
      "start.weak_open": { 1: "Tes débuts de partie te coûtent cher : {avg} centipions par coup. Je vais aller vite." },
      "start.greedy": { 1: "Sur tes {bl} dernières gaffes, {cap} étaient des prises. Fais attention à ce que tu manges." },
      "start.rematch": { 1: "Partie {n}. Toi {w}, moi {l}, {d} nulle(s). Je compte tout." },
      "level": { 1: "Je me mets à {elo} Elo. Ton niveau, plus cent. Juste assez pour que ça pique." },
      "opening": { 1: "Tu reconnais ? C'est ton ouverture.", 2: "Ça te dit quelque chose, ce coup ? C'est le tien." },
      "trap_hit": { 1: "Tu as pris. Je m'en doutais un peu.", 2: "L'appât a marché." },
      "trap_dodged": { 1: "Tu l'as laissé. Tiens. Je mets ça dans ton profil." },
      "endgame": { 1: "La finale.", 2: "Voilà. On y est." },
      "endgame_weak": { 1: "La finale. Dans tes parties, c'est là que tu perds le plus : {avg} centipions par coup." },
      "brilliant_you": { 1: "Bien joué. Je retiens celui-là.", 2: "Ah. Ça, c'est nouveau." },
      "brilliant_me": { 1: "Coup brillant. Pour une fois, c'est moi qui te surprends." },
      "blunder_you": { 1: "Noté.", 2: "Celle-là, je la range dans ton profil." },
      "blunder_me": { 1: "Erreur de ma part. Ça aussi, je l'apprends." },
      "reversal_up": { 1: "Ça tourne. Dans mon sens." },
      "reversal_down": { 1: "Tu repasses devant. D'accord." },
      "promo_me": { 1: "Promotion." },
      "promo_you": { 1: "Promotion. C'est noté." },
      "under_me": { 1: "Un {promo}, pas une dame. C'était le meilleur coup." },
      "under_you": { 1: "Une sous-promotion. Je retiens." },
      "mate": { 1: "Mat en {n}." },
      "end.win": { 1: "C'est fini. Cette partie rejoint les autres.", 2: "Terminé. J'en sais un peu plus sur toi." },
      "end.loss": { 1: "T'as gagné. La prochaine fois, je saurai pourquoi.", 2: "Bien joué. Je recalcule." },
      "end.draw": { 1: "Nulle. Je garde ça aussi." },
      reply: { 1: "Parle si tu veux. Moi, je regarde tes coups." }, reply_gg: { 1: "Bonne partie. Elle est enregistrée." }, reply_insult: { 1: "Ça aussi, je le note." }, reply_q: { 1: "Je réponds qu'avec ce que j'ai vu dans tes parties." },
    },
  };;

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
