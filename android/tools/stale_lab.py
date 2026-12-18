"""Laboratoire de NASKO PRIME (js/stale_bot.js) : parties entières contre un adversaire Stockfish d'un Elo donné, dans Chromium sans écran
(le même moteur WASM que l'application), plusieurs pages en parallèle. Rapport : combien de parties finissent par un PAT (les deux sens réveillent le boss dans ses parties), et par qui.

  python android/tools/stale_lab.py [parties=12] [elo_adverse=1800] [pages=4] [ms_bot=900] [humain|sf]
  humain = joue comme Stockfish à cet Elo, mais prend 85 % du temps la pièce gratuite la plus chère SANS regarder si ça fait pat (un humain qui gagne) ;
  sf = Stockfish seul (il voit le pat : le pire adversaire pour Nasko Prime).
Page minimale android/tools/stale_lab.html (chess.js + Stockfish + js/stale_bot.js) servie par son propre serveur statique."""
import functools
import http.server
import json
import os
import sys
import threading
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))   # android/
N = int(sys.argv[1]) if len(sys.argv) > 1 else 12
ELO = int(sys.argv[2]) if len(sys.argv) > 2 else 1800
PAGES = int(sys.argv[3]) if len(sys.argv) > 3 else 4
MS = int(sys.argv[4]) if len(sys.argv) > 4 else 900
OPP = sys.argv[5] if len(sys.argv) > 5 else "humain"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % srv.server_port
PLAY = r"""async ([color, elo, ms, opp]) => {
  const L = ENOS.chessLocal, P = ENOS.staleBot, pow = Math.max(1, Math.min(100, Math.round(elo <= 1500 ? 1 + (elo - 250) / 1250 * 49 : 50 + (elo - 1500) / 1700 * 50)));
  const ch = new Chess(); let seen = {}; const key = (f) => f.split(" ").slice(0, 4).join(" "); seen[key(ch.fen())] = 1;
  const modes = {}, mem = {}; let firstCage = 0;
  for (let ply = 0; ply < 400; ply++) {
    if (ch.game_over()) break;
    const fen = ch.fen(); let uci;
    if (ch.turn() === color) { const r = await P.move(fen, { seen, ply, ms, mem }); uci = r.uci; modes[r.mode] = (modes[r.mode] || 0) + 1; if (r.mode === "cage" && !firstCage) firstCage = ply; }
    else {
      uci = null;
      if (opp === "humain" && Math.random() < 0.85) {                     // la pièce gratuite la plus chère (prise non défendue, ou qui rapporte), sans penser au pat
        const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, A = P.attacks(ch.board(), color);
        let bv = 0; for (const m of ch.moves({ verbose: true })) { if (!m.captured) continue; const tf = "abcdefgh".indexOf(m.to[0]), tr = 8 - +m.to[1];
          const gain = A[tr][tf] ? V[m.captured] - V[m.piece] : V[m.captured]; if (gain > 0 && gain > bv) { bv = gain; uci = m.from + m.to + (m.promotion || ""); } }
      }
      if (!uci) { const r = await L.think(fen, pow); uci = r.uci; }
    }
    if (!uci) break;
    ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    const k = key(ch.fen()); seen[k] = (seen[k] || 0) + 1;
  }
  const loser = ch.turn();   // camp au trait à la fin
  let end = ch.in_checkmate() ? (loser === color ? "mat_contre_lui" : "mat_donne") : ch.in_stalemate() ? (loser === color ? "PAT_TON" : "pat_donne") : ch.in_threefold_repetition() ? "repetition" : ch.insufficient_material() ? "materiel" : ch.in_draw() ? "50_coups" : "trop_long";
  return { end, plies: ch.history().length, modes, firstCage, pgn: ch.pgn({ max_width: 999 }) };
}"""

res, lock = [], threading.Lock()


def worker(idx, games):
    with sync_playwright() as pw:
        time.sleep(idx * 25)                                             # pages lancées l'une après l'autre (4 moteurs qui démarrent ensemble = page bloquée)
        b = pw.chromium.launch()
        pg = b.new_page(); pg.set_default_timeout(3600000)
        pg.goto(BASE + "tools/stale_lab.html", timeout=180000)
        pg.wait_for_function("window.ENOS && ENOS.chessLocal && ENOS.staleBot && !!window.Chess", timeout=180000)
        for gi in games:
            color = "w" if gi % 2 == 0 else "b"
            t = time.time(); r = pg.evaluate(PLAY, [color, ELO, MS, OPP]); r["color"] = color; r["s"] = round(time.time() - t)
            with lock:
                res.append(r); print("partie %d (%s) : %s en %d demi-coups, cage au %s, %ds" % (gi + 1, color, r["end"], r["plies"], r["firstCage"], r["s"]), flush=True)
        b.close()


th = [threading.Thread(target=worker, args=(i, list(range(i, N, PAGES)))) for i in range(PAGES)]
[t.start() for t in th]; [t.join() for t in th]
from collections import Counter
c = Counter(r["end"] for r in res)
print("\nRÉSULTATS contre %d Elo, adversaire « %s » (%d parties) :" % (ELO, OPP, len(res)), dict(c))
pats = c["PAT_TON"] + c["pat_donne"]
print("PAT (boss E.N.O.S.) : %d / %d = %.0f %%  (donné par Nasko Prime : %d, par l'adversaire : %d)" % (pats, len(res), 100 * pats / max(1, len(res)), c["pat_donne"], c["PAT_TON"]))
out = os.path.join(os.environ.get("TEMP", "/tmp"), "stale_lab_%d_%s.json" % (ELO, OPP))
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1); print("détail :", out)
