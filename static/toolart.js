"use strict";
// IDENTITÉ DES OUTILS (PC) — chaque fenêtre d'outil (section[role=dialog] de index.html) reçoit :
//   · un EN-TÊTE ILLUSTRÉ sous sa barre du haut : illustration propre à l'outil (static/apps/<art>.webp, générées pour E.N.O.S.), dans la couleur
//     de l'outil, qui dérive lentement, reflet qui balaie, particules qui montent, catégorie + nom + accroche ;
//   · une ANIMATION D'OUVERTURE : la première ouverture de la session joue une courte entrée en scène plein cadre (illustration, nom lettre
//     par lettre, trait de lumière) qui se replie dans l'en-tête ; les ouvertures suivantes ne rejouent que l'entrée de l'en-tête.
// Rien ne bouge dans l'outil lui-même : l'en-tête s'insère entre la barre du haut et le contenu, et se replie sur les écrans bas.
// Réglage : localStorage « enos_toolart » = "off" pour couper (illustrations et animations) ; mouvements réduits du système respectés.
(() => {
  const TOOLS = {
    sm: { art: "studio", ac: "#3de0ff", cat: "Création", name: "Studio média", tag: "Images, vidéo, audio et texte : conversions, retouches et montages, tout en local." },
    pe: { art: "pdf", ac: "#ff7a45", cat: "Création", name: "Éditeur PDF", tag: "Fusionner, annoter, caviarder, signer : tes documents sans quitter E.N.O.S." },
    au: { art: "audio", ac: "var(--b, #5ee04a)", cat: "Création", name: "Laboratoire audio", tag: "De la vidéo au son prêt à l'emploi : découpe intelligente des effets, éditeur d'ondes." },
    cp: { art: "compress", ac: "#ff2a6d", cat: "Création", name: "Compression média", tag: "Le poids d'un fichier divisé, la qualité gardée : vise une taille, E.N.O.S. s'occupe du reste." },
    ip: { art: "imgproc", ac: "#ef1748", cat: "Création", name: "Traitement d'image", tag: "Détourage, découpe de planches de sprites, livraison des colis d'images." },
    av: { art: "anim", ac: "#ef1748", cat: "Création", name: "Visualiseur d'animation", tag: "Tes frames triées et rejouées image par image, en pixel art net." },
    yt: { art: "upload", ac: "#ff3b3b", cat: "Création", name: "YouTube Uploader", tag: "Titre, visibilité, envoi par morceaux reprenables : publie sans ouvrir le navigateur." },
    og: { art: "organizer", ac: "#3bffb4", cat: "Système", name: "Organisateur", tag: "Dossiers et fichiers rangés au cordeau : glisser-déposer, renommage en série." },
    dc: { art: "cleaner", ac: "#ef1748", cat: "Système", name: "Deep System Cleaner", tag: "Ce qui encombre ton disque, classé par niveau de risque, avant toute suppression." },
    sd: { art: "system", ac: "#ef1748", cat: "Système", name: "Système", tag: "Capteurs, profils de performance et Turbo Boost : la machine sous contrôle." },
    ap: { art: "api", ac: "#8be000", cat: "Système", name: "API Control Panel", tag: "Quotas, consommation et dates de renouvellement de chaque clé, d'un coup d'œil." },
    qt: { art: "quick", ac: "#b6ff3b", cat: "Système", name: "Outils rapides", tag: "JSON, XML, dépenses partagées, notes de frais : les petits outils qui font gagner l'heure." },
    sy: { art: "sync", ac: "#ffd23d", cat: "Système", name: "Sync", tag: "Du PC au téléphone et retour, sans câble ni cloud." },
    se: { art: "security", ac: "#ef1748", cat: "Système", name: "Sécurité", tag: "Zéro confiance par défaut : appairage, chemins autorisés, alertes." },
    rg: { art: "settings", ac: "#ef1748", cat: "Système", name: "Réglages", tag: "Thèmes, profil et appareils de confiance : E.N.O.S. à ta main." },
    tb: { art: "tabs", ac: "#ff3b3b", cat: "Système", name: "Gestion Google", tag: "Les onglets du Chrome connecté, en miniatures, fermés en un geste." },
    hb: { art: "team", ac: "#ef1748", cat: "Développement", name: "Hub équipe", tag: "Entrepôt partagé, chat et synchronisation du projet de toute l'équipe." },
    sp: { art: "sport", ac: "#ff6a1a", cat: "IA & loisirs", name: "Sport", tag: "Compose ta séance, valide chaque série : le repos se chronomètre tout seul et E.N.O.S. te rappelle quand repartir." },
    fr: { art: "friends", ac: "#ef1748", cat: "IA & loisirs", name: "Friends", tag: "Échecs et discussions avec tes amis, chiffrés de bout en bout." },
  };
  const OFF = (() => { try { return localStorage.getItem("enos_toolart") === "off"; } catch (e) { return false; } })();
  if (OFF) return;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const seen = new Set();
  const src = (t) => `/static/apps/${t.art}.webp`;
  const letters = (s) => [...s].map((c, i) => `<span style="--i:${i}">${c === " " ? "&nbsp;" : esc(c)}</span>`).join("");
  const dust = (n) => Array.from({ length: n }, () => `<i style="--x:${(Math.random() * 100).toFixed(1)}%;--d:${(-Math.random() * 9).toFixed(2)}s;--t:${(6 + Math.random() * 6).toFixed(2)}s;--s:${(1.5 + Math.random() * 2.5).toFixed(1)}px"></i>`).join("");

  function hero(sec, t) {
    let h = sec.querySelector(":scope > .ta-hero");
    if (h) return h;
    h = document.createElement("div");
    h.className = "ta-hero";
    h.setAttribute("aria-hidden", "true");
    h.innerHTML = `<div class="ta-art" style="background-image:url('${src(t)}')"></div><i class="ta-sweep"></i><div class="ta-dust">${dust(16)}</div><i class="ta-line"></i>
      <div class="ta-txt"><small>${esc(t.cat)}</small><b>${letters(t.name)}</b><p>${esc(t.tag)}</p></div>`;
    sec.prepend(h);                                                                 // tout en haut ; la barre du haut se pose dessus (toolart.css)
    return h;
  }

  function intro(sec, t) {
    const o = document.createElement("div");
    o.className = "ta-intro";
    o.innerHTML = `<div class="ta-iart" style="background-image:url('${src(t)}')"></div><i class="ta-iflash"></i>
      <div class="ta-itxt"><small>${esc(t.cat)}</small><b>${letters(t.name)}</b><i class="ta-ibar"></i></div>`;
    const end = () => { if (!o.isConnected) return; o.classList.add("out"); setTimeout(() => o.remove(), 650); };
    o.onclick = end;
    sec.appendChild(o);
    setTimeout(end, 1500);
  }

  const ready = {};                                                               // illustration chargée -> l'outil reçoit son identité ; absente -> la page reste telle quelle
  function opened(sec) {
    const t = TOOLS[sec.id];
    if (!t || !ready[sec.id]) return;
    sec.classList.add("ta-on");
    if (getComputedStyle(sec).position === "static") sec.style.position = "relative";
    sec.style.setProperty("--ta", t.ac);
    const h = hero(sec, t);
    h.classList.remove("in"); void h.offsetWidth; h.classList.add("in");
    if (!seen.has(sec.id) && !reduced()) intro(sec, t);
    seen.add(sec.id);
  }

  function watch() {
    document.querySelectorAll("section[role=dialog]").forEach((sec) => {
      if (!TOOLS[sec.id]) return;
      // précharge l'illustration pour que l'ouverture ne montre jamais un cadre vide
      const im = new Image(); im.onload = () => { ready[sec.id] = true; if (!sec.hidden && !sec.classList.contains("ta-on")) opened(sec); }; im.src = src(TOOLS[sec.id]);
      let was = sec.hidden;
      new MutationObserver(() => { const now = sec.hidden; if (was && !now) opened(sec); was = now; }).observe(sec, { attributes: true, attributeFilter: ["hidden"] });
      if (!sec.hidden) opened(sec);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
  window.enosToolArt = { TOOLS, open: (id) => { const s = document.getElementById(id); if (s) { seen.delete(id); opened(s); } } };
})();
