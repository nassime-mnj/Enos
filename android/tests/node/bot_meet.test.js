// Rencontres entre bots (js/bot_meet.js) : toutes les paires de combattants donnent une scène complète, sans champ vide, courte, et polie envers les vraies personnes.
"use strict";
const path = require("path"), M = path.join(__dirname, "../../assets/mobile/js/");
global.window = { ENOS: {} };
require(M + "ai_bots.js"); require(M + "bot_roster.js"); require(M + "bot_meet.js");
const E = window.ENOS, BM = E.botMeet;
let ok = 0, bad = 0; const check = (c, m) => { if (c) ok++; else { bad++; console.log("ÉCHEC", m); } };
const house = ["nasko", "penoire", "naskurieux", "naskolit", "vinasko", "lelex", "ghorghor", "jester", "raph", "eto", "enos", "grin", "titan", "echo", "void", "tik"];
const ids = [...house, ...E.aiBots.ids, ...E.botRoster.list.filter((b) => !b.link).map((b) => b.id)];
const name = (id) => (E.botRoster.byId[id] || {}).name || (E.aiBots.def[id] || {}).name || id;
const elo = (id) => { const r = E.botRoster.byId[id]; return r ? r.real || r.elo || 1500 : (E.aiBots.def[id] || {}).elo || 2000; };
let n = 0, rnd = 0.37; const R = () => (rnd = (rnd * 9301 + 49297) % 233280 / 233280);
const RUDE = /tu vas perdre|tu n'aurais pas dû|cuisiner|souris pour ce soir|ce sera court|pleurer|volontaire|ne mérites|critique/i;
for (const a of ids) for (const b of ids) {
  for (let k = 0; k < 2; k++) {
    const sc = BM.scene({ id: a, name: name(a), elo: elo(a) }, { id: b, name: name(b), elo: elo(b) }, { rnd: R }); n++;
    const both = a !== "naskolit" && b !== "naskolit";
    if (both) check(sc.length >= 2, `${a} / ${b} : scène incomplète ${JSON.stringify(sc)}`);
    for (const [s, t] of sc) {
      check(!/[{}]|undefined|\bnull\b/.test(t) && t.length <= 160 && t.trim().length > 1, `${a} / ${b} : « ${t} »`);
      check((s ? b : a) !== "naskolit", `${a} / ${b} : Naskolit parle`);
      const spk = s ? a : b, tgt = s ? b : a;   // tgt = celui qui est visé par la phrase prononcée par l'autre
      if (BM.who(s ? a : b).real) check(!RUDE.test(t), `${a} / ${b} : pique envers une vraie personne « ${t} »`);
    }
  }
}
check(BM.scene({ id: "enos", name: "E.N.O.S.", elo: 3650 }, { id: "eto", name: "ETO", elo: 3650 }).length === 3, "E.N.O.S. / ETO : dialogue écrit");
check(BM.scene({ id: "eto", name: "ETO", elo: 3650 }, { id: "enos", name: "E.N.O.S.", elo: 3650 })[0][0] === 1, "paire inversée : E.N.O.S. garde ses répliques");
check(/chat|1 Elo/.test(BM.scene({ id: "enos", name: "E.N.O.S.", elo: 3650 }, { id: "r_mittens", name: "Mittens", elo: 3200 })[0][1]), "E.N.O.S. reconnaît Mittens (identifiant r_mittens)");
check(BM.who("r_sassy_cat").reg === "chat" && BM.rel(BM.who("r_sassy_cat"), BM.who("r_cool_cat")) === "family", "les chats se reconnaissent entre eux");
check(/joue vraiment au hasard/.test(BM.who("r_noel").trait), "réputation tirée de la fiche : " + BM.who("r_noel").trait);
check(BM.who("magnus").real && BM.who("magnus").reg === "neutre", "vraie personne : registre neutre");
console.log(`${n} rencontres composées · ${ok} OK, ${bad} échec(s)`);
process.exit(bad ? 1 : 0);
