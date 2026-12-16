"use strict";
// PACKS DANS LES EDITS (1.177) — Chess Edit / MultiEdit : quand le skin de l'échiquier est un pack PRIVÉ (Rocket League, League of Legends),
// la vidéo prend ses pièces, son terrain et ses sons (usage perso, comme dans les parties).
//   E.packEdit.id()          "rocket" | "lol" | "" : pack du skin choisi (offre privée seulement)
//   E.packEdit.sounds()      le pack apporte-t-il ses sons (réglage « pack.sound ») ?
//   E.packEdit.ensure()      charge js/pack_edit_data.js (2 Mo : jamais au démarrage) -> Promise<bool>
//   E.packEdit.img(code)     data: URI d'une pièce (« wk », « bp »…) ou du terrain (« plateau ») du pack, sinon ""
//   E.packEdit.sfx(ev, pack) sons du pack calés sur l'impact de chaque coup : [{ t, id, gain, bus, ply }] (ids « rl_* » / « lol_* », buffers : window.ENOS_PACK.snd)
// Les images restent en data: URI (un canvas qui dessine une image des assets ne peut plus être exporté en vidéo dans le WebView).
(() => {
  const E = (window.ENOS = window.ENOS || {}), P = (E.packEdit = {});
  P.id = () => (E.rl && E.rl.active && E.rl.active() ? "rocket" : E.lol && E.lol.active && E.lol.active() ? "lol" : "");
  /** pack des PIÈCES (1.178 : choisies à part du plateau) ; terrain et sons suivent P.id() */
  P.pid = () => { const k = E.skins && E.skins.pieces ? E.skins.pieces().id : ""; return /^(rocket|lol)$/.test(k) ? k : ""; };
  P.sounds = () => !E.settings || (E.settings.get("pack.sound", true) !== false && E.settings.get("chess.sound", true) !== false);
  let loading = null;
  P.ensure = () => {
    if (window.ENOS_PACK) return Promise.resolve(true);
    if (!P.id() && !P.pid()) return Promise.resolve(false);
    return loading || (loading = new Promise((res) => {
      const s = document.createElement("script"); s.src = (E.assetBase || "") + "js/pack_edit_data.js";
      s.onload = () => res(!!window.ENOS_PACK); s.onerror = () => { loading = null; res(false); }; document.head.appendChild(s);
    }));
  };
  P.img = (code, pack) => { const pk = pack || P.id(), D = window.ENOS_PACK; return (pk && D && D.img[pk] && D.img[pk][code]) || ""; };

  /** sons du pack pour une liste d'événements de Chess Edit (e.impact, e.color, e.piece, e.captured, e.san, e.check, e.mate, e.key, e.kind) */
  P.sfx = (ev, pack, me) => {
    const out = [], real = (e) => e.kind !== "ff" && !e.soft;
    if (pack === "rocket") {
      let k = 0, wasCheck = { w: false, b: false };
      ev.forEach((e) => {
        if (e.kind === "ff") return;
        const t = e.impact, cap = String(e.captured || "").toLowerCase();
        out.push({ t, id: "rl_gazon", gain: 0.55, bus: "sfx", ply: e.n });                                   // le gazon sous chaque pièce
        if (cap) out.push({ t, id: cap === "q" ? "rl_demolition" : cap === "r" ? "rl_tir" : "rl_touche_" + (1 + (k++ % 6)), gain: cap === "q" ? 0.9 : 0.85, bus: "sfx", ply: e.n });
        if (/^O-O/.test(e.san || "")) out.push({ t, id: "rl_boost", gain: 0.7, bus: "sfx", ply: e.n });
        if (wasCheck[e.color] && !e.mate && real(e)) out.push({ t: +(t + 0.1).toFixed(3), id: "rl_sauvetage", gain: 1, bus: "hit", level: 0.25, ply: e.n });   // « What a save! »
        wasCheck = { w: false, b: false }; if (e.check && !e.mate) wasCheck[e.color === "w" ? "b" : "w"] = true;
        if (e.mate && real(e)) out.push({ t, id: "rl_but", gain: 1.1, bus: "hit", level: 0.3, ply: e.n });     // le mat est un but
        if (e.key === "brilliant" && real(e)) out.push({ t: +(t + 0.05).toFixed(3), id: "rl_brillant", gain: 0.9, bus: "hit", level: 0.25, ply: e.n });
      });
    } else if (pack === "lol" && E.lol && E.lol.kill) {
      const st = E.lol.newState(); let busy = -9;
      ev.forEach((e) => {
        const key = E.lol.kill(st, { col: e.color, me: me || "w", piece: String(e.piece || "").toLowerCase(), captured: String(e.captured || "").toLowerCase() });
        if (e.kind === "ff") return;
        if (key && e.impact - busy > 1.2) { out.push({ t: +(e.impact + 0.08).toFixed(3), id: "lol_" + key, gain: 1.1, bus: "hit", level: 0.3, ply: e.n }); busy = e.impact; }   // annonces jamais l'une sur l'autre
        if (e.key === "brilliant" && real(e)) out.push({ t: +(e.impact + 0.05).toFixed(3), id: "lol_brillant", gain: 0.9, bus: "hit", level: 0.25, ply: e.n });
        else if (e.key === "blunder" && real(e) && e.color === (me || "w")) out.push({ t: +(e.impact + 0.05).toFixed(3), id: "lol_missing", gain: 1, bus: "sfx", ply: e.n });
      });
    }
    return out;
  };
})();
