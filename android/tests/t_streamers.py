"""Streamers du roster en TEXTE SEUL (js/streamer_lines.js) : Jynxzi parle anglais, Blitzstream français, dans la bulle, sans voix ; toutes les familles utiles sont remplies."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp") + "/"
API = "document.querySelector('#tool-defis .suite-body')._api"
KINDS = ["greet", "chat", "open_end", "open_refused", "super", "good", "check", "check_received", "bot_brilliant", "bot_blunder", "bot_mistake", "h_brilliant", "h_blunder",
         "h_mistake", "h_good", "frustration", "winning", "mate_coming", "mate_danger", "mate_win", "mate_lose", "draw", "resign_win", "reply", "reply_gg", "reply_insult", "reply_q"]
errs = []
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    for bid in ("r_jynxzi", "r_blitzstream"):
        L = ev("([i]) => window.ENOS_BOT_LINES[i]", [bid])
        miss = [k for k in KINDS if not (L.get(k) or [])]
        check(not miss, "%s : toutes les familles de répliques : %s" % (bid, miss))
        allt = [t for k in L for t in L[k]]
        check(len(allt) == len(set(allt)) and not any("{" in t for t in allt), "%s : %d répliques, sans doublon ni variable" % (bid, len(allt)))
        check(not ev("([i]) => !!(window.ENOS_VOICE || {})[i]", [bid]), "%s : aucune voix" % bid)
    check(any(w in " ".join(ev("window.ENOS_BOT_LINES.r_jynxzi.greet")) for w in ("chat", "Let's go")), "Jynxzi parle anglais")
    check("Salut" in " ".join(ev("window.ENOS_BOT_LINES.r_blitzstream.greet")), "Blitzstream parle français")
    check("ENGLISH" in ev("ENOS.botChat.bots.r_jynxzi.style"), "chat libre de Jynxzi en anglais")
    # vraie partie : la bulle de Jynxzi l'accueille en anglais
    open_tool(pg, "defis")
    ev(API + ".launch('r_jynxzi', {color: 'w'})")
    pg.wait_for_selector("#df-board .cb-sq")
    pg.wait_for_function("(() => { const t = document.querySelector('#df-botchat .bot-t'); return t && t.textContent.length > 8 && !t.querySelector('.dots'); })()", timeout=15000)
    t = pg.inner_text("#df-botchat .bot-t")
    check(t in ev("window.ENOS_BOT_LINES.r_jynxzi.greet"), "accueil dans la bulle : " + t)
    pg.wait_for_timeout(300); pg.screenshot(path=SH + "streamer_jynxzi.png")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
