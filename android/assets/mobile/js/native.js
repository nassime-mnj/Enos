"use strict";
// Façade du pont Android (`window.Enos`, classe LocalBridge.java). En navigateur de bureau (développement), un repli minimal permet de tester l'interface.
// Règle d'or : le JavaScript ne LIT jamais une clé d'API. Il demande à Java « appelle ce service » ; Java injecte la clé.
(() => {
  const E = window.ENOS;
  const B = window.Enos;
  const N = (E.native = { available: typeof B !== "undefined" });
  const calls = new Map();
  let seq = 1;

  // Java -> JS : événements d'un appel asynchrone (en-têtes, morceaux de réponse, fin, erreur) et changements de réseau
  N._cb = (id, evt, payload) => { const f = calls.get(id); if (f) f(evt, payload); };
  N._net = (online, transport) => E.emit("net", { online: !!online, transport: transport || "" });

  const parse = (s, d) => { try { return JSON.parse(s); } catch (e) { return d; } };

  // ------------------------------------------------------------------ coffre (Android Keystore AES-GCM)
  const devVault = () => parse(E.ls.get("enos.devvault"), {}) || {};                   // navigateur de bureau uniquement (NON sécurisé, développement)
  const devSave = (d) => E.ls.set("enos.devvault", JSON.stringify(d));
  N.vault = {
    has: (k) => (N.available ? !!B.vaultHas(k) : !!devVault()[k]),
    set: (k, v) => { if (N.available) return !!B.vaultSet(k, String(v)); const d = devVault(); d[k] = v; devSave(d); return true; },
    del: (k) => { if (N.available) return B.vaultDel(k); const d = devVault(); delete d[k]; devSave(d); return true; },
  };

  // ------------------------------------------------------------------ HTTP via Java (clés injectées côté Java, liste blanche de services)
  // providers : groq | openrouter | eleven_enos | eleven_eto | zeus | moodle | pc | chesscom | lichess (GET publics, ETO Coach)
  // opts : {provider, path, method, headers, body, bin}. handlers : {head(status,ctype), chunk(text|Uint8Array), end(), error(msg)}
  N.request = (opts, h) => {
    const id = seq++;
    h = h || {};
    if (!N.available) { devRequest(opts, h); return { id, cancel() {} }; }
    const decode = opts.bin ? (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : (t) => t;
    calls.set(id, (evt, p) => {
      if (evt === "head") { const j = parse(p, {}); if (h.head) h.head(j.status, j.ctype); }
      else if (evt === "chunk") { if (h.chunk) h.chunk(decode(p)); }
      else if (evt === "end") { calls.delete(id); if (h.end) h.end(); }
      else if (evt === "error") { calls.delete(id); if (h.error) h.error(String(p)); }
    });
    B.http(id, JSON.stringify({ provider: opts.provider, path: opts.path || "/", method: opts.method || "GET", headers: opts.headers || {}, body: opts.body == null ? "" : String(opts.body), bin: !!opts.bin }));
    return { id, cancel() { B.cancel(id); calls.delete(id); } };
  };
  // ------------------------------------------------------------------ voix du SYSTÈME Android (SysTts.java) : secours sans clé ElevenLabs (le WebView n'a pas speechSynthesis)
  //   N.tts.ok() : moteur prêt (le premier appel le démarre) · N.tts.speak(texte, vitesse) -> Promise<bool> résolue à la fin de la phrase · N.tts.stop()
  N.tts = {
    state: () => { try { return N.available && typeof B.ttsState === "function" ? B.ttsState() : -1; } catch (e) { return -1; } },
    ok: () => N.tts.state() === 2,
    speak: (text, rate) => new Promise((res) => {
      if (!N.tts.ok()) return res(false);
      const id = seq++;
      calls.set(id, (evt) => { calls.delete(id); res(evt === "end"); });
      let started = false; try { started = !!B.ttsSpeak(id, String(text || ""), rate || 1); } catch (e) { started = false; }
      if (!started) { calls.delete(id); res(false); }
    }),
    stop: () => { try { if (N.available && typeof B.ttsStop === "function") B.ttsStop(); } catch (e) { /* rien */ } },
  };
  if (N.available) N.tts.state();                                   // démarrage du moteur dès l'ouverture : il est prêt quand on en a besoin
  // Promesses : {status, text, json()} | {status, bytes, ctype}
  N.fetch = (opts) => new Promise((res, rej) => {
    let status = 0, ctype = "", size = 0;
    const parts = [];
    N.request(opts, {
      head: (s, c) => { status = s; ctype = c || ""; },
      chunk: (c) => { parts.push(c); size += c.length; },
      end: () => {
        if (opts.bin) { const out = new Uint8Array(size); let o = 0; parts.forEach((p) => { out.set(p, o); o += p.length; }); res({ status, ctype, bytes: out }); }
        else { const text = parts.join(""); res({ status, ctype, text, json: () => parse(text, null) }); }
      },
      error: (m) => rej(new Error(m)),
    });
  });

  // ------------------------------------------------------------------ PC (TLS épinglé, jeton Bearer, identifiant d'appareil : tout côté Java)
  function oneShot(kind, start) {
    return new Promise((res) => {
      if (!N.available) return res(kind === "probe" ? { ok: false } : { error: "pont natif absent" });
      const id = seq++;
      calls.set(id, (evt, p) => { calls.delete(id); res(parse(p, {})); });
      start(id);
      return undefined;
    });
  }
  N.pc = {
    config: () => (N.available ? parse(B.pcConfig(), {}) : { addrs: E.settings.get("pcAddrs", ""), pinned: false, paired: false }),
    setAddrs: (s) => (N.available ? B.pcSetAddrs(String(s)) : E.settings.set("pcAddrs", s)),
    fingerprint: (addr) => oneShot("fp", (id) => B.pcFingerprint(id, addr)),
    pin: (addr, fp) => (N.available ? B.pcPin(addr, fp) : true),
    probe: (timeoutMs) => oneShot("probe", (id) => B.pcProbe(id, timeoutMs || 1500)),
    clear: () => { if (N.available) B.pcClear(); },
  };

  // ------------------------------------------------------------------ fichiers
  N.files = {
    pickTree: () => oneShot("tree", (id) => B.treePick(id)),
    list: (uri, docId) => (N.available ? parse(B.treeList(uri, docId || ""), []) : []),
    op: (op, args) => (N.available ? parse(B.treeOp(op, JSON.stringify(args)), { ok: false }) : { ok: false, error: "pont natif absent" }),
    // collection : "images" -> Pictures/ENOS, "downloads" -> Download/ENOS
    save: async (name, mime, bytes, collection, onProgress) => {
      if (!N.available) return false;
      const col = collection || "downloads", size = bytes.size != null ? bytes.size : bytes.length;
      if (size <= 1500000 && !(bytes instanceof Blob)) {                                                       // petit fichier : un seul appel
        let bin = ""; const CH = 0x8000;
        for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
        return !!B.saveMedia(name, mime, btoa(bin), col);
      }
      if (!B.saveBegin) return false;                                                                           // anciens pilotes natifs : refus propre (pas de plantage)
      const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime }), CH = 786432;               // 768 Ko (multiple de 3) -> ~1 Mo de base64 par appel
      if (!B.saveBegin(name, mime, col)) { if (window.EnosCrash) EnosCrash.add("SAUVEGARDE", "saveBegin refusé : " + name + " (" + Math.round(size / 1048576) + " Mo)"); return false; }
      try {
        for (let o = 0; o < blob.size; o += CH) {
          const u8 = new Uint8Array(await blob.slice(o, o + CH).arrayBuffer()); let bin = ""; const S = 0x8000;
          for (let i = 0; i < u8.length; i += S) bin += String.fromCharCode.apply(null, u8.subarray(i, i + S));
          if (!B.saveChunk(btoa(bin))) { B.saveEnd(false); if (window.EnosCrash) EnosCrash.add("SAUVEGARDE", "morceau refusé à " + Math.round(o / 1048576) + " / " + Math.round(size / 1048576) + " Mo"); return false; }
          if (onProgress) onProgress(Math.min(1, (o + CH) / blob.size));
          await new Promise((r) => setTimeout(r, 0));
        }
        const fin = !!B.saveEnd(true); if (!fin && window.EnosCrash) EnosCrash.add("SAUVEGARDE", "finalisation refusée : " + name); return fin;
      } catch (e) { if (window.EnosCrash) EnosCrash.add("SAUVEGARDE", "exception : " + (e && e.message)); try { B.saveEnd(false); } catch (e2) { /* rien */ } return false; }
    },
  };

  // ------------------------------------------------------------------ sauvegarde de l'application : Download/ENOS/enos-sauvegarde-*.json (survit à la désinstallation)
  N.backup = {
    can: () => !!(N.available && B.backupWrite),
    write: (name, text) => !!(N.available && B.backupWrite && B.backupWrite(name, text)),
    list: () => (N.available && B.backupList ? parse(B.backupList(), []) : []),
    read: (id) => (N.available && B.backupRead ? B.backupRead(String(id)) : ""),
  };

  // ------------------------------------------------------------------ Mobile Improver (Improver.java) — pont lu paresseusement (un faux pont peut être injecté dans les tests)
  N.stream = (start, onEvt) => { const id = seq++; calls.set(id, (evt, p) => { let j = p; try { j = JSON.parse(p); } catch (e) { /* texte */ } if (onEvt(evt, j) === true) calls.delete(id); }); start(id); return id; };
  const IB = () => { const b = window.Enos; return b && typeof b.improverState === "function" ? b : null; };
  N.improver = {
    available: () => !!IB(),
    state: () => (IB() ? parse(IB().improverState(), {}) : {}),
    config: (o) => { if (IB()) IB().improverConfig(JSON.stringify(o || {})); },
    schedule: (on) => !!(IB() && IB().improverSchedule(!!on)),
    run: (onEvt) => (IB() ? N.stream((id) => IB().improverRun(id), onEvt) : 0),
    cancel: () => { if (IB()) IB().improverCancel(); },
    apply: () => new Promise((res) => { if (!IB()) return res({ ok: false, error: "pont natif absent" }); N.stream((id) => IB().improverApply(id), (evt, p) => { if (evt === "applied") { res(p || {}); return true; } return false; }); }),
    restore: (tid) => new Promise((res) => { if (!IB()) return res({ ok: false }); N.stream((id) => IB().improverRestore(id, String(tid)), (evt, p) => { if (evt === "restored") { res(p || {}); return true; } return false; }); }),
    discard: () => { if (IB()) IB().improverDiscard(); },
    emptyTrash: () => { if (IB()) IB().improverEmptyTrash(); },
  };
  // notification Android -> module à ouvrir (ex. « improver »)
  N._module = () => { const b = window.Enos; const m = b && b.pendingModule ? String(b.pendingModule() || "") : ""; if (m && E.modules) { if (E.ui) E.ui.go("tools"); E.modules.open(m); } };

  // ------------------------------------------------------------------ import de la configuration du PC (fichier chiffré ; le code est vérifié par Java)
  N.pendingImport = () => (N.available ? B.pendingImport() : "");
  N.importApply = (blob, code) => oneShot("import", (id) => B.importApply(id, blob || "", code || ""));

  // ------------------------------------------------------------------ divers
  N.deviceId = () => (N.available ? B.deviceId() : "dev-browser");
  N.version = () => (N.available ? B.version() : "dev");
  N.openCheckout = (url) => (N.available ? !!(B.openCheckout && B.openCheckout(String(url || ""))) : (/^https:\/\/(checkout|billing)\.stripe\.com\//.test(url) ? !!window.open(url, "_blank") : false));
  N.openSupportMail = (subject, body) => (N.available && B.openSupportMail ? !!B.openSupportMail(String(subject || ""), String(body || "")) : (location.href = "mailto:dualpulse.co@gmail.com?subject=" + encodeURIComponent(subject || "") + "&body=" + encodeURIComponent(body || ""), true));
  N.isTestBuild = () => (N.available ? !!(B.isTestBuild && B.isTestBuild()) : true);          // navigateur de développement = environnement de test
  // Mise à jour instantanée du web de l'application depuis GitHub (sans réinstaller l'APK) : {state: uptodate|applied|ready|needs_apk|error, n, msg}
  N.webUpdate = (apply) => oneShot("webupd", (id) => B.webUpdate(id, !!apply));
  /** ENOS Cleaner : versions installées (com.nasko.*) et désinstallation (fenêtre système, confirmée par l'utilisateur) */
  N.enosApps = () => (N.available && B.enosApps ? parse(B.enosApps(), []) : []);
  N.uninstallApp = (pkg) => !!(N.available && B.uninstallApp && B.uninstallApp(String(pkg || "")));
  N.webUpdateInfo = () => (N.available && B.webUpdateInfo ? parse(B.webUpdateInfo(), {}) : { label: "", branch: "main", auto: true });
  N.setWebUpdate = (branch, auto) => { if (N.available && B.setWebUpdate) B.setWebUpdate(String(branch || ""), !!auto); };
  // Dernière APK publiée par la CI (pré-version GitHub « mobile-test » pour Eto TEST, « mobile-latest » sinon) : vérifier, télécharger, installer (ApkUpdate.java).
  // Ancienne APK sans ce pont : lien DIRECT vers le fichier, ouvert dans le navigateur du téléphone (téléchargement puis installation, sans fouiller GitHub).
  N.apk = {
    can: () => !!(N.available && B.apkCheck),
    url: () => "https://github.com/nassime-mnj/Enos/releases/download/" + (N.isTestBuild() ? "mobile-test/ENOS-test.apk" : "mobile-latest/ENOS-release.apk"),
    check: () => oneShot("apk", (id) => B.apkCheck(id)),
    install: (onEvt) => N.stream((id) => B.apkInstall(id), (evt, p) => { onEvt(evt, p || {}); return evt === "done"; }),
    cancel: () => { if (N.available && B.apkCancel) B.apkCancel(); },
    browser: () => {
      if (!N.available) return window.open(N.apk.url(), "_blank");
      const a = document.createElement("a");                       // navigation vers un autre site : MainActivity l'ouvre dans le navigateur
      a.href = N.apk.url();
      document.body.appendChild(a); a.click(); a.remove();
      return true;
    },
  };
  // Super Enos : true = l'entraînement continue en arrière-plan (service de premier plan Android + verrou de réveil), false = relâche
  N.keepScreen = (on) => { try { if (N.available && B.keepScreen) B.keepScreen(!!on); } catch (e) { /* ancienne coque : écran toujours allumé */ } };   // 1.177 : écran allumé pendant une partie ou un rendu seulement
  N.keepAlive = (on, text) => { try { if (N.available && B.keepAlive) B.keepAlive(!!on, text || ""); } catch (e) { /* ancienne coque sans service : l'entraînement s'arrête avec l'écran */ } };
  N.openPcUi = () => { if (N.available) B.openPcUi(); };
  /** notification simple ; module : écran ouvert quand on la touche (ex. « multiedit ») */
  N.notify = (title, text, module) => { try { if (N.available && B.notify) B.notify(String(title || ""), String(text || ""), String(module || "")); } catch (e) { /* ancienne coque */ } };
  // Menu Partager d'Android : une image envoyée à E.N.O.S. (capture d'écran d'un échiquier) -> base64, lue une seule fois
  N.pendingShare = () => { const b = window.Enos; return N.available && b && b.pendingShare ? b.pendingShare() : ""; };
  N.clipImage = () => { try { const b = window.Enos; return N.available && b && b.clipImage ? b.clipImage() : ""; } catch (e) { return ""; } };   // image du presse-papiers (le WebView refuse navigator.clipboard.read pour les images)
  N.openPcModule = (id) => { if (N.available) B.openPcModule(String(id)); else U_dev(id); };
  function U_dev(id) { if (E.ui) E.ui.toast("Ouvre « " + id + " » : disponible dans l'application Android.", "warn"); }
  N.wake = () => { if (N.available) B.wake(); };

  // ------------------------------------------------------------------ repli navigateur de bureau (développement) : fetch direct, coffre factice
  function devRequest(o, h) {
    const bases = { groq: "https://api.groq.com", openrouter: "https://openrouter.ai", eleven_enos: "https://api.elevenlabs.io", eleven_eto: "https://api.elevenlabs.io" };
    const key = (n) => devVault()[n] || "";
    if (o.provider === "cloud" || o.provider === "cloud_refresh" || o.provider === "cloud_logout") return devCloud(o, h);
    if (!bases[o.provider]) { setTimeout(() => { if (h.error) h.error("service indisponible hors de l'application"); }, 0); return; }
    const headers = Object.assign({ "Content-Type": "application/json" }, o.headers || {});
    if (o.provider === "groq" || o.provider === "openrouter") headers.Authorization = "Bearer " + key(o.provider);
    else headers["xi-api-key"] = key(o.provider);
    fetch(bases[o.provider] + o.path, { method: o.method || "GET", headers, body: o.body || undefined }).then(async (r) => {
      if (h.head) h.head(r.status, r.headers.get("content-type") || "");
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) { const { done, value } = await rd.read(); if (done) break; if (h.chunk) h.chunk(o.bin ? value : dec.decode(value, { stream: true })); }
      if (h.end) h.end();
    }).catch((e) => { if (h.error) h.error(e.message); });
  }

  // Service cloud (Dual Pulse) en navigateur de bureau : mêmes règles que NativeHttp.java (adresse du coffre, jeton injecté, jamais renvoyé au JS) — développement et tests.
  async function devCloud(o, h) {
    const v = devVault(), base = (v.cloud_url || "").replace(/\/$/, "");
    const done = (status, body) => { if (h.head) h.head(status, "application/json"); if (h.chunk) h.chunk(typeof body === "string" ? body : JSON.stringify(body)); if (h.end) h.end(); };
    try {
      if (!/^https?:\/\//.test(base)) throw new Error("serveur cloud non configuré");
      if (o.provider === "cloud_logout") { delete v.cloud_access; delete v.cloud_refresh; delete v.cloud_update_base; devSave(v); return done(200, { ok: true }); }
      if (o.provider === "cloud_refresh") {
        if (!v.cloud_refresh) throw new Error("session cloud absente");
        const r = await fetch(base + "/launcher/v1/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: v.cloud_refresh }) });
        if (!r.ok) { if (r.status === 401) { delete v.cloud_access; delete v.cloud_refresh; devSave(v); } throw new Error("session cloud refusée (" + r.status + ")"); }
        const j = await r.json(); v.cloud_access = j.access_token; v.cloud_refresh = j.refresh_token; devSave(v);
        return done(200, { user: j.user, role: j.role });
      }
      if (!/^\/launcher\/v1\//.test(o.path)) throw new Error("chemin refusé");
      const headers = Object.assign({}, o.headers || {});
      if (v.cloud_access) headers.Authorization = "Bearer " + v.cloud_access;
      const r = await fetch(base + o.path, { method: o.method || "GET", headers, body: o.body || undefined, redirect: "manual" });
      done(r.status, await r.text());
    } catch (e) { if (h.error) h.error(e.message); }
  }
})();
