"use strict";
// BOUTIQUE (1.178) : les thèmes d'échiquier (js/skins.js) contre des Enyx (js/eco.js). L'illustration de chaque carte est le VRAI produit : son plateau en perspective et ses pièces.
(() => {
  const E = window.ENOS, esc = E.esc, C = E.eco, K = E.skins, S = (E.shop = {});
  const ORDER = ["legendaire", "epique", "rare", "commun"];
  const WITH = { rocket: ["Thème de stade en partie", "Compte à rebours, buts et touches de balle", "Dans Chess Edit aussi"], lol: ["Thème de la Faille en partie", "Annonces : first blood, pentakill, victoire", "Dans Chess Edit aussi"], signature: ["Emblème au centre du plateau"] };
  const abs = (id, f) => new URL(`img/skins/${id}/${f}`, location.href).href;
  /** illustration d'un thème : plateau incliné + trois pièces debout */
  S.art = (id) => { const s = K.get(id), l = s.l || "#e5dfd6", d = s.d || "#383c45";
    return `<div class="ska" data-k="${id}" style="--l:${l};--d:${d}"><div class="ska-b${s.t ? " tex" : ""}"${s.t ? ` style="background-image:url('${abs(id, "plateau.webp")}')"` : ""}></div>
      <img class="p1" src="${K.of("b", "k", id)}" alt="" loading="lazy" draggable="false"><img class="p2" src="${K.of("w", "q", id)}" alt="" loading="lazy" draggable="false"><img class="p3" src="${K.of("w", "n", id)}" alt="" loading="lazy" draggable="false"></div>`; };
  const price = (id) => (C.owned(id) ? '<span class="sh-own">À toi</span>' : `<span class="sh-pr">${C.coin(22)}<b>${C.fmt(C.price(id))}</b></span>`);
  const card = (s, cls) => { const r = C.rarity(s.id); return `<button type="button" class="sh-c ${C.rarityId(s.id)} ${cls || ""}" data-id="${s.id}" style="--r:${r.c}">${S.art(s.id)}<span class="sh-f"><small>${r.n}</small><b>${esc(s.n)}</b>${price(s.id)}</span></button>`; };
  const purse = (S.purse = () => `<button type="button" class="sh-bal" data-purse aria-label="Ton solde">${C.coin(26)}<b>${C.fmt(C.bal())}</b></button>`);
  /** thème mis en avant : change chaque jour, parmi ceux que tu n'as pas */
  const daily = (l) => { const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5), no = l.filter((s) => !C.owned(s.id) && /legendaire|epique/.test(C.rarityId(s.id))), p = no.length ? no : l; return p[day % p.length]; };

  S.wallet = () => {
    const G = C.GAIN, ago = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const s = E.ui.sheet({ title: C.NAME, options: [{ label: "BOUTIQUE", fn: () => { if (document.getElementById("app-shop")) E.suite.open("shop"); else { E.ui.go("tools"); E.modules.open("shop"); } } }, { label: "FERMER" }], html: `<div class="wl"><div class="wl-b">${C.coin(64)}<b>${C.fmt(C.bal())}</b></div>${C.canGive() ? `<h4>Give</h4>${C.giveHtml()}` : ""}
      <dl><div><dt>Partie d'échecs gagnée</dt><dd>+${G.win}</dd></div><div><dt>Nulle</dt><dd>+${G.draw}</dd></div><div><dt>Défaite</dt><dd>+${G.lose}</dd></div><div><dt>Coup brillant (3 par partie)</dt><dd>+${G.brill}</dd></div><div><dt>Autres jeux, gagné / joué</dt><dd>+${G.gameWin} / +${G.game}</dd></div><div><dt>Nouveau rang en classé</dt><dd>+${E.rank ? E.rank.TIER_BONUS : 200}</dd></div></dl>
      <p class="muted">Une partie d'échecs compte à partir de 10 coups joués.</p>
      ${C.log().length ? `<h4>Derniers mouvements</h4><ul class="wl-l">${C.log().slice(0, 8).map(([t, n, w]) => `<li><span>${esc(w)}<small>${ago(t)}</small></span><b class="${n < 0 ? "neg" : ""}">${n > 0 ? "+" : "−"}${C.fmt(Math.abs(n))}</b></li>`).join("")}</ul>` : ""}</div>` });
    C.giveWire(s, () => { s.querySelector(".wl-b b").textContent = C.fmt(C.bal()); });
  };

  // ------------------------------------------------------------------ fiche d'un thème : le plateau en vrai, l'achat, la remise
  S.open = (id, after) => {
    const s = K.get(id), r = C.rarity(id), p = C.price(id); document.querySelectorAll(".itm").forEach((x) => x.remove());
    const o = document.createElement("div"); o.className = "itm " + C.rarityId(id); o.style.setProperty("--r", r.c); o.setAttribute("role", "dialog"); o.setAttribute("aria-label", s.n);
    const snd = id === "rocket" ? ["touche_2", "but", "sauvetage"] : id === "lol" ? ["first_blood", "legendary", "penta"] : null; let si = 0;
    const act = () => {
      const own = C.owned(id), miss = p - C.bal(), g = Math.ceil(miss / C.GAIN.win);
      return own ? `<div class="itm-a"><button class="btn pri" data-a="set">ÉQUIPER TOUT</button><button class="btn" data-a="board">PLATEAU SEUL</button><button class="btn" data-a="pieces">PIÈCES SEULES</button></div>`
        : `<div class="itm-a"><button class="itm-buy" data-a="buy"${miss > 0 ? " disabled" : ""}>${C.coin(28)}<b>${C.fmt(p)}</b><span>ACHETER</span></button>${miss > 0 ? `<p class="itm-m">Il te manque ${C.fmt(miss)} ${C.NAME} : ${g} partie${g > 1 ? "s" : ""} gagnée${g > 1 ? "s" : ""}.</p>` : ""}</div>`;
    };
    o.innerHTML = `<div class="itm-c"><div class="itm-v"><div class="itm-won" aria-hidden="true">À toi</div>${K.preview(id, id)}</div><div class="itm-i"><div class="itm-t"><span class="itm-r">${r.n}</span>${purse()}</div><h2>${esc(s.n)}</h2><p>${esc(s.s.replace(" · privé", ""))}</p>
        <ul><li>12 pièces dessinées</li><li>${s.t ? "Plateau dessiné" : "Plateau aux couleurs du thème"}</li>${(WITH[id] || []).map((x) => `<li>${x}</li>`).join("")}<li>Pièces et plateau se mélangent avec tes autres thèmes</li></ul>
        ${snd ? '<button class="btn itm-s" data-a="snd">ÉCOUTER LES SONS</button>' : ""}<div id="itm-a">${act()}</div></div><button class="itm-x" data-a="x" aria-label="Fermer"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
    document.body.appendChild(o);
    const esc1 = (e) => { if (e.key === "Escape") { e.stopPropagation(); off(); } }, off = () => { document.removeEventListener("keydown", esc1, true); if (snd && E[id === "lol" ? "lol" : "rl"]) E[id === "lol" ? "lol" : "rl"].stop(); o.classList.add("out"); setTimeout(() => o.remove(), 240); if (after) after(); };
    S._close = off; document.addEventListener("keydown", esc1, true);
    o.onclick = (e) => {
      if (e.target === o) return off(); const pu = e.target.closest("[data-purse]"); if (pu) { off(); return S.wallet(); }
      const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; const a = b.dataset.a;
      if (a === "x") return off();
      if (a === "snd") { const M = id === "lol" ? E.lol : E.rl; return M && M.sound(snd[si++ % snd.length], 0.9); }
      if (a === "buy") {
        if (!b.classList.contains("sure")) { b.classList.add("sure"); b.querySelector("span").textContent = "CONFIRMER"; setTimeout(() => { if (b.isConnected) { b.classList.remove("sure"); b.querySelector("span").textContent = "ACHETER"; } }, 3000); return; }
        const err = C.buy(id); if (err) return E.ui.toast("Achat impossible : " + err, "err");
        o.classList.add("won"); E.vibrate([30, 50, 90]); if (E.chessSound) E.chessSound.play("promote");
        o.querySelectorAll(".sh-bal b").forEach((x) => (x.textContent = C.fmt(C.bal()))); o.querySelector("#itm-a").innerHTML = act(); return;
      }
      K.set(id, a === "set" ? "" : a); E.ui.toast(a === "board" ? "Plateau équipé" : a === "pieces" ? "Pièces équipées" : s.n + " équipé", "ok"); off();
    };
  };

  E.suite.register({
    id: "shop", group: "chess", title: "Boutique", sub: "Thèmes d'échiquier",
    icon: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M9 20v-6h6v6"/>',
    onShow() { if (this._p) this._p(); },
    build(el) {
      const paint = (this._p = () => {
        const l = K.list().filter((s) => s.id !== "classic"), f = daily(l), n = l.filter((s) => C.owned(s.id)).length;
        el.innerHTML = `<div class="sh"><div class="sh-top"><h2>Boutique</h2>${purse()}</div>${C.canGive() ? `<button type="button" class="sh-give" data-purse>${C.coin(26)}<b>ME GIVE DES ${C.NAME.toUpperCase()}</b></button>` : ""}
          <div class="sh-g">${card(f, "feat")}${ORDER.flatMap((r) => l.filter((s) => s !== f && C.rarityId(s.id) === r)).map((s) => card(s)).join("")}</div>
          <p class="sh-n">${n} thème${n > 1 ? "s" : ""} sur ${l.length}. La mise en avant change chaque jour. Les ${C.NAME} se gagnent en jouant, jamais avec de l'argent.</p></div>`;
      });
      el.addEventListener("click", (e) => { if (e.target.closest("[data-purse]")) return S.wallet(); const c = e.target.closest(".sh-c"); if (c) { E.vibrate(8); S.open(c.dataset.id, paint); } });
      E.on("eco", () => { if (!el.closest("[hidden]")) paint(); });
      paint();
    },
  });
})();
