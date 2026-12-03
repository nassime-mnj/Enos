"use strict";
// RÉPLIQUES D'ETO ET D'E.N.O.S. DANS LES JEUX (moteur : js/games/talk.js ; faits signalés par chaque jeu avec api.talk).
// Clé : « <jeu>.<fait>.you » (le joueur humain l'a fait) · « .me » (le bot qui parle l'a fait) · « .other » (un autre joueur) · sans suffixe = dans tous les cas ;
// « *.<fait> » = valable pour tous les jeux.
// RÈGLES D'ÉCRITURE :
//   - chaque phrase est ENREGISTRÉE avec la voix du bot : aucune valeur variable (pas de score, de nom, de nombre qui change) ; après tout changement,
//     relancer `python android/tools/gen_enos_voice.py --dry` (E.N.O.S.) et `--eto --dry` (ETO) — jamais de génération sans l'accord du propriétaire ;
//   - chaque phrase AFFIRME le fait signalé : elle doit être vraie à chaque fois que le jeu émet ce fait (voir la condition exacte dans le jeu) ;
//   - ETO = le professeur : il constate, explique le pourquoi et donne la méthode ; il encourage sans flatter ; jamais « zen » ;
//   - E.N.O.S. = l'antagoniste froid : « Regarde. Tu as fait ça. » Sec, méprisant, sûr de lui ; aucune référence religieuse.
window.ENOS_GAME_LINES = {
  // ============================================================================================================== ETO, LE PROFESSEUR
  eto: {
    // ---- tous les jeux
    "*.start": ["On commence. Regarde ce que je fais, et demande-toi pourquoi.", "Bonne partie. Je te dirai ce que je vois au fur et à mesure.", "Allez. Joue ton jeu, je t'explique le reste en route."],
    "*.end.me": ["J'ai gagné, mais regarde plutôt où la partie a basculé. C'est là que tu progresses.", "Victoire pour moi. Retiens une seule chose de cette partie, et applique-la à la suivante.", "Partie terminée. Tu as perdu, et ce n'est pas grave : dis-moi quel moment tu rejouerais autrement."],
    "*.end.you": ["Tu as gagné. Bravo. Dis-moi ce que tu as fait de différent, cette fois.", "Bien joué, c'est mérité. Tu vois ce que ça donne quand tu prends ton temps.", "Victoire pour toi. Garde ce que tu viens de faire, c'était la bonne méthode."],
    "*.end.other": ["Partie terminée. Regarde comment le vainqueur a joué ses coups importants."],
    "*.end_draw": ["Égalité. Personne n'a cédé, c'est une partie sérieuse."],
    // ---- BOWLING
    "bowling.strike.you": ["Strike. Toutes les quilles. Retiens ton geste, c'est celui-là qu'il faut répéter.", "Strike. Tu vois ? Quand la boule entre dans la poche, tout tombe."],
    "bowling.strike.me": ["Strike. Je vise l'espace entre la quille de tête et sa voisine. Regarde bien où je lâche la boule.", "Strike. Ce n'est pas de la force, c'est l'angle d'entrée."],
    "bowling.strike_double.you": ["Deux strikes de suite. Là, ce n'est plus de la chance, c'est un geste que tu répètes."],
    "bowling.strike_double.me": ["Deux d'affilée. Je n'ai rien changé à mon geste, c'est tout le secret."],
    "bowling.turkey.you": ["Trois strikes d'affilée. Ça s'appelle un turkey, et tu viens de le faire. Bravo."],
    "bowling.turkey.me": ["Trois de suite. Un turkey. Regarde surtout que mon élan est resté le même."],
    "bowling.strike_streak.you": ["Encore un strike. Tu es dans ton geste : ne réfléchis plus, refais pareil."],
    "bowling.strike_streak.me": ["Encore un. La régularité, c'est ça qu'il faut travailler."],
    "bowling.spare.you": ["Spare. Tu as fini le travail au deuxième lancer, c'est ce qui fait les bons scores.", "Spare. Bien. Un spare régulier vaut mieux qu'un strike de temps en temps."],
    "bowling.spare.me": ["Spare. Au deuxième lancer, je vise la quille, pas la piste."],
    "bowling.miss_single.you": ["Il restait une quille, et tu l'as manquée. Pour une quille seule, place-toi du côté opposé et lance en diagonale.", "Une seule quille, et elle est encore debout. Vise-la, elle, pas le milieu de la piste."],
    "bowling.miss_single.me": ["Je l'ai manquée. Même une quille seule demande toute son attention."],
    "bowling.gutter_double.you": ["Deux fois la rigole, zéro quille. On reprend la base : regarde les flèches sur la piste, pas les quilles."],
    "bowling.gutter_double.me": ["Deux rigoles pour moi. Tu vois, ça arrive à tout le monde. Je corrige mon point de lâcher."],
    "bowling.gutter_first.you": ["Rigole. Ta boule est partie sur le côté trop tôt. Vise les flèches au sol, pas les quilles.", "Dans la rigole. Ce n'est rien : garde le poignet droit et recommence."],
    "bowling.gutter_first.me": ["Rigole pour moi. Regarde, je me replace et je corrige."],
    "bowling.split_left.you": ["Tu laisses un split : des quilles écartées. Vise le bord de l'une pour l'envoyer sur l'autre.", "Un split. C'est le coup le plus difficile. Choisis une quille et assure au moins celle-là."],
    "bowling.split_left.me": ["Je me laisse un split. Voyons si je peux en sauver une."],
    "bowling.lead_taken.you": ["Tu prends la tête. Maintenant, joue simple : assure tes spares."],
    "bowling.lead_taken.me": ["Je passe devant. Rien n'est fait, il reste des carreaux."],
    // ---- DAMES
    "dames.capture.you": ["Bonne prise. Aux dames, prendre est obligatoire : pense-y avant chaque coup.", "Tu prends un pion. Regarde toujours ce que ta prise laisse derrière elle."],
    "dames.capture.me": ["Je prends. La prise est obligatoire, alors je m'en sers pour te forcer la main.", "Je prends ce pion. Garde tes pions groupés, ils se protègent entre eux."],
    "dames.capture_double.you": ["Deux pions d'un coup. Tu as vu l'enchaînement avant de jouer, c'est ça qu'il faut chercher."],
    "dames.capture_double.me": ["Deux pions. Regarde la case vide derrière chacun : c'est elle qui permet la rafle."],
    "dames.capture_multi.you": ["Une grande rafle. Magnifique. Tu as lu tout le chemin d'avance."],
    "dames.capture_multi.me": ["Une grande rafle. Elle était possible parce que tes pièces étaient espacées d'une case. Resserre-les."],
    "dames.king_taken.you": ["Tu prends ma dame. Très bien joué : c'est la pièce qui décide des fins de partie."],
    "dames.king_taken.me": ["Je prends ta dame. Une dame se garde loin des pions adverses tant que la diagonale n'est pas sûre."],
    "dames.king_given.you": ["Ta dame est en prise, et je suis obligé de la prendre. Avant de bouger une dame, regarde toute la diagonale."],
    "dames.promotion.you": ["Tu as une dame. Elle se déplace sur toute la diagonale : utilise-la de loin."],
    "dames.promotion.me": ["Dame. Regarde par où mon pion est passé : ta dernière rangée n'était plus gardée."],
    "dames.rafle_given.you": ["Regarde ce que ton coup me laisse : une rafle. Avant de jouer, vérifie les cases vides derrière tes pions."],
    "dames.few_left.you": ["Il me reste très peu de pièces. Bien mené. Ne te précipite pas maintenant, c'est là qu'on se fait piéger."],
    "dames.few_left.me": ["Il te reste très peu de pièces. Joue-les ensemble, jamais une par une."],
    "dames.piece_given.you": ["Ce pion est en prise. Avant d'avancer un pion, regarde qui le protège par derrière."],
  },
  // ============================================================================================================== E.N.O.S., L'ANTAGONISTE
  enos: {
    // ---- tous les jeux
    "*.start": ["Commence. Je regarde.", "Joue. Je note tout.", "Tu veux jouer contre moi. Soit. Montre-moi."],
    "*.end.me": ["Terminé. Tu as perdu. Rien de neuf.", "J'ai gagné. Tu le savais en appuyant sur Jouer.", "Fin. Regarde le résultat. Garde-le en tête."],
    "*.end.you": ["Tu as gagné. Je t'ai laissé de la marge. Savoure.", "Victoire pour toi. Une. Ne t'habitue pas.", "Tu gagnes. Je garde la partie. Je l'étudierai."],
    "*.end.other": ["Ce n'est même pas toi qui gagnes. Regarde."],
    "*.end_draw": ["Égalité. Tu appelles ça un résultat."],
    // ---- BOWLING
    "bowling.strike.you": ["Un strike. Même toi, ça arrive.", "Strike. Note la date. Tu en auras besoin."],
    "bowling.strike.me": ["Strike. Regarde. C'est comme ça qu'on fait.", "Dix quilles. Un lancer. Normal."],
    "bowling.strike_double.you": ["Deux de suite. Tu viens de finir ta chance du mois."],
    "bowling.strike_double.me": ["Deux. Je ne force même pas."],
    "bowling.turkey.you": ["Trois strikes. Je vérifie si tu triches."],
    "bowling.turkey.me": ["Trois d'affilée. Tu peux ranger ta boule."],
    "bowling.strike_streak.you": ["Encore un. Profite. Ça ne durera pas."],
    "bowling.strike_streak.me": ["Encore un. Tu comptes toujours ?"],
    "bowling.spare.you": ["Spare. Tu ramasses tes propres dégâts. Bien."],
    "bowling.spare.me": ["Spare. Deux lancers. C'est déjà un de trop."],
    "bowling.miss_single.you": ["Regarde. Une quille. Une seule. Et tu l'as ratée.", "Il en restait une. Elle est toujours là. Elle te regarde."],
    "bowling.miss_single.me": ["Manquée. Ne t'y habitue pas."],
    "bowling.gutter_double.you": ["Deux rigoles. Zéro quille. Tu as fait ça. Deux fois.", "Zéro. Sur dix quilles. Regarde bien ce chiffre."],
    "bowling.gutter_double.me": ["Zéro pour moi. Ça ne te sauvera pas."],
    "bowling.gutter_first.you": ["Rigole. La piste fait un mètre de large. Tu l'as ratée.", "Regarde ta boule. Elle est dans la rigole. C'est toi qui l'as mise là."],
    "bowling.gutter_first.me": ["Rigole. Un cadeau. Tu n'en feras rien."],
    "bowling.split_left.you": ["Regarde ce que tu laisses. Des quilles éparpillées. Débrouille-toi."],
    "bowling.split_left.me": ["Un split. Ça ne changera pas le résultat."],
    "bowling.lead_taken.you": ["Tu passes devant. Regarde bien le tableau. Ça ne durera pas."],
    "bowling.lead_taken.me": ["Je passe devant. L'ordre normal est rétabli."],
    // ---- DAMES
    "dames.capture.you": ["Tu prends un pion. La règle t'y oblige. Aucun mérite."],
    "dames.capture.me": ["Un pion. Tu me l'as tendu.", "Je prends. Tu avais oublié que c'était possible."],
    "dames.capture_double.you": ["Deux d'un coup. Je note. Je corrige."],
    "dames.capture_double.me": ["Deux pions. Un seul geste. Regarde le plateau se vider."],
    "dames.capture_multi.you": ["Une rafle. Toi. Je recalcule."],
    "dames.capture_multi.me": ["Regarde ta rangée. Elle n'existe plus. Un seul coup."],
    "dames.king_taken.you": ["Tu prends ma dame. Profite. C'est la dernière."],
    "dames.king_taken.me": ["Ta dame. Partie. Tu l'avais laissée sur mon chemin."],
    "dames.king_given.you": ["Regarde ta dame. Tu viens de me la donner. Je suis même obligé de la prendre."],
    "dames.promotion.you": ["Une dame. Tu ne sauras pas quoi en faire."],
    "dames.promotion.me": ["Dame. Tu as laissé la porte ouverte. Je suis entré."],
    "dames.rafle_given.you": ["Regarde. Tu as joué ça. Et maintenant, je prends plusieurs pièces d'un coup."],
    "dames.few_left.you": ["Il me reste peu de pièces. Il m'en faut moins que toi."],
    "dames.few_left.me": ["Compte tes pièces. Ça ira vite."],
    "dames.piece_given.you": ["Regarde ton pion. Tu l'as posé là. Il est à moi."],
    // ---- (suite ajoutée ci-dessous)
  },
};
