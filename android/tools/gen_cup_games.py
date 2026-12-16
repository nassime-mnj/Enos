"""Parties des TOURNOIS (js/cup.js) : jouées d'avance par Stockfish à six niveaux, toutes décisives -> js/cup_games.js.
  python android/tools/gen_cup_games.py [parties par niveau]      (STOCKFISH = chemin du moteur)
Par demi-coup, trois caractères de l'alphabet A : case de départ, case d'arrivée, chances des Blancs (0-63). Toute promotion est une dame."""
import glob, json, math, os, random, sys
from concurrent.futures import ProcessPoolExecutor
import chess, chess.engine

A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
SF = os.environ.get("STOCKFISH") or (glob.glob(os.path.join(os.environ.get("LOCALAPPDATA", ""), "ENOS", "outils", "stockfish", "**", "stockfish*.exe"), recursive=True) + ["stockfish"])[0]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "mobile", "js", "cup_games.js")
# Elo du niveau, température (centipions), coup au hasard, nœuds, abandon (perte en centipions ; 0 = jusqu'au mat)
TIERS = [(450, 190, .10, 1500, 0), (1000, 110, .045, 2500, 0), (1600, 62, .015, 5000, 1100), (2200, 36, 0, 9000, 800), (2700, 22, 0, 16000, 650), (3300, 12, 0, 40000, 520)]
OPEN = "e2e4 e7e5 g1f3 b8c6 f1b5|e2e4 c7c5 g1f3 d7d6|e2e4 c7c5 b1c3|e2e4 e7e6 d2d4 d7d5|e2e4 c7c6 d2d4 d7d5|d2d4 d7d5 c2c4|d2d4 g8f6 c2c4 g7g6|d2d4 g8f6 c2c4 e7e6 b1c3 f8b4|c2c4 e7e5|g1f3 d7d5 g2g3|e2e4 e7e5 f1c4|e2e4 e7e5 f2f4|d2d4 f7f5|e2e4 d7d5|e2e4 g7g6|e2e4 d7d6 d2d4 g8f6|d2d4 d7d5 c1f4|e2e4 g8f6 e4e5 f6d5|e2e4 e7e5 d2d4|d2d4 d7d5 c2c4 d5c4|d2d4 d7d5 c2c4 c7c6|b2b3|f2f4|e2e4 e7e5 b1c3".split("|")


def one(a):
    t, seed = a; elo, temp, rnd, nodes, res = TIERS[t]; R = random.Random(seed); lim = chess.engine.Limit(nodes=nodes)
    with chess.engine.SimpleEngine.popen_uci(SF) as e:
        e.configure({"Threads": 1, "Hash": 16})
        for _ in range(12):
            b, out, bad, weak = chess.Board(), "", 0, R.random() < .5
            op = R.choice(OPEN).split() if t or R.random() < .4 else []
            for ply in range(150):
                inf = e.analyse(b, lim, multipv=6); sc = [(x["pv"][0], x["score"].pov(b.turn).score(mate_score=3000)) for x in inf]; best = sc[0][1]
                tt = temp * (1.9 if b.turn == weak else .7)
                if ply < len(op): m = chess.Move.from_uci(op[ply])
                elif R.random() < rnd * (1.5 if b.turn == weak else .6): m = R.choice(list(b.legal_moves))
                else: m = R.choices([s[0] for s in sc], [math.exp(-min(40, (best - s[1]) / (tt * (.5 if best > 1500 else 1)))) for s in sc])[0]
                if b.piece_type_at(m.from_square) == chess.PAWN and chess.square_rank(m.to_square) in (0, 7): m = chess.Move(m.from_square, m.to_square, chess.QUEEN)
                if not b.is_legal(m): break
                b.push(m); s = [x[1] for x in sc if x[0] == m]
                if b.is_checkmate(): cp = 3000 if b.turn == chess.BLACK else -3000
                else:
                    if b.is_game_over(claim_draw=True): break
                    if s: cp = s[0] if b.turn == chess.BLACK else -s[0]
                    else: cp = e.analyse(b, lim)["score"].white().score(mate_score=3000)
                w = 1 / (1 + math.exp(-cp / 260)); out += A[m.from_square] + A[m.to_square] + A[max(0, min(63, round(w * 63)))]
                if b.is_checkmate():
                    if ply >= 24: return t, ("w" if b.turn == chess.BLACK else "b") + "m" + out
                    break
                lose = -cp if b.turn == chess.WHITE else cp                     # camp qui doit jouer, perdu ?
                bad = bad + 1 if res and lose > res else (bad if res and -lose > res else 0)
                if bad >= 2 and ply >= 34: return t, ("b" if b.turn == chess.WHITE else "w") + "r" + out
    return t, ""


if __name__ == "__main__":
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 90; jobs = [(t, t * 100003 + i * 7 + 1) for t in range(len(TIERS)) for i in range(n)]; got = [[] for _ in TIERS]
    with ProcessPoolExecutor(max(2, (os.cpu_count() or 4) - 4)) as ex:
        for t, g in ex.map(one, jobs):
            if g: got[t].append(g)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write('"use strict";\n// Généré par android/tools/gen_cup_games.py : parties des tournois (js/cup.js). Ne pas modifier à la main.\n(() => { (window.ENOS = window.ENOS || {}).cupGames = { elo: %s, g: %s }; })();\n' % (json.dumps([x[0] for x in TIERS]), json.dumps(got, separators=(",", ":"))))
    for t, g in enumerate(got): L = sorted(len(x) // 3 for x in g); print(TIERS[t][0], len(g), "parties, demi-coups :", L[0], L[len(L) // 2], L[-1], "mats", sum(x[1] == "m" for x in g))
    print(os.path.getsize(OUT) // 1024, "Ko")
