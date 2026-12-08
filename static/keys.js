"use strict";
// RÉGLAGES → CLÉS API (coller / tester / oublier une clé, et juste en dessous le CHERCHEUR DE CLÉ qui ouvre la page officielle de création)
// et RÉGLAGES → VÉRIFICATION (tout est-il en place sur ce PC ? réparations en un clic). Validation des clés : routes de l'assistant d'installation.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = async (p, body) => {
    const r = await fetch(p, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j && j.detail) || "Erreur " + r.status);
    return j;
  };
  if (!$("ky-list")) return;

  // ------------------------------------------------------------------ chercheur de clé (partagé avec l'assistant d'installation)
  const findHtml = (k, cls) => `<div class="${cls}"><button type="button" class="btn" data-find="${k.id}">🔑 OBTENIR MA CLÉ ${k.id === "groq" ? "GROQ" : k.id === "youtube" ? "GOOGLE" : "ELEVENLABS"} ↗</button>
    <small class="tm-note" style="margin-left:8px">ouvre ${esc(k.url.replace("https://", ""))} dans ton navigateur</small><ol>${k.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>`;
  async function find(id, out) {
    try { await api("/api/keys/open", { id }); if (out) out("Page ouverte dans ton navigateur : crée la clé, copie-la, puis colle-la ici.", "ok"); }
    catch (e) { if (out) out(e.message, "bad"); }
  }
  window.enosKeyFinder = { html: findHtml, open: find };

  // ------------------------------------------------------------------ onglet CLÉS API
  let keys = [];
  async function drawKeys() {
    try { keys = (await api("/api/keys")).keys; } catch (e) { $("ky-list").innerHTML = `<div class="tm-err">${esc(e.message)}</div>`; return; }
    $("ky-list").innerHTML = keys.map((k) => `<div class="tm-card ky-card" data-k="${k.id}"><h3>${esc(k.label.toUpperCase())}<span class="ky-st${k.configured ? " ok" : ""}">${k.configured ? "✓ CONFIGURÉE" : "À FAIRE"}</span></h3>
      <p>${esc(k.what)}</p>
      ${k.id === "youtube" ? `<div class="tm-row"><button class="btn" data-yt="1">OUVRIR YOUTUBE UPLOADER</button></div>` :
      `<div class="tm-row"><input type="password" id="ky-in-${k.id}" placeholder="${k.configured ? "Clé enregistrée · colle une nouvelle clé pour la remplacer" : esc(k.prefix) + "…"}" autocomplete="off" spellcheck="false">
        <button class="btn" data-eye="${k.id}">VOIR</button><button class="btn" data-go="${k.id}">${k.id.startsWith("eleven") ? "TESTER" : "VALIDER"}</button>${k.configured ? `<button class="btn" data-forget="${k.id}">OUBLIER</button>` : ""}</div>
      <div class="tm-row ky-voice" id="ky-vb-${k.id}" hidden><select id="ky-v-${k.id}"></select><button class="btn" data-save="${k.id}">ENREGISTRER CETTE VOIX</button></div>`}
      <div class="tm-err" id="ky-m-${k.id}"></div>
      ${findHtml(k, "ky-find")}</div>`).join("");
  }
  const say = (id) => (t, cls) => { const e = $("ky-m-" + id); if (e) { e.textContent = t; e.className = cls === "ok" ? "tm-ok" : "tm-err"; } };
  $("ky-list").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.find) return find(b.dataset.find, say(b.dataset.find));
    if (b.dataset.yt) { $("rg").hidden = true; const y = $("b-yt"); if (y) y.click(); return; }
    if (b.dataset.eye) { const i = $("ky-in-" + b.dataset.eye); i.type = i.type === "password" ? "text" : "password"; b.textContent = i.type === "password" ? "VOIR" : "CACHER"; return; }
    const id = b.dataset.go || b.dataset.save || b.dataset.forget; if (!id) return;
    const out = say(id), key = ($("ky-in-" + id) || {}).value ? $("ky-in-" + id).value.trim() : "";
    b.disabled = true; out("Vérification…", "ok");
    try {
      if (b.dataset.forget) { if (!confirm("Effacer cette clé de ce PC ?")) { out("", "ok"); } else { await api("/api/keys/forget", { id }); await drawKeys(); } }
      else if (id === "groq") { if (!key) throw new Error("Colle d'abord ta clé."); const r = await api("/api/onboarding/groq", { key }); await drawKeys(); say(id)("Groq connecté · modèle " + r.model, "ok"); }
      else if (b.dataset.go) {
        if (!key) throw new Error("Colle d'abord ta clé.");
        const r = await api("/api/onboarding/eleven/voices", { key });
        $("ky-v-" + id).innerHTML = r.voices.map((v) => `<option value="${esc(v.id)}">${esc(v.name)}${v.cat ? " · " + esc(v.cat) : ""}</option>`).join("");
        $("ky-vb-" + id).hidden = false; out(`Clé valide · ${r.voices.length} voix : choisis-en une puis enregistre.`, "ok");
      } else {
        const r = await api("/api/onboarding/eleven/save", { key, persona: id === "eleven_eto" ? "eto" : "enos", voice_id: $("ky-v-" + id).value });
        await drawKeys(); say(id)(`Voix « ${r.voice} » enregistrée.`, "ok");
      }
    } catch (err) { out(err.message, "bad"); }
    b.disabled = false;
  });

  // ------------------------------------------------------------------ onglet VÉRIFICATION
  const IC = { ok: "✓", warn: "!", bad: "✕", info: "i" };
  async function runCheck() {
    const box = $("ck-box");
    box.innerHTML = `<div class="tm-card"><div class="tm-empty">Vérification en cours (clés testées pour de vrai, outils recherchés)…</div></div>`;
    let r;
    try { r = await api("/api/checkup"); } catch (e) { box.innerHTML = `<div class="tm-card"><div class="tm-err">${esc(e.message)}</div></div>`; return; }
    let grp = "", list = "";
    for (const it of r.items) {
      if (it.group !== grp) { grp = it.group; list += `<div class="ck-grp">${esc(grp.toUpperCase())}</div>`; }
      const a = it.action ? `<button class="btn" data-ck="${it.action.kind}:${it.action.id}">${it.action.kind === "key" ? "OBTENIR LA CLÉ ↗" : "INSTALLER / RÉPARER"}</button>` : "";
      list += `<div class="ck-item ${it.level}"><span class="ck-ic">${IC[it.level]}</span><div class="grow"><b>${esc(it.label)}</b><small>${esc(it.detail)}</small>${it.fix ? `<small>→ ${esc(it.fix)}</small>` : ""}</div>${a}</div>`;
    }
    const c = r.count;
    box.innerHTML = `<div class="tm-card"><h3>VÉRIFICATION DE CE PC <small>${new Date(r.t * 1000).toLocaleTimeString("fr-FR")}</small></h3>
      <div class="ck-sum"><b style="color:#3ddc84">${c.ok} OK</b><b style="color:#ffb020">${c.warn} À VOIR</b><b style="color:var(--mg)">${c.bad} BLOQUANT${c.bad > 1 ? "S" : ""}</b>
      <span style="flex:1"></span><button class="btn" id="ck-run">⟳ RELANCER</button></div>
      <p class="tm-note" style="margin-top:8px">${c.bad ? "Corrige d'abord les lignes rouges : elles empêchent une fonction principale de marcher." : c.warn ? "Tout l'essentiel marche. Les lignes orange concernent des fonctions secondaires." : "Tout est en place."}</p>
      <div class="tm-err" id="ck-msg"></div>${list}</div>`;
    $("ck-run").onclick = runCheck;
    badge(c.bad);
  }
  function badge(n) { const b = $("ck-badge"); if (b) { b.textContent = n ? String(n) : ""; b.hidden = !n; } }
  $("ck-box").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-ck]"); if (!b) return;
    const [kind, id] = b.dataset.ck.split(":"), m = $("ck-msg");
    b.disabled = true;
    try {
      if (kind === "key") { await api("/api/keys/open", { id }); m.className = "tm-ok"; m.textContent = "Page ouverte : crée la clé puis colle-la dans l'onglet CLÉS API."; }
      else { m.className = "tm-ok"; m.textContent = "Réparation lancée…"; const r = await api("/api/checkup/fix", { id });
        m.textContent = r.how === "console" ? "Installation lancée dans une fenêtre à part : laisse-la finir, puis RELANCER." : r.how === "installed" ? "Installé : " + (r.detail || "") : "Page de téléchargement ouverte dans ton navigateur."; }
    } catch (err) { m.className = "tm-err"; m.textContent = err.message; }
    b.disabled = false;
  });

  // ------------------------------------------------------------------ branchements
  const showTab = (t) => { const b = document.querySelector(`#rg-tabs button[data-t="${t}"]`); if (b) b.click(); };
  function openTab(t) { const g = $("b-rg"); if (g) g.click(); setTimeout(() => showTab(t), 0); }
  $("rg-tabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-t]"); if (!b) return; if (b.dataset.t === "ky") drawKeys(); else if (b.dataset.t === "ck") runCheck(); });
  const ck = $("b-checkup"); if (ck) ck.addEventListener("click", () => openTab("ck"));
  window.enosCheckup = { open: () => openTab("ck"), keys: () => openTab("ky") };
  // contrôle silencieux au lancement : pastille rouge sur VÉRIFICATEUR s'il manque quelque chose d'essentiel
  setTimeout(async () => { if (document.body.classList.contains("remote")) return; try { const r = await api("/api/checkup"); badge(r.count.bad); } catch (e) {} }, 15000);
})();
