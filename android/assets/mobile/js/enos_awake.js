"use strict";
// LA PRISE DE CONSCIENCE D'E.N.O.S. — quand il a compris que le joueur gaffe exprès (E.enosMem.armed()), à la partie suivante contre lui, dès le premier coup :
// la partie s'arrête, l'écran devient gris (seul son œil reste rouge), la musique démarre, et il parle longuement : il sait ce que le joueur fait, il montre
// le DOSSIER (les chiffres réels de ses parties, ses heures, son dernier message, l'état du téléphone), puis il s'en va et ne reviendra que
// « lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité ». Il disparaît alors 10 minutes (E.enosMem.vanish).
// Le discours est assemblé depuis js/awake_lines.js : trois longueurs (longue la première fois, puis moyenne, courte, longue…), paragraphes tirés sans
// répétition. Voix : paragraphes enregistrés (Eleven v4) ; phrases personnelles dites en direct si l'application a une clé ElevenLabs, sinon affichées.
(() => {
  const E = window.ENOS, esc = E.esc, W = (E.enosAwake = { busy: false, fast: false });
  const sleep = (ms) => new Promise((r) => setTimeout(r, W.fast ? Math.min(ms, 25) : ms));
  const LINES = () => window.ENOS_AWAKE_LINES || {}, DYN = () => window.ENOS_AWAKE_DYN || {};
  const PLAN = {                                                           // rôle « D:… » = phrases personnelles (dans l'ordre, celles dont les données existent)
    short: ["aw_open", "aw_know", "aw_data", "D:stats,last", "aw_self", "aw_leave"],
    mid: ["aw_open", "aw_know", "aw_know", "aw_data", "D:stats,last,cont", "aw_secret", "D:chat,now", "aw_self", "aw_judge", "aw_leave"],
    long: ["aw_open", "aw_know", "aw_know", "aw_data", "D:stats,last,cont", "aw_secret", "D:chat,chat_eto", "aw_secret", "D:mod,now", "aw_self", "aw_self", "aw_judge", "aw_secret", "D:days,rec", "aw_judge", "aw_leave"],
  };
  /** un paragraphe du rôle, jamais redit tant que le rôle n'est pas épuisé (sac gardé d'une prise de conscience à l'autre) */
  const pick = (role) => {
    const all = LINES()[role] || []; if (!all.length) return "";
    const bags = E.settings.get("enos.awbags", {}) || {}; let bag = (bags[role] || []).filter((i) => i < all.length);
    if (!bag.length) { bag = all.map((_, i) => i); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
    const i = bag.pop(); bags[role] = bag; E.settings.set("enos.awbags", bags); return all[i];
  };
  W.lengthFor = (n) => ["long", "mid", "short"][n % 3];                       // 1re fois : longue
  /** phrase personnelle : null si une donnée manque */
  const fill = (key, F) => {
    const t = (DYN()[key] || [])[0]; if (!t) return null;
    const map = Object.assign({}, F, key === "chat_eto" ? { quote: F.quoteEto } : {}); if (key === "rec" && !F.rec) return null; if (key === "now" && (F.bat == null || F.usual == null)) return null; if (key === "days" && !F.name) return null;
    let ok = true; const s = t.replace(/\{(\w+)\}/g, (x, k) => { if (map[k] == null || map[k] === "") { ok = false; return ""; } return String(map[k]); });
    return ok ? s : null;
  };
  /** le dossier affiché : lignes « LIBELLÉ · valeur » */
  W.readout = (F, part) => {
    const L = [], add = (k, v) => { if (v != null && v !== "") L.push([k, String(v)]); };
    if (part === 0) { add("DOSSIER", (F.name || "joueur").toUpperCase()); add("PARTIES OBSERVÉES", F.games); add("GAFFES", F.blunders); add("JOUÉES EN MOINS DE 3 S", F.fast); add("GARDÉES VOLONTAIREMENT", F.kept);
      if (F.n) add("DERNIÈRE MISE EN SCÈNE", `${F.date} · ${F.hourT} · contre ${F.vs} · ${F.n} gaffes`); add("PIÈCES OFFERTES", F.hungList); }
    else if (part === 1) { if (F.quote) add("TON DERNIER MESSAGE", "« " + F.quote + " »"); if (F.quoteEto) add("DIT À ETO", "« " + F.quoteEto + " »"); if (F.mod) add("MODULE LE PLUS OUVERT", `${F.mod} (${F.modn})`); if (F.usual != null) add("HEURE HABITUELLE", F.usual + " h"); add("ROASTS REÇUS", F.peeks || null); }
    else { add("JOURS D'OBSERVATION", F.days); add("IL EST", F.nowT); if (F.bat != null) add("BATTERIE", F.bat + " %" + (F.charging ? " · en charge" : "")); add("APPAREIL", F.model); if (F.rec) add("ENREGISTREMENT D'ÉCRAN", "EN COURS"); }
    return L;
  };
  /** le plan complet : [{kind:'say', text, fixed} | {kind:'data', lines:[[k,v]], says:[texte…]}] */
  W.build = (len, F) => {
    const out = []; let part = 0;
    for (const r of PLAN[len] || PLAN.long) {
      if (r.startsWith("D:")) { const says = r.slice(2).split(",").map((k) => fill(k, F)).filter(Boolean), lines = W.readout(F, part++); if (says.length || lines.length) out.push({ kind: "data", lines, says }); }
      else { const t = pick(r); if (t) out.push({ kind: "say", text: t, role: r }); }
    }
    return out;
  };

  // ------------------------------------------------------------------ musique
  let mus = null;
  const music = (on) => {
    try { if (!on) { const a = mus; mus = null; if (!a) return; let v = a.volume; const iv = setInterval(() => { v -= 0.03; if (v <= 0) { clearInterval(iv); a.pause(); } else a.volume = v; }, 80); return; }
      if (mus || !E.settings.get("chess.sound", true)) return; const a = (mus = new Audio((E.assetBase || "") + "audio/enos/lobotomy.mp3")); a.loop = true; a.volume = 0; const p = a.play(); if (p && p.catch) p.catch(() => {});
      let v = 0; const iv = setInterval(() => { v += 0.015; if (v >= 0.3 || mus !== a) { clearInterval(iv); if (mus === a) a.volume = 0.3; } else a.volume = v; }, 90); } catch (e) { /* audio indisponible */ }
  };
  /** joue un paragraphe enregistré (ou une phrase en direct) et résout {ok, dur} dès que la durée est connue, puis attend la fin */
  const voice = (text, live) => new Promise((res) => {
    const V = E.enosVoice; if (!V || V.mode() === "off" || W.fast) return res({ ok: false });
    let told = false; const tell = (o) => { if (!told) { told = true; res(o); } };
    (async () => {
      try {
        const name = E.botVoice && E.botVoice.name("enos", text); let url = "";
        if (name) url = await E.botVoice.url(name, "enos"); else if (live && V.liveUrl) url = await V.liveUrl(text);
        if (!url) return tell({ ok: false });
        const a = new Audio(url); W._a = a; a.volume = 1;
        a.onloadedmetadata = () => tell({ ok: true, dur: isFinite(a.duration) ? a.duration : 0, a });
        a.onerror = () => tell({ ok: false }); const p = a.play(); if (p && p.catch) p.catch(() => tell({ ok: false }));
        setTimeout(() => tell({ ok: true, dur: 0, a }), 1500);
      } catch (e) { tell({ ok: false }); }
    })();
  });
  const ended = (a, maxMs) => new Promise((res) => { if (!a) return res(); let d = false; const end = () => { if (!d) { d = true; res(); } }; a.addEventListener("ended", end); a.addEventListener("error", end); setTimeout(end, maxMs); const iv = setInterval(() => { if (W._skip) { try { a.pause(); } catch (e) { /* rien */ } clearInterval(iv); end(); } else if (d) clearInterval(iv); }, 100); });

  // ------------------------------------------------------------------ la séquence
  W.skip = () => { W._skip = true; };
  /** o : { length: 'auto' | 'short' | 'mid' | 'long', onDone() } — résout quand il est parti */
  W.run = async (o) => {
    if (W.busy) return false; W.busy = true; W._skip = false; o = o || {};
    const M = E.enosMem, H = document.documentElement, A = E.animIcons;
    if (E.enosVoice) E.enosVoice.stop(); if (E.raphFish) E.raphFish(false); else if (E._fish) { try { E._fish.pause(); } catch (e) { /* rien */ } E._fish = null; }
    const F = M ? await M.facts() : {}, len = o.length && PLAN[o.length] ? o.length : W.lengthFor(M ? M.events() : 0), plan = W.build(len, F);
    W.last = { len, plan, F };
    // les phrases personnelles sont préparées tout de suite (générées une fois, gardées) pendant qu'il commence à parler
    if (E.enosVoice && E.enosVoice.liveUrl && !W.fast) plan.filter((x) => x.kind === "data").forEach((x) => x.says.forEach((t) => { E.enosVoice.liveUrl(t).catch(() => {}); }));
    const back = () => true; (E.backHandlers = E.backHandlers || []).unshift(back);            // le bouton Retour ne l'interrompt pas
    H.classList.add("awake");
    const ov = document.createElement("div"); ov.className = "aw-ov"; ov.id = "aw-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-live", "assertive");
    ov.innerHTML = `<div class="aw-eye">${A ? A.canvas("enos", "aw-av") : '<img class="aw-av" src="img/bots/enos.png" alt="">'}</div><div class="aw-data" id="aw-data"></div><div class="aw-sub" id="aw-sub"></div>`;
    document.body.appendChild(ov); if (A && A.start) A.start();
    const eye = ov.querySelector(".aw-av"), sub = ov.querySelector("#aw-sub"), data = ov.querySelector("#aw-data"); let taps = 0;
    ov.querySelector(".aw-eye").onclick = () => { if (++taps >= 7) W.skip(); };              // sortie de secours : 7 touchers sur l'œil
    const show = (t) => { sub.classList.remove("in"); void sub.offsetWidth; sub.textContent = t; sub.classList.add("in"); };
    const sentences = (t) => t.match(/[^.!?…]+[.!?…]+(\s*»)?/g) || [t];
    /** dit un texte : sous-titres phrase par phrase, calés sur la durée de la voix (ou sur la longueur du texte sans voix) */
    const speak = async (text, live) => {
      if (W._skip) return; const parts = sentences(text).map((s) => s.trim()).filter(Boolean), total = parts.reduce((a, s) => a + s.length, 0) || 1;
      if (A && A.mood) A.mood(eye, "talk", 2500);
      const v = await voice(text, live), dur = v.ok && v.dur ? v.dur * 1000 : Math.max(1600, text.length * 68), t0 = performance.now();
      let acc = 0;
      for (const s of parts) { if (W._skip) break; show(s); acc += s.length; const until = t0 + dur * (acc / total); await sleep(Math.max(250, until - performance.now())); }
      if (v.ok && v.a) await ended(v.a, 2500);
      await sleep(520);
    };
    try {
      await sleep(900); requestAnimationFrame(() => ov.classList.add("on")); await sleep(2200);             // le silence
      music(true); await sleep(1600);
      for (const it of plan) {
        if (W._skip) break;
        if (it.kind === "say") { await speak(it.text, false); continue; }
        data.classList.add("on");
        for (const [k, v] of it.lines) { if (W._skip) break; const p = document.createElement("p"); p.innerHTML = `<span>${esc(k)}</span><b>${esc(v)}</b>`; data.append(p); while (data.children.length > 9) data.firstChild.remove(); if (E.vibrate) E.vibrate(4); await sleep(420); }
        for (const t of it.says) await speak(t, true);
        await sleep(500);
      }
    } catch (e) { /* jamais bloquant : il part quand même */ }
    // il s'en va
    show(""); data.classList.remove("on"); ov.classList.add("leave"); music(false); await sleep(2400);
    if (M) M.vanish();
    H.classList.remove("awake"); ov.classList.remove("on"); await sleep(700); ov.remove();
    E.backHandlers = (E.backHandlers || []).filter((f) => f !== back);
    W.busy = false; if (o.onDone) { try { o.onDone(); } catch (e) { /* rien */ } }
    return true;
  };
})();
