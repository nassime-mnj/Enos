"use strict";
// RÉPERTOIRE DU BOT « VINYMO & NASKO » (3320 Elo, voix clonées de Vinymo = Leo et de Nasko, ElevenLabs v4) — moteur : js/duo.js
// Ils réfléchissent À VOIX HAUTE à deux : l'un PROPOSE un coup (souvent une gaffe, parfois un bon coup), l'autre le REPREND (« bah non, regarde : si tu joues
// cavalier c4, il bouge son cavalier, échec à la découverte, et tu perds ton cavalier ; moi je te conseillerais plutôt fou c2, on développe et on avance »).
// Les rôles s'inversent toutes les 2, 3 ou 4 discussions.
// Chaque phrase est ASSEMBLÉE à partir de morceaux enregistrés (un fichier par morceau et par voix) : ouverture + coup + argument, explication tactique avec la
// bonne pièce, conseil + coup + raison. Les morceaux de rôle sont enregistrés par LES DEUX voix ; les scènes (accueil, réactions, bavardages) ont un orateur fixe.
// Règles d'écriture : le parler de Leo et Nasko (« en vrai », « genre », « tema », « chef », « frérot », « le poto », « dinguerie », « costaud », « bâcher »,
// « gratos ») ; chaque explication doit être VRAIE pour la position (js/duo.js choisit le morceau d'après la vraie réfutation du moteur) ; pas de chiffre écrit
// en dehors des cases (les nombres se disent en toutes lettres) ; aucune répétition : beaucoup de variantes par morceau, tirées sans remise (js/duo.js).
// Après tout changement : `python android/tools/gen_duo_voice.py --dry`, puis sans --dry (avec l'accord du propriétaire), puis android/tests/t_duo.py.
window.ENOS_DUO_LINES = (() => {
  const VOICES = { leo: "ODhYUDyhQDQoANe4ZqDm", nasko: "KpripX4IWJObWFgOdTk4" };        // ElevenLabs (clones instantanés), modèle eleven_v4
  const NAME = { leo: "Vinymo", nasko: "Nasko" };
  // façon de s'adresser à l'autre : {bro} devient, selon la voix qui parle, l'un de ces mots (choisi par position du texte : varié mais fixe)
  const BRO = { leo: ["chef", "frère", "Nasko"], nasko: ["frérot", "gros", "mon gars", "Leo"] };
  // pièces : nom, genre (m/f)
  const P = { p: ["pion", "m"], n: ["cavalier", "m"], b: ["fou", "m"], r: ["tour", "f"], q: ["dame", "f"], k: ["roi", "m"] };

  // ---------------------------------------------------------------- MORCEAUX DE RÔLE (enregistrés par les deux voix)
  const ROLE = {
    // ---- celui qui PROPOSE : ouverture… [coup]… argument
    p_open: ["Attends, attends…", "En vrai…", "Hmm… je sais pas, mais…", "J'ai une idée, écoute.", "Bon, {bro}, écoute-moi.", "Ok, là je vois un truc.", "Genre… t'sais quoi ?",
      "Je réfléchis, je réfléchis…", "{bro}, regarde ça.", "Moi je dis…", "Attends, je sens un coup.", "Ok, j'ai trouvé, je crois.", "Euh… en vrai de vrai…", "Laisse-moi cuisiner deux secondes.",
      "J'ai un truc de génie.", "Écoute, fais-moi confiance.", "Je vais te dire un truc, {bro}.", "Bon. J'ai réfléchi.", "Regarde bien ce que je vois.", "Alors là… j'ai un plan."],
    p_pitch: ["ça me semble pas mal, non ?", "c'est propre, non ?", "je le sens bien, celui-là.", "on le joue ?", "ça passe crème, non ?", "ça a l'air solide.", "ça développe, ça fait le taf.",
      "c'est chaud, non ?", "je vois pas le problème.", "ça met la pression, non ?", "propre et simple, non ?", "ça lui fait mal, ça, non ?", "avoue, c'est fort.", "c'est le coup, je te jure.",
      "ça a l'air costaud.", "je suis sûr que ça marche.", "t'en penses quoi ?", "ça me paraît évident.", "franchement, ça se joue.", "je le sens trop."],
    // ---- celui qui REPREND une gaffe : refus… si tu joues [coup], [ce qui se passe]… moi je jouerais [coup], [pourquoi]
    r_no: ["Bah non, regarde.", "Non non non, attends.", "Surtout pas, {bro}.", "T'es fou, tema.", "Ah non, {bro}, regarde bien.", "Hop hop hop, stop.", "Mais non, malheureux.",
      "Attends, t'as pas vu un truc.", "Oula, non.", "Non, réfléchis deux secondes.", "Pas ça, pas ça.", "{bro}, non.", "Oh là, doucement.", "Pas du tout, regarde.", "Non, c'est un piège, ça.",
      "Arrête, tu vas nous faire perdre.", "Ah non, pas celui-là.", "Wesh, non, tema.", "Non, non. Écoute-moi.", "Calme-toi, regarde bien."],
    r_if: ["Si tu joues", "Tu mets", "Si tu fais", "Tu joues", "Si on joue", "Imagine, tu joues", "Tu poses"],
    r_counter: ["Moi ce que je te conseillerais, c'est plutôt", "Joue plutôt", "Moi je mettrais", "Le coup, c'est", "Fais plutôt", "Moi je joue direct", "Tranquille, on fait",
      "Non, le bon coup, c'est", "Écoute-moi, on joue", "Plus simple :", "Regarde, on met", "Le move, c'est", "On fait plutôt", "Garde ça pour plus tard, on joue", "Moi, je vois plutôt",
      "Ce qu'il faut, c'est"],
    // ---- ce que fait l'adversaire après la gaffe (le moteur choisit le bon morceau d'après sa vraie réfutation)
    t_mate1: ["il te met mat direct.", "c'est mat en un, direct.", "il a mat, là, tout de suite.", "derrière, c'est mat. Terminé.", "et là, il te met mat. Fin de la partie."],
    t_mateN: ["il a un mat forcé derrière.", "il a une attaque de mat, on est morts.", "il enchaîne, et c'est mat.", "c'est mat en quelques coups, {bro}."],
    t_check: ["il te met échec,", "il fait échec,", "échec, t'es obligé de bouger le roi,", "il te sort un échec,"],
    t_reply: ["il répond", "derrière, il joue", "il fait direct", "lui, il joue", "il te sort"],
    c_exch: ["et tu perds la qualité.", "et tu lâches la qualité.", "et la qualité part, gratos."],
    // ---- le coup conseillé : pourquoi (d'après le coup)
    rs_dev: ["on développe nos pièces et on avance.", "on sort les pièces, tranquille.", "on développe, et après on attaque.", "une pièce de plus en jeu, c'est propre.", "on finit le développement, propre."],
    rs_castle: ["on met le roi à l'abri.", "le roi au chaud, et on joue.", "on roque, sécurité d'abord."],
    rs_capture: ["on prend, c'est gratuit.", "on mange, merci.", "on récupère du matériel.", "on prend, et c'est tout bénéf."],
    rs_check: ["on le met en échec, il est obligé de répondre.", "échec, il est en galère.", "on le force, il a pas le choix."],
    rs_center: ["on prend le centre.", "on contrôle le centre, propre.", "on s'installe au milieu."],
    rs_space: ["on prend de l'espace.", "on avance le pion, tranquille.", "on gratte de la place."],
    rs_attack: ["on met la pression sur son roi.", "on vise son roi, il va sentir.", "on attaque, direct."],
    rs_safe: ["on protège tout, et on avance.", "on consolide, rien de risqué.", "on reste solide, on le laisse venir."],
    rs_trade: ["on échange et on simplifie.", "on échange, ça nous arrange.", "on simplifie, on est mieux."],
    rs_active: ["on active la pièce.", "on met la pièce sur une bonne case.", "la pièce est mieux là, crois-moi."],
    rs_gen: ["c'est plus propre.", "c'est plus solide, crois-moi.", "ça garde tout sous contrôle.", "c'est le coup le plus clean.", "c'est ça, le vrai coup."],
    rs_mate: ["et c'est mat.", "et c'est fini, mat.", "et il peut plus rien faire.", "et là, c'est mat, {bro}."],
    rs_promo: ["et on fait dame.", "et le pion devient dame."],
    // ---- celui qui avait proposé la gaffe : il s'incline
    p_concede: ["Ah ouais, bien vu, {bro}.", "Ah ouais, j'avais pas vu. Vas-y.", "{bro}, t'es trop chaud.", "Ok ok, t'as raison.", "J'allais nous faire perdre, là.", "[laughs] Bon, oublie ce que j'ai dit.",
      "Ah, la honte. Joue ton coup.", "Ouais ouais, c'est mieux.", "T'as sauvé la partie, là.", "Validé, validé.", "Ah ouais… le piège.", "Heureusement que t'es là.", "Je retire tout ce que j'ai dit.",
      "Bon… vas-y, t'es le boss.", "J'étais à deux doigts.", "Ok, je me tais.", "Ah ouais, ça aurait été une catastrophe.", "[sighs] Bon, d'accord."],
    // ---- un BON coup proposé, l'autre trouve mieux (ou brillant) : « ouais c'est bien, mais tema ce coup »
    r_yesbut: ["Ouais, c'est bien, mais tema ce coup :", "Pas mal, mais j'ai mieux :", "C'est pas faux, mais regarde :", "Ça passe, mais y a plus fort :", "Ouais, mais attends, attends :",
      "Bien vu, mais là, regarde plutôt :", "C'est correct, mais j'ai un truc de ouf :", "Ouais, propre. Mais tema :", "C'est jouable, mais regarde ça :", "T'es pas loin, mais :",
      "Pas bête. Mais il y a mieux :", "Ouais, mais on peut faire plus sale :", "C'est bien, mais tu vas aimer celui-là :", "Oui, mais écoute :", "C'est bien, mais on peut faire mieux :"],
    rb_brill: ["[excited] c'est un sacrifice, {bro}. Brillant.", "on lâche la pièce, et il est mort.", "on sacrifie, et c'est une dinguerie.", "il prend, il perd. Il prend pas, il perd aussi.",
      "le sacrifice, et ça explose.", "c'est brillant, ça, je te jure.", "on donne la pièce, et il comprend rien."],
    rb_check: ["échec, et là il est en galère.", "échec, et il souffre.", "échec, il a plus le choix."],
    rb_gen: ["c'est encore plus fort.", "ça met beaucoup plus de pression.", "là, il est vraiment gêné.", "c'est le coup le plus précis.", "plus propre, plus fort."],
    p_wow: ["Ohh, la dinguerie !", "Mais t'es un monstre !", "C'est une dinguerie, {bro} !", "[laughs] T'es malade !", "Ah ouais, ça c'est sale !", "Brillant, brillant !",
      "Je l'avais pas vu, celui-là !", "{bro}, t'es trop fort.", "Il va jamais s'en remettre.", "Ça, c'est le move de l'année."],
    p_nice: ["Ah ouais, joli.", "Ok, c'est plus fort, vas-y.", "Bien vu, joue-le.", "Ouais, c'est encore mieux.", "Propre, propre.", "Ah, je l'avais pas, celui-là.", "T'es chaud aujourd'hui.", "Ok, joue ça."],
    // ---- tout le monde est d'accord
    r_agree: ["Ouais, vas-y, joue-le.", "Validé, c'est le coup.", "Carrément, joue.", "Ouais, je vois rien de mieux.", "Propre. Envoie.", "Exactement ce que je voulais jouer.", "Vas-y, fonce.",
      "Ouais, c'est clean.", "D'accord avec toi.", "On est d'accord, on joue ça."],
  };

  // ---------------------------------------------------------------- MORCEAUX AVEC UNE PIÈCE (une version par pièce et par voix)
  // {P} nom de la pièce · {ton} ton/ta · {son} son/sa · {le} le/la · {il} il/elle · {e} accord féminin
  const PIECED = {
    t_disc: { on: "pnbrqk", t: ["il bouge {son} {P}, échec à la découverte,", "il déplace {son} {P}, et là, échec à la découverte,"] },
    t_fork: { on: "pnbrqk", t: ["il fait une fourchette avec {son} {P},", "{son} {P} attaque deux pièces en même temps,"] },
    t_hang: { on: "nbrq", t: ["{ton} {P}, {il} est en l'air, il {le} prend gratos.", "il te mange {ton} {P} gratuitement.", "{ton} {P} est plus défendu{e}, il {le} prend."] },
    t_pin: { on: "nbrq", t: ["il te cloue {ton} {P},", "{ton} {P} se fait clouer,"] },
    t_pawn: { on: "nbrq", t: ["il pousse le pion, {ton} {P} est attaqué{e},", "il avance un pion sur {ton} {P},"] },
    c_lose: { on: "nbrq", t: ["et tu perds {ton} {P}.", "et {ton} {P}, {il} saute.", "et adieu {ton} {P}.", "et il récupère {ton} {P}."] },
    rs_win: { on: "pnbrq", t: ["et on gagne {son} {P}.", "et {son} {P} tombe."] },
  };
  const PAWN_LOSE = ["et tu perds un pion.", "et un pion qui saute, gratos.", "et il te gratte un pion.", "et ça te coûte un pion."];

  // ---------------------------------------------------------------- SCÈNES (orateur fixe) : [[voix, morceau, morceau…], …] ; "{mv}" = le coup que l'adversaire vient de jouer
  const SCENES = {
    greet: [
      [["leo", "Yo ! C'est Vinymo."], ["nasko", "Et Nasko. On joue à deux contre toi. Bonne chance."]],
      [["nasko", "Bienvenue chez nous."], ["leo", "Ici, on réfléchit à voix haute. Profite, t'entends tout."]],
      [["leo", "Chef, on a de la visite."], ["nasko", "Parfait. On va être gentils… au début."]],
      [["nasko", "Tu sais qu'on est deux, hein ?"], ["leo", "Deux cerveaux, un seul plateau."]],
      [["leo", "Ok, on est concentrés ?"], ["nasko", "Concentrés. Allez, bonne partie."]],
      [["nasko", "Leo, on fait une partie sérieuse, cette fois."], ["leo", "Toujours sérieux, chef. Toujours."]],
      [["leo", "Tu nous as choisis, nous ? Courageux."], ["nasko", "Trois mille trois cents, à deux. Tu vas apprendre des trucs."]],
    ],
    h_blunder: [
      [["leo", "Attends… il a joué", "{mv}"], ["nasko", "Ouais. C'est une gaffe. On remercie."]],
      [["nasko", "Frérot, regarde ce qu'il vient de faire."], ["leo", "Je vois, je vois. On va manger."]],
      [["leo", "Oh, le cadeau !"], ["nasko", "On dit merci, et on prend."]],
      [["nasko", "Il vient de jouer", "{mv}"], ["leo", "[laughs] Il a rien vu."]],
      [["leo", "Chef, il nous offre la partie."], ["nasko", "On accepte. Poliment."]],
      [["nasko", "Oh non… il a pas fait ça."], ["leo", "Si. Il l'a fait."]],
      [["leo", "C'est un piège, ou il a vraiment gaffé ?"], ["nasko", "Il a gaffé. Fais-moi confiance."]],
      [["nasko", "Regarde son coup. Regarde-le bien."], ["leo", "[laughs] La dinguerie. Merci, merci."]],
    ],
    h_mistake: [
      [["leo", "Hmm. C'est pas le meilleur, ça."], ["nasko", "Non. On va en profiter, tranquille."]],
      [["nasko", "Il a joué", "{mv}"], ["leo", "Pas fou. On a une ouverture."]],
      [["leo", "Il hésite, là. Je le sens."], ["nasko", "Moi aussi. On appuie."]],
      [["nasko", "Petite imprécision de sa part."], ["leo", "On note, chef. On note."]],
    ],
    h_brilliant: [
      [["leo", "Oh. Il a trouvé", "{mv}"], ["nasko", "Respect. Mais on a pas dit notre dernier mot."]],
      [["nasko", "Wesh, c'est fort, ça."], ["leo", "Trop fort. On se réveille, chef."]],
      [["leo", "Il a vu un truc qu'on avait pas vu."], ["nasko", "Ça arrive. Une fois."]],
      [["nasko", "Attends… c'est brillant, son coup."], ["leo", "Ouais. On a un vrai joueur en face."]],
      [["leo", "Joli. Vraiment joli."], ["nasko", "Bon. Maintenant on joue sérieux."]],
    ],
    h_good: [
      [["nasko", "Propre, son coup."], ["leo", "Ouais, il joue bien. Faut faire gaffe."]],
      [["leo", "Il a joué", "{mv}"], ["nasko", "Solide. Il connaît."]],
      [["nasko", "Il nous lâche rien, lui."], ["leo", "C'est ça qu'on aime."]],
      [["leo", "Bien joué, l'adversaire."], ["nasko", "Me félicite pas les autres, Leo."]],
    ],
    check_received: [
      [["leo", "Échec ? Tranquille."], ["nasko", "On bouge le roi, et on continue."]],
      [["nasko", "Il nous met échec, frérot."], ["leo", "Ça va, ça va. Rien de grave."]],
      [["leo", "Échec, chef."], ["nasko", "Je sais. Respire."]],
    ],
    bot_brilliant: [
      [["nasko", "Ça, c'est un coup brillant."], ["leo", "On est des génies, chef."]],
      [["leo", "Brillant ! T'as vu ça ?"], ["nasko", "J'ai vu. C'est nous, ça."]],
      [["nasko", "Avoue, il s'y attendait pas."], ["leo", "Personne s'y attendait."]],
    ],
    bot_blunder: [
      [["leo", "Attends… on a gaffé, là ?"], ["nasko", "Un peu. Chut. On fait comme si de rien n'était."]],
      [["nasko", "Bon. C'était pas notre meilleur coup."], ["leo", "C'est toi qui l'as proposé."]],
    ],
    mate_coming: [
      [["leo", "Chef… je crois que c'est mat."], ["nasko", "C'est mat. Fais-le proprement."]],
      [["nasko", "Frérot, on a un mat forcé."], ["leo", "Je le vois. Il peut plus rien faire."]],
      [["leo", "Regarde ça. Mat en quelques coups."], ["nasko", "Doucement. Sans trembler."]],
    ],
    mate_danger: [
      [["nasko", "Frérot… on est en danger, là."], ["leo", "Je vois. Je vois très bien."]],
      [["leo", "Chef, il a un mat, non ?"], ["nasko", "Ouais. On a merdé quelque part."]],
      [["nasko", "C'est chaud. C'est très chaud."], ["leo", "On se bat jusqu'au bout."]],
    ],
    mate_win: [
      [["leo", "Échec et mat !"], ["nasko", "GG. Tu nous as fait transpirer."]],
      [["nasko", "Et c'est mat."], ["leo", "Vinymo et Nasko. Retiens les noms."]],
      [["leo", "Mat. Bonne partie, franchement."], ["nasko", "Reviens quand tu veux. On sera là."]],
    ],
    mate_lose: [
      [["nasko", "Bon… il nous a eus."], ["leo", "GG. On reviendra plus forts."]],
      [["leo", "Mat ? Sérieux ?"], ["nasko", "Sérieux. Respect, bien joué."]],
      [["nasko", "On a perdu. À deux."], ["leo", "On en parle à personne, chef."]],
    ],
    draw: [
      [["leo", "Nulle. Personne gagne."], ["nasko", "On prend le demi-point, et on s'en va."]],
      [["nasko", "Partie nulle, frérot."], ["leo", "Ça me va. Pour cette fois."]],
    ],
    resign_win: [
      [["nasko", "Il abandonne ? Respect."], ["leo", "Bonne partie quand même."]],
      [["leo", "Il a lâché, chef."], ["nasko", "Normal. On était trop chauds."]],
    ],
    frustration: [
      [["leo", "Chef, ça sent pas bon."], ["nasko", "Calme. On se concentre, et on se bat."]],
      [["nasko", "Frérot, on est moins bien, là."], ["leo", "Je sais. On va trouver un truc."]],
      [["leo", "On est en train de perdre, non ?"], ["nasko", "Pas encore. Pas encore."]],
    ],
    winning: [
      [["nasko", "On est bien, là."], ["leo", "Très bien, même. On termine proprement."]],
      [["leo", "Chef, on gagne, non ?"], ["nasko", "On gagne. Mais on reste concentrés."]],
      [["nasko", "Avoue, on est forts."], ["leo", "On est trop forts. Mais chut."]],
    ],
    // bavardages, sans rapport avec le coup (pendant qu'ils réfléchissent)
    banter: [
      [["leo", "Chef, t'as mangé quoi ce midi ?"], ["nasko", "Concentre-toi, frérot. On est en pleine partie."]],
      [["nasko", "Gros, si on gagne celle-là, je t'offre un kebab."], ["leo", "Je note, hein. Je note."]],
      [["leo", "En vrai, ça me rappelle Montpellier."], ["nasko", "Pieds nus sur le terrain ? [laughs] Concentre-toi."]],
      [["nasko", "Le poto Claude, il nous aurait déjà trouvé le coup."], ["leo", "Ouais, mais nous, on a le style."]],
      [["leo", "Je me sens comme Luffy, là."], ["nasko", "Ça veut rien dire, mais je valide."]],
      [["nasko", "Frérot, on est à combien d'Elo, nous ?"], ["leo", "Trois mille trois cent vingt, chef. Des monstres."]],
      [["leo", "T'as vu son dernier coup ? Il nous respecte pas."], ["nasko", "On va lui apprendre le respect."]],
      [["nasko", "Je sais pas toi, mais moi, je suis mort de fatigue."], ["leo", "Encore une partie, et au lit."]],
      [["leo", "Si on perd, c'est ta faute, hein."], ["nasko", "Et si on gagne, c'est grâce à moi. Logique."]],
      [["nasko", "Mon gars, on est trop chauds, ce soir."], ["leo", "On a jamais été aussi chauds."]],
      [["leo", "Attends, tu fais quoi, après ?"], ["nasko", "Ma fiche SQL. Je vais devenir un monstre du SQL."]],
      [["nasko", "Ça te dit, un un contre un au basket, après ?"], ["leo", "Tu vas te faire bâcher, frère."]],
      [["leo", "Chef, il réfléchit beaucoup, lui."], ["nasko", "Laisse-le. Il cherche une sortie."]],
      [["nasko", "Écoute, on joue simple, on joue propre."], ["leo", "Comme d'hab."]],
      [["leo", "Tu crois qu'il nous entend ?"], ["nasko", "Évidemment qu'il nous entend. Salut !"]],
      [["nasko", "Gros, j'ai faim."], ["leo", "Toi, t'as toujours faim."]],
      [["leo", "On aurait dû prendre un café avant."], ["nasko", "Trop tard. On est dedans."]],
      [["nasko", "Il manque juste de la musique, là."], ["leo", "Mets du Luxury. Ça nous rend plus forts."]],
      [["leo", "Franchement, il joue bien."], ["nasko", "Il joue bien… pour l'instant."]],
      [["nasko", "Leo, arrête de regarder ton téléphone."], ["leo", "Je regarde pas mon téléphone. Je réfléchis."]],
      [["leo", "Tu te rends compte, on est un bot, maintenant."], ["nasko", "Un bot à trois mille trois cents. Ça claque."]],
      [["nasko", "Calme, calme. On a tout le temps."], ["leo", "Toi, t'es calme ? Première nouvelle."]],
      [["leo", "Chef, j'ai une question."], ["nasko", "Après la partie. Joue."]],
      [["nasko", "C'est une dinguerie, ce plateau."], ["leo", "C'est nous, la dinguerie."]],
    ],
  };

  // ---------------------------------------------------------------- expansion (appli et outil d'enregistrement)
  const FILES = "abcdefgh";
  const g = (k, ff) => (P[k][1] === "f" ? ff[1] : ff[0]);
  const fill = (t, k) => t.replace(/\{P\}/g, P[k][0]).replace(/\{ton\}/g, g(k, ["ton", "ta"])).replace(/\{son\}/g, g(k, ["son", "sa"])).replace(/\{le\}/g, g(k, ["le", "la"]))
    .replace(/\{il\}/g, g(k, ["il", "elle"])).replace(/\{e\}/g, g(k, ["", "e"])).replace(/([.!?] )([a-zà-ÿ])/g, (x, a, b) => a + b.toUpperCase());          // morceaux en milieu de phrase : pas de majuscule au début
  const bro = (t, v, i) => t.replace(/\{bro\}/g, (x, at) => { const w = BRO[v][i % BRO[v].length]; return at === 0 ? w[0].toUpperCase() + w.slice(1) : w; });
  /** texte d'un coup : "cavalier c4", "e4" (pion), "petit roque" */
  const moveText = (key) => (key === "OO" ? "petit roque" : key === "OOO" ? "grand roque" : key[0] === "p" ? key.slice(1) : P[key[0]][0] + " " + key.slice(1));
  function expand() {
    const out = {};
    for (const v of ["leo", "nasko"]) {
      const S = (out[v] = {});
      Object.entries(ROLE).forEach(([k, arr]) => { S[k] = arr.map((t, i) => bro(t, v, i)); });
      Object.entries(PIECED).forEach(([k, d]) => { for (const pc of d.on) S[k + "." + pc] = d.t.map((t, i) => bro(fill(t, pc), v, i)); });
      S["c_lose.p"] = PAWN_LOSE.slice();
      const mv = []; for (const pc of "pnbrqk") for (const f of FILES) for (let r = 1; r <= 8; r++) mv.push(pc + f + r);
      mv.push("OO", "OOO"); S.mv = {}; mv.forEach((k) => { S.mv[k] = moveText(k); });
    }
    return out;
  }
  return { VOICES, NAME, ROLE, PIECED, SCENES, expand, moveText, P };
})();
