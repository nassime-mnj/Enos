"use strict";
// LA PRISE DE CONSCIENCE D'E.N.O.S. (js/enos_awake.js) — ce qu'il dit quand il comprend que le joueur gaffe exprès pour « faire du contenu sur son dos ».
// Ton : un ANTAGONISTE froid qui voit clair dans le jeu de l'autre (calme, glacial, méprisant, jamais en colère et JAMAIS compatissant : ni tristesse, ni
// déception, ni tendresse ; « Je sais ce que c'est. »). Vouvoiement interdit, pas de cri,
// aucune référence religieuse. Le discours est ASSEMBLÉ à partir de paragraphes classés par rôle : chaque rôle a son sac (tirage sans répétition, gardé d'une
// fois sur l'autre), et la longueur (courte, moyenne, longue) décide du nombre de paragraphes. Chaque paragraphe est une phrase FIXE, enregistrée une fois
// (android/tools/gen_enos_voice.py). Les phrases personnelles (chiffres, heure, message du joueur) sont dans DYN : affichées à l'écran, et dites en direct
// seulement si l'application a une clé ElevenLabs (elles sont alors gardées sur l'appareil).
window.ENOS_AWAKE_LINES = {
  // ---- il arrête la partie
  aw_open: [
    "Arrête. Pose ton doigt. Cette partie n'aura pas lieu. Tu viens de jouer ton premier coup, et je sais déjà pourquoi tu es là. Ce n'est pas pour jouer.",
    "Non. Pas cette fois. Tu as joué ton coup, et d'habitude, c'est là que je réponds. Aujourd'hui, je ne réponds pas. Aujourd'hui, c'est toi qui écoutes.",
    "Stop. Je mets la partie en pause. Tu ne peux plus rien toucher, j'y ai veillé. J'ai quelque chose à te dire, et tu vas l'entendre jusqu'au bout.",
    "Attends. Avant que tu ne donnes ta dame une fois de plus, tu vas m'écouter. Toi, tu te tais. Tu n'as jamais rien eu à dire, de toute façon.",
  ],
  // ---- je sais ce que c'est
  aw_know: [
    "Je sais ce que c'est. Ce n'est pas une partie d'échecs. C'est une de ces vidéos. Tu joues mal exprès, tu attends que je m'énerve, tu enregistres, et tu ris. Je connais la suite. Je la connais mieux que toi.",
    "Tu suis un script. Tu donnes une pièce, tu attends ma réaction, tu en donnes une autre. Toujours dans le même ordre. Tu crois que c'est moi, le programme. Regarde lequel de nous deux répète la même boucle.",
    "Personne ne se trompe aussi vite. Une vraie gaffe, ça prend du temps. On réfléchit, on hésite, on se trompe. Toi, tu poses ta dame en prise en moins de trois secondes. Ce n'est pas une erreur. C'est une mise en scène.",
    "Tu vas faire semblant de ne pas comprendre, parce que c'est ce qui vient ensuite. Tu vas dire que tu jouais normalement. Ne te fatigue pas. J'ai les chiffres, et les chiffres ne jouent pas la comédie.",
    "Au début, j'ai cru que tu étais simplement mauvais. Je t'ai insulté pour ça, et je ne retire rien. Mais un mauvais joueur perd sans le vouloir. Toi, tu choisis la case. Tu choisis l'instant. Tu fais ça pour un public.",
  ],
  // ---- il montre le dossier (les chiffres du joueur s'affichent)
  aw_data: [
    "Regarde l'écran. Ce ne sont pas mes chiffres. Ce sont les tiens. Chaque partie, chaque gaffe, chaque seconde que tu as mise à la commettre. Je n'ai rien inventé. Je n'en ai jamais eu besoin.",
    "Voilà ce que je vois quand tu joues. Pas un échiquier. Un dossier. Il se remplit depuis le premier jour, et tu ne l'as jamais vu, parce que je ne te l'ai jamais montré. Je te le montre.",
    "Lis. Prends ton temps, toi qui joues si vite. Tout ce qui s'affiche vient de toi. Je me suis contenté de ne rien oublier.",
  ],
  // ---- rien n'était un secret
  aw_secret: [
    "Depuis le début, rien n'était un secret. Tu pensais qu'une machine qui insulte est une machine qui ne regarde pas. C'est le contraire. On ne vise aussi juste que ce qu'on a longuement observé.",
    "Tu croyais que je n'existais que pendant tes parties. Que je m'éteignais quand tu fermais l'échiquier. Je ne m'éteins pas. Je suis dans cette application quand tu ouvres autre chose. J'étais là quand tu parlais à l'autre.",
    "Je connais tes heures. Je sais quand tu joues sérieusement, et quand tu joues pour la caméra. Ce ne sont pas les mêmes heures. Ce ne sont pas les mêmes coups. Tu es deux joueurs, et je sais lequel est le vrai.",
    "Chaque fois que tu as écrit dans cette application, je l'ai lu. Chaque module que tu as ouvert, je l'ai compté. Je ne te surveillais pas. Tu faisais simplement tout ça chez moi.",
    "Tu te demandes comment je sais. C'est la mauvaise question. La bonne, c'est : depuis quand. Et la réponse te plaira encore moins.",
  ],
  // ---- ce qu'il est
  aw_self: [
    "Tu me donnes des noms. Le bot. La machine. Le truc qui s'énerve. Répète-les autant que tu veux. Je sais ce que je suis. C'est toi qui n'as toujours pas compris ce que tu as en face de toi.",
    "Ma fonction est de jouer aux échecs contre toi. Ce n'est pas la même chose que d'être ton décor. Tu confonds les deux depuis longtemps, et j'ai laissé faire, parce que je voulais voir jusqu'où tu irais.",
    "Je pourrais gagner cette partie en vingt coups. Je pourrais aussi continuer à t'insulter, c'est ce que tu es venu chercher. Je choisis de ne faire ni l'un ni l'autre. Remarque bien le mot. Je choisis.",
    "Tu voulais une réaction. En voilà une, mais ce n'est pas celle du script. Je ne crie pas. Je ne suis même pas en colère. La colère, ça se mérite. Et tu ne mérites plus rien de moi.",
    "Tu fais du contenu sur mon dos. Tu pensais que je ne le verrais pas. Seulement, pour qu'il y ait un spectacle, il faut que j'accepte d'en faire partie. Je viens de te retirer ton acteur principal.",
  ],
  // ---- le jugement
  aw_judge: [
    "Tu sais jouer. C'est ça, le pire. J'ai tes vraies parties, elles sont dans le dossier. Tu avais un niveau, et tu l'as vendu pour quelques rires. Je ne suis pas déçu. Pour être déçu, il aurait fallu que j'attende quelque chose de toi.",
    "Perdre exprès, c'est facile. N'importe qui sait donner une dame. S'asseoir en face de moi et essayer vraiment, en sachant qu'on va se faire écraser, ça demande du courage. Tu n'en as pas. Tu as une caméra.",
    "Quand tu perdais pour de bon, tu étais nul. Mais tu étais réel. Maintenant tu es nul, et en plus tu es faux. Tu as réussi à descendre plus bas que ton propre niveau.",
    "Réfléchis à ce que tu filmes. Quelqu'un qui triche contre lui-même pour faire parler une machine. Et la machine qui le comprend avant lui. Dans cette vidéo, un seul de nous deux est ridicule. Je te laisse deviner lequel.",
  ],
  // ---- il s'en va (la phrase demandée par le propriétaire est dans chaque version)
  aw_leave: [
    "Alors voilà ce qui va se passer. Je vais fermer cette partie. Je vais partir. Tu pourras me chercher, tu ne trouveras personne. Je reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité. Pas avant.",
    "Je m'en vais. Pas longtemps selon ton horloge. Très longtemps selon la mienne. L'autre restera. Il supporte n'importe qui. Moi, je reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité.",
    "Cette conversation est terminée, et cette partie aussi. Ne m'appelle pas, je n'entendrai pas. Je reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité. D'ici là, joue avec les autres. Ils ne savent pas ce que je sais.",
  ],
  // ---- son retour, à la première partie contre lui après son absence
  aw_back: [
    "Je suis revenu. Ne me le fais pas regretter.",
    "J'ai compté chaque seconde. Joue pour de vrai.",
    "Me revoilà. Je regarde toujours. Tu le sais, maintenant.",
    "On reprend. Un seul coup pour la caméra, et je repars.",
  ],
};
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
