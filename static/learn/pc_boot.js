"use strict";
// Monte les modules échecs dans la page PC : « Apprendre » tout de suite, « Conseiller brillants » à la demande (le moteur Stockfish.js et le réseau de reconnaissance pèsent ~1 Mo).
// Intégrée dans l'interface d'ENOS (iframe), la page propose un bouton FERMER qui prévient la fenêtre parente. #advisor dans l'adresse ouvre directement le Conseiller.
(() => {
  const E = window.ENOS, $ = (s) => document.querySelector(s);
  const built = {}, GAME_IDS = ["flick", "golf", "bowling", "neocite", "loup", "dames", "poker", "chroma"];
  const load = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src + " introuvable")); document.head.appendChild(s); });
  const need = { advisor: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "chess_tools.js", "chess_course.js", "board_scan.js", "m_advisor.js"], game: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "chess_tools.js", "chess_viewer.js"], course: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "chess_tools.js", "chess_course.js"], arena: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "data/style_bots.js", "m_defis.js", "arena.js"], royale: ["chess4.js", "chess4_ai.js", "m_royale.js"], variants: ["variants.js", "m_variants.js", "clash_sfx_data.js"], prime: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "levy_data.js", "fahh_data.js", "edit_sfx_data.js", "clash_sfx_data.js", "edit_fonts_data.js", "chess_edit_audio.js", "chess_edit_map.js", "chess_edit_fx.js", "chess_edit_sfx.js", "mp4-muxer.js", "render_assets.js", "chess_edit_render.js", "chess_edit_scenes.js", "chess_edit_simul.js", "chess_edit_gl.js", "chess_edit_export.js", "m_chessedit.js", "prime.js", "m_prime.js"],
    chessedit: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "chess_review.js", "levy_data.js", "fahh_data.js", "edit_sfx_data.js", "clash_sfx_data.js", "edit_fonts_data.js", "chess_edit_audio.js", "chess_edit_map.js", "chess_edit_fx.js", "chess_edit_sfx.js", "mp4-muxer.js", "render_assets.js", "chess_edit_render.js", "chess_edit_scenes.js", "chess_edit_simul.js", "chess_edit_gl.js", "chess_edit_export.js", "m_chessedit.js"],
    clips: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "levy_data.js", "fahh_data.js", "edit_sfx_data.js", "clash_sfx_data.js", "edit_fonts_data.js", "chess_edit_audio.js", "chess_edit_map.js", "chess_edit_fx.js", "chess_edit_sfx.js", "mp4-muxer.js", "render_assets.js", "chess_edit_render.js", "chess_edit_scenes.js", "chess_edit_simul.js", "chess_edit_gl.js", "chess_edit_export.js", "m_chessedit.js", "prime.js", "clips.js", "m_clips.js"],
    backup: ["backup.js", "m_backup.js"],
    coach: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "chess_review.js", "coach_engine.js", "m_coach.js"],   // ETO Coach : diagnostic et exercices tirés de ses parties
    // jeux : socle 3D + sons + salon commun, puis tous les jeux (chargés une fois, au premier jeu ouvert)
    games: ["js/games/g3d.js", "js/games/sfx_bank.js", "js/games/sfx.js", "js/games/highlights.js", "js/games/talk_lines.js", "js/games/talk_voice.js", "js/games/talk.js", "js/games/core.js", "js/games/dames_rules.js", "js/games/g_dames.js", "js/games/chroma_rules.js", "js/games/g_chroma.js",
      "js/games/flick_rules.js", "js/games/flick_decor.js", "js/games/decor_more.js", "js/games/g_flick.js", "js/games/poker_rules.js", "js/games/g_poker.js", "js/games/neocite_rules.js", "js/games/neocite_art.js", "js/games/g_neocite.js",
      "js/games/golf_rules.js", "js/games/g_golf.js", "js/games/bowling_rules.js", "js/games/g_bowling.js", "js/games/loup_rules.js", "js/games/g_loup.js"],
    simul: ["stockfish_src.js", "chess_local.js", "chess_brain.js", "data/style_bots.js", "m_simul.js"],
    gamble: ["stockfish_src.js", "chess_local.js", "m_gamble.js"] };          // GAMBLING : mise des pièces, roue du casino (m_gamble.js + gamble.css, musique audio/gamble/luxury.mp3)

  async function show(t) {
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    $("#tabs").dataset.p = t === "learn" ? "enos" : "eto";
    const was = document.body.dataset.view;
    document.querySelectorAll("[id^=tool-]").forEach((d) => { d.hidden = d.id !== "tool-" + t; }); document.body.classList.toggle("arena-on", t === "arena" || t === "royale");
    $("#hub").hidden = t !== "hub"; document.body.dataset.view = t;               // HUB ÉCHECS (hub.js) : accueil de tous les modes
    if (E.hub) E.hub.shown(t);
    if (was !== t) { const v = t === "hub" ? $("#hub") : $("#tool-" + t); if (v) { v.classList.remove("view-in"); void v.offsetWidth; v.classList.add("view-in"); } const st = $("#stage"); if (st) st.scrollTop = 0; window.scrollTo(0, 0); }
    if (t === "hub") return;
    if (t === "arena") {                                                       // ARÈNE DES BOTS : m_defis.js (le même code que le téléphone) + interface de bureau (arena.js)
      if (built.arena) return;
      built.arena = true;
      try {
        for (const f of need.arena) if (!built["f:" + f]) { await load(f); built["f:" + f] = true; }
        E.suite.modules.find((x) => x.id === "defis").build($("#app-arena"), E.suite.api);
        E.arena.mount($("#app-arena"));
      } catch (e) { $("#app-arena").innerHTML = `<div class="card"><p class="muted">Arène indisponible : ${E.esc(e.message)}</p></div>`; built.arena = false; }
      return;
    }
    if (t === "course") {                                                      // le cours est un écran plein page (chess_course.js) : on charge puis on l'ouvre
      try {
        for (const f of need.course) if (!built["f:" + f]) { await load(f); built["f:" + f] = true; }
        E.chessCourse.onClose = () => show("hub");
        $("#course-go").onclick = () => E.chessCourse.open();
        E.chessCourse.open();
      } catch (e) { $("#app-course").innerHTML = `<div class="card"><p class="muted">Cours indisponible : ${E.esc(e.message)}</p></div>`; }
      return;
    }
    if (t === "game") {                                                        // revue de la partie jouée dans CHESS (données écrites par defi.js)
      try {
        for (const f of need.game) if (!built["f:" + f]) { await load(f); built["f:" + f] = true; }
        E.chessViewer.mount($("#app-game"));
      } catch (e) { $("#app-game").innerHTML = `<div class="card"><p class="muted">Revue indisponible : ${E.esc(e.message)}</p></div>`; }
      return;
    }
    if (built[t]) { const m0 = (GAME_IDS.includes(t) || /^(coach|cups|ranked|shop|chesstheme)$/.test(t)) && E.suite.modules.find((x) => x.id === t); if (m0 && m0.onShow) m0.onShow(); return; }
    built[t] = true;
    try {
      for (const f of need[t] || (GAME_IDS.includes(t) ? need.games : [])) { if (!built["f:" + f]) { await load(f); built["f:" + f] = true; } }
      const m = E.suite.modules.find((x) => x.id === t);
      m.build($("#app-" + t), E.suite.api);
    } catch (e) { $("#app-" + t).innerHTML = `<div class="card"><p class="muted">Module indisponible : ${E.esc(e.message)}</p></div>`; built[t] = false; }
  }
  E.suite.open = (id) => show(id);                                          // E.chessEdit.open(partie) ouvre l'onglet CHESS EDIT
  // Chess Edit n'est chargé qu'à la demande sur PC : ce relais garde visibles les boutons « CHESS EDIT » des autres écrans (tournois…) ; m_chessedit.js le remplace par le vrai
  if (!E.chessEdit) { const relay = E.chessEdit = { open: async (rec) => {
    try { for (const f of need.chessedit) if (!built["f:" + f]) { await load(f); built["f:" + f] = true; } } catch (e) { return show("chessedit"); }
    if (E.chessEdit !== relay) E.chessEdit.open(rec);
  } }; }
  $("#tabs").onclick = (e) => { const b = e.target.closest("button[data-t]"); if (b) return show(b.dataset.t); const x = e.target.closest("button[data-x]"); if (x && E.hub) E.hub.act(x.dataset.x); };
  document.querySelectorAll("[data-i]").forEach((b) => b.insertAdjacentHTML("afterbegin", E.hubIcon(b.dataset.i)));          // icônes de la barre latérale
  const ti = $("#top-search .ts-i"), tp = $("#top-play .tp-i"); if (ti) ti.outerHTML = E.hubIcon("search"); if (tp) tp.outerHTML = E.hubIcon("play");
  if (E.hub) E.hub.init();
  const H = location.hash.slice(1), TABS = [...GAME_IDS, "advisor", "course", "game", "arena", "cups", "ranked", "shop", "chesstheme", "simul", "royale", "variants", "gamble", "chessedit", "clips", "backup", "learn", "coach", "prime"];
  show(TABS.includes(H) ? H : "hub");
  if (window.parent !== window) {
    const b = $("#close");
    b.hidden = false; b.onclick = () => window.parent.postMessage({ enos: "learn-close" }, "*");
  }
})();
