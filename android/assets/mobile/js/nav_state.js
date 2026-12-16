"use strict";
// REPRISE AU RETOUR (1.177) : quand on quitte E.N.O.S., Android peut fermer l'application en arrière-plan (mémoire) ;
// au retour, elle repartait de l'accueil. On garde donc l'écran en cours (onglet + module ouvert) et on le rouvre au lancement suivant
// s'il date de moins de 3 heures. Une partie des Défis en cours reprend aussi (m_defis.js : « defi.live », E._navResume).
//   - enregistré : à chaque changement d'onglet ou de module, quand l'application passe en arrière-plan (visibilitychange / pagehide)
//     et à la demande de la coque Android (onPause → ENOS.navSave())
//   - rien de sensible : seulement des identifiants d'écran ; le coffre (vault) se reverrouille de lui-même
(() => {
  const E = window.ENOS;
  const KEY = "nav.state", FRESH = 3 * 3600e3;
  const NEVER = new Set(["vault"]);                                   // écrans qu'on ne rouvre jamais tout seuls
  let mod = "", ready = false;
  const ON = location.protocol === "file:" || /[?&]restore=1/.test(location.search);   // l'application Android (file://) ; les tests l'activent avec ?restore=1
  const save = () => {
    if (!ready) return;
    try { E.settings.set(KEY, { tab: (E.ui && E.ui.tab && E.ui.tab()) || "home", mod, t: Date.now() }); } catch (e) { /* stockage indisponible */ }
  };
  E.navSave = save;
  const hook = () => {
    if (!E.tools || !E.tools.show || E.tools._nav) return;
    const o = E.tools.show;
    E.tools.show = function (id) { mod = id || ""; const r = o.apply(this, arguments); save(); return r; };
    E.tools._nav = true;
  };
  /** appelé par boot.js une fois l'interface prête */
  E.navRestore = () => {
    hook();
    if (!ON) { ready = true; return; }
    let s = null; try { s = E.settings.get(KEY, null); } catch (e) { s = null; }
    ready = true;
    if (!s || !s.t || Date.now() - s.t > FRESH) return save();
    try {
      if (s.mod && s.tab === "tools" && !NEVER.has(s.mod) && E.modules && E.modules.all && E.modules.all().includes(s.mod)) {
        E.ui.go("tools", { silent: true });
        E._navResume = s.mod;                                           // le module, s'il le sait, reprend aussi son état (ex. Défis : la partie en cours)
        E.modules.open(s.mod);
        setTimeout(() => { if (E._navResume === s.mod) E._navResume = ""; }, 4000);
      } else if (s.tab && s.tab !== "home") E.ui.go(s.tab, { silent: true });
    } catch (e) { /* écran introuvable : on reste à l'accueil */ }
    save();
  };
  if (E.on) E.on("tab", () => save());
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  window.addEventListener("pagehide", save);
})();
