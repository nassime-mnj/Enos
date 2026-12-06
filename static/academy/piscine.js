"use strict";
// Piscine C/Unix — entraînement façon moulinette dans la Code Academy (PC uniquement).
// Le contenu (sujets, corrections, tests) est privé : il est servi par le PC depuis ~/ENOS_Academy/piscine_gb (voir nasko_piscine.py), jamais embarqué ici.
(() => {
  const AC = window.ACADEMY;
  if (!AC || AC.MOBILE) return;
  const { $, $$, esc, md, api, toast, confetti, addXP, mkEditor, ls } = AC;
  const SEC = { checkpoint: "Checkpoint", c: "C", shell: "Shell" };
  // plan de révision : chaque jour regroupe des chapitres (début du nom du groupe)
  const PLAN = [
    ["Jour 1", "Les bases : shell et premiers programmes C", ["Shell · Bases", "C · Premiers pas"]],
    ["Jour 2", "Boucles, affichage, pointeurs et tableaux", ["C · Affichage", "C · Pointeurs"]],
    ["Jour 3", "Bits, tris, recherche et filtres shell", ["C · Bits", "C · Tableaux", "Shell · Texte"]],
    ["Jour 4", "Chaînes, conversions et mémoire", ["C · Chaînes", "C · Mémoire"]],
    ["Jour 5", "Vecteurs, piles, files, listes, arbres", ["C · Vecteurs", "C · Arbres"]],
    ["Jour 6", "Fichiers, appels système, pointeurs de fonction", ["C · Fichiers"]],
    ["Jour 7", "Checkpoints, examens blancs et révisions", ["Checkpoints"]],
  ];
  const ST = Object.assign({ ex: {}, open: {}, exam: null }, ls.get("acad.psc", {}));
  const save = () => ls.set("acad.psc", ST);
  const day = () => new Date().toISOString().slice(0, 10);
  const stat = (id) => ST.ex[id] || (ST.ex[id] = { ok: 0, clean: 0, tries: 0, last: "", best: 0 });
  // 0 jamais ouvert · 1 tenté · 2 réussi · 3 maîtrisé (2 réussites sans aide et sans faute de style)
  const level = (id) => { const s = ST.ex[id]; return !s || !s.tries ? 0 : s.clean >= 2 ? 3 : s.ok >= 1 ? 2 : 1; };
  const due = (id) => { const s = ST.ex[id], l = level(id); return l === 1 || (l === 2 && s.last !== day()); };
  const fmtT = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const dots = (lv) => `<span class="lv">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= lv ? "f" : ""}"></i>`).join("")}</span>`;
  let PARI = null, inGuide = false, CAT = null, EX = [], cur = null, filter = "all", query = "", S = null, tick = 0, models = [];

  const byId = (id) => EX.find((e) => e.id === id);
  const groups = () => { const g = []; EX.forEach((e) => { let x = g.find((y) => y.n === e.group); if (!x) g.push((x = { n: e.group, items: [] })); x.items.push(e); }); return g; };
  const pariIds = () => (PARI ? [...PARI.ids, ...(PARI.bonus || [])] : []);
  const MARK = ["", "…", "✓", "★"];
  const chap = (e, tag) => { const l = level(e.id); return `<div class="chap psc-l${l} ${cur && cur.id === e.id ? "on" : ""}"><button class="ch" data-id="${esc(e.id)}"><span class="num">${MARK[l]}</span><span><b>${esc(e.title)}</b>${tag ? ` <span class="tag">${tag}</span>` : ""}<br><span class="meta">${SEC[e.sec] || ""} · ${e.minutes || 10} min${due(e.id) ? " · à revoir" : ""}</span></span>${dots(e.lv || 1)}</button></div>`; };
  const inExam = () => ST.exam && !ST.exam.done;
  const visible = (e) => {
    if (inExam()) return ST.exam.ids.includes(e.id);
    if (query && !(e.title + " " + e.slug + " " + e.group).toLowerCase().includes(query)) return false;
    const l = level(e.id);
    return filter === "all" || (filter === "todo" && l < 2) || (filter === "rev" && due(e.id)) || (filter === "ok" && l === 3);
  };

  // ------------------------------------------------------------------ colonne de gauche
  function side(s) {
    if (!CAT) { s.innerHTML = `<h3>Piscine</h3><p class="muted" style="padding:0 4px">Chargement…</p>`; return; }
    const mastered = EX.filter((e) => level(e.id) === 3).length, ok = EX.filter((e) => level(e.id) >= 2).length;
    let h = `<h3>Piscine · ${ok}/${EX.length} réussis · ${mastered} maîtrisés</h3>`;
    if (inExam()) h += `<div class="psc-exam">🎯 Examen blanc en cours<br><b id="psc-count"></b><br><button class="btn sm" id="psc-endexam">Terminer l'examen</button></div>`;
    else {
      h += `<input id="psc-q" class="psc-q" placeholder="Rechercher un exercice…" value="${esc(query)}">
        <div class="order">${[["all", "Tout"], ["todo", "À faire"], ["rev", "À revoir"], ["ok", "Maîtrisés"]].map(([k, n]) => `<button data-f="${k}" class="${filter === k ? "on" : ""}">${n}</button>`).join("")}</div>`;
    }
    if (PARI && !inExam()) {
      const ids = pariIds(), po = ST.open.__pari !== undefined ? ST.open.__pari : true, pd = ids.filter((id) => level(id) >= 2).length;
      h += `<button class="psc-g ${po ? "open" : ""}" data-g="__pari"><span>${po ? "▾" : "▸"} 🎯 ${esc(PARI.title)}</span><span class="meta">${pd}/${ids.length}</span></button>`;
      if (po) h += `<div class="chap ${inGuide ? "on" : ""}"><button class="ch" id="psc-guide"><span class="num">📘</span><span><b>Guide express</b><br><span class="meta">toutes les notions de l'exam</span></span></button></div>` + ids.map(byId).filter(visible).map((e) => chap(e, PARI.ids.includes(e.id) ? "" : "bonus")).join("");
    }
    groups().forEach((g, gi) => {
      const items = g.items.filter(visible);
      if (!items.length) return;
      const open = inExam() || query || filter !== "all" || (ST.open[g.n] !== undefined ? ST.open[g.n] : cur ? cur.group === g.n : gi === 0);
      const d = g.items.filter((e) => level(e.id) >= 2).length;
      h += `<button class="psc-g ${open ? "open" : ""}" data-g="${esc(g.n)}"><span>${open ? "▾" : "▸"} ${esc(g.n)}</span><span class="meta">${d}/${g.items.length}</span></button>`;
      if (open) h += items.map((e) => chap(e)).join("");
    });
    s.innerHTML = h;
    $$("[data-id]", s).forEach((b) => (b.onclick = () => open(b.dataset.id)));
    $$("[data-g]", s).forEach((b) => (b.onclick = () => { ST.open[b.dataset.g] = !b.classList.contains("open"); save(); side(s); }));
    const gb = $("#psc-guide", s);
    if (gb) gb.onclick = guide;
    $$("[data-f]", s).forEach((b) => (b.onclick = () => { filter = b.dataset.f; side(s); }));
    const q = $("#psc-q", s);
    if (q) q.oninput = () => { query = q.value.trim().toLowerCase(); const p = q.selectionStart; side(s); const n = $("#psc-q"); n.focus(); n.setSelectionRange(p, p); };
    const e = $("#psc-endexam", s);
    if (e) e.onclick = () => { if (confirm("Terminer l'examen blanc maintenant ?")) endExam(); };
    examClock();
  }

  // ------------------------------------------------------------------ accueil
  function pariCard() {
    if (!PARI) return "";
    const core = PARI.ids.map(byId).filter(Boolean), ok = core.filter((e) => level(e.id) >= 2).length, nx = pariIds().map(byId).find((e) => e && level(e.id) < 2);
    return `<div class="card"><h2>🎯 ${esc(PARI.title)}</h2><div class="md">${md(PARI.why || "")}</div>
      <div class="row" style="margin:10px 0"><span style="width:120px">10 principaux</span><div class="bar psc-bar" style="flex:1;width:auto"><i style="width:${core.length ? ok / core.length * 100 : 0}%"></i></div><span class="muted" style="width:150px;text-align:right">${ok}/${core.length} réussis</span></div>
      <div class="row" style="flex-wrap:wrap"><button class="btn pri" id="psc-g2">📘 Guide express</button>${nx ? `<button class="btn" data-open="${esc(nx.id)}">▶ Continuer le Pari : ${esc(nx.title)}</button>` : `<b style="color:var(--ok)">✓ Tout le Pari est réussi</b>`}<button class="btn" id="psc-pexam">🎯 Examen blanc du Pari</button></div></div>`;
  }

  // ------------------------------------------------------------------ guide express
  function guide() {
    const G = PARI && PARI.guide; if (!G) return home();
    cur = null; inGuide = true; stopTimer(); AC.disposeEditors();
    const btns = (ids) => (ids || []).map(byId).filter(Boolean).map((e) => `<button class="btn sm" data-open="${esc(e.id)}">▶ ${esc(e.title)} ${MARK[level(e.id)]}</button>`).join("");
    let h = `<div class="scroll"><div class="card"><h2>📘 ${esc(G.title)}</h2><div class="md">${md(G.intro || "")}</div>
      <div class="row" style="flex-wrap:wrap;margin-top:10px">${G.sections.map((x, i) => `<button class="btn sm" data-jump="${i}">${esc(x.t)}</button>`).join("")}</div></div>`;
    G.sections.forEach((x, i) => { const b = btns(x.ex); h += `<div class="card" id="pg-${i}"><h3>${esc(x.t)}</h3><div class="md">${md(x.md)}</div>${b ? `<div class="row" style="flex-wrap:wrap;margin-top:10px"><span class="muted">S'entraîner :</span>${b}</div>` : ""}</div>`; });
    h += `<div class="card"><button class="btn pri" id="psc-pexam">🎯 Examen blanc du Pari</button> <button class="btn" id="psc-home">← Accueil de la Piscine</button></div></div>`;
    const w = $("#work"); w.innerHTML = h;
    $$("[data-open]", w).forEach((b) => (b.onclick = () => open(b.dataset.open)));
    $$("[data-jump]", w).forEach((b) => (b.onclick = () => { const el = $("#pg-" + b.dataset.jump); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }));
    $("#psc-pexam").onclick = () => startExam("pari");
    $("#psc-home").onclick = home;
    AC.renderSide();
    try { history.replaceState(null, "", "#piscine/guide"); } catch (e) { /* navigation indisponible */ }
  }

  function home() {
    cur = null; inGuide = false; stopTimer();
    const w = $("#work");
    if (!CAT) { w.innerHTML = `<div class="scroll"><div class="card">Chargement de la piscine…</div></div>`; return; }
    if (!EX.length) { w.innerHTML = `<div class="scroll"><div class="card"><h2>🏊 Piscine</h2><p class="muted">Aucun exercice n'est installé sur ce PC (dossier <code>ENOS_Academy/piscine_gb/data</code>).</p></div></div>`; return; }
    const t = CAT.tools || {};
    const bar = (label, list) => { const ok = list.filter((e) => level(e.id) >= 2).length, m = list.filter((e) => level(e.id) === 3).length; return `<div class="row" style="margin:6px 0"><span style="width:120px">${label}</span><div class="bar psc-bar" style="flex:1;width:auto"><i style="width:${list.length ? ok / list.length * 100 : 0}%"></i><b style="width:${list.length ? m / list.length * 100 : 0}%"></b></div><span class="muted" style="width:150px;text-align:right">${ok}/${list.length} réussis · ${m} ★</span></div>`; };
    const next = EX.find((e) => level(e.id) < 2), rev = EX.filter((e) => due(e.id));
    const last = ST.examLast;
    let h = `<div class="scroll">${pariCard()}<div class="card"><h2>🏊 Piscine C/Unix : objectif évaluation</h2>
      <p class="muted">${EX.length} exercices tirés de tes sujets. Chacun : l'énoncé, la méthode, un éditeur, la <b>moulinette</b> (compilation avec les drapeaux de l'école, tests, coding style, clang-format) et la correction expliquée. Un exercice est <b>maîtrisé ★</b> après <b>2 réussites sans aide et sans faute de style</b>.</p>
      ${bar("Checkpoints", EX.filter((e) => e.sec === "checkpoint"))}${bar("C", EX.filter((e) => e.sec === "c"))}${bar("Shell", EX.filter((e) => e.sec === "shell"))}
      <div class="row" style="margin-top:14px;flex-wrap:wrap">${next ? `<button class="btn pri" data-open="${esc(next.id)}">▶ Continuer : ${esc(next.title)}</button>` : `<b style="color:var(--ok)">🏆 Tout est réussi : vise les ★ !</b>`}
        <button class="btn" id="psc-rev" ${rev.length ? "" : "disabled"}>🔁 Révision du jour (${rev.length})</button><button class="btn" id="psc-exam">🎯 Examen blanc</button></div>
      ${!t.gcc ? `<p style="color:var(--bad)">⚠ gcc (MSYS2) est introuvable sur ce PC : la moulinette ne peut pas compiler.</p>` : ""}${t.gcc && !t.clang_format ? `<p style="color:var(--warn)">clang-format est introuvable : seule une partie du style est vérifiée.</p>` : ""}
      ${last ? `<p class="muted">Dernier examen blanc : ${last.ok}/${last.n} réussis en ${fmtT(last.sec)} (${esc(last.day)}).</p>` : ""}</div>
      <div class="card"><h3>📅 Le plan en 7 jours</h3><p class="muted">Chaque jour : fais les exercices du jour, puis la « Révision du jour » (ceux d'hier, refaits de zéro). Le dernier jour : checkpoints et examens blancs.</p>`;
    PLAN.forEach(([d, label, gs]) => {
      const list = EX.filter((e) => gs.some((g) => e.group.startsWith(g))), ok = list.filter((e) => level(e.id) >= 2).length, nx = list.find((e) => level(e.id) < 2), mins = list.reduce((a, e) => a + (e.minutes || 10), 0);
      h += `<div class="psc-day ${ok === list.length && list.length ? "done" : ""}"><b>${d}</b><span>${esc(label)}<br><span class="meta">${list.length} exercices · environ ${Math.round(mins / 60 * 10) / 10} h une fois acquis</span></span><div class="bar"><i style="width:${list.length ? ok / list.length * 100 : 0}%"></i></div><span class="meta">${ok}/${list.length}</span>${nx ? `<button class="btn sm" data-open="${esc(nx.id)}">Ouvrir</button>` : `<span style="color:var(--ok)">✓</span>`}</div>`;
    });
    h += `</div><div class="grid"><div class="card md"><h3>🧠 La méthode qui fait progresser vite</h3><ul><li><b>1.</b> Lis le sujet, puis l'onglet <b>Méthode</b> (2 minutes).</li><li><b>2.</b> Code <b>sans aide</b>, chrono lancé. Bloqué plus de 5 minutes : un indice.</li><li><b>3.</b> Lance la <b>moulinette</b> (Ctrl+Entrée) et corrige jusqu'au vert, style compris.</li><li><b>4.</b> Lis la <b>correction</b> même si tu as réussi : compare les idées.</li><li><b>5.</b> Le lendemain, refais-le <b>de zéro</b> depuis « Révision du jour ». Deux réussites propres = ★.</li></ul></div>
      <div class="card md"><h3>📏 Coding style : les fautes qui coûtent</h3><ul><li>Accolades seules sur leur ligne (Allman), indentation <b>4 espaces</b>, <b>80 colonnes</b>.</li><li><b>Aucun cast</b> explicite, pas de <code>goto</code>, pas de variable globale.</li><li>Une déclaration par ligne ; <code>int *p</code> (étoile collée au nom).</li><li>Fonction : <b>25 lignes</b> conseillées, 30 maximum, <b>4 arguments</b> au plus, <code>(void)</code> si aucun.</li><li>Pas de <code>typedef struct</code> ; garde d'en-tête <code>#endif /* ! FOO_H */</code>.</li><li>Pas d'espace en fin de ligne, pas deux lignes vides de suite, saut de ligne final.</li><li>Compile toujours avec <code>${esc(CAT.cflags || "")}</code>.</li></ul></div></div></div>`;
    w.innerHTML = h;
    $$("[data-open]", w).forEach((b) => (b.onclick = () => open(b.dataset.open)));
    $("#psc-rev").onclick = () => { filter = "rev"; AC.renderSide(); if (rev[0]) open(rev[0].id); };
    $("#psc-exam").onclick = () => startExam();
    if ($("#psc-g2")) $("#psc-g2").onclick = guide;
    if ($("#psc-pexam")) $("#psc-pexam").onclick = () => startExam("pari");
  }

  // ------------------------------------------------------------------ examen blanc
  function startExam(mode) {
    const pick = (list, n) => list.slice().sort(() => Math.random() - .5).slice(0, n);
    const pool = (sec) => { const a = EX.filter((e) => e.sec === sec), b = a.filter((e) => level(e.id) < 3); return b.length >= 3 ? b : a; };
    // examen du Pari : 4 exos C parmi les 10 principaux + 1 script shell du pack (comme la grille des vrais exams)
    const pc = () => PARI.ids.map(byId).filter((e) => e && e.sec === "c"), ps = () => pariIds().map(byId).filter((e) => e && e.sec === "shell");
    const ids = (mode === "pari" && PARI ? [...pick(pc(), 4), ...pick(ps(), 1)] : [...pick(pool("checkpoint"), 2), ...pick(pool("shell"), 1), ...pick(pool("c"), 2)]).map((e) => e.id);
    const mins = Math.max(45, Math.round(ids.reduce((a, id) => a + (byId(id).minutes || 10), 0) * 1.5 / 5) * 5);
    if (!confirm(`Examen blanc : ${ids.length} exercices tirés au sort, ${mins} minutes, sans indice, sans méthode, sans correction. On y va ?`)) return;
    ST.exam = { ids, t0: Date.now(), end: Date.now() + mins * 60000, res: {}, done: false }; save();
    AC.renderSide(); open(ids[0]);
  }
  function endExam() {
    const x = ST.exam; if (!x || x.done) return;
    x.done = true; const ok = x.ids.filter((id) => x.res[id]).length, sec = Math.round((Math.min(Date.now(), x.end) - x.t0) / 1000);
    ST.examLast = { ok, n: x.ids.length, sec, day: day() }; save();
    cur = null; AC.renderSide(); home();
    const c = document.createElement("div"); c.className = "card";
    c.innerHTML = `<h2>🎯 Examen blanc terminé : ${ok}/${x.ids.length}</h2><p class="muted">Temps : ${fmtT(sec)}.</p>${x.ids.map((id) => `<div class="test ${x.res[id] ? "ok" : "ko"}"><b>${x.res[id] ? "✓" : "✗"}</b><div>${esc(byId(id).title)} <button class="btn sm" data-open="${esc(id)}">Revoir avec la correction</button></div></div>`).join("")}`;
    $(".scroll").prepend(c); $$("[data-open]", c).forEach((b) => (b.onclick = () => open(b.dataset.open)));
    if (ok === x.ids.length) confetti();
  }
  function examClock() {
    clearInterval(examClock.t);
    const el = $("#psc-count"); if (!el || !inExam()) return;
    const up = () => { const left = Math.round((ST.exam.end - Date.now()) / 1000); if (left <= 0) { clearInterval(examClock.t); toast("⏱ Temps écoulé : examen terminé."); endExam(); return; } const e2 = $("#psc-count"); if (e2) e2.textContent = "Temps restant : " + fmtT(left); };
    up(); examClock.t = setInterval(up, 1000);
  }

  // ------------------------------------------------------------------ exercice
  function stopTimer() { clearInterval(tick); tick = 0; }
  const modeOf = (n) => (/\.(c|h)$/.test(n) ? "c" : /\.sh$/.test(n) ? "shell" : /\.(mk)$|^Makefile$/.test(n) ? "makefile" : "plaintext");
  const vis = (s) => (s === "" ? "∅ (rien)" : esc(s).replace(/[ \t]+$/gm, (m) => `<i class="ws">${"·".repeat(m.length)}</i>`).replace(/\n/g, '<i class="ws">⏎</i>\n'));

  async function open(id) {
    const ex = byId(id); if (!ex) return;
    cur = ex; inGuide = false; ST.open[ex.group] = true; stopTimer(); AC.disposeEditors(); models.forEach((m) => m.dispose()); models = [];
    const exam = inExam() && ST.exam.ids.includes(id);
    S = { ex, file: ex.submit[0], help: false, hints: 0, t0: Date.now(), tab: "sujet", last: null, exam, files: Object.assign({}, ex.starter, ls.get("acad.psc.code." + id, {})) };
    AC.renderSide();
    const tabs = exam ? [["sujet", "📄 Sujet"], ["res", "🧪 Moulinette"]] : [["sujet", "📄 Sujet"], ["methode", "🧭 Méthode"], ["res", "🧪 Moulinette"], ["corr", "✅ Correction"], ...(ex.quiz && ex.quiz.length ? [["quiz", "🎯 Quiz"]] : [])];
    const s = ST.ex[id];
    $("#work").innerHTML = `<div class="lesson"><div class="lhead"><h2>${esc(ex.title)} ${dots(ex.lv || 1)}<span class="psc-chrono" id="psc-t" title="Chrono de cette tentative">00:00</span></h2>
      <div class="tags"><span class="tag why">${esc(ex.group)}</span><span class="tag when">objectif : ${ex.minutes || 10} min</span><span class="tag">à rendre : ${ex.submit.map(esc).join(", ")}</span>${hdrTag(ex)}${s && s.best ? `<span class="tag">record : ${fmtT(s.best)}</span>` : ""}<span class="tag">${["jamais fait", "tenté", "réussi " + ((s && s.ok) || 0) + " fois", "maîtrisé ★"][level(id)]}</span></div></div>
      <div class="ex psc-ex" style="flex:1"><div class="edcol psc-ed"><div class="tabs psc-files">${ex.submit.map((f) => `<button data-file="${esc(f)}" class="${f === S.file ? "on" : ""}">${esc(f)}</button>`).join("")}</div><div class="psc-host"><div class="edhost" id="edh" style="inset:0"></div></div>
        <div class="ctl"><button class="btn pri" id="p-run" title="Ctrl+Entrée">▶ Moulinette</button>${exam ? "" : `<button class="btn" id="p-hint" title="Le dernier indice écrit la 1ʳᵉ étape du code">💡 Indice 0/${(ex.hints || []).length}</button>`}${ex.kind === "c" ? `<button class="btn" id="p-fmt" title="Reformate comme clang-format avec le style de l'école">🎨 clang-format</button>` : ""}<button class="btn" id="p-reset" title="Repartir du code de départ">↺ De zéro</button><span class="grow"></span>${ex.pdf && !exam ? `<button class="btn" id="p-pdf" title="Ouvrir le sujet officiel">📕 PDF</button>` : ""}</div></div>
      <div class="side2"><div class="tabs">${tabs.map(([k, n]) => `<button data-tab="${k}">${n}</button>`).join("")}</div><div class="panel psc-panel" id="psc-panel" style="flex:1"></div></div></div></div>`;
    const m = await AC.ensureMonaco(), ed = await mkEditor($("#edh"), "", ex.kind === "c" ? "c" : "shell", { minimap: { enabled: false } });
    if (cur !== ex) return;
    const first = ed.getModel();
    S.ed = ed; S.models = {};
    ex.submit.forEach((f) => { const mo = m.editor.createModel(S.files[f] || "", modeOf(f)); mo.setEOL(m.editor.EndOfLineSequence.LF); S.models[f] = mo; models.push(mo); mo.onDidChangeContent(() => { S.files[f] = mo.getValue(); ls.set("acad.psc.code." + id, S.files); }); });
    ed.setModel(S.models[S.file]); if (first) first.dispose();
    ed.updateOptions({ rulers: ex.kind === "c" ? [80] : [], insertSpaces: true, tabSize: 4, detectIndentation: false });
    ed.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.Enter, () => run());
    $$("[data-file]").forEach((b) => (b.onclick = () => { S.file = b.dataset.file; ed.setModel(S.models[S.file]); $$("[data-file]").forEach((x) => x.classList.toggle("on", x === b)); ed.focus(); }));
    $$("[data-tab]").forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
    $("#p-run").onclick = run;
    if ($("#p-hint")) $("#p-hint").onclick = () => { const N = (ex.hints || []).length; if (S.hints >= N) return; S.hints++; hintBtn(); S.help = true; tab("sujet"); const el = $("#psc-hints"); if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" }); };
    if ($("#p-fmt")) $("#p-fmt").onclick = format;
    $("#p-reset").onclick = () => { if (!confirm("Repartir du code de départ ? Ton code actuel sera effacé.")) return; ex.submit.forEach((f) => S.models[f].setValue(ex.starter[f] || "")); S.t0 = Date.now(); S.help = false; S.hints = 0; hintBtn(); tab("sujet"); };
    if ($("#p-pdf")) $("#p-pdf").onclick = async () => { try { const r = await api("/api/academy/piscine/pdf", { id }); if (!r.ok) toast(esc(r.error)); } catch (e) { toast("Impossible : " + esc(e.message)); } };
    tick = setInterval(() => { const el = $("#psc-t"); if (el) el.textContent = fmtT((Date.now() - S.t0) / 1000); else stopTimer(); }, 1000);
    tab("sujet");
    try { history.replaceState(null, "", "#piscine/" + id); } catch (e) { /* navigation indisponible */ }
  }

  function hintBtn() {
    const b = $("#p-hint"), N = (S.ex.hints || []).length; if (!b) return;
    b.textContent = S.hints >= N ? `💡 Indices : tout vu (${N}/${N})` : `💡 Indice ${S.hints}/${N}` + (S.hints === N - 1 ? " → 1ʳᵉ étape du code" : "");
    b.disabled = S.hints >= N;
  }

  // les .h : à écrire et rendre soi-même, ou fournis par l'école (jamais à rendre)
  function hdrTag(ex) {
    const h = ex.hdr; if (!h || ex.kind !== "c") return "";
    const mine = h.write.concat(h.copy), out = [];
    if (mine.length) out.push(`<span class="tag" style="background:#fde68a;color:#422006" title="Dans le File Tree du sujet, marqué (to submit). À l'exam personne ne te le donne : #ifndef / #define / #endif + tes prototypes (et les struct / #define que le sujet montre).${h.copy.length ? " Ici le code de départ le pré-remplit : à l'exam, tu l'écris." : ""}">📝 .h à coder et rendre toi-même : ${mine.map(esc).join(", ")}</span>`);
    if (h.given.length) out.push(`<span class="tag" title="L'école le fournit pour la correction : tu peux l'inclure, tu ne le rends pas.">📦 .h fourni, à ne pas rendre : ${h.given.map(esc).join(", ")}</span>`);
    if (!out.length) out.push(`<span class="tag" title="Aucun .h dans le File Tree : seulement le .c.">pas de .h à rendre</span>`);
    return out.join("");
  }

  function tab(k) {
    S.tab = k; $$("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === k));
    const p = $("#psc-panel"), ex = S.ex;
    if (k === "sujet") {
      const hs = (ex.hints || []).slice(0, S.hints);
      p.innerHTML = `<div class="md">${md(ex.brief)}</div>${hs.length ? `<div id="psc-hints">${hs.map((h, i) => `<div class="psc-hint md"><b>💡 Indice ${i + 1}/${ex.hints.length}</b><br>${md(h)}</div>`).join("")}</div>` : ""}`;
    } else if (k === "methode") p.innerHTML = `<div class="md">${md(ex.method)}</div>`;
    else if (k === "res") p.innerHTML = S.last ? resultHTML(S.last) : `<h4>Moulinette</h4><div class="muted">Clique sur <b>▶ Moulinette</b> (ou Ctrl+Entrée) : ${ex.kind === "c" ? "compilation avec <code>" + esc(CAT.cflags) + "</code>, puis " : ""}${ex.tests.length} tests, puis contrôle du style.</div><div class="md" style="margin-top:10px"><ul>${ex.tests.map((t) => `<li>${esc(t.name)}</li>`).join("")}</ul></div>`;
    else if (k === "corr") {
      const st = ST.ex[ex.id];
      if (!S.seen && !(st && st.ok)) { p.innerHTML = `<h4>Correction</h4><p class="muted">Tu n'as pas encore réussi cet exercice. Voir la correction maintenant compte comme une aide : la réussite ne comptera pas pour la ★.</p><button class="btn" id="p-see">Voir la correction quand même</button>`; $("#p-see").onclick = () => { S.seen = true; S.help = true; tab("corr"); }; return; }
      p.innerHTML = `<div class="md">${md(ex.explain)}</div>${ex.submit.map((f) => `<h4 style="margin-top:12px">${esc(f)}</h4><div class="pre">${esc(ex.solution[f] || "")}</div>`).join("")}<div class="md"><h3>Rappel de méthode</h3>${md(ex.method)}</div>`;
    } else if (k === "quiz") quiz(p, 0);
    if (k === "res") bindResult(p);
  }

  function quiz(p, n) {
    const qs = S.ex.quiz;
    if (n >= qs.length) { p.innerHTML = `<h4>Quiz</h4><p>Terminé. Refais l'exercice de zéro pour ancrer le réflexe.</p>`; return; }
    const q = qs[n];
    p.innerHTML = `<h4>Quiz ${n + 1}/${qs.length}</h4><div class="md">${md(q.q)}</div>${q.o.map((o, i) => `<button class="opt" data-i="${i}">${md(o)}</button>`).join("")}<div id="q-why" class="md" style="margin-top:8px"></div>`;
    $$(".opt", p).forEach((b) => (b.onclick = () => {
      if ($(".opt.good", p)) return; const ok = +b.dataset.i === q.a;
      b.classList.add(ok ? "good" : "bad"); $$(".opt", p)[q.a].classList.add("good");
      $("#q-why", p).innerHTML = md((ok ? "✅ **Exact.** " : "❌ **Pas tout à fait.** ") + (q.why || "")) + `<br><button class="btn pri sm" id="q-nx" style="margin-top:8px">Suivant →</button>`;
      $("#q-nx").onclick = () => quiz(p, n + 1);
    }));
  }

  async function format() {
    const files = {}; S.ex.submit.filter((f) => /\.(c|h)$/.test(f)).forEach((f) => (files[f] = S.models[f].getValue()));
    try {
      const r = await api("/api/academy/piscine/format", { files });
      if (!r.ok) return toast(esc(r.error || "clang-format indisponible"));
      let n = 0; Object.keys(r.files).forEach((f) => { if (r.files[f] !== files[f]) { n++; S.models[f].pushEditOperations([], [{ range: S.models[f].getFullModelRange(), text: r.files[f] }], () => null); } });
      toast(n ? `🎨 ${n} fichier(s) reformaté(s) : regarde ce qui a changé (Ctrl+Z pour annuler)` : "🎨 Déjà conforme à clang-format");
    } catch (e) { toast("Impossible : " + esc(e.message)); }
  }

  async function run() {
    const ex = S.ex, b = $("#p-run"); if (!b || b.disabled) return;
    b.disabled = true; S.last = null; tab("res");
    $("#psc-panel").innerHTML = `<h4>Moulinette</h4><div class="muted">${ex.kind === "c" ? "Compilation, tests" : "Tests"} et contrôle du style en cours…</div>`;
    const files = {}; ex.submit.forEach((f) => (files[f] = S.models[f].getValue()));
    let r;
    try { r = await api("/api/academy/piscine/judge", { id: ex.id, files }); } catch (e) { r = { error: "Serveur injoignable : " + e.message }; }
    if (cur !== ex) return;
    b.disabled = false;
    if (r.error) { $("#psc-panel").innerHTML = `<h4>Moulinette</h4><div class="grade ko">${esc(r.error)}</div>`; return; }
    S.last = r; markers(r);
    const s = stat(ex.id), sec = Math.round((Date.now() - S.t0) / 1000), before = level(ex.id);
    s.tries++; s.last = day();
    if (r.ok) {
      const clean = r.style_ok && !S.help;
      s.ok++; if (clean) s.clean++;
      if (!s.best || sec < s.best) s.best = sec;
      if (S.exam) ST.exam.res[ex.id] = true;
      r.note = clean ? (s.clean >= 2 ? "★ Maîtrisé : deux réussites sans aide et sans faute de style." : "Réussite propre. Refais-le de zéro un autre jour pour décrocher la ★.") : !r.style_ok ? "Les tests passent, mais le style coûterait des points : corrige-le pour que la réussite compte." : "Réussi avec de l'aide : refais-le de zéro sans indice ni correction pour qu'il compte.";
      if (before < 2) addXP(15 + (ex.lv || 1) * 5, "exercice de piscine réussi"); else if (level(ex.id) === 3 && before < 3) addXP(20, "exercice maîtrisé");
      confetti(); S.seen = true;
    }
    save(); AC.renderSide(); tab("res");
    if (r.ok && S.exam && ST.exam.ids.every((i) => ST.exam.res[i])) endExam();
  }

  function markers(r) {
    const m = window.monaco, by = {};
    const push = (f, line, msg, sev) => { (by[f] = by[f] || []).push({ startLineNumber: line, endLineNumber: line, startColumn: 1, endColumn: 200, message: msg, severity: sev }); };
    (r.style || []).forEach((v) => push(v.file, v.line, `[${v.rule}] ${v.msg.replace(/`/g, "")}`, v.lv === "err" ? m.MarkerSeverity.Warning : m.MarkerSeverity.Info));
    String(r.compile_error || "").split("\n").forEach((l) => { const x = l.match(/^([\w.\-]+):(\d+):\d+: (?:fatal )?error: (.*)$/); if (x) push(x[1], +x[2], x[3], m.MarkerSeverity.Error); });
    Object.keys(S.models).forEach((f) => m.editor.setModelMarkers(S.models[f], "piscine", by[f] || []));
  }

  function resultHTML(r) {
    const ex = S.ex, errs = (r.style || []).filter((v) => v.lv === "err").length;
    let h = `<h4>Moulinette</h4>`;
    if (r.compile_error) h += `<div class="grade ko">✗ Ça ne compile pas</div><div class="muted">Compilé avec <code>${esc(CAT.cflags)}</code> : chaque avertissement est une erreur. Lis la <b>première</b> erreur, corrige, relance.</div><div class="pre psc-err">${esc(r.compile_error)}</div>`;
    else h += `<div class="grade ${r.ok && r.style_ok ? "ok" : "ko"}">${r.ok ? "🎉" : "✗"} Tests : ${r.passed}/${r.total} · Style : ${errs ? errs + " faute" + (errs > 1 ? "s" : "") : "OK"}</div>${r.note ? `<p class="psc-note">${esc(r.note)}</p>` : ""}`;
    (r.tests || []).forEach((t) => {
      h += `<div class="test ${t.ok ? "ok" : "ko"}"><b>${t.ok ? "✓" : "✗"}</b><div style="min-width:0;flex:1"><b>${esc(t.name)}</b><br><code>$ ${esc(t.cmd.length > 160 ? t.cmd.slice(0, 160) + "…" : t.cmd)}</code>${t.stdin ? `<br><span class="muted">entrée : </span><code>${esc(t.stdin.replace(/\n/g, "⏎"))}</code>` : ""}`;
      if (!t.ok) {
        if (t.timeout) h += `<div class="psc-why">⏱ Délai dépassé : boucle infinie, ou lecture de l'entrée qui ne s'arrête jamais ?</div>`;
        else if (t.near) h += `<div class="psc-why">⚠ Presque : seuls les blancs diffèrent (espace en fin de ligne, saut de ligne en trop ou manquant). La moulinette compare au caractère près.</div>`;
        h += `<div class="psc-diff"><div><span class="muted">attendu${t.exp_code ? " (code " + t.exp_code + ")" : ""}</span><pre>${vis(t.exp_out)}</pre></div><div><span class="muted">obtenu${t.code !== t.exp_code ? " (code " + t.code + ")" : ""}</span><pre>${vis(t.out)}</pre></div></div>`;
        if (t.code !== t.exp_code && !t.timeout) h += `<div class="psc-why">Code de retour ${t.code}, attendu ${t.exp_code}${t.code === 139 || t.code === 134 ? " : plantage (segfault / abort), accès mémoire invalide ?" : ""}.</div>`;
        if (!t.show_err && t.err && t.err.trim()) h += `<pre class="psc-stderr">stderr : ${esc(t.err.trim().slice(0, 600))}</pre>`;
      }
      // tests « show_err » (exercices gdb) : la sortie d'erreur est le résultat à lire, on la montre toujours
      if (t.show_err && t.err && t.err.trim()) h += `<pre class="psc-stderr">stderr : ${esc(t.err.trim().slice(0, 2500))}</pre>`;
      h += `</div></div>`;
    });
    if (!r.compile_error || (r.style || []).length) {
      h += `<h4 style="margin-top:14px">Style ${ex.kind === "c" ? "(coding style + clang-format)" : "(shell)"}</h4>`;
      h += (r.style || []).length ? r.style.map((v) => `<div class="test ${v.lv === "err" ? "ko" : "warn"} psc-style" data-f="${esc(v.file)}" data-l="${v.line}"><b>${v.lv === "err" ? "✗" : "!"}</b><div><code>${esc(v.file)}:${v.line}</code> <span class="tag">${esc(v.rule)}</span><br>${md(v.msg)}</div></div>`).join("") : `<div class="test ok"><b>✓</b><div>Aucune faute de style détectée.</div></div>`;
    }
    if (r.warnings && r.warnings.trim()) h += `<pre class="psc-stderr">${esc(r.warnings.trim().slice(0, 1500))}</pre>`;
    return h;
  }
  function bindResult(p) {
    $$(".psc-style", p).forEach((d) => (d.onclick = () => { const f = d.dataset.f, b = $$("[data-file]").find((x) => x.dataset.file === f); if (b) b.click(); S.ed.revealLineInCenter(+d.dataset.l); S.ed.setPosition({ lineNumber: +d.dataset.l, column: 1 }); S.ed.focus(); }));
  }

  // ------------------------------------------------------------------ branchement dans la Code Academy
  window.PISCINE = { side, work: () => (cur ? open(cur.id) : inGuide ? guide() : home()), home };
  (async () => {
    try { CAT = await api("/api/academy/piscine"); } catch (e) { CAT = null; return; }
    EX = CAT.exercises || [];
    PARI = CAT.pari && Array.isArray(CAT.pari.ids) ? CAT.pari : null;
    if (!EX.length) return;
    $("#nav-psc").hidden = false;
    const h = location.hash.slice(1).split("/");
    if (h[0] === "piscine") { AC.setView("piscine"); if (h[1] === "guide" && PARI) guide(); else if (h[1] && byId(h[1])) open(h[1]); } else if (AC.view() === "piscine") { AC.renderSide(); home(); }
  })();
})();
