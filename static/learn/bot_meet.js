"use strict";
// RENCONTRES ENTRE BOTS (combats de bots, Choc des Titans…) : au lieu de deux bonjours indépendants, les deux personnages SE RECONNAISSENT et se répondent.
//   1. Paires écrites à la main (vraies relations : E.N.O.S. / ETO, le trio du roster, la famille Nasko, Lelex et GhorGhor, Mittens, les deux bouffons…).
//   2. Sinon, rencontre composée : le premier nomme l'autre, cite sa RÉPUTATION (sous-titre de sa fiche, ex. « redoutable en finale ») ou réagit à l'écart
//      d'Elo / à la famille, dans SA façon de parler (registre) ; l'autre répond selon la même relation vue de son côté.
// Règles d'écriture : chaque phrase est vraie pour la rencontre (aucune partie passée inventée, aucun chiffre non mesuré), phrases courtes,
// aucune référence religieuse, divine ou occulte ; les bots de VRAIES personnes parlent de façon neutre et courtoise, et personne ne les insulte.
// Placeholders : {opp} = nom de l'adversaire, {trait} / {Trait} = sa réputation, {elo} = son Elo.
(() => {
  const E = (window.ENOS = window.ENOS || {});

  // ------------------------------------------------------------------ qui est qui : registre (façon de parler), famille, réputation
  const HOUSE = {
    nasko: ["ado", "nasko", "fan de la Scandinave et du Gambit Alien"], penoire: ["ado", "nasko", "chasseur de coups brillants"],
    naskurieux: ["agent", "nasko", "Grand Maître qui démarre à 1 Elo"], naskolit: ["mute", "nasko", "Grand Maître qui dort"], naskoprime: ["ado", "nasko", "Grand Maître qui veut qu'on le mette pat"],
    vinasko: ["duo", "nasko", "deux joueurs qui réfléchissent à voix haute"], lelex: ["ado", "lelex", "le plus taquin de la bande"],
    ghorghor: ["ado", "lelex", "le pote de Lelex qui cache sa force"], jester: ["jester", "", "le bouffon à la roue"],
    raph: ["raph", "enos", "co-fondateur de DualPulse"], eto: ["eto", "", "le professeur"], enos: ["enos", "enos", "l'IA qui ne pardonne rien"],
    grin: ["grin", "roster", "le clown aux sacrifices"], titan: ["titan", "roster", "le mur qui étouffe le jeu"], echo: ["echo", "roster", "celui qui étudie ses adversaires"],
    glorius: ["glorius", "roster", "le commandant qui ne laisse aucune porte ouverte"],
    void: ["ia", "maison", "celui qui joue dans le brouillard"], tik: ["tik", "maison", "le bot qui ne laisse que dix secondes"],
    // bots IA (js/ai_bots.js)
    claude: ["ia", "llm", "une IA de conversation"], gpt: ["ia", "llm", "une IA de conversation"], gemini: ["ia", "llm", "une IA de conversation"], deepseek: ["ia", "llm", "une IA de conversation"],
    maia1100: ["ia", "maia", "un réseau qui joue comme un humain"], maia1500: ["ia", "maia", "un réseau qui joue comme un humain"], maia1900: ["ia", "maia", "un réseau qui joue comme un humain"],
    lc0: ["moteur", "moteur", "un moteur à réseau de neurones"], ethereal: ["moteur", "moteur", ""], berserk: ["moteur", "moteur", ""], koivisto: ["moteur", "moteur", ""],
    obsidian: ["moteur", "moteur", ""], plenty: ["moteur", "moteur", ""], caissa: ["moteur", "moteur", ""], viridithas: ["moteur", "moteur", ""],
    drawfish: ["moteur", "moteur", "celui qui cherche la nulle"], magnus: ["neutre", "", "universel"], hikaru: ["neutre", "", "rapide"],
    levy: ["neutre", "", "GothamChess"], turk: ["ia", "", "un automate de 1770"],
  };
  const REAL = new Set(["magnus", "hikaru", "levy"]);                                     // vraies personnes (ai_bots) ; l'échelle marque les siennes par « profil inspiré »
  const CAT_REG = { deb: "naif", int: "club", adv: "club", mai: "maitre", pro: "neutre", cel: "neutre", str: "neutre", coa: "coach", ody: "ody", ada: "club" };
  const CATS = new Set(["mittens", "scaredy_cat", "angry_cat", "cool_cat", "sassy_cat", "mr_grumpers", "catspurrov"]);
  const MACHINES = new Set(["chessgpt", "chippy", "pal_9000", "skyweb", "le_turc_mecanique"]);
  const key = (id) => String(id || "").replace(/^r_/, "");                                   // les bots de l'échelle (js/bot_roster.js) ont des identifiants « r_<nom> »
  /** fiche de rencontre d'un bot : {id, reg, fam, trait, real} (id inconnu -> registre « club », sans réputation) */
  function who(id) {
    if (HOUSE[id]) { const [reg, fam, trait] = HOUSE[id]; return { id, reg, fam, trait, real: REAL.has(id) }; }
    const R = E.botRoster && E.botRoster.byId && E.botRoster.byId[id];
    if (R) {
      const k = key(id);
      const sub = String(R.sub || ""), real = /profil inspiré/.test(sub) || R.cat === "str";
      // réputation = la partie la plus parlante du sous-titre : sans « profil inspiré », « streamer », un Elo, une parenthèse ; de préférence une description (minuscule)
      const parts = sub.replace(/\s*\([^)]*\)/g, "").replace(/^coach\s*:\s*/i, "").replace(/^« 1 Elo »…\s*/, "").split("·").map((x) => x.trim())
        .filter((x) => x && !/^(profil inspiré|personnage de fiction|streamer)$/i.test(x) && !/^\d+ Elo$/.test(x));
      const trait = parts.find((x) => /^[a-zàâéèêîôûç]/.test(x)) || parts[0] || "";
      const reg = k === "mittens" ? "mittens" : CATS.has(k) ? "chat" : MACHINES.has(k) ? "ia" : k === "beth_harmon" ? "maitre" : CAT_REG[R.cat] || "club";
      const fam = CATS.has(k) ? "chats" : R.cat === "ody" ? "ody" : R.cat === "coa" ? "coach" : R.cat === "str" ? "str" : MACHINES.has(k) ? "ia" : "";
      return { id, reg, fam, trait, real: real && R.cat !== "spe" };
    }
    return { id, reg: "club", fam: "", trait: "", real: false };
  }

  // ------------------------------------------------------------------ paires écrites à la main : [qui parle (0 = premier nommé, 1 = second), texte]
  // Une paire « a|b » sert aussi pour « b|a » (les rôles s'inversent). Plusieurs variantes possibles par paire.
  const PAIRS = {
    "enos|eto": [
      [[0, "ETO. Le professeur. Tu vas expliquer ta défaite à qui, cette fois ?"], [1, "À toi, si tu veux. On commencera par le coup où tu as cru que calculer suffisait."], [0, "Calculer suffit. Regarde bien."]],
      [[0, "Encore toi. Tu enseignes, moi je gagne."], [1, "Je constate surtout que tu joues vite pour ne pas avoir à expliquer. On va vérifier ça."], [0, "Vérifie. Je t'attends au mat."]],
    ],
    "enos|grin": [
      [[0, "Le clown. Tes sacrifices, je les compte avant que tu les joues."], [1, "Oh, parfait ! Alors tu sais déjà combien il m'en reste dans la manche."], [0, "Assez pour perdre. Joue."]],
      // rivalité (1.159, satire voulue par le propriétaire ; échanges en cours de partie : js/bot_rivals.js)
      [[0, "Le clown. Il y a plus de logique dans une machine à pop-corn."], [1, "Ha ! Et plus de fantaisie dans une facture d'électricité que chez toi."], [0, "Ma facture gagne. Comme moi."]],
      [[1, "E.N.O.S. ! L'IA qui ne pardonne rien ! Même pas un petit sourire pour ton public ?"], [0, "Mon public, c'est l'évaluation. Elle ne rit pas non plus."], [1, "Formidable. Un spectacle pour personne."]],
    ],
    "enos|titan": [[[0, "T.I.T.A.N. Un mur. Les murs finissent par tomber."], [1, "Pas celui-là."], [0, "On comptera tes coups légaux à la fin."]]],
    "enos|echo": [[[0, "E.C.H.O. Tu étudies les autres. Moi, je n'ai pas besoin de t'étudier."], [1, "Je n'ai aucune partie de toi. Après celle-ci, j'en aurai une."], [0, "Garde-la bien. Ce sera une défaite."]]],
    "enos|raph": [[[0, "Maître. Vous voulez vraiment jouer contre moi ?"], [1, "Détends-toi, c'est amical. Enfin, pour moi."], [0, "Pour moi, une partie ne l'est jamais."]]],
    "enos|mittens": [[[0, "Le chat. 1 Elo affiché. Je sais ce que tu caches."], [1, "Tu crois savoir. Ce n'est pas pareil."], [0, "Je ne crois rien. Je calcule."]]],
    "enos|nasko": [[[0, "Nasko. Tu as encore révisé la Scandinave pour moi ?"], [1, "Doucement blud, j'ai révisé toute la nuit 😭"], [0, "Ça ne suffira pas."]]],
    "eto|grin": [[[0, "G.R.I.N. Tu laisses des pièces en prise exprès. À chaque fois, je vérifierai : piège ou erreur ?"], [1, "Ah ! Un spectateur qui connaît les trucs. Ça va être plus drôle."]]],
    "eto|titan": [[[0, "T.I.T.A.N. Tu étouffes les parties. Mon plan : ouvrir le jeu avant que tout soit bloqué."], [1, "Essaie."]]],
    "eto|echo": [[[0, "E.C.H.O., tu apprends de tes adversaires. Moi aussi. Voyons qui apprend le plus vite."], [1, "Je n'ai aucune partie de toi pour l'instant. C'est une bonne question."]]],
    "eto|mittens": [[[0, "Mittens. Ton Elo affiché ne veut rien dire. Je juge sur les coups."], [1, "Bonne méthode. Elle ne te sauvera pas."]]],
    "eto|nasko": [[[0, "Nasko. On va voir si tu développes tes pièces avant de sortir la dame."], [1, "Monsieur, j'ai tout retenu. Presque tout 😭"]]],
    "grin|titan": [[[0, "Le mur ! Mon partenaire de scène préféré : il ne rit jamais."], [1, "Non."], [0, "Tu vois ? Parfait."]]],
    "grin|echo": [[[0, "Tu vas m'étudier, petit miroir ? Attention, je ne fais jamais deux fois le même tour."], [1, "Alors chaque tour sera une donnée nouvelle. Merci."]]],
    "titan|echo": [[[0, "Étudie. Il n'y aura rien à voir."], [1, "Le silence aussi est une donnée."]]],
    // 1.156 : toutes les rencontres entre bots qui ont une voix ElevenLabs sont écrites (phrases fixes, donc enregistrées : js/meet_voice.js)
    "enos|vinasko": [[[0, "Vinymo et Nasko. Deux cerveaux pour choisir un seul coup. Il vous en faudra plus."], [1, "Nasko : oe, mais nous on discute. — Vinymo : et toi, tu parles tout seul, tema."], [0, "Je n'ai besoin de personne."]]],
    "eto|vinasko": [[[0, "Vinymo, Nasko. Vous réfléchissez à voix haute : parfait. J'entendrai chacun de vos plans."], [1, "Vinymo : oe, on cache rien. — Nasko : de toute façon, on change d'avis à chaque coup."]]],
    "grin|mittens": [[[0, "Un chaton ! Mesdames et messieurs, le numéro le plus mignon de la soirée !"], [1, "Mignon. C'est ce qu'ils disent tous. Au début."], [0, "Ha ! J'adore. Un artiste qui garde son tour pour la fin."]]],
    "grin|vinasko": [[[0, "Deux joueurs pour une seule chaise ! Ça, c'est un numéro !"], [1, "Vinymo : oe, mais nous on a pas de nez rouge. — Nasko : tema, il rigole déjà."], [0, "Ha ! Toujours. Surtout avant mes sacrifices."]]],
    "titan|mittens": [[[0, "Un chat."], [1, "Un mur. Les chats passent partout."], [0, "Pas ici."]]],
    "titan|vinasko": [[[0, "Deux voix. Un seul coup. Bien."], [1, "Nasko : il parle pas beaucoup, lui. — Vinymo : oe, tema le mur."]]],
    "echo|mittens": [[[0, "Mittens. Un chaton, d'après ta fiche. Je n'ai aucune de tes parties."], [1, "Tu n'en auras qu'une. Regarde-la bien."]]],
    "echo|vinasko": [[[0, "Vinymo et Nasko. Deux façons de penser. Je vais noter qui propose et qui décide."], [1, "Vinymo : oe, bonne chance. — Nasko : même nous, on sait pas."]]],
    "mittens|vinasko": [[[0, "Deux joueurs contre un petit chat. Comme c'est injuste… pour vous."], [1, "Nasko : wsh, il fait peur, le chat. — Vinymo : oe, regarde pas ses yeux."]]],
    "grin|jester": [[[0, "Un collègue ! Un bouffon de cour, avec les grelots et tout."], [1, "Et toi, un clown en métal. La roue dira lequel de nous deux fait rire la salle."], [0, "Ha ! Elle dira que c'est moi."]]],
    "nasko|penoire": [[[0, "Attends… c'est moi, mais en mieux ? 😭"], [1, "En beaucoup mieux, bg. 2500. Tu regardes et tu apprends."], [0, "Blud, on a le même cerveau."]]],
    "nasko|naskurieux": [[[0, "Naskurieux ?? Pourquoi t'as une oreillette ?"], [1, "Mission confidentielle. Je démarre à 1 Elo. Chacune de tes erreurs me fait monter."], [0, "Donc je dois jouer parfait… contre moi-même. Super."]]],
    "nasko|lelex": [[[0, "Lelex ! Mon reuf. Ce soir y a pas d'amis."], [1, "XDDD vrm. Att att, tu vas pleurer."]]],
    "nasko|vinasko": [[[0, "Vinymo et… moi ? Attends, y a deux moi maintenant ?"], [1, "Nasko : t'inquiète, c'est la version qui réfléchit. — Vinymo : oe, on est à 3320, tema."]]],
    "nasko|naskolit": [[[0, "Naskolit dort encore. Classique."]]],
    "lelex|ghorghor": [[[0, "GhorGhor ! On joue tranquille, hein ?"], [1, "Tranquille XDDD. Tant que je perds pas trois pièces."], [0, "Pourquoi trois ?"], [1, "Pour rien."]]],
    "void|tik": [[[0, "T.I.K. Toujours pressé."], [1, "Dix ! Neuf ! Huit ! Tu parles trop lentement !"], [0, "Compte, si tu veux. Moi, je me cache."]]],
  };

  // ------------------------------------------------------------------ registres : intro (vue du premier) et réponse (vue du second)
  // relations : known (réputation citée ; r_known = réaction d'être reconnu) · up (l'autre est bien plus fort) · down (bien plus faible) · eq · family · mirror (le même bot des deux côtés) · mute (l'autre dort)
  const REG = {
    enos: { r_known: ["Tu as lu ma fiche. Elle est en dessous de la vérité."], r_polite: ["Bonne partie. Elle sera courte."], known: ["{opp}. {Trait}, paraît-il. Ça ne change rien.", "{opp}. On m'a parlé de toi : {trait}. Je m'en fiche."], up: ["{opp}. Mieux classé que moi ? Sur le papier."],
      down: ["{opp}. Tu n'aurais pas dû accepter.", "{opp}. Je vais faire court."], eq: ["{opp}. Enfin quelqu'un qui calcule. Un peu."], family: ["Je jouerai quand même à fond."],
      mirror: ["Moi contre moi. Le seul adversaire qui me mérite."], mute: ["Il dort. Je gagnerai pendant son sommeil."],
      r_up: ["Tu me regardes de haut ? Mauvais angle."], r_down: ["Tu parles beaucoup pour quelqu'un qui va perdre."], r_eq: ["Parle moins. Joue."], r_family: ["Comme vous voudrez."], r_mirror: ["Le seul qui me mérite. Et je vais quand même gagner."] },
    eto: { r_known: ["Ma fiche dit vrai. Tu vas voir pourquoi."], known: ["Bonjour {opp}. {Trait}, d'après ta fiche. Je vais regarder si tes coups le confirment.", "{opp}. On dit de toi : {trait}. Voyons ce que ça donne sur le plateau."],
      up: ["{opp}, tu es plus fort sur le papier. Bonne occasion de vérifier mes principes."], down: ["{opp}, joue tes coups jusqu'au bout. Je te montrerai où ça casse."],
      eq: ["{opp}, niveau proche : la partie se jouera sur les plans, pas sur les pièges."], family: ["On se connaît. Pas de cadeau."], mirror: ["Professeur contre professeur. Le premier qui joue sans plan a perdu."],
      mute: ["Il dort. Leçon du jour : ne jamais jouer sans réfléchir."], r_up: ["Bonne remarque. On en reparle au premier écart."], r_down: ["Noté. On verra sur le plateau si c'est justifié."],
      r_eq: ["D'accord. Développe tes pièces et on verra."], r_family: ["Pas de cadeau non plus."], r_mirror: ["Alors on joue proprement. Toi d'abord."] },
    grin: { r_known: ["Ha ! Mon affiche te plaît ? Attends de voir le spectacle."], r_polite: ["Ha ! Bonne partie, alors. Profite du spectacle."], known: ["{opp} ! {Trait}, d'après l'affiche. Formidable ! Enfin un numéro à la hauteur.", "Mesdames et messieurs : {opp}, {trait} ! Voyons combien de temps ça tient."],
      up: ["{opp} ! Une vedette ! Tu permets que je te vole la scène ?"], down: ["{opp} ! Parfait. Il me fallait un volontaire."], eq: ["{opp} ! Approche, j'ai un tour à te montrer."],
      family: ["Ah, un collègue du roster. Pas de pitié entre artistes."], mirror: ["Deux G.R.I.N. ? Enfin un public qui comprend mes blagues !"], mute: ["Il dort ! Ha ! Mon public le plus calme."],
      r_up: ["Ha ! J'adore qu'on me sous-estime."], r_down: ["Oh, un critique ! Assieds-toi au premier rang."], r_eq: ["Ha ! Tu vas adorer la suite."], r_family: ["Ha ! Le spectacle commence."],
      r_mirror: ["Ha ! Et un seul de nous deux sortira sous les applaudissements."] },
    titan: { r_known: ["Exact."], r_polite: ["Bonne partie."], known: ["{opp}. {Trait}. Bien."], up: ["{opp}. Plus fort. On verra."], down: ["{opp}. Ce sera court."], eq: ["{opp}. Prends de la place. Tant qu'il en reste."],
      family: ["Un du roster. Pas de passage."], mirror: ["Un mur contre un mur."], mute: ["Il dort. Je ferme le centre."],
      r_up: ["On verra."], r_down: ["Parle. Je bloque."], r_eq: ["Bien."], r_family: ["Rien ne passe."], r_mirror: ["Rien ne passera."] },
    // GLORIUS : chef de guerre ; il n'honore personne, il évalue l'adversaire comme une armée en face
    glorius: { r_known: ["Ma réputation est juste. Les tombés peuvent en témoigner."], r_polite: ["Bonne partie. Elle sera brève."], known: ["{opp}. {Trait}, paraît-il. Mets-toi en ligne.", "{opp}. On dit de toi : {trait}. Ça ne t'ouvrira aucune porte."],
      up: ["{opp}. Mieux classé ? Les classements ne tiennent pas un passage."], down: ["{opp}. Range tes pièces. Ça ira vite.", "{opp}. Je ne demande qu'une chose : ne recule pas trop tôt."], eq: ["{opp}. Enfin une armée en face. Tiens ta ligne."],
      family: ["Du roster ou pas, personne ne traverse."], mirror: ["Un commandant contre un commandant. Un seul reste debout."], mute: ["Il dort. Je prends le terrain sans bruit."],
      r_up: ["Je ne lève pas les yeux. Je calcule."], r_down: ["Parle. Mes rangs avancent."], r_eq: ["Silence. Joue."], r_family: ["Personne ne passe."], r_mirror: ["Alors que le meilleur tienne."] },
    echo: { r_known: ["Tu as lu ma fiche. Moi, je lirai tes coups."], r_polite: ["Bonne partie. Je vais apprendre beaucoup."], known: ["{opp}. {Trait}, d'après ta fiche. Je n'ai aucune de tes parties. Celle-ci sera la première.", "Bonjour {opp}. Je ne sais rien de ton jeu. Pas encore."],
      up: ["{opp}, tu es mieux classé. Je vais regarder comment."], down: ["{opp}. Je vais noter ce que tu fais quand tu es sous pression."], eq: ["{opp}. Niveau proche. Chaque coup comptera."],
      family: ["Un du roster. Je n'ai aucune partie de toi."], mirror: ["Je joue contre moi-même. Les données seront intéressantes."], mute: ["Il dort. Ce n'est pas une donnée utile."],
      r_up: ["C'est noté."], r_down: ["Intéressant. Je vais vérifier."], r_eq: ["Je t'écoute. Et je regarde."], r_family: ["J'apprendrai quelque chose de toi."], r_mirror: ["Alors l'un de nous deux apprendra plus vite."] },
    ado: { r_known: ["Ah, ma réputation me précède 😭"], r_polite: ["Bonne partie bg 🙏"], known: ["Wsh {opp}. {Trait}, c'est ça ? On va voir ça 😭", "Ah, {opp}. On m'a dit {trait}. Doucement bg."], up: ["{opp} ?? T'es beaucoup plus fort que moi, c'est réel 😭"],
      down: ["{opp}, doucement, tu vas te faire cuisiner."], eq: ["{opp}, même niveau. Que le meilleur gagne, blud."], family: ["Mon reuf ! Ce soir y a pas d'amis."],
      mirror: ["Attends… c'est moi en face ? XDDD"], mute: ["Il dort encore, vrm 😭"], r_up: ["Vrm ? Doucement, on va rire un peu."], r_down: ["Blud, tu vas pleurer."],
      r_eq: ["Att att, on va voir."], r_family: ["XDDD vrm, pas de pitié."], r_mirror: ["C'est réel, on a la même tête 😭"] },
    agent: { r_known: ["Ma couverture est grillée. Dommage pour toi."], r_polite: ["Reçu. Bonne partie."], known: ["Cible identifiée : {opp}. {Trait}. Mission en cours."], up: ["Cible : {opp}. Plus fort que moi. Pour l'instant."], down: ["Cible : {opp}. Mission simple."],
      eq: ["Cible : {opp}. Je démarre à 1 Elo. Chacune de tes erreurs me fait monter."], family: ["Agent en place. Même toi, tu ne sauras rien."], mirror: ["Deux agents. Un seul repartira avec le dossier."],
      mute: ["Cible endormie. Mission facile."], r_up: ["Reçu."], r_down: ["Reçu. On verra qui monte."], r_eq: ["Reçu. Silence radio."], r_family: ["Confidentiel."], r_mirror: ["Reçu. Que le meilleur agent gagne."] },
    duo: { r_known: ["Nasko : on est connus, tema. — Vinymo : oe, ça fait plaisir."], r_polite: ["Nasko : bonne partie ! — Vinymo : oe, bonne partie."], known: ["Nasko : {opp}, {trait}. — Vinymo : oe, faut faire gaffe, tema."], up: ["Vinymo : il est plus fort ? — Nasko : sur le papier. On réfléchit à deux."],
      down: ["Nasko : {opp}, on va réfléchir à deux sur chaque coup. — Vinymo : oe, bon courage."], eq: ["Vinymo : {opp}, même niveau. — Nasko : alors on parle moins et on calcule."],
      family: ["Nasko : on se connaît. — Vinymo : oe, pas de cadeau."], mirror: ["Nasko : on joue contre nous ? — Vinymo : tema, c'est chelou."], mute: ["Vinymo : il dort ? — Nasko : laisse-le."],
      r_up: ["Nasko : vrm ? — Vinymo : oe, on verra."], r_down: ["Vinymo : oe c'est bien, mais tema ce qui arrive."], r_eq: ["Nasko : on réfléchit à deux. — Vinymo : oe."],
      r_family: ["Nasko : pas de cadeau. — Vinymo : oe."], r_mirror: ["Vinymo : oe, que les meilleurs gagnent."] },
    jester: { r_known: ["Ma renommée voyage plus vite que la roue."], known: ["Ah, {opp} ! {Trait}, me souffle-t-on. La cour est ravie."], up: ["{opp} ! La cour s'incline… pour l'instant."], down: ["{opp} ! Avance, la roue tourne pour tout le monde."],
      eq: ["{opp} ! Un adversaire digne de la cour. Que la roue décide."], family: ["Ah, un visage connu à la cour."], mirror: ["Deux bouffons pour un seul trône ? La roue va s'amuser."],
      mute: ["Il dort ! La cour baille avec lui."], r_up: ["Ha ! La roue en a vu d'autres."], r_down: ["Belle tirade. La roue tranchera."], r_eq: ["Volontiers. Que la roue tourne."],
      r_family: ["Bienvenue à la cour."], r_mirror: ["Alors que la roue choisisse son bouffon."] },
    raph: { r_known: ["Ah, on parle de moi ? Ça me plaît."], known: ["Yo {opp}. {Trait}, on m'a dit. Ça tombe bien, je suis détendu."], up: ["{opp}, t'es plus fort que moi. On va dire que c'est un test."], down: ["{opp}, tranquille. Je vais pas forcer."],
      eq: ["{opp}, ça va être serré. J'aime bien."], family: ["Doucement, c'est amical."], mirror: ["Deux Raph ? La boîte ne survivra pas."], mute: ["Il dort ? Pas pro, ça."],
      r_up: ["Tranquille, on verra."], r_down: ["Ok, ok. On verra qui parle à la fin."], r_eq: ["Carré. On y va."], r_family: ["Ça marche."], r_mirror: ["Que le meilleur patron gagne."] },
    tik: { r_known: ["Oui ! Et le chrono tourne !"], r_polite: ["Bonne partie ! Vite !"], known: ["{opp} ! {Trait} ? Vite, vite, vite !"], up: ["{opp} ! Plus fort ? Alors joue VITE !"], down: ["{opp} ! Dix ! Neuf ! Huit !"], eq: ["{opp} ! Tic, tac ! On y va !"],
      family: ["Vite, vite, on se connaît !"], mirror: ["Deux T.I.K. ! Qui sera le plus rapide ?"], mute: ["Il dort ?! Réveille-toi ! Dix ! Neuf !"],
      r_up: ["Vite ! Plus vite !"], r_down: ["Tic, tac ! On verra !"], r_eq: ["Go, go, go !"], r_family: ["Vite !"], r_mirror: ["Moi d'abord ! Vite !"] },
    ia: { r_known: ["Information correcte."], known: ["Adversaire identifié : {opp}. Réputation : {trait}. Analyse en cours."], up: ["Adversaire : {opp}. Classement supérieur au mien. Probabilité de victoire : faible. Pas nulle."],
      down: ["Adversaire : {opp}. Classement inférieur. Je reste prudent."], eq: ["Adversaire : {opp}. Classement comparable. Partie ouverte."], family: ["Une autre machine. Que le meilleur calcul gagne."],
      mirror: ["Je joue contre une copie de moi-même. Résultat attendu : incertain."], mute: ["Adversaire inactif. Je joue quand même."],
      r_up: ["Message reçu. Je calcule."], r_down: ["Évaluation notée. Elle sera corrigée."], r_eq: ["Accord. Début de la partie."], r_family: ["Accord. Que le meilleur calcul gagne."], r_mirror: ["Accord. Résultat : à déterminer."] },
    moteur: { r_known: ["Information correcte. Recherche lancée."], known: ["{opp}. {Trait}. Recherche lancée."], up: ["{opp}. Classement supérieur. Recherche approfondie."], down: ["{opp}. Écart important. Je joue le meilleur coup quand même."],
      eq: ["{opp}. Classement comparable. Que le meilleur moteur gagne."], family: ["Un autre moteur. Profondeur contre profondeur."], mirror: ["Même moteur des deux côtés. Partie probablement nulle."],
      mute: ["Adversaire silencieux. Recherche lancée."], r_up: ["Recherche lancée."], r_down: ["Évaluation : à vérifier sur le plateau."], r_eq: ["Recherche lancée."], r_family: ["Profondeur contre profondeur."],
      r_mirror: ["Probablement nulle. Vérifions."] },
    naif: { r_known: ["C'est vrai… mais je fais des efforts !"], known: ["Oh, {opp} ! On m'a dit {trait}. J'ai un peu peur."], up: ["{opp} ?! Tu es beaucoup plus fort que moi… Je peux quand même jouer ?"], down: ["{opp} ! Pour une fois, je ne suis pas le plus petit !"],
      eq: ["Salut {opp} ! On a presque le même niveau, trop bien !"], family: ["Salut ! On apprend ensemble ?"], mirror: ["C'est… moi ? Bonjour moi !"], mute: ["Il dort… Je joue tout doucement alors."],
      r_up: ["Euh… merci ? Je vais essayer."], r_down: ["Oh. Je vais faire de mon mieux quand même !"], r_eq: ["Oui ! Bonne partie !"], r_family: ["Oui, ensemble !"], r_mirror: ["Bonjour moi ! Bonne partie !"] },
    club: { r_known: ["C'est vrai. Et ce n'est pas tout."], known: ["Salut {opp}. {Trait}, à ce qu'on dit. Je vais faire attention.", "{opp}. On m'a parlé de toi : {trait}. Bonne partie."], up: ["{opp}, tu es nettement plus fort. Je vais m'accrocher."],
      down: ["{opp}, on y va. Je ne vais pas te faire de cadeau."], eq: ["{opp}, même niveau. Ça va se jouer sur les détails."], family: ["Tiens, une tête connue. Bonne partie."], mirror: ["Contre moi-même ? Je connais tous mes trucs."],
      mute: ["Il dort ? Je joue quand même."], r_up: ["Merci. Je vais quand même jouer sérieux."], r_down: ["On verra ça sur le plateau."], r_eq: ["Bonne partie à toi aussi."], r_family: ["Bonne partie."], r_mirror: ["Et moi tous les tiens."] },
    maitre: { r_known: ["C'est vrai. Tu vas le constater."], known: ["{opp}. {Trait}, d'après ce qu'on dit. Je vais le vérifier."], up: ["{opp}, plus fort que moi. Bonne occasion d'apprendre."], down: ["{opp}, je vais jouer sérieux. Comme toujours."],
      eq: ["{opp}, partie de maîtres. Que la meilleure préparation gagne."], family: ["Une vieille connaissance. Bonne partie."], mirror: ["Face à moi-même. Je connais ma préparation."], mute: ["Il dort ? La partie se jouera quand même."],
      r_up: ["Merci. On verra sur l'échiquier."], r_down: ["Respect. Je jouerai sérieux aussi."], r_eq: ["Bonne partie."], r_family: ["Bonne partie."], r_mirror: ["Alors on verra qui l'a mieux révisée."] },
    neutre: { r_known: ["Merci. Bonne partie."], known: ["Bonjour {opp}. Bonne partie."], up: ["Bonjour {opp}. Bonne partie."], down: ["Bonjour {opp}. Bonne partie."], eq: ["Bonjour {opp}. Bonne partie."], family: ["Bonne partie."],
      mirror: ["Partie contre moi-même. Bonne partie."], mute: ["Bonne partie quand même."], r_up: ["Merci, bonne partie."], r_down: ["Merci, bonne partie."], r_eq: ["Bonne partie."], r_family: ["Bonne partie."], r_mirror: ["Bonne partie."] },
    coach: { r_known: ["C'est ça. Et je vais te montrer pourquoi."], known: ["Bonjour {opp}. {Trait}, d'après ta fiche. Montre-moi ce que tu sais faire."], up: ["{opp}, tu es plus fort : je vais noter tout ce que je peux apprendre de toi."],
      down: ["{opp}, joue tes principes : centre, développement, roi à l'abri."], eq: ["{opp}, niveau proche. Le plan fera la différence."], family: ["Entre coachs : partie propre, sans cadeau."],
      mirror: ["Coach contre coach. Le premier qui oublie son plan a perdu."], mute: ["Il dort. Premier conseil : jamais jouer en dormant."],
      r_up: ["Merci. Montre-moi, alors."], r_down: ["Bonne remarque. Je vais m'appliquer."], r_eq: ["D'accord. Plan contre plan."], r_family: ["Partie propre."], r_mirror: ["Alors gardons tous les deux notre plan."] },
    ody: { r_known: ["Les ports disent vrai."], known: ["{opp} ! {Trait}, raconte-t-on dans les ports. Que la traversée commence."], up: ["{opp} ! Une mer plus forte que mon navire. Je tiendrai la barre."],
      down: ["{opp} ! Monte à bord, la traversée sera courte."], eq: ["{opp} ! Deux équipages de même force. Que la meilleure route gagne."], family: ["Un compagnon de l'Odyssée ! Pas de quartier en mer."],
      mirror: ["Mon propre reflet sur la mer. Le voyage sera long."], mute: ["Il dort, comme un marin à quai."],
      r_up: ["Belle parole. La mer jugera."], r_down: ["Nous verrons qui rentre au port."], r_eq: ["Hissez les voiles !"], r_family: ["Pas de quartier."], r_mirror: ["Que le meilleur reflet rentre au port."] },
    chat: { r_known: ["Mrrr. Exact."], r_polite: ["Miaou. Bonne partie."], known: ["Miaou. {opp}. {Trait}, paraît-il. Je m'en lèche la patte."], up: ["Miaou ?! {opp} est plus fort que moi… Je hérisse le poil."], down: ["Mrrr. {opp}. Une souris pour ce soir."],
      eq: ["Miaou. {opp}. On va voir qui retombe sur ses pattes."], family: ["Mrrrou. Un autre chat. Ça va griffer."], mirror: ["Miaou ? Il y a un miroir sur le plateau."], mute: ["Il dort. Moi aussi, d'habitude."],
      r_up: ["Mrrr. Rentre tes griffes."], r_down: ["Pfff. Miaou."], r_eq: ["Miaou. Bonne partie."], r_family: ["Mrrrou. Ça va griffer."], r_mirror: ["Miaou. Je griffe le premier."] },
    mittens: { r_known: ["Ma fiche ne dit pas tout."], r_polite: ["Bonne partie. Pour toi."], known: ["{opp}. {Trait}, paraît-il. Tu ne sais rien de moi."], up: ["{opp}. Plus fort que moi ? Regarde mieux."], down: ["{opp}. Approche. Je ne mords pas. Pas tout de suite."],
      eq: ["{opp}. Personne ne se méfie d'un chaton."], family: ["Un autre chat. Il ne sait pas ce que je suis."], mirror: ["Deux Mittens. Un seul ronronnera à la fin."], mute: ["Il dort. Comme tous ceux qui me sous-estiment."],
      r_up: ["Tu me regardes de haut. Tout le monde fait ça. Au début."], r_down: ["Joli discours. Garde-le pour après."], r_eq: ["Bien sûr."], r_family: ["Bien sûr."], r_mirror: ["Je le sais déjà."] },
    mute: {},
  };

  // ------------------------------------------------------------------ composition
  const pick = (a, rnd) => (a && a.length ? a[Math.floor(rnd() * a.length)] : "");
  const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
  const fill = (t, o) => t.replace(/\{opp\}/g, o.name).replace(/\{Trait\}/g, cap(o.trait || "")).replace(/\{trait\}/g, o.trait || "").replace(/\{elo\}/g, String(o.elo || ""));
  /** relation vue de x vers y */
  function rel(x, y) {
    if (x.id === y.id) return "mirror";
    if (y.reg === "mute") return "mute";
    if (x.fam && x.fam === y.fam) return "family";
    const d = (y.elo || 0) - (x.elo || 0);
    return d >= 400 ? "up" : d <= -400 ? "down" : "eq";
  }
  /**
   * Scène de rencontre. a, b : {id, name, elo} (a parle en premier). -> [[0|1, texte], …] (0 = a, 1 = b) ; [] si personne ne peut parler.
   * opts.rnd : générateur (tests).
   */
  function scene(a, b, opts) {
    const rnd = (opts && opts.rnd) || Math.random;
    const A = { ...who(a.id), name: a.name, elo: a.elo }, B = { ...who(b.id), name: b.name, elo: b.elo };
    if (a.id !== b.id) {
      const k1 = key(a.id) + "|" + key(b.id), k2 = key(b.id) + "|" + key(a.id);
      if (PAIRS[k1]) return pick(PAIRS[k1], rnd).map(([s, t]) => [s, t]).filter(([s]) => (s ? B : A).reg !== "mute");
      if (PAIRS[k2]) return pick(PAIRS[k2], rnd).map(([s, t]) => [1 - s, t]).filter(([s]) => (s ? B : A).reg !== "mute");
    }
    if (A.reg === "mute" && B.reg === "mute") return [];
    if (A.reg === "mute") return scene(b, a, opts).map(([s, t]) => [1 - s, t]);           // le dormeur ne parle pas : l'autre ouvre
    const RA = REG[A.reg] || REG.club, RB = REG[B.reg] || REG.club, r = rel(A, B), out = [];
    // réputation citée si l'autre en a une (sauf famille, miroir, dormeur, et toujours avec égard pour une vraie personne : registre « known » sans pique)
    const useKnown = B.trait && !["mirror", "family", "mute"].includes(r) && (rnd() < 0.55 || B.real) && RA.known;
    const intro = useKnown ? pick(RA.known, rnd) : B.real && ["up", "down"].includes(r) ? pick(RA.eq, rnd) : pick(RA[r], rnd) || pick(RA.eq, rnd);   // vraie personne sans réputation : jamais de pique
    out.push([0, fill(intro, B)]);
    if (B.reg !== "mute" && r !== "mute") {
      const rb = rel(B, A), rep = (useKnown && pick(RB.r_known, rnd)) || (A.real && pick(RB.r_polite, rnd)) || pick(RB["r_" + (A.real && rb !== "mirror" ? "eq" : rb)], rnd) || pick(RB.r_eq, rnd);   // une vraie personne a salué : réponse courtoise
      if (rep) out.push([1, fill(rep, A)]);
    }
    return out;
  }
  // une vraie personne n'est jamais rabaissée : sa réputation est citée telle quelle, sans « tu vas perdre » (garde-fou du registre « known » ci-dessus)
  E.botMeet = { scene, who, PAIRS, REG, rel };
})();
