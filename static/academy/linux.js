"use strict";
// Terminal Linux d'entraînement de la Code Academy (PC) : une « VM » simulée, ouverte dans une fenêtre par-dessus l'Academy.
// Les fichiers et la navigation (ls, cd, mkdir, nano…) sont gérés ici, dans un dossier personnel gardé dans le navigateur.
// Tout ce qui compile ou lance un programme (gcc, make, gdb, ./prog, tubes |) part vers nasko_piscine.term_run : vrai gcc
// (MSYS2), dans le dossier de travail de la Piscine, puis l'état du dossier revient ici. ETO guide l'élève par missions
// et traduit chaque erreur de compilation en français.
(() => {
  const AC = window.ACADEMY;
  if (!AC || AC.MOBILE) return;
  const { $, $$, esc, md, api, toast, ls } = AC;
  const USER = "eleve", HOST = "enos-vm", HOMEP = ["home", USER], KEY = "acad.linux";

  // ------------------------------------------------------------------ système de fichiers
  const fresh = () => ({ d: 1, c: {
    "LISEZMOI.txt": { t: "Bienvenue dans ta machine Linux d'entraînement !\n\nIci, pas d'éditeur qui corrige à ta place : tu écris avec nano,\ntu compiles avec gcc, et tu lis les erreurs toi-même.\nETO, à droite, t'explique chaque message.\n\nRien ne peut casser : le bouton « Réinitialiser » remet tout à zéro.\n" },
    ".bashrc": { t: "# Fichier caché : son nom commence par un point.\n# Seul « ls -a » le montre.\nalias ll='ls -l'\n" },
  } });
  const ST = Object.assign({ home: fresh(), cwd: [...HOMEP], old: null, hist: [], m: 0, done: {}, flag: {}, last: 0 }, ls.get(KEY, {}));
  const save = () => ls.set(KEY, { home: ST.home, cwd: ST.cwd, old: ST.old, hist: ST.hist.slice(-300), m: ST.m, done: ST.done, flag: ST.flag, last: ST.last });
  const roDir = (c) => ({ d: 1, ro: 1, c: c || {} });
  const roBin = (size) => ({ b: 1, x: 1, ro: 1, size });
  const hdr = (t) => ({ t: `/* En-tête système (lecture seule) : ${t} */\n`, ro: 1 });
  function root() {
    return roDir({
      bin: roDir({ bash: roBin(1396520), cat: roBin(35280), ls: roBin(142312), mkdir: roBin(68840), nano: roBin(277528), rm: roBin(72056) }),
      etc: roDir({ hostname: { t: HOST + "\n", ro: 1 } }),
      home: roDir({ [USER]: ST.home }),
      tmp: roDir(),
      usr: roDir({ bin: roDir({ gcc: roBin(1096600), make: roBin(254296), gdb: roBin(9782544) }), include: roDir({ "stdio.h": hdr("printf, puts, putchar, fopen, getline…"), "stdlib.h": hdr("malloc, free, calloc, exit, atoi…"), "string.h": hdr("strlen, strcmp, strcpy, memcpy…"), "unistd.h": hdr("write, read, close, fork…") }) }),
    });
  }
  function norm(p, base) {
    p = String(p);
    let parts = p.startsWith("/") ? [] : p === "~" || p.startsWith("~/") ? [...HOMEP] : [...(base || ST.cwd)];
    (p.startsWith("~") ? p.slice(1) : p).split("/").forEach((x) => { if (!x || x === ".") return; if (x === "..") parts.pop(); else parts.push(x); });
    return parts;
  }
  const node = (parts) => { let n = root(); for (const x of parts) { if (!n || !n.d) return null; n = n.c[x]; } return n || null; };
  const inHome = (parts) => parts.length >= 2 && parts[0] === "home" && parts[1] === USER;
  const disp = (parts) => (inHome(parts) ? "~" + (parts.length > 2 ? "/" + parts.slice(2).join("/") : "") : "/" + parts.join("/"));
  const abs = (parts) => "/" + parts.join("/");
  const rel = (parts) => parts.slice(2).join("/");
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const bytes = (s) => new TextEncoder().encode(s).length;
  // création / écriture : uniquement dans le dossier personnel
  function canWrite(parts) { return inHome(parts) && parts.length > 2; }
  function put(parts, n) { const p = node(parts.slice(0, -1)); if (!p || !p.d || p.ro && !same(parts.slice(0, -1), HOMEP)) return false; p.c[parts[parts.length - 1]] = n; return true; }
  function drop(parts) { const p = node(parts.slice(0, -1)); if (p && p.c) delete p.c[parts[parts.length - 1]]; }
  // état envoyé au serveur / reçu du serveur
  function flat() {
    const files = {}, dirs = [], bins = [];
    const walk = (n, pre) => Object.keys(n.c).forEach((k) => { const x = n.c[k], p = pre + k; if (x.d) { dirs.push(p); walk(x, p + "/"); } else if (x.b) bins.push(p); else files[p] = x.t; });
    walk(ST.home, "");
    return { files, dirs, bins };
  }
  function absorb(r) {
    const old = ST.home;
    const find = (p) => { let n = old; for (const x of p.split("/")) { n = n && n.c && n.c[x]; } return n; };
    const h = { d: 1, c: {} };
    const mk = (p) => { let n = h; p.split("/").forEach((x) => { n = n.c[x] || (n.c[x] = { d: 1, c: {} }); }); return n; };
    (r.dirs || []).forEach(mk);
    const place = (p, v) => { const i = p.lastIndexOf("/"), dir = i < 0 ? h : mk(p.slice(0, i)); dir.c[p.slice(i + 1)] = v; };
    Object.keys(r.files || {}).forEach((p) => { const o = find(p); place(p, { t: r.files[p], ...(o && o.x ? { x: 1 } : {}) }); });
    Object.keys(r.bins || {}).forEach((p) => { const b = r.bins[p]; place(p, { b: 1, size: b.size, ...(b.exe ? { x: 1 } : {}) }); });
    ST.home = h;
    if (!node(ST.cwd)) ST.cwd = [...HOMEP];
  }

  // ------------------------------------------------------------------ fenêtre
  let W = null, OUT = null, IN = null, busy = false, hi = -1, draft = "", editor = null;
  const prompt = () => `<span class="lx-u">${USER}@${HOST}</span>:<span class="lx-p">${esc(disp(ST.cwd))}</span>$ `;
  function print(html, cls) { const d = document.createElement("div"); d.className = "lx-o " + (cls || ""); d.innerHTML = html; OUT.insertBefore(d, $("#lx-line")); }
  const printT = (t, cls) => { if (t) print(esc(t.replace(/\n$/, "")), cls); };
  function scroll() { const s = $("#lx-term"); s.scrollTop = s.scrollHeight; }
  function refreshPrompt() { $("#lx-pr").innerHTML = prompt(); $("#lx-title").textContent = `${USER}@${HOST}: ${disp(ST.cwd)}`; }

  function openVM() {
    if (W) { W.hidden = false; IN.focus(); return; }
    W = document.createElement("div"); W.id = "lx"; W.innerHTML = `
      <div class="lx-win">
        <div class="lx-bar"><span class="lx-dots"><i></i><i></i><i></i></span><b id="lx-title"></b><span class="lx-sub">VM d'entraînement · Linux simulé, vrai gcc</span><button id="lx-x" title="Fermer la VM (tout est gardé)">✕</button></div>
        <div class="lx-body">
          <div class="lx-left"><div id="lx-term" class="lx-term"><div id="lx-out"><div id="lx-line" class="lx-o"><span id="lx-pr"></span><input id="lx-in" spellcheck="false" autocomplete="off" autocapitalize="off"></div></div></div><div id="lx-nano" hidden></div></div>
          <aside class="lx-bot" id="lx-bot"></aside>
        </div>
      </div>`;
    document.body.appendChild(W);
    OUT = $("#lx-out"); IN = $("#lx-in");
    $("#lx-x").onclick = closeVM;
    $("#lx-term").onclick = (e) => { const a = e.target.closest("[data-at]"); if (a) { nano(norm(a.dataset.at), +a.dataset.l || 1); return; } if (!window.getSelection().toString()) IN.focus(); };
    IN.onkeydown = keys;
    refreshPrompt();
    print(`<span class="lx-dim">Linux ${HOST} 6.8.0-enos x86_64 · tape <b>help</b> pour la liste des commandes · ETO te guide à droite →</span>`);
    bot(); IN.focus();
  }
  function closeVM() { if (editor) return toast("Quitte d'abord nano : Ctrl+X"); W.hidden = true; save(); }

  // ------------------------------------------------------------------ clavier
  function keys(e) {
    if (busy) { e.preventDefault(); return; }
    const k = e.key, c = e.ctrlKey && !e.altKey;
    if (k === "Enter") { e.preventDefault(); const v = IN.value; IN.value = ""; hi = -1; run(v); return; }
    if (k === "ArrowUp" || k === "ArrowDown") {
      e.preventDefault(); if (!ST.hist.length) return;
      if (hi === -1) { draft = IN.value; hi = ST.hist.length; }
      hi = Math.max(0, Math.min(ST.hist.length, hi + (k === "ArrowUp" ? -1 : 1)));
      IN.value = hi === ST.hist.length ? draft : ST.hist[hi]; setTimeout(() => IN.setSelectionRange(IN.value.length, IN.value.length)); return;
    }
    if (k === "Tab") { e.preventDefault(); complete(); return; }
    if (c && (k === "l" || k === "L")) { e.preventDefault(); clear(); return; }
    if (c && (k === "c" || k === "C") && !IN.value.slice(IN.selectionStart, IN.selectionEnd)) { e.preventDefault(); print(prompt() + esc(IN.value) + "^C"); IN.value = ""; scroll(); return; }
    if (c && (k === "u" || k === "U")) { e.preventDefault(); IN.value = IN.value.slice(IN.selectionStart); IN.setSelectionRange(0, 0); return; }
    if (c && (k === "a" || k === "A")) { e.preventDefault(); IN.setSelectionRange(0, 0); return; }
    if (c && (k === "e" || k === "E")) { e.preventDefault(); IN.setSelectionRange(IN.value.length, IN.value.length); }
  }
  function clear() { $$(".lx-o", OUT).forEach((d) => { if (d.id !== "lx-line") d.remove(); }); }
  const CMDS = ["cat", "cd", "chmod", "clear", "cp", "date", "echo", "exit", "gcc", "gdb", "grep", "head", "help", "history", "hostname", "ll", "ls", "make", "man", "mkdir", "mv", "nano", "pwd", "rm", "rmdir", "tail", "touch", "tree", "uname", "wc", "whoami"];
  function complete() {
    const v = IN.value.slice(0, IN.selectionStart), after = IN.value.slice(IN.selectionStart);
    const m = v.match(/(\S*)$/), word = m[1], first = !v.slice(0, v.length - word.length).trim();
    let opts;
    if (first && !word.includes("/")) opts = CMDS.filter((x) => x.startsWith(word)).map((x) => x + " ");
    else {
      const i = word.lastIndexOf("/"), dirPart = i >= 0 ? word.slice(0, i + 1) : "", base = word.slice(i + 1);
      const d = node(norm(dirPart || "."));
      if (!d || !d.d) return;
      opts = Object.keys(d.c).filter((x) => x.startsWith(base) && (base.startsWith(".") || !x.startsWith("."))).sort().map((x) => dirPart + x + (d.c[x].d ? "/" : " "));
    }
    if (!opts.length) return;
    let pre = opts[0];
    opts.forEach((o) => { while (!o.startsWith(pre)) pre = pre.slice(0, -1); });
    if (opts.length > 1 && pre.length <= word.length) { print(prompt() + esc(IN.value)); print(opts.map((o) => esc(o.trim().split("/").filter(Boolean).pop() + (o.endsWith("/") ? "/" : ""))).join("   ")); scroll(); return; }
    const nv = v.slice(0, v.length - word.length) + pre;
    IN.value = nv + after; IN.setSelectionRange(nv.length, nv.length);
  }

  // ------------------------------------------------------------------ analyse de la ligne
  // découpe au niveau supérieur (hors guillemets) : ; && ||
  function splitTop(line) {
    const segs = []; let cur = "", q = null, op = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { cur += ch; if (ch === q) q = null; else if (ch === "\\" && q === '"') cur += line[++i] || ""; continue; }
      if (ch === "'" || ch === '"') { q = ch; cur += ch; continue; }
      if (ch === "\\") { cur += ch + (line[++i] || ""); continue; }
      const two = line.slice(i, i + 2);
      if (two === "&&" || two === "||" || ch === ";") { segs.push({ raw: cur.trim(), op }); op = ch === ";" ? ";" : two; cur = ""; if (ch !== ";") i++; continue; }
      cur += ch;
    }
    if (q) return null;
    segs.push({ raw: cur.trim(), op });
    return segs.filter((s) => s.raw);
  }
  const hasTop = (raw, chars) => { let q = null; for (let i = 0; i < raw.length; i++) { const ch = raw[i]; if (q) { if (ch === q) q = null; continue; } if (ch === "'" || ch === '"') { q = ch; continue; } if (ch === "\\") { i++; continue; } if (chars.includes(ch)) return true; } return false; };
  function expand(raw) {
    const v = { "?": String(ST.last), HOME: abs(HOMEP), USER, PWD: abs(ST.cwd) };
    let out = "", q = null;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === "'" && q !== '"') { q = q === "'" ? null : "'"; out += ch; continue; }
      if (ch === '"' && q !== "'") { q = q === '"' ? null : '"'; out += ch; continue; }
      if (ch === "$" && q !== "'") { const m = raw.slice(i + 1).match(/^(\?|\{?(HOME|USER|PWD)\}?)/); if (m) { out += v[m[2] || "?"]; i += m[0].length; continue; } }
      out += ch;
    }
    return out;
  }
  function words(raw) {
    const out = []; let cur = "", has = false, q = null;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (q) { if (ch === q) q = null; else if (ch === "\\" && q === '"' && '"\\$'.includes(raw[i + 1] || "")) cur += raw[++i]; else cur += ch; continue; }
      if (ch === "'" || ch === '"') { q = ch; has = true; continue; }
      if (ch === "\\") { cur += raw[++i] || ""; has = true; continue; }
      if (/\s/.test(ch)) { if (has || cur) out.push(cur); cur = ""; has = false; continue; }
      if (ch === ">") { if (has || cur) out.push(cur); cur = ""; has = false; if (raw[i + 1] === ">") { out.push(">>"); i++; } else out.push(">"); continue; }
      cur += ch;
    }
    if (has || cur) out.push(cur);
    return out;
  }
  const BACK = ["gcc", "cc", "make", "gdb", "clang-format", "sh", "bash", "valgrind", "objdump", "nm"];

  async function run(line) {
    print(prompt() + esc(line));
    const t = line.trim();
    if (t && ST.hist[ST.hist.length - 1] !== t) ST.hist.push(t);
    if (!t) { scroll(); return; }
    const segs = splitTop(t);
    if (!segs) { printT("bash: erreur de syntaxe : guillemet non fermé", "lx-err"); ST.last = 2; scroll(); return; }
    let code = 0;
    for (const s of segs) {
      if ((s.op === "&&" && code !== 0) || (s.op === "||" && code === 0)) continue;
      code = await segment(expand(s.raw));
      ST.last = code;
      if (!W || W.hidden) break;
    }
    save(); refreshPrompt(); scroll();
  }

  async function segment(raw) {
    const argv = words(raw), w0 = argv[0] || "";
    const isExecPath = /^(\.{0,2}\/|~\/)/.test(w0) && !hasTop(raw, "|");
    // exécution d'un programme : vérifier comme bash (existe ? exécutable ?)
    if (isExecPath && !hasTop(raw, "|<")) {
      const n = node(norm(w0));
      if (!n) return fail(`bash: ${w0}: No such file or directory`, 127, { argv, raw });
      if (n.d) return fail(`bash: ${w0}: Is a directory`, 126, { argv, raw });
      if (!n.x) return fail(`bash: ${w0}: Permission denied`, 126, { argv, raw });
    }
    if (BACK.includes(w0) || /^(\.{0,2}\/|~\/)/.test(w0) || hasTop(raw, "|<")) return backend(raw, argv);
    const f = BUILTIN[w0 === "ll" ? "ls" : w0];
    if (!f) {
      const near = CMDS.find((c) => lev(c, w0) === 1);
      return fail(`${w0}: command not found`, 127, { argv, raw, hint: near ? `Tu voulais peut-être dire « ${near} » ?` : "" });
    }
    // redirection > / >> pour les commandes internes
    let target = null, append = false;
    const ix = argv.findIndex((a) => a === ">" || a === ">>");
    let args = argv.slice(1);
    if (ix >= 0) { target = argv[ix + 1]; append = argv[ix] === ">>"; args = argv.slice(1, ix).concat(argv.slice(ix + 2)); if (!target) return fail("bash: erreur de syntaxe près du symbole inattendu « newline »", 2, { argv, raw }); }
    if (w0 === "ll") args.unshift("-l");
    const r = (await f(args)) || {};
    let code = r.code || 0;
    if (target) {
      const p = norm(target), n = node(p);
      if (n && n.d) { printT(`bash: ${target}: Is a directory`, "lx-err"); code = 1; }
      else if (!canWrite(p)) { printT(`bash: ${target}: Permission denied`, "lx-err"); code = 1; }
      else if (!node(p.slice(0, -1))) { printT(`bash: ${target}: No such file or directory`, "lx-err"); code = 1; }
      else put(p, { t: (append && n && !n.b ? n.t : "") + (r.out || ""), ...(n && n.x ? { x: 1 } : {}) });
      if (r.err) printT(r.err, "lx-err");
    } else { if (r.html) print(r.html); else printT(r.out); if (r.err) printT(r.err, "lx-err"); }
    after({ kind: "js", argv: [w0, ...args], raw, code, out: r.out || "", err: r.err || "" });
    return code;
  }
  function fail(msg, code, ev) { printT(msg, "lx-err"); after({ kind: "js", code, out: "", err: msg, ...ev }); return code; }
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }

  async function backend(raw, argv) {
    if (!inHome(ST.cwd)) return fail("Ici (hors de ton dossier personnel), tu n'as pas le droit d'écrire : fais « cd ~ » avant de compiler.", 1, { argv, raw });
    busy = true; IN.disabled = true; $("#lx-pr").innerHTML = `<span class="lx-dim">⏳ ${esc(argv[0] || "")} en cours…</span>`;
    let r;
    try { r = await api("/api/academy/linux/run", { ...flat(), cwd: rel(ST.cwd), cmd: raw }); } catch (e) { r = { error: e.message }; }
    busy = false; IN.disabled = false; IN.focus();
    if (r.error) { printT("La VM n'arrive pas à joindre ENOS : " + r.error, "lx-err"); return 1; }
    absorb(r);
    if (r.out) printT(r.out);
    if (r.err) print(fmtErr(r.err), "lx-err2");
    if (r.timeout) printT("⏱ Arrêté au bout de 20 s : boucle infinie, ou programme qui attend une saisie (ici, le clavier n'est pas relié au programme : utilise « echo texte | ./prog »).", "lx-err");
    const code = r.timeout ? 124 : r.code;
    after({ kind: "run", argv, raw, code, out: r.out || "", err: r.err || "", timeout: r.timeout });
    return code;
  }
  // couleurs des messages de gcc ; « fichier:ligne:colonne » cliquable (ouvre nano à la bonne ligne)
  function fmtErr(t) {
    return t.replace(/\n$/, "").split("\n").map((l) => {
      const m = l.match(/^([^\s:]+\.(?:c|h)):(\d+):(?:(\d+):)? (fatal error|error|warning|note):(.*)$/);
      if (m) { const base = norm(m[1]), cls = m[4] === "note" ? "lx-note" : m[4] === "warning" ? "lx-warn" : "lx-bad"; return `<a class="lx-loc" data-at="${esc(abs(base))}" data-l="${m[2]}" title="Ouvrir dans nano à la ligne ${m[2]}">${esc(m[1])}:${m[2]}${m[3] ? ":" + m[3] : ""}:</a> <span class="${cls}">${esc(m[4])}:</span>${esc(m[5])}`; }
      if (/^\s*\d* \|/.test(l) || /^\s+\|/.test(l)) return `<span class="lx-gut">${esc(l)}</span>`;
      if (/undefined reference|ld returned|multiple definition|\*\*\*|Segmentation fault|core dumped|No such file/.test(l)) return `<span class="lx-bad">${esc(l)}</span>`;
      return esc(l);
    }).join("\n");
  }

  // ------------------------------------------------------------------ commandes internes
  const DATE = () => new Date().toLocaleDateString("fr-FR", { month: "short", day: "2-digit" }) + " " + new Date().toTimeString().slice(0, 5);
  function flags(args) { const f = new Set(), rest = []; args.forEach((a) => { if (/^-[a-zA-Z]+$/.test(a)) a.slice(1).split("").forEach((c) => f.add(c)); else rest.push(a); }); return { f, rest }; }
  const nameHTML = (k, n) => (n.d ? `<span class="lx-dir">${esc(k)}</span>` : n.x ? `<span class="lx-exe">${esc(k)}</span>` : esc(k));
  const size = (n) => (n.d ? 4096 : n.b ? n.size || 0 : bytes(n.t || ""));
  const mode = (n) => (n.d ? "drwxr-xr-x" : n.x ? "-rwxr-xr-x" : "-rw-r--r--");
  const BUILTIN = {
    help: () => ({ out: `Commandes de cette VM :
  pwd                 où suis-je ?
  ls [-l] [-a] [dos]  lister (ll = ls -l)
  cd [dossier]        changer de dossier (cd .. remonte, cd ~ ou cd seul = maison, cd - = précédent)
  mkdir [-p] nom      créer un dossier          rmdir nom   supprimer un dossier vide
  touch f · cat [-e] f · head/tail [-n N] f · wc [-l] f · grep motif f · tree
  cp src dst · mv src dst · rm [-r] [-f] f  (pas de corbeille : rm est définitif !)
  chmod +x f          rendre exécutable        echo texte [> f | >> f]
  nano [+ligne] f     éditer (Ctrl+O enregistrer, Ctrl+X quitter)
  gcc · make · gdb · ./programme · cmd | cat -e      (vraie compilation)
  history · clear (Ctrl+L) · man cmd · exit
Raccourcis : Tab complète les noms, ↑ / ↓ rappellent les commandes, Ctrl+C annule la ligne.` }),
    pwd: () => ({ out: abs(ST.cwd) + "\n" }),
    whoami: () => ({ out: USER + "\n" }),
    hostname: () => ({ out: HOST + "\n" }),
    uname: (a) => ({ out: a.includes("-a") ? `Linux ${HOST} 6.8.0-enos #1 SMP x86_64 GNU/Linux\n` : "Linux\n" }),
    date: () => ({ out: new Date().toString() + "\n" }),
    clear: () => { clear(); return {}; },
    exit: () => { setTimeout(closeVM); return { out: "logout\n" }; },
    sudo: () => ({ err: `${USER} n'est pas dans le fichier sudoers. Cet incident sera signalé.`, code: 1 }),
    history: () => ({ out: ST.hist.map((h, i) => String(i + 1).padStart(5) + "  " + h).join("\n") + "\n" }),
    cd: (a) => {
      const t = a[0] === undefined ? "~" : a[0] === "-" ? (ST.old ? abs(ST.old) : null) : a[0];
      if (t === null) return { err: "bash: cd: OLDPWD not set", code: 1 };
      const p = norm(t), n = node(p);
      if (!n) return { err: `bash: cd: ${a[0]}: No such file or directory`, code: 1 };
      if (!n.d) return { err: `bash: cd: ${a[0]}: Not a directory`, code: 1 };
      ST.old = ST.cwd; ST.cwd = p; if (!p.length) ST.flag.root = 1;
      return a[0] === "-" ? { out: abs(p) + "\n" } : {};
    },
    ls: (args) => {
      const { f, rest } = flags(args), targets = rest.length ? rest : ["."];
      let html = "", err = "", code = 0;
      const files = targets.filter((t) => { const n = node(norm(t)); if (!n) { err += `ls: cannot access '${t}': No such file or directory\n`; code = 2; return false; } return true; });
      const row = (k, n) => (f.has("l") ? `${mode(n)} ${n.d ? 2 : 1} ${USER} ${USER} ${String(size(n)).padStart(6)} ${DATE()} ${nameHTML(k, n)}` : nameHTML(k, n));
      const list = (n) => { let ks = Object.keys(n.c).sort((x, y) => x.replace(/^\./, "").localeCompare(y.replace(/^\./, ""))); if (!f.has("a")) ks = ks.filter((k) => !k.startsWith(".")); const items = (f.has("a") ? [[".", n], ["..", { d: 1 }]] : []).concat(ks.map((k) => [k, n.c[k]])); return f.has("l") ? (items.length ? `total ${items.length * 4}\n` : "total 0\n") + items.map(([k, x]) => row(k, x)).join("\n") : items.map(([k, x]) => row(k, x)).join("  "); };
      files.forEach((t, i) => { const n = node(norm(t)); if (!n.d) { html += row(t, n) + "\n"; return; } if (files.length > 1) html += `${i ? "\n" : ""}${esc(t)}:\n`; html += list(n) + "\n"; });
      return { html: html.replace(/\n$/, "") || null, out: html.replace(/<[^>]+>/g, ""), err: err.replace(/\n$/, ""), code };
    },
    mkdir: (args) => {
      const { f, rest } = flags(args); if (!rest.length) return { err: "mkdir: missing operand", code: 1 };
      let err = "", code = 0;
      rest.forEach((t) => {
        const p = norm(t);
        if (f.has("p")) { for (let i = 1; i <= p.length; i++) { const q = p.slice(0, i), n = node(q); if (n) { if (!n.d) { err += `mkdir: cannot create directory '${t}': Not a directory\n`; code = 1; return; } continue; } if (!canWrite(q)) { err += `mkdir: cannot create directory '${t}': Permission denied\n`; code = 1; return; } put(q, { d: 1, c: {} }); } return; }
        if (node(p)) { err += `mkdir: cannot create directory '${t}': File exists\n`; code = 1; return; }
        if (!canWrite(p)) { err += `mkdir: cannot create directory '${t}': Permission denied\n`; code = 1; return; }
        if (!node(p.slice(0, -1))) { err += `mkdir: cannot create directory '${t}': No such file or directory\n`; code = 1; return; }
        put(p, { d: 1, c: {} });
      });
      return { err: err.replace(/\n$/, ""), code };
    },
    rmdir: (args) => {
      let err = "", code = 0;
      args.forEach((t) => { const p = norm(t), n = node(p); if (!n) { err += `rmdir: failed to remove '${t}': No such file or directory\n`; code = 1; } else if (!n.d) { err += `rmdir: failed to remove '${t}': Not a directory\n`; code = 1; } else if (Object.keys(n.c).length) { err += `rmdir: failed to remove '${t}': Directory not empty\n`; code = 1; } else if (!canWrite(p)) { err += `rmdir: failed to remove '${t}': Permission denied\n`; code = 1; } else drop(p); });
      return { err: err.replace(/\n$/, ""), code };
    },
    touch: (args) => {
      if (!args.length) return { err: "touch: missing file operand", code: 1 };
      let err = "", code = 0;
      args.forEach((t) => { const p = norm(t); if (node(p)) return; if (!canWrite(p)) { err += `touch: cannot touch '${t}': Permission denied\n`; code = 1; } else if (!node(p.slice(0, -1))) { err += `touch: cannot touch '${t}': No such file or directory\n`; code = 1; } else put(p, { t: "" }); });
      return { err: err.replace(/\n$/, ""), code };
    },
    cat: (args) => {
      const { f, rest } = flags(args);
      if (!rest.length) return { err: "cat attend ce que tu tapes au clavier… (ici, donne-lui un fichier : cat fichier)", code: 1 };
      let out = "", err = "", code = 0;
      rest.forEach((t) => { const n = node(norm(t)); if (!n) { err += `cat: ${t}: No such file or directory\n`; code = 1; } else if (n.d) { err += `cat: ${t}: Is a directory\n`; code = 1; } else if (n.b) out += "\u007fELF\u0002\u0001\u0001…  (fichier binaire : c'est un programme compilé, illisible ; lance-le avec ./" + t.split("/").pop() + ")\n"; else out += f.has("e") || f.has("E") ? n.t.replace(/\n/g, "$\n") + (n.t && !n.t.endsWith("\n") ? "" : "") : n.t; });
      return { out, err: err.replace(/\n$/, ""), code };
    },
    head: (args) => headTail(args, true),
    tail: (args) => headTail(args, false),
    wc: (args) => {
      const { f, rest } = flags(args); let out = "", err = "", code = 0;
      rest.forEach((t) => { const n = node(norm(t)); if (!n || n.d || n.b) { err += `wc: ${t}: ${!n ? "No such file or directory" : "Is a directory"}\n`; code = 1; return; } const L = (n.t.match(/\n/g) || []).length, Wd = (n.t.match(/\S+/g) || []).length, C = bytes(n.t); out += (f.size ? [f.has("l") ? L : null, f.has("w") ? Wd : null, f.has("c") ? C : null].filter((x) => x !== null).join(" ") : `${L} ${Wd} ${C}`) + " " + t + "\n"; });
      return { out, err: err.replace(/\n$/, ""), code };
    },
    grep: (args) => {
      const { f, rest } = flags(args); const [pat, ...fs] = rest; if (!pat || !fs.length) return { err: "usage : grep [-i] [-n] motif fichier…", code: 2 };
      let re; try { re = new RegExp(pat, f.has("i") ? "i" : ""); } catch (e) { return { err: "grep: motif invalide", code: 2 }; }
      let out = "", code = 1;
      fs.forEach((t) => { const n = node(norm(t)); if (!n || n.d || n.b) return; n.t.split("\n").forEach((l, i) => { if (l !== "" || i < n.t.split("\n").length - 1) if (re.test(l)) { code = 0; out += (fs.length > 1 ? t + ":" : "") + (f.has("n") ? i + 1 + ":" : "") + l + "\n"; } }); });
      return { out, code };
    },
    tree: (args) => {
      const p = norm(args[0] || "."), n = node(p); if (!n || !n.d) return { err: `${args[0]} [error opening dir]`, code: 1 };
      let html = `<span class="lx-dir">${esc(args[0] || ".")}</span>\n`, nd = 0, nf = 0;
      const walk = (x, pre) => { const ks = Object.keys(x.c).filter((k) => !k.startsWith(".")).sort(); ks.forEach((k, i) => { const last = i === ks.length - 1, c = x.c[k]; html += pre + (last ? "└── " : "├── ") + nameHTML(k, c) + "\n"; if (c.d) { nd++; walk(c, pre + (last ? "    " : "│   ")); } else nf++; }); };
      walk(n, ""); html += `\n${nd} directories, ${nf} files`;
      return { html, out: html.replace(/<[^>]+>/g, "") };
    },
    echo: (args) => { let n = false; if (args[0] === "-n") { n = true; args = args.slice(1); } return { out: args.join(" ") + (n ? "" : "\n") }; },
    rm: (args) => {
      const { f, rest } = flags(args); if (!rest.length) return { err: "rm: missing operand", code: 1 };
      let err = "", code = 0;
      rest.forEach((t) => { const p = norm(t), n = node(p); if (!n) { if (!f.has("f")) { err += `rm: cannot remove '${t}': No such file or directory\n`; code = 1; } return; } if (n.d && !f.has("r") && !f.has("R")) { err += `rm: cannot remove '${t}': Is a directory\n`; code = 1; return; } if (!canWrite(p)) { err += `rm: cannot remove '${t}': Permission denied\n`; code = 1; return; } drop(p); if (inHome(ST.cwd) && !node(ST.cwd)) ST.cwd = p.slice(0, -1); });
      return { err: err.replace(/\n$/, ""), code };
    },
    cp: (args) => copyMove(args, false),
    mv: (args) => copyMove(args, true),
    chmod: (args) => {
      const [m, ...fs] = args; if (!m || !fs.length) return { err: "chmod: missing operand", code: 1 };
      let err = "", code = 0;
      const x = /^[0-7]{3,4}$/.test(m) ? (parseInt(m.slice(-3, -2), 8) & 1) === 1 : /x/.test(m) ? !/-/.test(m) : null;
      fs.forEach((t) => { const p = norm(t), n = node(p); if (!n) { err += `chmod: cannot access '${t}': No such file or directory\n`; code = 1; return; } if (!canWrite(p)) { err += `chmod: changing permissions of '${t}': Operation not permitted\n`; code = 1; return; } if (x === true) n.x = 1; else if (x === false) delete n.x; });
      return { err: err.replace(/\n$/, ""), code };
    },
    nano: (args) => openEditor(args, "nano"), vim: (args) => openEditor(args, "vim"), vi: (args) => openEditor(args, "vim"), emacs: (args) => openEditor(args, "emacs"), code: (args) => openEditor(args, "code"),
    man: (args) => { const t = MAN[args[args.length - 1]]; return t ? { out: t + "\n" } : { err: args.length ? `Pas d'entrée de manuel pour ${args[args.length - 1]} dans cette VM` : "Quelle page de manuel veux-tu ?", code: 16 }; },
  };
  function headTail(args, head) {
    let n = 10; const a = [...args]; const i = a.indexOf("-n"); if (i >= 0) { n = +a[i + 1] || 10; a.splice(i, 2); } else if (/^-\d+$/.test(a[0] || "")) n = +a.shift().slice(1);
    let out = "", err = "", code = 0;
    a.forEach((t) => { const x = node(norm(t)); if (!x || x.d || x.b) { err += `${head ? "head" : "tail"}: cannot open '${t}' for reading: No such file or directory\n`; code = 1; return; } const L = x.t.replace(/\n$/, "").split("\n"); out += (head ? L.slice(0, n) : L.slice(-n)).join("\n") + "\n"; });
    return { out, err: err.replace(/\n$/, ""), code };
  }
  function copyMove(args, move) {
    const { f, rest } = flags(args), name = move ? "mv" : "cp";
    if (rest.length < 2) return { err: `${name}: missing destination file operand`, code: 1 };
    const dst = rest.pop(), dp = norm(dst), dn = node(dp);
    let err = "", code = 0;
    if (rest.length > 1 && !(dn && dn.d)) return { err: `${name}: target '${dst}' is not a directory`, code: 1 };
    rest.forEach((s) => {
      const sp = norm(s), sn = node(sp);
      if (!sn) { err += `${name}: cannot stat '${s}': No such file or directory\n`; code = 1; return; }
      if (sn.d && !move && !f.has("r") && !f.has("R")) { err += `cp: -r not specified; omitting directory '${s}'\n`; code = 1; return; }
      const tp = dn && dn.d ? [...dp, sp[sp.length - 1]] : dp;
      if (!canWrite(tp) || (move && !canWrite(sp))) { err += `${name}: cannot create '${dst}': Permission denied\n`; code = 1; return; }
      if (!node(tp.slice(0, -1))) { err += `${name}: cannot create '${dst}': No such file or directory\n`; code = 1; return; }
      if (move && tp.join("/").startsWith(sp.join("/") + "/")) { err += `mv: cannot move '${s}' to a subdirectory of itself\n`; code = 1; return; }
      put(tp, JSON.parse(JSON.stringify(sn))); if (move) drop(sp);
    });
    return { err: err.replace(/\n$/, ""), code };
  }
  const MAN = {
    ls: "ls — lister le contenu d'un dossier\n  -l  format long (droits, taille, date)\n  -a  montrer aussi les fichiers cachés (qui commencent par un point)",
    cd: "cd — changer de dossier\n  cd dossier · cd .. (parent) · cd ou cd ~ (maison) · cd - (précédent) · cd / (racine)",
    gcc: "gcc — compilateur C\n  gcc fichier.c              → produit a.out\n  gcc fichier.c -o nom       → produit nom\n  -Wall -Wextra              → avertissements\n  -Werror                    → chaque avertissement devient une erreur\n  -std=c99 -pedantic -Wvla   → norme stricte de l'école\n  -g                         → infos de débogage (pour gdb)\n  -c fichier.c               → seulement fichier.o (pas d'édition de liens)",
    make: "make — lance les règles du Makefile\n  make (première règle) · make cible · make clean · make -n (affiche sans exécuter)",
    nano: "nano — éditeur de texte\n  Ctrl+O enregistrer · Ctrl+X quitter · Ctrl+K couper la ligne · Ctrl+U coller · Ctrl+C position · nano +12 f (ouvre à la ligne 12)",
    rm: "rm — supprimer (DÉFINITIF, pas de corbeille)\n  -r dossiers et leur contenu · -f ne rien demander, ignorer les absents",
    chmod: "chmod — changer les droits\n  chmod +x script.sh (exécutable) · chmod 755 f · chmod 644 f",
    gdb: "gdb — débogueur\n  gcc -g prog.c, puis : gdb -q -batch -ex run -ex bt ./a.out\n  (run lance le programme, bt montre où il a planté)",
    cat: "cat — afficher un fichier\n  -e  montre la fin de chaque ligne par un $ (espaces invisibles en fin de ligne !)",
    printf: "printf(3) — #include <stdio.h>\n  int printf(const char *format, ...);\n  %d entier · %u non signé · %ld long · %zu size_t · %c caractère · %s chaîne · %p pointeur · %x hexadécimal",
    strlen: "strlen(3) — #include <string.h>\n  size_t strlen(const char *s);",
    malloc: "malloc(3) — #include <stdlib.h>\n  void *malloc(size_t size); renvoie NULL en cas d'échec ; libérer avec free(ptr)",
    puts: "puts(3) — #include <stdio.h>\n  int puts(const char *s); affiche s puis un saut de ligne",
  };

  // ------------------------------------------------------------------ nano
  function openEditor(args, which) {
    let line = 1; const a = args.filter((x) => { const m = x.match(/^\+(\d+)$/); if (m) { line = +m[1]; return false; } return true; });
    if (!a.length) return { err: `${which}: donne un nom de fichier, par exemple : nano hello.c`, code: 1 };
    const p = norm(a[0]), n = node(p);
    if (n && n.d) return { err: `${which}: ${a[0]}: Is a directory`, code: 1 };
    if (n && n.b) return { err: `${which}: ${a[0]}: fichier binaire (programme compilé) : on n'édite que les fichiers source`, code: 1 };
    if (which !== "nano") print(`<span class="lx-dim">${which} n'est pas installé sur cette VM d'entraînement : on ouvre <b>nano</b> (même principe : éditer, enregistrer, quitter).</span>`);
    setTimeout(() => nano(p, line));
    return {};
  }
  function nano(p, line) {
    const n = node(p), box = $("#lx-nano"), name = p[p.length - 1], isMake = /^(Makefile|makefile|GNUmakefile)$|\.mk$/.test(name);
    editor = { p, mod: false, cut: "", ask: null };
    box.hidden = false;
    box.innerHTML = `<div class="nn-top"><span>GNU nano 7.2</span><b>${esc(disp(p))}</b><span id="nn-st"></span></div><textarea id="nn-ta" spellcheck="false"></textarea><div class="nn-msg" id="nn-msg">${n ? "" : "[ Nouveau fichier ]"}</div>
      <div class="nn-keys"><span><b>^O</b> Écrire</span><span><b>^X</b> Quitter</span><span><b>^K</b> Couper</span><span><b>^U</b> Coller</span><span><b>^C</b> Position</span><span><b>^G</b> Aide</span><span><b>Tab</b> ${isMake ? "tabulation (Makefile)" : "4 espaces"}</span></div>`;
    const ta = $("#nn-ta"), msg = (t) => ($("#nn-msg").innerHTML = t);
    ta.value = n ? n.t : "";
    const pos = () => { const b = ta.value.slice(0, ta.selectionStart).split("\n"); return [b.length, b[b.length - 1].length + 1]; };
    const st = () => { if (!editor) return; const [l, c] = pos(); $("#nn-st").textContent = `${editor.mod ? "Modifié · " : ""}L${l} C${c}`; };
    const lines = ta.value.split("\n"); let off = 0; for (let i = 0; i < Math.min(line - 1, lines.length - 1); i++) off += lines[i].length + 1;
    setTimeout(() => { ta.focus(); ta.setSelectionRange(off, off); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18; ta.scrollTop = Math.max(0, (line - 5) * lh); st(); });
    ta.oninput = () => { editor.mod = true; st(); };
    ta.onclick = ta.onkeyup = st;
    const write = () => {
      if (!canWrite(p)) { msg("[ Erreur d'écriture : Permission non accordée ]"); return false; }
      if (!node(p.slice(0, -1))) { msg("[ Erreur d'écriture : Aucun fichier ou dossier de ce type ]"); return false; }
      let t = ta.value; if (t && !t.endsWith("\n")) t += "\n";
      const old = node(p); put(p, { t, ...(old && old.x ? { x: 1 } : {}) }); editor.mod = false; save();
      msg(`[ ${t ? t.split("\n").length - 1 : 0} lignes écrites ]`); st();
      after({ kind: "nano", p, code: 0 });
      return true;
    };
    const quit = () => { box.hidden = true; box.innerHTML = ""; editor = null; IN.focus(); scroll(); };
    ta.onkeydown = (e) => {
      const k = e.key.toLowerCase(), c = e.ctrlKey && !e.altKey;
      if (editor.ask) {
        e.preventDefault();
        if (editor.ask === "name") return;
        if (k === "o" || k === "y") { if (write()) quit(); } else if (k === "n") quit(); else if (c && k === "c" || k === "escape") { editor.ask = null; msg("[ Annulé ]"); }
        return;
      }
      if (c && k === "o") { e.preventDefault(); askName(); return; }
      if (c && k === "x") { e.preventDefault(); if (!editor.mod) quit(); else { editor.ask = "save"; msg(`<span class="nn-q">Enregistrer le tampon modifié ?</span> <b>O</b> Oui · <b>N</b> Non · <b>^C</b> Annuler`); } return; }
      if (c && k === "k") { e.preventDefault(); const s = ta.value.lastIndexOf("\n", ta.selectionStart - 1) + 1; let en = ta.value.indexOf("\n", ta.selectionStart); en = en < 0 ? ta.value.length : en + 1; editor.cut = ta.value.slice(s, en); ta.setRangeText("", s, en, "start"); editor.mod = true; st(); return; }
      if (c && k === "u") { e.preventDefault(); if (editor.cut) { ta.setRangeText(editor.cut, ta.selectionStart, ta.selectionStart, "end"); editor.mod = true; st(); } return; }
      if (c && k === "c") { e.preventDefault(); const [l, col] = pos(); msg(`[ ligne ${l}/${ta.value.split("\n").length}, colonne ${col} ]`); return; }
      if (c && k === "g") { e.preventDefault(); msg("Écris ton code, puis <b>Ctrl+O</b> et <b>Entrée</b> pour enregistrer, <b>Ctrl+X</b> pour quitter. Les flèches déplacent le curseur."); return; }
      if (k === "tab") { e.preventDefault(); ta.setRangeText(isMake ? "\t" : "    ", ta.selectionStart, ta.selectionEnd, "end"); editor.mod = true; st(); }
    };
    function askName() {
      editor.ask = "name";
      msg(`<span class="nn-q">Nom du fichier à écrire :</span> <input id="nn-name" value="${esc(name)}"> <span class="lx-dim">Entrée pour valider · Échap pour annuler</span>`);
      const f = $("#nn-name"); f.focus(); f.select();
      f.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); const nm = f.value.trim(); editor.ask = null; if (nm && nm !== name) { const np = norm(nm, p.slice(0, -1)); editor.p = np; p.splice(0, p.length, ...np); $(".nn-top b").textContent = disp(np); } write(); ta.focus(); }
        else if (e.key === "Escape" || (e.ctrlKey && e.key.toLowerCase() === "c")) { e.preventDefault(); editor.ask = null; msg("[ Annulé ]"); ta.focus(); }
      };
    }
  }

  // ------------------------------------------------------------------ ETO : décodeur d'erreurs
  const RULES = [
    [/expected '([;,)}\]])'(?: or '[^']+')* before (.*)/, (m) => [`Il manque un « ${m[1]} »`, `gcc attendait un <code>${esc(m[1])}</code> avant ${esc(m[2])}. gcc le remarque en lisant la suite : l'oubli est à la position indiquée, en général <b>à la fin de la ligne qui précède</b> ${esc(m[2])} (le point-virgule après une instruction, la parenthèse d'un appel).`]],
    [/expected (?:declaration or statement|identifier or '\(') at end of input/, () => ["Une accolade fermante manque", "Le fichier s'arrête alors qu'un bloc <code>{</code> est encore ouvert. Compte tes accolades : chaque <code>{</code> doit avoir sa <code>}</code>. La ligne indiquée est la fin du fichier, l'oubli est plus haut."]],
    [/'(\w+)' undeclared/, (m) => [`« ${m[1]} » est inconnu`, `Tu utilises <code>${esc(m[1])}</code> sans l'avoir déclaré. Faute de frappe ? Variable déclarée dans un autre bloc <code>{ }</code> (donc invisible ici) ? Ou oubli de la déclaration (<code>int ${esc(m[1])} = …;</code>) ? Pour <code>NULL</code> : il faut <code>#include &lt;stddef.h&gt;</code> (ou stdio.h / stdlib.h).`]],
    [/implicit declaration of function '(\w+)'/, (m) => [`La fonction « ${m[1]} » n'est pas déclarée`, `gcc ne connaît pas <code>${esc(m[1])}</code> à cet endroit. Trois causes : il manque le <code>#include</code> de son en-tête (regarde la ligne « note » juste en dessous, gcc le propose souvent, sinon <code>man ${esc(m[1])}</code>), le nom est mal écrit, ou c'est ta fonction mais elle est écrite <b>plus bas</b> sans prototype au-dessus.`]],
    [/unused variable '(\w+)'/, (m) => [`Variable « ${m[1]} » inutilisée`, `Tu as déclaré <code>${esc(m[1])}</code> sans t'en servir. C'est un avertissement, mais avec <code>-Werror</code> il bloque la compilation. Supprime la variable (ou utilise-la vraiment).`]],
    [/unused parameter '(\w+)'/, (m) => [`Paramètre « ${m[1]} » inutilisé`, `La fonction reçoit <code>${esc(m[1])}</code> mais ne s'en sert pas. Si c'est voulu (prototype imposé), écris <code>(void)${esc(m[1])};</code> au début de la fonction.`]],
    [/control reaches end of non-void function/, () => ["Il manque un return", "La fonction promet de renvoyer une valeur (elle n'est pas <code>void</code>), mais un chemin arrive à l'accolade fermante sans <code>return</code>. Ajoute le <code>return</code> manquant, souvent à la toute fin ou dans un <code>else</code>."]],
    [/undefined reference to [`'](\w+)'/, (m) => m[1] === "main" || m[1] === "WinMain" ? ["Pas de fonction main", "Erreur de l'<b>éditeur de liens</b> : pour fabriquer un programme, il faut une fonction <code>main</code>. Si tu compiles un exercice « sans main », ajoute ton fichier de test qui contient le main : <code>gcc exo.c main.c</code>, ou compile seulement en objet : <code>gcc -c exo.c</code>."] : [`« ${m[1]} » introuvable à l'édition de liens`, `Le code compile, mais au moment d'assembler le programme, personne ne fournit <code>${esc(m[1])}</code>. Il manque un fichier .c dans la commande : donne <b>tous</b> les fichiers, par exemple <code>gcc main.c ${esc(m[1])}.c -o prog</code>. Ou le nom est différent entre l'appel et la définition.`]],
    [/multiple definition of [`'](\w+)'/, (m) => [`« ${m[1]} » défini deux fois`, `Deux fichiers définissent <code>${esc(m[1])}</code> (deux main ? une fonction écrite dans un .h inclus deux fois ?). Un .h ne contient que des <b>prototypes</b>, le code va dans un seul .c.`]],
    [/^([\w./-]+\.h): No such file or directory/, (m) => [`En-tête « ${m[1]} » introuvable`, `Le <code>#include</code> cite un fichier qui n'existe pas. <code>&lt;…&gt;</code> = en-tête système (orthographe ? <code>stdio.h</code>, <code>stdlib.h</code>…), <code>"…"</code> = ton fichier, qui doit être dans le même dossier (vérifie avec <code>ls</code>).`]],
    [/(?:gcc|cc1|cc): (?:fatal )?error: (.+?): No such file or directory/, (m) => [`Fichier « ${m[1]} » introuvable`, `gcc ne trouve pas <code>${esc(m[1])}</code> dans le dossier courant. Vérifie où tu es (<code>pwd</code>), ce qu'il y a ici (<code>ls</code>), et l'orthographe du nom (Tab complète les noms !).`]],
    [/no input files/, () => ["Aucun fichier donné", "Tu as lancé gcc sans fichier .c : <code>gcc hello.c</code>."]],
    [/format '%(\w+)' expects argument of type '([^']+)', but argument (\d+) has type '([^']+)'/, (m) => [`Mauvais format dans printf`, `<code>%${esc(m[1])}</code> attend un <code>${esc(m[2])}</code>, mais tu donnes un <code>${esc(m[4])}</code>. Rappel : <code>%d</code> int, <code>%u</code> unsigned, <code>%ld</code> long, <code>%zu</code> size_t, <code>%c</code> char, <code>%s</code> chaîne, <code>%p</code> pointeur.`]],
    [/conflicting types for '(\w+)'/, (m) => [`Deux versions de « ${m[1]} »`, `Le prototype (souvent dans le .h) et la définition de <code>${esc(m[1])}</code> ne sont pas identiques : type de retour ou paramètres différents. Copie la première ligne de la fonction dans le .h, avec un <code>;</code>.`]],
    [/redefinition of '(\w+)'/, (m) => [`« ${m[1]} » défini deux fois`, `Même chose écrite deux fois dans le même fichier, ou un .h inclus deux fois sans garde (<code>#ifndef X_H / #define X_H … #endif</code>).`]],
    [/comparison of integer expressions of different signedness/, () => ["Comparaison signé / non signé", "Tu compares un <code>int</code> avec un <code>size_t</code> (ou un autre non signé). Utilise le même type des deux côtés : souvent, déclare ton compteur en <code>size_t</code>."]],
    [/suggest parentheses around assignment used as truth value/, () => ["= au lieu de == ?", "Dans un <code>if</code> ou un <code>while</code>, <code>=</code> <b>affecte</b> une valeur, <code>==</code> <b>compare</b>. Tu voulais sûrement <code>==</code>."]],
    [/ISO C90 forbids variable length array|variable length array/, () => ["Tableau de taille variable interdit", "<code>int t[n];</code> avec <code>n</code> variable est un VLA, interdit par <code>-Wvla</code>. Utilise une taille constante, ou <code>malloc</code>."]],
    [/too (few|many) arguments to function '(\w+)'/, (m) => [`Nombre d'arguments faux pour « ${m[2]} »`, `Tu donnes ${m[1] === "few" ? "trop peu" : "trop"} d'arguments à <code>${esc(m[2])}</code>. Compare avec son prototype (<code>man</code> ou ton .h).`]],
    [/'return' with a value, in function returning void/, () => ["return avec valeur dans une fonction void", "Une fonction <code>void</code> ne renvoie rien : écris <code>return;</code> tout court, ou change le type de retour."]],
    [/'return' with no value, in function returning non-void/, () => ["return sans valeur", "La fonction doit renvoyer une valeur : <code>return 0;</code> (ou ce que demande le sujet)."]],
    [/may be used uninitialized|is used uninitialized/, () => ["Variable non initialisée", "Tu lis une variable avant de lui avoir donné une valeur : son contenu est n'importe quoi. Initialise-la à la déclaration (<code>int i = 0;</code>)."]],
    [/missing terminating (['"]) character/, (m) => ["Guillemet non fermé", `Une chaîne ou un caractère commence par <code>${esc(m[1])}</code> sans se terminer sur la même ligne. Pour un saut de ligne dans une chaîne, écris <code>\\n</code> (antislash n), pas un vrai retour à la ligne.`]],
    [/stray '\\(\d+|\\)' in program|stray '(.)' in program/, () => ["Caractère parasite", "Un caractère invisible ou spécial (souvent copié-collé : guillemet typographique « ” », espace insécable) traîne dans le code. Retape la ligne à la main."]],
    [/incompatible (?:pointer )?type|makes (?:integer from pointer|pointer from integer)/, () => ["Types incompatibles", "Tu donnes un pointeur là où un entier est attendu (ou l'inverse), ou deux pointeurs de types différents. Vérifie les <code>*</code> et <code>&amp;</code> : <code>p</code> est l'adresse, <code>*p</code> la valeur pointée, <code>&amp;x</code> l'adresse de <code>x</code>."]],
    [/missing separator/, () => ["Makefile : tabulation manquante", "Chaque commande d'une règle doit commencer par une <b>tabulation</b>, pas par des espaces. Dans nano, la touche Tab insère une vraie tabulation dans un Makefile."]],
    [/No rule to make target '([^']+)'/, (m) => [`Makefile : rien pour fabriquer « ${m[1]} »`, `make cherche <code>${esc(m[1])}</code> : soit le fichier n'existe pas (faute de frappe dans une dépendance ?), soit il n'y a aucune règle pour cette cible.`]],
    [/No targets specified and no makefile found/, () => ["Pas de Makefile ici", "make cherche un fichier nommé <code>Makefile</code> dans le dossier courant. Vérifie avec <code>ls</code> et <code>pwd</code>."]],
    [/Nothing to be done for|is up to date/, () => ["Rien à refaire", "make compare les dates : rien n'a changé depuis la dernière compilation, donc il ne refait rien. Modifie un fichier ou fais <code>make clean</code> d'abord."]],
    [/Segmentation fault/, () => ["Segmentation fault : le programme a planté", "Ça compile, mais à l'exécution le programme a touché une adresse mémoire interdite : pointeur <code>NULL</code> déréférencé, case de tableau hors limites, chaîne sans <code>'\\0'</code>, récursion sans fin. Code de retour 139. Pour trouver la ligne : <code>gcc -g fichier.c</code> puis <code>gdb -q -batch -ex run -ex bt ./a.out</code>."]],
    [/Aborted/, () => ["Aborted : le programme s'est arrêté net", "Un <code>assert</code> a échoué, ou <code>free</code> a été appelé deux fois / sur un mauvais pointeur. Code de retour 134."]],
    [/command not found/, () => ["Commande inconnue", "Cette commande n'existe pas (faute de frappe ?). Pour lancer TON programme, il faut <code>./</code> devant : <code>./a.out</code>. Tape <code>help</code> pour la liste."]],
    [/Permission denied/, () => ["Permission refusée", "Pour un script : il n'est pas exécutable, fais <code>chmod +x script.sh</code>. Hors de ton dossier (<code>~</code>), tu ne peux rien modifier."]],
    [/No such file or directory/, () => ["Fichier ou dossier introuvable", "Ce nom n'existe pas ici. <code>pwd</code> pour savoir où tu es, <code>ls</code> pour voir ce qu'il y a, Tab pour compléter les noms sans faute."]],
    [/warning: .*\[-W/, () => ["Avertissement", "Ce n'est pas bloquant tout seul, mais à l'exam on compile avec <code>-Werror</code> : chaque avertissement devient une erreur. Corrige-le."]],
  ];
  function decode(ev) {
    const t = (ev.err || "") + (ev.timeout ? "" : ""), lines = t.split("\n");
    const errs = lines.filter((l) => /: (fatal )?error: /.test(l)).length, warns = lines.filter((l) => /: warning: /.test(l)).length;
    const loc = lines.map((l) => l.match(/^([^\s:]+\.(?:c|h)):(\d+):(?:(\d+):)? (fatal error|error|warning):\s*(.*)$/)).find(Boolean);
    let first = loc ? loc[5] : null;
    if (!first) first = lines.find((l) => /undefined reference|multiple definition|\*\*\*|Segmentation fault|Aborted|command not found|Permission denied|No such file|no input files/.test(l));
    if (!first && ev.code === 139) first = "Segmentation fault";
    if (!first) return null;
    const rule = RULES.find(([re]) => re.test(first));
    const [title, expl] = rule ? rule[1](first.match(rule[0])) : ["Message de gcc", "Lis le message mot à mot : <b>fichier:ligne:colonne: type: explication</b>. Regarde la ligne indiquée et celle juste au-dessus."];
    let h = `<div class="lx-dec"><h4>🔎 ${esc(title)}</h4>`;
    if (loc) {
      const fp = norm(loc[1]), fn = node(fp), src = fn && fn.t ? fn.t.split("\n") : [], L = +loc[2];
      h += `<div class="lx-where">📍 <b>${esc(loc[1])}</b>, ligne <b>${L}</b>${loc[3] ? `, colonne ${loc[3]}` : ""}</div>`;
      if (src.length) h += `<pre class="lx-src">${[L - 1, L].filter((i) => i >= 1 && i <= src.length).map((i) => `<span class="${i === L ? "on" : ""}">${String(i).padStart(3)} | ${esc(src[i - 1])}</span>`).join("\n")}</pre>`;
      h += `<p>${expl}</p><button class="btn sm" data-nano="${esc(abs(fp))}" data-l="${L}">✏️ Ouvrir ${esc(loc[1])} à la ligne ${L}</button>`;
    } else h += `<p>${expl}</p>`;
    if (errs + warns > 1) h += `<p class="lx-dim">${errs} erreur(s), ${warns} avertissement(s) en tout. <b>Corrige seulement la première, puis recompile</b> : une erreur en entraîne souvent d'autres, qui disparaissent avec elle.</p>`;
    return h + "</div>";
  }

  // ------------------------------------------------------------------ ETO : missions
  const F = (relp) => node([...HOMEP, ...relp.split("/")]);
  const at = (relp) => same(ST.cwd, [...HOMEP, ...(relp ? relp.split("/") : [])]);
  const ranGcc = (ev, ...must) => ev.kind === "run" && /^(gcc|cc)$/.test(ev.argv[0]) && ev.code === 0 && must.every((m) => ev.argv.includes(m));
  const FLAGS = "-std=c99 -pedantic -Werror -Wall -Wextra -Wvla";
  const M = [
    { t: "Bienvenue dans ta VM", md: `Salut, moi c'est **ETO**. Ici, tout se fait au clavier, comme sur les machines de l'exam.

La ligne qui clignote s'appelle le **prompt** :
\`\`\`
eleve@enos-vm:~$
\`\`\`
- \`eleve\` : ton nom d'utilisateur ;
- \`enos-vm\` : le nom de la machine ;
- \`~\` : le dossier où tu es (\`~\` = ton dossier personnel) ;
- \`$\` : « à toi de taper ».

Première commande : demande où tu es.`, type: ["pwd"], check: (ev) => ev.argv[0] === "pwd" },
    { t: "Regarder autour de soi", md: `\`pwd\` a répondu \`/home/eleve\` : c'est le **chemin absolu** de ton dossier, depuis la racine \`/\`.

Maintenant, liste ce qu'il contient avec \`ls\`, puis essaie \`ls -la\` :
- \`-l\` : format long (droits, taille, date) ;
- \`-a\` : montre aussi les fichiers **cachés**, ceux qui commencent par un point ;
- \`.\` = le dossier courant, \`..\` = le dossier parent.

En bleu : les dossiers. En vert : les programmes exécutables.`, type: ["ls", "ls -la"], check: (ev) => ev.argv[0] === "ls" && ev.argv.some((a) => /^-\w*a/.test(a)) },
    { t: "Lire un fichier", md: `Affiche le contenu du fichier de bienvenue avec \`cat\`.

Astuce : tape \`cat LI\` puis appuie sur **Tab** : le nom se complète tout seul. Utilise Tab tout le temps : zéro faute de frappe.`, type: ["cat LISEZMOI.txt"], check: (ev) => ev.argv[0] === "cat" && ev.code === 0 && ev.argv.length > 1 },
    { t: "Créer son dossier de travail", md: `Crée un dossier \`exam\` et entres-y. Deux commandes, que tu peux enchaîner avec \`&&\` (la deuxième ne se lance que si la première a réussi) :
\`\`\`
mkdir exam && cd exam
\`\`\`
Regarde le prompt : il affiche maintenant \`~/exam\`.`, type: ["mkdir exam && cd exam"], check: () => at("exam") },
    { t: "Se déplacer", md: `Les déplacements à connaître par cœur :
- \`cd ..\` : remonter d'un cran ;
- \`cd\` tout seul, ou \`cd ~\` : retour à la maison ;
- \`cd -\` : retour au dossier précédent ;
- \`cd /\` : la racine de tout le système.

Exercice : va à la racine avec \`cd /\`, regarde avec \`ls\` (bin, etc, home, usr…), puis reviens d'un coup avec \`cd ~/exam\`.`, type: ["cd /", "ls", "cd ~/exam"], check: () => ST.flag.root && at("exam") },
    { t: "Écrire du code avec nano", md: `Pas d'éditeur intelligent ici : on écrit avec **nano**, directement dans le terminal.
\`\`\`
nano hello.c
\`\`\`
Tape ce programme (à la main, pour t'habituer) :
\`\`\`
#include <stdio.h>

int main(void)
{
    puts("Hello World!");
    return 0;
}
\`\`\`
Puis **Ctrl+O**, **Entrée** pour enregistrer, et **Ctrl+X** pour quitter. Tab insère 4 espaces.`, type: ["nano hello.c"], check: (ev) => ev.kind === "nano" && F("exam/hello.c") && /main/.test(F("exam/hello.c").t || "") },
    { t: "Première compilation", md: `Compile ton fichier :
\`\`\`
gcc hello.c
\`\`\`
Si gcc **n'affiche rien**, c'est que tout va bien : pas de nouvelles, bonnes nouvelles. Il a fabriqué un programme nommé \`a.out\`. Vérifie avec \`ls\` : il apparaît en vert (exécutable).

S'il affiche des erreurs, je te les explique ici même.`, type: ["gcc hello.c", "ls"], check: (ev) => ranGcc(ev, "hello.c") && F("exam/a.out") },
    { t: "Lancer le programme", md: `Pour lancer un programme du dossier courant, il faut écrire \`./\` devant son nom :
\`\`\`
./a.out
\`\`\`
Pourquoi \`./\` ? Le terminal ne cherche les commandes que dans les dossiers du système (\`/bin\`, \`/usr/bin\`). \`./\` veut dire « ici, dans le dossier courant ».`, type: ["./a.out"], check: (ev) => ev.kind === "run" && /^\.\/a\.out$/.test(ev.argv[0]) && ev.code === 0 },
    { t: "Compiler comme à l'exam", md: `À l'exam, on compile avec les drapeaux de l'école, et on choisit le nom du programme avec \`-o\` :
\`\`\`
gcc ${FLAGS} hello.c -o hello
\`\`\`
- \`-Wall -Wextra\` : gcc signale tout ce qui est suspect ;
- \`-Werror\` : chaque avertissement **bloque** la compilation ;
- \`-std=c99 -pedantic -Wvla\` : la norme C99, stricte ;
- \`-o hello\` : le programme s'appellera \`hello\` au lieu de \`a.out\`.

Puis lance \`./hello\`. Astuce : **↑** rappelle les commandes précédentes, pas besoin de tout retaper.`, type: [`gcc ${FLAGS} hello.c -o hello`, "./hello"], check: (ev) => ranGcc(ev, "-Werror", "-Wall", "-Wextra", "-o") },
    { t: "Lire une erreur", setup: { "exam/bug1.c": "#include <stdio.h>\n\nint main(void)\n{\n    int age = 20;\n    printf(\"J'ai %d ans\\n\", age)\n    return 0;\n}\n" }, md: `J'ai glissé un fichier \`bug1.c\` dans ton dossier. Compile-le :
\`\`\`
gcc ${FLAGS} bug1.c
\`\`\`
Une erreur de gcc se lit toujours pareil :
\`\`\`
bug1.c:6:33: error: expected ';' before 'return'
\`\`\`
- \`bug1.c\` : le fichier ;
- \`6\` : la **ligne** ; \`33\` : la colonne ;
- \`error\` : le type (\`warning\` = avertissement, \`note\` = précision) ;
- puis l'explication.

Clique sur le \`bug1.c:6:33\` dans le terminal (ou sur le bouton de mon explication) : nano s'ouvre à la bonne ligne. Corrige, enregistre, recompile jusqu'au silence.`, type: [`gcc ${FLAGS} bug1.c`], check: (ev) => ranGcc(ev, "bug1.c", "-Werror") },
    { t: "Quand un avertissement bloque", setup: { "exam/bug2.c": "#include <stdio.h>\n\nint is_even(int n)\n{\n    int result = 0;\n    if (n % 2 == 0)\n        return 1;\n}\n\nint main(void)\n{\n    printf(\"%d\\n\", is_even(4));\n    return 0;\n}\n" }, md: `Sans drapeaux, \`bug2.c\` compile. Avec ceux de l'exam, non. Essaie les deux :
\`\`\`
gcc bug2.c
gcc ${FLAGS} bug2.c
\`\`\`
Avec \`-Werror\`, les avertissements (\`[-Werror=…]\` en fin de ligne) deviennent des erreurs. Il y en a deux ici : lis-les, je te les traduis. Corrige jusqu'à ce que la version stricte compile.`, type: ["gcc bug2.c", `gcc ${FLAGS} bug2.c`], check: (ev) => ranGcc(ev, "bug2.c", "-Werror", "-Wall", "-Wextra") },
    { t: "Fonction inconnue", setup: { "exam/bug3.c": "#include <stdio.h>\n\nint main(void)\n{\n    char *word = \"piscine\";\n    printf(\"%s fait %zu lettres\\n\", word, strlen(word));\n    return 0;\n}\n" }, md: `\`bug3.c\` utilise \`strlen\`. Compile-le avec les drapeaux :
\`\`\`
gcc ${FLAGS} bug3.c
\`\`\`
« implicit declaration of function » = gcc ne connaît pas la fonction à cet endroit. Lis la ligne \`note:\` juste en dessous : gcc te dit souvent quel \`#include\` ajouter. Sinon, \`man strlen\` te le donne.`, type: [`gcc ${FLAGS} bug3.c`, "man strlen"], check: (ev) => ranGcc(ev, "bug3.c", "-Werror") },
    { t: "Plusieurs fichiers", setup: { "exam/multi/my_strlen.h": "#ifndef MY_STRLEN_H\n#define MY_STRLEN_H\n\n#include <stddef.h>\n\nsize_t my_strlen(const char *s);\n\n#endif /* ! MY_STRLEN_H */\n", "exam/multi/my_strlen.c": "#include \"my_strlen.h\"\n\nsize_t my_strlen(const char *s)\n{\n    size_t i = 0;\n    while (s[i] != '\\0')\n        i++;\n    return i;\n}\n", "exam/multi/main.c": "#include <stdio.h>\n\n#include \"my_strlen.h\"\n\nint main(void)\n{\n    printf(\"%zu\\n\", my_strlen(\"Hello\"));\n    return 0;\n}\n" }, md: `C'est le format des exos d'exam : ta fonction dans \`my_strlen.c\`, son prototype dans \`my_strlen.h\`, et un \`main.c\` pour tester (jamais rendu). Va dans \`multi\` et compile seulement le main :
\`\`\`
cd multi
gcc ${FLAGS} main.c
\`\`\`
« undefined reference to my_strlen » : ce n'est plus le compilateur, c'est l'**éditeur de liens** (\`ld\`). Le code de \`my_strlen\` est dans un autre fichier que tu ne lui as pas donné. Donne-lui tout :
\`\`\`
gcc ${FLAGS} main.c my_strlen.c -o test && ./test
\`\`\``, type: ["cd multi", `gcc ${FLAGS} main.c`, `gcc ${FLAGS} main.c my_strlen.c -o test && ./test`], check: (ev) => ranGcc(ev, "main.c", "my_strlen.c") },
    { t: "Le programme plante", setup: { "exam/crash.c": "#include <stdio.h>\n\nint main(void)\n{\n    char *name = NULL;\n\n    printf(\"Bonjour\\n\");\n    name[0] = 'E';\n    printf(\"%s\\n\", name);\n    return 0;\n}\n" }, md: `Ça compile, ça ne veut pas dire que ça marche. Reviens dans \`~/exam\` et teste \`crash.c\` :
\`\`\`
cd ~/exam
gcc ${FLAGS} crash.c && ./a.out
echo $?
\`\`\`
\`Segmentation fault\` = accès mémoire interdit. \`echo $?\` affiche le **code de retour** du dernier programme : 139 pour un segfault (0 = tout va bien).

Pour trouver **la ligne** qui plante : compile avec \`-g\` et lance gdb :
\`\`\`
gcc -g crash.c && gdb -q -batch -ex run -ex bt ./a.out
\`\`\`
gdb affiche la ligne fautive. (Sur les machines de l'exam, \`-fsanitize=address\` donne aussi la ligne ; cette VM ne l'a pas.)`, type: ["cd ~/exam", `gcc ${FLAGS} crash.c && ./a.out`, "echo $?", "gcc -g crash.c && gdb -q -batch -ex run -ex bt ./a.out"], check: (ev) => ev.kind === "run" && /gdb/.test(ev.raw) && /crash\.c:\d+/.test(ev.out + ev.err) },
    { t: "Les espaces invisibles", setup: { "exam/espace.c": "#include <stdio.h>\n\nint main(void)\n{\n    printf(\"Bonjour \\n\");\n    printf(\"tout le monde\\n\");\n    return 0;\n}\n" }, md: `La moulinette compare ta sortie **au caractère près**. Un espace en fin de ligne ne se voit pas… sauf avec \`cat -e\`, qui marque chaque fin de ligne par un \`$\`. Le \`|\` (tube) envoie la sortie de ton programme à \`cat -e\` :
\`\`\`
gcc ${FLAGS} espace.c -o espace && ./espace | cat -e
\`\`\`
Tu vois \`Bonjour $\` ? L'espace avant le \`$\` est en trop. Corrige \`espace.c\` jusqu'à obtenir \`Bonjour$\`.`, type: [`gcc ${FLAGS} espace.c -o espace && ./espace | cat -e`], check: (ev) => ev.kind === "run" && /cat -e/.test(ev.raw) && /(^|\n)Bonjour\$/.test(ev.out) },
    { t: "Le Makefile", md: `Retaper la commande de compilation devient pénible : un **Makefile** la retient pour toi. Dans \`~/exam\`, crée-le :
\`\`\`
nano Makefile
\`\`\`
\`\`\`
CC = gcc
CFLAGS = ${FLAGS}

hello: hello.c
	$(CC) $(CFLAGS) hello.c -o hello

clean:
	rm -f hello a.out
\`\`\`
**Attention** : la ligne de commande sous \`hello:\` commence par une **tabulation** (touche Tab dans nano), jamais par des espaces. Puis :
\`\`\`
make clean
make
./hello
\`\`\``, type: ["nano Makefile", "make clean", "make", "./hello"], check: (ev) => ev.kind === "run" && ev.argv[0] === "make" && ev.argv.length === 1 && ev.code === 0 && /gcc/.test(ev.out) },
    { t: "Mission accomplie", md: `Tu sais maintenant tout le cycle de l'exam, sans aucune aide automatique :
- \`mkdir\`, \`cd\`, \`ls\`, \`pwd\` pour te repérer ;
- \`nano\` pour écrire, **Ctrl+O** / **Ctrl+X** ;
- \`gcc ${FLAGS} *.c -o prog\` pour compiler ;
- lire **fichier:ligne:colonne**, corriger **la première erreur**, recompiler ;
- \`./prog | cat -e\` pour voir les espaces, \`echo $?\` pour le code de retour ;
- \`gcc -g\` + \`gdb\` quand ça plante, \`make\` pour ne pas tout retaper.

Entraîne-toi en refaisant les exos du **Pari** ici : écris-les avec nano, avec ton propre \`main.c\`, et compile à la main. Le bouton « Réinitialiser » repart de zéro.`, type: [], check: () => false },
  ];
  function setupMission(i) { const s = M[i] && M[i].setup; if (!s) return; Object.keys(s).forEach((r) => { const p = [...HOMEP, ...r.split("/")]; for (let k = 3; k < p.length; k++) if (!node(p.slice(0, k))) put(p.slice(0, k), { d: 1, c: {} }); if (!node(p)) put(p, { t: s[r] }); }); save(); }
  let lastDec = "";
  function after(ev) {
    ev = { argv: [], raw: "", out: "", err: "", ...ev };
    const failed = ev.code !== 0 || /: (fatal )?error: |: warning: /.test(ev.err || "");
    const d = failed ? decode(ev) : null;
    if (d) lastDec = d; else if (ev.kind === "run" && /^(gcc|cc|make)$/.test(ev.argv[0]) && ev.code === 0 && lastDec) lastDec = `<div class="lx-dec ok"><h4>✅ Ça compile !</h4><p>Plus aucune erreur. Lance ton programme avec <code>./${esc(ev.argv.includes("-o") ? ev.argv[ev.argv.indexOf("-o") + 1] || "a.out" : "a.out")}</code>.</p></div>`;
    if (ev.hint) lastDec = `<div class="lx-dec"><h4>🔎 Commande inconnue</h4><p>${esc(ev.hint)}</p></div>`;
    const m = M[ST.m];
    if (m && !ST.done[ST.m] && m.check(ev)) {
      ST.done[ST.m] = 1; save(); AC.addXP(10, "mission Linux réussie"); toast("✅ Mission réussie : " + m.t);
      const i = ST.m; if (i < M.length - 1) setTimeout(() => { if (ST.m === i) go(i + 1); }, 1200);  // ETO enchaîne sur la suivante
    }
    if (W) bot();
  }
  function bot() {
    const b = $("#lx-bot"), i = ST.m, m = M[i], ok = !!ST.done[i];
    const n = M.length, nd = Object.keys(ST.done).length;
    b.innerHTML = `<div class="lx-eto"><span class="lx-av">🤖</span><div><b>ETO</b><br><span class="lx-dim">ton guide Linux · ${nd}/${n - 1} missions</span></div></div>
      <div class="lx-bar2"><i style="width:${(nd / (n - 1)) * 100}%"></i></div>
      <div class="lx-card ${ok ? "done" : ""}"><div class="lx-mh"><span>Mission ${i + 1}/${n}</span>${ok ? `<b class="lx-ok">✓ réussie</b>` : ""}</div><h3>${esc(m.t)}</h3><div class="md">${md(m.md)}</div>
        ${m.type.length ? `<div class="lx-type">${m.type.map((c) => `<button class="lx-cmd" data-type="${esc(c)}" title="Mettre dans le terminal (sans valider)">${esc(c)}</button>`).join("")}</div>` : ""}
        <div class="lx-nav"><button class="btn sm" id="lx-prev" ${i ? "" : "disabled"}>◀</button><span class="grow"></span>${i < n - 1 ? `<button class="btn sm ${ok ? "pri" : ""}" id="lx-next">${ok ? "Mission suivante ▶" : "Passer ▶"}</button>` : ""}</div></div>
      ${lastDec}
      <div class="lx-foot"><button class="btn sm" id="lx-help">📋 Aide-mémoire</button><button class="btn sm" id="lx-reset">↺ Réinitialiser</button></div>`;
    $$("[data-type]", b).forEach((x) => (x.onclick = () => { IN.value = x.dataset.type; IN.focus(); IN.setSelectionRange(IN.value.length, IN.value.length); }));
    $$("[data-nano]", b).forEach((x) => (x.onclick = () => nano(norm(x.dataset.nano), +x.dataset.l || 1)));
    if ($("#lx-prev")) $("#lx-prev").onclick = () => go(i - 1);
    if ($("#lx-next")) $("#lx-next").onclick = () => go(i + 1);
    $("#lx-help").onclick = () => { run("help"); };
    $("#lx-reset").onclick = () => { if (!confirm("Réinitialiser la VM ? Ton dossier personnel et ta progression dans les missions repartent de zéro.")) return; Object.assign(ST, { home: fresh(), cwd: [...HOMEP], old: null, m: 0, done: {}, flag: {}, last: 0 }); lastDec = ""; save(); clear(); refreshPrompt(); bot(); IN.focus(); };
  }
  function go(i) { if (i < 0 || i >= M.length) return; ST.m = i; lastDec = ""; setupMission(i); save(); bot(); IN.focus(); if (M[i].setup) print(`<span class="lx-dim">ETO a déposé de nouveaux fichiers dans ~/exam.</span>`); scroll(); }

  // ------------------------------------------------------------------ branchement
  window.LINUX_VM = { open: openVM };
  const nav = $("#nav-linux");
  if (nav) { nav.hidden = false; nav.onclick = openVM; }
})();
