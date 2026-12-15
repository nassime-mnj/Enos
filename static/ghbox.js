"use strict";
// ENTREPÔT GITHUB (CEO) : tout GitHub comme une box. Dépôts, dossiers et fichiers navigables, aperçu, activité en français, miroir local.
// Lecture seule : rien n'est jamais modifié sur GitHub. Le jeton reste sur le PC (le serveur ne le renvoie jamais).
(() => {
  const $ = (id) => document.getElementById(id);
  const TOKEN = document.querySelector('meta[name="nasko-token"]').content;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = { st: null, repos: [], filter: "all", q: "", cur: "", ref: "", path: "", sub: "files", detail: null, tab: "repos", syncT: 0, badgeT: 0 };

  async function api(path, body, method) {
    const opt = { headers: { "X-Nasko-Token": TOKEN } };
    if (body !== undefined) { opt.method = method || "POST"; opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    else if (method) opt.method = method;
    const r = await fetch(path, opt);
    let j = null;
    try { j = await r.json(); } catch (e) { /* réponse vide */ }
    if (!r.ok) throw new Error((j && j.detail) || (r.status === 403 ? "Réservé au profil CEO sur ce PC." : "Erreur " + r.status));
    return j;
  }
  const q = (o) => Object.entries(o).filter(([, v]) => v !== "" && v != null).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&");
  const openUrl = (u) => { if (/^https:\/\/(github\.com|.*\.github\.com)\//.test(u || "")) window.open(u, "_blank", "noopener"); };

  function ago(iso) {
    if (!iso) return "";
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "à l'instant";
    if (s < 3600) return "il y a " + Math.floor(s / 60) + " min";
    if (s < 86400) return "il y a " + Math.floor(s / 3600) + " h";
    if (s < 86400 * 30) return "il y a " + Math.floor(s / 86400) + " j";
    return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  }
  function size(n) {
    if (!n) return "";
    const u = ["o", "Ko", "Mo", "Go"]; let i = 0;
    while (n >= 1024 && i < 3) { n /= 1024; i++; }
    return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + " " + u[i];
  }
  function fileIcon(it) {
    if (it.type === "dir") return "📁";
    if (it.type === "sub") return "🔗";
    const e = (it.name.split(".").pop() || "").toLowerCase();
    if (["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg"].includes(e)) return "🖼";
    if (["mp3", "wav", "ogg", "flac"].includes(e)) return "🎵";
    if (["mp4", "mov", "webm", "mkv"].includes(e)) return "🎬";
    if (["zip", "7z", "rar", "gz", "tar"].includes(e)) return "🗜";
    if (["md", "txt", "pdf", "doc", "docx"].includes(e)) return "📄";
    return "📃";
  }

  // ------------------------------------------------------------------ connexion
  function renderConnect(err) {
    $("gh-main").innerHTML = `<div class="gh-connect">
      <h3>Connecter l'Entrepôt à GitHub</h3>
      <ol>
        <li>Sur GitHub : <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b>.</li>
        <li>Choisissez <b>All repositories</b>, puis en lecture seule (<b>Read-only</b>) : <b>Contents</b>, <b>Metadata</b>, <b>Pull requests</b>, <b>Issues</b>, <b>Actions</b>.</li>
        <li>Copiez le jeton (il commence par <b>github_pat_</b>) et collez-le ci-dessous.</li>
      </ol>
      <input type="password" id="gh-tok" placeholder="github_pat_… ou ghp_…" autocomplete="off" spellcheck="false">
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="gh-b pri" id="gh-go">CONNECTER</button><button class="gh-b" id="gh-new">OUVRIR LA PAGE DES JETONS ↗</button></div>
      <div class="gh-err" id="gh-cerr">${esc(err || "")}</div>
      <div class="gh-note">Le jeton reste sur ce PC, chiffré par Windows. E.N.O.S. ne fait que lire : rien n'est jamais modifié ni supprimé sur GitHub.
        Si la CLI <b>gh</b> est déjà connectée sur ce PC, l'Entrepôt l'utilise sans jeton.</div>
    </div>`;
    $("gh-new").onclick = () => window.open("https://github.com/settings/personal-access-tokens/new", "_blank", "noopener");
    const go = async () => {
      const v = $("gh-tok").value.trim();
      if (!v) return;
      $("gh-go").disabled = true; $("gh-cerr").textContent = "Vérification auprès de GitHub…";
      try { S.st = await api("/api/ghbox/connect", { token: v }); $("gh-tok").value = ""; await afterConnect(); }
      catch (e) { $("gh-cerr").textContent = e.message; $("gh-go").disabled = false; }
    };
    $("gh-go").onclick = go;
    $("gh-tok").onkeydown = (e) => { if (e.key === "Enter") go(); };
    $("gh-tok").focus();
  }

  function paintMe() {
    const st = S.st || {};
    $("gh-me").innerHTML = st.connected
      ? `${st.avatar && /^https:\/\//.test(st.avatar) ? `<img src="${esc(st.avatar)}" alt="">` : ""}<span><b>${esc(st.login)}</b>${st.source === "gh" ? " · via gh" : ""}</span>`
      : "<span>non connecté</span>";
    $("gh-logout").hidden = !(st.connected && st.source === "enos");
    $("gh-tabs").hidden = !st.connected;
    $("gh-syncbar").hidden = !st.connected;
    $("gh-auto").checked = !!st.auto_sync;
    $("gh-refresh").disabled = !st.connected;
  }

  async function afterConnect() {
    paintMe();
    if (!S.st.connected) return renderConnect(S.st.error);
    showTab(S.tab);
    paintSync(S.st.sync);
    if (S.st.sync && S.st.sync.running) pollSync();
  }

  // ------------------------------------------------------------------ onglets
  function showTab(t) {
    S.tab = t;
    document.querySelectorAll("#gh-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    if (t === "feed") return loadFeed();
    renderRepoPane();
    loadRepos();
  }

  // ------------------------------------------------------------------ dépôts
  function renderRepoPane() {
    $("gh-main").innerHTML = `<div class="gh-pane">
      <aside class="gh-side">
        <input id="gh-q" placeholder="Rechercher un dépôt…" value="${esc(S.q)}">
        <div class="gh-filters" id="gh-filt">
          ${[["all", "Tous"], ["mine", "À moi"], ["private", "Privés"], ["org", "Organisations"]].map(([k, l]) => `<button data-f="${k}" class="${S.filter === k ? "on" : ""}">${l}</button>`).join("")}
        </div>
        <div class="gh-repos" id="gh-repos"><div class="gh-load">Chargement des dépôts…</div></div>
      </aside>
      <section class="gh-view" id="gh-view"><div class="gh-empty">📦 Choisissez un dépôt à gauche.<br>Dossiers et fichiers s'ouvrent comme dans un explorateur.</div></section>
    </div>`;
    $("gh-q").oninput = (e) => { S.q = e.target.value; paintRepos(); };
    $("gh-filt").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; S.filter = b.dataset.f; $("gh-filt").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); paintRepos(); };
    if (S.cur) openRepo(S.cur, true);
  }

  async function loadRepos() {
    try { S.repos = (await api("/api/ghbox/repos")).repos; paintRepos(); }
    catch (e) { if ($("gh-repos")) $("gh-repos").innerHTML = `<div class="gh-err" style="padding:12px">${esc(e.message)}</div>`; }
  }

  function paintRepos() {
    const box = $("gh-repos");
    if (!box) return;
    const me = (S.st && S.st.login || "").toLowerCase(), qq = S.q.trim().toLowerCase();
    const list = S.repos.filter((r) => (!qq || r.full.toLowerCase().includes(qq) || r.desc.toLowerCase().includes(qq)) &&
      (S.filter === "all" || (S.filter === "mine" && r.owner.toLowerCase() === me) || (S.filter === "private" && r.private) || (S.filter === "org" && r.owner.toLowerCase() !== me)));
    box.innerHTML = list.length ? list.map((r) => `<button class="gh-repo${r.full === S.cur ? " on" : ""}" data-full="${esc(r.full)}">
        <div class="n"><i class="gh-mir ${esc(r.mirror)}" title="${r.mirror === "a_jour" ? "Copie locale à jour" : r.mirror === "ancien" ? "Copie locale à mettre à jour" : "Pas encore copié sur ce PC"}"></i>
          <span><span class="o">${esc(r.owner)}/</span>${esc(r.name)}</span>${r.private ? '<span class="gh-lock" title="Privé">🔒</span>' : ""}${r.archived ? '<span class="gh-lock" title="Archivé">🗄</span>' : ""}</div>
        <div class="m">${r.lang ? `<span>${esc(r.lang)}</span>` : ""}<span>${esc(ago(r.pushed))}</span>${r.issues ? `<span>◉ ${r.issues}</span>` : ""}</div>
      </button>`).join("") : `<div class="gh-load">Aucun dépôt.</div>`;
    box.onclick = (e) => { const b = e.target.closest(".gh-repo"); if (b) openRepo(b.dataset.full); };
  }

  async function openRepo(full, keep) {
    if (!keep) { S.cur = full; S.ref = ""; S.path = ""; S.sub = "files"; S.detail = null; }
    document.querySelectorAll(".gh-repo").forEach((b) => b.classList.toggle("on", b.dataset.full === full));
    const v = $("gh-view");
    v.innerHTML = `<div class="gh-load">Ouverture de ${esc(full)}…</div>`;
    try {
      if (!S.detail || S.detail.info.full !== full) S.detail = await api("/api/ghbox/repo?" + q({ full }));
      if (S.cur !== full) return;
      paintRepo();
    } catch (e) { v.innerHTML = `<div class="gh-empty gh-err">${esc(e.message)}</div>`; }
  }

  function paintRepo() {
    const d = S.detail, i = d.info, ref = S.ref || i.branch;
    const counts = { commits: d.commits.length, pulls: d.pulls.length, issues: d.issues.length, releases: d.releases.length, runs: d.runs.length };
    const mir = d.mirror || {};
    $("gh-view").innerHTML = `<div class="gh-head">
        <div class="t"><h3>${i.private ? "🔒 " : ""}${esc(i.full)}</h3>
          <select id="gh-ref" title="Branche">${d.branches.map((b) => `<option ${b.name === ref ? "selected" : ""}>${esc(b.name)}</option>`).join("") || `<option>${esc(ref)}</option>`}</select>
          <button class="gh-b sm" id="gh-r-sync" title="Copier la branche par défaut dans Stockage/GitHub">⟳ SYNCHRONISER</button>
          <button class="gh-b sm" id="gh-r-zip" title="Archive ZIP de la branche affichée">⬇ ZIP</button>
          <button class="gh-b sm" id="gh-r-local" ${mir.exists ? "" : "disabled"} title="${esc(mir.path || "")}">📁 COPIE LOCALE</button>
          <button class="gh-b sm" id="gh-r-web">GITHUB ↗</button></div>
        ${i.desc ? `<div class="d">${esc(i.desc)}</div>` : ""}
        <div class="d">${mir.exists ? `Copie locale : ${esc(ago(new Date(mir.at * 1000).toISOString()))}` : "Pas encore de copie locale"} · mis à jour sur GitHub ${esc(ago(i.pushed))}${i.lang ? " · " + esc(i.lang) : ""}</div>
        <div class="gh-err" id="gh-rmsg"></div>
        <nav class="gh-sub" id="gh-sub">
          ${[["files", "FICHIERS", ""], ["commits", "COMMITS", counts.commits], ["pulls", "PULL REQUESTS", counts.pulls], ["issues", "ISSUES", counts.issues], ["releases", "VERSIONS", counts.releases], ["runs", "ACTIONS", counts.runs]]
            .map(([k, l, n]) => `<button data-s="${k}" class="${S.sub === k ? "on" : ""}">${l}${n !== "" ? `<i>${n}</i>` : ""}</button>`).join("")}
        </nav>
      </div><div class="gh-body" id="gh-body"></div>`;
    $("gh-ref").onchange = (e) => { S.ref = e.target.value; S.path = ""; if (S.sub === "files") loadTree(); };
    $("gh-sub").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; S.sub = b.dataset.s; $("gh-sub").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); paintSub(); };
    $("gh-r-web").onclick = () => openUrl(i.url);
    $("gh-r-local").onclick = () => api("/api/ghbox/open", { full: i.full }).catch((e) => msg(e.message));
    $("gh-r-sync").onclick = () => startSync([i.full], true);
    $("gh-r-zip").onclick = async () => {
      msg("Téléchargement de l'archive…", true);
      try { const r = await api("/api/ghbox/zip", { full: i.full, ref: S.ref }); msg("✔ ZIP enregistré (" + size(r.size) + ") : " + r.dest, true); }
      catch (e) { msg(e.message); }
    };
    paintSub();
  }
  function msg(t, ok) { const m = $("gh-rmsg"); if (m) { m.className = ok ? "gh-okmsg" : "gh-err"; m.textContent = t; } }

  function paintSub() {
    const d = S.detail, b = $("gh-body");
    const empty = (t) => `<div class="gh-load">${t}</div>`;
    const row = (ic, title, sub, url) => `<div class="gh-it"><span class="ic">${ic}</span><div class="tx"><b>${title}</b><div class="sm">${sub}</div></div>${url ? `<button class="gh-link" data-url="${esc(url)}">OUVRIR ↗</button>` : ""}</div>`;
    if (S.sub === "files") return loadTree();
    let h = "";
    if (S.sub === "commits") h = d.commits.map((c) => row("⬆", esc(c.msg), `<code>${esc(c.sha)}</code> · ${esc(c.author)} · ${esc(ago(c.at))}`, c.url)).join("") || empty("Aucun commit.");
    if (S.sub === "pulls") h = d.pulls.map((p) => row("⇅", `#${p.n} ${esc(p.title)}`, `${esc(p.user)} · branche ${esc(p.head)} · ${esc(ago(p.at))}${p.draft ? " · brouillon" : ""}`, p.url)).join("") || empty("Aucune pull request ouverte.");
    if (S.sub === "issues") h = d.issues.map((x) => row("◉", `#${x.n} ${esc(x.title)}`, `${esc(x.user)} · ${x.comments} commentaire(s) · ${esc(ago(x.at))}`, x.url)).join("") || empty("Aucune issue ouverte.");
    if (S.sub === "releases") h = d.releases.map((r) => row("🚀", esc(r.name) + (r.pre ? " (pré-version)" : ""), `${esc(r.tag)} · ${esc(ago(r.at))}<br>${r.assets.map((a) => `<span class="gh-tag">${esc(a.name)} · ${size(a.size)} · ${a.dl}⬇</span>`).join("")}`, r.url)).join("") || empty("Aucune version publiée.");
    if (S.sub === "runs") h = d.runs.map((r) => row(r.result === "success" ? "✔" : r.result ? "✖" : "⏳", esc(r.title || r.name),
      `<span class="gh-run ${esc(r.result || r.status)}">${esc(({ success: "RÉUSSI", failure: "ÉCHEC", cancelled: "ANNULÉ", skipped: "IGNORÉ", timed_out: "DÉLAI DÉPASSÉ" })[r.result] || ({ in_progress: "EN COURS", queued: "EN ATTENTE", completed: "TERMINÉ" })[r.status] || r.status)}</span> ${esc(r.name)} · ${esc(r.branch)} · ${esc(ago(r.at))}`, r.url)).join("") || empty("Aucune exécution GitHub Actions.");
    b.innerHTML = `<div class="gh-list">${h}</div>`;
    b.onclick = (e) => { const l = e.target.closest("[data-url]"); if (l) openUrl(l.dataset.url); };
  }

  // ------------------------------------------------------------------ explorateur de fichiers
  async function loadTree() {
    const b = $("gh-body");
    if (!b) return;
    const full = S.cur, path = S.path, ref = S.ref;
    b.innerHTML = `<div class="gh-load">Chargement…</div>`;
    try {
      const t = await api("/api/ghbox/tree?" + q({ full, path, ref }));
      if (S.cur !== full || S.path !== path || S.sub !== "files") return;
      const parts = path ? path.split("/") : [];
      const crumb = [`<button data-p="">${esc(S.detail.info.name)}</button>`].concat(parts.map((p, i) => `<span>/</span><button data-p="${esc(parts.slice(0, i + 1).join("/"))}">${esc(p)}</button>`)).join("");
      b.innerHTML = `<div class="gh-crumb" id="gh-crumb">${crumb}</div>
        <div class="gh-files" id="gh-files">${path ? `<button class="gh-f" data-up="1"><span class="ic">↰</span><span class="nm">..</span></button>` : ""}
          ${t.items.map((it) => `<button class="gh-f" data-type="${it.type}" data-path="${esc(it.path)}"><span class="ic">${fileIcon(it)}</span><span class="nm">${esc(it.name)}</span><span class="sz">${it.type === "file" ? size(it.size) : ""}</span></button>`).join("") || '<div class="gh-load">Dossier vide.</div>'}
        </div><div id="gh-prev"></div>`;
      $("gh-crumb").onclick = (e) => { const x = e.target.closest("button"); if (x) { S.path = x.dataset.p; loadTree(); } };
      $("gh-files").onclick = (e) => {
        const x = e.target.closest(".gh-f");
        if (!x) return;
        if (x.dataset.up) { S.path = parts.slice(0, -1).join("/"); return loadTree(); }
        if (x.dataset.type === "dir") { S.path = x.dataset.path; return loadTree(); }
        if (x.dataset.type === "file" || x.dataset.type === "link") preview(x.dataset.path);
      };
    } catch (e) { b.innerHTML = `<div class="gh-err">${esc(e.message)}</div>`; }
  }

  let blobUrl = "";
  async function preview(path) {
    const box = $("gh-prev"), full = S.cur, ref = S.ref;
    if (!box) return;
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = ""; }
    box.innerHTML = `<div class="gh-prev"><div class="msg">Ouverture…</div></div>`;
    try {
      const f = await api("/api/ghbox/file?" + q({ full, path, ref }));
      let body = "";
      if (f.kind === "text") body = `<pre>${esc(f.text)}</pre>`;
      else if (f.kind === "image") body = `<div class="msg" id="gh-imgw">Chargement de l'image…</div>`;
      else if (f.kind === "big") body = `<div class="msg">Fichier trop gros pour l'aperçu (${size(f.size)}) : utilisez « Enregistrer ».</div>`;
      else body = `<div class="msg">Fichier binaire : aperçu impossible. Utilisez « Enregistrer ».</div>`;
      box.innerHTML = `<div class="gh-prev"><div class="ph"><b>${esc(f.path)}</b><span class="gh-note">${size(f.size)}</span>
          <button class="gh-b sm" id="gh-save">⬇ ENREGISTRER</button>${f.kind === "text" ? '<button class="gh-b sm" id="gh-copy">COPIER</button>' : ""}<button class="gh-b sm" id="gh-fweb">GITHUB ↗</button></div>
        ${body}<div class="gh-note" id="gh-fmsg" style="padding:0 12px 8px"></div></div>`;
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
      $("gh-fweb").onclick = () => openUrl(f.url);
      $("gh-save").onclick = async () => {
        $("gh-fmsg").textContent = "Enregistrement…";
        try { const r = await api("/api/ghbox/save", { full, path, ref }); $("gh-fmsg").textContent = "✔ Enregistré : " + r.dest; }
        catch (e) { $("gh-fmsg").textContent = e.message; }
      };
      if ($("gh-copy")) $("gh-copy").onclick = () => navigator.clipboard.writeText(f.text).then(() => { $("gh-fmsg").textContent = "✔ Copié."; });
      if (f.kind === "image") {
        const r = await fetch("/api/ghbox/raw?" + q({ full, path, ref }), { headers: { "X-Nasko-Token": TOKEN } });
        if (!r.ok) throw new Error("Image illisible (" + r.status + ").");
        const blob = await r.blob();
        const typed = /\.svg$/i.test(path) ? new Blob([blob], { type: "image/svg+xml" }) : blob;   // <img> n'exécute jamais le script d'un SVG
        blobUrl = URL.createObjectURL(typed);
        if ($("gh-imgw")) $("gh-imgw").outerHTML = `<img src="${blobUrl}" alt="${esc(f.name)}">`;
      }
    } catch (e) { box.innerHTML = `<div class="gh-prev"><div class="msg gh-err">${esc(e.message)}</div></div>`; }
  }

  // ------------------------------------------------------------------ activité
  async function loadFeed() {
    $("gh-main").innerHTML = `<div class="gh-feed" id="gh-feed"><div class="gh-load">Récupération de l'activité GitHub…</div></div>`;
    try {
      const f = await api("/api/ghbox/feed");
      const box = $("gh-feed");
      if (!box) return;
      let day = "", h = "";
      for (const ev of f.events) {
        const d = new Date(ev.at).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
        if (d !== day) { day = d; h += `<div class="gh-day">${esc(d)}</div>`; }
        h += `<div class="gh-ev${ev.new ? " new" : ""}"><span class="ic">${esc(ev.icon)}</span>
          <div class="tx"><b>${esc(ev.actor)}</b> ${esc(ev.text)} dans <span class="rp" data-full="${esc(ev.repo)}">${esc(ev.repo)}</span>
            ${ev.detail ? `<div class="dt">${esc(ev.detail)}</div>` : ""}</div>
          <span class="tm">${esc(new Date(ev.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }))}</span>
          <button class="gh-link" data-url="${esc(ev.url)}">↗</button></div>`;
      }
      box.innerHTML = h || `<div class="gh-load">Aucune activité récente.</div>`;
      box.onclick = (e) => {
        const u = e.target.closest("[data-url]"); if (u) return openUrl(u.dataset.url);
        const r = e.target.closest(".rp"); if (r) { S.cur = r.dataset.full; S.detail = null; S.ref = ""; S.path = ""; S.sub = "files"; showTab("repos"); }
      };
      await api("/api/ghbox/seen", {});
      setBadge(0);
    } catch (e) { if ($("gh-feed")) $("gh-feed").innerHTML = `<div class="gh-err" style="padding:20px">${esc(e.message)}</div>`; }
  }

  // ------------------------------------------------------------------ synchro (miroir local)
  async function startSync(repos, force) {
    try { paintSync(await api("/api/ghbox/sync", { repos: repos || [], force: !!force })); pollSync(); }
    catch (e) { $("gh-stxt").textContent = e.message; }
  }
  function paintSync(j) {
    if (!j || !$("gh-stxt")) return;
    const pct = j.total ? Math.round((j.done / j.total) * 100) : 0;
    $("gh-sbar").style.width = (j.running ? pct : j.ended ? 100 : 0) + "%";
    $("gh-syncall").disabled = !!j.running;
    let t;
    if (j.running) t = `Synchronisation ${j.done}/${j.total || "?"}${j.current ? " · " + j.current : ""}…`;
    else if (j.ended) t = `Dernière synchro : ${j.updated} mis à jour, ${j.same} déjà à jour${j.errors.length ? ", " + j.errors.length + " erreur(s)" : ""}.`;
    else t = S.st && S.st.last_sync ? "Dernière synchro " + ago(new Date(S.st.last_sync * 1000).toISOString()) + "." : "Copie locale : jamais synchronisée.";
    $("gh-stxt").textContent = t;
    $("gh-stxt").title = (j.errors || []).join("\n");
  }
  function pollSync() {
    clearInterval(S.syncT);
    S.syncT = setInterval(async () => {
      try {
        const j = await api("/api/ghbox/sync");
        paintSync(j);
        if (!j.running) {
          clearInterval(S.syncT);
          if (S.tab === "repos") { loadRepos(); if (S.cur && S.detail) { S.detail = null; openRepo(S.cur, true); } }
        }
      } catch (e) { clearInterval(S.syncT); }
    }, 1200);
  }

  // ------------------------------------------------------------------ badge
  function setBadge(n) {
    for (const id of ["gh-badge", "gh-fdot"]) { const b = $(id); if (b) b.textContent = n > 0 ? (n > 99 ? "99+" : String(n)) : ""; }
  }
  async function refreshBadge() {
    if (document.body.dataset.role !== "ceo" && !document.body.classList.contains("role-ceo")) return;
    try { setBadge((await api("/api/ghbox/badge")).new || 0); } catch (e) { /* hors ligne : pas de badge */ }
  }

  // ------------------------------------------------------------------ ouverture / fermeture
  const isOpen = () => !$("gh").hidden;
  async function open() {
    $("gh").hidden = false;
    $("gh-main").innerHTML = `<div class="gh-load" style="margin:auto">Connexion à GitHub…</div>`;
    try { S.st = await api("/api/ghbox/status"); }
    catch (e) { $("gh-main").innerHTML = `<div class="gh-empty gh-err">${esc(e.message)}</div>`; return; }
    afterConnect();
  }
  function close() { $("gh").hidden = true; clearInterval(S.syncT); if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = ""; } }

  function init() {
    if (!$("b-gh")) return;
    $("b-gh").onclick = open;
    $("gh-close").onclick = close;
    $("gh-refresh").onclick = () => { S.detail = null; showTab(S.tab); };
    $("gh-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) showTab(b.dataset.t); };
    $("gh-syncall").onclick = () => startSync([], false);
    $("gh-openroot").onclick = () => api("/api/ghbox/open", { full: "*" }).catch(() => {});
    $("gh-auto").onchange = (e) => api("/api/ghbox/auto", { on: e.target.checked }).catch(() => { e.target.checked = !e.target.checked; });
    $("gh-logout").onclick = async () => {
      if (!confirm("Déconnecter l'Entrepôt de GitHub ? Le jeton enregistré sur ce PC sera effacé (les copies locales restent).")) return;
      await api("/api/ghbox/disconnect", {}); S.st = await api("/api/ghbox/status"); S.repos = []; S.cur = ""; afterConnect();
    };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) close(); });
    setTimeout(refreshBadge, 15000);
    S.badgeT = setInterval(refreshBadge, 10 * 60 * 1000);
  }
  init();
})();
