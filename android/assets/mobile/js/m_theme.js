"use strict";
// THÈME (1.178, menu Échecs) : plateau, pièces, musique et sons, chacun à part. Le PLATEAU commande le thème et les sons d'un pack (js/skins.js : cur()).
(() => {
  const E = window.ENOS, esc = E.esc, C = E.eco, K = E.skins;
  // ------------------------------------------------------------------ musique personnelle : le fichier reste sur l'appareil (IndexedDB), lu en boucle pendant les parties
  const M = (E.myMusic = {}); let dbP = null, urlC = "";
  const db = () => dbP || (dbP = new Promise((res, rej) => { const r = indexedDB.open("enos_music", 1); r.onupgradeneeded = () => r.result.createObjectStore("v"); r.onsuccess = () => res(r.result); r.onerror = () => { dbP = null; rej(r.error); }; }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("v", mode), q = fn(t.objectStore("v")); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  M.name = () => E.settings.get("music.name", "");
  M.save = async (file) => { await tx("readwrite", (s) => s.put(file.slice ? file.slice(0, file.size, file.type) : file, "perso")); if (urlC) { URL.revokeObjectURL(urlC); urlC = ""; } E.settings.set("music.name", String(file.name || "Ma musique").replace(/\.[a-z0-9]{2,4}$/i, "").slice(0, 60)); };
  M.url = async () => { if (urlC) return urlC; try { const b = await tx("readonly", (s) => s.get("perso")); return b ? (urlC = URL.createObjectURL(b)) : ""; } catch (e) { return ""; } };
  const MUS = [["auto", "Celle du bot", "La musique du bot que tu affrontes, sinon « Lethe »", ""], ["perso", "Ta musique", "", ""], ["ost", "Lethe", "Monte quand la partie chauffe", "audio/ost/lethe_3.mp3"], ["enos", "E.N.O.S.", "Son thème et son HUD rouge", "audio/enos/ost.mp3"],
    ["eto", "ETO", "Son thème et ses néons", "audio/eto/ost.mp3"], ["grin", "G.R.I.N.", "La musique de cirque", "audio/grin/ost.mp3"], ["glorius", "GLORIUS", "« Thermopylae », noir et or", "audio/glorius/ost.mp3"], ["srift", "Faille de l'invocateur", "League of Legends", "audio/lol/faille.ogg"], ["off", "Silence", "Aucune musique", ""]];

  E.suite.register({
    id: "chesstheme", group: "chess", title: "Thème", sub: "Plateau, pièces, musique, sons",
    icon: '<path d="M12 3a9 9 0 1 0 0 18c1.7 0 2-1.2 1.4-2.2-.8-1.4.1-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><path d="M7.5 12h.01M9.5 8h.01M14 7.5h.01M17 11h.01"/>',
    onShow() { if (this._p) this._p(); },
    build(el, A) {
      let tab = "board", au = null, auId = "";
      const stop = () => { if (au) { au.pause(); au = null; } auId = ""; };
      const lock = (id) => (C.owned(id) ? "" : `<em>${C.coin(16)}${C.fmt(C.price(id))}</em>`);
      const tiles = (part) => { const on = (part === "board" ? K.cur() : K.pieces()).id;
        return `<div class="th-g">${K.list().map((s) => `<button type="button" class="th-k${on === s.id ? " on" : ""}${C.owned(s.id) ? "" : " lock"}" data-k="${s.id}" aria-pressed="${on === s.id}">${part === "board" ? `<span class="th-b${s.t ? " tex" : ""}" style="--l:${s.l || "#e5dfd6"};--d:${s.d || "#383c45"}${s.t ? `;background-image:url('${new URL(`img/skins/${s.id}/plateau.webp`, location.href).href}')` : ""}"></span>`
          : `<span class="th-p"><img src="${K.of("w", "k", s.id)}" alt=""><img src="${K.of("b", "n", s.id)}" alt=""></span>`}<b>${esc(s.n)}</b>${lock(s.id)}</button>`).join("")}</div>`; };
      const sw = (k, t, s, dis) => `<label class="th-s${dis ? " dis" : ""}"><span><b>${t}</b><small>${s}</small></span><input type="checkbox" role="switch" data-sw="${k}"${E.settings.get(k, true) !== false ? " checked" : ""}${dis ? " disabled" : ""}></label>`;
      const music = () => { const ids = E.defiThemes ? E.defiThemes().map((x) => x[0]) : null, priv = E.lol && E.lol.allowed(), v = E.settings.get("defi.theme", "auto");
        return `<div class="th-m">${MUS.filter((m) => (ids ? ids.includes(m[0]) : m[0] !== "srift" || priv)).map(([id, n, d, f]) => `<div class="th-r${v === id ? " on" : ""}"><button type="button" class="th-rs" data-mu="${id}" aria-pressed="${v === id}"><b>${esc(n)}</b><small>${esc(id === "perso" ? M.name() || "Choisis un fichier audio sur ton appareil" : d)}</small></button>${f || (id === "perso" && M.name()) ? `<button type="button" class="th-pl" data-pl="${id}" aria-label="Écouter ${esc(n)}"><svg viewBox="0 0 24 24">${auId === id ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>' : '<path d="M7 4l13 8-13 8z"/>'}</svg></button>` : ""}${id === "perso" ? '<button type="button" class="btn th-im" data-im>FICHIER</button>' : ""}</div>`).join("")}</div>`; };
      const sounds = () => { const pack = /^(rocket|lol)$/.test(K.cur().id), nm = K.cur().n; return `<div class="th-ss">${sw("chess.sound", "Sons des coups", "Déplacements, prises, échecs, et la musique des parties")}${sw("pack.sound", "Sons du plateau", pack ? "Ceux de " + esc(nm) + ", même avec d'autres pièces" : "Ton plateau n'a pas de sons à lui ; Rocket League et League of Legends en ont", !pack)}${sw("pack.theme", "Décor du plateau", pack ? "Fond, bannières et annonces à l'écran" : "Avec un plateau Rocket League ou League of Legends", !pack)}${K.cur().e ? sw("chess.emblem", "Emblème", "Au centre du plateau") : ""}</div>`; };
      const TABS = [["board", "Plateau"], ["pieces", "Pièces"], ["music", "Musique"], ["sound", "Sons"]];
      const paint = (this._p = () => {
        el.innerHTML = `<div class="th"><div class="th-v">${K.preview(K.pieces().id, K.cur().id)}<p><b>${esc(K.pieces().n)}</b> sur <b>${esc(K.cur().n)}</b></p></div>
          <div class="th-c"><div class="th-t" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="${tab === k ? "on" : ""}" data-t="${k}">${n}</button>`).join("")}</div>
            <div class="th-x">${tab === "music" ? music() : tab === "sound" ? sounds() : tiles(tab)}</div></div></div>`;
      });
      const imp = async () => { const f = (await A.pick({ accept: "audio/*" }))[0]; if (!f) return false; if (f.size > 60e6) { E.ui.toast("Fichier trop lourd (60 Mo au plus).", "err"); return false; }
        try { await M.save(f); E.settings.set("defi.theme", "perso"); stop(); paint(); E.ui.toast("Musique enregistrée", "ok"); return true; } catch (e) { E.ui.toast("Impossible d'enregistrer ce fichier.", "err"); return false; } };
      el.addEventListener("click", async (e) => {
        const q = (s) => e.target.closest(s); let b;
        if ((b = q("[data-t]"))) { tab = b.dataset.t; if (tab !== "music") stop(); return paint(); }
        if ((b = q("[data-k]"))) { const id = b.dataset.k; if (!C.owned(id)) return E.shop.open(id, paint); E.vibrate(8); K.set(id, tab); return paint(); }
        if (q("[data-im]")) return imp();
        if ((b = q("[data-mu]"))) { if (b.dataset.mu === "perso" && !M.name()) return imp(); E.settings.set("defi.theme", b.dataset.mu); return paint(); }
        if ((b = q("[data-pl]"))) { const id = b.dataset.pl; if (auId === id) { stop(); return paint(); } stop(); const u = id === "perso" ? await M.url() : (E.assetBase || "") + MUS.find((m) => m[0] === id)[3]; if (!u) return; au = new Audio(u); au.volume = 0.5; auId = id; au.onended = () => { stop(); paint(); }; const p = au.play(); if (p && p.catch) p.catch(() => { stop(); paint(); }); return paint(); }
      });
      el.addEventListener("change", (e) => { const c = e.target.closest("[data-sw]"); if (c) { E.settings.set(c.dataset.sw, c.checked); if (c.dataset.sw === "chess.emblem") paint(); } });
      const vis = new MutationObserver(() => { if (au && el.closest("[hidden]")) { stop(); paint(); } }); const box = el.closest('[id^="tool-"]'); if (box) vis.observe(box, { attributes: true, attributeFilter: ["hidden"] });
      document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
      paint();
    },
  });
})();
