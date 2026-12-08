"use strict";
// RÉSEAU FRIENDS : l'E.N.O.S. du propriétaire relié à ceux de ses amis (relais chiffré, voir nasko_friends.py).
// Onglets : AMIS (qui est en ligne, défier, jouer ensemble contre un bot), CHAT (groupe + messages privés), ÉCHECS (invitations, plateau).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = async (p, body) => {
    const r = await fetch(p, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j && j.detail) || "Erreur " + r.status);
    return j;
  };
  const ago = (t) => { const s = Date.now() / 1000 - t; return s < 60 ? "à l'instant" : s < 3600 ? Math.round(s / 60) + " min" : s < 86400 ? Math.round(s / 3600) + " h" : Math.round(s / 86400) + " j"; };
  const hhmm = (t) => new Date(t * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const root = $("fr"); if (!root) return;
  const PIECE = (c, t) => `/static/learn/img/chess/${c}${t}.png`;

  let st = { configured: false, rev: -1, members: [], games: [] };
  let tab = "am", conv = "", gid = "", sel = "", code = "", msgs = [], lastTs = 0, busy = false, flipped = null;
  const readKey = (c) => "enos.fr.read." + (c || "group");
  const lastRead = (c) => parseFloat(localStorage.getItem(readKey(c)) || "0");
  const markRead = (c) => { const last = msgs.filter((m) => convOf(m) === c).pop(); if (last) localStorage.setItem(readKey(c), String(last.ts)); };
  const convOf = (m) => (m.to ? (m.mine ? m.to : m.from) : "");
  const unread = (c) => msgs.filter((m) => convOf(m) === c && !m.mine && m.ts > lastRead(c)).length;
  const nameOf = (id) => (st.members.find((m) => m.id === id) || {}).name || "Ami";
  const flash = (t, bad) => { const e = $("fr-msg"); if (!e) return; e.textContent = t || ""; e.className = "fr-msg" + (bad ? " bad" : ""); if (t) setTimeout(() => { if (e.textContent === t) e.textContent = ""; }, 5000); };
  async function act(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { flash(e.message, true); } busy = false; refresh(true); }

  // ------------------------------------------------------------------ données
  async function refresh(force) {
    let s;
    try { s = await api("/api/friends"); } catch (e) { return; }
    const changed = force || s.rev !== st.rev;
    st = s;
    if (s.configured) {
      try { const r = await api("/api/friends/messages?after=" + lastTs); if (r.items.length) { msgs = msgs.concat(r.items).slice(-800); lastTs = msgs[msgs.length - 1].ts; } } catch (e) {}
    }
    badge();
    if (!root.hidden && changed) draw();
  }
  function badge() {
    const n = !st.configured ? 0 : (st.invites || 0) + (st.my_turns || 0) + unread("") + st.members.reduce((a, m) => a + unread(m.id), 0);
    const b = $("fr-badge"); if (b) { b.textContent = n ? String(n) : ""; b.hidden = !n; }
  }

  // ------------------------------------------------------------------ rendu
  function draw() {
    const body = root.querySelector(".tm-body");
    $("fr-sub").textContent = st.configured ? `${st.network} · ${st.link === "on" ? "connecté" : "connexion…"} · ${st.members.filter((m) => m.online).length} en ligne` : "Échecs et chat avec tes amis";
    $("fr-tabs").hidden = !st.configured;
    if (!st.configured) { body.innerHTML = setupHtml(); wireSetup(); return; }
    const tabs = $("fr-tabs");
    tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
    const ch = st.members.reduce((a, m) => a + unread(m.id), unread(""));
    $("fr-dot-ch").textContent = ch || ""; $("fr-dot-ch").hidden = !ch;
    const ec = (st.invites || 0) + (st.my_turns || 0);
    $("fr-dot-ec").textContent = ec || ""; $("fr-dot-ec").hidden = !ec;
    const keep = {}, foc = document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : "";      // le rafraîchissement ne doit pas effacer ce qu'on tape
    root.querySelectorAll("input[id], select[id]").forEach((e) => (keep[e.id] = e.value));
    const msgTxt = $("fr-msg") ? [$("fr-msg").textContent, $("fr-msg").className] : null;
    body.innerHTML = `<div class="fr-msg" id="fr-msg"></div>` + (tab === "am" ? friendsHtml() : tab === "ch" ? chatHtml() : chessHtml());
    Object.entries(keep).forEach(([id, v]) => { const e = $(id); if (e && id !== "fr-me") e.value = v; });
    if (msgTxt) { $("fr-msg").textContent = msgTxt[0]; $("fr-msg").className = msgTxt[1]; }
    if (tab === "am") wireFriends(); else if (tab === "ch") wireChat(); else wireChess();
    if (foc && $(foc)) $(foc).focus();
  }

  function setupHtml() {
    return `<div class="tm-card"><h3>REJOINDRE LE RÉSEAU DE TES AMIS <small>tu as reçu un code ENOSF1-…</small></h3>
      <p>Colle le code d'invitation reçu : ton E.N.O.S. sera relié à ceux de tes amis (échecs en ligne, chat). Les messages sont chiffrés de bout en bout.</p>
      <div class="tm-row"><input type="text" id="fr-code" placeholder="ENOSF1-…" spellcheck="false" autocomplete="off"><input type="text" id="fr-jname" maxlength="24" placeholder="Ton pseudo"><button class="btn" id="fr-join">REJOINDRE</button></div>
      <div class="fr-msg" id="fr-msg"></div></div>
      <div class="tm-card"><h3>CRÉER MON RÉSEAU <small>puis envoie le code à tes amis</small></h3>
      <p>Crée un réseau, puis donne son code d'invitation à tes amis (ou fournis-leur l'édition Friends, qui le contient déjà).</p>
      <div class="tm-row"><input type="text" id="fr-net" maxlength="40" placeholder="Nom du réseau (ex. Les potes)"><input type="text" id="fr-cname" maxlength="24" placeholder="Ton pseudo"><button class="btn" id="fr-create">CRÉER</button></div>
      <details class="fr-adv"><summary>Avancé : relais</summary><div class="tm-row" style="margin-top:8px"><input type="text" id="fr-relay" placeholder="https://ntfy.sh (par défaut)" spellcheck="false"></div>
      <p class="tm-note">Relais de messages ntfy (public et gratuit par défaut). Tu peux en héberger un : tous les membres le reçoivent avec le code.</p></details></div>`;
  }
  function wireSetup() {
    $("fr-join").onclick = () => act(async () => { await api("/api/friends/join", { code: $("fr-code").value, name: $("fr-jname").value }); flash("Réseau rejoint."); });
    $("fr-create").onclick = () => act(async () => { await api("/api/friends/create", { network: $("fr-net").value, name: $("fr-cname").value, relay: $("fr-relay").value }); tab = "am"; });
  }

  function friendsHtml() {
    const elos = (st.bot_elos || [1800]).map((e) => `<option value="${e}"${e === 1800 ? " selected" : ""}>${e}</option>`).join("");
    const list = st.members.length ? st.members.map((m) => `<div class="tm-item fr-mem${m.online ? " on" : ""}"><i class="fr-dot" title="${m.online ? "en ligne" : "hors ligne"}"></i>
        <div class="grow"><b>${esc(m.name)}</b><br><small>${m.online ? "en ligne" : m.last ? "vu il y a " + ago(m.last) : "jamais vu"}</small></div>
        <button class="btn" data-vs="${m.id}" title="Partie à deux, face à face">⚔ DÉFIER</button>
        <button class="btn" data-team="${m.id}" title="Vous jouez le même camp, chacun votre tour, contre un bot">🤝 ENSEMBLE VS BOT</button>
        <button class="btn" data-dm="${m.id}">💬</button></div>`).join("")
      : `<div class="tm-empty">Personne pour l'instant. Tes amis apparaissent ici dès que leur E.N.O.S. est allumé et relié au réseau.</div>`;
    return `<div class="tm-card"><h3>AMIS <small>${st.link === "on" ? "relais connecté" : "relais : " + esc(st.error || "connexion…")}</small></h3>
        <div class="tm-row fr-opts"><span class="tm-note" style="margin:0">Ta couleur :</span><select id="fr-color"><option value="w">Blancs</option><option value="b">Noirs</option><option value="r">Au hasard</option></select>
        <span class="tm-note" style="margin:0">Bot (ensemble) :</span><select id="fr-elo">${elos}</select><button class="btn" id="fr-ping">⟳ QUI EST LÀ ?</button></div>
        <div class="tm-list" style="margin-top:10px">${list}</div></div>
      <div class="tm-card"><h3>MOI <small>${esc(st.network)}</small></h3>
        <div class="tm-row"><input type="text" id="fr-me" maxlength="24" value="${esc(st.me.name)}"><button class="btn" id="fr-rename">RENOMMER</button></div>
        <div class="tm-row" style="margin-top:10px"><button class="btn" id="fr-showcode">CODE D'INVITATION</button><button class="btn" id="fr-leave">QUITTER LE RÉSEAU</button></div>
        <div id="fr-codebox"${code ? "" : " hidden"}><p class="tm-note" style="margin-top:10px">Donne ce code à un ami de confiance (il permet de lire et d'écrire dans le réseau) :</p><div class="tm-uuid" id="fr-codetxt">${esc(code)}</div>
        <div class="tm-row" style="margin-top:8px"><button class="btn" id="fr-copy">COPIER</button></div></div></div>`;
  }
  function wireFriends() {
    const opts = () => ({ color: $("fr-color").value, elo: parseInt($("fr-elo").value, 10) });
    root.querySelectorAll("[data-vs]").forEach((b) => (b.onclick = () => act(async () => { const g = await api("/api/friends/invite", { to: b.dataset.vs, mode: "vs", ...opts() }); gid = g.gid; tab = "ec"; flash("Invitation envoyée."); })));
    root.querySelectorAll("[data-team]").forEach((b) => (b.onclick = () => act(async () => { const g = await api("/api/friends/invite", { to: b.dataset.team, mode: "team", ...opts() }); gid = g.gid; tab = "ec"; flash("Invitation envoyée."); })));
    root.querySelectorAll("[data-dm]").forEach((b) => (b.onclick = () => { conv = b.dataset.dm; tab = "ch"; draw(); }));
    $("fr-ping").onclick = () => act(async () => { const r = await api("/api/friends/ping", {}); flash(r.sent ? "Demande envoyée : les amis en ligne vont répondre." : "Déjà demandé il y a peu."); });
    $("fr-rename").onclick = () => act(() => api("/api/friends/rename", { name: $("fr-me").value }));
    $("fr-showcode").onclick = () => { if (code) { code = ""; return draw(); } act(async () => { code = (await api("/api/friends/code")).code; }); };
    $("fr-copy").onclick = () => { navigator.clipboard.writeText($("fr-codetxt").textContent).then(() => flash("Code copié."), () => flash("Copie impossible : sélectionne le code.", true)); };
    $("fr-leave").onclick = () => { if (confirm("Quitter le réseau Friends ? Le chat et les parties de ce PC seront effacés.")) { code = ""; msgs = []; lastTs = 0; act(() => api("/api/friends/leave", {})); } };
  }

  function chatHtml() {
    const convs = [["", "👥 Groupe"], ...st.members.map((m) => [m.id, (m.online ? "● " : "○ ") + m.name])];
    const side = convs.map(([id, n]) => { const u = unread(id); return `<button class="fr-conv${id === conv ? " on" : ""}" data-c="${id}">${esc(n)}${u ? `<span class="dot">${u}</span>` : ""}</button>`; }).join("");
    const log = msgs.filter((m) => convOf(m) === conv).slice(-200).map((m) => `<div class="fr-line${m.mine ? " me" : ""}${m.failed ? " failed" : ""}"><small>${esc(m.mine ? "Moi" : m.name)} · ${hhmm(m.ts)}${m.failed ? " · non envoyé" : ""}</small><span>${esc(m.text)}</span></div>`).join("")
      || `<div class="tm-empty">${conv ? "Aucun message privé avec " + esc(nameOf(conv)) + "." : "Le chat du groupe est vide : lance la conversation."}</div>`;
    return `<div class="fr-chat"><nav class="fr-convs">${side}</nav><div class="fr-chatmain"><div id="fr-log">${log}</div>
      <form class="tm-chatf" id="fr-form" autocomplete="off"><input type="text" id="fr-inp" maxlength="800" placeholder="${conv ? "Message privé à " + esc(nameOf(conv)) : "Message au groupe"}…"><button class="btn" type="submit">ENVOYER</button></form></div></div>`;
  }
  function wireChat() {
    markRead(conv); badge();
    root.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { conv = b.dataset.c; draw(); }));
    const lg = $("fr-log"); lg.scrollTop = lg.scrollHeight;
    $("fr-form").onsubmit = (e) => { e.preventDefault(); const t = $("fr-inp").value.trim(); if (!t) return; $("fr-inp").value = ""; act(() => api("/api/friends/say", { text: t, to: conv })); };
    setTimeout(() => { const i = $("fr-inp"); if (i) i.focus(); }, 30);
  }

  // ------------------------------------------------------------------ échecs
  const label = (g) => g.mode === "team" ? `🤝 ${esc(g.white.label)} vs ${esc(g.black.label)}` : `⚔ ${esc(g.white.label)} vs ${esc(g.black.label)}`;
  const stateTxt = (g) => g.status === "invited" ? (g.incoming ? "t'invite" : "invitation envoyée") : g.status === "active" ? (g.my_turn ? "à toi de jouer" : "au tour de " + esc(g.turn_name)) :
    g.status === "over" ? `${esc(g.result)} · ${esc(g.reason)}` : g.status === "declined" ? "refusée" : "expirée";
  function chessHtml() {
    const games = st.games.filter((g) => g.status !== "expired");
    if (!gid || !games.find((g) => g.gid === gid)) { const pick = games.find((g) => g.incoming) || games.find((g) => g.status === "active") || games[0]; gid = pick ? pick.gid : ""; }
    const list = games.length ? games.slice(0, 30).map((g) => `<button class="fr-game${g.gid === gid ? " on" : ""}${g.my_turn || g.incoming ? " hot" : ""}" data-g="${g.gid}"><b>${label(g)}</b><small>${stateTxt(g)} · ${ago(g.updated)}</small></button>`).join("")
      : `<div class="tm-empty">Aucune partie. Onglet AMIS → DÉFIER ou ENSEMBLE VS BOT.</div>`;
    const g = games.find((x) => x.gid === gid);
    return `<div class="fr-chess"><nav class="fr-games">${list}</nav><div class="fr-gmain">${g ? gameHtml(g) : ""}</div></div>`;
  }
  function gameHtml(g) {
    const flip = g.my_color === "b";
    const top = flip ? g.white : g.black, bottom = flip ? g.black : g.white;
    let actions = "";
    if (g.incoming) actions = `<button class="btn" id="fr-acc">ACCEPTER</button><button class="btn" id="fr-dec">REFUSER</button>`;
    else if (g.status === "invited") actions = `<button class="btn" id="fr-abort">ANNULER L'INVITATION</button>`;
    else if (g.status === "active") {
      actions = (g.moves.length ? `<button class="btn" id="fr-resign">ABANDONNER</button>` : `<button class="btn" id="fr-abort">ANNULER</button><button class="btn" id="fr-resign">ABANDONNER</button>`)
        + (g.mode === "vs" ? (g.draw_offered_to_me ? `<button class="btn" id="fr-drawok">ACCEPTER LA NULLE</button>` : `<button class="btn" id="fr-draw">${g.draw_offer ? "NULLE PROPOSÉE…" : "PROPOSER NULLE"}</button>`) : "");
    }
    const sans = g.sans.map((s, i) => (i % 2 === 0 ? `<span class="n">${i / 2 + 1}.</span>` : "") + `<span>${esc(s)}</span>`).join(" ");
    const info = g.mode === "team" ? `<p class="tm-note">Vous jouez le même camp, chacun votre tour. Le bot (${g.elo}) est calculé par l'E.N.O.S. de celui qui a lancé la partie : il doit rester allumé.</p>` : "";
    return `<div class="fr-side top"><b>${esc(top.label)}</b>${sideHas(top, g) ? ' <em>à jouer</em>' : ""}</div>
      <div class="fr-board${flip ? " flip" : ""}" id="fr-board">${boardHtml(g, flip)}</div>
      <div class="fr-side"><b>${esc(bottom.label)}</b>${sideHas(bottom, g) ? ' <em>à jouer</em>' : ""}</div>
      <div class="fr-status${g.my_turn ? " me" : ""}">${stateTxt(g)}${g.check && g.status === "active" ? " · ÉCHEC" : ""}</div>
      <div id="fr-promo" hidden></div>
      <div class="tm-row" style="margin:8px 0">${actions}</div>${info}<div class="fr-sans">${sans || '<span class="tm-note">Aucun coup.</span>'}</div>`;
  }
  const sideHas = (side, g) => g.status === "active" && g.turn && (side.ids.includes(g.turn) || (g.turn === "bot" && side.ids.includes("bot")));
  function boardHtml(g, flip) {
    const rows = g.fen.split(" ")[0].split("/"), grid = {};
    rows.forEach((r, i) => { let f = 0; for (const ch of r) { if (/\d/.test(ch)) f += +ch; else { grid["abcdefgh"[f] + (8 - i)] = ch; f++; } } });
    const targets = sel ? g.legal.filter((u) => u.startsWith(sel)).map((u) => u.slice(2, 4)) : [];
    const last = g.last ? [g.last.slice(0, 2), g.last.slice(2, 4)] : [];
    let h = "";
    for (let ri = 0; ri < 8; ri++) for (let fi = 0; fi < 8; fi++) {
      const r = flip ? ri + 1 : 8 - ri, f = flip ? 7 - fi : fi, sq = "abcdefgh"[f] + r, p = grid[sq];
      const dark = (f + r) % 2 === 1 ? "" : " d";
      const cls = `fr-sq${dark}${sq === sel ? " sel" : ""}${targets.includes(sq) ? (p ? " cap" : " tgt") : ""}${last.includes(sq) ? " last" : ""}${g.check && p && (p === (g.fen.split(" ")[1] === "w" ? "K" : "k")) ? " chk" : ""}`;
      const img = p ? `<img src="${PIECE(p === p.toUpperCase() ? "w" : "b", p.toLowerCase())}" alt="${p}" draggable="false">` : "";
      const coord = (fi === 0 ? `<i class="rk">${r}</i>` : "") + (ri === 7 ? `<i class="fl">${"abcdefgh"[f]}</i>` : "");
      h += `<div class="${cls}" data-sq="${sq}">${img}${coord}</div>`;
    }
    return h;
  }
  function wireChess() {
    root.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { gid = b.dataset.g; sel = ""; draw(); }));
    const g = st.games.find((x) => x.gid === gid); if (!g) return;
    const on = (id, fn) => { const e = $(id); if (e) e.onclick = () => act(fn); };
    on("fr-acc", () => api("/api/friends/respond", { gid, accept: true }));
    on("fr-dec", () => api("/api/friends/respond", { gid, accept: false }));
    on("fr-abort", () => api("/api/friends/end", { gid, why: "abort" }));
    const rs = $("fr-resign"); if (rs) rs.onclick = () => { if (confirm("Abandonner la partie ?")) act(() => api("/api/friends/end", { gid, why: "resign" })); };
    on("fr-draw", () => api("/api/friends/draw", { gid, accept: false }));
    on("fr-drawok", () => api("/api/friends/draw", { gid, accept: true }));
    $("fr-board").onclick = (e) => {
      const c = e.target.closest("[data-sq]"); if (!c || !g.my_turn) return;
      const sq = c.dataset.sq;
      if (sel && g.legal.some((u) => u.startsWith(sel + sq))) {
        const cands = g.legal.filter((u) => u.startsWith(sel + sq));
        if (cands.length > 1) return askPromo(g, sel + sq);
        const u = cands[0]; sel = ""; return act(() => api("/api/friends/move", { gid, uci: u }));
      }
      sel = g.legal.some((u) => u.startsWith(sq)) ? (sel === sq ? "" : sq) : "";
      $("fr-board").innerHTML = boardHtml(g, g.my_color === "b");
    };
  }
  function askPromo(g, base) {
    const c = g.my_color === "b" ? "b" : "w", box = $("fr-promo");
    box.hidden = false;
    box.innerHTML = "Promotion : " + ["q", "r", "b", "n"].map((t) => `<button class="fr-pr" data-p="${t}"><img src="${PIECE(c, t)}" alt="${t}"></button>`).join("");
    box.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { sel = ""; act(() => api("/api/friends/move", { gid, uci: base + b.dataset.p })); }));
  }

  // ------------------------------------------------------------------ ouverture / boucle
  function open(t) {
    root.hidden = false; document.body.classList.remove("menu-open");
    if (t) tab = t;
    refresh(true);
    api("/api/friends/ping", {}).catch(() => {});
  }
  $("fr-tabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-t]"); if (!b) return; tab = b.dataset.t; sel = ""; draw(); });
  $("fr-close").onclick = () => { root.hidden = true; };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !root.hidden) root.hidden = true; });
  const btn = $("b-friends"); if (btn) btn.addEventListener("click", () => open());
  window.enosFriends = { open };
  let tick = 0;
  setInterval(() => { tick++; if (document.hidden) return; if (!root.hidden || tick % 4 === 0) refresh(false); }, 1500);
  setTimeout(() => refresh(true), 2500);
})();
