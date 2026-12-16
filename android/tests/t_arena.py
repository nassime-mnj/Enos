"""Arène des combats de bots (js/m_defis.js : ARENAS, arenaOf) : on choisit l'arène (E.N.O.S., ETO, G.R.I.N., aucune) dans la feuille du combat ;
« Automatique » prend celle des Blancs, sinon celle des Noirs. Thème + musique de l'arène, même si son propriétaire ne joue pas."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp/claude-0") + "/"
A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []


def state(pg):
    pg.wait_for_timeout(700)
    return pg.evaluate("""() => { const H = document.documentElement.classList, a = ENOS._fish;
        return { th: H.contains('enostheme') ? 'enos' : H.contains('etotheme') ? 'eto' : '', mus: a ? (a.src.match(/audio\\/(\\w+)\\/ost/) || [0, '?'])[1] : '' }; }""")


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    open_tool(pg, "defis")
    # ---- la feuille du combat propose l'arène et dit laquelle sera prise
    pg.evaluate("ENOS.settings.set('defi.combat', ['grin', 'enos']); ENOS.settings.set('defi.arena', 'auto')")
    pg.evaluate(A + ".setup('combat')")
    pg.wait_for_selector("#su-ar", timeout=5000)
    opts = pg.eval_on_selector_all("#su-ar option", "o => o.map(x => x.value)")
    check(opts == ["auto", "enos", "eto", "grin", "glorius", "ost", "rl", "lol", "none"], "choix d'arène (offre privée : stade Rocket League) : %s" % opts)
    hint = pg.inner_text("#su-arh")
    check("G.R.I.N." in hint and "les deux" in hint.lower(), "G.R.I.N. contre E.N.O.S. en automatique : « %s »" % hint)
    pg.select_option("#su-ar", "enos")
    check("E.N.O.S." in pg.inner_text("#su-arh"), "arène choisie annoncée : « %s »" % pg.inner_text("#su-arh"))
    pg.screenshot(path=SH + "arena_sheet.png")
    pg.click(".sheet button >> text=COMMENCER")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    st = state(pg)
    check(st == {"th": "enos", "mus": "enos"}, "G.R.I.N. contre E.N.O.S., arène E.N.O.S. : thème rouge et son thème (%s)" % st)
    check(pg.evaluate("ENOS.settings.get('defi.arena')") == "enos", "arène retenue pour le prochain combat")
    pg.screenshot(path=SH + "arena_enos.png")
    # ---- chaque arène, y compris quand son propriétaire ne joue pas ; aucune ; automatique
    for cw, cb, ar, want in [("grin", "enos", "grin", {"th": "", "mus": "grin"}), ("enos", "grin", "eto", {"th": "eto", "mus": "eto"}),
                             ("nasko", "lelex", "grin", {"th": "", "mus": "grin"}), ("grin", "enos", "none", {"th": "", "mus": ""}),
                             ("nasko", "eto", "auto", {"th": "eto", "mus": "eto"}), ("eto", "grin", "auto", {"th": "eto", "mus": "eto"}),
                             ("nasko", "lelex", "auto", {"th": "", "mus": ""})]:
        pg.evaluate(A + ".launch('combat', {color: 'w', cw: '%s', cb: '%s', arena: '%s'})" % (cw, cb, ar))
        pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
        st = state(pg)
        check(st == want, "%s contre %s, arène « %s » : %s" % (cw, cb, ar, st))
        if (cw, ar) == ("enos", "eto"):
            check(not pg.locator("#df-botchat .eto-mind, .eto-mind").count(), "arène ETO sans ETO : pas de « pensée d'ETO » sur un autre bot")
            pg.screenshot(path=SH + "arena_eto.png")
    # ---- face à un humain, rien ne change : l'arène est celle de l'adversaire
    pg.evaluate(A + ".launch('enos', {color: 'w', pow: 50})"); pg.wait_for_timeout(300)
    check(state(pg)["th"] == "enos", "partie contre E.N.O.S. : son arène, comme avant")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
import sys
sys.exit(1 if BAD else 0)
