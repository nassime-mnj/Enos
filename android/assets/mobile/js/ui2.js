"use strict";
// NOUVEAU DESIGN (prototype, réglage « ui.v2 » : Réglages › Profil) — direction « sérigraphie » : papier noir, encre crème, rouge E.N.O.S. rare,
// titres en Anton, illustrations imprimées (img/art/*.webp, 3 encres exactes). Aucun halo, aucun dégradé : la hiérarchie vient de la taille et du vide.
// Couvre pour l'instant l'ACCUEIL, la page MODULES et les pages de catégorie (js/hub.js lit E.ui2.on()). Le reste de l'application garde l'ancien style.
(() => {
  const E = window.ENOS, esc = E.esc;
  const on = () => E.settings.get("ui.v2", false) === true;
  document.documentElement.classList.toggle("ui2", on());

  // illustrations par catégorie (celles qui n'en ont pas encore restent typographiques)
  // adresses ABSOLUES : une url() relative dans une variable CSS (--art) se résout par rapport à la feuille qui l'utilise (css/ui2.css), pas à la page
  const abs = (p) => new URL(p, document.baseURI).href;
  const ART = { echecs: abs("img/art/echecs.webp"), jeux: abs("img/art/jeux.webp"), clipedit: abs("img/art/clipedit.webp"), cloud: abs("img/art/cloud.webp"), outils: abs("img/art/outils.webp") };
  // une phrase par catégorie, dite simplement (pas de liste à deux-points, pas de compteur)
  const PITCH = {
    echecs: "Des bots qui ont du caractère, des leçons, et ton bilan après chaque partie.",
    jeux: "Néo-Cité, poker, mini-golf, bowling. Seul ou contre les bots.",
    clipedit: "Transforme tes parties en vidéos prêtes à poster.",
    cloud: "Ton compte, tes sauvegardes, le lien avec le PC.",
    parametres: "Réglages, thèmes et abonnement.",
    codage: "Apprendre le C, coder sur le téléphone.",
    outils: "PDF, photos, son, nettoyage du téléphone.",
    organisation: "Agenda, dépenses, abonnements, dossiers.",
    ordinateur: "Piloter le PC à distance.",
  };
  // E.N.O.S. accueille (phrases fixes, vraies à chaque ouverture ; ton sec, sans référence religieuse)
  const LINES = ["Tu reviens toujours.", "Je calcule pendant que tu hésites.", "Je ne dors pas. Toi, si.", "Encore toi. Bien.", "Assieds-toi. On commence quand je veux.", "Je t'attendais. Pas longtemps."];
  const line = () => LINES[Math.floor(Date.now() / 864e5) % LINES.length];

  const catOf = (id) => { const C = (E.hub && E.hub.CATS) || []; for (const c of C) for (const s of c.sections) if (s.items.some((it) => it[0] === id)) return c; return null; };
  const modName = (id) => { const m = E.modules && E.modules.list && E.modules.list().find((x) => x.id === id); return m ? m.n : ""; };

  // ------------------------------------------------------------------ ACCUEIL
  function home() {
    const host = document.getElementById("h-v2");
    if (!host) return;
    if (!on()) { host.hidden = true; return; }
    host.hidden = false;
    const d = new Date(), h = d.getHours();
    const hello = h < 5 || h >= 19 ? "Bonsoir" : h < 12 ? "Bonjour" : "Salut";
    const name = (E.ai && E.ai.name && E.ai.name()) || "";
    const date = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const last = (E.settings.get("hub.recent", []) || []).find((id) => modName(id));
    const lc = last ? catOf(last) : null;
    const resume = last
      ? { id: last, k: "Reprendre", t: modName(last), art: (lc && ART[lc.id]) || ART.echecs }
      : { id: "chess", k: "Première partie", t: "Défier E.N.O.S.", art: ART.echecs };
    host.innerHTML = `
      <div class="u2-hero" style="--art:url('${abs("img/art/oeil.webp")}')">
        <div class="u2-date">${esc(date)}</div>
        <h1 class="u2-hi">${esc(hello)},<b>${esc(name || "toi")}<i>.</i></b></h1>
        <p class="u2-say">« ${esc(line())} »<small>E.N.O.S.</small></p>
      </div>
      <button class="u2-resume" data-open="${esc(resume.id)}" style="--art:url('${resume.art}')"><small>${esc(resume.k)}</small><b>${esc(resume.t)}</b><span class="u2-go" aria-hidden="true">→</span></button>
      <div class="u2-duo">
        <button class="u2-who enos" data-go2="chat" data-persona="enos" style="--art:url('${abs("img/art/enos.webp")}')"><b>E.N.O.S.</b><small>Il ne retient jamais ses coups.</small></button>
        <button class="u2-who eto" data-go2="chat" data-persona="eto"><b>ETO</b><small>Il t'explique le pourquoi.</small></button>
      </div>`;
    host.querySelector(".u2-resume").onclick = (e) => { const id = e.currentTarget.dataset.open; E.ui.go("tools"); setTimeout(() => E.modules.open(id), 60); };
    host.querySelectorAll("[data-go2]").forEach((b) => (b.onclick = () => { if (E.views && E.views.setPersona) E.views.setPersona(b.dataset.persona); E.ui.go("chat"); }));
    const ag = document.getElementById("h-v2-ag");
    if (ag) ag.onclick = () => E.settingsUi && E.settingsUi.open();
  }

  E.ui2 = { on, ART, PITCH, home, set(v) { E.settings.set("ui.v2", !!v); location.reload(); } };
  E.on && E.on("settings", (k) => { if (k === "hub.recent") home(); });
  const start = () => { home(); setInterval(home, 60000); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0)); else setTimeout(start, 0);
})();
