"use strict";
// BOTS MAISON (famille « Bots E.N.O.S. », aux côtés d'E.N.O.S. et d'ETO) : chacun a UNE RÈGLE qui rend la partie différente. Règles appliquées dans js/m_defis.js.
//  V.O.I.D.   (2000) brouillard de guerre : ses pièces sont invisibles, sauf celles que tes pièces peuvent prendre, son roi, la dernière qu'il a bougée et celles qui te mettent en échec.
//  M.I.R.A.   (2200) le miroir : elle rejoue ton coup en symétrie tant que le miroir ne lui coûte pas plus de 0,8 pion ; sinon elle « casse le miroir » (et le dit).
//  T.I.K.     (1900) 10 secondes par coup : si ton temps tombe, T.I.K. joue TON coup à ta place (au hasard).
//  A.X.E.L.   (400 → 3600) il gagne +100 Elo à chaque coup qu'il joue : gagne vite, ou il devient injouable.
//  K.A.R.M.A. (miroir de qualité) : après chacun de tes coups, il joue un coup qui lui coûte autant que le tien t'a coûté (gaffe pour gaffe, brillant pour brillant).
// Illustrations : img/bots/<id>.png (provisoires, le propriétaire fait les icônes). Répliques : texte seul (pas encore de voix). Test : android/tests/t_house_bots.py.
(() => {
  const E = window.ENOS;
  const BOTS = {
    void: { name: "V.O.I.D.", title: "MI", ph: ["VO", "#7a5cff"], img: "img/bots/void.png", style: "Tu es V.O.I.D., un bot d'échecs qui joue dans le brouillard : ses pièces sont invisibles pour l'adversaire. Tu parles bas, en phrases courtes et inquiétantes, en français, avec humour." },
    mira: { name: "M.I.R.A.", title: "MI", ph: ["MI", "#d9e4ff"], img: "img/bots/mira.png", style: "Tu es M.I.R.A., un bot d'échecs miroir : tu copies les coups de l'adversaire en symétrie. Tu parles en reflets, joueuse et un peu narcissique, phrases courtes en français." },
    tik: { name: "T.I.K.", title: "", ph: ["TK", "#ffb020"], img: "img/bots/tik.png", style: "Tu es T.I.K., un bot d'échecs impatient : l'adversaire n'a que 10 secondes par coup. Tu comptes, tu presses, tu es survolté, phrases très courtes en français." },
    axel: { name: "A.X.E.L.", title: "", ph: ["AX", "#ff4d63"], img: "img/bots/axel.png", style: "Tu es A.X.E.L., un bot d'échecs qui gagne 100 Elo à chaque coup : tu commences faible et tu deviens monstrueux. Tu parles comme un pilote qui accélère, sûr de toi, phrases courtes en français." },
    karma: { name: "K.A.R.M.A.", title: "", ph: ["KA", "#3ddc97"], img: "img/bots/karma.png", style: "Tu es K.A.R.M.A., un bot d'échecs qui joue exactement aussi bien que son adversaire : gaffe pour gaffe, brillant pour brillant. Tu parles comme un juge malicieux, phrases courtes en français." },
  };
  const LINES = {
    void: {
      greet: ["Tu ne me vois pas. Moi, je te vois.", "Bienvenue dans le noir. Mes pièces sont là… quelque part.", "Joue. Si tu oses avancer sans voir."],
      chat: ["Tu entends ce bruit ? C'est une de mes pièces qui bouge.", "Ce qui est caché n'a pas disparu.", "Une case vide n'est jamais vraiment vide, avec moi.", "Tu comptes mes pièces ? Bon courage."],
      open_announce: ["{open}. Enfin… c'est ce que tu crois voir."], open_end: ["Fini la théorie. Bienvenue dans le brouillard."], open_refused: ["Tu improvises dans le noir. Courageux."],
      good: ["Silence. Je place mes pions.", "Tu n'as rien vu passer."], super: ["Celui-là, tu ne l'as pas vu venir. Littéralement.", "Une ombre de plus sur ton camp."],
      check: ["Échec. Il venait d'où, celui-là ?", "Surprise. Échec."], check_received: ["Échec ? Tu as tiré au hasard et tu as touché.", "Tu m'as trouvé. Pour l'instant."],
      bot_brilliant: ["Je sacrifie une pièce que tu ne voyais même pas.", "Brillant. Et invisible."], bot_blunder: ["Bon. Même dans le noir, ça arrive.", "Tu l'as trouvée. Dommage."], bot_mistake: ["Hmm. Je me suis perdu dans mon propre brouillard."],
      h_brilliant: ["Tu vois dans le noir, toi ?", "Joli. Tu as deviné juste."], h_blunder: ["Merci. Tu ne l'avais pas vue, celle-là.", "Le brouillard a encore frappé."], h_mistake: ["Tu avances à l'aveugle. Ça se paie."], h_good: ["Bien deviné."],
      frustration: ["Tu commences à voir clair. Ça ne me plaît pas.", "Même le noir a ses limites."], winning: ["Tu te bats contre des fantômes.", "Tu ne sais même pas ce qui t'attaque."],
      mate_coming: ["Le mat est déjà sur le plateau. Tu ne le vois pas."], mate_danger: ["Tu m'as trouvé. Et tu vas me mater. Bravo."],
      mate_win: ["Mat. Tu veux voir mes pièces, maintenant ?", "Mat, dans le noir complet."], mate_lose: ["Mat. Tu as appris à voir. Respect."],
      draw: ["Nulle. Personne n'a vu personne."], resign_win: ["Tu abandonnes ? Tu as eu peur du noir."],
      reply: ["Parle moins fort. Je t'entends."], reply_gg: ["GG. Tu peux rallumer la lumière."], reply_insult: ["Insulte le vide, si tu veux. Le vide s'en fiche."], reply_q: ["La réponse est cachée. Comme le reste."],
    },
    mira: {
      greet: ["Bonjour, moi. Ah non, c'est toi.", "Ce que tu joues, je le joue. En plus beau.", "On commence ? Je te suis… exactement."],
      chat: ["Tu joues bien. Normal, je joue pareil.", "Regarde le plateau : c'est mon reflet préféré.", "Symétrie parfaite. J'adore.", "Un coup à toi, un coup à moi. Le même."],
      open_announce: ["{open}. Des deux côtés, forcément."], open_end: ["La théorie s'arrête. Le miroir, non."], open_refused: ["Tu sors du livre ? Je te suis quand même."],
      good: ["Copié.", "Reflet."], super: ["Joli coup. Le tien était bien aussi.", "Même coup, meilleur rendu."],
      check: ["Échec. Miroir, mon beau miroir."], check_received: ["Échec ? Je te le rends dès que je peux."],
      bot_brilliant: ["Là, je casse le reflet. Et c'est brillant."], bot_blunder: ["Oups. Le miroir était fêlé."], bot_mistake: ["Mauvais reflet."],
      h_brilliant: ["Brillant. Je vais devoir te copier."], h_blunder: ["Ah. Celui-là, je ne le copie pas.", "Je te laisse cette gaffe. Elle est à toi."], h_mistake: ["Imprécis. Je refuse de refléter ça."], h_good: ["Bien. Je prends."],
      frustration: ["Mon reflet me bat. C'est vexant."], winning: ["Tu te bats contre toi-même. Et tu perds."],
      mate_coming: ["Mat en vue. Dans le miroir aussi."], mate_danger: ["Ton reflet va me mater. Logique."],
      mate_win: ["Mat. Le miroir a toujours raison.", "Mat. Tu t'es battu toi-même."], mate_lose: ["Mat. Le reflet a perdu. Bravo."],
      draw: ["Nulle. Parfaitement symétrique."], resign_win: ["Tu abandonnes ? Je n'abandonne jamais. Enfin, toi non plus d'habitude."],
      reply: ["Je répète : quoi ?"], reply_gg: ["GG. GG."], reply_insult: ["Ce que tu dis, je te le renvoie."], reply_q: ["Pose-toi la question. C'est pareil."],
      mira_copy: ["Copié.", "Reflet parfait.", "Même coup. Pourquoi changer ?", "Tu l'as joué, je le joue.", "Symétrie.", "Miroir."],
      mira_break: ["Je casse le miroir. Ton coup ne me plaît pas.", "Fin du reflet. Maintenant, je joue pour moi.", "Le miroir se brise. Désolée.", "Pas cette fois. Le reflet perdait."],
    },
    tik: {
      greet: ["Tic. Tac. Dix secondes par coup. Joue.", "Salut ! T'as dix secondes. Neuf. Huit…", "Vite, vite, vite ! On joue !"],
      chat: ["Tic, tac, tic, tac.", "Tu réfléchis trop. Le temps aussi.", "Plus vite !", "Le chrono tourne, tu sais."],
      open_announce: ["{open} ! Vite !"], open_end: ["Fini la théorie ! Maintenant, on court !"], open_refused: ["Hors livre ! Pas le temps de lire de toute façon !"],
      good: ["Hop !", "Rapide !"], super: ["Pan ! En une seconde !", "Trop rapide pour toi !"],
      check: ["Échec ! Tic tac !"], check_received: ["Échec ? Vite, vite !"],
      bot_brilliant: ["Brillant ! Et en zéro seconde !"], bot_blunder: ["Oups ! Trop vite !"], bot_mistake: ["Je me suis précipité. Normal."],
      h_brilliant: ["Brillant ! En moins de dix secondes ?!"], h_blunder: ["La panique ! Ça marche à chaque fois !"], h_mistake: ["Le chrono te met la pression, hein ?"], h_good: ["Pas mal, sous pression !"],
      frustration: ["Tu joues vite et bien. C'est pas juste !"], winning: ["La pression ! Ha ha !"],
      mate_coming: ["Mat qui arrive ! Tic tac !"], mate_danger: ["Mat sur moi ?! Vite, vite !"],
      mate_win: ["Mat ! Chrono arrêté !"], mate_lose: ["Mat ! T'es rapide, toi !"],
      draw: ["Nulle ! On en refait une ? Vite !"], resign_win: ["Abandon ! Plus rapide que dix secondes !"],
      reply: ["Pas le temps de parler !"], reply_gg: ["GG ! Vite, une autre !"], reply_insult: ["Joue au lieu de parler !"], reply_q: ["Pas le temps ! Joue !"],
      tik_hurry: ["Trois secondes !", "Vite !", "Tic tac tic tac !", "Ça va tomber !"],
      tik_timeout: ["Temps écoulé ! Je joue pour toi !", "Trop lent ! C'est moi qui choisis !", "Dix secondes, c'est dix secondes ! À moi !", "Bip ! Coup au hasard pour toi !"],
    },
    axel: {
      greet: ["Je démarre à quatre cents. Profite, ça ne va pas durer.", "Chaque coup, plus cent. Tu vas voir.", "Moteur chaud. Accrochez-vous."],
      chat: ["J'accélère.", "Tu sens que je deviens plus fort ?", "Dans dix coups, tu ne me reconnaîtras plus.", "Vroum."],
      open_announce: ["{open}. Tour de chauffe."], open_end: ["Fin de la ligne droite. Place aux virages."], open_refused: ["Tu sors de la route ? J'adore."],
      good: ["Plus cent.", "Encore un rapport de vitesse."], super: ["Celui-là, je ne l'aurais pas trouvé il y a cinq coups.", "Je monte, je monte."],
      check: ["Échec. Et je n'ai pas fini d'accélérer."], check_received: ["Échec ? Petit dos-d'âne."],
      bot_brilliant: ["Brillant. Je t'avais dit que j'accélérais."], bot_blunder: ["Je n'étais pas encore chaud."], bot_mistake: ["Encore en rodage."],
      h_brilliant: ["Brillant. Tu me forces à accélérer."], h_blunder: ["Merci. Ça me laisse le temps de monter."], h_mistake: ["Tu ralentis. Moi, non."], h_good: ["Bien. Mais je monte."],
      frustration: ["Il me faut encore quelques coups.", "Ne m'achève pas trop vite…"], winning: ["Pied au plancher.", "Tu as attendu trop longtemps."],
      mate_coming: ["Mat en vue. Pleine vitesse."], mate_danger: ["Mat sur moi ? Trop tôt !"],
      mate_win: ["Mat. Tu avais un plan : gagner vite. Tu ne l'as pas suivi.", "Mat. Ligne d'arrivée."], mate_lose: ["Mat. Tu as gagné avant que j'accélère. Bien joué."],
      draw: ["Nulle. On a calé tous les deux."], resign_win: ["Tu abandonnes ? Je commençais à peine."],
      reply: ["Parle vite, je passe la seconde."], reply_gg: ["GG. Belle course."], reply_insult: ["Dis ça dans dix coups."], reply_q: ["Pose-la vite, je change de rapport."],
      axel_up: ["Mille Elo. Ça commence.", "Deux mille. Tu sens la différence ?", "Trois mille. Trop tard.", "Trois mille six cents. Vitesse maximale."],
    },
    karma: {
      greet: ["Tu joues bien, je joue bien. Tu gaffes, je gaffe. C'est juste.", "Bienvenue. Ici, tout se paie. Dans les deux sens.", "Je suis ton reflet de niveau. À toi de voir."],
      chat: ["Ce que tu sèmes, je le récolte.", "Je ne fais que te rendre la pareille.", "Un beau coup appelle un beau coup.", "La justice, case par case."],
      open_announce: ["{open}. Tu connais, je connais."], open_end: ["Fin de la théorie. Maintenant, chacun récolte."], open_refused: ["Tu improvises ? J'improviserai aussi."],
      good: ["Je te rends la politesse."], super: ["Tu as bien joué. Moi aussi, du coup."],
      check: ["Échec. Juste retour des choses."], check_received: ["Échec. Je le note."],
      bot_brilliant: ["Brillant pour brillant. C'est la règle."], bot_blunder: ["Gaffe pour gaffe. Je te l'avais dit.", "Tu m'as offert une pièce. Je t'en offre une."], bot_mistake: ["Imprécis, comme toi."],
      h_brilliant: ["Brillant. Prépare-toi, je te le rends."], h_blunder: ["Une gaffe ? Très bien. Je vais en faire une aussi.", "Le karma va s'en souvenir."], h_mistake: ["Noté. Je te le rends au prochain coup."], h_good: ["Bien. Je ferai bien aussi."],
      frustration: ["Tu joues trop bien. Et ça m'oblige à bien jouer."], winning: ["Tu récoltes ce que tu as semé."],
      mate_coming: ["Mat en vue. Tu l'as cherché."], mate_danger: ["Mat sur moi. C'était écrit."],
      mate_win: ["Mat. Le karma ne ment pas.", "Mat. Tu as joué, j'ai rendu."], mate_lose: ["Mat. Tu as mieux joué à la fin. C'est juste."],
      draw: ["Nulle. Équilibre parfait."], resign_win: ["Tu abandonnes. C'est ton choix, je le respecte."],
      reply: ["Ce que tu dis te reviendra."], reply_gg: ["GG. Le karma te salue."], reply_insult: ["Insulte-moi, je jouerai mal. Joue bien, je jouerai bien."], reply_q: ["Pose-toi la question. La réponse, c'est toi."],
      karma_blunder: ["Gaffe pour gaffe.", "Tu m'as donné, je te donne.", "Équilibre rétabli.", "C'est de bonne guerre."],
      karma_best: ["Meilleur coup pour meilleur coup.", "Tu as joué juste, je joue juste.", "Précision pour précision."],
    },
  };
  // enregistrement auprès de la chat box (avatar, nom, style IA) et des répliques ; bot_chat.js et bot_lines.js sont chargés avant
  if (E && E.botChat && E.botChat.bots) Object.entries(BOTS).forEach(([id, b]) => { E.botChat.bots[id] = b; });
  window.ENOS_BOT_LINES = window.ENOS_BOT_LINES || {};
  Object.entries(LINES).forEach(([id, l]) => { window.ENOS_BOT_LINES[id] = l; });
  E.houseBots = { BOTS, LINES, ids: Object.keys(BOTS) };
})();
