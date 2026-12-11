"""Bouton « INSTALLER LA DERNIÈRE APK » (Réglages › Mise à jour, 1.168) avec un FAUX pont natif : nouvelle APK annoncée, progression du téléchargement,
pause, installation, erreur ; APK déjà à jour ; ancienne APK sans le pont (lien direct vers le fichier, ouvert dans le navigateur) ; aucune erreur JS."""
from mobile_common import *

errs = []

FAKE = """
(() => {
  window.__apk = { state: 'new', calls: [], fail: false };
  const emit = (id, evt, p, ms) => setTimeout(() => window.ENOS.native._cb(id, evt, JSON.stringify(p)), ms || 20);
  const impl = {
    isTestBuild: () => true,
    version: () => '1.167',
    apkCheck(id) {
      __apk.calls.push('check');
      const loc = { name: '1.167', code: 167, commit: 'c2e24a68093dabaef0145fe1a4ca64a5fa7b7621' };
      if (__apk.state === 'error') return emit(id, 'apk', { state: 'error', msg: 'APK introuvable sur GitHub (HTTP 404).' });
      emit(id, 'apk', { state: __apk.state, name: __apk.state === 'new' ? '1.168' : '1.167', code: 168, size: 420834973, built: '2026-12-10T22:10Z',
        commit: __apk.state === 'new' ? 'ffffffffffffffffffffffffffffffffffffffff' : loc.commit, local: loc, url: 'x', test: true });
    },
    apkInstall(id) {
      __apk.calls.push('install'); __apk.id = id;
      const T = 420834973;
      [0.1, 0.35, 0.6].forEach((f, i) => emit(id, 'prog', { phase: 'dl', got: Math.round(T * f), total: T }, 60 + i * 80));
      if (__apk.fail) return emit(id, 'done', { state: 'error', msg: 'Installation impossible : empreinte incorrecte' }, 400);
      if (__apk.pause) return;
      emit(id, 'prog', { phase: 'install' }, 400);
      emit(id, 'done', { state: 'installing', msg: 'Android va te demander de confirmer la mise à jour. Eto redémarre ensuite.' }, 600);
    },
    apkCancel() { __apk.calls.push('cancel'); emit(__apk.id, 'done', { state: 'cancelled', msg: 'Téléchargement mis en pause : retouche le bouton pour reprendre.' }); },
  };
  window.Enos = new Proxy(impl, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? () => '' : undefined) });
})();
"""

with sync_playwright() as pw:
    b, ctx = launch(pw)
    ctx.add_init_script(FAKE)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    check(ev("ENOS.native.available && ENOS.native.apk.can()"), "pont natif (faux) avec la mise à jour d'APK")
    check(ev("ENOS.native.apk.url()") == "https://github.com/nassime-mnj/Enos/releases/download/mobile-test/ENOS-test.apk", "lien direct de l'APK TEST")

    # ---- nouvelle APK : annoncée, bouton principal
    ev("ENOS.settingsUi.open('upd')")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('1.168')", timeout=5000)
    msg, btn = pg.inner_text("#st-apk-msg"), pg.inner_text("#st-apk-btn")
    check("Nouvelle APK 1.168" in msg and "401 Mo" in msg and "c2e24a6" in msg, "annonce : « %s »" % msg)
    check(btn.upper() == "INSTALLER LA 1.168" and "pri" in pg.get_attribute("#st-apk-btn", "class"), "bouton : %s" % btn)
    pg.screenshot(path="/tmp/claude-0/apk_new.png")

    # ---- pause pendant le téléchargement
    ev("__apk.pause = true")
    pg.click("#st-apk-btn")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('60 %')", timeout=5000)
    check(pg.is_visible("#st-apk-bar") and pg.inner_text("#st-apk-btn").upper() == "PAUSE", "progression visible, bouton PAUSE : « %s »" % pg.inner_text("#st-apk-msg"))
    w = ev("document.querySelector('#st-apk-bar i').style.width")
    check(w.startswith("60"), "barre à %s" % w)
    pg.screenshot(path="/tmp/claude-0/apk_dl.png")
    pg.click("#st-apk-btn")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('pause')", timeout=5000)
    check("cancel" in ev("__apk.calls") and not pg.is_visible("#st-apk-bar"), "pause : téléchargement arrêté, reprise possible")

    # ---- reprise jusqu'à l'installation ; la progression survit à la fermeture des Réglages
    ev("__apk.pause = false")
    pg.click("#st-apk-btn")
    pg.wait_for_timeout(150)
    ev("ENOS.ui.closeSheet(true)")
    pg.wait_for_timeout(120)
    ev("ENOS.settingsUi.open('upd')")
    pg.wait_for_timeout(80)
    check(pg.is_visible("#st-apk-bar"), "Réglages rouverts pendant le téléchargement : la progression est toujours là")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('confirmer')", timeout=5000)
    check(ev("__apk.calls.filter((c) => c === 'install').length") == 2, "installation lancée (Android demande la confirmation)")

    # ---- erreur
    ev("__apk.fail = true")
    pg.click("#st-apk-btn")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('empreinte')", timeout=5000)
    check(not pg.is_disabled("#st-apk-btn"), "erreur affichée, bouton de nouveau actif")

    # ---- déjà à jour
    ev("__apk.state = 'same'; __apk.fail = false")
    ev("ENOS.ui.closeSheet(true)")
    pg.wait_for_timeout(120)
    ev("ENOS.settingsUi.open('upd')")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('déjà')", timeout=5000)
    check(pg.inner_text("#st-apk-btn").upper() == "RÉINSTALLER L'APK", "déjà à jour : « %s »" % pg.inner_text("#st-apk-msg"))

    # ---- APK introuvable (CI en cours)
    ev("__apk.state = 'error'")
    ev("ENOS.ui.closeSheet(true)")
    pg.wait_for_timeout(120)
    ev("ENOS.settingsUi.open('upd')")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('404')", timeout=5000)
    check(pg.inner_text("#st-apk-btn").upper() == "RÉESSAYER", "APK introuvable : RÉESSAYER")
    ev("__apk.state = 'new'")
    pg.click("#st-apk-btn")
    pg.wait_for_function("(document.querySelector('#st-apk-msg') || {}).textContent.includes('1.168')", timeout=5000)
    check(ev("__apk.calls.filter((c) => c === 'install').length") == 3, "RÉESSAYER revérifie sans télécharger")
    check(not errs, "aucune erreur JS : %s" % errs)
    b.close()

    # ---- ancienne APK (pas de pont apkCheck) : lien direct dans le navigateur
    errs2 = []
    b, ctx = launch(pw)
    ctx.add_init_script(FAKE.replace("apkCheck(id) {", "__no(id) {").replace("typeof k === 'string' ?", "typeof k === 'string' && !/^apk/.test(k) ?"))
    pg = open_app(ctx, errs2)
    ev = pg.evaluate
    check(not ev("ENOS.native.apk.can()"), "ancienne APK : pas de mise à jour intégrée")
    ev("ENOS.settingsUi.open('upd')")
    pg.wait_for_selector("#st-apk-btn")
    check("navigateur" in pg.inner_text("#st-apk-msg"), "explication : « %s »" % pg.inner_text("#st-apk-msg"))
    urls = []
    pg.route("https://github.com/**", lambda r: (urls.append(r.request.url), r.fulfill(status=204)))
    pg.click("#st-apk-btn")
    pg.wait_for_timeout(600)
    check(urls and urls[0].endswith("/releases/download/mobile-test/ENOS-test.apk"), "le bouton ouvre le lien direct : %s" % urls[:1])
    check(not errs2, "aucune erreur JS : %s" % errs2)
    b.close()

print("\n%d échec(s)" % len(BAD))
