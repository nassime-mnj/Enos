"use strict";
// ABONNEMENTS ET ÉDITIONS
//   Grand public (module « Abonnement ») : ETO Free (vert) · ETO Pro (bleu) · ETO MAX (jaune) · ETO Ultra (violet), de 0 € à 119,99 € par mois.
//   Éditions privées (module « Espace CEO », jamais montrées au grand public) : E.N.O.S. Standard Edition (amis) · E.N.O.S. Dev (employés) · E.N.O.S. CEO.
// La version ACTIVE nomme l'application dans l'en-tête (« E.T.O. · AUTONOME » ou « E.N.O.S. · AUTONOME »), donne sa couleur d'accent et porte le badge « Actif ».
// Version réelle : CEO dans l'app de test (la tienne) ou si le paquet CEO a été importé sur ce téléphone, sinon ETO Free (aucun paiement n'est encore branché : les boutons « Choisir » le disent).
// Application de TEST (Eto TEST) : toutes les versions peuvent être simulées (bandeau « Mode test »), la vraie version reste mémorisée et se rétablit d'un geste.
(() => {
  const E = window.ENOS, esc = E.esc;
  const ic = (n, c) => (E.hubIcon ? E.hubIcon(n, c) : "");
  // ------------------------------------------------------------------ catalogue (prix TTC ; annuel = 2 mois offerts environ)
  // Positionnement : les échecs sont un divertissement, donc ENTIÈREMENT gratuits. Les offres payantes se vendent sur ce qu'elles font gagner
  // (stockage, temps, outils remplacés) et tournent sur le téléphone ou le PC de l'utilisateur : presque aucun coût de serveur (voir docs/STRATEGIE_OFFRES.md).
  const PUBLIC = [
    { id: "eto_free", brand: "E.T.O.", name: "ETO", tier: "Free", color: "#34d399", hue: 152, month: 0, year: 0, pitch: "Les échecs, sans limite.", icon: "smile",
      feats: [["knight", "142 bots, Stockfish 19 et moteurs natifs"], ["grid", "Arène, Royale, variantes, 5D, Fog"], ["clapper", "Chess Edit et Game Clips, sans filigrane"], ["puzzle", "Puzzles, leçons et analyses illimités"], ["scan", "PDF, scanner, agenda, nettoyage"], ["chat", "Chat avec ta clé d'API"]],
      roi: "Gratuit. Sans publicité." },
    { id: "eto_pro", brand: "E.T.O.", name: "ETO", tier: "Pro", color: "#3b82f6", hue: 217, month: 2.99, year: 28.7, pitch: "Plus d'espace, automatiquement.", icon: "zap", badge: "Le plus choisi",
      feats: [["zap", "Mobile Improver automatique"], ["target", "ETO Coach : plan complet sur tes erreurs"], ["chart", "Rapport d'espace récupéré"], ["shield", "Originaux conservés 30 jours"], ["clapper", "Vidéos allégées", 1], ["scan", "Doublons et photos floues détectés", 1], ["cloud", "Sauvegarde vers ton PC"]],
      roi: "Moins cher qu'un forfait de stockage en ligne." },
    { id: "eto_max", brand: "E.T.O.", name: "ETO", tier: "MAX", color: "#facc15", hue: 48, month: 9.99, year: 95.9, pitch: "Ton PC, depuis ton téléphone.", icon: "flame", badge: "Meilleure valeur",
      feats: [["check", "Tout ETO Pro"], ["monitor", "Pilotage du PC"], ["chat", "ETO Gateway : IA incluse"], ["clapper", "Auto-Clipper de jeu"], ["eye", "Copilote de jeu"], ["code", "Codelab, CinePulse, studio média"]],
      roi: "Remplace plusieurs outils payants." },
    { id: "eto_ultra", brand: "E.T.O.", name: "ETO", tier: "Ultra", color: "#a78bfa", hue: 262, month: 119.99, year: 1151.9, pitch: "Pour les équipes.", icon: "sparkles",
      feats: [["users", "10 comptes, 25 appareils"], ["shield", "ETO Fleet : parc, santé, actions à distance"], ["code", "Dépôt intranet"], ["monitor", "Tests Godot à distance, Hub équipe"], ["history", "Journal de plantages centralisé", 1], ["crown", "Édition à ta marque", 1]],
      roi: "12 € par personne et par mois." },
  ];
  const PRIVATE = [
    { id: "enos_std", brand: "E.N.O.S.", name: "E.N.O.S.", tier: "Standard Edition", who: "Amis", color: "#cbd5e1", hue: 352, icon: "users", role: "friends",
      feats: [["calendar", "Agenda, PDF, studio média, outils"], ["chat", "Assistant E.N.O.S."], ["code", "Dépôt intranet, Dev Manager"], ["shield", "Sans pilotage du PC"]] },
    { id: "enos_dev", brand: "E.N.O.S.", name: "E.N.O.S.", tier: "Dev", who: "Employés", color: "#fb7185", hue: 352, icon: "code", role: "dev",
      feats: [["check", "Tous les modules"], ["monitor", "Pilotage du PC, Godot, Hub équipe"], ["shield", "Hors API Control Panel et notes de frais"]] },
    { id: "enos_ceo", brand: "E.N.O.S.", name: "E.N.O.S.", tier: "CEO", who: "Toi et ton associé", color: "#ef1748", hue: 352, icon: "crown", role: "ceo",
      feats: [["check", "Accès complet"], ["scan", "Versions de test, journal de plantages"], ["gauge", "API Control Panel, notes de frais"], ["crown", "Espace CEO"]] },
  ];
  const ALL = PUBLIC.concat(PRIVATE), BY = Object.fromEntries(ALL.map((p) => [p.id, p]));
  const eur = (v) => (v === 0 ? "0" : v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  // ------------------------------------------------------------------ état
  const P = (E.plans = { PUBLIC, PRIVATE, BY, eur });
  P.isTest = () => !!(E.native && E.native.isTestBuild && E.native.isTestBuild());
  // ------------------------------------------------------------------ licence du compte ETO (serveur Dual Pulse) : jeton Ed25519 signé, vérifié ICI hors ligne
  // Droits par offre : chaque offre contient les précédentes ; les échecs sont toujours gratuits (même table que le serveur, eto.py).
  const FEAT = { eto_free: ["chess", "tools", "chat_byok"], eto_pro: ["improver_auto", "cleaner_auto", "backup_pc", "report", "coach_plan"], eto_max: ["pc_control", "clipper", "copilot", "gateway", "studio", "codelab"], eto_ultra: ["team", "fleet", "depot", "qa", "white_label", "chess_engine"] };
  const ORDER = ["eto_free", "eto_pro", "eto_max", "eto_ultra"];
  P.features = (plan) => { plan = PRIVATE.some((p) => p.id === plan) ? "eto_ultra" : plan; const out = []; for (const p of ORDER) { out.push(...FEAT[p]); if (p === plan) break; } return out; };
  P.minPlan = (f) => ORDER.find((p) => FEAT[p].includes(f)) || "eto_free";
  const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  async function verifyLicense(tok, pubB64) {
    const [h, b, sg] = String(tok).split("."); if (!sg) return null;
    const claims = JSON.parse(new TextDecoder().decode(b64u(b)));
    if (claims.typ !== "license" || claims.iss !== "dualpulse") return null;
    try {
      const key = await crypto.subtle.importKey("raw", b64u(pubB64), { name: "Ed25519" }, false, ["verify"]);
      if (!(await crypto.subtle.verify({ name: "Ed25519" }, key, b64u(sg), new TextEncoder().encode(h + "." + b)))) return null;
    } catch (e) { if (!/Ed25519|not supported|Unrecognized/i.test(String(e && (e.message || e.name)))) return null; }    // WebView trop ancienne sans Ed25519 : on garde la licence (elle arrive en HTTPS du serveur)
    return claims;
  }
  P._verify = verifyLicense;                                                         // (tests)
  P.license = () => { const l = E.store.get("eto.license", null); return l && l.claims && l.claims.exp * 1000 + 7 * 86400000 > Date.now() ? l.claims : null; };   // 7 jours de grâce hors ligne après l'expiration
  /** relit la licence auprès du serveur (connexion ETO requise) ; la clé publique est épinglée à la première lecture */
  P.refreshLicense = async () => {
    if (!E.cloud || !E.cloud.loggedIn()) return null;
    const r = await E.cloud.req("/eto/license", { method: "POST" }); if (r.status !== 200) return null;
    const pin = E.store.get("eto.pubkey", "") || r.json.public_key; if (r.json.public_key !== pin) return null;
    const claims = await verifyLicense(r.json.license, pin); if (!claims) return null;
    E.store.set("eto.pubkey", pin); E.store.set("eto.license", { token: r.json.license, claims }); apply(true); E.emit && E.emit("plan", P.current());
    return claims;
  };
  P.real = () => {
    if (P.isTest() || (E.store && E.store.get("ceo.done", ""))) return "enos_ceo";
    const l = P.license(); if (l && BY[l.plan]) return l.plan;
    return "eto_free";
  };
  P.current = () => { const t = P.isTest() ? E.settings.get("plan.test", "") : ""; return t && BY[t] ? t : P.real(); };
  P.plan = () => BY[P.current()];
  P.isPrivate = (id) => PRIVATE.some((p) => p.id === (id || P.current()));
  P.can = (f) => P.features(P.current()).includes(f);
  // modules soumis à une offre ; tout le reste (échecs compris) est libre
  const MOD = { pc: "pc_control", "b-sy": "pc_control", "b-rg": "pc_control", colis: "pc_control", codelab: "codelab", cinepulse: "studio", audiolab: "studio", "b-hb": "team", improver: "tools", gateway: "gateway", improver_auto_gate: "improver_auto", coach_gate: "coach_plan" };
  P.featureOf = (id) => MOD[id] || "";
  /** true si le module est ouvert pour l'offre active ; sinon feuille « Disponible avec ETO … » et false */
  P.gate = (id) => {
    const f = MOD[id]; if (!f || P.can(f)) return true;
    const need = BY[P.minPlan(f)];
    E.ui.sheet({ title: `Avec ${need.name} ${need.tier}`, html: `<p class="muted" style="line-height:1.55">Inclus dans <b style="color:${need.color}">${esc(need.name + " " + need.tier)}</b>${need.month ? ` · ${eur(need.month)} € / mois` : ""}.</p>`,
      options: [{ label: "Voir les offres", cls: "pri", fn: () => { E.ui.go("tools"); E.modules.open("plans"); } }, { label: "Fermer" }] });
    return false;
  };
  P.ceoSpace = () => P.current() === "enos_ceo" || P.isTest();                 // l'app de test garde toujours l'accès (sinon on ne pourrait plus revenir en arrière)
  /** simuler une version (application de TEST uniquement) ; "" = revenir à la vraie */
  P.simulate = (id) => {
    if (!P.isTest()) return false;
    E.settings.set("plan.test", id && BY[id] ? id : "");
    apply(true); E.emit && E.emit("plan", P.current());
    return true;
  };
  // en-tête, couleur, classes : la marque change (E.T.O. / E.N.O.S.) avec un léger effet de bascule
  function apply(anim) {
    const p = P.plan(), b = document.querySelector("#top .brand > span");
    document.body.dataset.plan = p.id; document.body.classList.toggle("plan-eto", !P.isPrivate()); document.body.classList.toggle("plan-enos", P.isPrivate());
    document.documentElement.style.setProperty("--plan", p.color); document.documentElement.style.setProperty("--plan-rot", ((p.hue - 352 + 540) % 360 - 180) + "deg");
    if (b && b.firstChild && b.firstChild.nodeType === 3 && b.firstChild.textContent !== p.brand) {
      b.firstChild.textContent = p.brand;
      if (anim) { const br = b.parentNode; br.classList.remove("flip"); void br.offsetWidth; br.classList.add("flip"); }
    }
    const pcOk = P.can("pc_control"), pcv = document.querySelector('.view[data-v="pc"] .scroll');
    document.body.classList.toggle("no-pc", !pcOk);
    if (pcv && !pcOk && !document.getElementById("pc-gate")) {
      const need = BY[P.minPlan("pc_control")];
      pcv.insertAdjacentHTML("afterbegin", `<div class="card pl-gate" id="pc-gate" style="--c:${need.color}"><span class="pl-ic">${ic("monitor")}</span><h2>Ton PC, depuis ton téléphone</h2><p class="muted">Inclus dans <b>${esc(need.name + " " + need.tier)}</b>.</p><button class="btn pri wide" data-plans>Voir les offres</button></div>`);
      document.getElementById("pc-gate").querySelector("[data-plans]").onclick = () => { E.ui.go("tools"); E.modules.open("plans"); };
    }
    if (pcOk && document.getElementById("pc-gate")) document.getElementById("pc-gate").remove();
    if (E.settings.get("plan.hue_for", "") !== p.id) { E.settings.set("plan.hue_for", p.id); if (E.theme) E.theme.apply(p.hue); }     // la couleur suit la version quand elle change (Thèmes reste libre ensuite)
  }
  P.apply = apply;
  // célébration d'activation : rideau de couleur + nom de la version
  function celebrate(p) {
    if (document.documentElement.classList.contains("no-anim")) return;
    const o = document.createElement("div"); o.className = "pl-burst"; o.style.setProperty("--c", p.color);
    o.innerHTML = `<i></i><div><span>${ic(p.icon)}</span><b>${esc(p.name)} <em>${esc(p.tier)}</em></b><small>Activé</small></div>`;
    document.body.appendChild(o); setTimeout(() => o.classList.add("out"), 1300); setTimeout(() => o.remove(), 1800);
  }
  P.celebrate = celebrate;

  // ------------------------------------------------------------------ carte d'une offre
  function card(p, i, annual) {
    const act = P.current() === p.id, price = annual ? p.year / 12 : p.month;
    return `<article class="pl-card${act ? " on" : ""}${p.badge ? " pop" : ""}" data-p="${p.id}" style="--c:${p.color};--i:${i}">
      ${p.badge ? `<span class="pl-rib">${esc(p.badge)}</span>` : ""}${act ? `<span class="pl-act"><i></i>Actif</span>` : ""}
      <div class="pl-h"><span class="pl-ic">${ic(p.icon)}</span><div><b>${esc(p.name)} <em>${esc(p.tier)}</em></b>${p.pitch ? `<small>${esc(p.pitch)}</small>` : ""}</div></div>
      ${p.month != null ? `<div class="pl-price"><b data-v="${price}">${eur(price)}</b><span>€<br><small>/ mois</small></span></div>
        <div class="pl-bill">${p.month === 0 ? "Gratuit pour toujours" : annual ? `${eur(p.year)} € facturés par an · 2 mois offerts` : `ou ${eur(p.year)} € par an`}</div>` : `<div class="pl-who">${ic("users")}${esc(p.who)}</div>`}
      ${p.roi ? `<div class="pl-roi">${ic("chart")}<span>${esc(p.roi)}</span></div>` : ""}
      <ul>${p.feats.map(([n, t, soon]) => `<li>${ic(n)}<span>${esc(t)}${soon ? ' <i class="pl-soon">bientôt</i>' : ""}</span></li>`).join("")}</ul>
      ${p.month != null ? `<button class="btn${act ? "" : " pri"} pl-go">${act ? "Ton offre actuelle" : p.month === 0 ? "Revenir à Free" : "Choisir " + esc(p.name + " " + p.tier)}</button>` : ""}
    </article>`;
  }
  // carte « Compte ETO » : connexion, offre de la licence, gestion du paiement
  function account() {
    const u = E.cloud && E.cloud.loggedIn() ? E.cloud.user() : null, l = P.license();
    if (!u) return `<div class="card pl-acc"><h3>Compte ETO</h3><p class="muted">Ton offre sur tous tes appareils.</p>
      <div class="row"><button class="btn pri" data-acc="signup">Créer un compte</button><button class="btn" data-acc="login">Se connecter</button></div>
      <button class="btn wide pl-keybtn" data-acc="key">${KEYIC}Clé d'activation</button></div>`;
    const p = l ? BY[l.plan] : null;
    return `<div class="card pl-acc"><h3>Compte ETO<span class="sp">${esc(u.email || "")}</span></h3>
      <p class="muted">${p ? `Offre <b style="color:${p.color}">${esc(p.name + " " + p.tier)}</b>${l.period_end ? " · renouvellement le " + new Date(l.period_end * 1000).toLocaleDateString("fr-FR") : ""}` : "Touche Actualiser pour charger ton offre."}</p>
      <div class="row"><button class="btn" data-acc="refresh">Actualiser</button><button class="btn" data-acc="portal">Gérer le paiement</button><button class="btn" data-acc="logout">Déconnexion</button></div>
      <button class="btn wide pl-keybtn" data-acc="key">${KEYIC}Activer une clé</button></div>`;
  }
  function accountSheet(mode) {
    const signup = mode === "signup", needUrl = !E.cloud.url();
    const s = E.ui.sheet({ title: signup ? "Créer ton compte ETO" : "Connexion ETO", html: `<div class="pl-form">
        ${needUrl ? `<label>Adresse du serveur ETO<input id="pa-url" type="url" placeholder="https://…" autocomplete="off"></label>` : ""}
        ${signup ? `<label>Prénom<input id="pa-name" type="text" autocomplete="given-name" maxlength="60"></label>` : ""}
        <label>E-mail<input id="pa-mail" type="email" autocomplete="email" maxlength="254"></label>
        <label>Mot de passe<input id="pa-pw" type="password" autocomplete="${signup ? "new-password" : "current-password"}" maxlength="200"></label>
        ${signup ? `<p class="muted" style="font-size:12px">10 caractères minimum. En créant un compte, tu acceptes les <a href="#" data-legal="cgu">conditions d'utilisation</a> et la <a href="#" data-legal="privacy">politique de confidentialité</a>.</p>` : ""}
        <p class="pl-err" id="pa-err"></p><button class="btn pri wide" id="pa-go">${signup ? "Créer mon compte" : "Me connecter"}</button>
        <button class="pl-link" id="pa-sw" type="button">${signup ? "J'ai déjà un compte" : "Créer un compte"}</button></div>` });
    s.querySelector("#pa-sw").onclick = () => { E.ui.closeSheet(true); setTimeout(() => accountSheet(signup ? "login" : "signup"), 60); };
    s.querySelector("#pa-go").onclick = async () => {
      const err = s.querySelector("#pa-err"), b = s.querySelector("#pa-go"); err.textContent = ""; b.disabled = true;
      try {
        if (needUrl) E.cloud.setUrl(s.querySelector("#pa-url").value);
        const mail = s.querySelector("#pa-mail").value.trim(), pw = s.querySelector("#pa-pw").value;
        if (signup) await E.cloud.signup(mail, pw, (s.querySelector("#pa-name") || {}).value || ""); else await E.cloud.login(mail, pw);
        await P.refreshLicense(); E.ui.closeSheet(); E.ui.toast(signup ? "Bienvenue sur ETO." : "Connecté.", "ok");
        const pend = E.settings.get("plan.pending", null); E.settings.set("plan.pending", null); if (pend) buy(BY[pend.plan], pend.annual);
        const pk = E.settings.get("plan.pendingKey", ""); E.settings.set("plan.pendingKey", ""); if (pk) setTimeout(() => keySheet(pk), 350);
      } catch (e) { err.textContent = e.message || "Échec."; } finally { b.disabled = false; }
    };
  }
  // achat : Stripe Checkout dans le navigateur ; le droit arrive par le webhook, la licence est relue au retour dans l'application
  async function buy(p, annual) {
    if (!E.cloud || !E.cloud.loggedIn()) { E.settings.set("plan.pending", { plan: p.id, annual }); return accountSheet("signup"); }
    try {
      const r = await E.cloud.req("/eto/billing/checkout", { method: "POST", body: { plan: p.id, period: annual ? "year" : "month" } });
      if (r.status === 503) return E.ui.sheet({ title: `${p.name} ${p.tier}`, html: `<p class="muted" style="line-height:1.55">${esc(r.json.detail || "Paiement indisponible pour le moment.")} Aucun montant n'est prélevé.</p>`, options: [{ label: "Fermer" }] });
      if (r.status !== 200 || !r.json.url) throw new Error(r.json.detail || "Paiement indisponible.");
      if (!E.native.openCheckout(r.json.url)) throw new Error("Impossible d'ouvrir la page de paiement.");
      E.settings.set("plan.await", Date.now());
    } catch (e) { E.ui.toast(e.message, "warn"); }
  }
  // ------------------------------------------------------------------ clés d'activation (format ETO-XXXX-XXXX-XXXX-XXXX, même contrôle que le serveur)
  const KEYIC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/></svg>';
  const KA = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const keyNorm = (v) => { let c = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if (c.startsWith("ETO") && c.length === 19) c = c.slice(3); return c.replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V"); };
  const keyOk = (c) => c.length === 16 && [...c].every((x) => KA.includes(x)) && KA[[...c.slice(0, 15)].reduce((a, x, i) => a + (2 * i + 1) * KA.indexOf(x), 0) % 32] === c[15];
  const keyFmt = (c) => "ETO-" + (c.match(/.{1,4}/g) || []).join("-");
  P._key = { norm: keyNorm, ok: keyOk };                                              // (tests)
  async function copyText(t) { try { await navigator.clipboard.writeText(t); } catch (e) { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (x) { /* rien */ } ta.remove(); } E.ui.toast("Copié.", "ok"); }
  function keySheet(prefill) {
    const logged = E.cloud && E.cloud.loggedIn();
    const s = E.ui.sheet({ title: "Activer une clé", html: `<div class="pl-form pl-keyform">
        <p class="muted" style="line-height:1.5">Saisis ta clé d'activation.</p>
        <label>Clé d'activation<input id="pk-in" class="pl-keyin" type="text" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="27" placeholder="ETO-XXXX-XXXX-XXXX-XXXX" value="${esc(prefill || "")}"></label>
        <p class="pl-keyst" id="pk-st"></p>
        ${logged ? "" : `<p class="muted" style="font-size:12.5px">Connexion requise. La clé sera activée ensuite.</p>`}
        <p class="pl-err" id="pk-err"></p><button class="btn pri wide" id="pk-go" disabled>${logged ? "Activer" : "Continuer"}</button></div>` });
    const inp = s.querySelector("#pk-in"), st = s.querySelector("#pk-st"), go = s.querySelector("#pk-go"), err = s.querySelector("#pk-err");
    const check = () => {
      const c = keyNorm(inp.value), pos = inp.selectionStart === inp.value.length;
      if (c.length && pos) inp.value = keyFmt(c.slice(0, 16));
      const ok = keyOk(c); go.disabled = !ok; inp.classList.toggle("ok", ok); inp.classList.toggle("bad", c.length === 16 && !ok);
      st.textContent = !c.length ? "" : c.length < 16 ? `${c.length} / 16` : ok ? "Clé valide" : "Clé invalide";
      st.className = "pl-keyst" + (ok ? " ok" : c.length === 16 ? " bad" : "");
    };
    inp.addEventListener("input", check); check(); setTimeout(() => inp.focus(), 250);
    go.onclick = async () => {
      const c = keyNorm(inp.value); if (!keyOk(c)) return;
      if (!(E.cloud && E.cloud.loggedIn())) { E.settings.set("plan.pendingKey", keyFmt(c)); E.ui.closeSheet(true); return accountSheet("signup"); }
      err.textContent = ""; go.disabled = true; go.textContent = "Activation…";
      try {
        const r = await E.cloud.req("/eto/redeem", { method: "POST", body: { code: keyFmt(c) } });
        if (r.status !== 200) throw new Error(r.json.detail || "Activation refusée (" + r.status + ").");
        const claims = await P.refreshLicense(); E.ui.closeSheet(true);
        const p = BY[(claims && claims.plan) || r.json.subscription.plan], end = r.json.subscription.period_end;
        celebrate(p); E.ui.toast(`${p.name} ${p.tier} activé${end ? " jusqu'au " + new Date(end * 1000).toLocaleDateString("fr-FR") : " sans limite de durée"}.`, "ok");
        E.emit && E.emit("plan", P.current());
      } catch (e) { err.textContent = e.message || "Échec."; go.disabled = false; go.textContent = "Activer"; }
    };
  }
  P.keySheet = keySheet;
  P.buy = buy; P.accountSheet = accountSheet;
  // retour du navigateur après un paiement : on relit la licence
  document.addEventListener("visibilitychange", () => { if (!document.hidden && E.settings.get("plan.await", 0) > Date.now() - 3600e3) { E.settings.set("plan.await", 0); setTimeout(() => P.refreshLicense().then((c) => c && E.ui.toast("Offre mise à jour : " + BY[c.plan].name + " " + BY[c.plan].tier, "ok")), 1500); } });

  // bandeau « Mode test » (app de test) : toutes les versions, publiques et privées
  const testBar = (priv) => !P.isTest() ? "" : `<div class="card pl-test"><h3>Mode test<span class="sp">app Eto TEST</span></h3>
      <p class="muted">${priv ? "Toutes les versions." : "Offres publiques. Éditions privées : Espace CEO."}</p>
      <div class="pl-sw">${(priv ? ALL : PUBLIC).map((p) => `<button class="pl-chip${P.current() === p.id ? " on" : ""}" data-sim="${p.id}" style="--c:${p.color}">${ic(p.icon)}${esc((p.name === "ETO" ? "ETO " : "") + p.tier)}</button>`).join("")}</div>
      ${E.settings.get("plan.test", "") ? `<button class="btn wide pl-reset" data-sim="">Revenir à ma vraie version</button>` : ""}</div>`;

  // ------------------------------------------------------------------ module « Abonnement » (grand public uniquement)
  E.suite.register({
    id: "plans", group: "sync", title: "Abonnement", sub: "ETO Free, Pro, MAX, Ultra",
    icon: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
    onShow() { if (this._paint) this._paint(); },
    build(el, A) {
      let annual = E.settings.get("plan.annual", false);
      const paint = () => {
        const cur = P.plan();
        el.innerHTML = `<div class="pl-hero" style="--c:${cur.color}"><div class="pl-orbs"><i></i><i></i><i></i></div>
            <small>${P.isPrivate() ? "Ta version" : "Ton abonnement"}</small><h2>${esc(cur.name)} <em>${esc(cur.tier)}</em></h2>
            <p>${P.isPrivate() ? "Édition privée." : "Sans engagement."}</p></div>
          ${account()}
          ${testBar()}
          <div class="pl-period" role="tablist"><button data-a="0" class="${annual ? "" : "on"}">Mensuel</button><button data-a="1" class="${annual ? "on" : ""}">Annuel <i>−20 %</i></button><span class="pl-pind"></span></div>
          <div class="pl-list">${PUBLIC.map((p, i) => card(p, i, annual)).join("")}</div>
          <div class="card pl-cmp"><h3>Comparer</h3><table><thead><tr><th></th>${PUBLIC.map((p) => `<th style="--c:${p.color}">${esc(p.tier)}</th>`).join("")}</tr></thead><tbody>
            ${[["Tous les échecs", "✓", "✓", "✓", "✓"], ["Nettoyage manuel", "✓", "✓", "✓", "✓"], ["Mobile Improver automatique", "—", "✓", "✓", "✓"], ["Pilotage du PC", "—", "—", "✓", "✓"], ["Auto-Clipper IA, copilote", "—", "—", "✓", "✓"], ["Passerelle d\x27API", "—", "—", "✓", "✓"], ["Personnes / appareils", "1", "1", "1 + PC", "10 / 25"], ["Flotte, édition à ta marque", "—", "—", "—", "✓"]]
              .map((r) => `<tr><td>${r[0]}</td>${r.slice(1).map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
          <p class="pl-legal">Prix TTC. Résiliable à tout moment. <a href="#" data-legal="cgv">Conditions de vente</a> · <a href="#" data-legal="privacy">Confidentialité</a></p>`;
        el.querySelectorAll(".pl-period button").forEach((b) => (b.onclick = () => { annual = b.dataset.a === "1"; E.settings.set("plan.annual", annual); roll(); el.querySelectorAll(".pl-period button").forEach((x) => x.classList.toggle("on", x === b)); el.querySelector(".pl-period").dataset.a = annual ? "1" : "0"; }));
        el.querySelector(".pl-period").dataset.a = annual ? "1" : "0";
        wire(el, () => paint());
      };
      // les prix défilent vers leur nouvelle valeur
      function roll() {
        el.querySelectorAll(".pl-card").forEach((c) => {
          const p = BY[c.dataset.p], b = c.querySelector(".pl-price b"), bill = c.querySelector(".pl-bill"); if (!b) return;
          const from = +b.dataset.v, to = annual ? p.year / 12 : p.month, t0 = performance.now();
          b.dataset.v = to; if (bill && p.month) bill.textContent = annual ? `${eur(p.year)} € facturés par an · 2 mois offerts` : `ou ${eur(p.year)} € par an`;
          const st = (t) => { const k = Math.min(1, (t - t0) / 520), e = 1 - Math.pow(1 - k, 3); b.textContent = eur(Math.round((from + (to - from) * e) * 100) / 100); if (k < 1) requestAnimationFrame(st); };
          requestAnimationFrame(st); b.parentNode.classList.remove("tick"); void b.offsetWidth; b.parentNode.classList.add("tick");
        });
      }
      this._paint = paint; paint();
    },
  });

  // clics communs : choisir une offre, simuler une version
  function wire(el, repaint) {
    el._repaint = repaint; if (el._wired) return; el._wired = true;
    el.addEventListener("click", (e) => {
      repaint = el._repaint;
      const sim = e.target.closest("[data-sim]");
      if (sim) { const id = sim.dataset.sim; P.simulate(id); if (id) celebrate(BY[id]); E.vibrate && E.vibrate(12); repaint(); return; }
      const acc = e.target.closest("[data-acc]");
      if (acc) {
        const a = acc.dataset.acc;
        if (a === "signup" || a === "login") return accountSheet(a);
        if (a === "key") return keySheet("");
        if (a === "logout") { E.cloud.logout(); E.store.del && E.store.del("eto.license"); apply(true); return repaint(); }
        if (a === "refresh") return P.refreshLicense().then((c) => { E.ui.toast(c ? "Licence à jour." : "Serveur indisponible.", c ? "ok" : "warn"); repaint(); });
        if (a === "portal") return E.cloud.req("/eto/billing/portal", { method: "POST" }).then((r) => { if (r.status === 200 && r.json.url) E.native.openCheckout(r.json.url); else E.ui.toast(r.json.detail || "Aucun abonnement en ligne.", "warn"); });
      }
      const go = e.target.closest(".pl-go"); if (!go) return;
      const p = BY[go.closest(".pl-card").dataset.p]; if (!p || P.current() === p.id) return;
      if (!P.isTest() && p.month) return buy(p, E.settings.get("plan.annual", false));
      E.ui.sheet({ title: `${p.name} ${p.tier}`, html: `<p class="muted" style="line-height:1.55">${p.month ? `<b>${eur(p.month)} € par mois</b> ou ${eur(p.year)} € par an.<br><br>` : ""}Paiement disponible prochainement. Aucun montant n'est prélevé.${P.isTest() ? "<br><br>Version de test : tu peux simuler cette offre." : ""}</p>`,
        options: (P.isTest() ? [{ label: "Simuler " + p.name + " " + p.tier, cls: "pri", fn: () => { P.simulate(p.id); celebrate(p); repaint(); } }] : []).concat([{ label: "Fermer" }]) });
    });
  }

  // ------------------------------------------------------------------ module « Espace CEO » (éditions privées) — visible pour le CEO et dans l'app de test
  E.suite.register({
    id: "ceo", group: "sync", title: "Espace CEO", sub: "Éditions privées, simulateur",
    icon: '<path d="M2 18h20M4 18l-1-9 5 4 4-7 4 7 5-4-1 9"/>',
    onShow() { if (this._paint) this._paint(); },
    build(el) {
      const paint = () => {
        if (!P.ceoSpace()) { el.innerHTML = `<div class="card"><p class="muted">Espace réservé aux CEO.</p></div>`; return; }
        el.innerHTML = `<div class="pl-hero ceo" style="--c:#ef1748"><div class="pl-orbs"><i></i><i></i><i></i></div><small>Espace CEO</small><h2>Éditions <em>privées</em></h2>
            <p>Versions réservées à l'équipe.</p></div>
          ${testBar(true)}
          <div class="pl-list">${PRIVATE.map((p, i) => card(p, i, false)).join("")}</div>
          <div class="card pl-pub"><h3>Offres publiques<span class="sp">aperçu</span></h3>${PUBLIC.map((p) => `<div class="pl-row" style="--c:${p.color}">${ic(p.icon)}<b>${esc(p.name)} ${esc(p.tier)}</b><span>${p.month ? eur(p.month) + " € / mois" : "Gratuit"}</span>${P.current() === p.id ? '<i class="pl-act sm"><i></i>Actif</i>' : ""}</div>`).join("")}</div>
          <div class="card" id="ceo-eco"></div>
          <div class="card" id="ceo-enos"></div>
          <div class="card" id="ceo-lab"><h3>Laboratoire des bots<span class="sp">${E.settings.get("bots.lab", false) ? "visible" : "caché"}</span></h3>
            <p class="muted" style="font-size:13.5px;line-height:1.45;margin-bottom:10px">Bots en test, invisibles pour le public tant que ce réglage est coupé : V.O.I.D. et T.I.K. (à déplacer dans les variantes), A.P.E.X. et O.M.N.I. (variantes, introduction suspendue).</p>
            <label class="sw-row" style="display:flex;align-items:center;gap:10px"><input type="checkbox" id="ceo-lab-on" ${E.settings.get("bots.lab", false) ? "checked" : ""}> Afficher les bots en test (Défis, Variantes)</label></div>
          <div id="ceo-cleaner"></div><div id="ceo-admin"></div>`;
        wire(el, () => paint());
        const lab = el.querySelector("#ceo-lab-on");
        if (lab) lab.onchange = (e) => { E.settings.set("bots.lab", !!e.target.checked); if (E.defisHome) E.defisHome(); E.ui.toast(e.target.checked ? "Bots en test visibles (Défis, Variantes : rouvre le module)" : "Bots en test cachés", "ok"); paint(); };
        // E.N.O.S. : sa prise de conscience (il comprend qu'on gaffe exprès), son absence de 10 minutes, et de quoi le rappeler ou le provoquer tout de suite
        const ec = el.querySelector("#ceo-eco");                                   // monnaie : se créditer (js/eco.js)
        if (ec && E.eco) { ec.innerHTML = `<h3>${E.eco.NAME}<span class="sp">${E.eco.fmt(E.eco.bal())}</span></h3>${E.eco.giveHtml()}`; E.eco.giveWire(ec, () => { ec.querySelector(".sp").textContent = E.eco.fmt(E.eco.bal()); }); } else if (ec) ec.remove();
        const en = el.querySelector("#ceo-enos"), EM = E.enosMem;
        if (en && EM) {
          const left = EM.goneLeft(), mm = Math.floor(left / 60000), ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
          en.innerHTML = `<h3>E.N.O.S.<span class="sp">${EM.gone() ? "absent · retour dans " + mm + " min " + ss : EM.armed() ? "il a compris : discours au prochain coup contre lui" : "présent"}</span></h3>
            <p class="muted" style="font-size:13.5px;line-height:1.45;margin-bottom:10px">Quand tu gaffes exprès trop souvent, il s'en rend compte. À ton premier coup de la partie suivante contre lui, il arrête tout, parle, puis disparaît 10 minutes (parties, bilan, roasts, chat). ${EM.events()} prise${EM.events() > 1 ? "s" : ""} de conscience jusqu'ici.</p>
            <div class="f"><label for="ceo-aw-len">Longueur du prochain discours</label><div class="r"><select id="ceo-aw-len">${[["", "Automatique (longue la 1re fois, puis variable)"], ["short", "Courte · environ 1 min 30"], ["mid", "Moyenne · environ 2 min 30"], ["long", "Longue · 4 à 6 min selon le style"]].map(([v, n]) => `<option value="${v}" ${E.settings.get("enos.awlen", "") === v ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>
            <div class="f"><label for="ceo-aw-mode">Style du prochain discours</label><div class="r"><select id="ceo-aw-mode">${[["", "Automatique (classique la 1re fois, puis les styles tournent)"], ["classic", "Classique · il explique ce qu'il sait"], ["interro", "Interrogatoire · questions sarcastiques, prédiction scellée"], ["replay", "Pièces à conviction · il rejoue tes gaffes sur un plateau"]].map(([v, n]) => `<option value="${v}" ${E.settings.get("enos.awmode", "") === v ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>
            <div class="f"><label for="ceo-aw-lvl">Récidive (ce qu'il a déjà dit, et la sanction)</label><div class="r"><select id="ceo-aw-lvl">${[[0, "Première fois · absence de 10 min"], [1, "1re récidive · « tu n'as rien appris » · 30 min"], [2, "2e récidive · 1 h"], [3, "3e récidive et suivantes · 2 h"]].map(([v, n]) => `<option value="${v}" ${Math.min(3, EM.events()) === v ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>
            <div class="row"><button class="btn pri" id="ceo-recall"${EM.gone() ? "" : " disabled"}>RAPPELER E.N.O.S.</button><button class="btn" id="ceo-arm">${EM.armed() ? "DÉSARMER" : "ARMER LA PRISE DE CONSCIENCE"}</button></div>`;
          en.querySelector("#ceo-aw-len").onchange = (e) => E.settings.set("enos.awlen", e.target.value);
          en.querySelector("#ceo-aw-mode").onchange = (e) => E.settings.set("enos.awmode", e.target.value);
          en.querySelector("#ceo-aw-lvl").onchange = (e) => { EM.setEvents(+e.target.value); paint(); };
          en.querySelector("#ceo-recall").onclick = () => { EM.recall(); E.ui.toast("E.N.O.S. est de retour.", "ok"); paint(); };
          en.querySelector("#ceo-arm").onclick = () => { if (EM.armed()) EM.disarm(); else { EM.recall(); EM.arm(); E.ui.toast("Armé : joue un coup contre E.N.O.S.", "ok"); } paint(); };
        } else if (en) en.remove();
        cleaner(el.querySelector("#ceo-cleaner"));
        admin(el.querySelector("#ceo-admin"), paint);
      };
      this._paint = paint; paint();
    },
  });

  // ------------------------------------------------------------------ Espace CEO › ENOS Cleaner : désinstaller les autres versions installées (TEST, anciennes éditions)
  function cleaner(box) {
    if (!box) return;
    const N = E.native, size = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + " Go" : Math.round(b / 1e6) + " Mo"), day = (t) => (t ? new Date(t).toLocaleDateString("fr-FR") : "");
    const draw = () => {
      if (!N || !N.available || !N.enosApps) { box.innerHTML = `<div class="card pl-adm"><h3>ENOS Cleaner</h3><p class="muted">Disponible dans l'application Android.</p></div>`; return; }
      const apps = N.enosApps().sort((a, b) => (b.self - a.self) || (b.updated - a.updated)), others = apps.filter((a) => !a.self), tot = others.reduce((s, a) => s + (a.size || 0), 0);
      box.innerHTML = `<div class="card pl-adm cl-box"><h3>ENOS Cleaner<span class="sp">${apps.length} version${apps.length > 1 ? "s" : ""} installée${apps.length > 1 ? "s" : ""}</span></h3>
        <p class="muted">Les autres versions d'E.N.O.S. installées sur ce téléphone (TEST, anciennes éditions). Android demande de confirmer chaque désinstallation.</p>
        <div class="cl-list">${apps.map((a) => `<div class="cl-app${a.self ? " self" : ""}"><div><b>${esc(a.label)}</b><small>${esc(a.pkg)} · v${esc(a.version)} · ${size(a.size)}${a.updated ? " · mise à jour le " + day(a.updated) : ""}</small></div>
          ${a.self ? `<span class="cl-tag">Celle-ci</span>` : `<button class="btn" data-un="${esc(a.pkg)}">Désinstaller</button>`}</div>`).join("") || `<p class="muted">Aucune autre version.</p>`}</div>
        ${others.length > 1 ? `<button class="btn pri wide" data-un-all>Tout désinstaller (${others.length} · ${size(tot)})</button>` : ""}${!others.length ? `<p class="cl-ok">Rien à nettoyer : seule cette version est installée.</p>` : ""}</div>`;
      box.querySelectorAll("[data-un]").forEach((b) => (b.onclick = () => { if (!N.uninstallApp(b.dataset.un)) E.ui.toast("Désinstallation impossible.", "err"); }));
      const all = box.querySelector("[data-un-all]");
      if (all) all.onclick = () => { queue = others.map((a) => a.pkg); next(); };
    };
    // « tout désinstaller » : une fenêtre système après l'autre (on passe à la suivante quand l'application revient au premier plan)
    let queue = [];
    const next = () => { const p = queue.shift(); if (p && !N.uninstallApp(p)) next(); };
    const onVis = () => { if (document.hidden) return; if (!box.isConnected) return document.removeEventListener("visibilitychange", onVis); setTimeout(() => { draw(); if (queue.length) next(); }, 400); };
    document.addEventListener("visibilitychange", onVis);
    draw();
  }

  // ------------------------------------------------------------------ Espace CEO › générateur de clés + révocateur (compte CEO du serveur requis : c'est lui qui signe)
  const PLAB = (id) => { const p = BY[id] || BY.eto_free; return `<i class="pl-tag" style="--c:${p.color}">${esc(p.tier)}</i>`; };
  const dfr = (t) => (t ? new Date(t * 1000).toLocaleDateString("fr-FR") : "");
  const KST = { active: ["Disponible", "ok"], used: ["Utilisée", ""], expired: ["Expirée", "warn"], revoked: ["Révoquée", "bad"] };
  const SRC = (s) => (s.startsWith("key:") ? "clé n°" + s.slice(4) : ({ stripe: "Stripe", play: "Google Play", manual: "accordée", free: "", "": "" })[s] || s);
  function admin(box, repaint) {
    if (!box) return;
    const u = E.cloud && E.cloud.loggedIn() ? E.cloud.user() : null;
    if (!u || u.role !== "ceo") {
      box.innerHTML = `<div class="card pl-adm"><h3>${KEYIC}Clés et abonnements<span class="sp">serveur ETO</span></h3><p class="muted">Connexion au compte CEO requise${u ? ` (connecté en ${esc(u.email)}, rôle ${esc(u.role)})` : ""}.</p>
        <button class="btn pri wide" data-adm="login">Connecter le compte CEO</button></div>`;
      box.querySelector("[data-adm=login]").onclick = () => { if (u) E.cloud.logout(true); accountSheet("login"); const t = setInterval(() => { if (!document.querySelector("#sheet:not([hidden]) #pa-go")) { clearInterval(t); admin(box, repaint); } }, 600); };
      return;
    }
    box.innerHTML = `<div class="card pl-adm db-card"><h3>Tableau de bord<span class="sp">30 jours</span></h3><div id="db-body"><div class="gw-skel"></div></div></div>
      <div class="card pl-adm pl-gen"><h3>${KEYIC}Générateur de clés<span class="sp">licences légitimes</span></h3>
        <p class="muted">Chaque clé n'est affichée qu'une fois.</p>
        <div class="pl-form pl-g2">
          <label>Offre<select id="kg-plan">${PUBLIC.filter((p) => p.month).map((p) => `<option value="${p.id}"${p.id === "eto_max" ? " selected" : ""}>${esc(p.name + " " + p.tier)}</option>`).join("")}</select></label>
          <label>Durée<select id="kg-days"><option value="7">7 jours</option><option value="30" selected>1 mois</option><option value="90">3 mois</option><option value="365">1 an</option><option value="0">Sans limite</option></select></label>
          <label>Nombre de clés<input id="kg-count" type="number" min="1" max="200" value="1"></label>
          <label>Utilisations par clé<input id="kg-uses" type="number" min="1" max="1000" value="1"></label>
          <label>Valable (jours)<input id="kg-exp" type="number" min="0" max="3660" value="0" title="0 = pas de date limite d'activation"></label>
          <label>Note<input id="kg-note" type="text" maxlength="120" placeholder="presse, partenaire…"></label>
        </div>
        <p class="pl-err" id="kg-err"></p><button class="btn pri wide" id="kg-go">Générer</button>
        <div id="kg-out"></div>
        <h4 class="pl-h4">Clés créées<button class="pl-mini" id="kg-ref">Actualiser</button></h4><div id="kg-list" class="pl-klist"><p class="muted">Chargement…</p></div></div>
      <div class="card pl-adm pl-rev"><h3><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>Révocateur d'abonnement</h3>
        <p class="muted">Repasse un compte en ETO Free.</p>
        <div class="pl-form"><input id="rv-q" type="search" placeholder="Rechercher un e-mail…" autocomplete="off"></div>
        <div id="rv-list" class="pl-klist"><p class="muted">Chargement…</p></div></div>`;
    const $ = (q) => box.querySelector(q);
    const keys = async () => {
      const r = await E.cloud.req("/eto/admin/keys"); const L = $("#kg-list"); if (!L) return;
      if (r.status !== 200) { L.innerHTML = `<p class="pl-err">${esc(r.json.detail || "Serveur injoignable.")}</p>`; return; }
      L.innerHTML = r.json.keys.length ? r.json.keys.map((k) => `<div class="pl-krow" data-k="${k.id}">${PLAB(k.plan)}<span class="pl-kcode">••••-${esc(k.hint)}</span>
          <span class="pl-kmeta">${k.days ? k.days + " j" : "à vie"} · ${k.uses}/${k.max_uses}${k.note ? " · " + esc(k.note) : ""}${k.expires ? " · avant le " + dfr(k.expires) : ""}</span>
          <i class="pl-kst ${KST[k.status][1]}">${KST[k.status][0]}</i>${k.status === "revoked" ? "" : `<button class="pl-mini bad" data-krev="${k.id}">Révoquer</button>`}</div>`).join("") : `<p class="muted">Aucune clé pour l'instant.</p>`;
    };
    let qT = 0;
    const subs = async () => {
      const r = await E.cloud.req("/eto/admin/subs?q=" + encodeURIComponent(($("#rv-q") || {}).value || "")); const L = $("#rv-list"); if (!L) return;
      if (r.status !== 200) { L.innerHTML = `<p class="pl-err">${esc(r.json.detail || "Serveur injoignable.")}</p>`; return; }
      L.innerHTML = r.json.subscribers.length ? r.json.subscribers.map((x) => `<div class="pl-krow">${PLAB(x.plan)}<span class="pl-kcode">${esc(x.email)}</span>
          <span class="pl-kmeta">${x.plan === "eto_free" ? (x.status === "revoked" ? "révoqué" : "gratuit") : [SRC(x.source), x.period_end ? "jusqu'au " + dfr(x.period_end) : "sans limite"].filter(Boolean).join(" · ")}</span>
          ${x.plan !== "eto_free" ? `<button class="pl-mini bad" data-srev="${esc(x.email)}" data-src="${esc(x.source)}">Révoquer</button>` : ""}</div>`).join("") : `<p class="muted">Aucun compte ETO trouvé.</p>`;
    };
    $("#rv-q").addEventListener("input", () => { clearTimeout(qT); qT = setTimeout(subs, 300); });
    $("#kg-ref").onclick = () => { keys(); subs(); };
    $("#kg-go").onclick = async () => {
      const b = $("#kg-go"), err = $("#kg-err"); err.textContent = ""; b.disabled = true; b.textContent = "Génération…";
      try {
        const body = { plan: $("#kg-plan").value, days: +$("#kg-days").value, count: Math.max(1, Math.min(200, +$("#kg-count").value || 1)), max_uses: Math.max(1, Math.min(1000, +$("#kg-uses").value || 1)), expires_days: Math.max(0, +$("#kg-exp").value || 0), note: $("#kg-note").value };
        const r = await E.cloud.req("/eto/admin/keys", { method: "POST", body }); if (r.status !== 200) throw new Error(r.json.detail || "Refusé (" + r.status + ").");
        const p = BY[r.json.plan];
        $("#kg-out").innerHTML = `<div class="pl-kout" style="--c:${p.color}"><div class="pl-kohead">${PLAB(p.id)}<b>${r.json.codes.length} clé${r.json.codes.length > 1 ? "s" : ""} · ${r.json.days ? r.json.days + " jours" : "sans limite"}</b><button class="pl-mini" id="kg-all">Tout copier</button></div>
            ${r.json.codes.map((c, i) => `<button class="pl-kcodebig" data-copy="${esc(c)}" style="--i:${i}">${esc(c)}<small>copier</small></button>`).join("")}
            <p class="muted" style="font-size:12px">Copie-les maintenant.</p></div>`;
        $("#kg-all").onclick = () => copyText(r.json.codes.join("\n"));
        E.vibrate && E.vibrate(14); keys();
      } catch (e) { err.textContent = e.message; } finally { b.disabled = false; b.textContent = "Générer"; }
    };
    box.addEventListener("click", (e) => {
      const cp = e.target.closest("[data-copy]"); if (cp) return copyText(cp.dataset.copy);
      const kr = e.target.closest("[data-krev]");
      if (kr) {
        const s = E.ui.sheet({ title: "Révoquer la clé", html: `<p class="muted" style="line-height:1.5">La clé ne pourra plus être activée.</p><label class="pl-chk"><input type="checkbox" id="kr-subs"> Révoquer aussi les abonnements associés</label>`,
          options: [{ label: "Révoquer", cls: "bad", fn: async () => { const r = await E.cloud.req("/eto/admin/keys/revoke", { method: "POST", body: { id: +kr.dataset.krev, revoke_subs: !!(s.querySelector("#kr-subs") || {}).checked } });
            E.ui.toast(r.status === 200 ? `Clé révoquée${r.json.subscriptions_stopped ? ` · ${r.json.subscriptions_stopped} abonnement(s) coupé(s)` : ""}.` : r.json.detail || "Échec.", r.status === 200 ? "ok" : "warn"); keys(); subs(); } }, { label: "Annuler" }] });
        return;
      }
      const sr = e.target.closest("[data-srev]");
      if (sr) {
        const stripe = sr.dataset.src === "stripe";
        const s = E.ui.sheet({ title: "Révoquer l'abonnement", html: `<p class="muted" style="line-height:1.5"><b>${esc(sr.dataset.srev)}</b> repasse en ETO Free.</p>
            <div class="pl-form"><label>Motif (journal interne)<input id="rv-why" type="text" maxlength="200" placeholder="remboursement, fraude…"></label></div>
            ${stripe ? `<label class="pl-chk"><input type="checkbox" id="rv-bill" checked> Annuler le prélèvement Stripe</label>` : ""}`,
          options: [{ label: "Révoquer", cls: "bad", fn: async () => { const r = await E.cloud.req("/eto/admin/revoke", { method: "POST", body: { email: sr.dataset.srev, reason: (s.querySelector("#rv-why") || {}).value || "", cancel_billing: !!(s.querySelector("#rv-bill") || {}).checked } });
            E.ui.toast(r.status === 200 ? `Abonnement ${BY[r.json.previous].tier} révoqué${r.json.billing === "cancelled" ? " · prélèvement Stripe annulé" : ""}.` : r.json.detail || "Échec.", r.status === 200 ? "ok" : "warn"); subs(); } }, { label: "Annuler" }] });
      }
    });
    keys(); subs(); dash(box.querySelector("#db-body"));
  }
  P._admin = admin;
  async function dash(el) {
    const r = await E.cloud.req("/eto/admin/stats"); if (!el) return;
    if (r.status !== 200) { el.innerHTML = `<p class="pl-err">${esc(r.json.detail || "Serveur indisponible.")}</p>`; return; }
    const s = r.json, pub = PUBLIC.reduce((a, p) => a + (s.plans[p.id] || 0), 0), maxP = Math.max(1, ...PUBLIC.map((p) => s.plans[p.id] || 0));
    const pts = s.active_installs, mx = Math.max(1, ...pts), W = 300, H = 60;
    const line = pts.map((v, i) => `${(i / (pts.length - 1)) * W},${H - (v / mx) * (H - 6) - 3}`).join(" ");
    el.innerHTML = `<div class="db-kpi"><div><b>${pub}</b><span>Comptes ETO</span></div><div><b>${eur(s.mrr_eur)} €</b><span>Revenu mensuel</span></div>
        <div><b>${s.signups_30d}</b><span>Inscriptions</span></div><div><b>${pts[pts.length - 1]}<small style="font-size:13px;color:var(--muted)"> / ${s.installs_30d}</small></b><span>Installations actives</span></div>
        <div><b>${s.keys.redeemed}<small style="font-size:13px;color:var(--muted)"> / ${s.keys.created}</small></b><span>Clés activées</span></div><div><b>${s.teams} · ${s.ai_keys}</b><span>Équipes · clés IA</span></div></div>
      <svg class="db-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${line}" fill="none" stroke="#ef1748" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <div class="db-bars">${PUBLIC.map((p) => `<div style="--c:${p.color}"><span>${esc(p.tier)}</span><i style="width:${((s.plans[p.id] || 0) / maxP) * 100}%"></i><em>${s.plans[p.id] || 0}</em></div>`).join("")}</div>
      ${s.top_modules.length ? `<h4 class="pl-h4">Modules les plus ouverts</h4>${s.top_modules.slice(0, 6).map(([k, v]) => `<div class="pl-krow"><span class="pl-kcode">${esc(((E.modules && E.modules.list ? E.modules.list() : []).find((m) => m.id === k) || { n: k }).n)}</span><span class="pl-kmeta">${v} ouverture${v > 1 ? "s" : ""}</span></div>`).join("")}` : ""}`;
  }

  // démarrage : la marque et la couleur de la version active
  const start = () => { try { apply(false); } catch (e) { /* en-tête pas encore prêt */ } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else setTimeout(start, 0);
})();
