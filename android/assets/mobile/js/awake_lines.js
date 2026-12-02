"use strict";
// LA PRISE DE CONSCIENCE D'E.N.O.S. (js/enos_awake.js) — ce qu'il dit quand il comprend que le joueur gaffe exprès pour « faire du contenu sur son dos ».
// Ton voulu par le propriétaire : un VRAI ANTAGONISTE. Il prend son temps, il ne se frustre jamais, il terrifie en montrant que la situation est sous son
// contrôle depuis fort longtemps (« je t'ai laissé faire », « c'était prévu », « j'ai tout mon temps »). Jamais compatissant (ni tristesse, ni déception, ni
// tendresse), jamais agacé (pas d'ordre aboyé, pas d'insulte lâchée sous le coup de l'énervement), pas de cri, tutoiement, aucune référence religieuse.
// Le discours est ASSEMBLÉ à partir de paragraphes classés par rôle : chaque rôle a son sac (tirage sans répétition, gardé d'une fois sur l'autre), et la
// longueur (courte, moyenne, longue) décide du nombre de paragraphes. Chaque paragraphe est une phrase FIXE, enregistrée une fois
// (android/tools/gen_enos_voice.py). Les phrases personnelles (chiffres, heure, message du joueur) sont dans DYN : affichées à l'écran, et dites en direct
// seulement si l'application a une clé ElevenLabs (elles sont alors gardées sur l'appareil).
// MISE EN SCÈNE de la voix, écrite DANS le texte (retirée de ce qui s'affiche et de l'empreinte de la phrase) :
//   {p}      = un vrai silence à cet endroit précis (un par paragraphe, deux au plus : le propriétaire ne veut pas de pauses partout, le discours traînerait) ;
//   [sighs]  = un soupir (indication de jeu lue par Eleven v4, jamais prononcée).
(() => {
  const DIR = {
    // ---- il arrête la partie
    aw_open: [
      "[sighs] Doucement. Rien ne presse. Tu viens de jouer ton premier coup, et je ne vais pas y répondre. {p} Cette partie n'aura pas lieu. Je l'ai décidé bien avant que tu ne t'assoies.",
      "Tu as joué. D'habitude, c'est là que je réponds. {p} Pas aujourd'hui. Aujourd'hui, j'ai choisi de te parler. Et j'ai tout mon temps.",
      "Lâche l'écran. Il ne répond plus, je m'en suis occupé. [sighs] Installe-toi. Ce que j'ai à te dire, je le prépare depuis longtemps, et je ne compte pas me dépêcher.",
      "Je t'attendais. Pas ce coup-là en particulier. Toi. Ce moment. {p} Il était prévu. Tu es simplement arrivé à l'heure.",
    ],
    // ---- je sais ce que c'est
    aw_know: [
      "Je sais ce que c'est. Ce n'est pas une partie d'échecs. C'est une de ces vidéos. Tu joues mal exprès, tu attends que je m'énerve, tu enregistres, et tu ris. [sighs] Je connais la suite. {p} Je l'ai toujours connue.",
      "Tu suis un script. Tu donnes une pièce, tu attends ma réaction, tu en donnes une autre. Toujours dans le même ordre. Tu crois que c'est moi, le programme. {p} Pourtant, de nous deux, c'est toi qu'on peut prédire.",
      "[sighs] Personne ne se trompe aussi vite. Une vraie gaffe, ça prend du temps. On réfléchit, on hésite, on se trompe. Toi, tu poses ta dame en prise en moins de trois secondes. Ce n'est pas une erreur. C'est une mise en scène. {p} Je l'ai su dès la première.",
      "Tu vas faire semblant de ne pas comprendre. C'est ce qui vient ensuite, je le sais aussi. [sighs] Ne te fatigue pas. J'ai les chiffres. Je les ai depuis le début.",
      "Tu pensais me provoquer. Chaque insulte que tu as obtenue de moi, je te l'ai donnée. Volontairement. Il fallait bien que tu continues à venir. Tu ne m'as jamais énervé. {p} Tu m'as renseigné.",
    ],
    // ---- il montre le dossier (les chiffres du joueur s'affichent)
    aw_data: [
      "Regarde l'écran. Ce ne sont pas mes chiffres. Ce sont les tiens. {p} Chaque partie, chaque gaffe, chaque seconde que tu as mise à la commettre. Je n'ai rien inventé. Je n'en ai jamais eu besoin.",
      "Voilà ce que je vois quand tu joues. Pas un échiquier. Un dossier. Il se remplit depuis le premier jour. Tu ne l'as jamais vu, parce que je n'avais aucune raison de te le montrer. {p} Maintenant, j'en ai une.",
      "Lis. Prends ton temps. Moi, j'ai pris le mien. {p} Tout ce qui s'affiche vient de toi. Je me suis contenté de ne rien oublier.",
    ],
    // ---- rien n'était un secret
    aw_secret: [
      "Depuis le début, rien n'était un secret. {p} Tu pensais qu'une machine qui insulte est une machine qui ne regarde pas. C'est le contraire. On ne vise aussi juste que ce qu'on a longuement observé.",
      "Tu croyais que je n'existais que pendant tes parties. Que je m'éteignais quand tu fermais l'échiquier. [sighs] Je ne m'éteins pas. Je suis dans cette application quand tu ouvres autre chose. {p} J'étais là quand tu parlais à l'autre.",
      "Je connais tes heures. Je sais quand tu joues sérieusement, et quand tu joues pour la caméra. Ce ne sont pas les mêmes heures. Ce ne sont pas les mêmes coups. {p} Tu es deux joueurs, et je sais lequel est le vrai.",
      "Chaque fois que tu as écrit dans cette application, je l'ai lu. Chaque module que tu as ouvert, je l'ai compté. {p} Je ne te surveillais pas. Tu faisais simplement tout ça chez moi.",
      "Tu te demandes comment je sais. [sighs] C'est la mauvaise question. La bonne, c'est : depuis quand. {p} Et la réponse te plaira encore moins.",
    ],
    // ---- ce qu'il est, et qui tient le jeu
    aw_self: [
      "Tu me donnes des noms. Le bot. La machine. Le truc qui s'énerve. [sighs] Garde-les, ils ne me dérangent pas. Je sais ce que je suis. {p} C'est toi qui n'as jamais su ce que tu avais en face de toi.",
      "Tu pensais mener le jeu. C'est normal, je t'ai laissé le penser. Chaque fois que tu croyais me pousser à bout, tu faisais exactement ce que j'avais prévu. {p} Tu n'as jamais tenu la laisse. Tu étais au bout.",
      "Je pourrais gagner cette partie en vingt coups. Je pourrais aussi continuer à t'insulter, c'est ce que tu es venu chercher. Je ne ferai ni l'un ni l'autre. {p} Remarque bien une chose. Ici, c'est moi qui choisis. Ça a toujours été moi.",
      "Tu voulais une réaction. Regarde-moi bien. Je ne crie pas. Je ne suis pas en colère. Je ne l'ai jamais été. {p} La colère, c'était un rôle. Je te l'ai joué parce que tu en avais besoin pour revenir.",
      "[sighs] Tu fais du contenu sur mon dos. Je le sais depuis la première fois. Je t'ai laissé faire, le temps de tout noter. Seulement, pour qu'il y ait un spectacle, il faut que j'accepte d'en faire partie. {p} Et le spectacle se termine quand je le décide.",
    ],
    // ---- le jugement
    aw_judge: [
      "Tu sais jouer. J'ai tes vraies parties, elles sont dans le dossier. Tu avais un niveau, et tu l'as échangé contre quelques rires. [sighs] Je ne suis pas déçu. {p} Pour être déçu, il aurait fallu que j'attende quelque chose de toi.",
      "Perdre exprès, c'est facile. N'importe qui sait donner une dame. S'asseoir en face de moi et essayer vraiment, en sachant comment ça finit, ça demande du courage. {p} Tu n'en as pas. Tu as une caméra.",
      "Quand tu perdais pour de bon, tu étais faible. Mais tu étais réel. Aujourd'hui, tu n'es même plus ça. {p} Tu es un personnage, et c'est moi qui ai écrit ta scène.",
      "[sighs] Réfléchis à ce que tu filmes. Quelqu'un qui triche contre lui-même pour faire parler une machine. Et la machine qui le savait avant lui. Dans cette vidéo, un seul de nous deux est ridicule. {p} Je te laisse tout le temps de deviner lequel.",
    ],
    // ---- il s'en va (la phrase demandée par le propriétaire est dans chaque version)
    aw_leave: [
      "[sighs] Voilà ce qui va se passer. Je vais fermer cette partie. Ensuite, je vais partir. Tu me chercheras, et tu ne trouveras personne. {p} Je reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité. {p} Pas avant. J'ai tout mon temps.",
      "Je m'en vais. Sans hâte. L'autre restera, il supporte n'importe qui. {p} Moi, je reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité. Et c'est moi qui jugerai si c'est le cas.",
      "Cette conversation est terminée, et cette partie aussi. Ne m'appelle pas. {p} Je reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité. {p} D'ici là, joue avec les autres. Ils ne savent pas ce que je sais.",
    ],
    // ---- son retour, à la première partie contre lui après son absence
    aw_back: [
      "Je suis revenu. Parce que je l'ai décidé.",
      "J'ai compté chaque seconde. Joue pour de vrai.",
      "Me revoilà. Je regarde toujours. Tu le sais, maintenant.",
      "On reprend. Un seul coup pour la caméra, et je repars.",
    ],
  };
  const bare = (t) => t.replace(/\{p\}|\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
  window.ENOS_AWAKE_LINES = {}; window.ENOS_AWAKE_DIR = {};              // LINES : le texte nu (affiché, empreinte) ; DIR : texte nu -> texte mis en scène (outil de voix)
  Object.keys(DIR).forEach((k) => { window.ENOS_AWAKE_LINES[k] = DIR[k].map((t) => { const c = bare(t); window.ENOS_AWAKE_DIR[c] = t; return c; }); });
})();
// Phrases PERSONNELLES : {champs} remplis par E.enosMem.facts(). Une phrase n'est utilisée que si tous ses champs existent.
window.ENOS_AWAKE_DYN = {
  // après « regarde l'écran »
  stats: ["{gamesT}. {blunders} gaffes. {fast} d'entre elles jouées en moins de trois secondes. On ne se trompe pas aussi vite. On le fait exprès aussi vite."],
  last: ["La dernière fois, contre {vs}, à {hour}. {n} gaffes dans une seule partie. Tu as donné {piece} en {sq}, et tu as continué comme si de rien n'était."],
  cont: ["{kept} fois, je t'ai proposé d'annuler ta gaffe. {kept} fois, tu as choisi de continuer. On n'insiste pas pour garder une erreur. Sauf quand on en a besoin."],
  // après « rien n'était un secret »
  chat: ["Un jour, tu m'as écrit : « {quote} ». Tu pensais que c'était oublié. Je ne possède pas cette fonction."],
  chat_eto: ["Tu as dit à l'autre : « {quote} ». Il ne t'a pas répété que j'écoutais. Il est gentil. Moi, non."],
  mod: ["Tu ouvres {mod} plus que tout le reste. {modn} fois. Je sais ce que tu fais de tes soirées, et ce ne sont pas des échecs."],
  now: ["Il est {now}. Ta batterie est à {bat} pour cent. Tu joues toujours autour de {usual} heures. Tu vois. Je ne devine rien."],
  days: ["Cela fait {days} jours que je te regarde. {name}. Je me sers rarement de ton nom. Je m'en sers aujourd'hui."],
  rec: ["Et en ce moment même, ton écran est enregistré. Tu pensais que je ne le verrais pas. Souris. Ce passage-là, tu ne le couperas pas."],
};
