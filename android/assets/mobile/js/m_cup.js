"use strict";
// TOURNOIS (1.179) — écrans : le hall (tournois en cours, à venir, fil d'actualité, classement du jour), l'arbre des deux côtés, les parties en direct,
// l'appel du joueur, le face-à-face, le résultat, la remise du trophée. Règles et calendrier : js/cup.js ; univers (couleurs, formes, particules, entrées) : css/cup.css.
// Une seule horloge (loop), arrêtée dès que rien n'est visible. Tout ce qui bouge est en transform / opacity.
(() => {
  const E = window.ENOS, esc = E.esc, C = E.cup, UI = (E.cupUi = {}), fmt = (n) => E.eco.fmt(n);
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s)), reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const T2 = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const art = (id) => `img/cup/${id}.webp`, cupImg = (id) => `img/cup/t_${id}.webp`, meName = () => C.who("me").name;
  const av = (id, cls) => (id === "me" ? `<span class="cu-av me ${cls || ""}">${esc(meName().slice(0, 1).toUpperCase())}</span>` : id ? `<img class="cu-av ${cls || ""}" src="${esc(C.who(id).img)}" alt="" draggable="false">` : `<span class="cu-av no ${cls || ""}"></span>`);
  const nm = (id) => (id === "me" ? "Toi" : id ? C.who(id).name : "À venir"), de = (n) => (/^[aeiouyhéèêAEIOUYHÉÈ]/.test(n) ? "d'" : "de ") + n;
  const RN = (r) => C.ROUNDS[r], snd = (k) => { if (E.settings.get("cup.sound", true) && E.chessSound) E.chessSound.play(k); };
  const am = (id, n) => `<div class="cu-am" aria-hidden="true">${Array.from({ length: n || 16 }, (_, i) => `<i style="--x:${(i * 61.8) % 100};--d:${(-(i * 1.37) % 9).toFixed(2)}s;--t:${(6 + ((i * 2.7) % 6)).toFixed(1)}s;--s:${(0.6 + ((i * 0.37) % 0.8)).toFixed(2)}"></i>`).join("")}</div>`;
  const swap = (el, html, cls) => { if (!el || el._h === html) return false; const first = el._h == null; el._h = html; el.innerHTML = html; if (!first && cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); } return true; };

  // ------------------------------------------------------------------ horloge unique
  const subs = new Set(); let iv = 0;
  const seen = (el) => el.isConnected && !document.hidden && (!el.checkVisibility || el.checkVisibility());
  const loop = () => { let any = 0; subs.forEach((s) => { if (!s.el.isConnected) return subs.delete(s); if (!seen(s.el)) return; any = 1; try { s.f(C.now()); } catch (e) { console.error(e); } }); if (!subs.size || !any) { clearInterval(iv); iv = 0; } };
  const wake = () => { if (!iv && subs.size) { iv = setInterval(loop, 400); loop(); } };
  const live = (el, f) => { const s = { el, f }; subs.add(s); f(C.now()); wake(); return () => subs.delete(s); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });

  // ------------------------------------------------------------------ échiquier animé (miniature ou grand), rejoué à l'heure de la partie
  const BACK = "rnbqkbnr", glyph = (p) => E.skins.of(p[0], p[1]);
  const setup = () => { const m = Array(64).fill(null); for (let f = 0; f < 8; f++) { m[f] = "w" + BACK[f]; m[8 + f] = "wp"; m[48 + f] = "bp"; m[56 + f] = "b" + BACK[f]; } return m; };
  const at = (d, ms) => { let n = 0; while (n < d.n && d.at[n] <= ms) n++; return n; };          // demi-coups déjà joués
  function Board(el, d) {
    el.classList.add("cb2"); el.innerHTML = '<i class="csq a"></i><i class="csq b"></i>'; const hl = $$(".csq", el); let cur = -1, map = [];
    const pos = (x, sq) => { x.style.transform = `translate(${(sq % 8) * 100}%,${(7 - (sq >> 3)) * 100}%)`; };
    const mk = (p, sq) => { const i = document.createElement("img"); i.src = glyph(p); i.alt = ""; i.draggable = false; i._p = p; pos(i, sq); el.appendChild(i); return i; };
    const reset = () => { map.forEach((x) => x && x.remove()); $$("img", el).forEach((x) => x.remove()); map = setup().map((p, sq) => (p ? mk(p, sq) : null)); cur = 0; };
    const kill = (sq, an) => { const x = map[sq]; if (!x) return null; map[sq] = null; if (an) { x.classList.add("gone"); setTimeout(() => x.remove(), 260); } else x.remove(); return x._p; };
    const step = (j, an) => {
      const [f, t] = C.ply(d, j), x = map[f]; if (!x) return null; const p = x._p; let cap = kill(t, an), castle = false;
      if (p[1] === "p" && f % 8 !== t % 8 && !cap) cap = kill(t + (p[0] === "w" ? -8 : 8), an);
      map[f] = null; map[t] = x; x.style.zIndex = an ? 5 : ""; pos(x, t);
      if (p[1] === "k" && Math.abs(f - t) === 2) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1, q = map[rf]; if (q) { map[rf] = null; map[rt] = q; pos(q, rt); } castle = true; }
      const prom = p[1] === "p" && (t >> 3 === 0 || t >> 3 === 7); if (prom) { x._p = p[0] + "q"; x.src = glyph(x._p); }
      pos(hl[0], f); pos(hl[1], t); el.classList.add("on"); return { f, t, p, cap, castle, prom, j };
    };
    return { el, d, get n() { return cur; },
      /** amène l'échiquier au demi-coup n ; un seul coup d'écart = animé */
      to(n) { if (n === cur) return null; const an = cur >= 0 && n === cur + 1; let r = null; if (!an) { el.classList.add("still"); if (cur < 0 || n < cur) reset(); } while (cur < n) { r = step(cur, an); cur++; } if (!an) { void el.offsetWidth; el.classList.remove("still"); } return an ? r : null; } };
  }
  UI.Board = Board;
  /** temps restant de chaque camp (3 minutes, 2 secondes par coup) */
  const clocks = (d, ms) => { const n = at(d, ms), u = [0, 0]; let p = 0; for (let j = 0; j < n; j++) { u[j % 2] += d.at[j] - p; p = d.at[j]; } if (n < d.n) u[n % 2] += Math.max(0, ms - p); return [0, 1].map((c) => Math.max(1000, 180e3 + 2000 * Math.ceil((n - c) / 2) - u[c])); };
  const chance = (d, n) => (n ? C.ply(d, n - 1)[2] / 63 : 0.5);

  // ------------------------------------------------------------------ entrée dans un univers : les panneaux se ferment, le titre passe, les panneaux s'ouvrent
  const intro = (th, title, sub, mid) => {
    $$(".cu-in").forEach((x) => x.remove()); if (reduced()) { mid(); return; }
    const o = document.createElement("div"); o.className = "cu-in"; o.dataset.cu = th.id; o.setAttribute("aria-hidden", "true");
    o.innerHTML = `${Array.from({ length: 8 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}<div class="cu-in-t"><img src="${cupImg(th.id)}" alt=""><b>${esc(title)}</b><span>${esc(sub)}</span></div>`;
    document.body.appendChild(o); setTimeout(mid, 620); setTimeout(() => o.remove(), 2100);
  };

  // ================================================================== ARBRE
  const wide = () => matchMedia("(min-width:900px)").matches;
  const slots = () => { const X = wide() ? [7, 21, 33.5, 41.5] : [5, 16.5, 27, 36], l = []; for (let r = 0; r < 4; r++) { const n = 16 >> r; for (let p = 0; p < n; p++) { const h = n / 2, right = p >= h, i = right ? p - h : p; l.push({ r, p, right, x: right ? 100 - X[r] : X[r], y: ((i + 0.5) / h) * 100 }); } } return l; };
  const link = (k, A, B) => {                                                  // d'un joueur vers la place suivante ; chaque univers a son tracé
    const W = wide(), P = (o) => (W ? [o.x * 10, o.y * 10] : [o.y * 10, o.x * 10]), [a, b] = P(A), [c, d] = P(B);
    if (W) { const m = (a + c) / 2; if (k === "cyber" || k === "polaire") { const s = Math.min(26, Math.abs(d - b)) * Math.sign(d - b), q = 14 * Math.sign(c - a); return `M${a} ${b}H${m - q}L${m} ${b + s}V${d - s}L${m + q} ${d}H${c}`; } if (k === "asie" || k === "soie") return `M${a} ${b}C${m} ${b} ${m} ${d} ${c} ${d}`; return `M${a} ${b}H${m}V${d}H${c}`; }
    const m = (b + d) / 2; if (k === "cyber" || k === "polaire") { const s = Math.min(22, Math.abs(c - a)) * Math.sign(c - a), q = 10 * Math.sign(d - b); return `M${a} ${b}V${m - q}L${a + s} ${m}H${c - s}L${c} ${m + q}V${d}`; } if (k === "asie" || k === "soie") return `M${a} ${b}C${a} ${m} ${c} ${m} ${c} ${d}`; return `M${a} ${b}V${m}H${c}V${d}`;
  };
  function Tree(el, t, pick) {
    let mode = null, N = [], L = [], S = [];
    const build = () => {
      mode = wide(); S = slots(); const c = { x: 50, y: 50 };
      el.innerHTML = `<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">${S.map((s) => { const n = s.r < 3 ? S.find((q) => q.r === s.r + 1 && q.p === s.p >> 1) : c, p = link(t.th.id, s, n); return `<g style="--l:${s.r}"><path class="bs" pathLength="1" d="${p}"/><path class="fl" pathLength="1" d="${p}"/></g>`; }).join("")}</svg>
        ${S.map((s) => `<button type="button" class="nd r${s.r}" style="left:${mode ? s.x : s.y}%;top:${mode ? s.y : s.x}%;--l:${s.r};--i:${s.p % 8}"></button>`).join("")}
        <div class="cu-top"><img src="${cupImg(t.th.id)}" alt="Trophée" draggable="false"><div class="cu-win"></div></div>`;
      N = $$(".nd", el); L = $$("g", el); N.forEach((b, i) => (b.onclick = () => pick(S[i].r, S[i].p >> 1)));
    };
    return { update(v) {
      if (mode !== wide()) build();
      S.forEach((s, i) => {
        const m = v.rounds[s.r][s.p >> 1], id = s.p % 2 ? m.b : m.a, w = C.who(id), out = m.st === "done" && id && m.w !== id, b = N[i];
        const n = m.st === "live" && m.d ? at(m.d, m.ms) : 0, pc = n ? Math.round((m.d.white === id ? chance(m.d, n) : 1 - chance(m.d, n)) * 100) : 0;
        swap(b, `${av(id)}<span class="nm"><b>${esc(nm(id))}</b><small>${id === "me" ? "c'est toi" : id ? fmt(w.elo) : "&nbsp;"}</small></span>`, "pop");
        const c = `nd r${s.r}${id ? "" : " tbd"}${out ? " out" : ""}${m.st === "done" && id && !out ? " won" : ""}${m.st === "live" && id ? " live" : ""}${id === "me" ? " me" : ""}${b.classList.contains("pop") ? " pop" : ""}`; if (b.className !== c) b.className = c;
        b.style.setProperty("--pc", pc / 100); b.setAttribute("aria-label", `${nm(id)}, ${C.ROUND1[s.r]}${m.st === "live" ? ", en direct" : ""}`);
        const g = m.st === "done" && id === m.w && id ? (id === "me" ? "on me" : "on") : m.st === "live" && id ? "live" : ""; if (L[i].getAttribute("class") !== g) L[i].setAttribute("class", g);
      });
      el.classList.toggle("crowned", !!v.champ); swap($(".cu-win", el), v.champ ? `${av(v.champ, "xl")}<b>${esc(nm(v.champ))}</b><span>Champion</span>` : "");
    } };
  }

  // ================================================================== PAGE D'UN TOURNOI (plein écran, dans son univers)
  let PG = null;
  const closePage = () => { if (!PG) return false; if (PG.sp) { PG.sp.off(); return true; } const o = PG.o; PG = null; o.classList.add("out"); setTimeout(() => o.remove(), 260); if (UI.hall) UI.hall(); return true; };
  (E.backHandlers = E.backHandlers || []).push(closePage);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && PG && !$(".cu-vs,.cu-res")) { e.stopPropagation(); closePage(); } }, true);

  UI.open = (key, fast) => {
    const t = C.get(key); if (!t) return E.ui.toast("Ce tournoi est terminé.", "err");
    const go = () => { if (PG) { PG.o.remove(); PG = null; } page(t); };
    if (fast) go(); else { E.vibrate && E.vibrate(12); snd("promote"); intro(t.th, t.name, C.view(t, C.now()).champ ? "Terminé" : t.t > C.now() ? "Bientôt" : RN(C.view(t, C.now()).r), go); }
  };
  function page(t) {
    const o = document.createElement("div"); o.className = "cu-o"; o.dataset.cu = t.th.id; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", t.name);
    o.innerHTML = `<div class="cu-bg" style="background-image:url('${art(t.th.id)}')"></div>${am(t.th.id, 18)}<div class="cu-sc"><div class="cu-h"><button class="cu-x" type="button" aria-label="Retour"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><div><h2>${esc(t.name)}</h2><p></p></div><ol class="cu-st">${C.ROUNDS.map((n) => `<li><i></i><span>${n}</span></li>`).join("")}</ol></div>
      <div class="cu-me" hidden></div><div class="cu-tree"></div><section class="cu-lv"><h3></h3><div class="cu-mb"></div></section></div>`;
    document.body.appendChild(o); $(".cu-x", o).onclick = closePage; new Image().src = cupImg(t.th.id);
    const me = (PG = { o, t, sp: null }), tree = Tree($(".cu-tree", o), t, (r, i) => { const m = C.view(t, C.now()).rounds[r][i]; if (m.d && m.st !== "wait") spect(t, r, i); else if (m.me && m.st === "live") UI.play(); });
    let bds = [], sig = "", was = null;
    const minis = (v) => {
      const l = v.rounds[v.r].filter((m) => m.st === "live" && m.d), k = l.map((m) => m.i).join() + v.r; $(".cu-lv h3", o).textContent = l.length ? (l.length > 1 ? l.length + " parties en direct" : "Une partie en direct") : "";
      if (k !== sig) { sig = k; const box = $(".cu-mb", o), keep = new Map(bds.map((b) => [b.k, b])); bds = l.map((m) => { const kk = m.r + "." + m.i; if (keep.has(kk)) return keep.get(kk); const b = document.createElement("button"); b.type = "button"; b.className = "cu-m"; b.innerHTML = `<span class="pl">${av(m.d.black)}<b>${esc(nm(m.d.black))}</b></span><div></div><span class="pl">${av(m.d.white)}<b>${esc(nm(m.d.white))}</b></span><i class="ev"><u></u></i>`; b.onclick = () => spect(t, m.r, m.i); box.appendChild(b); return { k: kk, el: b, B: Board($("div", b), m.d) }; }); keep.forEach((b, kk) => { if (!bds.some((x) => x.k === kk)) { b.el.classList.add("out"); setTimeout(() => b.el.remove(), 400); } }); }
      l.forEach((m) => { const b = bds.find((x) => x.k === m.r + "." + m.i); if (!b) return; const r = b.el.getBoundingClientRect(); if (r.right < 0 || r.left > innerWidth || r.top > innerHeight) return; const n = at(m.d, m.ms); b.B.to(n); $(".ev u", b.el).style.transform = `scaleY(${chance(m.d, n)})`; });
    };
    live(o, (now) => {
      if (PG !== me || me.sp) return; const v = C.view(t, now), nx = v.starts[v.r + 1], z = C.mine(now), mine = z && z.t.key === t.key;
      swap($(".cu-h p", o), v.champ ? "Terminé" : now < t.t ? `Début dans <b>${T2(t.t - now)}</b>` : v.r < 3 && nx !== Infinity ? `${RN(v.r)} · tour suivant dans <b>${T2(nx - now)}</b>` : RN(v.r));
      $$(".cu-st li", o).forEach((li, i) => { const l = v.rounds[i], d = l.filter((m) => m.st === "done").length / l.length; li.className = now < t.t ? "" : i < v.r || d === 1 ? "ok" : i === v.r ? "on" : ""; $("i", li).style.setProperty("--p", now < t.t ? 0 : d); });
      tree.update(v); minis(v);
      const box = $(".cu-me", o), my = v.my; box.hidden = !my && now >= t.t;
      if (mine) { const opp = z.m && (z.m.a === "me" ? z.m.b : z.m.a); swap(box, z.ready && opp ? `<b>Ton match t'attend</b><span>${C.ROUND1[z.r]} contre ${esc(nm(opp))}, ${fmt(C.who(opp).elo)} Elo. Forfait dans <em></em></span><button type="button" class="cu-go" data-a="play">JOUER</button>` : now < t.t ? `<b>Tu es inscrit</b><span>Ton premier adversaire sera révélé au départ.</span><button type="button" class="cu-gh" data-a="leave">SE RETIRER</button>` : `<b>${z.r ? "Tu es qualifié" : "Le tournoi commence"}</b><span>${C.ROUND1[z.r]} dans <em></em>${opp ? " contre " + esc(nm(opp)) : ""}</span>`); const e = $("em", box); if (e) e.textContent = T2(z.ready ? z.limit - now : z.start - now); }
      else if (my) { const R = Object.keys(my.res).length - 1, c = v.champ === "me"; swap(box, c ? "<b>Tu as gagné ce tournoi</b><span>Le trophée est à toi.</span>" : `<b>Éliminé, ${C.ROUND1[R].toLowerCase()}</b><span>Le tournoi continue sans toi.</span><button type="button" class="cu-gh" data-a="other">AUTRE TOURNOI</button>`); }
      else if (now < t.t) swap(box, C.busy() ? "<b>Tu es déjà dans un autre tournoi</b>" : `<b>Une place t'attend</b><span>Seize joueurs tirés au hasard, de tous les niveaux.</span><button type="button" class="cu-go" data-a="join">S'INSCRIRE</button>`);
      if (was === null) was = v.champ || ""; else if (v.champ && !was) { was = v.champ; if (v.champ !== "me" && !$(".cu-res,.cu-vs,.cu-in")) crown(t, v.champ); }
    });
    $(".cu-me", o).onclick = (e) => { const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a; if (a === "play") UI.play(); if (a === "join") UI.join(t.key); if (a === "leave") { C.leave(); E.ui.toast("Inscription annulée"); } if (a === "other") closePage(); wake(); loop(); };
  }

  // ================================================================== SPECTATEUR
  /** phrase vraie sur un coup : calculée sur la partie elle-même */
  const told = (d, x) => {
    const n = x.j + 1, side = x.j % 2 ? d.black : d.white, o = x.j % 2 ? d.white : d.black, p = (k) => { const c = k ? C.ply(d, k - 1)[2] / 63 : 0.5; return x.j % 2 ? 1 - c : c; }, drop = p(n - 1) - p(n), N = nm(side);
    if (n === d.n) return d.mate ? `Échec et mat. ${N} est qualifié.` : `${nm(d.w === d.a ? d.b : d.a)} abandonne. ${nm(d.w)} est qualifié.`;
    if (d.br && d.br.includes(x.j)) return `Coup brillant ${de(N)} : il offre du matériel.`;
    if (drop > 0.34) return `Grosse gaffe ${de(N)}.`; if (x.prom) return `${N} fait une nouvelle dame.`; if (x.cap && x.cap[1] === "q") return `${N} prend la dame ${de(nm(o))}.`;
    if (drop > 0.2) return `${N} se trompe.`; if (x.castle) return `${N} roque.`; if (x.cap && x.cap[1] === "r") return `${N} prend une tour.`; return "";
  };
  function spect(t, r, i) {
    if (!PG || PG.t.key !== t.key) page(t); if (PG.sp) PG.sp.off(true);
    const m0 = C.view(t, C.now()).rounds[r][i]; if (!m0 || !m0.d) return; const d = m0.d, box = document.createElement("div"); box.className = "cu-sp"; const L0 = [];
    const pl = (id, c) => `<div class="cw-p ${c}">${av(id)}<div><b>${esc(nm(id))}</b><small>${fmt(C.who(id).elo)} Elo</small></div><time></time></div>`;
    box.innerHTML = `<div class="cw-g"><div class="cw-b">${pl(d.black, "pb")}<div class="cw-r"><i class="cw-ev"><u></u></i><div class="cw-bd"></div></div>${pl(d.white, "pw")}</div>
      <aside class="cw-s"><button class="cu-x" type="button" aria-label="Retour à l'arbre"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h3>${C.ROUND1[r]}</h3><p class="cw-l"></p>
        <div class="cw-rp" hidden><button type="button" data-k="0" aria-label="Début"><svg viewBox="0 0 24 24"><path d="M6 5v14M18 5l-9 7 9 7z"/></svg></button><button type="button" data-k="-1" aria-label="Coup précédent"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" data-k="p" class="pp" aria-label="Lecture ou pause"><svg viewBox="0 0 24 24"><path class="pl" d="M8 5l11 7-11 7z"/><path class="pa" d="M8 5v14M16 5v14"/></svg></button><button type="button" data-k="1" aria-label="Coup suivant"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><button type="button" data-k="9" aria-label="Fin"><svg viewBox="0 0 24 24"><path d="M18 5v14M6 5l9 7-9 7z"/></svg></button></div>
        <ul class="cw-f"></ul><div class="cw-act"><button type="button" class="cu-go cw-ce" hidden>CHESS EDIT</button><button type="button" class="cu-gh cw-snd"></button></div><h4>Les autres parties</h4><div class="cw-o"></div></aside></div>`;
    $(".cu-sc", PG.o).hidden = true; PG.o.appendChild(box); PG.o.scrollTop = 0; const B = Board($(".cw-bd", box), d), me = { off: (quiet) => { if (PG) { PG.sp = null; $(".cu-sc", PG.o).hidden = false; } box.remove(); if (!quiet) loop(); } }; PG.sp = me;
    $(".cu-x", box).onclick = () => me.off(); const sb = $(".cw-snd", box), ps = () => (sb.textContent = E.settings.get("cup.sound", true) ? "COUPER LE SON" : "REMETTRE LE SON"); ps(); sb.onclick = () => { E.settings.set("cup.sound", !E.settings.get("cup.sound", true)); ps(); };
    // combat déjà terminé : on le REVOIT depuis le début (lecture, pause, coup par coup) ; terminé ou pas, il part dans le Chess Edit
    const RP = m0.st === "done" ? { base: 0, t0: performance.now(), play: true } : null, rpN = () => (RP.play ? Math.min(d.n, RP.base + Math.floor((performance.now() - RP.t0) / (reduced() ? 1400 : 950))) : RP.base);
    const rpSet = (n, play) => { RP.base = Math.max(0, Math.min(d.n, n)); RP.t0 = performance.now(); RP.play = play && RP.base < d.n; box.classList.toggle("paused", !RP.play); loop(); };
    if (RP) { $(".cw-rp", box).hidden = false; $(".cw-rp", box).onclick = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; const k = b.dataset.k, n = rpN(); if (k === "p") rpSet(n >= d.n ? 0 : n, !RP.play); else rpSet(k === "0" ? 0 : k === "9" ? d.n : n + +k, false); }; }
    const ceB = $(".cw-ce", box); if (E.chessEdit) ceB.onclick = () => { const m = C.view(t, C.now()).rounds[r][i]; if (m.st !== "done") return; closeAll(); UI.edit(t, m); };
    let first = true, ended = false;
    live(box, (now) => {
      const v = C.view(t, now), m = v.rounds[r][i], n = RP ? rpN() : at(d, m.ms), x = B.to(n), ck = clocks(d, RP ? (n ? d.at[n - 1] : 0) : m.ms), lv = m.st === "live";
      if (RP && RP.play && n >= d.n) { RP.base = d.n; RP.play = false; box.classList.add("paused"); }
      if (x && !first) { snd(n === d.n && d.mate ? "mate" : x.prom ? "promote" : x.cap ? "capture" : "move"); const s = told(d, x); if (s) { L0.unshift(s); L0.length = Math.min(L0.length, 5); $(".cw-f", box).innerHTML = L0.map((y) => `<li>${esc(y)}</li>`).join(""); }
        if (d.br && d.br.includes(x.j)) { const bd = $(".cw-bd", box); bd.classList.remove("cu-bri"); void bd.offsetWidth; bd.classList.add("cu-bri"); snd("brilliant"); E.vibrate && E.vibrate([16, 40, 16]); } }
      first = false; $(".cw-ev u", box).style.transform = wide() ? `scaleY(${chance(d, n)})` : `scaleX(${chance(d, n)})`;
      const fin = !lv && (!RP || n >= d.n), run = lv || !fin;
      [".pw", ".pb"].forEach((c, j) => { const e = $(".cw-p" + c, box), id = j ? d.black : d.white; $("time", e).textContent = T2(ck[j]); e.classList.toggle("turn", run && n % 2 === j); e.classList.toggle("won", fin && m.w === id); e.classList.toggle("out", fin && m.w !== id); });
      swap($(".cw-l", box), lv ? `<em>En direct</em> coup ${Math.max(1, Math.ceil(n / 2))}` : RP && n < d.n ? `<em>Revoir</em> coup ${Math.max(1, Math.ceil(n / 2))} sur ${Math.ceil(d.n / 2)}` : `${esc(nm(m.w))} gagne ${d.mate ? "par mat" : "par abandon"}`);
      if (fin !== ended) { ended = fin; box.classList.toggle("end", fin); }
      ceB.hidden = lv || !E.chessEdit;
      const ot = v.rounds.flat().filter((y) => y.d && y.st === "live" && !(y.r === r && y.i === i));
      if (swap($(".cw-o", box), ot.length ? ot.map((y) => `<button type="button" data-r="${y.r}" data-i="${y.i}">${av(y.a)}${av(y.b)}<span>${esc(nm(y.a))}<br>${esc(nm(y.b))}</span></button>`).join("") : `<p>${v.champ ? "Le tournoi est terminé." : "Le tour suivant se prépare."}</p>`)) $$(".cw-o button", box).forEach((b) => (b.onclick = () => spect(t, +b.dataset.r, +b.dataset.i)));
    });
  }
  /** un combat terminé -> enregistrement du Chess Edit (coups, évaluation affichée, brillants), gardé avec les parties importées */
  UI.rec = (t, m) => {
    const d = m.d, c = new Chess(), q = (s) => "abcdefgh"[s % 8] + (1 + (s >> 3)), mv = [], br = d.br || [], k = t.key + "." + m.r + "." + m.i;
    for (let j = 0; j < d.n; j++) {
      const [f, to, w] = C.ply(d, j), x = c.move({ from: q(f), to: q(to), promotion: "q" }); if (!x) break; const p = Math.min(0.995, Math.max(0.005, w / 63));
      mv.push([q(f) + q(to) + (x.promotion ? "q" : ""), x.san, br.includes(j) ? "brilliant" : "good", 0, j === d.n - 1 && d.mate ? (j % 2 ? -10000 : 10000) : Math.round(-260 * Math.log(1 / p - 1)), "", ""]);
    }
    const W = nm(d.white), B = nm(d.black), elo = (id) => { const e = C.who(id).elo; return typeof e === "number" && e > 1 ? e : null; };
    return { t: Date.now(), cup: k, title: t.name + " · " + W + " – " + B, result: nm(m.w) + " gagne " + (d.mate ? "par mat" : "par abandon"), plies: mv.length, brill: br.length, pw: W, pb: B, pwElo: elo(d.white), pbElo: elo(d.black), me: null, imported: true, pgn: c.pgn(), ch: [], mv };
  };
  UI.edit = (t, m) => {
    const l = E.settings.get("chessedit.imports", []), k = t.key + "." + m.r + "." + m.i; let rec = l.find((x) => x.cup === k);
    if (!rec) { rec = UI.rec(t, m); E.settings.set("chessedit.imports", l.concat([rec]).slice(-12)); }
    E.chessEdit.open(rec);
  };
  UI.watch = (key, r, i) => { const t = C.get(key); if (!t) return; intro(t.th, t.name, C.ROUND1[r], () => { if (PG) { PG.o.remove(); PG = null; } page(t); spect(t, r, i); }); };

  // ================================================================== LE JOUEUR
  UI.join = (key) => { const err = C.join(key), t = C.get(key); if (err) return E.ui.toast("Inscription impossible : " + err, "err"); E.vibrate && E.vibrate([20, 40, 60]); snd("promote"); E.ui.toast(`Inscrit : ${t.name}`, "ok"); guard(); wake(); loop(); if (UI.hall) UI.hall(); };
  const defisApi = () => { const e = $("#app-arena") || $("#tool-defis .suite-body"); return (e && e._api) || null; };
  const playing = () => { const a = defisApi(); return !!(a && a.g && !a.g.over && a.g.o && a.g.o.ranked && $("#df-game") && !$("#df-game").hidden); };

  /** appel du joueur, visible partout dans l'application ; forfait au bout de dix minutes */
  let gv = 0;
  const guard = () => { if (gv) return; gv = setInterval(tick, 1000); tick(); };
  const tick = () => {
    if (!C.busy()) { clearInterval(gv); gv = 0; $$(".cu-call").forEach((x) => x.remove()); return; } if (document.hidden) return;
    const f = C.tick(); if (f) { const t = C.get(f.cup); E.ui.toast(`Forfait : tu n'as pas joué ton match (${t ? t.name : "tournoi"})`, "err", 5000); if (UI.hall) UI.hall(); return; }
    const z = C.mine(), show = z && z.ready && z.m && !playing() && !$(".cu-vs,.cu-res,.cu-in") && !(PG && PG.t.key === z.t.key && !PG.sp); let c = $(".cu-call");
    if (!show) { if (c) c.remove(); return; } const opp = z.m.a === "me" ? z.m.b : z.m.a, k = z.t.key + z.r;
    if (!c || c.dataset.k !== k) { if (c) c.remove(); c = document.createElement("div"); c.className = "cu-call"; c.dataset.k = k; c.dataset.cu = z.t.th.id; c.setAttribute("role", "status"); c.innerHTML = `${av(opp)}<div><b>${C.ROUND1[z.r]} : à toi de jouer</b><span>contre ${esc(nm(opp))}, forfait dans <em></em></span></div><button type="button" class="cu-go">JOUER</button>`; document.body.appendChild(c); $("button", c).onclick = () => UI.play(); E.vibrate && E.vibrate([40, 60, 40]); snd("promote"); }
    $("em", c).textContent = T2(z.limit - C.now());
  };

  /** lance (ou reprend) la partie du joueur : face-à-face dans l'univers du tournoi, puis l'échiquier */
  UI.play = () => {
    const z = C.mine(); if (!z || !z.ready || !z.m || $(".cu-vs")) return; const opp = C.who(z.m.a === "me" ? z.m.b : z.m.a), col = z.my.col || (Math.random() < 0.5 ? "w" : "b"), CN = { w: "Blancs", b: "Noirs" };
    const other = E.settings.get("rank.live", null); if (other && other.n) return E.ui.toast("Termine d'abord ta partie classée.", "err");
    const a0 = defisApi(), lv = a0 && a0.rankedLive(true); if (lv && lv !== "ici") { closeAll(); return E.withDefis((a) => a.resume(lv)); }
    C.setCol(col); const o = document.createElement("div"); o.className = "cu-vs"; o.dataset.cu = z.t.th.id;
    o.innerHTML = `<div class="cu-bg" style="background-image:url('${art(z.t.th.id)}')"></div>${am(z.t.th.id, 14)}<div class="v-p a">${av("me", "xl")}<b>${esc(meName())}</b><span>${CN[col]}</span></div><div class="v-c"><img src="${cupImg(z.t.th.id)}" alt=""><b>${C.ROUND1[z.r]}</b><span>${esc(z.t.name)}</span></div><div class="v-p b">${av(opp.id, "xl")}<b>${esc(opp.name)}</b><span>${fmt(opp.elo)} Elo, ${CN[col === "w" ? "b" : "w"]}</span></div><div class="v-l"><i></i></div>`;
    document.body.appendChild(o); $$(".cu-call").forEach((x) => x.remove()); snd("promote"); const t0 = Date.now();
    E.withDefis((a) => setTimeout(() => { closeAll(); a.launch(opp.id, { color: col, elo: 1200, pow: 100, boss: "eto", tc: "rapid", ranked: { id: opp.id, name: opp.name, elo: opp.elo, cup: z.t.key } }); setTimeout(() => { o.classList.add("out"); setTimeout(() => o.remove(), 320); }, 120); }, Math.max(0, (reduced() ? 900 : 3200) - (Date.now() - t0))));
  };
  const closeAll = () => { if (PG) { PG.o.remove(); PG = null; } };

  /** fin de la partie du joueur (appelé par js/m_defis.js) */
  UI.result = (r) => {
    $$(".cu-res").forEach((x) => x.remove()); const t = C.get(r.cup); if (!t) return; if (r.champ) return crown(t, "me", r);
    const o = document.createElement("div"); o.className = "cu-res " + (r.again ? "again" : r.w ? "win" : "lose"); o.dataset.cu = t.th.id; o.setAttribute("role", "dialog");
    o.innerHTML = `<div class="cu-bg" style="background-image:url('${art(t.th.id)}')"></div>${r.w ? am(t.th.id, 18) : ""}<div class="r-c"><h2>${r.again ? "Nulle" : r.w ? "Qualifié" : "Éliminé"}</h2><p>${r.again ? "On rejoue, couleurs inversées." : r.w ? `${esc(r.opp)} est battu. Prochain tour : ${C.ROUNDS[r.r + 1].toLowerCase()}.` : `${esc(r.opp)} passe. Le tournoi continue sans toi.`}</p>
      <ol class="r-st">${C.ROUNDS.map((n, i) => `<li class="${i < r.r || (i === r.r && r.w) ? "ok" : i === r.r && !r.again ? "ko" : ""}"><i></i><span>${n}</span></li>`).join("")}</ol>
      ${r.gain || r.prize ? `<div class="r-g">${E.eco.coin(28)}<b>+${fmt((r.gain || 0) + (r.prize || 0))}</b>${r.prize ? `<span>dont ${r.prize} de prime</span>` : ""}</div>` : ""}
      <div class="r-b">${r.again ? '<button class="cu-go" data-a="play">REJOUER</button>' : `<button class="cu-go" data-a="tree">${r.w ? "VOIR L'ARBRE" : "REGARDER LA SUITE"}</button>${r.w ? "" : '<button class="cu-gh" data-a="hall">AUTRE TOURNOI</button>'}`}<button class="cu-gh" data-a="see">BILAN DE LA PARTIE</button></div></div>`;
    document.body.appendChild(o); if (r.w) { E.vibrate && E.vibrate([40, 60, 120]); snd("brilliant"); }
    o.onclick = (e) => { const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a; o.classList.add("out"); setTimeout(() => o.remove(), 280); if (a === "see") return; home(); if (a === "play") UI.play(); if (a === "tree") UI.open(t.key); if (a === "hall") goHall(); };
  };
  const home = () => { if (E.gameReview && E.gameReview.close) E.gameReview.close(); const a = defisApi(); if (a) a.home(); };
  const goHall = () => { if ($("#app-cups")) E.suite.open("cups"); else { E.ui.go("tools"); E.modules.open("cups"); } };

  /** remise du trophée */
  function crown(t, id, r) {
    $$(".cu-res").forEach((x) => x.remove()); const o = document.createElement("div"), mine = id === "me"; o.className = "cu-res crown"; o.dataset.cu = t.th.id; o.setAttribute("role", "dialog");
    o.innerHTML = `<div class="cu-bg" style="background-image:url('${art(t.th.id)}')"></div><div class="c-ry" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>${am(t.th.id, 26)}<div class="r-c"><img class="c-t" src="${cupImg(t.th.id)}" alt="Trophée">${mine ? "" : av(id, "xl")}<h2>${mine ? "Champion" : esc(nm(id))}</h2><p>${mine ? `${esc(t.name)} est à toi.` : `remporte ${esc(t.name)}.`}</p>
      ${r ? `<div class="r-g">${E.eco.coin(28)}<b>+${fmt((r.gain || 0) + (r.prize || 0))}</b><span>dont ${r.prize} pour le titre</span></div>` : ""}<div class="r-b"><button class="cu-go" data-a="${r ? "tree" : "x"}">${r ? "VOIR L'ARBRE" : "CONTINUER"}</button></div></div>`;
    document.body.appendChild(o); snd("brilliant"); if (mine && E.vibrate) E.vibrate([60, 60, 60, 60, 200]);
    o.onclick = (e) => { const b = e.target.closest("[data-a]"); if (!b) return; o.classList.add("out"); setTimeout(() => o.remove(), 280); if (b.dataset.a === "tree") { home(); UI.open(t.key); } };
  }
  UI._crown = crown;

  // ================================================================== LE HALL
  const best = (a, now) => { let o = null; a.live.forEach((t) => { const v = C.view(t, now); v.rounds[v.r].forEach((m) => { if (m.st !== "live" || !m.d) return; const left = m.d.len - m.ms, s = v.r * 4000 + Math.min(C.who(m.a).elo, C.who(m.b).elo) + (left < 25e3 ? -9000 : 0); if (!o || s > o.s) o = { t, m, v, s }; }); }); return o; };      // rencontre la plus avancée, entre les plus forts
  E.suite.register({
    id: "cups", group: "chess", title: "Tournois", sub: "Seize joueurs, un trophée",
    icon: '<path d="M4 4h5v5h6M4 20h5v-5M15 9v6H9M15 12h5"/>',
    onShow() { wake(); },
    build(el) {
      el.innerHTML = `<div class="cu"><section class="cu-hero"></section><div class="cu-tk" aria-live="off"><b>Direct</b><div></div></div>
        <div class="cu-cols"><div><h2>En cours</h2><div class="cu-g lv"></div></div><div><h2>Bientôt</h2><div class="cu-g so"></div></div></div>
        <section class="cu-pa"><h2>Derniers combats</h2><div class="cu-pl"></div></section>
        <div class="cu-cols b"><div><h2>Titres, dernières 24 heures</h2><ol class="cu-rk"></ol></div><div><h2>Ton palmarès</h2><div class="cu-pm"></div></div></div></div>`;
      const H = $(".cu-hero", el); let hk = "", hb = null, hold = 0, tk = 0, slow = 0;
      const hero = (now, a) => {
        const z = C.mine(now);
        if (z) {
          const k = "me" + z.t.key + z.r + z.ready; if (k === hk) { const e = $("em", H); if (e) e.textContent = T2((z.ready ? z.limit : z.start) - now); return; } hk = k; hb = null; const opp = z.m && (z.m.a === "me" ? z.m.b : z.m.a);
          H.dataset.cu = z.t.th.id; H.innerHTML = `<div class="cu-bg" style="background-image:url('${art(z.t.th.id)}')"></div>${am(z.t.th.id, 12)}<div class="h-t"><small>Ton tournoi</small><h1>${esc(z.t.name)}</h1><p>${z.ready && opp ? `${C.ROUND1[z.r]} contre ${esc(nm(opp))}. Forfait dans <em></em>` : z.start === Infinity ? C.ROUND1[z.r] : `${C.ROUND1[z.r]} dans <em></em>`}</p><div class="h-b">${z.ready && opp ? '<button class="cu-go" data-play>JOUER</button>' : ""}<button class="${z.ready ? "cu-gh" : "cu-go"}" data-open="${z.t.key}">VOIR L'ARBRE</button></div></div><div class="h-v">${opp ? av(opp, "xl") : `<img src="${cupImg(z.t.th.id)}" alt="">`}</div>`; return;
        }
        const ok = hb && now < hold && hb.m && (() => { const m = C.view(hb.t, now).rounds[hb.m.r][hb.m.i]; hb.m = m; return now < m.e + 6000; })();
        if (!ok) {
          const b = best(a, now), n = a.soon[0], k = b ? b.t.key + b.m.r + b.m.i : "s" + (n ? n.key : ""); if (k !== hk) { hk = k; hold = now + 100e3; const t = b ? b.t : n; if (!t) return; H.dataset.cu = t.th.id;
            H.innerHTML = `<div class="cu-bg" style="background-image:url('${art(t.th.id)}')"></div>${am(t.th.id, 12)}<div class="h-t"><small>${b ? C.ROUND1[b.m.r] + ", en direct" : "Prochain tournoi"}</small><h1>${esc(t.name)}</h1><p>${b ? `${esc(nm(b.m.a))} contre ${esc(nm(b.m.b))}` : "Les inscriptions sont ouvertes."}</p><div class="h-b">${b ? `<button class="cu-go" data-w="${t.key},${b.m.r},${b.m.i}">REGARDER</button>` : ""}<button class="cu-gh" data-open="${t.key}">VOIR L'ARBRE</button></div></div><div class="h-v">${b ? '<div class="h-bd"><div></div></div>' : `<img src="${cupImg(t.th.id)}" alt="">`}</div>`;
            hb = b ? { t, m: b.m, B: Board($(".h-bd div", H), b.m.d) } : null; } else hold = now + 30e3;
        }
        if (hb) hb.B.to(at(hb.m.d, hb.m.ms));
      };
      const grid = (box, l, html) => { const K = l.map((t) => t.key); $$("[data-key]", box).forEach((x) => { if (!K.includes(x.dataset.key) && !x.classList.contains("out")) { x.classList.add("out"); setTimeout(() => x.remove(), 350); } }); l.forEach((t) => { let c = $(`[data-key="${t.key}"]`, box); if (!c) { c = document.createElement("article"); c.className = "cu-c"; c.dataset.key = t.key; c.dataset.cu = t.th.id; c.innerHTML = `<div class="cu-bg" style="background-image:url('${art(t.th.id)}')"></div><div class="c-b"></div>`; box.appendChild(c); } html(t, c); }); };
      const paint = (now) => {
        const a = C.at(now); hero(now, a);
        a.soon.forEach((t) => { const e = $(`.so [data-key="${t.key}"] time`, el); if (e) e.textContent = T2(t.t - now); });
        if (now - slow < 1500 && slow) return; slow = now;
        grid($(".lv", el), a.live.slice().sort((x, y) => y.t - x.t), (t, c) => { const v = C.view(t, now), l = v.rounds[v.r], n = l.filter((m) => m.st === "live").length, al = l.flatMap((m) => (m.st === "done" ? [m.w] : [m.a, m.b])).filter(Boolean);
          swap($(".c-b", c), `<button type="button" data-open="${t.key}" aria-label="Ouvrir ${esc(t.name)}"></button><h3>${esc(t.name)}</h3><p>${v.champ ? `${esc(nm(v.champ))} est champion` : RN(v.r) + (n ? `, ${n} partie${n > 1 ? "s" : ""} en direct` : ", tour suivant dans un instant")}</p><div class="fc">${al.slice(0, 8).map((id) => av(id)).join("")}${al.length > 8 ? `<span>+${al.length - 8}</span>` : ""}</div><div class="sg">${[0, 1, 2, 3].map((i) => `<i class="${v.champ || i < v.r ? "ok" : i === v.r ? "on" : ""}"></i>`).join("")}</div>`); });
        grid($(".so", el), a.soon, (t, c) => { const en = C.entrants(t, now), mine = en.includes("me"), top = Math.max(...t.p.map((x) => C.who(x).elo)); c.classList.toggle("mine", mine);
          if (swap($(".c-b", c), `<h3>${esc(t.name)}</h3><time></time><div class="fc">${en.map((id) => av(id)).join("")}${'<span class="cu-av no"></span>'.repeat(16 - en.length)}</div><p>${en.length} inscrit${en.length > 1 ? "s" : ""} sur 16</p>${mine ? '<button type="button" class="cu-gh" data-leave>SE RETIRER</button>' : `<button type="button" class="cu-go" data-join="${t.key}"${C.busy() ? " disabled" : ""}>S'INSCRIRE</button>`}`)) $("time", c).textContent = T2(t.t - now); });
        const fd = C.feed(now, 10); if (fd.length) { const f = fd[Math.floor(tk++ / 3) % fd.length]; swap($(".cu-tk div", el), `<button type="button" data-w="${f.t.key},${f.m.r},${f.m.i}">${esc(nm(f.w))} ${f.r === 3 ? "remporte " + esc(f.t.name) + " contre " + esc(nm(f.l)) : "élimine " + esc(nm(f.l)) + ", " + C.ROUND1[f.r].toLowerCase()}</button>`, "slide"); }
        swap($(".cu-pl", el), C.feed(now, 12).map((f) => { const d = f.m.d, b = d && d.br && d.br.length; return `<button type="button" class="cu-pc${b ? " br" : ""}" data-w="${f.t.key},${f.m.r},${f.m.i}" data-cu="${f.t.th.id}"><span class="pv">${av(f.w)}${av(f.l)}</span><span class="tx"><b>${esc(nm(f.w))}</b> bat ${esc(nm(f.l))}<small>${esc(f.t.name)}, ${C.ROUND1[f.r].toLowerCase()}${d ? `, ${Math.ceil(d.n / 2)} coups${d.mate ? ", mat" : ""}` : ""}</small></span>${b ? `<em>${b} brillant${b > 1 ? "s" : ""}</em>` : ""}<i aria-hidden="true">▶</i></button>`; }).join("") || "<p>Les premiers combats se terminent dans quelques minutes.</p>");
        swap($(".cu-rk", el), C.circuit(now).slice(0, 8).map(([id, n, f], i) => `<li><b>${i + 1}</b>${av(id)}<span>${esc(nm(id))}<small>${f ? f + " finale" + (f > 1 ? "s" : "") + " perdue" + (f > 1 ? "s" : "") : "jamais battu en finale"}</small></span><em>${n} titre${n > 1 ? "s" : ""}</em></li>`).join("") || "<li><span>Premier titre de la journée dans quelques minutes.</span></li>");
        const h = C.hist(), w = h.filter((x) => x.r === 4);
        swap($(".cu-pm", el), h.length ? `<div class="tr">${w.length ? w.slice(0, 12).map((x) => `<img src="${cupImg(x.th)}" alt="${esc(x.n)}" title="${esc(x.n)}">`).join("") : "<p>Aucun trophée pour l'instant.</p>"}</div><ul>${h.slice(0, 6).map((x) => `<li><span>${esc(x.n)}<small>${x.r === 4 ? "finale gagnée contre " + esc(nm(x.opp)) : "battu par " + esc(nm(x.opp))}</small></span><em>${x.r === 4 ? "Champion" : C.ROUND1[x.r]}</em></li>`).join("")}</ul>` : "<p>Inscris-toi à un tournoi : ton parcours s'affichera ici.</p>");
      };
      UI.hall = () => { slow = 0; hk = ""; hb = null; wake(); if (seen(el)) paint(C.now()); };
      el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const D = b.dataset; if (D.open) UI.open(D.open); else if ("play" in D) UI.play(); else if (D.join) UI.join(D.join); else if ("leave" in D) { C.leave(); E.ui.toast("Inscription annulée"); UI.hall(); } else if (D.w) { const [k, r, i] = D.w.split(","); UI.watch(k, +r, +i); } });
      const at0 = E.settings.get("cup.live", null); if (at0) { const a = defisApi(), x = a ? a.rankedLive(true) : E.settings.get("defi.live", null); if (!(x === "ici" || (x && x.o && x.o.ranked && x.o.ranked.cup))) { const f = C.forfeit(); if (f) E.ui.toast(`Match de tournoi non terminé contre ${f.name} : éliminé`, "err", 4500); } }
      live(el, paint);
    },
  });
  // l'onglet redevient visible : l'horloge repart (un module affiché ne prévient pas toujours)
  setInterval(() => { if (!iv && !document.hidden && subs.size) loop2(); }, 1200);
  const loop2 = () => { for (const s of subs) if (s.el.isConnected && seen(s.el)) return wake(); };
  E.on("settings", (k) => { if (k === "cup.mine" && C.busy()) guard(); });
  if (C.busy()) guard();
})();
