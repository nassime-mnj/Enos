"use strict";
// ARÈNE CLASSÉE (1.178) : adversaire tiré au hasard parmi les bots de ton niveau, points gagnés ou perdus, 8 rangs (le plus bas : « Humain »). Règles : js/rank.js ; partie : js/m_defis.js (o.ranked).
// File d'attente en trois temps, comme un client de jeu compétitif : recherche → adversaire trouvé (accepter) → face-à-face. Tout ce qui bouge est en transform / opacity (composé par la carte graphique).
(() => {
  const E = window.ENOS, esc = E.esc, R = E.rank, C = E.eco, UI = (E.rankedUi = {});
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const emb = (t, cls) => `<img class="rk-em ${cls || ""}" src="img/rank/${t.id}.webp" alt="${esc(t.n)}" draggable="false">`;
  const me = () => (E.userName && E.userName()) || (E.ai && E.ai.name && E.ai.name()) || "Toi";
  const nf = (s) => (s > 0 ? "+" : s < 0 ? "−" : "±") + Math.abs(s);
  /** ouvre les Défis (téléphone) ou l'Arène (PC) et rend l'API de la partie */
  const defis = (E.withDefis = (fn) => {
    const pc = !!document.getElementById("app-arena"), q = pc ? "#app-arena" : "#tool-defis .suite-body"; let n = 0;
    if (pc) E.suite.open("arena"); else { if (E.ui && E.ui.go) E.ui.go("tools"); E.modules.open("defis"); }
    const iv = setInterval(() => { const el = document.querySelector(q); if (el && el._api) { clearInterval(iv); fn(el._api); } else if (++n > 200) { clearInterval(iv); E.ui.toast("Les Défis ne répondent pas.", "err"); } }, 60);
  });
  const api = () => { const el = document.querySelector("#app-arena") || document.querySelector("#tool-defis .suite-body"); return (el && el._api) || null; };

  // ------------------------------------------------------------------ file d'attente
  let ov = null, tok = 0;
  const close = () => { tok++; if (ov) { const o = ov; ov = null; o.classList.add("out"); setTimeout(() => o.remove(), 320); } };
  const snd = (k) => { if (E.lol && E.lol.active && E.lol.active() && E.lol.snd()) return E.lol.sound(k === "in" ? "file" : "partie_trouvee", 0.9); if (k !== "in" && E.chessSound) E.chessSound.play("promote"); return null; };
  UI.queue = () => { if (ov) return; defis((a) => { if (a.rankedLive()) return E.ui.toast("Une partie classée est déjà en cours.", "err"); run(a); }); };
  function run(a) {
    const pool = a.rankPool(), s = R.state(), T = R.aim(s), opp = R.pick(pool, T, s.last), k = ++tok, pl = R.place(s.p), placing = s.pl.n < R.PLACE.n, myRank = placing ? `Placement ${s.pl.n + 1} / ${R.PLACE.n}` : R.label(s.p);
    [opp.img, `img/rank/${pl.t.id}.webp`].forEach((x) => { new Image().src = x; });        // prêts avant le face-à-face
    const near = R.near(pool, T, s.last).sort(() => Math.random() - 0.5), faces = Array.from({ length: 12 }, (_, i) => near[i % near.length]);      // seulement des adversaires possibles
    const lo = Math.min(...near.map((b) => b.elo)), hi = Math.max(...near.map((b) => b.elo));
    ov = document.createElement("div"); ov.className = "mm"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Recherche d'un adversaire");
    ov.innerHTML = `<div class="mm-bg"><i></i><i></i></div>
      <section class="mm-s search"><div class="mm-reel"><div class="mm-tr">${faces.concat(faces).map((b) => `<img src="${esc(b.img)}" alt="" draggable="false">`).join("")}</div></div>
        <h2>Recherche d'un adversaire</h2><p class="mm-t"><b id="mm-clock">0:00</b><span>${esc(myRank)}, entre ${lo} et ${hi} Elo</span></p><button class="btn mm-x" id="mm-cancel">ANNULER</button></section>
      <section class="mm-s found" hidden><div class="mm-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" class="a"/></svg><i class="h l"><u></u></i><i class="h r"><u></u></i><span class="mm-kn">${emb(pl.t)}</span></div>
        <h2 class="big">Adversaire trouvé</h2><div class="mm-b"><button class="btn pri mm-ok" id="mm-ok">ACCEPTER</button><button class="btn mm-no" id="mm-no">REFUSER</button></div></section>
      <section class="mm-s vs" hidden></section>`;
    document.body.appendChild(ov); snd("in");
    const t0 = Date.now(), ck = ov.querySelector("#mm-clock"), iv = setInterval(() => { if (k !== tok || !ov) return clearInterval(iv); const t = Math.floor((Date.now() - t0) / 1000); ck.textContent = Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); }, 250);
    const go = (c) => { ov.querySelectorAll(".mm-s").forEach((x) => (x.hidden = !x.classList.contains(c))); ov.dataset.s = c; };
    ov.querySelector("#mm-cancel").onclick = close;
    const search = () => setTimeout(() => {
      if (k !== tok) return; go("found"); E.vibrate([30, 60, 30]); snd("found");
      const end = setTimeout(() => { if (k === tok && ov && ov.dataset.s === "found") { close(); E.ui.toast("Partie non acceptée.", "err"); } }, 10000);
      ov.querySelector("#mm-no").onclick = () => { clearTimeout(end); close(); };
      ov.querySelector("#mm-ok").onclick = () => { clearTimeout(end); E.vibrate(20); vs(); };
      ov.querySelector("#mm-ok").focus({ preventScroll: true });
    }, 2600 + Math.random() * 2600);
    search();
    function vs() {
      const col = Math.random() < 0.5 ? "w" : "b", el = ov.querySelector(".vs"), im = new Image(), CN = { w: "Blancs", b: "Noirs" };
      el.innerHTML = `<div class="vs-p me"><div class="vs-c">${emb(pl.t)}<small>${esc(myRank)}</small><b>${esc(me())}</b><span>${CN[col]}</span></div></div>
        <div class="vs-p op"><div class="vs-c"><img class="vs-f" src="${esc(opp.img)}" alt=""><small>${opp.elo} Elo</small><b>${esc(opp.name)}</b><span>${CN[col === "w" ? "b" : "w"]}</span></div></div>
        <div class="vs-m" aria-hidden="true"><svg viewBox="0 0 120 90"><path d="M4 6h22l14 50L58 6h22L50 84H30z"/><path d="M116 22c-6-9-16-14-28-12-14 2-18 18-6 25 10 6 16 8 12 14-4 5-14 3-20-4l-10 15c12 12 32 14 44 3 13-13 8-28-6-35-8-4-12-6-9-10 3-3 10-1 14 5z"/></svg></div>
        <div class="vs-l"><i></i></div>`;
      im.src = opp.img; go("vs");
      setTimeout(() => {
        if (k !== tok) return;
        a.launch(opp.id, { color: col, elo: 1200, pow: 100, boss: "eto", tc: "rapid", ranked: { id: opp.id, name: opp.name, elo: opp.elo } });
        requestAnimationFrame(() => setTimeout(close, 120));
      }, reduced() ? 1200 : 3000);
    }
  }
  UI._fast = run;

  // ------------------------------------------------------------------ résultat : la barre avance, change de division, monte de rang
  UI.result = (r) => {
    document.querySelectorAll(".rkr").forEach((x) => x.remove());
    const a = R.place(r.from), b = R.place(r.to), T = { win: "Victoire", draw: "Nulle", lose: "Défaite" }[r.res], moved = a.t.i !== b.t.i || a.div !== b.div, st = R.state();
    const wait = r.pl > 0 && r.pl < R.PLACE.n, fin = r.pl === R.PLACE.n;                // placement en cours / qui vient de finir
    const d = document.createElement("div"); d.className = "rkr " + r.res; d.setAttribute("role", "dialog"); d.style.setProperty("--t", a.t.c);
    d.innerHTML = `<div class="rkr-c"><h2>${T}</h2><p class="rkr-o">contre ${esc(r.opp || r.name || "")}</p><div class="rkr-e">${emb(a.t)}</div><h3>${wait ? `Placement ${r.pl} / ${R.PLACE.n}` : esc(R.label(r.from))}</h3>
      <div class="rkr-bar"><i></i></div>${wait ? `<p class="rkr-st">Prochain adversaire vers ${r.aim} Elo.</p>` : `<div class="rkr-n">${fin ? "<span>Placement terminé</span>" : `<b>${nf(r.d)}</b><span>points</span>`}<em>${b.pts}${b.div ? " / 100" : ""}</em></div>`}
      ${st.st >= 3 ? `<p class="rkr-st">${st.st} victoires d'affilée : bonus de série</p>` : ""}
      ${r.gain ? `<div class="rkr-g">${C.coin(26)}<b>+${C.fmt(r.gain)}</b>${r.bonus ? `<span>+${r.bonus} pour ton nouveau rang</span>` : ""}</div>` : ""}
      <div class="rkr-b"><button class="btn pri" data-a="again">REJOUER</button><button class="btn" data-a="see">VOIR LE BILAN</button></div></div>`;
    document.body.appendChild(d);
    const bar = d.querySelector(".rkr-bar i"), w = (x) => (x.div ? x.pts / 100 : 1), an = (f, t, ms, dl) => { bar.style.transform = `scaleX(${t})`; return reduced() ? Promise.resolve() : bar.animate([{ transform: `scaleX(${f})` }, { transform: `scaleX(${t})` }], { duration: ms, delay: dl || 0, easing: "cubic-bezier(.3,.8,.3,1)", fill: "backwards" }).finished.catch(() => 0); };
    (async () => {
      const up = r.to > r.from;
      if (wait) return an((r.pl - 1) / R.PLACE.n, r.pl / R.PLACE.n, 900, 500);
      if (!moved) return an(w(a), w(b), 900, 500);
      await an(w(a), up ? 1 : 0, 650, 500); if (!d.isConnected) return;
      d.style.setProperty("--t", b.t.c); d.querySelector("h3").textContent = R.label(r.to);
      if (a.t.i !== b.t.i) { const e = d.querySelector(".rkr-e"); e.innerHTML = emb(b.t); e.classList.add(up ? "up" : "down"); d.querySelector("h2").textContent = fin ? "Classé" : up ? "Promotion" : "Rétrogradation"; if (up) { E.vibrate([40, 60, 120]); if (E.chessSound) E.chessSound.play("brilliant"); } }
      an(up ? 0 : 1, w(b), 750);
    })();
    const off = () => { d.classList.add("out"); setTimeout(() => d.remove(), 300); };
    d.querySelector('[data-a="see"]').onclick = off;
    d.querySelector('[data-a="again"]').onclick = () => { off(); if (E.gameReview && E.gameReview.close) E.gameReview.close(); const x = api(); if (x) x.home(); UI.queue(); };
  };

  // ------------------------------------------------------------------ page
  E.suite.register({
    id: "ranked", group: "chess", title: "Arène classée", sub: "Grimpe, ou reste humain",
    icon: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M6 2h12v7a6 6 0 0 1-12 0zM12 15v4M8 22h8"/>',
    onShow() { if (this._p) this._p(); },
    build(el) {
      const paint = (this._p = () => {
        if (!el.isConnected) return;
        const a = api(), live = a ? a.rankedLive() : (() => { const x = E.settings.get("defi.live", null); return x && x.o && x.o.ranked && x.moves && x.moves.length ? x : null; })();
        if (!live) { const f = R.forfeit(); if (f) E.ui.toast(`Partie classée non terminée contre ${f.name} : défaite`, "err", 4200); }
        const s = R.state(), x = R.place(s.p), n = s.w + s.l + s.d, nx = R.TIERS[x.t.i + 1], placing = s.pl.n < R.PLACE.n;
        el.innerHTML = `<div class="rk" style="--t:${x.t.c}">
          <div class="rk-main"><div class="rk-hero">${emb(x.t, "xl")}<div class="rk-h">${placing ? `<small>Pas encore classé</small><h2 style="--n:9">Placement <i>${s.pl.n} / ${R.PLACE.n}</i></h2><p>Cinq parties pour trouver ton niveau. Gagne, l'adversaire suivant est plus fort.</p>` : `<small>Ton rang</small><h2 style="--n:${x.t.n.length}">${esc(x.t.n)}${x.div ? ` <i>${x.div}</i>` : ""}</h2><p>${esc(x.t.s)}</p>`}</div></div>
            <div class="rk-bar"><i style="transform:scaleX(${placing ? s.pl.n / R.PLACE.n : x.div ? x.pts / 100 : 1})"></i></div><div class="rk-pts"><b>${placing ? `Encore ${R.PLACE.n - s.pl.n} partie${R.PLACE.n - s.pl.n > 1 ? "s" : ""}` : x.pts + " points"}</b><span>${placing ? `Prochain adversaire vers ${R.aim(s)} Elo` : nx ? "Prochain rang : " + esc(nx.n) + ", encore " + ((x.t.i + 1) * 400 - s.p) : "Le sommet. Défends-le."}</span></div>
            <button class="rk-go" id="rk-go">${live ? "REPRENDRE LA PARTIE" : "TROUVER UN ADVERSAIRE"}</button>
            <p class="rk-rule">Adversaire au hasard, autour de ${R.aim(s)} Elo. 10 minutes par joueur, sans annulation ni indice. Quitter en cours de partie = défaite.</p>
            <dl class="rk-st"><div><dt>Victoires</dt><dd>${s.w}</dd></div><div><dt>Nulles</dt><dd>${s.d}</dd></div><div><dt>Défaites</dt><dd>${s.l}</dd></div><div><dt>Réussite</dt><dd>${n ? Math.round(s.w * 100 / n) + " %" : "—"}</dd></div><div><dt>Meilleur rang</dt><dd>${placing ? "—" : esc(R.label(s.best))}</dd></div></dl></div>
          <div class="rk-side"><h3>L'échelle</h3><ol class="rk-ld">${R.TIERS.slice().reverse().map((t) => `<li class="${!placing && t.i === x.t.i ? "on" : !placing && t.i < x.t.i ? "done" : ""}" style="--c:${t.c}">${emb(t)}<b>${esc(t.n)}</b>${!placing && t.i === x.t.i ? "<span>Tu es là</span>" : ""}</li>`).join("")}</ol>
            ${s.hist.length ? `<h3>Dernières parties</h3><ul class="rk-hi">${s.hist.slice(0, 8).map((h) => `<li class="${h.res}"><b>${{ win: "V", draw: "N", lose: "D" }[h.res]}</b><span>${esc(h.name)}<small>${h.elo} Elo</small></span><em>${h.d ? nf(h.d) : ""}</em></li>`).join("")}</ul>` : ""}</div></div>`;
        el.querySelector("#rk-go").onclick = () => { if (live === "ici") return defis(() => 0); if (live) return defis((p) => p.resume(live)); UI.queue(); };
      });
      paint();
    },
  });
})();
