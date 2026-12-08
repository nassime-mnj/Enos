"use strict";
// CE QUE DIT ETO QUAND IL EST LE COMPAGNON DES PARTIES (réglage « chess.host » = eto, 1.163) : le BILAN (js/game_review.js) et les GAFFES qu'il vient voir
// pendant la partie (js/enos_peek.js). Mêmes catégories que js/review_lines.js (E.N.O.S.), sauf roast_grin (scène écrite pour E.N.O.S.).
// TON : ETO est le professeur — il CONSTATE, explique le POURQUOI et donne la MÉTHODE. Direct, exigeant, jamais humiliant, jamais « zen » (ce n'est pas un moine).
// Chaque phrase est FIXE (aucun coup dedans : le détail est écrit à l'écran) et doit rester vraie pour l'événement.
// Voix : `python android/tools/gen_enos_voice.py --eto --only 'eto_rv_*' --dry` puis sans --dry (accord du propriétaire ; --keep garde une réserve de crédits).
// Beaucoup de phrases sont DÉJÀ enregistrées (répliques d'ETO aux échecs, ETO Coach) : reprises mot pour mot, elles ne coûtent rien.
// Ce fichier doit rester du JSON valide après « window.ETO_REVIEW_LINES = » (le script de voix le lit sans Node).
window.ETO_REVIEW_LINES = {
  "roast_blunder": [
    "Erreur. Ne t'énerve pas : cherche ce que tu n'avais pas regardé.",
    "Gaffe. Avant de jouer, demande-toi toujours : qu'est-ce que ce coup laisse ?",
    "Tu as joué trop vite. Un seul coup d'œil de vérification suffisait.",
    "Gaffe. Le réflexe : échecs, captures, menaces. Les siennes d'abord.",
    "Tu as regardé ton idée. Pas la sienne. C'est là que ça casse.",
    "Grosse erreur. Bien : c'est exactement celle-là qu'on va corriger."
  ],
  "roast_mistake": [
    "Ce n'était pas le meilleur. Cherche pourquoi.",
    "Imprécis. Il y avait mieux : cherche un coup plus actif.",
    "Erreur. Pas grave, mais retiens la position : elle reviendra."
  ],
  "roast_miss": [
    "Il y avait un gain ici. Cherche les coups forcés en premier.",
    "Ton adversaire t'offrait quelque chose. Quand il se trompe, cherche la punition."
  ],
  "roast_mate_missed": [
    "Il y avait mat. Regarde chaque échec, même ceux qui semblent fous."
  ],
  "roast_mate_allowed": [
    "Ton roi n'a plus assez de cases. Regarde lesquelles il lui reste.",
    "Ce coup laisse un mat. Avant de jouer, cherche sa pièce la plus dangereuse."
  ],
  "roast_hang_q": [
    "Stop. Regarde ta pièce : combien de fois est-elle attaquée, combien de fois défendue ?",
    "Ta dame est en prise. La pièce la plus forte se vérifie en premier."
  ],
  "roast_hang_r": [
    "Stop. Regarde ta pièce : combien de fois est-elle attaquée, combien de fois défendue ?",
    "Pièce non défendue, pièce perdue. C'est la règle."
  ],
  "roast_hang_b": [
    "Stop. Regarde ta pièce : combien de fois est-elle attaquée, combien de fois défendue ?",
    "Pièce non défendue, pièce perdue. C'est la règle."
  ],
  "roast_hang_n": [
    "Stop. Regarde ta pièce : combien de fois est-elle attaquée, combien de fois défendue ?",
    "Pièce non défendue, pièce perdue. C'est la règle."
  ],
  "roast_stalemate": [
    "Pat. Tu gagnais. En finale, compte toujours les cases de son roi."
  ],
  "peek_in": [
    "Attends. Regarde ça avec moi."
  ],
  "praise_brilliant": [
    "Très beau coup. Celui-là, tu ne l'as pas trouvé par hasard.",
    "Magnifique. Tu viens de jouer un coup de maître.",
    "Excellent. Note pourquoi il marche, tu le reverras."
  ],
  "praise_good": [
    "Exactement ce qu'il fallait. Retiens le raisonnement.",
    "Bien. Coup simple, coup utile.",
    "Bien réagi. Après une erreur, c'est ce coup-là qui compte."
  ],
  "opp_blunder": [
    "Ici, ton adversaire gaffe. Regarde si tu as trouvé la punition."
  ],
  "recap_open": [
    "Bien. On regarde ta partie ensemble.",
    "Une partie, une idée à retenir. Je te dirai laquelle à la fin."
  ],
  "recap_win": [
    "Victoire. Maintenant, voyons si elle était propre."
  ],
  "recap_loss": [
    "Défaite. On cherche le moment où ça a basculé."
  ],
  "recap_draw": [
    "Nulle. Voyons qui a laissé passer sa chance."
  ],
  "acc_high": ["Ta précision est excellente. Peu de coups à reprendre."],
  "acc_mid": ["Précision correcte. Quelques coups ont coûté cher."],
  "acc_low": ["Précision faible. Trop de coups joués sans vérifier."],
  "acc_bad": ["Précision très basse. On revient à la base : vérifier avant de jouer."],
  "blunders_0": ["Aucune gaffe. C'est la base, et tu l'as."],
  "blunders_1": ["Une gaffe. On va la regarder de près."],
  "blunders_2": ["Deux gaffes. Cherche ce qu'elles ont en commun."],
  "blunders_3": ["Trois gaffes. Ralentis : une vérification avant chaque coup."],
  "blunders_many": ["Beaucoup de gaffes. Une seule règle : regarde ses menaces avant les tiennes."],
  "brill_1": ["Un coup brillant. Celui-là, garde-le en mémoire."],
  "brill_many": ["Plusieurs coups brillants. Tu calcules, ça se voit."],
  "missed_brill": ["Un coup brillant était possible. Je te le montre plus bas."],
  "recap_end": ["Démarre le bilan. On passe sur chaque coup clé."],
  "review_end": ["Fin du bilan. Retiens une idée, pas dix."]
}
;
