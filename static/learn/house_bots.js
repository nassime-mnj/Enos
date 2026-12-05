"use strict";
// ANCIENS BOTS MAISON (1.147, brouillon) : chacun a une règle qui modifie la partie. Décision du propriétaire : ils sortent du roster principal (qui ne modifie plus les règles,
// voir js/persona_engine.js) ; A.X.E.L., M.I.R.A. et K.A.R.M.A. sont supprimés, V.O.I.D. et T.I.K. restent visibles dans le LABORATOIRE des Défis en attendant
// un éventuel déplacement dans les variantes. Règles appliquées dans js/m_defis.js.
//  V.O.I.D.   (2000) brouillard de guerre : ses pièces sont invisibles, sauf celles que tes pièces peuvent prendre, son roi, la dernière qu'il a bougée et celles qui te mettent en échec.
//  T.I.K.     (1900) 10 secondes par coup : si ton temps tombe, T.I.K. joue TON coup à ta place (au hasard).
// Illustrations provisoires : img/bots/<id>.png. Répliques : texte seul. Test : android/tests/t_house_bots.py.
(() => {
  const E = window.ENOS;
  const BOTS = {
    void: { name: "V.O.I.D.", title: "MI", ph: ["VO", "#7a5cff"], img: "img/bots/void.png", style: "Tu es V.O.I.D., un bot d'échecs qui joue dans le brouillard : ses pièces sont invisibles pour l'adversaire. Tu parles bas, en phrases courtes et inquiétantes, en français, avec humour." },
    tik: { name: "T.I.K.", title: "", ph: ["TK", "#ffb020"], img: "img/bots/tik.png", style: "Tu es T.I.K., un bot d'échecs impatient : l'adversaire n'a que 10 secondes par coup. Tu comptes, tu presses, tu es survolté, phrases très courtes en français." },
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
  };
  // enregistrement auprès de la chat box (avatar, nom, style IA) et des répliques ; bot_chat.js et bot_lines.js sont chargés avant
  if (E && E.botChat && E.botChat.bots) Object.entries(BOTS).forEach(([id, b]) => { E.botChat.bots[id] = b; });
  window.ENOS_BOT_LINES = window.ENOS_BOT_LINES || {};
  Object.entries(LINES).forEach(([id, l]) => { window.ENOS_BOT_LINES[id] = l; });
  E.houseBots = { BOTS, LINES, ids: Object.keys(BOTS) };
})();
