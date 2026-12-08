"""Réseau Friends (nasko_friends), clés API (nasko_keys) et vérificateur (nasko_checkup) — sans réseau : le relais est simulé.
Lancer : python -m pytest tests/test_friends.py"""
import os
import secrets
import shutil
import sys
import tempfile
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="enos_fr_")
        self._home = os.environ.get("ENOS_HOME")
        os.environ["ENOS_HOME"] = self.tmp
        import nasko_friends as F
        self.F = F
        self.sent = []
        self.fail = False
        self._orig = (F._post, F.start, F._toast)

        def fake_post(sealed):
            if self.fail:
                raise F.FriendsError("Relais injoignable (test).")
            self.sent.append(F.unseal(F._secret(), sealed))
        F._post, F.start, F._toast = fake_post, (lambda: True), (lambda *a: None)
        F.S["loaded"] = False
        F.S["seen"].clear(); F.S["seen_set"].clear(); F.S["bot_busy"].clear()
        F.S["last_pong"] = time.time()                        # pas de réponse automatique « here » pendant les tests
        F.create("Test", "Alice")
        self.bob = "b0b0b0b0b0b0"
        self.recv("hello")                                    # Bob se présente

    def tearDown(self):
        self.F._post, self.F.start, self.F._toast = self._orig
        self.F.S["gen"] += 1
        self.F.S["loaded"] = False
        if self._home is None:
            os.environ.pop("ENOS_HOME", None)
        else:
            os.environ["ENOS_HOME"] = self._home
        shutil.rmtree(self.tmp, ignore_errors=True)

    def recv(self, kind, frm=None, **body):
        env = {"v": 1, "mid": secrets.token_hex(8), "from": frm or self.bob, "name": "Bob", "ts": time.time(), "k": kind, **body}
        with self.F._lock:
            self.F._handle(env)
        return env


class Crypto(Base):
    def test_seal_roundtrip_and_tamper(self):
        F = self.F
        s = F._secret()
        t = F.seal(s, {"a": "é♞"})
        self.assertEqual(F.unseal(s, t), {"a": "é♞"})
        self.assertIsNone(F.unseal(secrets.token_bytes(32), t))                  # autre réseau : illisible
        raw = bytearray(t.encode()); raw[20] = ord("A") if raw[20] != ord("A") else ord("B")
        self.assertIsNone(F.unseal(s, raw.decode()))                             # altéré : rejeté

    def test_invite_code(self):
        F = self.F
        code = F.invite_code()
        self.assertTrue(code.startswith("ENOSF1-"))
        sec, name, relay = F.parse_code(" " + code + "\n")
        self.assertEqual((sec, name, relay), (F._secret(), "Test", "https://ntfy.sh"))
        with self.assertRaises(F.FriendsError):
            F.parse_code("ENOSF1-abc")
        with self.assertRaises(F.FriendsError):
            F.parse_code("bonjour")

    def test_topic_is_not_the_secret(self):
        F = self.F
        t = F.topic_of(F._secret())
        self.assertRegex(t, r"^[A-Za-z0-9_-]{1,64}$")
        self.assertNotIn(F.CFG["secret"][:10], t)


class Chat(Base):
    def test_group_and_private(self):
        F = self.F
        F.say("salut tout le monde")
        self.recv("chat", text="yo")
        self.recv("chat", text="pour toi", to=F.me()["id"])
        self.recv("chat", text="pas pour toi", to="c0c0c0c0c0c0")              # privé entre deux autres : ignoré
        texts = [m["text"] for m in F.messages()]
        self.assertEqual(texts, ["salut tout le monde", "yo", "pour toi"])
        self.assertEqual(self.sent[-1]["k"], "chat")

    def test_replay_is_ignored(self):
        env = self.recv("chat", text="une fois")
        with self.F._lock:
            self.F._handle(env)
        self.assertEqual(len(self.F.messages()), 1)

    def test_failed_send_is_marked(self):
        self.fail = True
        with self.assertRaises(self.F.FriendsError):
            self.F.say("perdu")
        self.assertTrue(self.F.messages()[-1].get("failed"))

    def test_presence(self):
        st = self.F.status()
        self.assertEqual([(m["name"], m["online"]) for m in st["members"]], [("Bob", True)])
        self.recv("bye")
        self.assertFalse(self.F.status()["members"][0]["online"])


class Chess(Base):
    def start_vs(self, color="w"):
        F = self.F
        g = F.invite(self.bob, "vs", color)
        self.recv("acc", gid=g["gid"])
        return g["gid"]

    def test_vs_game_rules(self):
        F = self.F
        gid = self.start_vs("w")
        self.assertTrue(F.game_view(gid)["my_turn"])
        with self.assertRaises(F.FriendsError):
            F.play(gid, "e2e5")                                                   # illégal
        F.play(gid, "f2f3")
        self.recv("mv", gid=gid, ply=0, uci="e7e5")                               # mauvais numéro de demi-coup : ignoré
        self.recv("mv", gid=gid, ply=1, uci="e7e5")
        self.recv("mv", gid=gid, ply=2, uci="g2g4", frm=self.bob)                 # Bob joue à ma place : ignoré
        self.assertEqual(F.GAMES[gid]["moves"], ["f2f3", "e7e5"])
        F.play(gid, "g2g4")
        self.recv("mv", gid=gid, ply=3, uci="d8h4")
        v = F.game_view(gid)
        self.assertEqual((v["status"], v["result"], v["reason"]), ("over", "0-1", "échec et mat"))
        self.assertEqual(v["sans"][-1], "Qh4#")

    def test_failed_move_is_rolled_back(self):
        F = self.F
        gid = self.start_vs("w")
        self.fail = True
        with self.assertRaises(F.FriendsError):
            F.play(gid, "e2e4")
        self.assertEqual(F.GAMES[gid]["moves"], [])                               # sinon les deux PC divergeraient
        self.fail = False
        F.play(gid, "e2e4")
        self.assertEqual(F.GAMES[gid]["moves"], ["e2e4"])

    def test_resign_and_draw(self):
        F = self.F
        gid = self.start_vs("b")
        self.recv("drawo", gid=gid)
        self.assertTrue(F.game_view(gid)["draw_offered_to_me"])
        F.draw(gid, accept=True)
        self.assertEqual(F.GAMES[gid]["result"], "1/2-1/2")
        gid2 = self.start_vs("w")
        self.recv("end", gid=gid2, why="resign")
        self.assertEqual((F.GAMES[gid2]["result"], F.GAMES[gid2]["status"]), ("1-0", "over"))

    def test_incoming_invite_and_decline(self):
        F = self.F
        self.recv("inv", gid="abcdef123456", to=F.me()["id"], mode="vs", color="w")
        v = F.game_view("abcdef123456")
        self.assertTrue(v["incoming"])
        self.assertEqual(v["my_color"], "b")
        F.respond("abcdef123456", False)
        self.assertEqual(F.GAMES["abcdef123456"]["status"], "declined")
        self.recv("inv", gid="abcdef654321", to="c0c0c0c0c0c0", mode="vs", color="w")   # invitation entre deux autres : ignorée
        self.assertNotIn("abcdef654321", F.GAMES)

    def test_team_game_alternates_and_bot_is_hosted_here(self):
        F = self.F
        played = []
        F.bot_move = lambda board, elo: (played.append(elo), next(iter(board.legal_moves)).uci())[1]
        g = F.invite(self.bob, "team", "w", 1400)
        gid = g["gid"]
        self.recv("acc", gid=gid)
        self.assertEqual(F.mover(F.GAMES[gid]), F.me()["id"])                     # 1er coup de l'équipe : moi
        F.play(gid, "e2e4")
        for _ in range(50):                                                       # le bot (hébergé ici) répond dans un fil
            if len(F.GAMES[gid]["moves"]) == 2:
                break
            time.sleep(0.1)
        self.assertEqual(len(F.GAMES[gid]["moves"]), 2)
        self.assertEqual(played, [1400])
        self.assertEqual(F.mover(F.GAMES[gid]), self.bob)                         # 2e coup de l'équipe : mon partenaire
        with self.assertRaises(F.FriendsError):
            F.play(gid, "d2d4")
        self.recv("mv", gid=gid, ply=1, uci="e7e5", frm=self.bob)                 # Bob ne peut pas jouer le coup du bot
        self.assertEqual(len(F.GAMES[gid]["moves"]), 2)


class Persistence(Base):
    def test_state_survives_restart(self):
        F = self.F
        F.say("garde-moi")
        gid = F.invite(self.bob, "vs", "w")["gid"]
        F.S["loaded"] = False
        F.CFG.clear(); F.CHAT.clear(); F.GAMES.clear()
        F._load()
        self.assertTrue(F.configured())
        self.assertEqual(F.messages()[-1]["text"], "garde-moi")
        self.assertIn(gid, F.GAMES)

    def test_leave(self):
        self.F.leave()
        self.assertFalse(self.F.configured())
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "data", "friends_net.json")))


class Keys(unittest.TestCase):
    def test_catalog_never_returns_values_and_finder_is_closed_list(self):
        import nasko_keys as K
        cat = K.catalog({"llm_api_key": "gsk_SECRET", "elevenlabs_api_key": ""})
        self.assertEqual({k["id"] for k in cat}, {"groq", "eleven_enos", "eleven_eto", "youtube"})
        self.assertNotIn("gsk_SECRET", repr(cat))
        self.assertTrue(next(k for k in cat if k["id"] == "groq")["configured"])
        self.assertFalse(next(k for k in cat if k["id"] == "eleven_enos")["configured"])
        opened = []
        K.open_page("groq", opener=lambda u, n: opened.append(u) or True)
        self.assertEqual(opened, ["https://console.groq.com/keys"])
        for k in K.CATALOG:
            self.assertTrue(k["url"].startswith("https://"))
        with self.assertRaises(K.KeyError_):
            K.open_page("https://evil.example")


class Checkup(unittest.TestCase):
    def test_fix_list_is_closed_and_all_checks_have_shape(self):
        import nasko_checkup as C
        with self.assertRaises(C.CheckError):
            C.fix("calc.exe")
        for f in C.FIXES.values():
            self.assertTrue(f["url"].startswith("https://"))
        r = C.check_groq({"llm_api_key": ""})
        self.assertEqual((r["level"], r["action"]), ("bad", {"kind": "key", "id": "groq"}))
        for fn in (C.check_disk, C.check_datadir, C.check_edition, C.check_ffmpeg):
            r = fn()
            self.assertEqual(set(r), {"id", "group", "label", "level", "detail", "fix", "action"})
            self.assertIn(r["level"], ("ok", "warn", "bad", "info"))


class Startup(unittest.TestCase):
    def test_lifespan_reaches_the_app(self):
        """Régression : CryptoMiddleware lisait scope["path"] sur « lifespan » (KeyError) -> uvicorn désactivait le lifespan et AUCUNE
        tâche de démarrage ne tournait (réseau Friends, démarrages automatiques, relais de mise à jour, canal de chat)."""
        import asyncio
        import nasko_server
        seen = []

        async def inner(scope, receive, send):
            seen.append(scope["type"])
        mw = nasko_server.CryptoMiddleware(inner)
        asyncio.run(mw({"type": "lifespan", "asgi": {"version": "3.0"}}, None, None))
        self.assertEqual(seen, ["lifespan"])


if __name__ == "__main__":
    unittest.main()
