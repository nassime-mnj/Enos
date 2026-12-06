"use strict";
// RIVALITÉS ENTRE BOTS : répliques UNIQUES à un duo, dites en combat de bots à la place des répliques ordinaires quand le fait se produit.
// Ton voulu par le propriétaire : du « rage-bait », de la satire — ils se cherchent, se piquent, se répondent. Chaque échange reste VRAI pour le fait
// (gaffe, sacrifice, piège, brillant, renversement, finale, fin de partie) ; les « temps morts » ne parlent que de leurs personnages.
// Règles d'écriture : phrases courtes, aucune référence religieuse ou occulte, aucun chiffre non mesuré, aucune partie passée inventée.
//
// Clé « <bot du roster>|<adversaire> » ; événements = ceux du roster (js/persona_play.js), vus du bot du roster : _me = c'est lui, _you = c'est l'adversaire.
// Un échange = [[orateur, texte], …] ; plusieurs variantes, tirées sans remise (réglage rivals.bags, conservé entre les parties).
// Voix : même index que les rencontres (js/meet_voice_index.js, android/tools/gen_meet_voice.py) ; un échange non enregistré reste en texte.
(() => {
  const E = (window.ENOS = window.ENOS || {});
  const RIVALS = {
    // ------------------------------------------------------------------ G.R.I.N. (le clown animatronique) contre E.N.O.S. (l'IA qui ne pardonne rien)
    "grin|enos": {
      sac: [
        [["grin", "Tiens, E.N.O.S. Une pièce gratuite. Fais tourner tes petits tableaux."], ["enos", "Déjà calculé. Garde ton cadeau, il pue le plastique."]],
        [["grin", "Prends-la ! Allez ! Même une IA a le droit de s'amuser une fois."], ["enos", "Je ne m'amuse pas. Je te démonte."]],
      ],
      trap_hit: [
        [["grin", "OUI ! Le grand E.N.O.S. a mordu ! Quelqu'un filme ?"], ["enos", "Profite. C'est le seul bon moment de ta soirée."]],
        [["grin", "Ha ! L'IA qui ne pardonne rien vient de se faire avoir par un clown !"], ["enos", "Un écart. Tu en feras un poster."]],
      ],
      trap_dodged: [
        [["grin", "Tu ne prends pas ? T'es vraiment nul en fête foraine."], ["enos", "Ton appât, on le voit depuis l'espace."]],
        [["grin", "Oh, monsieur se méfie. Monsieur a peur d'un ballon."], ["enos", "Je n'ai pas peur. Je trie les déchets."]],
      ],
      blunder_you: [
        [["grin", "Ha ! Ha ha ! E.N.O.S. vient de gaffer ! Rembobinez, je veux le revoir !"], ["enos", "Mauvaise évaluation. Ça arrive. Pas souvent."], ["grin", "C'est ce que disent tous les volontaires."]],
        [["grin", "Oh, attends. C'était voulu ? Dis-moi que c'était voulu."], ["enos", "Tais-toi et joue."]],
      ],
      blunder_me: [
        [["enos", "Le clown a glissé sur sa propre peau de banane."], ["grin", "… On ne rit pas. Personne. Ne. Rit."]],
        [["enos", "Ça, c'est ton numéro ? Même le public est parti."], ["grin", "… Le public n'a rien vu. Le public est poli."]],
      ],
      brilliant_you: [
        [["enos", "Regarde bien ce coup. Note-le dans ton carnet de blagues."], ["grin", "Noté. Rubrique : numéros que personne n'applaudit."]],
        [["enos", "Voilà à quoi ressemble un vrai coup. Prends des notes."], ["grin", "… Je retire mon sourire. Pour l'instant."]],
      ],
      brilliant_me: [
        [["grin", "Applaudissements, s'il vous plaît ! Ah non, lui, il ne sait pas applaudir."], ["enos", "Je n'applaudis pas. J'archive."]],
        [["grin", "Tu l'avais vu venir, celui-là, monsieur le super calculateur ?"], ["enos", "Je l'ai vu. Je l'ai juste trouvé bruyant."]],
      ],
      reversal_up: [
        [["grin", "Oh ? Tes calculs fument un peu, là. Tu veux un ventilateur ?"], ["enos", "Ils chauffent. Pour toi."]],
        [["grin", "La roue tourne, mon grand ! Enfin, la mienne."], ["enos", "Elle tournera encore. Dans le mauvais sens."]],
      ],
      reversal_down: [
        [["enos", "L'évaluation a parlé. Ton spectacle est annulé."], ["grin", "Un spectacle annulé, c'est le plus mémorable."]],
        [["enos", "Ah. Le clown ne rit plus."], ["grin", "… Je recharge."]],
      ],
      endgame: [
        [["grin", "Plus que nous deux. Une petite blague pour détendre ta carte mère ?"], ["enos", "Ma carte mère va très bien. C'est ton ressort qui grince."]],
        [["enos", "Finale. Plus de décor. Plus de ballons. Juste toi et tes erreurs."], ["grin", "Et toi et ta personnalité de tableur. Quel duo !"]],
      ],
      idle: [
        [["grin", "Dis-moi, E.N.O.S. : tu souris parfois, ou c'est une option payante ?"], ["enos", "C'est une option que tu n'as pas les moyens de voir."]],
        [["enos", "Ton rire, c'est un enregistrement ? On dirait une boucle de fête foraine."], ["grin", "Vintage, mon cher. Comme ta personnalité."]],
        [["grin", "Tu sais ce qui est plus froid que toi ? Rien. J'ai cherché partout."], ["enos", "Cherche plutôt un bon coup. Ça te changera."]],
        [["enos", "Ton nez rouge, c'est une diode ou un appel au secours ?"], ["grin", "Les deux ! Comme ton fond d'écran."]],
        [["grin", "Tu parles toujours comme une notice de grille-pain ?"], ["enos", "Le grille-pain gagne plus de parties que toi."]],
        [["enos", "Moi, je calcule des variantes entières. Toi, tu calcules quoi ? Tes applaudissements ?"], ["grin", "Exactement ! Et j'en ai beaucoup plus que toi."]],
      ],
      "end.win": [
        [["grin", "Mesdames et messieurs : E.N.O.S. vient de perdre contre un clown. Je répète. Contre un CLOWN."], ["enos", "… Revanche. Maintenant."]],
        [["grin", "Ne fais pas cette tête. Ah, pardon. Tu n'en as pas."], ["enos", "Anomalie notée. Elle sera corrigée."]],
      ],
      "end.loss": [
        [["enos", "Rideau, le clown. Range tes ballons."], ["grin", "Tu as gagné la partie. Pas le public."]],
        [["enos", "Mat. Tu peux remonter ton ressort et rentrer chez toi."], ["grin", "… Rideau. Mais je reviens. Je reviens toujours."]],
      ],
      "end.draw": [
        [["grin", "Nulle ! Le pire final possible : personne ne rit, personne ne pleure."], ["enos", "Toi, tu ne fais rire personne de toute façon."]],
      ],
    },
  };
  const key = (id) => String(id || "").replace(/^r_/, "");
  const has = (bot, opp) => !!RIVALS[key(bot) + "|" + key(opp)];
  /** échange tiré sans remise pour (bot, adversaire, événement) ; null s'il n'y en a pas */
  function pick(bot, opp, ev) {
    const k = key(bot) + "|" + key(opp), list = (RIVALS[k] || {})[ev];
    if (!list || !list.length) return null;
    const bk = k + "|" + ev, all = list.map((_, i) => i);
    let bags = (E.settings && E.settings.get("rivals.bags", {})) || {}, bag = (bags[bk] || []).filter((i) => i < list.length);
    if (!bag.length) { bag = all.sort(() => Math.random() - 0.5); if (bag.length > 1 && bag[0] === bags[bk + "!"]) bag.push(bag.shift()); }
    const i = bag.shift();
    if (E.settings) E.settings.set("rivals.bags", { ...bags, [bk]: bag, [bk + "!"]: i });
    return list[i];
  }
  /**
   * Joue un échange de rivalité dans la partie g. who : {idBot: I (bulle du chat des bots)}. Chaque réplique s'affiche puis est dite (voix enregistrée)
   * ou laissée le temps d'être lue ; le bavardage ordinaire se tait pendant l'échange. -> true si un échange a été lancé.
   */
  function play(g, bot, opp, ev, who) {
    if (!g || g.rivalBusy) return false;                                              // une scène est en cours (rencontre, autre échange) : on ne parle pas par-dessus
    const ex = pick(bot, opp, ev);
    if (!ex) return false;
    const tok = g.token, alive = () => !g.token || g.token === tok;
    if (E.botChat && E.botChat.hush) E.botChat.hush(60000);
    g.rivalBusy = true;
    (async () => {
      const voice = E.meetVoice && E.meetVoice.ready(ex.map(([b, t]) => [b, t]));
      if (voice && E.musicDuck) E.musicDuck(true);
      for (const [b, t] of ex) {
        if (!alive()) break;
        const I = who[key(b)];
        if (I && I.tell) I.tell(t);
        await E.sleep(350 + Math.min(800, t.length * 12));
        if (voice) { if (!(await E.meetVoice.say(b, t))) break; await E.sleep(250); }
        else await E.sleep(1100 + t.length * 38);                                    // temps de lecture
      }
      if (voice && E.musicDuck) E.musicDuck(false);
      g.rivalBusy = false;
      if (E.botChat && E.botChat.hush) E.botChat.hush(600);
    })();
    return true;
  }
  E.botRivals = { RIVALS, has, pick, play, key };
})();
