"use strict";
// DÉFIS : tous les modes de CHESS (PC) sur le téléphone, sans PC. Le moteur (Stockfish.js dans un Worker) joue, juge chaque coup et ETO hunte les sacrifices.
//   ✦ ETO  · Défi E.N.O.S. (niveau réglable) · Cours avec ETO (un bot + coach) · Speedrun (ETO vs bot) · Choc des Titans (E.N.O.S. vs ETO) · Boss final (Stockfish)
// Chaque coup reçoit un jugement (Brillant … Gaffe) calculé comme sur le PC (chess_brain.js). Tout est local.
(() => {
  const E = window.ENOS, esc = E.esc;
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const COL = { forced: "#9aa7bd", miss: "#ff6b7d", brilliant: "#1acfd6", book: "#a8896c", best: "#7bd64d", excellent: "#9ecc38", good: "#739e66", inaccuracy: "#f5c542", mistake: "#f5a524", blunder: "#ff4d63" };
  const powerOfElo = (e) => Math.max(1, Math.min(100, Math.round(e <= 1500 ? 1 + (e - 250) / 1250 * 49 : 50 + (e - 1500) / 1700 * 50)));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ELOS = [400, 600, 800, 1000, 1200, 1500, 1800, 2200, 2600, 3200];

  const MODES = [
    { id: "brillant", t: "ETO", s: "3650 Elo · chasse les coups brillants", human: true },
    { id: "enos", t: "Défi E.N.O.S.", s: "Ton niveau, de 250 à 3200 Elo", human: true },
    { id: "coach", t: "Cours avec ETO", s: "Toi contre un bot · ETO commente", human: true },
    { id: "speedrun", t: "Speedrun", s: "ETO contre un bot", human: false },
    { id: "titans", t: "⚔ Choc des Titans", s: "E.N.O.S. contre ETO", human: false, duel: true },
    { id: "boss", t: "👑 Boss final", s: "Stockfish 19 plein régime", human: false },
    { id: "nasko", t: "🎭 Nasko", s: "Le bot qui joue comme La_Loi_De_Fortes", human: true, style: true },
    { id: "lelex", t: "🎭 Lelex", s: "Le bot qui joue comme Lepoissonsteve80", human: true, style: true },
    { id: "penoire", t: "🎭 Nasko (pénoire)", s: "2500 Elo · chasseur de brillants !!", human: true },
    { id: "vinasko", t: "🎙 Vinymo & Nasko", s: "3320 Elo · ils réfléchissent à voix haute", human: true },
    { id: "void", t: "🌑 V.O.I.D.", s: "2000 Elo · ses pièces sont invisibles", human: true },
    { id: "tik", t: "⏱ T.I.K.", s: "1900 Elo · 10 s par coup, sinon il joue pour toi", human: true },
    { id: "glorius", t: "GLORIUS", s: "3910 · le commandant, aucune pitié", human: true },
    { id: "grin", t: "G.R.I.N.", s: "3000 Elo visés · paradoxes tactiques et sacrifices vérifiés", human: true },
    { id: "titan", t: "T.I.T.A.N.", s: "2600 Elo visés · restriction et blocus", human: true },
    { id: "echo", t: "E.C.H.O.", s: "adaptatif · il apprend tes habitudes", human: true },
    { id: "naskurieux", t: "🕶 Naskurieux", s: "GM à 1 Elo · +200 Elo par erreur adverse ou meilleur coup", human: true },
    ...(E.aiBots ? E.aiBots.ids.map((id) => ({ id, t: (E.aiBots.def[id].player ? "♟ " : "🤖 ") + E.aiBots.def[id].name, s: E.aiBots.def[id].elo + " Elo · " + E.aiBots.def[id].tag, human: true, style: true, ai: true })) : []),
    { id: "roster", t: "🎭 Bots (" + (E.botRoster ? E.botRoster.list.length : 0) + ")", s: "De 1 Elo à Magnus Carlsen · par catégorie", human: true },
    ...(E.botRoster ? E.botRoster.list.filter((b) => !b.link).map((b) => ({ id: b.id, t: "♟ " + b.name, s: (b.adapt ? "ton niveau" : b.elo + " Elo") + " · " + b.sub, human: true, style: true, roster: true })) : []),
    { id: "ghorghor", t: "👁 GhorGhor", s: "1400 Elo… tant qu'il garde ses pièces", human: true },
    { id: "naskoprime", t: "🕶 Nasko Prime", s: "2850 Elo · il ne mate jamais : il veut le PAT (et le pat réveille E.N.O.S.)", human: true },
    { id: "naskolit", t: "😴 Naskolit", s: "GM · 3200 Elo, perd 100 Elo à chaque erreur… ou meilleur coup adverse", human: true },
    { id: "raph", t: "👔 Raph", s: "Co-fondateur de DualPulse · 800 Elo… tant que tout va bien", human: true },
    { id: "jester", t: "🃏 Le Jester", s: "Une roue tire son Elo au sort (1-3200) tous les 10 coups", human: true },
    { id: "x4a", t: "⚔ Arène 1v1v1v1", s: "Chess ×4 · 4 bots, chacun pour soi", human: false, x4: 0 },
    { id: "x4b", t: "⚔ Arène 2v2", s: "Chess ×4 · 2 équipes de 2 bots", human: false, x4: 1 },
    { id: "teams", t: "👥 Équipes · 2v1 3v1 4v1 2v2 3v2 4v2", s: "Joueurs, bots et chat bots par camp · chacun son tour", human: false, teams: true },
    { id: "combat", t: "⚔ Combat de bots", s: "Nasko vs Pénoire, Lelex vs ETO… tu choisis", human: false, duel: true },
    { id: "ebe", t: "ETO vs E.N.O.S.", s: "Combat spectateur · enregistré", human: false, duel: true },
    { id: "ebs", t: "ETO vs Stockfish 19", s: "Combat spectateur · enregistré", human: false, duel: true },
    { id: "ebd", t: "ETO + E.N.O.S. vs Stockfish 19", s: "Duo contre le boss · enregistré", human: false, duel: true },
  ];

  const TAUNT = {
    brilliant: ["%s sacrifie sans trembler… ça va faire mal.", "Un sacrifice ! %s voit plus loin que tout le monde.", "!! %s sort la pièce que personne n'attendait."],
    blunder: ["%s vient de gaffer. Je ne dis rien. Si, je dis tout.", "Aïe : %s offre la partie sur un plateau.", "Erreur grave de %s. Ça se paie."],
    mistake: ["%s lâche un peu de terrain.", "Pas terrible, ce coup de %s."],
    mate: ["Mat. Fin de la discussion.", "C'est plié : échec et mat."],
    draw: ["Nulle. Personne ne gagne, tout le monde a appris."],
    best: ["Le coup juste, sans bavure.", "Précis."],
  };
  // mêmes commentaires quand le joueur s'appelle « Toi » (nom par défaut) : à la 2e personne (« Toi vient de gaffer » sinon)
  const TAUNT_YOU = {
    brilliant: ["Tu sacrifies sans trembler… ça va faire mal.", "Un sacrifice ! Tu vois plus loin que tout le monde.", "!! Tu sors la pièce que personne n'attendait."],
    blunder: ["Tu viens de gaffer. Je ne dis rien. Si, je dis tout.", "Aïe : tu offres la partie sur un plateau.", "Erreur grave de ta part. Ça se paie."],
    mistake: ["Tu lâches un peu de terrain.", "Pas terrible, ce coup."],
  };
  const taunt = (k, who) => (who === "Toi" && TAUNT_YOU[k] ? pick(TAUNT_YOU[k]) : pick(TAUNT[k]).replace("%s", who));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  E.suite.register({
    id: "defis", group: "chess", title: "Défis", sub: "ETO, E.N.O.S., Titans, Boss",
    icon: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5L18 3h3v3l-3.5 3.5M5 14l4 4"/>',
    build(el, A) {
      const B = E.board, K = E.brain, L = E.chessLocal, $ = (s) => el.querySelector(s);
      const name = (who) => (who === "eto" ? "ETO" : who === "enos" ? "E.N.O.S." : who);
      let g = null;                                                        // partie en cours
      let STY = window.ENOS_STYLE || null;                                  // profils de style (data/style_bots.js)
      const ALIEN = { "": "e2e4", "e2e4 c7c6": "d2d4", "e2e4 c7c6 d2d4 d7d5": "b1c3", "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4": "c3e4", "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6": "e4g5",
        "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6 e4g5 h7h6": "g5f7" };
      if (!STY) { const sc = document.createElement("script"); sc.src = (E.assetBase || "") + "data/style_bots.js"; sc.onload = () => { STY = window.ENOS_STYLE; }; document.head.appendChild(sc); }

      // combattants : modèle de joueur (talk = personnage qui parle dans la chat box)
      const AIP = window.ENOS_AIPROF || {}, prof = (id) => AIP[id] || (STY && STY[id]) || null;
      const eloOf = (id) => (prof(id) ? prof(id).eloEst : 1000);
      const FIGHT = {
        nasko: () => ({ kind: "style", style: "nasko", elo: eloOf("nasko"), name: "Nasko", talk: "nasko" }),
        penoire: () => ({ kind: "penoire", elo: 2500, name: "Nasko (pénoire)", talk: "penoire" }),
        lelex: () => ({ kind: "style", style: "lelex", elo: eloOf("lelex"), name: "Lelex", talk: "lelex" }),
        eto: () => ({ kind: "eto", elo: (E.TOP_ELO || 3650), top: true, name: "ETO", talk: "eto" }),
        enos: () => ({ kind: "sf", elo: (E.TOP_ELO || 3650), power: 100, top: true, hunt: true, name: "E.N.O.S.", talk: "enos" }),
        stockfish: () => ({ kind: "sf", elo: 3650, power: 100, pure: true, name: "Stockfish 19" }),
        naskurieux: () => ({ kind: "sf", elo: 1, name: "Naskurieux", talk: "naskurieux", title: "GM", gain: true }),       // GM à 1 Elo : +200 à chaque inexactitude / erreur / gaffe de l'adversaire
        void: () => ({ kind: "sf", elo: 2000, name: "V.O.I.D.", talk: "void", title: "MI", fog: true }),                 // BOTS MAISON (js/house_bots.js) : brouillard de guerre
        tik: () => ({ kind: "sf", elo: 1900, name: "T.I.K.", talk: "tik", tik: 10 }),                                      // 10 s par coup pour l'adversaire
        glorius: () => ({ kind: "persona", persona: "glorius", elo: 3910, name: "GLORIUS", talk: "glorius", title: "GM" }),            // GLORIUS (1.165) : le commandant, moteur sans bridage (js/persona_engine.js), thème noir et or (js/glorius.js)
        grin: () => ({ kind: "persona", persona: "grin", elo: 3000, name: "G.R.I.N.", talk: "grin" }),                   // ROSTER PRINCIPAL (js/persona_engine.js, js/persona_bots.js, js/persona_talk.js) — en test (laboratoire)
        titan: () => ({ kind: "persona", persona: "titan", elo: 2600, name: "T.I.T.A.N.", talk: "titan" }),
        echo: () => ({ kind: "persona", persona: "echo", elo: 1800, name: "E.C.H.O.", talk: "echo" }),                   // Elo réel calculé au lancement (profil du joueur)
        vinasko: () => ({ kind: "vn", elo: 3320, name: "Vinymo & Nasko", talk: "vinasko", title: "GM" }),                // deux voix qui discutent chaque coup à voix haute (js/duo.js)
        naskoprime: () => ({ kind: "stale", elo: 2850, name: "Nasko Prime", talk: "naskoprime", title: "GM" }),          // 2850 : il veut que l'adversaire le mette PAT (js/stale_bot.js) — pat du joueur = boss E.N.O.S.
        naskolit: () => ({ kind: "sf", elo: 3200, name: "Naskolit", talk: "naskolit", title: "GM", lose: true }),             // GM à 3200 Elo : -100 à chaque imprécision (ou pire) de sa part et à chaque meilleur coup de l'adversaire ; il ne parle pas
        jester: () => ({ kind: "sf", elo: 1600, name: "Le Jester", talk: "jester", wheel: true }),
        raph: () => ({ kind: "sf", elo: 800, name: "Raph", talk: "raph", raph: 1 }),                                          // 800 -> 1200 s'il perd l'avantage -> E.N.O.S. prend le relais s'il est en train de perdre                         // la roue tire son Elo (1-3200) avant son 1er coup puis tous les 10 de ses coups
        ghorghor: () => ({ kind: "style", style: "lelex", elo: 1400, skill: { mistake: 0.12, blunder: 0.05 }, name: "GhorGhor", talk: "ghorghor", transform: true }),   // style Lelex ; 3 pièces mineures perdues -> GhorGhor le vrai
      };
      (E.aiBots ? E.aiBots.ids : []).forEach((id) => { FIGHT[id] = () => ({ kind: "style", style: id, elo: eloOf(id), name: E.aiBots.def[id].name, talk: id }); });
      const RB = E.botRoster ? E.botRoster.list.filter((b) => !b.link) : [];                // échelle des 85 bots (les adaptatifs prennent ton niveau à chaque partie)
      RB.forEach((b) => { FIGHT[b.id] = () => { const e = b.adapt ? E.botRoster.adaptElo() : b.real || b.elo; return { kind: b.witty ? "witty" : "style", style: b.id, elo: e, name: b.name, talk: b.id, roster: b.id, ...(b.adapt ? { skill: E.botRoster.skillOf(e) } : {}) }; }; });
      const FIGHT_HUMAN = ["nasko", "lelex", "penoire", "vinasko", "void", "tik", "glorius", "grin", "titan", "echo", "naskurieux", "ghorghor", "naskolit", "naskoprime", "jester", "raph", ...(E.aiBots ? E.aiBots.ids : []), ...RB.map((b) => b.id)];
      const tt = (p) => (E.botChat && p && p.elo ? E.botChat.titleOf(p.elo, p.title) : "");
      const tbadge = (p) => (E.botChat ? E.botChat.badge(tt(p)) : "");
      const FIGHT_NAMES = { ...Object.fromEntries((E.aiBots ? E.aiBots.ids : []).map((id) => [id, E.aiBots.def[id].name])), ...Object.fromEntries(RB.map((b) => [b.id, b.name])), nasko: "Nasko", penoire: "Nasko (pénoire)", vinasko: "Vinymo & Nasko", lelex: "Lelex", ghorghor: "GhorGhor", naskurieux: "Naskurieux", naskolit: "Naskolit", naskoprime: "Nasko Prime", jester: "Le Jester", eto: "ETO", enos: "E.N.O.S.", stockfish: "Stockfish" };
      // ARÈNES des combats de bots : un personnage a la sienne (thème + musique). Deux combattants qui en ont chacun une : le joueur choisit (feuille du combat).
      const ARENA_NAME = { enos: "Arène E.N.O.S.", eto: "Arène ETO", grin: "Arène G.R.I.N.", glorius: "Arène GLORIUS", srift: "Faille de l'invocateur" };
      const rlOk = () => !!(E.rl && E.rl.allowed());                               // pack Rocket League (1.175) : offres privées seulement (js/rl.js)
      const lolOk = () => !!(E.lol && E.lol.allowed());                            // pack League of Legends (1.176) : offres privées seulement (js/lol.js)
      // 1.177 : les packs Rocket League / League of Legends ne sont plus des « thèmes » : ils suivent le SKIN choisi (Réglages › Échiquier) et s'ajoutent à la musique.
      // Seule la musique de la Faille (« srift », usage perso) reste au choix de la musique, en privé.
      const PRIV = { srift: lolOk }, privOk = (v) => !PRIV[v] || PRIV[v]();
      const packOn = () => E.settings.get("pack.theme", true) !== false || E.settings.get("pack.sound", true) !== false;
      const packId = () => !packOn() ? "" : (E.rl && E.rl.active && E.rl.active() ? "rl" : E.lol && E.lol.active && E.lol.active() ? "lol" : "");
      const packLook = () => !!(g && g.pack && E.settings.get("pack.theme", true) !== false);   // le thème du pack prend l'écran : les thèmes des bots n'apportent alors que leur musique
      const bottom = () => (g ? g.me || (g.flip ? "b" : "w") : "w");                       // « nous » = le camp du bas (en combat de bots : le bot du bas)
      const ARENAS = [["auto", "Automatique (celle d'un combattant)"], ["enos", "Arène E.N.O.S. · HUD rouge + son thème"], ["eto", "Arène ETO · néon noir et bleu (ou ciel : Réglages) + son thème"],
        ["grin", "Arène G.R.I.N. · cirque + sa musique"], ["glorius", "Arène GLORIUS · noir et or, frises grecques + « Thermopylae »"], ["ost", "Arène classique · OST « Lethe » (suit l'intensité de la partie)"], ["srift", "Faille de l'invocateur · musique de League of Legends (privé)"], ["none", "Sans arène (plateau classique, sans musique)"]];
      // MUSIQUE ET THÈME VISUEL d'une partie (feuille de lancement, réglage « defi.theme ») : chaque musique arrive avec son habillage.
      // « auto » = comme avant (le thème du bot affronté, sinon ETO compagnon, sinon l'OST « Lethe » si elle est activée dans les Réglages).
      const THEMES = [["auto", "Automatique · le thème du bot (sinon OST « Lethe »)"], ["ost", "Classique · OST « Lethe »"], ["glorius", "GLORIUS · noir et or, frises grecques"],
        ["enos", "E.N.O.S. · HUD rouge"], ["eto", "ETO · néon noir et bleu"], ["grin", "G.R.I.N. · cirque"], ["srift", "League of Legends · musique de la Faille de l'invocateur (privé)"], ["perso", "Ta musique · le fichier choisi dans Thème"], ["off", "Aucun · plateau classique, sans musique"]];
      const THEME_HINT = { auto: "Contre E.N.O.S., ETO, G.R.I.N. ou GLORIUS : son arène. Sinon, l'OST « Lethe » (Réglages → OST de partie).", ost: "Plateau classique. Calme en ouverture, la musique monte quand ça chauffe (échecs, prises, brillants, gaffes, mat en vue).",
        glorius: "Fond noir, or animé, frises grecques sur les bords, « Thermopylae » en musique.", enos: "HUD rouge vif et le thème d'E.N.O.S.", eto: "Noir profond, néons cyan et bleu et le thème d'ETO (ou le ciel : Réglages).", grin: "La musique de cirque de G.R.I.N.", srift: "La musique de la Faille de l'invocateur (League of Legends, usage perso). Le skin du pack, ses sons et son thème se règlent à part : Réglages › Échiquier.", perso: "Le morceau que tu as choisi (Échecs › Thème › Musique), en boucle.", off: "Rien : plateau classique, silence." };
      E.defiThemes = () => themeList().map((t) => [t[0], t[1], THEME_HINT[t[0]] || ""]);                     // écran « Thème » (js/m_theme.js)
      const themeList = () => THEMES.filter((t) => privOk(t[0]));
      const themePick = () => { const v = E.settings.get("defi.theme", "auto"); return themeList().some((t) => t[0] === v) ? v : "auto"; };
      /** arène retenue : celle choisie, sinon (auto) celle des Blancs, puis celle des Noirs ; "" = aucune */
      const arenaOf = (o) => (o.arena === "none" ? "" : o.arena === "ost" ? "ost" : PRIV[o.arena] ? (privOk(o.arena) ? o.arena : "") : ARENA_NAME[o.arena] ? o.arena : [o.cw, o.cb].find((k) => ARENA_NAME[k]) || "");
      const PRESETS = [["nasko", "penoire", "Nasko vs Pénoire"], ["lelex", "eto", "Lelex vs ETO"], ["penoire", "eto", "Pénoire vs ETO"], ["lelex", "penoire", "Lelex vs Pénoire"], ["nasko", "lelex", "Nasko vs Lelex"],
        ["penoire", "enos", "Pénoire vs E.N.O.S."], ["naskurieux", "penoire", "Naskurieux vs Pénoire"], ["naskolit", "penoire", "Naskolit vs Pénoire"], ["jester", "eto", "Le Jester vs ETO"], ["jester", "naskolit", "Le Jester vs Naskolit"], ["ghorghor", "eto", "GhorGhor vs ETO"], ["ghorghor", "nasko", "GhorGhor vs Nasko"], ["nasko", "nasko", "Nasko vs Nasko"], ["penoire", "penoire", "Pénoire vs Pénoire"], ["eto", "stockfish", "ETO vs Stockfish 19"]];

      // ---- accueil : sections, icônes + noms (les détails de chaque défi sont dans sa feuille de réglage)
      const AIIDS = E.aiBots ? E.aiBots.ids : [], botImg = (id) => (E.botChat && E.botChat.bots[id] && E.botChat.bots[id].img) || "";
      const DFN = { raph: ["Raph", "img/bots/raph.png"], brillant: ["ETO", "img/bots/eto.png"], enos: ["E.N.O.S.", "img/bots/enos.png"], coach: ["Cours avec ETO", "cc:knight_w"], boss: ["Stockfish 19", "img/bots/stockfish.png"], teams: ["Équipes", "cc:users"], speedrun: ["Speedrun", "cc:blitz"], titans: ["Choc des Titans", "cc:fork"], combat: ["Combat de bots", "cc:handshake"], ebe: ["Brillant vs E.N.O.S.", "cc:sword"], ebs: ["Brillant vs Stockfish", "cc:pin"], ebd: ["Duo vs Stockfish 19", "cc:skewer"], x4a: ["Arène ×4", "cc:fourway"], x4b: ["Arène 2v2", "cc:fourway"], nasko: ["Nasko"], vinasko: ["Vinymo & Nasko", "img/bots/vinasko.png"], void: ["V.O.I.D.", "img/bots/void.png"], tik: ["T.I.K.", "img/bots/tik.png"], grin: ["G.R.I.N.", "img/bots/grin.png"], glorius: ["GLORIUS", "img/bots/glorius.png"], titan: ["T.I.T.A.N.", "img/bots/titan.png"], echo: ["E.C.H.O.", "img/bots/echo.png"], lelex: ["Lelex"], penoire: ["Pénoire"], naskurieux: ["Naskurieux"], ghorghor: ["GhorGhor"], naskolit: ["Naskolit"], naskoprime: ["Nasko Prime", "img/bots/naskoprime.png"], jester: ["Le Jester"] };
      // TOUT est un bot : on range par FAMILLES (pas une catégorie « Bots ») — les bots inventés pour E.N.O.S., les LÉGENDES (ordis surpuissants), puis les autres
      const RBI = (c) => (E.botRoster ? E.botRoster.list.filter((b) => b.cat === c).map((b) => b.id) : []), LEG_R = ["r_mittens", "r_pal_9000", "r_skyweb", "r_chessgpt"];
      // anciens bots maison (js/house_bots.js) : V.O.I.D. et T.I.K. ne sont plus dans le roster principal ; visibles seulement dans le LABORATOIRE en attendant leur passage dans les variantes
      const HOUSE = {
        void: "<b style=\"color:#a58cff\">V.O.I.D.</b> joue dans le <b>brouillard</b> : ses pièces sont <b>invisibles</b>. Tu ne vois que son roi, la dernière pièce qu'il a bougée, celles qui te mettent en échec… et celles que <b>tes pièces peuvent prendre</b>. Ses coups sont masqués jusqu'à la fin. 2000 Elo.",
        tik: "<b style=\"color:#ffb020\">T.I.K.</b> ne te laisse que <b>10 secondes par coup</b>. Si ton temps tombe, <b>c'est lui qui joue ton coup</b>… au hasard. 1900 Elo.",
      };
      // LABORATOIRE : bots en test (roster principal en cours de validation, anciens bots à déplacer) — invisibles tant que le réglage « bots.lab » est coupé (Espace CEO)
      const LAB = "Laboratoire · bots en test", labOn = () => !!E.settings.get("bots.lab", false);
      const DFG = [["Bots E.N.O.S.", ["brillant", "enos", "vinasko", "raph", "nasko", "lelex", "penoire", "naskurieux", "ghorghor", "naskolit", "naskoprime", "jester"]],
        ["Roster", ["glorius", "grin", "titan", "echo"]],                                                     // roster principal : sorti du laboratoire (1.154, validé par le propriétaire)
        ["Légendes", ["boss", "drawfish", "obsidian", "plenty", "caissa", "viridithas", "lc0", "berserk", "ethereal", "koivisto", ...LEG_R]],
        ["Joueurs pro", RBI("pro")], ["Streamers", RBI("str")], ["Célébrités", RBI("cel")], ["IA", ["claude", "gpt", "gemini", "deepseek", "maia1100", "maia1500", "maia1900"]],
        ["Débutants", RBI("deb")], ["Intermédiaires", RBI("int")], ["Avancés", RBI("adv")], ["Maîtres", RBI("mai")],
        ["Chats & spéciaux", RBI("spe").filter((id) => !LEG_R.includes(id))], ["Coachs", ["coach", ...RBI("coa")]], ["Adaptatifs", RBI("ada")], ["Odyssée", RBI("ody")],
        ["En équipe", ["teams"]], ["Spectacle", ["speedrun", "titans", "combat", "ebe", "ebs", "ebd", "x4a", "x4b"]], [LAB, ["void", "tik"]]];
      // vraies personnes (décision du 15 décembre 2026) : Nasko Prime (le propriétaire) reste dans les éditions privées
      const PRIV_ONLY = new Set(["naskoprime"]), shownMode = (id) => MODES.some((x) => x.id === id) && (!PRIV_ONLY.has(id) || !E.plans || E.plans.isPrivate());
      function dfHome() {
        let n = 0;
        const BIG = ["Bots E.N.O.S.", "Roster", "Légendes", "En équipe", "Spectacle"];                // les familles de bots nombreuses : grille serrée (4 par ligne, Elo sous le nom)
        return DFG.filter(([title]) => title !== LAB || labOn()).map(([title, ids]) => `<section class="hub-sec"><h4><span>${title}</span><small class="df-cnt">${ids.filter((id) => shownMode(id)).length}</small></h4><div class="hub-grid${BIG.includes(title) ? "" : " dense"}">${ids.filter((id) => shownMode(id)).map((id) => {
          const m = MODES.find((x) => x.id === id), d = DFN[id] || [m.t.replace(/^[^\p{L}\p{N}]+/u, "")], src = d[1] || botImg(id), name = d[0], ic = src && src.startsWith("cc:") ? `<img class="hub-cc" src="img/menu/cc_${src.slice(3)}.png" alt="">` : src ? `<img class="hub-cc hub-av" src="${src}" alt="" loading="lazy">` : `<span class="hub-ini">${esc(name.slice(0, 2).toUpperCase())}</span>`;
          const rb = E.botRoster && E.botRoster.byId[id], ad = E.aiBots && E.aiBots.def[id], elo = rb ? (rb.adapt ? "ton niveau" : (rb.title ? rb.title + " " : "") + rb.elo) : ad ? ad.elo : "";
          return `<button class="df-mode hub-tile" data-m="${id}" style="--i:${Math.min(n++, 24)}"><span class="hub-ic">${ic}</span><b>${esc(name)}</b>${elo !== "" ? `<small class="df-elo">${elo}</small>` : ""}</button>`;
        }).join("")}</div></section>`).join("");
      }
      el.innerHTML = `
        <div id="df-home">
          <div id="df-secs">${dfHome()}</div>
          <div class="card" id="df-dcard" hidden><h3>Parties en différé en cours</h3><div id="df-daily" class="list"></div></div>
          <div class="card"><h3>Parties récentes<span class="sp" id="df-hn"></span></h3><div id="df-hist" class="list"></div></div>
        </div>
        <div id="df-game" hidden>
          <button class="back" id="df-back" style="margin-bottom:8px">◂ DÉFIS</button>
          <div class="card" style="padding:12px">
            <div id="df-botchat" hidden></div>
            <div id="df-botlog" hidden></div>
            <div class="df-pl" id="df-top"></div>
            <div class="ch-evalbar"><i id="df-eval"></i><b id="df-evt">0,0</b></div>
            <div id="df-board"></div>
            <div class="df-pl" id="df-bot"></div>
            <div id="df-botchat2" hidden></div>
            <div class="df-judge" id="df-judge" hidden></div>
            <div class="ch-say" id="df-say" hidden></div>
            <div class="ch-moves" id="df-moves"></div>
            <div class="ch-top" style="margin-top:6px"><span id="df-status" class="muted"></span></div>
            <div class="row" id="df-btns"></div>
          </div>
        </div>`;

      // SCÈNE DE JEU (téléphone, css/play_feel.css) : tant qu'une partie est à l'écran, <html> porte « ingame » — plateau bord à bord, bulle du bot à hauteur
      // fixe (le plateau ne bouge plus quand il parle), barre d'onglets masquée, actions sur une ligne. Suit l'attribut hidden de la partie et du module, et l'onglet actif.
      const stage = () => { const on = !$("#df-game").hidden && !el.closest("[hidden]") && (!E.ui || !E.ui.tab || E.ui.tab() === "tools"), was = document.documentElement.classList.contains("ingame");
        document.documentElement.classList.toggle("ingame", on); if (on && !was) { const sc = el.closest(".scroll"); if (sc) sc.scrollTop = 0; } };
      try { const mo = new MutationObserver(stage); mo.observe($("#df-game"), { attributes: true, attributeFilter: ["hidden"] }); const sub = el.closest(".subview"); if (sub) mo.observe(sub, { attributes: true, attributeFilter: ["hidden"] }); if (E.on) E.on("tab", stage); } catch (e) { /* page sans scène (PC) */ }

      // ------------------------------------------------------------------ accueil
      const hist = () => E.settings.get("defi.hist", []);
      function paintHist() {
        const h = hist().slice().reverse();
        $("#df-hn").textContent = h.length ? h.length + " partie" + (h.length > 1 ? "s" : "") : "";
        $("#df-hist").innerHTML = h.length ? h.map((x, i) => `<div class="it"><span class="n">${esc(x.title)}<small>${esc(x.result)} · ${x.plies} coups · ✦ ${x.brill} brillant${x.brill > 1 ? "s" : ""}${x.acc != null ? " · précision " + x.acc + " %" : ""} · ${new Date(x.t).toLocaleDateString("fr-FR")}</small></span>${x.mv ? `<button class="mini" data-rev="${h.length - 1 - i}">▶ REVOIR</button>` : ""}${x.mv && x.mv.length >= 8 && E.gameReview ? `<button class="mini" data-bilan="${h.length - 1 - i}">BILAN</button>` : ""}${x.mv && E.chessEdit ? `<button class="mini" data-edit="${h.length - 1 - i}">🎬</button>` : ""}<button class="mini" data-pgn="${h.length - 1 - i}">PGN</button></div>`).join("") : '<p class="muted">Aucune partie pour l\'instant.</p>';
      }
      $("#df-hist").onclick = (e) => {
        const r = e.target.closest("[data-rev]"); if (r) return replay(hist()[+r.dataset.rev]);
        const bl = e.target.closest("[data-bilan]"); if (bl && E.gameReview) return review(hist()[+bl.dataset.bilan]);
        const ed = e.target.closest("[data-edit]"); if (ed && E.chessEdit) return E.chessEdit.open(hist()[+ed.dataset.edit]);
        const b = e.target.closest("[data-pgn]"); if (b) A.copy(hist()[+b.dataset.pgn].pgn || "");
      };
      const wireTiles = () => el.querySelectorAll(".df-mode").forEach((b) => (b.onclick = () => { const m = MODES.find((x) => x.id === b.dataset.m); if (m && m.x4 !== undefined && E.royale) return E.royale.open(m.x4); setup(b.dataset.m); }));
      wireTiles();
      E.defisHome = () => { const x = el.querySelector("#df-secs"); if (x) { x.innerHTML = dfHome(); wireTiles(); } };          // laboratoire allumé / coupé (Espace CEO)

      /** ÉCHELLE DES BOTS : catégories, avatars, Elo -> la fiche du bot choisi */
      function rosterPicker() {
        const BR = E.botRoster; if (!BR) return;
        const html = BR.CATS.map(([c, title]) => { const bs = BR.list.filter((b) => b.cat === c); return bs.length ? `<h4 class="ro-cat">${title} <small>${bs.length}</small></h4><div class="ro-grid">${bs.map((b) => `<button class="ro-bot" data-b="${b.id}"><img src="${b.img}" alt=""><b>${esc(b.name)}</b><small>${b.adapt ? "ton niveau (" + BR.adaptElo() + ")" : (b.title ? b.title + " · " : "") + b.elo + " Elo"}</small></button>`).join("")}</div>` : ""; }).join("");
        const s = E.ui.sheet({ title: "Bots · de 1 Elo à Magnus", html: `<div class="ro-pick">${html}</div>`, options: [{ label: "FERMER" }] });
        s.querySelectorAll(".ro-bot").forEach((b) => (b.onclick = () => { E.vibrate && E.vibrate(8); setup(b.dataset.b); }));          // la fiche remplace le sélecteur (fermeture instantanée)
      }
      function setup(id) {
        if (id === "roster") return rosterPicker();
        const m = MODES.find((x) => x.id === id);
        let color = "w", elo = E.settings.get("defi.elo", 1200), pow = E.settings.get("chess.power", 55), boss = "eto";
        const colorSeg = `<div class="seg" id="su-col" style="margin-bottom:14px"><button data-c="w" class="on">BLANCS</button><button data-c="b">NOIRS</button><button data-c="r">AU HASARD</button><i class="seg-ind"></i></div>`;
        let body = "", teamWire = null;
        if (id === "brillant") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5">ETO joue à 3650 Elo, le niveau de Stockfish 19, et <b>cherche chaque sacrifice gagnant</b> pour le jouer. Essaie de faire aussi bien : un sacrifice qui garde l'avantage est un coup <b style="color:#1acfd6">brillant !!</b></p>` + colorSeg;
        else if (id === "enos") body = colorSeg + `<label class="fld">Puissance d'E.N.O.S. <b id="su-pe"></b></label><input type="range" id="su-pw" min="1" max="100" value="${pow}" style="width:100%;accent-color:var(--red);margin-bottom:8px">`;
        else if (id === "coach") body = colorSeg + `<label class="fld">Niveau du bot</label><select id="su-elo" class="sel">${ELOS.map((e) => `<option value="${e}" ${e === elo ? "selected" : ""}>Bot ${e} Elo</option>`).join("")}</select>`;
        else if (id === "speedrun") body = `<label class="fld">Niveau du bot</label><select id="su-elo" class="sel">${ELOS.map((e) => `<option value="${e}" ${e === elo ? "selected" : ""}>Bot ${e} Elo</option>`).join("")}</select>`;
        else if (id === "titans") body = `<p class="muted" style="line-height:1.5">E.N.O.S. contre ETO, commenté en direct.</p>`;
        else if (id === "penoire") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5">La version <b>pénoire</b> de Nasko : <b>2500 Elo</b>, il <b style="color:#1acfd6">cherche chaque sacrifice brillant !!</b> comme ETO, ne répète jamais et ne t'épargne pas… Il a toujours un mot pour toi à la fin.</p>` + colorSeg;
        else if (E.personaPlay && E.personaPlay.has(id)) body = E.personaPlay.sheet(id) + colorSeg;
        else if (HOUSE[id]) body = `<p class="muted" style="margin-bottom:12px;line-height:1.5">${HOUSE[id]}</p>` + colorSeg;
        else if (id === "vinasko") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5"><b style="color:#5aa8ff">Vinymo</b> et <b style="color:#ff6378">Nasko</b> jouent <b>à deux</b>, à <b>3320 Elo</b>, et <b>réfléchissent à voix haute</b> : l'un propose un coup, l'autre le démonte (« bah non, regarde… ») et trouve mieux. Tu entends tout. Leurs voix se coupent dans Réglages → « Voix des bots aux échecs ».</p>` + colorSeg;
        else if (id === "naskurieux") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5">L'agent <b>Naskurieux</b> est <b>Grand Maître</b>… mais il démarre à <b>1 Elo</b>. À chaque <b>imprécision, erreur ou gaffe</b> de ton adversaire il gagne <b style="color:#1acfd6">+200 Elo</b>, et autant <b>chaque fois qu'il joue lui-même le meilleur coup</b>. Il joue de mieux en mieux : ne lui fais aucun cadeau.</p>` + colorSeg;
        else if (id === "naskoprime") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5"><b>Nasko Prime</b>, 2850 Elo, ne veut <b>ni gagner ni perdre</b> : il veut le <b>PAT</b>. Il prend l'avantage, il te <b>prend tout</b> sans jamais te mater, puis il <b>enferme ton roi</b> jusqu'à ce qu'il n'ait plus un seul coup. Et s'il se retrouve mal, c'est lui qui s'arrange pour que TU le mettes pat. Dans ses parties, n'importe quel pat <b style="color:#e0243c">réveille E.N.O.S.</b></p>` + colorSeg;
        else if (id === "naskolit") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5"><b>Naskolit</b> dort… et pourtant il est <b>Grand Maître à 3200 Elo</b>. Mais il <b>perd 100 Elo</b> à chaque imprécision (ou pire) qu'il commet, et à chaque fois que <b>tu trouves le meilleur coup</b>. Il ne dit pas un mot.</p>` + colorSeg;
        else if (id === "jester") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5">Le <b>Jester</b> lance une <b>roue</b> avant son premier coup puis tous les <b>10 coups</b> : elle lui attribue un Elo au hasard entre <b>1 et 3200</b>, et il joue à ce niveau jusqu'au prochain tour de roue.</p>` + colorSeg;
        else if (id === "ghorghor") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5"><b>GhorGhor</b> joue comme Lelex, niveau <b>1400</b>. Mais s'il perd <b>plus de 2 pièces mineures</b> (cavaliers, fous)… quelque chose se réveille. Face à un <b>gros morceau</b> (ETO, E.N.O.S., Stockfish), <b>une seule</b> suffit.</p>` + colorSeg;
        else if (id === "combat") {
          const LABN = { glorius: "GLORIUS", grin: "G.R.I.N.", titan: "T.I.T.A.N.", echo: "E.C.H.O.", ...(labOn() ? { void: "V.O.I.D. (labo)", tik: "T.I.K. (labo)" } : {}) };   // bots en test : aussi en combat quand le laboratoire est allumé
          const opt = (v) => Object.entries({ ...FIGHT_NAMES, ...LABN }).map(([k, n]) => `<option value="${k}" ${k === v ? "selected" : ""}>${n}</option>`).join(""), last = E.settings.get("defi.combat", ["nasko", "penoire"]);
          body = `<p class="muted" style="margin-bottom:10px;line-height:1.5">Spectacle : choisis les deux combattants, ils se parlent pendant la partie (chat), s'affrontent à fond et la partie est <b>enregistrée</b> pour le replay.</p>
            <div class="df-presets">${PRESETS.map((p, i) => `<button data-p="${i}">${p[2]}</button>`).join("")}</div>
            <div class="df-pick"><label>Blancs<select id="su-cw" class="sel">${opt(last[0])}</select></label><label>Noirs<select id="su-cb" class="sel">${opt(last[1])}</select></label></div>
            <label class="fld" style="margin-top:12px">Arène</label><select id="su-ar" class="sel">${ARENAS.filter((a) => privOk(a[0])).map(([v, n]) => `<option value="${v}" ${v === E.settings.get("defi.arena", "auto") ? "selected" : ""}>${n}</option>`).join("")}</select>
            <p class="muted" id="su-arh" style="font-size:12px;margin-top:6px;line-height:1.4"></p>`;
        }
        else if (id === "teams") {
          const lastT = E.settings.get("defi.team", { f: 0, t1: ["h:Toi", "nasko", "lelex", "eto"], t2: ["enos", "penoire", "naskolit", "lelex"] });
          const grp = (label, items) => `<optgroup label="${label}">${items.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join("")}</optgroup>`;
          const aiIds = E.aiBots ? E.aiBots.ids : [];
          const rosterHtml = grp("Joueurs (à tour de rôle sur le téléphone)", [["h:Toi", "Toi"], ["h:Joueur 2", "Joueur 2"], ["h:Joueur 3", "Joueur 3"], ["h:Joueur 4", "Joueur 4"]]) + grp("Bots Stockfish", ELOS.map((e) => ["bot:" + e, "Bot " + e + " Elo"]))
            + grp("Bots & personnages", Object.entries(FIGHT_NAMES).filter(([k]) => !aiIds.includes(k))) + (aiIds.length ? grp("Chat bots IA", Object.entries(FIGHT_NAMES).filter(([k]) => aiIds.includes(k))) : "");
          const FMT = [[2, 1], [3, 1], [4, 1], [2, 2], [3, 2], [4, 2]];
          body = `<p class="muted" style="margin-bottom:10px;line-height:1.5">Chaque camp est une <b>équipe</b> : ses membres jouent <b>à tour de rôle</b> (le 1er coup au 1er membre, le 2e au 2e…). Mélange à volonté <b>joueurs</b>, <b>bots</b> et <b>chat bots</b>. Jugements, replay et Chess Edit comme d'habitude.</p>
            <label class="fld">Format</label><select id="su-tf" class="sel" style="margin-bottom:10px">${FMT.map(([a, b], i) => `<option value="${i}" ${i === lastT.f ? "selected" : ""}>${a} contre ${b}</option>`).join("")}</select>
            <label class="fld">L'équipe n°1 (la plus nombreuse) joue</label>${colorSeg}<div id="su-tm"></div>`;
          teamWire = (sh) => {
            const box = sh.querySelector("#su-tm"), fsel = sh.querySelector("#su-tf");
            if (!box || !fsel) return;
            const draw = () => { const [a, b] = FMT[+fsel.value]; const cur = (n) => [...box.querySelectorAll("select[data-t='" + n + "']")].map((x) => x.value);
              const keep = { 1: cur(1), 2: cur(2) }, col = (n, k) => { const L = n === 1 ? a : b; return Array.from({ length: L }, (_, i) => `<label class="fld" style="margin-top:6px">Équipe ${n} · membre ${i + 1}</label><select class="sel" data-t="${n}" data-i="${i}">${rosterHtml}</select>`).join(""); };
              box.innerHTML = col(1) + col(2);
              [1, 2].forEach((n) => box.querySelectorAll("select[data-t='" + n + "']").forEach((x, i) => { const v = (keep[n][i] != null ? keep[n][i] : (n === 1 ? lastT.t1 : lastT.t2)[i]) || "bot:1200"; x.value = [...x.options].some((o) => o.value === v) ? v : "bot:1200"; })); };
            fsel.onchange = draw; draw();
          };
        }
        else if (m.roster) { const b = E.botRoster.byId[id], cat = (E.botRoster.CATS.find((c) => c[0] === b.cat) || [0, ""])[1];
          body = `<div class="ro-head"><img src="${b.img}" alt=""><div><b>${esc(b.name)}</b><small>${cat} · ${b.adapt ? "s'adapte à ton niveau : " + E.botRoster.adaptElo() + " Elo" : b.real ? "affiche " + b.elo + " Elo… joue à " + b.real : (b.title ? b.title + " · " : "") + b.elo + " Elo" + (b.witty ? "… sur le papier" : "")}</small></div></div>
            <p class="muted" style="margin-bottom:12px;line-height:1.5">${esc(b.sub)}. ${b.person ? "<b>Profil inspiré</b> de son jeu public — ce n'est pas la personne. " : ""}Un <b>profil de style</b> : livre d'ouvertures de son niveau, puis Stockfish joue à sa place avec des erreurs calibrées sur son Elo${b.elo <= 900 && !b.real ? " (et des coups au hasard)" : ""}.${b.adapt ? " Tu gagnes : il monte de 100 Elo ; tu perds : il descend de 100." : ""}${b.witty ? " <b style=\"color:#1acfd6\">Sauf qu'en vrai c'est un monstre</b> : il sort l'<b>Alien Gambit</b> dès que tu joues la Caro-Kann, puis il joue à <b>pleine puissance</b> et cherche à chaque coup le <b>sacrifice brillant !!</b> (comme ETO, avec encore plus de temps de calcul). Il a éteint des grands maîtres, Magnus Carlsen compris." : ""}</p>` + colorSeg; }
        else if (m.ai) body = `<p class="muted" style="margin-bottom:12px;line-height:1.5"><b>${m.t.slice(3)}</b> — ${E.aiBots.def[id].tag}. ${E.aiBots.def[id].player ? "<b>Profil inspiré</b> de son jeu public (répertoire d'ouvertures connu, style) — ce n'est pas la personne : Stockfish joue à sa place avec une force calibrée sur son niveau." : E.aiBots.def[id].native && E.nativeEngine && E.nativeEngine.has(E.aiBots.def[id].native) ? "<b>Le VRAI moteur</b> tourne sur ton téléphone (binaire natif, plusieurs cœurs) : après son livre d'ouvertures, c'est lui qui joue, à pleine force." : E.aiBots.def[id].native ? "<b>Vrai moteur</b> dans l'application Android ; ici (sans le moteur natif) Stockfish joue à sa place avec son style." : E.aiBots.def[id].engine ? "<b>Profil de style</b> : le vrai moteur n'est pas embarqué dans le téléphone (il demande un programme UCI)." : "Une <b>illusion</b> : aucune IA n'est interrogée (zéro token)."} Ses <b>ouvertures préférées</b> et son <b>style</b> sont donnés à Stockfish, qui joue à sa place, avec une fréquence d'erreurs adaptée à son niveau (<b>${E.aiBots.def[id].elo} Elo</b>, ${E.aiBots.def[id].player ? "ordre de grandeur de son classement (estimation pour le Turc)" : E.aiBots.def[id].engine ? "niveau estimé" : "estimé d'après les classements publics de parties d'IA"}).</p>` + colorSeg;
        else if (m.style) body = `<p class="muted" style="margin-bottom:12px;line-height:1.5">${m.t.slice(3)} reprend <b>les ouvertures</b>, <b>le niveau</b> et <b>la fréquence d'erreurs</b> mesurés sur ses vraies parties Chess.com (${STY && STY[id] ? STY[id].games + " parties analysées, " + STY[id].skill.acpl + " cp de perte moyenne" : "profil en chargement"}). Il tombe dans les mêmes pièges que lui${id === "nasko" ? " et sort le Gambit Alien contre la Caro-Kann" : ""}.</p>` + colorSeg;
        else if (m.duel && id !== "titans") body = `<p class="muted" style="margin-bottom:12px;line-height:1.5">Match spectateur au niveau maximal. La partie est <b>enregistrée en entier</b> : tu pourras la revoir coup par coup, avec les mêmes jugements et accélérer la lecture.</p><label class="fld">Camp d'${id === "ebd" ? "ETO + E.N.O.S." : "ETO"}</label>` + colorSeg;
        else if (id === "boss") body = `<label class="fld">Qui affronte le boss ?</label><select id="su-boss" class="sel"><option value="eto">ETO vs Stockfish 19</option><option value="enos">E.N.O.S. vs Stockfish</option><option value="duo">E.N.O.S. + ETO vs Stockfish</option></select>`;
        const tcSaved = E.settings.get("defi.tc", "none");
        const hostPick = !(m.duel || id === "combat" || id === "boss");                // parties où le joueur joue : qui donne le bilan et vient voir les gaffes
        if (hostPick) body += `<label class="fld" style="margin-top:14px">Compagnon (bilan, gaffes)</label><select id="su-host" class="sel">${[["enos", "E.N.O.S. · roasts sans pitié"], ["eto", "ETO · le professeur, thème néon"]].map(([v, n]) => `<option value="${v}" ${v === E.settings.get("chess.host", "enos") ? "selected" : ""}>${n}</option>`).join("")}</select>
          <label class="fld" style="margin-top:10px">Thème d'ETO</label><select id="su-skin" class="sel">${[["neon", "Néon · noir, cyan et bleu"], ["ciel", "Ciel · blanc et azur"], ["off", "Aucun quand il est compagnon (plateau normal)"]].map(([v, n]) => `<option value="${v}" ${v === (E.settings.get("eto.hostTheme", true) === false ? "off" : E.settings.get("eto.skin", "neon")) ? "selected" : ""}>${n}</option>`).join("")}</select>`;      // le PC n'a pas la page Réglages du téléphone : le choix est aussi ici
        if (id !== "combat") body += `<label class="fld" style="margin-top:14px">Musique et thème visuel</label><select id="su-th" class="sel">${themeList().map(([v, n]) => `<option value="${v}" ${v === themePick() ? "selected" : ""}>${n}</option>`).join("")}</select><p class="muted" id="su-thh" style="font-size:12px;margin-top:6px;line-height:1.4"></p>`;
        body += `<label class="fld" style="margin-top:14px">Cadence (comme Chess.com)</label><select id="su-tc" class="sel">${Object.values(K.TC).map((x) => `<option value="${x.id}" ${x.id === tcSaved ? "selected" : ""}>${x.name}</option>`).join("")}</select><p class="muted" style="font-size:12px;margin-top:6px;line-height:1.4">Bullet et blitz : jeu rapide. Différé : sans pendule, partie reprise plus tard.</p>`;
        const s = E.ui.sheet({ title: m.t, html: body, options: [{ label: "COMMENCER", cls: "pri", fn: () => {
          if (id === "enos") E.settings.set("chess.power", pow);
          if (s.querySelector("#su-host")) E.settings.set("chess.host", s.querySelector("#su-host").value);
          if (s.querySelector("#su-th")) E.settings.set("defi.theme", s.querySelector("#su-th").value);
          if (s.querySelector("#su-skin")) { const v = s.querySelector("#su-skin").value; E.settings.set("eto.hostTheme", v !== "off"); if (v !== "off") E.settings.set("eto.skin", v); }
          if (s.querySelector("#su-elo")) { elo = +s.querySelector("#su-elo").value; E.settings.set("defi.elo", elo); }
          if (s.querySelector("#su-boss")) boss = s.querySelector("#su-boss").value;
          let cw, cb;
          let arena; if (s.querySelector("#su-cw")) { cw = s.querySelector("#su-cw").value; cb = s.querySelector("#su-cb").value; E.settings.set("defi.combat", [cw, cb]); arena = s.querySelector("#su-ar").value; E.settings.set("defi.arena", arena); }
          const c = color === "r" ? (Math.random() < 0.5 ? "w" : "b") : color;
          let t1, t2; if (id === "teams") { const pk = (n) => [...s.querySelectorAll("select[data-t='" + n + "']")].map((x) => x.value); t1 = pk(1); t2 = pk(2); E.settings.set("defi.team", { f: +s.querySelector("#su-tf").value, t1, t2 }); }
          const tc = s.querySelector("#su-tc") ? s.querySelector("#su-tc").value : "none"; E.settings.set("defi.tc", tc);
          launch(id, { color: c, elo, pow, boss, cw, cb, t1, t2, tc, arena });
        } }, { label: "ANNULER" }] });
        if (teamWire) teamWire(s);
        if (E.personaPlay && E.personaPlay.has(id)) E.personaPlay.wire(s, id);
        const seg = s.querySelector("#su-col");
        if (seg) seg.querySelectorAll("button").forEach((b) => (b.onclick = () => { color = b.dataset.c; seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
        // arène du combat : dit laquelle sera prise en « Automatique », et prévient quand les deux combattants ont la leur
        const arHint = () => { const h = s.querySelector("#su-arh"); if (!h) return; const cw = s.querySelector("#su-cw").value, cb = s.querySelector("#su-cb").value, v = s.querySelector("#su-ar").value;
          const own = [cw, cb].filter((k, i, a) => ARENA_NAME[k] && a.indexOf(k) === i), pick = arenaOf({ arena: v, cw, cb });
          h.textContent = (pick === "ost" ? "→ Plateau classique, OST « Lethe » : calme en ouverture, elle monte quand ça chauffe" : pick ? "→ " + ARENA_NAME[pick] : "→ Aucune arène : plateau classique, sans musique") + (v === "auto" && own.length > 1 ? " (Blancs). Les deux ont leur arène : choisis celle du combat ci-dessus." : v === "auto" ? "." : ""); };
        ["#su-cw", "#su-cb", "#su-ar"].forEach((q) => { const el = s.querySelector(q); if (el) el.addEventListener("change", arHint); }); arHint();
        s.querySelectorAll(".df-presets button").forEach((b) => (b.onclick = () => { const p = PRESETS[+b.dataset.p]; s.querySelector("#su-cw").value = p[0]; s.querySelector("#su-cb").value = p[1]; arHint(); E.vibrate(8); }));
        const th = s.querySelector("#su-th"), thHint = () => { const h = s.querySelector("#su-thh"); if (h && th) h.textContent = (THEME_HINT[th.value] || "") + (packId() ? " — Skin " + (packId() === "rl" ? "Rocket League" : "League of Legends") + " : son thème et ses sons s'ajoutent à cette musique (Réglages › Échiquier)." : ""); };
        if (th) { th.addEventListener("change", thHint); thHint(); }
        const pw = s.querySelector("#su-pw");
        if (pw) { const u = () => { pow = +pw.value; s.querySelector("#su-pe").textContent = B.powerToElo(pow) + " Elo"; }; pw.oninput = u; u(); }
      }

      // ------------------------------------------------------------------ partie
      function players(id, o) {
        const hu = { human: true, name: "Toi" };
        if (id === "teams") {                                                  // ÉQUIPES : chaque camp = liste de membres (joueur / bot Stockfish / personnage / chat bot) qui jouent à tour de rôle
          const mk = (keys) => {
            const used = {}, list = keys.map((k) => {
              let m = k.startsWith("h:") ? { human: true, name: k.slice(2) } : k.startsWith("bot:") ? { kind: "sf", elo: +k.slice(4), power: powerOfElo(+k.slice(4)), name: "Bot " + k.slice(4) } : FIGHT[k] ? FIGHT[k]() : { kind: "sf", elo: 1200, power: powerOfElo(1200), name: "Bot 1200" };
              delete m.transform; used[m.name] = (used[m.name] || 0) + 1; if (used[m.name] > 1) m.name += " (" + used[m.name] + ")"; return m;
            }), name = list.map((x) => x.name).join(" + "); list.forEach((x) => { x.team = name; });
            return { name, list, elo: Math.round(list.reduce((a, x) => a + (x.elo || 0), 0) / Math.max(1, list.filter((x) => x.elo).length)) || 0, kind: "team" };
          };
          const T1 = mk(o.t1 && o.t1.length ? o.t1 : ["h:Toi", "nasko"]), T2 = mk(o.t2 && o.t2.length ? o.t2 : ["enos"]);
          return o.color === "b" ? [T2, T1] : [T1, T2];
        }
        if (FIGHT_HUMAN.includes(id)) { const op = FIGHT[id](); return o.color === "w" ? [hu, op] : [op, hu]; }
        if (id === "combat") { const a = FIGHT[o.cw || "nasko"](), b = FIGHT[o.cb || "penoire"](); if (o.cw === o.cb) { a.name += " (Blancs)"; b.name += " (Noirs)"; } return [a, b]; }
        if (id === "brillant") { const e = { kind: "eto", elo: (E.TOP_ELO || 3650), top: true, name: "ETO", talk: "eto" }; return o.color === "w" ? [hu, e] : [e, hu]; }
        if (id === "enos") { const op = { kind: "sf", elo: B.powerToElo(o.pow), power: o.pow, name: "E.N.O.S.", talk: "enos" }; return o.color === "w" ? [hu, op] : [op, hu]; }
        if (id === "coach") { const op = { kind: "sf", elo: o.elo, power: powerOfElo(o.elo), name: "Bot " + o.elo }; return o.color === "w" ? [hu, op] : [op, hu]; }
        if (id === "speedrun") return [{ kind: "eto", elo: (E.TOP_ELO || 3650), top: true, name: "ETO" }, { kind: "sf", elo: o.elo, power: powerOfElo(o.elo), name: "Bot " + o.elo }];
        if (id === "titans") return [{ kind: "sf", elo: (E.TOP_ELO || 3650), power: 100, top: true, hunt: true, name: "E.N.O.S." }, { kind: "eto", elo: (E.TOP_ELO || 3650), top: true, name: "ETO" }];
        const boss = { kind: "sf", elo: 3650, power: 100, name: "Stockfish 19" };
        const ch = o.boss === "duo" ? { kind: "duo", elo: (E.TOP_ELO || 3650), power: 100, top: true, name: "E.N.O.S. + ETO" } : o.boss === "enos" ? { kind: "sf", elo: (E.TOP_ELO || 3650), power: 100, top: true, hunt: true, name: "E.N.O.S.", talk: "enos" } : { kind: "eto", elo: (E.TOP_ELO || 3650), top: true, name: "ETO" };
        const EB = { kind: "eto", elo: (E.TOP_ELO || 3650), top: true, name: "ETO" }, EN = { kind: "sf", elo: (E.TOP_ELO || 3650), power: 100, top: true, hunt: true, name: "E.N.O.S." }, duo = { kind: "duo", elo: (E.TOP_ELO || 3650), power: 100, top: true, name: "ETO + E.N.O.S." };
        if (id === "ebe" || id === "ebs" || id === "ebd") { const a = id === "ebd" ? duo : EB, b = id === "ebe" ? EN : boss; return o.color === "b" ? [b, a] : [a, b]; }
        return [ch, boss];
      }

      function applyTc(p, tc) {                                              // Elo AFFICHÉ selon la cadence ; la force réelle (eloReal) reste celle du niveau
        const one = (x) => { if (!x || x.human || x.gain || x.lose || x.wheel || !x.elo) return; x.eloReal = x.elo; const who = /^Stockfish/.test(x.name) || x.pure ? "sf" : x.kind === "eto" ? "eto" : /^E\.N\.O\.S/.test(x.name || "") ? "enos" : ""; x.elo = K.tcElo(tc, who, x.elo); };
        if (p && p.list) p.list.forEach(one); else one(p);
      }
      function launch(id, o) {
        const m = MODES.find((x) => x.id === id), pl = players(id, o);
        if (E.rank && !o.resume) { const f = E.rank.forfeit(); if (f) E.ui.toast("Partie classée abandonnée : défaite", "err", 4200); const u = E.cup && E.cup.forfeit(); if (u) E.ui.toast("Match de tournoi abandonné : éliminé", "err", 4200); if (o.ranked) (o.ranked.cup ? E.cup : E.rank).begin(o.ranked); }   // une partie classée laissée en plan = défaite (js/rank.js)
        if (o.tc && o.tc !== "none") pl.forEach((p) => applyTc(p, o.tc));
        if (g) g.token++;
        const me = m.human ? (pl[0].human ? "w" : "b") : null;
        g = { id, mode: m, pl: { w: pl[0], b: pl[1] }, me, token: (g ? g.token : 0) + 1, ch: new Chess(), fen: START, evalW: 0, bestUci: "", moves: [], snaps: [], over: "", busy: false, paused: false, sel: "", hint: null, last: null,
          brill: { w: 0, b: 0 }, inBook: true, seen: L.startSeen(START), talk: {}, fr: {}, wn: {}, lostMinor: { w: 0, b: 0 }, flip: me === "b", delay: id === "speedrun" ? 250 : id === "boss" || id === "ebs" || id === "ebd" ? 700 : 900, o, started: Date.now(), sayN: 0, duoTurn: 0, chat: [] };
        g.tc = o.tc && o.tc !== "none" && K.TC[o.tc] ? K.TC[o.tc] : null;
        if (g.tc) { g.tcMs = (c) => Math.max(80, Math.min(g.tc.think, g.clk ? g.clk[c] / 20 : g.tc.think)); if (g.tc.base) { g.clk = { w: g.tc.base, b: g.tc.base }; g.clkT = performance.now(); clearInterval(g.clkI); g.clkI = setInterval(clockTick, 100); } }
        if (m.teams) {                                                           // g.pl[c] = le MEMBRE dont c'est le tour dans l'équipe c (rotation : coup n de l'équipe -> membre n mod taille)
          g.teams = { w: pl[0].list, b: pl[1].list }; g.tname = { w: pl[0].name, b: pl[1].name };
          ["w", "b"].forEach((c) => Object.defineProperty(g.pl, c, { enumerable: true, configurable: true, get: () => g.teams[c][g.moves.filter((x) => x.color === c).length % g.teams[c].length] }));
          const hw = g.teams.w.some((x) => x.human), hb = g.teams.b.some((x) => x.human); g.flip = hb && !hw;
        }
        if (E.botChat) E.botChat.onSay = (bot, text, kind, p, voice) => { if (g && g.chat && g.chat.length < 80) g.chat.push(voice ? [g.moves.length, bot, text.slice(0, 160), kind, voice] : [g.moves.length, bot, text.slice(0, 160), kind]); };   // répliques gardées pour CHESS EDIT STUDIO
        if (g.tc) g.ch.header("TimeControl", g.tc.hdr || "-");
        g.ch.header("Event", m.t.replace(/[^\p{L}\p{N} .]/gu, "").trim(), "White", pl[0].name, "Black", pl[1].name, "Date", new Date().toISOString().slice(0, 10).replace(/-/g, "."));
        if (o.resume) {                                                          // reprise d'une partie en différé : on rejoue les coups enregistrés (jugements conservés)
          const x = o.resume, ch = g.ch; g.seen = L.startSeen(START); let last = null;
          x.moves.forEach((mm) => { const mv = ch.move({ from: mm.uci.slice(0, 2), to: mm.uci.slice(2, 4), promotion: mm.uci[4] }); if (!mv) return; g.moves.push({ ...mm }); g.seen = L.addSeen(g.seen, ch.fen()); last = mv; if (mm.q && mm.q.key === "brilliant") g.brill[mm.color]++; });
          g.fen = ch.fen(); g.last = last ? [last.from, last.to] : null; const lm = g.moves[g.moves.length - 1]; g.evalW = lm && lm.ew != null ? lm.ew : 0; g.bestUci = ""; g.inBook = false; g.chat = x.chat || []; g.started = x.t; if (x.clk && g.clk) { g.clk = { ...x.clk }; g.clkT = performance.now(); }
          if (x.dl && Date.now() > x.dl) { const c = ch.turn(); setTimeout(() => { if (g && !g.over) { g.token++; finish("Temps écoulé (3 jours) — " + (c === "w" ? "les Noirs" : "les Blancs") + " gagnent"); } }, 300); }
        }
        $("#df-home").hidden = true; $("#df-game").hidden = false;
        if (E.native && E.native.keepScreen) E.native.keepScreen(true);        // 1.177 : l'écran ne s'éteint pas pendant la partie (il n'est plus forcé allumé partout)
        document.documentElement.classList.remove("ghor", "enosmode"); if (E.raphFish) E.raphFish(false); if (E.enosModeOff) E.enosModeOff(); if (E.etoModeOff) E.etoModeOff(); if (E.grinModeOff) E.grinModeOff(); if (E.gloriusModeOff) E.gloriusModeOff(); if (E.rlModeOff) E.rlModeOff(); if (E.lolModeOff) E.lolModeOff();
        $("#df-judge").hidden = true; $("#df-say").hidden = true; $("#df-moves").innerHTML = "";
        K.loadBook().then((ok) => { if (!ok && g) g.inBook = false; });
        // E.N.O.S. S'EST RETIRÉ (js/enos_memory.js, 10 minutes après sa prise de conscience) : sa place est VIDE — ni portrait, ni nom, ni rang, ni thème, ni musique,
        // et aucun coup ne répond à celui du joueur.
        g.void = ""; if (E.enosMem && E.enosMem.gone() && !g.teams) for (const c of ["w", "b"]) { const p = g.pl[c]; if (p && !p.human && (p.talk === "enos" || /^E\.N\.O\.S\.?$/.test(p.name || ""))) { p.talk = ""; p.void = true; g.void = c; } }
        if (E.enosMem && g.mode.human && g.me) E.enosMem.begin(g.pl[g.me === "w" ? "b" : "w"].void ? "" : sideName(g.me === "w" ? "b" : "w"));
        if (E.personaPlay) E.personaPlay.begin(g);                              // roster principal (G.R.I.N., T.I.T.A.N., E.C.H.O.) : état, statistiques, profil d'E.C.H.O. (son Elo suit le tien)
        chatSetup();
        buttons(); paint();
        g.pack = packId();                                                     // 1.177 : pack du skin (Rocket League / League of Legends) : thème et sons EN PLUS de la musique
        const thm = id === "combat" ? "auto" : themePick();                    // musique et thème choisis avant la partie (feuille de lancement) ; « auto » = comme avant
        if (thm === "ost") { if (E.chessOst) E.chessOst.start(g, true); }
        else if (thm === "off") { /* plateau classique, silence */ }
        else if (thm === "perso") { const gm = g; if (E.myMusic) E.myMusic.url().then((u) => { if (g === gm && !g.over) { if (u) fish(true, u, 0.4); else if (E.chessOst) E.chessOst.start(g, true); } }); }   // musique personnelle (absente : OST)
        else if (thm !== "auto") ({ enos: () => enosMode(true), eto: () => etoMode(true, !etoOpp()), grin: () => grinMode(true), glorius: () => gloriusMode(true), srift: () => sriftMode(true) })[thm]();
        else if (enosOpp()) enosMode(true); else if (etoOpp()) etoMode(true); else if (grinOpp()) grinMode(true); else if (gloOpp()) gloriusMode(true);
        else if (id === "combat") { g.arena = arenaOf(o); if (g.arena === "ost") { if (E.chessOst) E.chessOst.start(g, true); } else if (g.arena) ({ enos: enosMode, eto: etoMode, grin: grinMode, glorius: gloriusMode, srift: sriftMode })[g.arena](true, true); }   // combat de bots : l'arène choisie (spectateur)
        else if (hostTheme()) etoMode(true, true);                              // ETO compagnon des parties (réglage « chess.host ») : son thème sur toutes les parties du joueur
        else if (E.chessOst) E.chessOst.start(g);                               // OST « Lethe » (réglage « chess.ost ») : elle suit l'intensité de la partie (js/chess_ost.js)
        if (g.pack === "rl") rlMode(true, id === "combat"); else if (g.pack === "lol") lolMode(true, id === "combat");   // le pack du skin, par-dessus la musique choisie
        const tok = g.token;
        (async () => {
          if (id === "combat") await vsIntro(tok);                       // écran « VS » : les deux combattants entrent
          if (!g || tok !== g.token) return;
          const backLine = enosOpp() && E.enosMem && E.enosMem.takeBack() && window.ENOS_AWAKE_LINES ? (E.enosVoice ? E.enosVoice.pick("aw_back") : "") : "";      // il revient de son absence : un mot, pas son accueil habituel
          // DEUX BOTS FACE À FACE : ils se reconnaissent et se répondent (js/bot_meet.js) au lieu de deux bonjours indépendants ; les Blancs parlent en premier
          const meet = !g.mode.human && !g.teams && !backLine && g.talk.w && g.talk.b && E.botMeet ? E.botMeet.scene(...["w", "b"].map((c) => ({ id: g.pl[c].talk, name: g.pl[c].name, elo: g.pl[c].elo }))) : null;
          const spk = meet ? meet.map(([s2, text]) => [g.pl[s2 ? "b" : "w"].talk, text]) : [];
          if (meet && meet.length && E.meetVoice && E.meetVoice.ready(spk)) {         // les deux ont une voix ElevenLabs : l'échange est DIT, chacun attend la fin de l'autre (js/meet_voice.js)
            if (E.botChat.hush) E.botChat.hush(60000);
            g.rivalBusy = true;                                                // la rencontre occupe la scène : aucune rivalité ni réplique du roster par-dessus
            E.meetVoice.stop(); E.meetVoice.preload(spk);
            (async () => {
              if (E.musicDuck) E.musicDuck(true);
              await E.sleep(300);
              for (let i = 0; i < meet.length; i++) {
                if (!g || tok !== g.token) break;
                const I = g.talk[meet[i][0] ? "b" : "w"], text = meet[i][1];
                if (I && I.tell) I.tell(text);
                await E.sleep(350 + Math.min(800, text.length * 12));         // la bulle s'ouvre (points de suspension), puis la voix
                if (!g || tok !== g.token || !(await E.meetVoice.say(spk[i][0], text))) break;
                await E.sleep(220);
              }
              if (E.musicDuck) E.musicDuck(false);
              if (g && tok === g.token) g.rivalBusy = false;
              if (E.botChat.hush) E.botChat.hush(800);
            })();
          } else if (meet && meet.length) { let t = 300; meet.forEach(([s2, text]) => { const I = g.talk[s2 ? "b" : "w"]; setTimeout(() => { if (g && tok === g.token && I && I.tell) I.tell(text); }, t); t += 1300 + text.length * 42; });
            if (E.botChat.hush) E.botChat.hush(t + 800);
            g.rivalBusy = true; setTimeout(() => { if (g && tok === g.token) g.rivalBusy = false; }, t + 300); }
          else Object.values(g.talk).forEach((I, i) => setTimeout(() => { if (!g || tok !== g.token) return; if (backLine && I.tell && g.pl[I === g.talk.w ? "w" : "b"].talk === "enos") I.tell(backLine); else I.say("greet"); }, 300 + i * 1500));
          next(tok);
        })();
      }
      // résumé de la partie donné au LLM d'un personnage (une phrase)
      const chatCtx = (c) => g ? { summary: `coups joués : ${g.moves.slice(-8).map((m) => m.san).join(" ") || "aucun"} ; évaluation ${(g.evalW / 100).toFixed(1)} (positif = avantage Blancs) ; tu as les ${c === "w" ? "Blancs" : "Noirs"}` } : {};
      // personnages qui parlent : un seul bot (face à toi) avec historique + saisie, ou deux combattants avec transcript partagé
      function chatSetup() {
        const bc = E.botChat;
        if (!bc) return;
        bc.unmountAll(); g.talk = {};
        const opp = (c) => () => { const n = g.pl[c === "w" ? "b" : "w"].name; return n === "Toi" ? ((E.userName && E.userName()) || E.ai.name() || "toi") : n; };
        if (g.mode.human) {
          const c = g.pl.w.human ? "b" : "w", p = g.pl[c];
          if (p.talk && bc.has(p.talk)) g.talk[c] = bc.mount($("#df-botchat"), p.talk, { opp: opp(c), ctx: () => chatCtx(c), log: true });
          if (E.mind) E.mind.start(g, g.talk[c]);
        } else {
          const top = g.flip ? "w" : "b", bot = top === "w" ? "b" : "w";
          const tp = (c) => (g.teams ? g.teams[c].find((x) => x.talk && bc.has(x.talk)) || {} : g.pl[c]);               // équipes : le 1er personnage de l'équipe parle pour elle
          if ([top, bot].some((c) => tp(c).talk && bc.has(tp(c).talk))) bc.mountTranscript($("#df-botlog"));
          [[top, "#df-botchat"], [bot, "#df-botchat2"]].forEach(([c, h]) => { const p = tp(c); if (p.talk && bc.has(p.talk)) g.talk[c] = bc.mount($(h), p.talk, { opp: opp(c), ctx: () => chatCtx(c), shared: true }); });
        }
      }
      function vsAvatar(p) { return p.talk && E.botChat ? E.botChat.avatar(p.talk) : `<div class="bot-av ph" style="--c:#8d8d97">SF</div>`; }
      async function vsIntro(tok) {
        const o = document.createElement("div");
        o.className = "df-vs";
        o.innerHTML = `<div class="row2"><div class="vp l">${vsAvatar(g.pl.w)}<span>${tbadge(g.pl.w)}${esc(g.pl.w.name)}</span><small>${g.pl.w.elo} Elo · Blancs</small></div><div class="vs">VS</div><div class="vp r">${vsAvatar(g.pl.b)}<span>${tbadge(g.pl.b)}${esc(g.pl.b.name)}</span><small>${g.pl.b.elo} Elo · Noirs</small></div></div><div class="go">PRÉPAREZ-VOUS</div>`;
        document.body.appendChild(o);
        E.vibrate([20, 40, 20]);
        await new Promise((res) => { const t = setTimeout(res, 2600); o.onclick = () => { clearTimeout(t); res(); }; });
        o.remove();
      }

      const sideName = (c) => (g.tname ? g.tname[c] : g.pl[c].name);
      function buttons() {
        const h = g.mode.human;
        $("#df-btns").innerHTML = g.o.ranked
          ? `<button class="btn" id="b-flip">RETOURNER</button><button class="btn" id="b-res">ABANDONNER</button>`      // classé : ni annulation, ni indice, ni pensée d'E.N.O.S.
          : g.teams
          ? `<button class="btn" id="b-undo">ANNULER</button><button class="btn" id="b-pause">⏸ PAUSE</button><button class="btn" id="b-flip">RETOURNER</button><button class="btn" id="b-res">ABANDONNER</button>`
          : h
          ? `<button class="btn" id="b-undo">ANNULER</button>${g.id === "coach" ? '<button class="btn" id="b-hint">INDICE</button>' : ""}<button class="btn" id="b-flip">RETOURNER</button><button class="btn" id="b-res">ABANDONNER</button>`
          : `<button class="btn" id="b-pause">⏸ PAUSE</button><button class="btn" id="b-flip">RETOURNER</button><button class="btn" id="b-stop">ARRÊTER</button>`;
        if (enosOpp() && E.enosMind && !g.o.ranked) { $("#df-btns").insertAdjacentHTML("beforeend", '<button class="btn et-mind" id="b-mind">🧠 <span class="lg">VOIR CE QUE PENSE E.N.O.S.</span><span class="sm">SA PENSÉE</span></button>'); $("#b-mind").onclick = () => E.enosMind.open(g.fen, { flip: g.flip }); }
        const on = (id, f) => { const b = $("#" + id); if (b) b.onclick = f; };
        on("b-flip", () => { g.flip = !g.flip; paint(); });
        on("b-undo", undo); on("b-hint", hint); on("b-res", resign);
        on("b-pause", () => { g.paused = !g.paused; $("#b-pause").textContent = g.paused ? "▶ REPRENDRE" : "⏸ PAUSE"; if (!g.paused) next(g.token); });
        on("b-stop", () => { g.token++; finish("Partie arrêtée", true); });
      }
      const backHome = () => { E.settings.set("defi.live", null); if (E.native && E.native.keepScreen) E.native.keepScreen(false); if (g) { clearInterval(g.clkI); g.token++; L.abort && L.abort(); } if (E.botChat) E.botChat.unmountAll(); document.documentElement.classList.remove("ghor", "enosmode"); if (E.raphFish) E.raphFish(false); if (E.enosModeOff) E.enosModeOff(); if (E.etoModeOff) E.etoModeOff(); if (E.grinModeOff) E.grinModeOff(); if (E.gloriusModeOff) E.gloriusModeOff(); if (E.rlModeOff) E.rlModeOff(); if (E.lolModeOff) E.lolModeOff(); $("#df-game").hidden = true; $("#df-home").hidden = false; paintHist(); paintDaily(); };
      const leave = async () => {                                                // quitter une partie classée en cours = la perdre
        if (g && g.o && g.o.ranked && !g.over && g.moves.length) { if (!(await E.ui.confirm(g.o.ranked.cup ? "Quitter le tournoi ?" : "Quitter la partie classée ?", g.o.ranked.cup ? "Tu seras éliminé." : "Elle sera comptée comme une défaite.", "QUITTER", true))) return; if (g && !g.over) { doResign(); } return; }
        if (g && g.o && g.o.ranked && !g.over) E.settings.set(g.o.ranked.cup ? "cup.live" : "rank.live", null);      // aucun coup joué : rien n'est compté
        backHome();
      };
      $("#df-back").onclick = leave;

      function paint(anim) {
        const pos = B.parse(g.fen), turn = pos.turn, fogC = fogSide();
        if (fogC) { const vis = fogVisible(fogC); Object.keys(pos.m).forEach((sq) => { const pc = pos.m[sq]; if (pc && (pc === pc.toUpperCase()) === (fogC === "w") && !vis.has(sq)) delete pos.m[sq]; }); }   // V.O.I.D. : ses pièces cachées
        const targets = g.sel ? new Chess(g.fen).moves({ square: g.sel, verbose: true }).map((m) => m.to) : g.psel ? preTargets(g.psel) : [];
        B.render($("#df-board"), pos.m, { flip: g.flip, last: g.last, hint: g.hint, sel: g.sel, psel: g.psel || "", pre: g.pre ? [g.pre.from, g.pre.to] : null, targets, check: g.ch.in_check() ? B.kingSquare(pos.m, turn) : "", badge: (() => { const m = g.moves[g.moves.length - 1]; return m && m.uci && m.q && B.BADGES[m.q.key] ? { sq: m.uci.slice(2, 4), key: m.q.key, id: g.moves.length } : null; })(), end: g.ch.in_checkmate() ? { sq: B.kingSquare(pos.m, turn), id: g.moves.length } : null, onTap, anim });
        const strip = (c) => g.pl[c] && g.pl[c].void ? "" : g.teams ? `<span class="df-dot ${c}"></span><b style="font-size:13px">${g.teams[c].map((m) => (m === g.pl[c] && !g.over ? `<u>${esc(m.name)}</u>` : esc(m.name))).join(" + ")}</b><span class="df-br" title="Coups brillants">✦ ${g.brill[c]}</span>${g.clk ? `<span class="df-clk" data-c="${c}"></span>` : ""}` : `<span class="df-dot ${c}"></span>${tbadge(g.pl[c])}<b>${esc(sideName(c))}</b><small>${g.pl[c].elo ? g.pl[c].elo + " Elo" : ""}</small><span class="df-br" title="Coups brillants">✦ ${g.brill[c]}</span>${g.clk ? `<span class="df-clk" data-c="${c}"></span>` : ""}`;
        const top = g.flip ? "w" : "b", bot = g.flip ? "b" : "w";
        $("#df-top").innerHTML = strip(top); $("#df-bot").innerHTML = strip(bot); paintClock();
        const w = Math.abs(g.evalW) >= 9000 ? (g.evalW > 0 ? 100 : 0) : B.winPct(g.evalW);
        $("#df-eval").style.setProperty("--w", (g.flip ? 100 - w : w) + "%");
        $("#df-evt").textContent = Math.abs(g.evalW) >= 9000 ? "MAT" : (g.evalW / 100 * (g.flip ? -1 : 1)).toFixed(1).replace(".", ",").replace(/^(\d)/, "+$1");
        $("#df-moves").innerHTML = g.moves.map((m, i) => `<span style="${["brilliant", "blunder", "mistake", "miss"].includes(m.q.key) ? "color:" + COL[m.q.key] : ""}">${i % 2 === 0 ? (i / 2 + 1) + "." : ""}${esc(fogC && m.color === fogC ? "?" : m.san)}${m.q.key === "brilliant" ? "!!" : m.q.key === "blunder" ? "??" : m.q.key === "mistake" ? "?" : m.q.key === "miss" ? " ✖" : m.q.key === "forced" ? " »" : ""}</span>`).join("");
        $("#df-moves").scrollLeft = 1e5;
      }
      const status = (t) => { $("#df-status").textContent = t; };
      // ---- PENDULE : bullet 1 min, blitz 3 min, rapide 10 min (sans incrément, comme Chess.com) ; différé : pas de pendule (échéance de 3 jours pour toi)
      const fmtClk = (ms) => { ms = Math.max(0, ms); const s = ms / 1000; return s < 10 ? s.toFixed(1) : Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); };
      function paintClock() { if (!g || !g.clk) return; el.querySelectorAll(".df-clk").forEach((n) => { const c = n.dataset.c, ms = g.clk[c]; n.textContent = fmtClk(ms); n.classList.toggle("on", !g.over && g.ch.turn() === c && g.moves.length >= 2 && !g.paused); n.classList.toggle("low", ms < 10000); }); }
      function clockTick() {
        if (!g || g.over || !g.clk) { if (g) clearInterval(g.clkI); return; }
        const now = performance.now(), dt = now - g.clkT; g.clkT = now;
        if (g.moves.length >= 2 && !g.paused && !g.over && !$("#df-game").hidden) { const turn = g.ch.turn(); g.clk[turn] -= dt; if (g.clk[turn] <= 0) return flagFall(turn); }
        paintClock();
      }
      function flagFall(c) {                                                  // temps écoulé : l'autre camp gagne, sauf s'il n'a pas de quoi mater (nulle)
        g.clk[c] = 0; const win = c === "w" ? "b" : "w", pcs = []; g.ch.board().forEach((row) => row.forEach((q) => { if (q && q.color === win && q.type !== "k") pcs.push(q.type); }));
        const mat = pcs.some((t) => t === "p" || t === "q" || t === "r") || pcs.length >= 2; clearInterval(g.clkI); g.token++; L.abort && L.abort(); g.busy = false;
        finish(mat ? "Temps écoulé — " + (win === "w" ? "les Blancs" : "les Noirs") + " gagnent" : "Temps écoulé — matériel insuffisant : nulle");
      }
      // ---- PARTIES EN DIFFÉRÉ : enregistrées après chaque coup, reprises depuis l'accueil
      const dailyList = () => E.settings.get("defi.daily", []);
      const movesOf = () => g.moves.map((x) => ({ uci: x.uci, san: x.san, color: x.color, q: x.q, ew: x.ew, bestSan: x.bestSan, n: x.n, before: x.before, after: x.after, loss: x.loss, key: x.key, label: x.label, best: x.best, by: x.by || "" }));
      function saveDaily() {
        if (!g || !g.tc || !g.tc.days) return; const list = dailyList().filter((x) => x.t !== g.started);
        if (!g.over) list.push({ t: g.started, id: g.id, o: { color: g.o.color, elo: g.o.elo, pow: g.o.pow, boss: g.o.boss, cw: g.o.cw, cb: g.o.cb, t1: g.o.t1, t2: g.o.t2, tc: g.o.tc }, names: [g.tname ? g.tname.w : g.pl.w.name, g.tname ? g.tname.b : g.pl.b.name], dl: Date.now() + g.tc.days * 864e5, moves: movesOf(), chat: g.chat || [] });
        E.settings.set("defi.daily", list.slice(-6));
      }
      // ---- 1.177 : PARTIE EN COURS gardée en mémoire (l'application tuée en arrière-plan par Android ne fait plus perdre la partie : elle reprend à l'ouverture des Défis)
      const LIVE_MS = 6 * 3600e3;
      function saveLive() {
        if (!g || (g.tc && g.tc.days)) return;
        if (g.over || !g.moves.length) { E.settings.set("defi.live", null); return; }
        const o = { ...g.o }; delete o.resume; if (o.ranked && E.rank) (o.ranked.cup ? E.cup : E.rank).touch();
        try { E.settings.set("defi.live", { t: g.started, at: Date.now(), id: g.id, o, moves: movesOf(), chat: (g.chat || []).slice(-40), clk: g.clk ? { ...g.clk } : null }); } catch (e) { /* stockage plein : tant pis */ }
      }
      E.defiSaveLive = saveLive;
      const liveGame = () => { const x = E.settings.get("defi.live", null); return x && x.moves && x.moves.length && Date.now() - (x.at || 0) < LIVE_MS && MODES.some((m) => m.id === x.id) ? x : null; };
      function paintDaily() {
        const l = dailyList(); $("#df-dcard").hidden = !l.length;
        $("#df-daily").innerHTML = l.map((x, i) => `<div class="it"><span class="n">${esc(x.names[0])} – ${esc(x.names[1])}<small>${x.moves.length} coups · échéance ${new Date(x.dl).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></span><button class="mini" data-dres="${i}">REPRENDRE</button><button class="mini" data-ddel="${i}">✕</button></div>`).join("");
      }
      $("#df-daily").onclick = (e) => { const r = e.target.closest("[data-dres]"), d = e.target.closest("[data-ddel]"); if (r) { const x = dailyList()[+r.dataset.dres]; if (x) launch(x.id, { ...x.o, resume: x }); } if (d) { const l = dailyList(); l.splice(+d.dataset.ddel, 1); E.settings.set("defi.daily", l); paintDaily(); } };

      // ---- entrée du joueur
      /** PREMOVE (comme Chess.com) : pendant que le bot joue, on prépare SON coup (rouge) ; il part tout seul après le coup du bot s'il est légal, sinon il est annulé */
      const canPre = () => !!(g && g.me && !g.teams && g.pl[g.me] && g.pl[g.me].human === true && g.pl[g.me === "w" ? "b" : "w"].human !== true);
      function preTargets(from) {                                                // coups « pseudo-légaux » de mon camp dans la position actuelle (trait inversé)
        try { const f = g.fen.split(" "); f[1] = g.me; f[3] = "-"; const c = new Chess(); if (!c.load(f.join(" "))) return []; return c.moves({ square: from, verbose: true }).map((m) => m.to); } catch (e) { return []; }
      }
      function onPre(sq) {
        const p = g.ch.get(sq);
        if (g.psel && sq !== g.psel && !(p && p.color === g.me)) { g.pre = { from: g.psel, to: sq }; g.psel = ""; E.vibrate && E.vibrate(6); }
        else if (p && p.color === g.me && sq !== g.psel) { g.psel = sq; g.pre = null; }
        else { g.psel = ""; g.pre = null; }                                      // toucher ailleurs : premove annulé
        paint();
        if (g.pre && !g.busy && !g.over && g.pl[g.ch.turn()].human === true) next(g.token);          // le bot a déjà joué pendant le geste : le premove part tout de suite
      }
      function onTap(sq) {
        if (g && !g.over && !g.paused && (g.busy || g.pl[g.ch.turn()].human !== true) && canPre()) return onPre(sq);
        if (!g || g.over || g.busy || g.paused || g.pl[g.ch.turn()].human !== true) return;
        if (g.psel) { const from = g.psel; g.psel = ""; if (g.ch.moves({ square: from, verbose: true }).some((m) => m.to === sq)) return humanMove(from, sq); }      // pièce prise en premove, le bot a joué entre-temps : c'est un coup normal
        const turn = g.ch.turn();
        if (g.sel && g.ch.moves({ square: g.sel, verbose: true }).some((m) => m.to === sq)) return humanMove(g.sel, sq);
        const p = g.ch.get(sq);
        g.sel = p && p.color === turn ? sq : ""; g.hint = null; if (g.sel) { E.vibrate(6); if (E.mind) E.mind.touch(g, g.sel); }
        paint();
      }
      async function humanMove(from, to) {
        const mv = g.ch.moves({ square: from, verbose: true }).find((m) => m.to === to);
        let promo;
        if (mv && mv.promotion) promo = await new Promise((res) => E.ui.sheet({ title: "Promotion", options: [["q", "Dame"], ["r", "Tour"], ["b", "Fou"], ["n", "Cavalier"]].map(([c, n]) => ({ label: n, fn: () => res(c) })), onClose: () => res("q") }));
        g.sel = ""; g.hint = null;
        await commit(from + to + (promo || ""), {}, g.token);
      }

      // ---- boucle
      async function next(tok) {
        if (!g || tok !== g.token || g.over) return;
        if (g.ch.game_over()) return finish(overText());
        const turn = g.ch.turn(), p = g.pl[turn];
        if (p.human && g.pre && !g.rlKick) {                                       // premove en attente : on le joue tout de suite s'il est légal (pas avant le « GO » du pack Rocket League)
          const pr = g.pre; g.pre = null; g.psel = "";
          const mv = g.ch.moves({ square: pr.from, verbose: true }).find((m) => m.to === pr.to);
          if (mv) { paint(); setTimeout(() => { if (g && tok === g.token && !g.over) commit(pr.from + pr.to + (mv.promotion ? "q" : ""), {}, g.token); }, 90); return; }
          status("Premove annulé (coup illégal)"); paint();
        }
        if (p.human && E.mind && g.mode.human && g.talk) { const bi = g.talk[turn === "w" ? "b" : "w"]; if (bi) E.mind.humanTurn(g, bi); }
        if (p.human) { const foe = g.pl[turn === "w" ? "b" : "w"]; if (foe.tik && g.mode.human) setTimeout(() => { if (g && tok === g.token) startTik(tok, turn, foe.tik); }, 0); }
        if (p.human) { g.tTurn = performance.now(); status(g.teams ? (p.name === "Toi" ? "À toi de jouer" : "À " + p.name + " de jouer") + " · équipe " + (turn === "w" ? "Blancs" : "Noirs") : "À toi de jouer"); return; }
        if (p.void) { status(""); return; }                                       // personne en face : le silence
        if (g.paused) return;
        g.busy = true; status(`${p.kind === "duo" ? name(g.duoTurn++ % 2 ? "eto" : "enos") : p.name} réfléchit…`); paint();
        const own = g.moves.filter((m) => m.color === turn).length, every = (g.o && g.o.wheelEvery) || 10;
        if (p.wheel && own % every === 0 && p.lastSpin !== own) { await spinWheel(p, turn, own); if (!g || tok !== g.token) return; }          // la roue du Jester
        let mv; const etoThinks = p.talk === "eto" && E.etoMind && E.etoMind.el, fen0 = g.fen;
        if (etoThinks) { try { const r = await L.analyse(fen0, { multipv: 5, movetime: 450 }); if (tok !== g.token) return; E.etoMind.show(fen0, r.lines); } catch (e) { /* pas d'idées affichées */ } }
        try {
          if (p.kind === "vn" && E.duo) { const tc = g.tcMs ? g.tcMs(turn) / 1000 : 1; mv = await E.duo.move({ fen: g.fen, I: g.talk && g.talk[turn], nodraw, tcf: tc, clock: g.clk ? g.clk[turn] : null, alive: () => !!g && tok === g.token && !g.over }); }   // Vinymo & Nasko : ils en discutent à voix haute, puis jouent
          else mv = await botMove(g.fen, p, g.duoTurn - 1);
        } catch (e) { g.busy = false; return status("✕ " + e.message); }
        if (tok !== g.token) return;
        if (etoThinks) { try { await E.etoMind.decide(fen0, mv.uci); } catch (e) { /* animation facultative */ } if (tok !== g.token) return; }
        await commit(mv.uci, mv, tok);
      }
      function overText() {
        const c = g.ch;
        if (c.in_checkmate()) return "Échec et mat — " + (c.turn() === "w" ? "les Noirs" : "les Blancs") + " gagnent";
        if (c.in_stalemate()) return "Pat — partie nulle";
        if (c.insufficient_material()) return "Matériel insuffisant — nulle";
        if (c.in_threefold_repetition()) return "Triple répétition — nulle";
        return "Partie nulle";
      }

      // pas de nulle par répétition : si le coup ramène une position déjà vue (ou mène à un pat…), on le remplace tant que la partie est tenue (même règle que PC : nasko_nodraw)
      async function nodraw(fen, uci) {
        if (!g || !g.seen || !L.drawAfter(fen, uci, g.seen)) return uci;
        const lines = await L.lines(fen, 6, 500);
        return (await L.pick(fen, lines, uci, g.seen, () => L.lines(fen, 10, 800))).uci;
      }
      async function botMove(fen, p, duo) {
        const ch = new Chess(fen);
        if (p.kind === "stale" && E.staleBot) { const r = await E.staleBot.move(fen, { seen: g && g.seen, mem: g ? (g.staleMem = g.staleMem || {}) : {}, ply: g ? g.ch.history().length : 0, ms: g && g.tcMs ? Math.max(400, Math.min(1200, g.tcMs(ch.turn()))) : 1000 }); return { uci: r.uci }; }   // Nasko Prime : le pat, et rien d'autre (pas de règle « pas de nulle »)
        if (p.kind === "style" && prof(p.style) && prof(p.style).draw) return drawMove(fen);       // Drawfish : la nulle est son but, la règle « pas de nulle par répétition » ne s'applique pas à lui
        if (p.kind === "style") { const r = await styleMove(fen, p); return { ...r, uci: await nodraw(fen, r.uci) }; }
        if (p.kind === "persona" && E.personaPlay) { const r = await E.personaPlay.move(fen, p, { g, tcMs: g.tcMs ? g.tcMs(ch.turn()) : 0 }); const u = await nodraw(fen, r.uci); return u === r.uci ? r : { uci: u, persona: { dodged: true } }; }
        if (p.kind === "penoire") {                                          // 2500 Elo, mais cherche le sacrifice brillant comme ETO
          const m = await K.etoMove(fen, { topMs: 500, sacMs: 800 });
          if (m.brilliant) { const u = await nodraw(fen, m.uci); return u === m.uci ? { uci: m.uci, brilliant: m.brilliant } : { uci: u }; }
          const r = await L.choose(fen, powerOfElo(2500), g.seen, { ms: 700 });
          if (!r || !r.uci) throw new Error("Le moteur n'a pas répondu.");
          return { uci: r.uci };
        }
        const tcf = g.tcMs ? g.tcMs(ch.turn()) / 1000 : 1, er = p.eloReal != null ? p.eloReal : p.elo;                    // cadence : réflexion proportionnelle au temps restant (≤ 1 s)
        if (p.kind === "witty") {                                              // WITTY ALIEN : CM sur le papier, MONSTRE en vrai — Alien Gambit, puis chasse au sacrifice brillant à pleine puissance, avec plus de temps que ETO
          const S = prof(p.style), turn = ch.turn(), path = g.ch.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")).join(" "), legal = new Set(ch.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")));
          const al = turn === "w" ? ALIEN[path] : null; if (al && legal.has(al)) return { uci: al };
          const node = S && S.book[turn][path]; if (node) { const ok = Object.entries(node).filter(([u]) => legal.has(u)); if (ok.length) return { uci: wpick(ok) }; }
          const m = await K.etoMove(fen, { topMs: Math.max(300, 1600 * tcf), sacMs: Math.max(500, 2800 * tcf) });
          const u = await nodraw(fen, m.uci);
          return u === m.uci ? { uci: m.uci, brilliant: m.brilliant } : { uci: u };
        }
        if (p.kind === "eto" || p.hunt || p.kind === "duo") {                     // ETO et E.N.O.S. chassent les coups brillants ; au niveau maximal, autant de temps que Stockfish 19
          const m = await K.etoMove(fen, p.top ? { topMs: Math.max(300, 1600 * tcf), sacMs: Math.max(500, 2800 * tcf) } : { topMs: Math.max(80, 900 * tcf), sacMs: Math.max(120, 1500 * tcf) });
          const u = await nodraw(fen, m.uci);
          return u === m.uci ? { uci: m.uci, brilliant: m.brilliant } : { uci: u };
        }
        if (er < 1300 && Math.random() < Math.max(0, (1300 - er) / 1050 * 0.6)) { const l = ch.moves({ verbose: true }); const m = l[Math.floor(Math.random() * l.length)]; return { uci: m.from + m.to + (m.promotion || "") }; }
        const r = await L.choose(fen, p.power || powerOfElo(er), g.seen, { pure: !!p.pure, ms: g.tcMs ? Math.min(p.power >= 100 ? 1000 : 9999, g.tcMs(ch.turn())) : p.power >= 100 ? 1000 : undefined });   // E.N.O.S. (pleine puissance) cherche lui aussi le coup brillant
        if (!r || !r.uci) throw new Error("Le moteur n'a pas répondu.");
        return { uci: r.uci, brilliant: r.brilliant ? { piece: r.brilliant.piece, cp: r.brilliant.cp, mate: r.brilliant.mate, line: [] } : undefined };
      }

      // ---- BOTS MAISON (js/house_bots.js)
      const houseSay = (col, kind, prob) => { const I = g && g.talk && g.talk[col]; if (I && Math.random() < (prob == null ? 1 : prob)) I.say(kind, {}, true); };
      /** T.I.K. : l'adversaire humain a `p.tik` secondes par coup ; sinon T.I.K. joue un coup au hasard à sa place */
      function startTik(tok, col, secs) {
        clearInterval(g.tikI);
        const n0 = g.moves.length; let left = secs * 1000, prev = performance.now(), warned = false;
        g.tikI = setInterval(() => {
          if (!g || tok !== g.token || g.over || g.moves.length !== n0 || g.ch.turn() !== col) { if (g) clearInterval(g.tikI); return; }
          const now = performance.now(), dt = now - prev; prev = now;
          const sh = document.getElementById("sheet");
          if (g.paused || g.busy || (sh && !sh.hidden)) return;                                   // pause, coup en cours, fenêtre ouverte (promotion…) : le chrono s'arrête
          left -= dt;
          status("⏱ " + Math.max(0, Math.ceil(left / 1000)) + " s · à toi de jouer");
          if (left <= 3000 && !warned) { warned = true; houseSay(col === "w" ? "b" : "w", "tik_hurry", 0.7); }
          if (left > 0) return;
          clearInterval(g.tikI);
          const ms = g.ch.moves({ verbose: true }); if (!ms.length) return;
          const m = ms[Math.floor(Math.random() * ms.length)];
          houseSay(col === "w" ? "b" : "w", "tik_timeout");
          g.sel = ""; g.hint = null; g.pre = null; g.psel = "";
          commit(m.from + m.to + (m.promotion ? "q" : ""), { tik: true }, tok);
        }, 100);
      }
      /** V.O.I.D. : cases de ses pièces que le joueur voit (ses captures possibles, le roi, la dernière pièce bougée, les pièces qui mettent en échec) */
      const fogSide = () => (g && g.mode.human && !g.over ? ["w", "b"].find((c) => g.pl[c].fog) || "" : "");
      function fogVisible(col) {
        const vis = new Set(), hu = col === "w" ? "b" : "w", f = g.fen.split(" ");
        f[1] = hu; f[3] = "-";
        try { const c = new Chess(f.join(" ")); c.moves({ verbose: true }).forEach((m) => { if (m.captured) vis.add(m.to); }); } catch (e) { /* position inhabituelle : on ne montre que l'essentiel */ }
        if (g.last && g.last[1]) vis.add(g.last[1]);
        const pos = B.parse(g.fen).m, ks = B.kingSquare(pos, hu), kc = B.kingSquare(pos, col);
        if (kc) vis.add(kc);
        if (ks && g.ch.in_check() && g.ch.turn() === hu) Object.keys(pos).forEach((sq) => { const pc = pos[sq]; if (pc && (pc === pc.toUpperCase()) === (col === "w")) { const t = new Chess(f.join(" ").replace(" " + hu + " ", " " + col + " ")); if (t.moves({ square: sq, verbose: true }).some((m) => m.to === ks)) vis.add(sq); } });
        return vis;
      }

      // ---- bots de style (Nasko, Lelex) : livre d'ouvertures du joueur, puis Stockfish + fréquence d'erreurs mesurée sur ses parties
      const wpick = (items) => { let t = items.reduce((a, x) => a + x[1], 0), r = Math.random() * t; for (const [v, w] of items) { if ((r -= w) <= 0) return v; } return items[items.length - 1][0]; };
      /**
       * DRAWFISH : il ne veut ni gagner ni perdre. 1) un coup qui fait nulle tout de suite (pat, triple répétition, matériel insuffisant) est joué sans réfléchir ;
       * 2) sinon TOUS ses coups sont évalués et il prend celui qui ramène la position le plus près de l'égalité (un avantage se rend, un mat ne se donne jamais),
       *    avec un penchant pour revenir sur une position déjà vue, pour échanger, et — quand l'adversaire n'a plus que son roi — pour lui retirer ses cases sans échec.
       */
      async function drawMove(fen) {
        const ch = new Chess(fen), all = ch.moves({ verbose: true }), uciOf = (m) => m.from + m.to + (m.promotion || ""), opp = ch.turn() === "w" ? "b" : "w";
        const C = all.filter((m) => !m.promotion || m.promotion === "q" || m.promotion === "n").map((m) => { const c = new Chess(fen); c.move(m); const rep = (g && g.seen && g.seen[L.keyOf(c.fen())]) || 0;
          return { m, uci: uciOf(m), rep, mate: c.in_checkmate(), pat: c.in_stalemate(), dead: c.insufficient_material(), check: c.in_check(), mob: c.moves().length, c }; });
        const now = C.find((x) => x.pat) || C.find((x) => x.rep >= 2) || C.find((x) => x.dead);
        if (now) return { uci: now.uci };
        // tous ses coups doivent recevoir une note (c'est souvent le « mauvais » coup qui annule) : recherche par paquets de 10 coups imposés (searchmoves)
        const lines = [], total = g && g.tcMs ? Math.max(300, Math.min(1100, g.tcMs(ch.turn()))) : 1100, packs = Math.ceil(C.length / 10);
        for (let k = 0; k < packs; k++) { const part = C.slice(k * 10, k * 10 + 10).map((x) => x.uci); try { const r = await E.chessLocal.analyse(fen, { multipv: part.length, movetime: Math.max(160, Math.round(total / packs)), searchmoves: part }); lines.push(...(r.lines || [])); } catch (e) { /* paquet suivant */ } }
        const sc = {}; lines.forEach((l) => { sc[l.uci] = l.mate != null ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp || 0; });
        let bare = true; ch.board().forEach((r) => r.forEach((p) => { if (p && p.color === opp && p.type !== "k" && p.type !== "p") bare = false; }));
        let best = null;
        for (const x of C) {
          const s = sc[x.uci]; if (s === undefined) continue;
          let v = x.mate ? -1e6 : s <= -9000 ? -4000 - (10000 + s) * -10 : -Math.abs(Math.max(-2000, Math.min(2000, s))) * (s < 0 ? 1.5 : 1);      // jamais de mat donné ; être maté le plus tard possible ; un retard coûte plus cher qu'une avance
          if (!x.mate) v += x.rep * 120 + (x.m.captured ? 25 : 0) + (bare && !x.check ? (12 - Math.min(12, x.mob)) * 30 : 0);
          if (!best || v > best.v) best = { v, uci: x.uci };
        }
        return { uci: best ? best.uci : (C.find((x) => !x.mate) || C[0]).uci };
      }
      async function styleMove(fen, p) {
        const S = prof(p.style), ch = new Chess(fen), turn = ch.turn();
        if (S && S.draw) return drawMove(fen);
        const hist = g.ch.history({ verbose: true }), path = hist.map((m) => m.from + m.to + (m.promotion || "")).join(" ");
        const legal = new Set(ch.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")));
        const alien = p.style === "nasko" && turn === "w" ? ALIEN[path] : null;                     // le Gambit Alien contre la Caro-Kann reste son arme favorite
        if (alien && legal.has(alien)) return { uci: alien };
        const kk = p.skill || (S && S.skill) || {};
        if (kk.random && Math.random() < kk.random) { const l = [...legal]; return { uci: l[Math.floor(Math.random() * l.length)] }; }        // sous 900 Elo : des coups joués au hasard (1 Elo = toujours)
        if (S && S.system && S.system[turn]) {                                                   // SYSTÈME joué quoi que fasse l'adversaire (Pietro : l'Attaque de la Licorne 1.e4 2.d4 3.f3 4.g4)
          const k = hist.filter((m) => m.color === turn).length, u = S.system[turn][k];
          if (u && legal.has(u)) return { uci: u };
        }
        const node = S && S.book[turn][path];
        if (node) { const ok = Object.entries(node).filter(([u]) => legal.has(u)); if (ok.length) return { uci: wpick(ok) }; }
        if (S && S.native && E.nativeEngine && E.nativeEngine.has(S.native)) {                   // VRAI MOTEUR natif (Obsidian, PlentyChess, Caissa, Viridithas) : c'est lui qui joue, à pleine force
          try { const r = await E.nativeEngine.best(S.native, fen, { movetime: g.tcMs ? Math.max(120, Math.min(1500, g.tcMs(turn) / 25)) : 1200 }); if (r.uci && legal.has(r.uci)) { g.nativeBy = E.nativeEngine.NAMES[S.native]; return { uci: r.uci }; } } catch (e) { /* moteur absent ou arrêté : profil de style ci-dessous */ }
        }
        const lines = await L.lines(fen, 6, g.tcMs ? Math.max(80, Math.min(450, g.tcMs(turn))) : 450);
        if (!lines.length) { const r = await L.think(fen, powerOfElo(p.elo)); return { uci: r.uci }; }
        const top = lines[0], k = p.skill || (S ? S.skill : { mistake: 0.15, blunder: 0.08 }), roll = Math.random();
        const cand = lines.filter((l) => !top.mate || l.mate);
        let pool;
        if (!top.mate && roll < k.blunder) pool = lines.filter((l) => top.cp - l.cp >= 250 && !l.mate);
        else if (!top.mate && roll < k.blunder + k.mistake) pool = lines.filter((l) => top.cp - l.cp >= 100 && top.cp - l.cp < 250 && !l.mate);
        if (!pool || !pool.length) pool = cand.filter((l) => top.cp - l.cp <= 30);
        const w = (l) => { const m = ch.move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] }); if (!m) return 1; ch.undo(); return 1 + (m.captured ? (S ? S.capRate : 0.2) * 3 : 0) + (/[+#]/.test(m.san) ? (S ? S.checkRate : 0.12) * 4 : 0); };
        return { uci: wpick(pool.map((l) => [l.uci, w(l)])) };
      }

      // joue le coup, le juge, met à jour l'écran puis passe la main
      async function commit(uci, meta, tok) {
        g.busy = true;
        const turn = g.ch.turn(), before = g.fen, evalBefore = g.evalW, bestUci = g.bestUci; const byName = g.pl[turn].name;
        g.snaps.push({ fen: before, evalW: evalBefore, bestUci, n: g.moves.length, last: g.last, brill: { ...g.brill }, inBook: g.inBook, seen: g.seen, lostMinor: { ...g.lostMinor }, clk: g.clk ? { ...g.clk } : null, elos: { w: g.pl.w.elo, b: g.pl.b.elo } });
        const wasCheck = g.ch.in_check();                                        // pack Rocket League : le camp qui joue était-il en échec (« What a save! ») ?
        const m = g.ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        if (!m) { g.busy = false; return status("Coup illégal"); }
        if (E.mind && g.pl[turn].human) { try { E.mind.humanMoved(g, uci, m.san); } catch (e) { /* facultatif */ } }
        g.fen = g.ch.fen(); g.last = [m.from, m.to]; g.seen = L.addSeen(g.seen, g.fen);
        if (g.rl && E.rl && /#/.test(m.san)) E.rl.goal(turn, turn === bottom());                   // pack Rocket League : le mat est un BUT (puis la musique de victoire)
        else E.chessSound && E.chessSound.forSan(m.san, m);
        if (g.rl && E.rl && wasCheck && !/#/.test(m.san)) E.rl.save(byName);   // le roi sort d'un échec : « What a save! »
        if (g.lol && E.lol) E.lol.onMove(g, turn, m);                            // pack League of Legends : first blood, séries de prises, legendary kill
        paint(uci);
        const thinkMs = g.pl[turn].human && g.tTurn ? performance.now() - g.tTurn : null;
        // PRISE DE CONSCIENCE : E.N.O.S. a compris que le joueur gaffe exprès ; à son premier coup contre lui, la partie s'arrête et il parle (js/enos_awake.js)
        if (g.pl[turn].human && g.mode.human && E.enosAwake && E.enosMem && E.enosMem.armed() && !E.enosMem.gone() && enosOpp()) {
          g.token++; clearInterval(g.clkI); if (E.botChat) E.botChat.unmountAll(); status("");
          await E.enosAwake.run({ length: E.settings.get("enos.awlen", ""), mode: E.settings.get("enos.awmode", ""), firstMs: thinkMs }); backHome(); return;
        }
        if (g.void) { g.busy = false; status(""); return; }                           // E.N.O.S. absent : le coup est joué, rien ne répond
        let ev;
        try { ev = await K.evaluate(g.fen, 420); } catch (e) { ev = { w: evalBefore, best: "" }; }
        if (tok !== g.token) return;
        let j;
        try { j = await K.judge(before, uci, { w: evalBefore, best: bestUci }, ev, turn, 420); } catch (e) { j = { q: K.quality(before, uci, evalBefore, ev.w, turn), before: { w: evalBefore, best: bestUci }, after: ev }; }
        if (tok !== g.token) return;
        const q = j.q, bu = j.before.best || bestUci, bestSan = bu && bu !== uci ? K.san(before, bu) : "";
        if (meta.brilliant && q.loss <= 60) { q.key = "brilliant"; q.label = K.QUALITY.brilliant; }
        if (bu && uci === bu && q.key !== "brilliant" && q.loss <= 8) { q.key = "best"; q.label = K.QUALITY.best; }
        let bookExit = false;
        if (g.inBook) {                                               // livre d'ouvertures : un coup de théorie n'est jamais jugé sur une évaluation superficielle (comme « Livre » sur Chess.com)
          const path = g.moves.map((x) => x.san).concat(m.san), name = K.inBook(path);
          if (name == null) { g.inBook = false; bookExit = true; }
          else if (q.key !== "brilliant" && q.loss < 250) { q.key = "book"; q.label = K.QUALITY.book; q.opening = name; }
        }
        ev = j.after; g.evalW = ev.w; g.bestUci = ev.best; g.moves.push({ ew: ev.w, san: m.san, uci, color: turn, q, bestSan, n: g.moves.length + 1, before: q.before, after: q.after, loss: q.loss, key: q.key, label: q.label, best: bestSan, best_uci: bu && bu !== uci ? bu : "", bookExit });
        const victim = turn === "w" ? "b" : "w", mvRec = g.moves[g.moves.length - 1]; mvRec.by = byName;
        if (g.pl[victim].gain && ["inaccuracy", "mistake", "miss", "blunder"].includes(q.key)) {          // Naskurieux : +200 Elo à chaque inexactitude, erreur ou gaffe de l'adversaire
          g.pl[victim].elo = Math.min(3200, g.pl[victim].elo + 200); mvRec.eloUp = g.pl[victim].elo;
          E.ui.toast(`${g.pl[victim].name} : +200 Elo → ${g.pl[victim].elo}`, "ok", 2600); E.vibrate(20);
        }
        if (g.pl[turn].gain && (q.key === "best" || q.key === "brilliant")) {                   // buff : Naskurieux gagne aussi +200 Elo quand LUI joue le meilleur coup
          g.pl[turn].elo = Math.min(3200, g.pl[turn].elo + 200); mvRec.eloSelf = g.pl[turn].elo;
          E.ui.toast(`${g.pl[turn].name} : meilleur coup, +200 Elo → ${g.pl[turn].elo}`, "ok", 2600);
        }
        const dropElo = (col) => { const q2 = g.pl[col]; q2.elo = Math.max(1, q2.elo - 100); mvRec.eloDown = { col, elo: q2.elo }; E.ui.toast(`${q2.name} : −100 Elo → ${q2.elo}`, "warn", 2600); };
        if (g.pl[turn].lose && ["inaccuracy", "mistake", "miss", "blunder"].includes(q.key)) dropElo(turn);                  // Naskolit se trompe
        if (g.pl[victim].lose && (q.key === "best" || q.key === "brilliant")) dropElo(victim);                         // ... ou l'adversaire trouve le meilleur coup
        if (m.captured && (m.captured === "n" || m.captured === "b")) { g.lostMinor[victim]++; mvRec.minorLost = { col: victim, n: g.lostMinor[victim] }; }
        if (q.key === "brilliant") { g.brill[turn]++; E.vibrate(30); const rl = g.rl && E.rl, lol = g.lol && E.lol; setTimeout(() => rl ? E.rl.brilliant() : lol ? E.lol.brilliant() : E.chessSound && E.chessSound.play("brilliant"), 250); }   // Rocket League : « This is Rocket League » ; League of Legends : maîtrise
        if (g.lol && E.lol && g.pl[turn].human && q.key === "blunder") E.lol.missing(m.to);                 // League of Legends : ping « ? » sur la gaffe du joueur
        // GAFFE DU JOUEUR contre un autre bot : avant le verdict, un silence — E.N.O.S. passe la tête par le bord de l'écran, regarde la case, regarde le joueur,
        // refait l'aller-retour, et c'est seulement quand il parle que le jugement s'affiche (js/enos_peek.js).
        if (E.enosMem && g.mode.human && g.pl[turn].human) E.enosMem.move({ key: q.key, loss: q.loss, dt: thinkMs, san: m.san, fen: before, uci, n: Math.ceil(g.ch.history().length / 2) });
        const peekOk = !!(E.enosPeek && E.enosVoice && E.enosVoice.peekOn() && g.mode.human && g.pl[turn].human && !g.teams && g.id !== "coach" && !(E.enosVoice.host() === "eto" ? etoOpp() : enosOpp()));      // le compagnon ne vient pas voir une partie qu'il joue lui-même
        if (peekOk && q.key === "blunder" && !g.ch.game_over()) {
          const L2 = E.coachLib, UN = { p: "un pion", n: "ton cavalier", b: "ton fou", r: "ta tour", q: "ta dame" }, frS = (t) => String(t || "").replace(/^[KQRBN]/, (x) => ({ K: "R", Q: "D", R: "T", B: "F", N: "C" })[x]); let kind = "blunder", piece = "", sq = m.to, detail = bestSan ? `Il fallait ${frS(bestSan)}.` : "";
          try {
            if (q.before >= 9000 && q.after < 9000) { kind = "mate_missed"; detail = bestSan ? `Il y avait mat : ${frS(bestSan)}.` : "Il y avait mat."; }
            else if (q.after <= -9000 || (L2 && L2.matesInOne && L2.matesInOne(g.ch))) { kind = "mate_allowed"; detail = `${frS(m.san)} laisse un mat.`; }
            else { const h = L2 && L2.hanging ? L2.hanging(g.ch, m.to) : null; if (h) { kind = "hang"; piece = h.piece; sq = h.sq; if (E.enosMem) E.enosMem.hung(h.piece, h.sq, m.san); detail = `${frS(m.san)} laisse ${UN[h.piece] || "une pièce"} en prise en ${h.sq}.`; } }
          } catch (e) { /* roast générique */ }
          let shown = false; const reveal = () => { if (shown) return; shown = true; judge(g.moves[g.moves.length - 1], meta); paint(); };
          // contre G.R.I.N. : la scène à deux (il se tord de rire pendant qu'E.N.O.S. regarde ; sa réplique de gaffe habituelle est remplacée par ce fou rire)
          const gst = g.persona && g.persona[turn === "w" ? "b" : "w"], PT = E.personaTalk;
          const duo = gst && gst.id === "grin" && PT && PT.hysteria ? { el: [...document.querySelectorAll(".pv-grin")].find((e) => e.getBoundingClientRect().width > 0), laugh: () => PT.hysteria(gst), done: () => PT.calm(gst) } : null;
          if (duo) g.sceneN = g.moves.length;
          await E.enosPeek.run({ board: $("#df-board"), sq, kind, piece, detail, onReveal: reveal, duo }); reveal();
          if (tok !== g.token) return;
        } else judge(g.moves[g.moves.length - 1], meta);
        g.busy = false;
        paint(); saveDaily(); saveLive();
        // gaffe catastrophique du joueur : continuer ou annuler ?
        if (g.mode.human && g.pl[turn].human && q.key === "blunder" && g.id !== "coach" && !g.o.ranked && !(meta && meta.tik) && !g.ch.game_over()) {
          const cancel = await new Promise((res) => E.ui.sheet({ title: "Gaffe catastrophique", html: `<p class="muted" style="margin-bottom:14px;line-height:1.5">Ton coup <b>${esc(m.san)}</b> te coûte ${q.loss} cp.${bestSan ? ` Il fallait jouer <b style="color:#7bd64d">${esc(bestSan)}</b>.` : ""}</p>`, options: [...(E.etoWhy ? [{ label: "POURQUOI ?", cls: "pri", fn: () => res("why") }] : []), { label: "ANNULER LE COUP", fn: () => res(true) }, { label: "CONTINUER", fn: () => res(false) }], onClose: () => res(false) }));
          if (cancel === "why" && tok === g.token) {                                              // les mains hologrammes rejouent la gaffe et ses conséquences, puis ramènent la partie juste avant
            const snap = g.snaps[g.snaps.length - 1]; g.busy = true; status("ETO t'explique ta gaffe…");
            try { await E.etoWhy({ board: $("#df-board"), before: snap.fen, after: g.fen, uci, mover: turn, render: (fen, last) => B.render($("#df-board"), B.parse(fen).m, { flip: g.flip, last }) }); } catch (e) { /* explication facultative */ }
            g.busy = false; if (tok === g.token) { if (E.enosMem) E.enosMem.undone(); rewind(1); return; }
          }
          if (cancel === true && tok === g.token) { if (E.enosMem) E.enosMem.undone(); rewind(1); return; }
          if (cancel === false && E.enosMem) E.enosMem.kept();                                    // il pouvait annuler, il a gardé sa gaffe
        }
        if (g.ch.in_stalemate() && g.mode.human && g.pl[turn].human && !g.teams && g.id !== "coach" && E.enosBoss && E.enosBoss.on()) {     // 1.183 : PAT du joueur → E.N.O.S. devient boss (js/enos_boss.js) ; la partie reste nulle
          const mine = Object.entries(B.parse(g.fen).m).find(([, p]) => p === (turn === "w" ? "K" : "k"));
          g.busy = true; let r = null; try { r = await E.enosBoss.run({ board: $("#df-board"), sq: mine ? mine[0] : null, color: turn }); } catch (e) { /* le pat reste un pat */ } g.busy = false; if (tok !== g.token) return;
          if (r && r.reward && E.ui && E.ui.toast) E.ui.toast(`Survivant d'E.N.O.S. · +${r.reward} ${E.eco ? E.eco.NAME : ""}`, "ok");
        } else if (g.ch.in_stalemate() && g.mode.human && g.pl[turn].kind === "stale" && g.pl[victim].human && !g.teams && E.enosBoss && E.enosBoss.on()) {   // NASKO PRIME vient de TE mettre pat → le boss aussi (son intro à lui)
          const hk = Object.entries(B.parse(g.fen).m).find(([, p]) => p === (victim === "w" ? "K" : "k"));
          g.busy = true; let r = null; try { r = await E.enosBoss.run({ board: $("#df-board"), sq: hk ? hk[0] : null, color: victim, by: "prime" }); } catch (e) { /* le pat reste un pat */ } g.busy = false; if (tok !== g.token) return;
          if (r && r.reward && E.ui && E.ui.toast) E.ui.toast(`Survivant d'E.N.O.S. · +${r.reward} ${E.eco ? E.eco.NAME : ""}`, "ok");
        } else if (peekOk && g.ch.in_stalemate() && q.before >= 300) {                                   // PAT offert alors que le joueur gagnait : E.N.O.S. vient voir ça aussi
          const ks = Object.entries(B.parse(g.fen).m).find(([, p]) => p === (turn === "w" ? "k" : "K"));
          g.busy = true; await E.enosPeek.run({ board: $("#df-board"), sq: ks ? ks[0] : m.to, kind: "stalemate", detail: "Le roi adverse n'a plus aucun coup : la partie est nulle." }); g.busy = false; if (tok !== g.token) return;
        }
        if (g.ch.game_over()) return finish(overText());
        for (const col of ["w", "b"]) { if (g.pl[col].transform && !g.pl[col].done && g.lostMinor[col] >= minorNeed(col)) { await ghorTransform(col, tok); if (tok !== g.token) return; } }   // plus de 2 pièces mineures perdues : GhorGhor se réveille
        for (const col of ["w", "b"]) { if (g.pl[col].raph && g.pl[col].raph < 3) { await raphCheck(col, tok); if (tok !== g.token) return; } }       // Raph : 800 -> 1200 -> E.N.O.S.
        if (!g.mode.human) await sleep(g.delay);
        next(tok);
      }

      function judge(mv, meta) {
        const c = COL[mv.q.key] || "#999", box = $("#df-judge");
        const who = g.pl[mv.color].name;
        const fogged = fogSide() === mv.color, txt = fogged ? "coup joué dans le brouillard" : K.describe(mv.q, mv.san, mv.bestSan);
        box.hidden = false;
        box.innerHTML = `<span class="kchip" style="--c:${c}">${esc(mv.q.label.toUpperCase())}</span><span>${esc(who)} · ${esc(txt)}</span>`;
        const humanMove = g.mode.human && g.pl[mv.color].human;
        let say = "";
        if (meta && meta.brilliant && !fogged) say = `${who} sacrifie ${meta.brilliant.piece} — ${meta.brilliant.mate ? "mat forcé en " + meta.brilliant.mate : "évaluation " + K.fmt(meta.brilliant.cp || 0)} (${(meta.brilliant.line || []).slice(0, 4).join(" ")}).`;
        else if (mv.q.key === "brilliant") say = taunt("brilliant", who);
        else if (mv.q.key === "blunder") say = taunt("blunder", who);
        else if (mv.q.key === "mistake" && !g.mode.human) say = taunt("mistake", who);
        if (g.ch.in_checkmate()) say = pick(TAUNT.mate);
        if (g.id === "coach" && humanMove && mv.q.key !== "best") say = txt;
        if (say) { const box2 = $("#df-say"); box2.hidden = false; box2.textContent = say; box2.onclick = () => E.ai && E.ai.speak && E.ai.speak(g.pl[mv.color].kind === "eto" ? "eto" : "enos", say); }
        if (humanMove || g.mode.duel) llm(mv, humanMove);
        chatEvents(mv);
        if (g.persona && E.personaPlay) E.personaPlay.onMove(g, mv, meta);                     // dialogues contextuels du roster principal (js/persona_talk.js)
        if (E.chessOst) E.chessOst.feed(g, mv);                                                // l'OST suit la tension de la partie
      }
      // la chat box réagit à chaque coup : ouverture (annonce, sortie de livre, refus), coups forts, brillants, gaffes, échecs, menaces de mat, frustration
      function chatEvents(mv) {
        const bc = E.botChat;
        if (!bc || !bc.count() || !g.talk) return;
        bc.tick();
        const c = mv.color, o = c === "w" ? "b" : "w", T = g.talk[c], O = g.talk[o], k = mv.q.key, d = { san: mv.san, open: g.openName };
        const prev = g.moves.length >= 2 ? g.moves[g.moves.length - 2].ew : 0, swing = (mv.ew - prev) * (c === "w" ? 1 : -1);
        const say = (I, kind) => !!I && I.say(kind, { ...d, elo: g.pl[I === g.talk.w ? "w" : "b"].elo });
        // ce que l'ADVERSAIRE du joueur qui vient de jouer répond : Elo gagné (Naskurieux) et pièces mineures perdues (GhorGhor) priment sur la réaction habituelle
        if (mv.eloDown) { /* Naskolit ne parle pas : rien à dire */ }
        const ml = mv.minorLost, oOverride = mv.eloUp ? "elo_up" : ml && g.talk[ml.col] && g.pl[ml.col].transform && ml.n < minorNeed(ml.col) ? "minor_lost" : "";
        if (mv.q.opening) { if (g.openName !== mv.q.opening) g.openName = mv.q.opening; d.open = g.openName; if (!g.openSaid && g.moves.length >= 3) { g.openSaid = true; say(T, "open_announce") || say(O, "open_announce"); } }
        if (mv.bookExit) { if (g.moves.length <= 10) say(O, "open_refused") || say(T, "open_end"); else say(T, "open_end") || say(O, "open_end"); }
        else if (k === "brilliant") { say(T, "bot_brilliant"); say(O, oOverride || "h_brilliant"); }
        else if (k === "blunder") { say(T, "bot_blunder"); say(O, oOverride || "h_blunder"); }
        else if (k === "mistake" || k === "miss") { say(T, "bot_mistake"); say(O, oOverride || "h_mistake"); }
        else if (k === "inaccuracy" && oOverride) say(O, oOverride);
        else if (k === "best" && mv.eloSelf) say(T, "elo_self");
        else if (k === "best" || k === "excellent") { if (swing >= 120) { say(T, "super"); if (!say(O, oOverride || "h_good")) { /* silence */ } } else say(T, "good") || say(O, oOverride || "h_good"); }
        else if (g.ch.in_check()) { say(T, "check"); say(O, oOverride || "check_received"); }
        else if (oOverride) say(O, oOverride);
        else say(T, "chat") || say(O, "chat");
        const ew = mv.ew, win = Math.abs(ew) >= 9000 ? (ew > 0 ? "w" : "b") : "";
        if (win && !g.mateSaid) { g.mateSaid = true; say(g.talk[win], "mate_coming"); say(g.talk[win === "w" ? "b" : "w"], "mate_danger"); }
        else if (!win) ["w", "b"].forEach((col) => {
          const I = g.talk[col];
          if (!I) return;
          const pov = ew * (col === "w" ? 1 : -1), n = g.moves.length;
          if (pov <= -300 && n - (g.fr[col] || -99) >= 8) { g.fr[col] = n; say(I, "frustration"); }
          else if (pov >= 500 && n - (g.wn[col] || -99) >= 10) { g.wn[col] = n; say(I, "winning"); }
        });
      }

      // ---- la roue du Jester : un Elo au hasard entre 1 et 3200, joué jusqu'au prochain tour de roue
      async function spinWheel(p, col, own) {
        const elo = 1 + Math.floor(Math.random() * 3200), tok = g.token, SEG = 8, COL8 = ["#a52727", "#1b1b22", "#c9a227", "#2b2b36", "#a52727", "#1b1b22", "#c9a227", "#2b2b36"];
        p.lastSpin = own; p.spins = (p.spins || 0) + 1;
        const idx = Math.min(SEG - 1, Math.floor((elo - 1) / 400)), within = ((elo - 1) % 400) / 400, ang = idx * 45 + within * 45;
        const o = document.createElement("div");
        o.className = "df-wheel";
        o.innerHTML = `<div class="wh-box"><b>🃏 LA ROUE DU JESTER</b><div class="wh-wrap"><i class="wh-ptr"></i><div class="wh" style="background:conic-gradient(${COL8.map((c, i) => `${c} ${i * 45}deg ${(i + 1) * 45}deg`).join(",")})">${COL8.map((c, i) => `<span style="transform:rotate(${i * 45 + 22.5}deg) translateY(calc(var(--wr) * -.72))">${i * 400 + (i ? 0 : 1)}</span>`).join("")}</div></div><div class="wh-res">…</div></div>`;
        document.body.appendChild(o);
        const fast = window.matchMedia("(prefers-reduced-motion: reduce)").matches || !E.settings.get("anim", true), wh = o.querySelector(".wh"), res = o.querySelector(".wh-res");
        E.vibrate([15, 30, 15]);
        if (!fast) { wh.style.transition = "transform 3.4s cubic-bezier(.12,.72,.1,1)"; void wh.offsetWidth; wh.style.transform = `rotate(${360 * 5 - ang}deg)`; }
        else wh.style.transform = `rotate(${-ang}deg)`;
        await sleep(fast ? 500 : 3500);
        if (!g || tok !== g.token) { o.remove(); return; }
        res.innerHTML = `<b>${elo}</b> Elo`; E.vibrate(25);
        await sleep(fast ? 500 : 1100);
        o.remove();
        if (!g || tok !== g.token) return;
        p.elo = elo;
        paint();
        E.ui.toast(`${p.name} : la roue donne ${elo} Elo`, "ok", 2600);
        const inst = g.talk && g.talk[col];
        if (inst) inst.say(elo < 800 ? "wheel_low" : elo < 2400 ? "wheel_mid" : "wheel_high", { elo });
      }

      // ---- GhorGhor se réveille : il dit sa phrase, l'écran glitche, l'ambiance s'assombrit, l'illustration change et il devient GhorGhor le vrai (GM, 3200 Elo, joue comme ETO)
      function glitchSound() {
        try {
          if (!E.settings.get("chess.sound", true)) return;
          const ac = (glitchSound.ac = glitchSound.ac || new (window.AudioContext || window.webkitAudioContext)()), t = ac.currentTime;
          if (ac.state === "suspended") ac.resume();
          const n = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.4), ac.sampleRate), data = n.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.35 ? 1 : 0.15) * (1 - i / data.length);
          const src = ac.createBufferSource(), g1 = ac.createGain(), o = ac.createOscillator(), g2 = ac.createGain();
          src.buffer = n; g1.gain.value = 0.5; src.connect(g1); g1.connect(ac.destination); src.start(t);
          o.type = "sawtooth"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(32, t + 1.6); g2.gain.setValueAtTime(0.35, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 1.7); o.connect(g2); g2.connect(ac.destination); o.start(t); o.stop(t + 1.7);
        } catch (e) { /* audio indisponible */ }
      }
      // GhorGhor se réveille après 3 pièces mineures perdues… mais une seule face à un gros morceau (ETO, E.N.O.S., Stockfish)
      const bigFoe = (p) => !!p && (p.talk === "eto" || p.talk === "enos" || p.talk === "glorius" || p.kind === "eto" || !!p.pure);
      const minorNeed = (col) => (bigFoe(g.pl[col === "w" ? "b" : "w"]) ? 1 : 3);
      function glitchFx(ms) {
        const app = document.getElementById("app");
        if (!app || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !E.settings.get("anim", true)) return sleep(Math.min(ms, 600));
        const ov = document.createElement("div");
        ov.className = "glitch-ov";
        document.body.appendChild(ov);
        glitchSound();
        return new Promise((res) => {
          const t0 = Date.now(), j = (x) => (Math.random() - 0.5) * x;
          const iv = setInterval(() => {
            if (Date.now() - t0 > ms) { clearInterval(iv); app.style.transform = ""; app.style.filter = ""; ov.remove(); return res(); }
            app.style.transform = `translate(${j(18)}px,${j(8)}px) skewX(${j(9)}deg)`;
            app.style.filter = `hue-rotate(${Math.round(j(200))}deg) contrast(${(1 + Math.random() * 0.9).toFixed(2)}) saturate(${(1 + Math.random() * 2).toFixed(2)})`;
            ov.innerHTML = Array.from({ length: 6 }, () => `<i style="top:${(Math.random() * 100).toFixed(1)}%;height:${(1 + Math.random() * 9).toFixed(1)}%;left:${j(40).toFixed(0)}px;background:${["#ff0033aa", "#00ffeeaa", "#ffffff88"][Math.floor(Math.random() * 3)]}"></i>`).join("");
          }, 55);
        });
      }
      async function ghorTransform(col, tok) {
        const p = g.pl[col], bc = E.botChat, old = g.talk[col];
        p.done = true;
        if (old) old.say("transform");
        await sleep(2000);
        if (!g || tok !== g.token) return;
        E.vibrate([60, 40, 60, 40, 140]);
        await glitchFx(1700);
        if (!g || tok !== g.token) return;
        Object.assign(p, { kind: "eto", elo: 3200, name: "GhorGhor le vrai", title: "GM", talk: "ghorreal" });
        delete p.style; delete p.skill;
        document.documentElement.classList.add("ghor");                          // l'ambiance de l'application s'assombrit
        if (bc && old) { const n = bc.replace(old, "ghorreal", "awake"); g.talk[col] = n; setTimeout(() => { if (g && tok === g.token && n) n.say("greet", { elo: 3200 }); }, 500); }
        paint();
      }

      // ---- RAPH (co-fondateur de DualPulse) : 800 Elo détendu ; s'il perd l'avantage, il se concentre (1200 Elo) ;
      //      s'il est en train de perdre (sans que ce soit déjà joué), E.N.O.S. apparaît dans son dos, parle, l'ambiance devient oppressante, Raph DEVIENT E.N.O.S.
      //      (pleine puissance, mind games, voix) et « fish » (ralenti) démarre.
      function raphAdv(col) { const w = g.evalW || 0; return col === "w" ? w : -w; }
      async function raphCheck(col, tok) {
        const p = g.pl[col], adv = raphAdv(col), bc = E.botChat;
        if (adv <= -330 && adv > -1600) return raphTakeover(col, tok);                                   // assez perdu pour qu'E.N.O.S. arrache la partie
        if (p.raph === 1 && adv <= -110) {
          p.raph = 2; p.elo = 1200; E.vibrate([30, 30, 30]); E.ui.toast("Raph se concentre : 1200 Elo", "warn", 2600);
          const old = g.talk[col]; if (bc && old) { const n = bc.replace(old, "raph2", "awake"); g.talk[col] = n; setTimeout(() => { if (g && tok === g.token && n) n.say("transform", {}, true); }, 400); }
          paint();
        }
      }
      function oppressSound(sec) {                                                                         // grondement grave + battements de cœur qui ralentissent
        try { if (!E.settings.get("chess.sound", true)) return; const ac = (glitchSound.ac = glitchSound.ac || new (window.AudioContext || window.webkitAudioContext)()), t = ac.currentTime; if (ac.state === "suspended") ac.resume();
          const o = ac.createOscillator(), o2 = ac.createOscillator(), gd = ac.createGain(), lp = ac.createBiquadFilter(); o.type = "sawtooth"; o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(30, t + sec); o2.type = "sine"; o2.frequency.value = 36;
          lp.type = "lowpass"; lp.frequency.value = 220; gd.gain.setValueAtTime(0.0001, t); gd.gain.exponentialRampToValueAtTime(0.5, t + sec * 0.6); gd.gain.exponentialRampToValueAtTime(0.0001, t + sec + 0.8);
          o.connect(lp); o2.connect(lp); lp.connect(gd); gd.connect(ac.destination); o.start(t); o2.start(t); o.stop(t + sec + 1); o2.stop(t + sec + 1);
          for (let k = 0, tt = 0.2; tt < sec; k++, tt += 0.55 + k * 0.12) for (const dt of [0, 0.16]) { const b = ac.createOscillator(), bg = ac.createGain(); b.frequency.setValueAtTime(70, t + tt + dt); b.frequency.exponentialRampToValueAtTime(38, t + tt + dt + 0.14);
            bg.gain.setValueAtTime(0.9, t + tt + dt); bg.gain.exponentialRampToValueAtTime(0.001, t + tt + dt + 0.2); b.connect(bg); bg.connect(ac.destination); b.start(t + tt + dt); b.stop(t + tt + dt + 0.25); }
        } catch (e) { /* audio indisponible */ }
      }
      function oppressFx(ms) {                                                                             // l'écran s'éteint lentement, le rouge pulse, tout tremble un peu
        const ov = document.createElement("div"); ov.className = "raph-ov"; ov.innerHTML = '<i class="eye"></i>'; document.body.appendChild(ov);
        oppressSound(ms / 1000); void ov.offsetWidth; ov.classList.add("on"); document.documentElement.classList.add("enosmode");
        return sleep(ms).then(() => { ov.classList.add("out"); setTimeout(() => ov.remove(), 900); });
      }
      function fish(on, src, vol) {
        try { if (E.chessOst) E.chessOst.stop();                                 // une musique de thème passe avant l'OST ; toute coupure l'arrête aussi
          if (!on) { const a = E._fish; E._fish = null; if (!a) return; let v = a.volume; const iv = setInterval(() => { v -= 0.05; if (v <= 0) { clearInterval(iv); a.pause(); } else a.volume = v; }, 60); return; }
          if (E._fish || !E.settings.get("chess.sound", true)) return; const a = (E._fish = new Audio(/^blob:/.test(src || "") ? src : (E.assetBase || "") + (src || "audio/raph/fish.mp3"))); a.loop = true; a.volume = 0; a.base = vol || 0.5; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {});
          let v = 0; const iv = setInterval(() => { v += 0.03; const top = a.base * (a.duck ? DUCK : 1); if (v >= top || E._fish !== a) { clearInterval(iv); if (E._fish === a) a.volume = top; } else a.volume = v; }, 80); } catch (e) { /* audio indisponible */ }
      }
      // la musique s'efface quand un bot parle (voix du roster : js/persona_voice.js), puis revient
      const DUCK = 0.3;
      E.musicDuck = (on) => { if (E.chessOst) E.chessOst.duck(on); const a = E._fish; if (!a) return; a.duck = !!on; if (a.rage) return;
        clearInterval(a.dk); const to = a.base * (on ? DUCK : 1);
        a.dk = setInterval(() => { const v = a.volume + (to > a.volume ? 0.03 : -0.06); if (E._fish !== a || Math.abs(to - a.volume) <= 0.06) { clearInterval(a.dk); if (E._fish === a) a.volume = to; } else a.volume = Math.max(0, Math.min(1, v)); }, 50); };
      E.raphFish = fish;
      // ---- THÈME E.N.O.S. : HUD rouge vif (css/enos_theme.css), son thème musical en boucle, et son regard qui passe d'une pièce à l'autre comme s'il calculait
      const enosOpp = () => !!(g && g.mode && g.mode.human && ["w", "b"].some((c) => g.pl[c] && g.pl[c].talk === "enos"));
      let gazeIv = 0, gazeN = 0, musT = 0;
      function gazeTick() {
        if (!g || !E.animIcons || !E.animIcons.look) return; const av = document.querySelector("#df-botchat canvas.bot-anim[data-bot='enos']"); if (!av) return;
        const col = g.pl.w.talk === "enos" ? "w" : "b", thinking = g.busy && g.ch.turn() === col; gazeN++;
        if (!thinking && gazeN % 3) return;                                                     // en calcul : saccades toutes les 0,24 s ; sinon plus lentement
        if (Math.random() < (thinking ? 0.04 : 0.18)) { E.animIcons.look(av, null); return; }
        const sq = []; g.ch.board().forEach((row, r) => row.forEach((p, f) => { if (p) sq.push({ s: "abcdefgh"[f] + (8 - r), c: p.color }); }));
        let pool = thinking ? sq : sq.filter((x) => x.c !== col); if (g.last && Math.random() < 0.25) pool = g.last.map((s2) => ({ s: s2 }));
        const pick = pool[Math.floor(Math.random() * pool.length)]; if (!pick) return; const el = document.querySelector(`#df-board [data-sq="${pick.s}"]`); if (!el) return;
        const r = el.getBoundingClientRect(); E.animIcons.look(av, r.left + r.width / 2, r.top + r.height / 2);
      }
      function enosMode(on) {
        const H = document.documentElement;
        if (on) { if (!packLook() && !H.classList.contains("enostheme")) { H.classList.add("enostheme", "et-enter"); setTimeout(() => H.classList.remove("et-enter"), 1700); }
          fish(false); clearTimeout(musT); musT = setTimeout(() => fish(true, "audio/enos/ost.mp3"), 250); clearInterval(gazeIv); gazeIv = setInterval(gazeTick, 240); }
        else { clearTimeout(musT); H.classList.remove("enostheme", "et-enter"); clearInterval(gazeIv); gazeIv = 0; if (E.enosMind) E.enosMind.close(); }
      }
      E.enosModeOff = () => enosMode(false); E.enosMode = enosMode;
      // ---- THÈME ETO : application blanche, rayons azur, ciel nuageux (css/enos_theme.css), son thème musical, et sa PENSÉE visible (js/eto_mind.js)
      const etoOpp = () => !!(g && g.mode && g.mode.human && ["w", "b"].some((c) => g.pl[c] && g.pl[c].talk === "eto"));
      // ETO compagnon (1.163) : il donne le bilan, vient voir les gaffes (js/enos_peek.js) et, si « eto.hostTheme », habille toutes les parties du joueur
      const hostEto = () => E.settings.get("chess.host", "enos") === "eto";
      const hostTheme = () => !!(g && g.mode && g.mode.human && g.id !== "coach" && hostEto() && E.settings.get("eto.hostTheme", true) !== false);
      // style du thème d'ETO (réglage « eto.skin ») : « neon » (défaut : noir, néons cyan et bleu, plateau noir et bleu) ou « ciel » (blanc et azur)
      const etoSkin = () => (E.settings.get("eto.skin", "neon") === "ciel" ? "ciel" : "neon");
      function etoMode(on, arena) {
        const H = document.documentElement;
        if (on) { if (!packLook()) H.classList.toggle("etoneon", etoSkin() === "neon"); if (!packLook() && !H.classList.contains("etotheme")) { H.classList.add("etotheme", "et-enter"); setTimeout(() => H.classList.remove("et-enter"), 1700); }
          fish(false); clearTimeout(musT); musT = setTimeout(() => fish(true, "audio/eto/ost.mp3"), 250); if (E.etoMind && !arena) E.etoMind.mount($("#df-botchat")); }
        else { clearTimeout(musT); H.classList.remove("etotheme", "etoneon"); if (E.etoMind) E.etoMind.unmount(); }
      }
      E.etoModeOff = () => etoMode(false);
      // ---- G.R.I.N. : sa musique de cirque (audio/grin/ost.mp3, usage perso : à remplacer avant diffusion). Quand il sort de son personnage (colère, js/persona_talk.js),
      // la musique se coupe NET, puis revient quand il se recompose.
      const grinOpp = () => !!(g && g.mode && g.mode.human && ["w", "b"].some((c) => g.pl[c] && g.pl[c].talk === "grin"));
      let grinT = 0;
      function grinMode(on) {
        const PT = E.personaTalk;
        if (on) { fish(false); clearTimeout(musT); musT = setTimeout(() => fish(true, "audio/grin/ost.mp3", 0.22), 250);           // très en dessous de sa voix (musique à −14 LUFS, voix à −16 LUFS)
          if (PT) PT.onMood = (id, m, ms) => { const a = E._fish; if (id !== "grin" || !a || !/grin\/ost/.test(a.src)) return;
            if (m === "rage") { clearTimeout(grinT); clearInterval(a.dk); a.rage = true; a.volume = 0; grinT = setTimeout(() => { if (E._fish !== a) return; a.rage = false; let v = 0; const iv = setInterval(() => { v += 0.02; const top = a.base * (a.duck ? DUCK : 1); if (v >= top || E._fish !== a) { clearInterval(iv); if (E._fish === a) a.volume = top; } else a.volume = v; }, 80); }, ms + 600); } }; }
        else { clearTimeout(grinT); if (PT) PT.onMood = null; }
      }
      E.grinModeOff = () => grinMode(false);
      // ---- GLORIUS (1.165) : thème noir et or animé, frises grecques (css/glorius.css), entrée en scène avec son son, puis « Thermopylae » (usage perso : à remplacer avant diffusion)
      const gloOpp = () => !!(g && g.mode && g.mode.human && ["w", "b"].some((c) => g.pl[c] && g.pl[c].talk === "glorius"));
      function gloriusMode(on) {
        if (on) { fish(false); clearTimeout(musT); const ms = E.glorius ? (packLook() ? 0 : (E.glorius.theme(true), E.glorius.enter())) : 0; musT = setTimeout(() => fish(true, "audio/glorius/ost.mp3", 0.34), ms + 150); }
        else { clearTimeout(musT); if (E.glorius) E.glorius.theme(false); }
      }
      E.gloriusModeOff = () => gloriusMode(false);
      // ---- PACK ROCKET LEAGUE (1.175, PRIVÉ : js/rl.js, css/rl.css) : stade la nuit, skin « rocket » imposé, foule du stade (audio/games/flick/amb_1.ogg) et sons du jeu
      // (usage perso). Compte à rebours 3-2-1-GO seulement quand le joueur a les Blancs : le plateau est bloqué jusqu'au « GO » (un premove reste possible, il part au GO).
      function rlMode(on, spect) {
        if (on) {
          if (!rlOk() || !g) return;
          g.rl = true; E.rl.theme(true);                                          // 1.177 : ne touche plus à la musique ; la foule a son propre canal
          clearTimeout(rlCrowdT); rlCrowdT = setTimeout(() => { if (g && g.rl) E.rl.crowd(true); }, 300);
          if (!spect && g.mode.human && g.me === "w" && !g.teams && !g.moves.length && g.pl.w.human === true) {
            const gg = g, tok = g.token; g.busy = true; g.rlKick = true; status("Coup d'envoi…");
            E.rl.kickoff().then(() => { if (g !== gg || tok !== g.token || g.over) return; g.busy = false; g.rlKick = false; status("À toi de jouer"); if (g.pre) next(g.token); });
          }
        } else { clearTimeout(rlCrowdT); if (g) g.rl = false; if (E.rl) E.rl.theme(false); }
      }
      let rlCrowdT = 0;
      E.rlModeOff = () => rlMode(false);
      // ---- musique de la Faille de l'invocateur (1.177, PRIVÉ, usage perso) : une MUSIQUE au choix comme les autres, indépendante du skin
      function sriftMode(on) {
        if (on) { if (!lolOk()) return; fish(false); clearTimeout(musT); musT = setTimeout(() => fish(true, "audio/lol/faille.ogg", 0.3), 250); }
        else clearTimeout(musT);
      }
      // ---- PACK LEAGUE OF LEGENDS (1.176, PRIVÉ : js/lol.js, css/lol.css) : skin « lol » imposé, « partie trouvée » à l'entrée, annonces des prises
      // (toi = ton camp ; en combat de bots = les Blancs), maîtrise sur un brillant, ping « ? » sur tes gaffes, VICTOIRE / DÉFAITE. Pas de musique.
      function lolMode(on, spect) {
        if (on) {
          if (!lolOk() || !g) return; const matched = !!g.o.ranked;                // classé : la recherche d'adversaire a déjà joué ces sons
          g.lol = true; g.lolMe = bottom(); g.lolSt = E.lol.newState(); E.lol.theme(true);   // « nous » = le camp du bas (combat de bots : le bot du bas) ; ne touche plus à la musique
          if (!g.moves.length) { if (!matched) E.lol.intro(); }
          else g.lolSt.first = g.moves.some((x) => /x/.test(x.san || ""));        // partie reprise : le first blood a-t-il déjà eu lieu ? (les séries repartent de zéro)
        } else { if (g) g.lol = false; if (E.lol) E.lol.theme(false); }
      }
      E.lolModeOff = () => lolMode(false);
      async function raphTakeover(col, tok) {
        const p = g.pl[col], bc = E.botChat; p.raph = 3; g.busy = true;
        const old = g.talk[col]; let I = old;
        if (bc && old) { I = bc.replace(old, "raph3", "awake"); g.talk[col] = I; }
        E.vibrate([80, 60, 80]); paint();
        await sleep(600); if (!g || tok !== g.token) return;
        if (I) I.say("takeover", {}, true);
        await sleep(9200); if (!g || tok !== g.token) return;                                               // la phrase d'E.N.O.S. (voix v3, ~7 s) va jusqu'au bout
        E.vibrate([40, 80, 40, 80, 200]);
        await oppressFx(3200); if (!g || tok !== g.token) return;
        await glitchFx(1100); if (!g || tok !== g.token) return;
        Object.assign(p, { kind: "sf", elo: (E.TOP_ELO || 3650), power: 100, top: true, hunt: true, name: "E.N.O.S.", title: "GM", talk: "enos" });
        if (bc && I) { const n = bc.replace(I, "enos", "awake"); g.talk[col] = n; if (E.mind && g.mode.human) E.mind.start(g, n); setTimeout(() => { if (g && tok === g.token && n) n.say("raph_now", {}, true); }, 700); }
        enosMode(true); g.busy = false; buttons(); paint();                                     // E.N.O.S. prend la place de Raph : son thème, sa musique, son regard, et sa pensée visible
      }

      // commentaire facultatif d'ETO (Groq) pour les coups marquants
      async function llm(mv, humanMove) {
        if (!E.ai || !E.ai.configured() || !E.settings.get("chess.comment", true)) return;
        if (!["brilliant", "blunder", "mistake"].includes(mv.q.key) && !(g.mode.duel && g.moves.length % 6 === 0)) return;
        const seq = ++g.sayN, tok = g.token, persona = (g.mode.duel ? (g.pl[mv.color].kind === "eto" ? "eto" : "enos") : E.settings.get("persona", "enos") === "eto" ? "eto" : "enos");
        const q = `Partie d'échecs${g.mode.duel ? ` entre ${g.pl.w.name} (Blancs) et ${g.pl.b.name} (Noirs)` : ""}. Dernier coup : ${mv.san} par ${g.pl[mv.color].name}, jugé ${mv.q.label} (${mv.q.loss} cp de perte). ${mv.bestSan ? "Le meilleur était " + mv.bestSan + "." : ""} Évaluation : ${K.fmt(g.evalW)} (Blancs). Réagis en UNE phrase courte, dans ton style.`;
        try {
          const t = await E.ai.chat(persona, q, () => {}, { oneShot: true, system: E.ai.PERSONAS[persona].system(E.ai.name()) + " Tu commentes une partie d'échecs : une seule phrase." });
          if (seq === g.sayN && tok === g.token) { const b = $("#df-say"); b.hidden = false; b.textContent = t; b.onclick = () => E.ai.speak(persona, t); }
        } catch (e) { /* le gabarit reste affiché */ }
      }

      // ---- retour en arrière, indice, abandon
      function rewind(n) {
        let s = null;
        for (let i = 0; i < n && g.snaps.length; i++) { s = g.snaps.pop(); g.ch.undo(); }
        if (!s) return;
        if (s.clk) g.clk = s.clk;
        g.fen = s.fen; g.evalW = s.evalW; g.bestUci = s.bestUci; g.moves.length = s.n; g.last = s.last; g.brill = s.brill; g.inBook = s.inBook; g.seen = s.seen || L.startSeen(s.fen); if (s.lostMinor) g.lostMinor = s.lostMinor; if (s.elos) { for (const c of ["w", "b"]) { const pp = g.pl[c]; if (pp.gain || pp.lose || pp.wheel) pp.elo = s.elos[c]; } } g.sel = ""; g.hint = null; g.over = ""; g.busy = false;
        $("#df-judge").hidden = true; $("#df-say").hidden = true; if (g.persona && E.personaPlay) E.personaPlay.rewind(g);
        paint(); status("Coup annulé"); next(g.token);
      }
      function undo() {
        if (E.mind) E.mind.undo(g);
        if (g) { g.pre = null; g.psel = ""; }                                      // annuler efface aussi le premove
        if (!g || g.busy || g.over || g.o.ranked) return;
        const n = g.teams ? 1 : g.pl[g.ch.turn()].human ? 2 : 1;
        if (g.snaps.length < n) return;
        g.token++; const t = g.token; rewind(n); g.token = t;
      }
      async function hint() {
        if (!g || g.busy || g.over || !g.pl[g.ch.turn()].human) return;
        status("Recherche d'un indice…");
        const r = await L.analyse(g.fen, { movetime: 700 });
        if (r.best) { g.hint = [r.best.slice(0, 2), r.best.slice(2, 4)]; g.sel = ""; status("Indice : " + K.san(g.fen, r.best)); paint(); }
      }
      function resign() {
        if (!g || g.over) return;
        E.ui.confirm("Abandonner ?", "La partie sera perdue.", "ABANDONNER", true).then((ok) => { if (ok && g && !g.over) doResign(); });
      }
      function doResign() { g.token++; L.abort && L.abort(); const c = g.me || g.ch.turn(); finish("Abandon — " + (c === "w" ? "les Noirs" : "les Blancs") + " gagnent"); }

      // ---- fin
      function finish(result, stopped) {
        if (!g) return;
        g.over = result; g.busy = false; g.token++; clearInterval(g.clkI);
        if (E.chessOst) E.chessOst.end();                                                    // l'OST redescend
        if (g.lol && E.lol && !stopped && (g.me || g.id === "combat")) { const w2 = /Blancs gagnent/.test(result) ? "w" : /Noirs gagnent/.test(result) ? "b" : ""; E.lol.end(!w2 ? "draw" : w2 === bottom() ? "win" : "lose"); }   // VICTOIRE / DÉFAITE
        if (E.mind && g.mode.human) { const w = /Blancs gagnent/.test(result) ? "w" : /Noirs gagnent/.test(result) ? "b" : ""; E.mind.end(g, stopped ? "" : !w ? "draw" : w === g.me ? "win" : "lose"); } if (g.tc && g.tc.days) saveDaily(); E.settings.set("defi.live", null); if (E.native && E.native.keepScreen) E.native.keepScreen(false);
        { const rb = ["w", "b"].map((c) => g.pl[c] && g.pl[c].roster && E.botRoster && E.botRoster.byId[g.pl[c].roster]).find((b) => b && b.adapt);                // bot adaptatif : il suit ton niveau
          if (rb && g.me && !stopped) { const win = /Blancs gagnent/.test(result) ? "w" : /Noirs gagnent/.test(result) ? "b" : ""; E.botRoster.adapted(win === g.me, !!win && win !== g.me); } }
        paint(); status(result);
        if (E.botChat && E.botChat.count() && !stopped && g.talk) {                // la chat box a le dernier mot
          const win = /Blancs gagnent/.test(result) ? "w" : /Noirs gagnent/.test(result) ? "b" : "", lose = win === "w" ? "b" : "w";
          if (!win) Object.values(g.talk).forEach((I) => I.say("draw"));
          else {
            const resign = /Abandon/.test(result);
            if (g.talk[win]) g.talk[win].say(resign ? "resign_win" : "mate_win");
            if (g.talk[lose] && !resign) g.talk[lose].say("mate_lose");
            E.botChat.result(g.talk[win] || null);
          }
        }
        if (g.persona && E.personaPlay) {                                                         // statistiques de confrontation, dernier mot, combinaison de G.R.I.N. à revoir
          const cb = E.personaPlay.end(g, result, stopped);
          if (cb) { const box = $("#df-say"), nm = (E.personaBots.BOTS[cb.bot] || {}).name || ""; box.hidden = false; box.textContent = "▶ Revoir la combinaison de " + nm; box.onclick = () => E.personaPlay.replayCombo(cb); }
        }
        if (E.enosMem && g.mode.human && g.me) E.enosMem.end({ res: result });            // il retient la partie ; trop de gaffes voulues : il a compris (prise de conscience à la prochaine partie contre lui)
        const rev = K.buildReview(g.moves, g.me || "w");
        const accW = K.buildReview(g.moves, "w").me.accuracy, accB = K.buildReview(g.moves, "b").me.accuracy;
        if (g.mode.human && g.me && !stopped && E.chessLearn) E.chessLearn.addGame(g.me, result, g.pl[g.me === "w" ? "b" : "w"].power || 100);
        if (g.moves.length >= 2) {
          const list = hist(); list.push({ t: Date.now(), title: g.mode.t.replace(/[^\p{L}\p{N} .'-]/gu, "").trim() + " · " + sideName("w") + " – " + sideName("b"), result, plies: g.moves.length, brill: g.brill.w + g.brill.b, acc: g.me ? (g.me === "w" ? accW : accB) : null, pgn: g.ch.pgn(),
            id: g.id, tc: g.tc ? g.tc.id : "", ...(g.tc && !g.teams ? { pwElo: g.pl.w.human ? null : g.pl.w.elo || null, pbElo: g.pl.b.human ? null : g.pl.b.elo || null } : {}), pw: sideName("w"), pb: sideName("b"), pk: [g.pl.w.kind || "", g.pl.b.kind || ""], bw: g.brill.w, bb: g.brill.b, me: g.me, accW, accB,
            ch: g.chat || [], mv: g.moves.map((m) => [m.uci, m.san, m.q.key, m.q.loss | 0, m.ew === undefined ? null : m.ew, m.bestSan || "", m.by || ""]),
            ...(g.teams ? { teams: { w: g.teams.w.map((x) => ({ name: x.name, talk: x.talk || "", elo: x.elo || 0, human: !!x.human, kind: x.kind || "" })), b: g.teams.b.map((x) => ({ name: x.name, talk: x.talk || "", elo: x.elo || 0, human: !!x.human, kind: x.kind || "" })) } } : {}) });   // enregistrement complet : [uci, san, jugement, perte, éval Blancs, meilleur coup]
          E.settings.set("defi.hist", list.slice(-150));
        }
        // ENYX et classement (1.178) : la partie du joueur est payée, la partie classée compte (js/eco.js, js/rank.js, js/m_ranked.js)
        if (g.mode.human && g.me && !stopped && !g.teams) {
          const ww = /Blancs gagnent/.test(result) ? "w" : /Noirs gagnent/.test(result) ? "b" : "", res = !ww ? "draw" : ww === g.me ? "win" : "lose", won = g.over;
          const gain = E.eco ? E.eco.chess({ res, mate: /mat/i.test(won), moves: g.moves.filter((x) => x.color === g.me).length, brill: g.brill[g.me], quiet: !!g.o.ranked }) : 0;
          if (g.o.ranked && E.rankedUi) { const gg = g, cp = !!g.o.ranked.cup, out = (cp ? E.cup : E.rank).record(res, g.o.ranked); g.o = { ...g.o, ranked: null };
            setTimeout(() => { if (g === gg && !$("#df-game").hidden) (cp ? E.cupUi : E.rankedUi).result({ ...out, res, gain, opp: gg.pl[gg.me === "w" ? "b" : "w"].name, why: result }); }, gg.rl && /mat/i.test(result) ? 5200 : gg.lol ? 2900 : 1100); }
        }
        const row = (c) => `<div class="df-sum"><b>${esc(sideName(c))}</b><span>précision ${(c === "w" ? accW : accB) == null ? "—" : (c === "w" ? accW : accB) + " %"}</span><span style="color:#1acfd6">✦ ${g.brill[c]} brillant${g.brill[c] > 1 ? "s" : ""}</span></div>`;
        E.vibrate(40);
        if (g.moves.length >= 8 && E.gameReview && !stopped) {                                    // BILAN DE LA PARTIE (js/game_review.js) : coups des deux camps, classement estimé, brillants possibles, coup par coup commenté
          const gg = g, rec0 = hist()[hist().length - 1], model = E.gameReview.build({ moves: g.moves, me: g.mode.human ? g.me || "" : "", result, names: { w: sideName("w"), b: sideName("b") }, pgn: g.ch.pgn() });
          setTimeout(() => { if (g !== gg || $("#df-game").hidden) return; E.gameReview.open(model, { flip: gg.flip, onReplay: () => launch(gg.id, gg.o), onEdit: E.chessEdit && rec0 ? () => E.chessEdit.open(rec0) : null }); }, Math.max(g.talk && E.botChat && E.botChat.count() ? 2400 : 900, g.rl && /mat/i.test(result) ? 5600 : 0, g.lol && !stopped ? 3000 : 0));   // Rocket League : le but et la victoire d'abord
        } else
        if (g.moves.length >= 2) { const gg = g, sheet = () => { if (g !== gg || $("#df-game").hidden) return; E.ui.sheet({ title: result, html: `${row("w")}${row("b")}<p class="muted" style="margin-top:10px;font-size:13px">${rev.critical.length ? "Moments clés : " + rev.critical.map((c) => `coup ${Math.ceil(c.n / 2)} (${c.san} ${c.label.toLowerCase()})`).join(", ") + "." : "Aucune gaffe majeure."}</p>`, options: [{ label: "COPIER LE PGN", fn: () => A.copy(g.ch.pgn()) }, ...(E.chessEdit ? [{ label: "🎬 CHESS EDIT STUDIO", fn: () => { const r = hist()[hist().length - 1]; if (r) E.chessEdit.open(r); } }] : []), { label: "REJOUER", fn: () => launch(g.id, g.o) }, { label: "FERMER" }] }); };   // pack Rocket League : après le but et la victoire
          if (g.rl && /mat/i.test(result)) setTimeout(sheet, 5600); else if (g.lol && !stopped) setTimeout(sheet, 3000); else sheet(); }
      }

      /** bilan d'une partie de l'historique */
      function review(rec) { if (!rec || !rec.mv || !E.gameReview) return; E.gameReview.open(E.gameReview.fromRec(rec), { onReplay: () => replay(rec), onEdit: E.chessEdit ? () => E.chessEdit.open(rec) : null }); }

      // ------------------------------------------------------------------ replay d'une partie enregistrée (même plateau, mêmes jugements)
      function replay(rec) {
        if (!rec || !rec.mv || !rec.mv.length) return;
        if (g) { g.token++; L.abort && L.abort(); }
        if (E.botChat) E.botChat.unmountAll(); document.documentElement.classList.remove("ghor", "enosmode"); if (E.raphFish) E.raphFish(false); if (E.enosModeOff) E.enosModeOff(); if (E.etoModeOff) E.etoModeOff(); if (E.grinModeOff) E.grinModeOff(); if (E.gloriusModeOff) E.gloriusModeOff(); if (E.rlModeOff) E.rlModeOff(); if (E.lolModeOff) E.lolModeOff();
        const fens = [START], c = new Chess();
        rec.mv.forEach((m) => { c.move({ from: m[0].slice(0, 2), to: m[0].slice(2, 4), promotion: m[0][4] }); fens.push(c.fen()); });
        const R = { rec, fens, k: 0, speed: 1, playing: false };
        const base = { id: rec.id || "replay", mode: { human: false, t: rec.title }, pl: { w: { name: rec.pw || "Blancs", elo: 3200 }, b: { name: rec.pb || "Noirs", elo: 3200 } }, me: null,
          token: (g ? g.token : 0) + 1, ch: new Chess(), fen: START, evalW: 0, bestUci: "", moves: [], snaps: [], over: "", busy: false, paused: false, sel: "", hint: null, last: null,
          brill: { w: 0, b: 0 }, flip: rec.me === "b", R };
        g = base;
        $("#df-home").hidden = true; $("#df-game").hidden = false; $("#df-judge").hidden = true; $("#df-say").hidden = true;
        const draw = (anim) => {
          const k = R.k, mvs = rec.mv.slice(0, k);
          g.ch = new Chess(fens[k]); g.fen = fens[k];
          g.moves = mvs.map((m, i) => ({ san: m[1], uci: m[0], color: i % 2 ? "b" : "w", q: { key: m[2], label: K.QUALITY[m[2]] || m[2], loss: m[3] }, bestSan: m[5], n: i + 1 }));
          g.brill = { w: g.moves.filter((m) => m.color === "w" && m.q.key === "brilliant").length, b: g.moves.filter((m) => m.color === "b" && m.q.key === "brilliant").length };
          g.evalW = k ? (mvs[k - 1][4] == null ? 0 : mvs[k - 1][4]) : 0;
          g.last = k ? [mvs[k - 1][0].slice(0, 2), mvs[k - 1][0].slice(2, 4)] : null;
          paint(anim && k ? mvs[k - 1][0] : undefined);
          const cur = k ? g.moves[k - 1] : null, box = $("#df-judge");
          box.hidden = !cur;
          if (cur) box.innerHTML = `<span class="kchip" style="--c:${COL[cur.q.key] || "#999"}">${esc(cur.q.label.toUpperCase())}</span><span>${esc(g.pl[cur.color].name)} · ${esc(K.describe(cur.q, cur.san, cur.bestSan))}</span>`;
          $("#df-say").hidden = true;
          status(`Coup ${k} / ${rec.mv.length}` + (k === rec.mv.length ? " · " + rec.result : ""));
          const sl = $("#rp-seek"); if (sl) sl.value = k;
          const pb = $("#rp-play"); if (pb) pb.textContent = R.playing ? "⏸" : "▶";
          const sp = $("#rp-speed"); if (sp) sp.textContent = R.speed + "×";
        };
        const go = (k, anim) => { R.k = Math.max(0, Math.min(rec.mv.length, k)); draw(anim); };
        const stop = () => { R.playing = false; clearTimeout(R.timer); };
        const tick = () => {
          if (!R.playing || g !== base) return;
          if (R.k >= rec.mv.length) { stop(); return draw(); }
          go(R.k + 1, true);
          R.timer = setTimeout(tick, 900 / R.speed);
        };
        $("#df-btns").innerHTML = `<div class="rp-bar"><button class="btn" id="rp-first">⏮</button><button class="btn" id="rp-prev">◂</button><button class="btn" id="rp-play">▶</button><button class="btn" id="rp-next">▸</button><button class="btn" id="rp-last">⏭</button><button class="btn" id="rp-speed">1×</button><button class="btn" id="b-flip">⟲</button></div><input type="range" id="rp-seek" min="0" max="${rec.mv.length}" value="0" style="width:100%;accent-color:var(--red);margin-top:8px">`;
        const on = (id, f) => { $("#" + id).onclick = f; };
        on("rp-first", () => { stop(); go(0); }); on("rp-prev", () => { stop(); go(R.k - 1); }); on("rp-next", () => { stop(); go(R.k + 1, true); }); on("rp-last", () => { stop(); go(rec.mv.length); });
        on("rp-play", () => { if (R.playing) return stop(), draw(); if (R.k >= rec.mv.length) go(0); R.playing = true; draw(); R.timer = setTimeout(tick, 400 / R.speed); });
        on("rp-speed", () => { R.speed = R.speed >= 8 ? 1 : R.speed * 2; draw(); });
        on("b-flip", () => { g.flip = !g.flip; draw(); });
        $("#rp-seek").oninput = (e) => { stop(); go(+e.target.value); };
        $("#df-back").onclick = () => { stop(); g.token++; $("#df-game").hidden = true; $("#df-home").hidden = false; paintHist(); $("#df-back").onclick = leave; };
        go(0);
      }

      /** adversaires de l'arène classée : tous les bots au niveau fixe et affiché (ni adaptatifs, ni en test, ni ceux dont l'Elo change en cours de partie) */
      const rankPool = () => {
        const out = [], priv = !E.plans || E.plans.isPrivate(), gone = E.enosMem && E.enosMem.gone();
        ["nasko", "lelex", "penoire", "ghorghor", "vinasko", "glorius", "grin", "titan", ...(E.aiBots ? E.aiBots.ids : [])].forEach((k) => { const f = FIGHT[k](); out.push({ id: k, name: f.name, elo: f.elo, img: botImg(k) }); });
        RB.filter((b) => !b.adapt && !b.witty && !b.real && typeof b.elo === "number").forEach((b) => out.push({ id: b.id, name: b.name, elo: b.elo, img: b.img, person: b.person }));
        out.push({ id: "brillant", name: "ETO", elo: 3650, img: "img/bots/eto.png" }); if (!gone) out.push({ id: "enos", name: "E.N.O.S.", elo: 3650, img: "img/bots/enos.png" });
        return out.filter((b) => b.elo && b.img && (priv || !(b.person || (E.aiBots && E.aiBots.def[b.id] && E.aiBots.def[b.id].player))));
      };
      const live = (cup) => { const x = liveGame(), k = (o) => !!(o && o.ranked && !!o.ranked.cup === !!cup); return g && !g.over && k(g.o) && !$("#df-game").hidden ? "ici" : x && k(x.o) ? x : null; };      // classée, ou match de tournoi (cup)
      el._api = { rankPool, rankedLive: live, resume: (x) => launch(x.id, { ...x.o, resume: x }), home: () => backHome(), launch, replay, review, drawMove, get g() { return g; }, setup, raphCheck: (col) => raphCheck(col, g.token),
        /** familles de l'accueil (pour l'Arène PC) : [[titre, [{id, name, img, elo}]]] */
        families: () => DFG.map(([t, ids]) => [t, ids.filter((id) => shownMode(id)).map((id) => { const m = MODES.find((x) => x.id === id), d = DFN[id] || [m.t.replace(/^[^\p{L}\p{N}]+/u, "")], rb = E.botRoster && E.botRoster.byId[id], ad = E.aiBots && E.aiBots.def[id];
          return { id, name: d[0], img: d[1] && !d[1].startsWith("cc:") ? d[1] : botImg(id), elo: rb ? (rb.adapt ? "ton niveau" : (rb.title ? rb.title + " " : "") + rb.elo) : ad ? ad.elo : "" }; })]),
        fighters: () => ({ ...FIGHT_NAMES }) };
      paintHist(); paintDaily();
      // 1.177 : retour dans l'application après qu'Android l'a fermée → la partie en cours reprend (js/nav_state.js pose E._navResume)
      document.addEventListener("visibilitychange", () => { if (document.hidden && g && !g.over && !$("#df-game").hidden) saveLive(); });
      if (E._navResume === "defis") { E._navResume = ""; const x = liveGame(); if (x) setTimeout(() => launch(x.id, { ...x.o, resume: x }), 60); }
    },
  });
})();
