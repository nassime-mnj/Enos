"""Parties SPECTACULAIRES des tournois (1.181) : E.N.O.S., ETO et Vinymo & Nasko gagnent avec des coups brillants,
contre un adversaire qui se défend très bien -> js/cup_stars.js (lu par js/cup.js : duel()).
  python android/tools/gen_cup_stars.py [essais] [minutes]        (STOCKFISH = chemin du moteur ; sinon « stockfish » du PATH ou /usr/games/stockfish)

Le « héros » (le camp qui gagnera) joue avec beaucoup plus de calcul ; parmi les coups presque aussi bons que le meilleur, il PRÉFÈRE
un sacrifice sain (pièce laissée en prise que l'adversaire peut prendre avec gain de matériel, alors que le moteur garde l'avantage).
L'adversaire joue le meilleur coup de son propre calcul : il se défend très bien (encore mieux au niveau « GM »).
Une partie n'est GARDÉE que si :
  - le héros gagne (mat, ou abandon quand c'est perdu sans retour) ;
  - rien ne trahit le scénario : jusqu'au 20e coup l'évaluation AFFICHÉE (moteur ordinaire) reste serrée (le héros jamais à plus de +1,7, parfois moins bien) ;
  - au moins deux coups brillants du héros (sacrifices sains), dont un au moins après le 15e coup ;
  - l'adversaire perd peu par coup en moyenne (il défend vraiment).
Format d'un demi-coup : comme js/cup_games.js (départ, arrivée, chances des Blancs sur 63 en base 64) ; « br » = demi-coups brillants."""
import glob, json, math, os, random, shutil, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
import chess, chess.engine

A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
SF = os.environ.get("STOCKFISH") or shutil.which("stockfish") or "/usr/games/stockfish"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "mobile", "js", "cup_stars.js")
V = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}
# ouvertures tranchantes (attaques sur le roi, gambits) : le terrain des sacrifices
OPEN = ("e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6|e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3|"
        "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4|e2e4 e7e5 f2f4 e5f4 g1f3|e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5|e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5|"
        "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 f2f3|d2d4 g8f6 c2c4 e7e5|e2e4 c7c5 b1c3 b8c6 f2f4|d2d4 d7d5 c2c4 e7e6 b1c3 c7c5|"
        "e2e4 c7c6 d2d4 d7d5 e4e5 c8f5|e2e4 d7d5 e4d5 d8d5 b1c3 d5a5|d2d4 f7f5 c1g5|e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f1c4|"
        "e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6 b1c3 d8c7|d2d4 g8f6 c2c4 c7c5 d4d5 b7b5|e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 g1f3").split("|")
TIERS = {"club": 4000, "gm": 15000}          # calcul de l'adversaire (nœuds par coup) : très solide, mais il ne voit pas aussi loin
SLIP = {"club": (0.35, 80), "gm": (0.25, 50)} # de temps en temps, un coup presque aussi bon (perte invisible pour le spectateur) : l'avantage se construit sans gaffe
HERO = 1200000
SHOW = 15000                                  # l'évaluation AFFICHÉE au spectateur : celle d'un moteur ordinaire, qui ne voit pas le plan du héros


def gain_offered(b, me):
    """après le coup du héros (b.turn = adversaire) : le plus gros gain de matériel immédiat de l'adversaire (prise d'une pièce non défendue ou plus chère que le preneur)"""
    best = 0
    for m in b.legal_moves:
        if not b.is_capture(m) or b.is_en_passant(m):
            continue
        cap = b.piece_at(m.to_square)
        if not cap or cap.color != me:
            continue
        g = V[cap.piece_type] - (V[b.piece_type_at(m.from_square)] if b.is_attacked_by(me, m.to_square) else 0)
        best = max(best, g)
    return best


def score(x, pov):
    return x["score"].pov(pov).score(mate_score=10000)


def one(a):
    seed, tier = a
    R = random.Random(seed)
    hero = R.choice([chess.WHITE, chess.BLACK])
    dl = chess.engine.Limit(nodes=TIERS[tier])
    with chess.engine.SimpleEngine.popen_uci(SF) as e:
        e.configure({"Threads": 1, "Hash": 64})
        b = chess.Board(); op = R.choice(OPEN).split(); out = ""; br = []; evals = []; shown = []; dloss = []; bad = 0; last = None
        for ply in range(160):
            me = b.turn
            if ply < len(op):
                m = chess.Move.from_uci(op[ply]); inf = e.analyse(b, dl); cp = score(inf, chess.WHITE)
                b.push(m)
                cp = score(e.analyse(b, dl), chess.WHITE)
            elif me == hero:
                inf = e.analyse(b, chess.engine.Limit(nodes=HERO), multipv=5)
                sc = [(x["pv"][0], score(x, me)) for x in inf if "pv" in x]
                best = sc[0][1]; tol = 35 if best < 400 else 120
                if last is not None and abs(last) < 3000 and abs(best) < 3000:
                    dloss.append(max(0, best - last))                    # ce que la réponse de l'adversaire a coûté, vu par le calcul profond
                ok = [(mv, s) for mv, s in sc if s >= best - tol and (s > 0 or best <= 0)]
                sac = []
                for mv, s in ok:
                    took = V[b.piece_type_at(mv.to_square)] if b.is_capture(mv) and not b.is_en_passant(mv) else (1 if b.is_en_passant(mv) else 0)
                    b.push(mv); g = gain_offered(b, me) - took; b.pop()                 # VRAI sacrifice : le bilan net du coup et de la reprise est négatif d'au moins 2
                    if g >= 2 and s >= 30:
                        sac.append((mv, s, g))
                if sac:
                    mv, s, g = max(sac, key=lambda x: (x[2], x[1]))
                    br.append(ply)
                elif ply < 40 and len(ok) > 1:
                    mv, s = R.choice(ok[:2])                     # ouverture et milieu : de la variété, l'avantage ne file pas tout de suite
                else:
                    mv, s = sc[0]
                b.push(mv); cp = s if me == chess.WHITE else -s; last = s
                if b.is_checkmate():
                    cp = 10000 if me == chess.WHITE else -10000
            else:
                inf = e.analyse(b, dl, multipv=3)
                sc = [(x["pv"][0], score(x, me)) for x in inf if "pv" in x]
                mv, s = sc[0]; pr, mx = SLIP[tier]
                alt = [(m2, s2) for m2, s2 in sc[1:] if s2 >= s - mx and abs(s) < 600]
                if alt and ply >= 16 and R.random() < pr:
                    mv, s = R.choice(alt)
                b.push(mv); cp = s if me == chess.WHITE else -s
            if b.is_checkmate():
                cp = 10000 if b.turn == chess.BLACK else -10000
            hcp = cp if hero == chess.WHITE else -cp
            evals.append(cp)
            sh = cp if b.is_checkmate() or abs(cp) >= 9000 else score(e.analyse(b, chess.engine.Limit(nodes=SHOW)), chess.WHITE)
            shown.append(sh)
            w = 1 / (1 + math.exp(-max(-3000, min(3000, sh)) / 260))
            mv = b.peek()
            out += A[mv.from_square] + A[mv.to_square] + A[max(0, min(63, round(w * 63)))]
            if b.is_checkmate():
                return finish(hero, "m", out, br, shown, dloss, tier, ply)
            if b.is_game_over(claim_draw=True):
                return {"rej": "nulle (ply %d, éval %s)" % (ply, last), "ply": ply}
            if last is not None and last < -250 and ply > 20:            # vu par le calcul profond du héros (le calcul court de l'adversaire se trompe sur les sacrifices)
                return {"rej": "déraillé", "ply": ply}                                       # le scénario a déraillé
            bad = bad + 1 if hcp > 1500 else 0
            if bad >= 4 and ply >= 60 and abs(cp) < 9000:
                return finish(hero, "r", out, br, shown, dloss, tier, ply)
    return {"rej": "trop long"}


def finish(hero, how, out, br, evals, dloss, tier, ply):
    hv = [(x if hero == chess.WHITE else -x) for x in evals]
    early = hv[:40]
    if not early or max(early) > 170 or ply < 50:
        return {"rej": "trop tôt gagné (%d, ply %d)" % (max(early) if early else 0, ply)}
    if len(br) < 2 or max(br) < 30:
        return {"rej": "brillants %s" % br}
    avg = sum(dloss) / max(1, len(dloss))
    if avg > (45 if tier == "club" else 30):
        return {"rej": "défense faible %.0f" % avg}
    return {"w": "w" if hero == chess.WHITE else "b", "e": how, "t": tier, "br": br, "raw": ("w" if hero == chess.WHITE else "b") + how + out, "loss": round(avg, 1), "worst": min(hv[:44])}


if __name__ == "__main__":
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 400
    budget = float(sys.argv[2]) * 60 if len(sys.argv) > 2 else 3600
    t0 = time.time(); got = []
    old = []
    if os.path.exists(OUT):
        try:
            s = open(OUT, encoding="utf-8").read(); old = json.loads(s[s.index("g: ") + 3:s.rindex("}; })")])
        except Exception:
            old = []
    jobs = [(int(time.time()) * 1000 + i, "gm" if i % 2 else "club") for i in range(n)]
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 2))) as ex:
        fs = [ex.submit(one, j) for j in jobs]
        for f in as_completed(fs):
            try:
                g = f.result()
            except Exception as x:
                print("erreur", x); g = None
            if g and "rej" in g:
                print("rejetée :", g["rej"], flush=True); g = None
            if g:
                got.append(g); print("gardée", g["t"], g["e"], len(g["raw"]) // 3, "demi-coups, brillants", len(g["br"]), "perte moy.", g["loss"], flush=True)
                save = old + got
                with open(OUT, "w", encoding="utf-8", newline="\n") as fo:
                    fo.write('"use strict";\n// Généré par android/tools/gen_cup_stars.py : parties spectaculaires des tournois (E.N.O.S., ETO, Vinymo & Nasko). Ne pas modifier à la main.\n'
                             '(() => { (window.ENOS = window.ENOS || {}).cupStars = { g: %s }; })();\n' % json.dumps(save, separators=(",", ":")))
            if time.time() - t0 > budget:
                for x in fs:
                    x.cancel()
                break
    print(len(got), "nouvelles parties gardées,", len(old) + len(got), "au total")
