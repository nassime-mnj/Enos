"use strict";
// SCHÉMAS ANIMÉS des cours vidéo (cours.js) : ce qu'ETO explique, dessiné et synchronisé avec sa voix.
// Une scène peut avoir « fig » (un schéma ou une liste de schémas) et « ann » (flèches sur les lignes de code).
// Chaque élément a « at » (apparition) et « until » (disparition) : un nombre de 0 à 1 (part de la scène écoulée)
// ou, mieux, un MOT DU TEXTE DIT (« say ») : l'élément apparaît quand ETO prononce ce mot ("mot@2" = 2e occurrence).
// Types : arr (tableau : cases, indices, flèches i / j, échanges, zones), graph (cases mémoire, pointeurs, maillons, arbres),
//         bits (rangées de bits), flow (étapes reliées par des flèches), stack (pile d'appels récursifs), vs (faux / juste), tbl (tableau).
(() => {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const F = (window.COURS_FIG = { missing: [] });
  let SAY = "";

  // ---------------------------------------------------------------- temps : nombre ou mot du texte dit
  function when(at, dflt) {
    if (at == null) return dflt;
    if (typeof at === "number") return at;
    const [w, nn] = String(at).split("@"), low = SAY.toLowerCase(), n = +nn || 1;
    let k = -1;
    for (let i = 0; i < n; i++) { k = low.indexOf(w.toLowerCase(), k + 1); if (k < 0) { F.missing.push(at); return dflt; } }
    return Math.max(0, (k - 4) / SAY.length);                    // un souffle avant le mot : le dessin arrive avec la parole
  }
  const T = (o, d0) => { const a = when(o && o.at, d0 || 0), u = when(o && o.until, 9); return ` data-a="${a.toFixed(3)}" data-u="${u.toFixed(3)}"`; };
  // valeurs qui changent : chaque valeur reste jusqu'à la suivante
  function chain(base, changes) {
    const out = [{ v: base, at: 0 }].concat(changes.map((c) => ({ v: c.v, at: c.at, c: c.c })));
    return out.map((o, i) => Object.assign({}, o, { until: out[i + 1] ? out[i + 1].at : o.until }));
  }

  // ---------------------------------------------------------------- primitives SVG
  const R = (x, y, w, h, cls, t, rx) => `<rect class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx == null ? 5 : rx}"${t || ""}/>`;
  const X = (x, y, s, cls, t, anchor) => `<text class="${cls || ""}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor || "middle"}"${t || ""}>${esc(s)}</text>`;
  function A(x1, y1, x2, y2, cls, t, bend) {
    let d;
    if (bend) { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1; d = `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${(mx - (dy / L) * bend).toFixed(1)} ${(my + (dx / L) * bend).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`; }
    else d = `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`;
    return `<path class="f-ar ${cls || ""}" d="${d}" marker-end="url(#fa)" pathLength="1"${t || ""}/>`;
  }
  const svg = (w, h, body) => `<svg class="f-svg" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" style="max-width:${Math.min(560, w * 1.55).toFixed(0)}px"><defs><marker id="fa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="f-head"/></marker></defs>${body}</svg>`;

  // ---------------------------------------------------------------- tableau
  function arr(f) {
    const n = f.cells.length, cw = f.cw || Math.min(42, Math.floor(300 / n)), ch = 32, top = (f.marks || []).some((m) => !m.low) ? 36 : 10, lowM = (f.marks || []).some((m) => m.low);
    const W = 340, x0 = (W - n * cw) / 2 + (f.name ? 14 : 0), cx = (i) => x0 + i * cw + cw / 2, o = [];
    const by = top + ch + (f.idx === false ? 6 : 18) + (lowM ? 30 : 0);
    o.push(`<g${T(f)}>`);
    if (f.name) o.push(X(x0 - 8, top + ch / 2 + 5, f.name, "f-name", "", "end"));
    f.cells.forEach((v, i) => o.push(R(x0 + i * cw, top, cw, ch, "f-cell" + (f.zero && f.zero.includes(i) ? " f-z" : ""), "", 0)));
    (f.hi || []).forEach((h) => [].concat(h.i).forEach((i) => o.push(R(x0 + i * cw + 2, top + 2, cw - 4, ch - 4, "f-hi f-" + (h.c || "hot"), T(h), 3))));
    f.cells.forEach((v, i) => chain(v, (f.set || []).filter((s) => s.i === i)).forEach((s) => o.push(X(cx(i), top + ch / 2 + 5, s.v, "f-v" + (s.c ? " f-" + s.c : ""), T(s)))));
    if (f.idx !== false) f.cells.forEach((v, i) => o.push(X(cx(i), top + ch + 13, i, "f-idx")));
    const mk = {};
    (f.marks || []).forEach((m) => (mk[m.l] = mk[m.l] || []).push(m));
    Object.values(mk).forEach((ms) => ms.forEach((m, k) => {
      const u = m.until != null ? m : Object.assign({}, m, { until: ms[k + 1] && ms[k + 1].at });
      const x = m.i === n ? x0 + n * cw + 8 : cx(m.i), c = "f-mk f-" + (m.c || "acc"), yb = top + ch + (f.idx === false ? 0 : 14);
      o.push(m.low ? `<g${T(u)}>${A(x, yb + 18, x, yb + 3, c)}${X(x, yb + 30, m.l, c + " f-ml")}</g>` : `<g${T(u)}>${X(x, top - 22, m.l, c + " f-ml")}${A(x, top - 17, x, top - 3, c)}</g>`);
    }));
    let y = by;
    (f.brk || []).forEach((b) => { const a = x0 + b.from * cw + 3, z = x0 + (b.to + 1) * cw - 3, yy = y + (b.row || 0) * 24; o.push(`<g${T(b)}><path class="f-brk f-${b.c || "acc"}" d="M${a} ${yy} v6 H${z} v-6"/>${X((a + z) / 2, yy + 19, b.l || "", "f-bl f-" + (b.c || "acc"))}</g>`); });
    if (f.brk) y += 24 * (1 + Math.max(...f.brk.map((b) => b.row || 0)));
    (f.swap || []).forEach((s) => { const a = cx(s.a), b = cx(s.b), yy = y + 4; o.push(`<g${T(s)}>${A(a, yy, b, yy, "f-sw", "", -Math.min(26, Math.abs(b - a) / 2.2))}${A(b, yy, a, yy, "f-sw", "", -Math.min(26, Math.abs(b - a) / 2.2))}</g>`); });
    if (f.swap) y += 26;
    (f.notes || []).forEach((t) => { if (!t.same) y += 18; o.push(X(W / 2, y - 6, t.t, "f-note f-" + (t.c || "mut"), T(t))); });
    o.push("</g>");
    return svg(W, y + 4, o.join(""));
  }

  // ---------------------------------------------------------------- cases mémoire, pointeurs, maillons, arbres
  const KIND = { var: { w: 70, h: 30 }, node: { w: 66, h: 28 }, tree: { r: 15 }, lbl: {}, null: {}, txt: {} };
  function graph(f) {
    const cw = f.cw || 96, rh = f.rh || 70, pad = 14, N = {}, o = [];
    const ns = f.nodes.map((n) => Object.assign({ kind: f.kind || "var" }, n));
    const maxc = Math.max(...ns.map((n) => n.c || 0)), maxr = Math.max(...ns.map((n) => n.r || 0));
    const W = Math.max(340, pad * 2 + (maxc + 1) * cw), H = pad * 2 + (maxr + 1) * rh - (f.tight ? rh * 0.25 : 0);
    const off = (W - (pad * 2 + (maxc + 1) * cw)) / 2;
    ns.forEach((n) => {
      const x = off + pad + (n.c || 0) * cw + cw / 2, y = pad + (n.r || 0) * rh + rh / 2, k = KIND[n.kind] || {};
      const s = n.kind === "lbl" || n.kind === "null" || n.kind === "txt" ? { hw: String(n.v || n.n || "NULL").length * 3.9 + 4, hh: 9 } : n.kind === "tree" ? { r: k.r } : { hw: (n.w || k.w) / 2, hh: k.h / 2 };
      N[n.id] = Object.assign({ x, y }, s, { n });
    });
    o.push(`<g${T(f)}>`);
    // flèches d'abord (sous les cases)
    (f.edges || []).forEach((e) => {
      const a = N[e.from], b = N[e.to];
      if (!a || !b) return;
      let x1 = a.x, y1 = a.y;
      if (a.n.kind === "node") x1 = a.x + a.hw - 12;
      const dx = b.x - x1, dy = b.y - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const clip = (p, sgn) => (p.r ? p.r + 3 : Math.min(p.hw / Math.max(1e-6, Math.abs(ux)), p.hh / Math.max(1e-6, Math.abs(uy))) + 3) * sgn;
      if (a.n.kind !== "node") { const t = clip(a, 1); x1 += ux * t; y1 += uy * t; }
      const t2 = clip(b, 1), x2 = b.x - ux * t2, y2 = b.y - uy * t2;
      o.push(`<g${T(e)}>${A(x1, y1, x2, y2, "f-" + (e.c || "ptr"), "", e.bend)}${e.l ? X((x1 + x2) / 2 + (e.lx || 0), (y1 + y2) / 2 - 6 + (e.ly || 0), e.l, "f-el f-" + (e.c || "ptr")) : ""}</g>`);
    });
    ns.forEach((n) => {
      const p = N[n.id], c = n.c2 ? " f-" + n.c2 : "";
      o.push(`<g${T(n)}>`);
      if (n.kind === "var") {
        o.push(R(p.x - p.hw, p.y - p.hh, p.hw * 2, p.hh * 2, "f-cell f-var" + c));
        if (n.n) o.push(n.nl ? X(p.x - p.hw - 7, p.y + 4, n.n, "f-name", "", "end") : X(p.x, p.y - p.hh - 6, n.n, "f-name"));
        if (n.a) o.push(X(p.x, p.y + p.hh + 13, n.a, "f-addr"));
      } else if (n.kind === "node") {
        o.push(R(p.x - p.hw, p.y - p.hh, p.hw * 2, p.hh * 2, "f-cell f-node" + c), `<line class="f-sep" x1="${(p.x + p.hw - 24).toFixed(1)}" y1="${(p.y - p.hh).toFixed(1)}" x2="${(p.x + p.hw - 24).toFixed(1)}" y2="${(p.y + p.hh).toFixed(1)}"/>`,
          `<circle class="f-dot" cx="${(p.x + p.hw - 12).toFixed(1)}" cy="${p.y.toFixed(1)}" r="3"/>`);
        if (n.n) o.push(X(p.x, p.y - p.hh - 6, n.n, "f-name"));
      } else if (n.kind === "tree") o.push(`<circle class="f-cell f-tree${c}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r}"/>`);
      else if (n.kind === "null") o.push(X(p.x, p.y + 5, n.v || "NULL", "f-null"));
      else o.push(X(p.x, p.y + 5, n.v, (n.kind === "lbl" ? "f-lbl" : "f-note") + c));
      if (n.kind === "var" || n.kind === "node" || n.kind === "tree") {
        const vx = n.kind === "node" ? p.x - 12 : p.x;
        chain(n.v == null ? "" : n.v, (f.set || []).filter((s) => s.id === n.id)).forEach((s) => o.push(X(vx, p.y + 5, s.v, "f-v" + (s.c ? " f-" + s.c : ""), T(s))));
      }
      o.push("</g>");
    });
    (f.hi || []).forEach((h) => { const p = N[h.id]; if (!p) return; o.push(p.r ? `<circle class="f-ring f-${h.c || "hot"}" cx="${p.x}" cy="${p.y}" r="${p.r + 4}"${T(h)}/>` : R(p.x - p.hw - 4, p.y - p.hh - 4, p.hw * 2 + 8, p.hh * 2 + 8, "f-ring f-" + (h.c || "hot"), T(h), 8)); });
    let hy = H;
    (f.notes || []).forEach((t) => { if (t.y == null && !t.same) hy += 18; o.push(X(t.x != null ? t.x : W / 2, t.y != null ? t.y : hy - 6, t.t, "f-note f-" + (t.c || "mut"), T(t))); });
    o.push("</g>");
    return svg(W, hy + 2, o.join(""));
  }

  // ---------------------------------------------------------------- bits
  function bits(f) {
    const bw = 22, lw = f.lw || 92, W = 340, x0 = Math.max(4, (W - lw - 8 * bw - 70) / 2) + lw, o = [`<g${T(f)}>`];
    let y = 8;
    if (f.pos !== false) { for (let i = 0; i < 8; i++) o.push(X(x0 + i * bw + bw / 2, y + 9, 7 - i, "f-idx")); y += 14; }
    f.rows.forEach((r) => {
      const b = r.b.replace(/\s/g, ""), hi = new Set((r.hi || []).map((i) => 7 - i));
      o.push(`<g${T(r)}>`, X(x0 - 10, y + 17, r.l, "f-name f-" + (r.c || "tx"), "", "end"));
      for (let i = 0; i < b.length; i++) o.push(R(x0 + i * bw, y + 2, bw - 2, 22, "f-bit" + (b[i] === "1" ? " on" : "") + (hi.has(i) ? " f-hb" : ""), "", 3), X(x0 + i * bw + bw / 2 - 1, y + 18, b[i], "f-bv"));
      if (r.r) o.push(X(x0 + 8 * bw + 8, y + 17, r.r, "f-res f-" + (r.c || "tx"), "", "start"));
      o.push("</g>"); y += 30;
    });
    (f.notes || []).forEach((t) => { if (!t.same) y += 18; o.push(X(W / 2, y - 6, t.t, "f-note f-" + (t.c || "mut"), T(t))); });
    o.push("</g>");
    return svg(W, y + 4, o.join(""));
  }

  // ---------------------------------------------------------------- HTML : étapes, pile d'appels, faux / juste, tableau
  const ic = (c) => ({ bad: "✗", ok: "✓", warn: "⚠", hot: "★" }[c] || "");
  function flow(f) {
    return `<div class="f-flow ${f.dir === "col" ? "col" : ""}"${T(f)}>${f.items.map((it, i) => `${i && f.sep !== false ? `<span class="f-fa"${T(it)}>${f.dir === "col" ? "↓" : "➜"}</span>` : ""}<div class="f-fi f-${it.c || "box"}"${T(it)}>${it.c && ic(it.c) ? `<i>${ic(it.c)}</i>` : ""}<b>${esc(it.t)}</b>${it.s ? `<small>${esc(it.s)}</small>` : ""}</div>`).join("")}</div>`;
  }
  function stack(f) {
    return `<div class="f-stack"${T(f)}>${f.frames.map((fr, i) => `<div class="f-fr" style="margin-left:${i * 14}px"${T(fr)}><code>${esc(fr.t)}</code>${fr.w ? `<small>${esc(fr.w)}</small>` : ""}${fr.r != null ? `<span class="f-ret"${T({ at: fr.rAt, until: fr.until })}>↩ ${esc(fr.r)}</span>` : ""}</div>`).join("")}</div>`;
  }
  function vs(f) {
    const card = (k, o) => `<div class="f-vc f-${k}"${T(o)}><div class="f-vh"><i>${k === "bad" ? "✗" : "✓"}</i>${esc(o.h)}</div>${o.c ? `<pre>${esc(o.c)}</pre>` : ""}${o.s ? `<small>${esc(o.s)}</small>` : ""}</div>`;
    return `<div class="f-vs"${T(f)}>${card("bad", f.bad)}${card("ok", f.good)}</div>`;
  }
  function tbl(f) {
    return `<table class="f-tbl"${T(f)}>${f.head ? `<tr>${f.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>` : ""}${f.rows.map((r) => `<tr class="${r.c ? "f-" + r.c : ""}"${T(r)}>${r.v.map((v, i) => `<td${i ? "" : ' class="k"'}>${esc(v)}</td>`).join("")}</tr>`).join("")}</table>`;
  }
  const TYPES = { arr, graph, bits, flow, stack, vs, tbl };

  // ---------------------------------------------------------------- scène : schéma(s), flèches sur le code, points qui arrivent avec la voix
  F.when = (say, at) => { SAY = say; return when(at, 0); };
  F.build = (s) => {
    SAY = s.say || "";
    const figs = s.fig ? [].concat(s.fig) : [];
    return `<div class="cv-fig">${figs.map((f) => (TYPES[f.t] ? TYPES[f.t](f) : "")).join("")}</div>`;
  };
  // sur la ligne si la place suffit (écran de téléphone ≈ 44 colonnes), sinon juste dessous, alignée sur le code
  F.ann = (s, line, txt) => { SAY = s.say || ""; const t = txt || "", ind = t.length - t.trimStart().length;
    return (s.ann || []).filter((a) => a[0] === line).map((a) => t.length + a[1].length * 0.85 + 3 > 44
      ? `<span class="cv-ann below" style="margin-left:${ind}ch"${T({ at: a[2] })}>⤷ ${esc(a[1])}</span>` : `<span class="cv-ann"${T({ at: a[2] })}>⟵ ${esc(a[1])}</span>`).join(""); };
  F.ptAt = (s, i, n) => { SAY = s.say || ""; return s.pat && s.pat[i] != null ? T({ at: s.pat[i] }) : T({ at: 0.04 + (0.82 * i) / Math.max(1, n) }); };
  // avance du temps : allume ce qui doit l'être ; renvoie le dernier élément apparu (pour le garder visible à l'écran)
  F.tick = (root, p) => {
    let last = null;
    root.querySelectorAll("[data-a]").forEach((el) => {
      const on = p >= +el.dataset.a && p < +el.dataset.u;
      if (on !== el.classList.contains("on")) { el.classList.toggle("on", on); if (on) last = el; }
    });
    return last;
  };
})();
