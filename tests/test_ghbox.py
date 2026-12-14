"""Entrepôt GitHub (nasko_ghbox) : validation, fil d'activité, miroir local sûr, jeton, droits CEO. Lancer : python tests/test_ghbox.py"""
import io
import json
import os
import re
import shutil
import sys
import tempfile
import time
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import nasko_ghbox as G  # noqa: E402
import nasko_roles as R  # noqa: E402
import release_editions as E  # noqa: E402

SERVER = open(os.path.join(ROOT, "nasko_server.py"), encoding="utf-8").read()


def make_zip(entries):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for name, data in entries:
            if isinstance(data, int):                          # mode (lien symbolique)
                zi = zipfile.ZipInfo(name)
                zi.external_attr = data << 16
                z.writestr(zi, "cible")
            else:
                z.writestr(name, data)
    return b.getvalue()


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self._patch = {"data_dir": G.data_dir, "app_dir": G.app_dir, "get": G.get, "_stream_to": G._stream_to, "_gh_cli_token": G._gh_cli_token, "_read_saved_token": G._read_saved_token}
        G.data_dir = lambda: os.path.join(self.tmp, "data")
        G.app_dir = lambda: self.tmp
        G._gh_cli_token = lambda: ""
        G._cache.clear()
        G.JOB.update(running=False, errors=[])

    def tearDown(self):
        for k, v in self._patch.items():
            setattr(G, k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)


class Validation(Base):
    def test_repo_names(self):
        self.assertEqual(G.split_full("nassime-mnj/Enos"), ("nassime-mnj", "Enos"))
        for bad in ("", "a", "a/b/c", "../x", "a/..", "a/.", "-a/b", "a b/c", "a/b?x", "a/b#"):
            with self.assertRaises(G.GhError, msg=bad):
                G.split_full(bad)

    def test_paths(self):
        self.assertEqual(G.clean_path("/src/main.py/"), "src/main.py")
        self.assertEqual(G.clean_path("a\\b"), "a/b")
        self.assertEqual(G.clean_path(""), "")
        for bad in ("../etc", "a/../b", "a//b", "a/./b", "a/\x00b", "a/b:c"):
            with self.assertRaises(G.GhError, msg=bad):
                G.clean_path(bad)

    def test_refs(self):
        self.assertEqual(G.clean_ref("feature/x-1"), "feature/x-1")
        self.assertEqual(G.clean_ref(""), "")
        for bad in ("../main", "-x", "/main", "main/", "a b", "a..b"):
            with self.assertRaises(G.GhError, msg=bad):
                G.clean_ref(bad)


class Token(Base):
    def test_saved_token_round_trip_and_never_in_status(self):
        G.get = lambda path, params=None, tok=None, cache=True: {"login": "ceo", "name": "Le CEO", "avatar_url": "https://avatars.githubusercontent.com/u/1"}
        st = G.connect("ghp_" + "a" * 36)
        self.assertTrue(st["connected"])
        self.assertEqual((st["login"], st["source"]), ("ceo", "enos"))
        self.assertNotIn("ghp_", json.dumps(st))
        self.assertEqual(G._token(), ("ghp_" + "a" * 36, "enos"))
        blob = open(G._token_path(), "rb").read()
        self.assertTrue(blob.startswith(b"DPAPI1" if os.name == "nt" else b"PLAIN1"))
        if os.name != "nt":
            self.assertEqual(os.stat(G._token_path()).st_mode & 0o077, 0)        # lisible par l'utilisateur seul
        G.disconnect()
        self.assertEqual(G._token(), ("", ""))

    def test_bad_token_is_refused_before_any_request(self):
        calls = []
        G.get = lambda *a, **k: calls.append(a)
        for bad in ("", "court", "ghp_ avec espace " + "a" * 30, "x" * 300):
            with self.assertRaises(G.GhError):
                G.connect(bad)
        self.assertEqual(calls, [])

    def test_gh_cli_fallback(self):
        G._gh_cli_token = lambda: "gho_" + "b" * 36
        self.assertEqual(G._token(), ("gho_" + "b" * 36, "gh"))

    def test_not_connected(self):
        st = G.status()
        self.assertFalse(st["connected"])
        G.get = self._patch["get"]
        with self.assertRaises(G.GhError):
            G.get("/user")


class Feed(Base):
    def test_describe_in_french(self):
        ev = {"id": "1", "type": "PushEvent", "actor": {"login": "bob"}, "repo": {"name": "o/r"}, "created_at": "2026-12-14T10:00:00Z",
              "payload": {"ref": "refs/heads/main", "size": 2, "distinct_size": 2, "head": "abc", "commits": [{"message": "fix\nlong"}, {"message": "feat"}]}}
        c = G.describe(ev)
        self.assertEqual(c["text"], "a poussé 2 commits sur « main »")
        self.assertEqual(c["detail"], "feat · fix")
        self.assertTrue(c["url"].endswith("/commit/abc"))
        merged = G.describe({"id": "2", "type": "PullRequestEvent", "actor": {"login": "a"}, "repo": {"name": "o/r"},
                             "payload": {"action": "closed", "pull_request": {"number": 7, "merged": True, "title": "T", "html_url": "https://github.com/o/r/pull/7"}}})
        self.assertEqual(merged["text"], "a fusionné la PR #7")
        self.assertIsNone(G.describe({"type": "SponsorshipEvent"}))
        for t in ("CreateEvent", "DeleteEvent", "IssuesEvent", "IssueCommentEvent", "ReleaseEvent", "ForkEvent", "WatchEvent", "PullRequestReviewEvent"):
            self.assertTrue(G.describe({"id": t, "type": t, "actor": {"login": "x"}, "repo": {"name": "o/r"}, "payload": {}})["text"], t)

    def test_feed_merges_dedups_sorts_and_flags_new(self):
        G._update_state(login="ceo", seen_at="2026-12-14T09:00:00Z")
        ev = lambda i, at: {"id": i, "type": "WatchEvent", "actor": {"login": "x"}, "repo": {"name": "o/r"}, "created_at": at, "payload": {}}

        def fake(path, params=None, tok=None, cache=True):
            if path == "/user/repos":
                return [{"full_name": "o/r", "name": "r", "owner": {"login": "o"}, "pushed_at": "2026-12-14T10:00:00Z"}]
            if path == "/users/ceo/events":
                return [ev("1", "2026-12-14T08:00:00Z"), ev("2", "2026-12-14T10:00:00Z")]
            if path == "/repos/o/r/events":
                return [ev("2", "2026-12-14T10:00:00Z"), ev("3", "2026-12-14T11:00:00Z")]
            raise AssertionError(path)
        G.get = fake
        f = G.feed()
        self.assertEqual([c["id"] for c in f["events"]], ["3", "2", "1"])
        self.assertEqual([c["new"] for c in f["events"]], [True, True, False])
        G._read_saved_token = lambda: "ghp_" + "c" * 36
        self.assertEqual(G.badge()["new"], 2)
        G.mark_seen()
        self.assertEqual(G.badge()["new"], 0)


class Mirror(Base):
    def card(self, pushed="2026-12-14T10:00:00Z"):
        return {"full": "o/r", "branch": "main", "pushed": pushed, "size_kb": 10, "archived": False}

    def feed_zip(self, data):
        def fake(path, dest, accept, limit, tok=None, params=None):
            self.assertIn("/repos/o/r/zipball/main", path)
            with open(dest, "wb") as f:
                f.write(data)
            return len(data)
        G._stream_to = fake

    def test_extract_strips_root_and_blocks_escapes(self):
        z = make_zip([("o-r-abc/README.md", "salut"), ("o-r-abc/src/a.py", "print(1)"), ("o-r-abc/../../evil.txt", "x"), ("o-r-abc/lien", 0o120777),
                      ("/abs.txt", "x"), ("o-r-abc/dossier/", "")])
        p = os.path.join(self.tmp, "a.zip")
        open(p, "wb").write(z)
        dest = os.path.join(self.tmp, "out")
        n = G.safe_extract(p, dest)
        self.assertEqual(n, 2)
        self.assertEqual(open(os.path.join(dest, "README.md")).read(), "salut")
        self.assertTrue(os.path.isfile(os.path.join(dest, "src", "a.py")))
        self.assertFalse(os.path.exists(os.path.join(dest, "lien")))
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "evil.txt")))
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "..", "evil.txt")))

    def test_mirror_then_skip_when_unchanged_then_replace(self):
        self.feed_zip(make_zip([("o-r-1/v1.txt", "un")]))
        self.assertEqual(G.mirror_repo(self.card()), "synchro")
        dest = G.mirror_path("o/r")
        self.assertEqual(dest, os.path.join(self.tmp, "Stockage", "GitHub", "o", "r"))
        self.assertTrue(os.path.isfile(os.path.join(dest, "v1.txt")))
        self.assertEqual(G.mirror_repo(self.card()), "a_jour")                  # rien de nouveau sur GitHub : pas de téléchargement
        self.feed_zip(make_zip([("o-r-2/v2.txt", "deux")]))
        self.assertEqual(G.mirror_repo(self.card("2026-12-15T10:00:00Z")), "synchro")
        self.assertEqual(sorted(os.listdir(dest)), ["v2.txt"])                  # remplacé, pas mélangé
        self.assertEqual(sorted(os.listdir(os.path.dirname(dest))), ["r"])       # aucun dossier temporaire laissé

    def test_bad_archive_keeps_previous_copy(self):
        self.feed_zip(make_zip([("o-r-1/v1.txt", "un")]))
        G.mirror_repo(self.card())
        self.feed_zip(b"pas un zip")
        with self.assertRaises(G.GhError):
            G.mirror_repo(self.card("2026-12-16T00:00:00Z"))
        self.assertTrue(os.path.isfile(os.path.join(G.mirror_path("o/r"), "v1.txt")))

    def test_sync_job(self):
        G._read_saved_token = lambda: "ghp_" + "d" * 36
        G.get = lambda path, params=None, tok=None, cache=True: [{"full_name": "o/r", "name": "r", "owner": {"login": "o"}, "default_branch": "main",
                                                                   "pushed_at": "2026-12-14T10:00:00Z", "size": 1}] if path == "/user/repos" else {}
        self.feed_zip(make_zip([("o-r-1/a.txt", "a")]))
        G.start_sync()
        for _ in range(100):
            if not G.JOB["running"]:
                break
            time.sleep(0.05)
        j = G.job()
        self.assertEqual((j["total"], j["updated"], j["errors"]), (1, 1, []))
        self.assertEqual(G.repos()[0]["mirror"], "a_jour")


class Rights(unittest.TestCase):
    def test_only_ceo_gets_the_warehouse(self):
        for p in ("/api/ghbox/status", "/api/ghbox/repos", "/api/ghbox/connect", "/api/ghbox/raw", "/api/ghbox/sync"):
            self.assertEqual(R.capability_for(p), "ghbox", p)
            self.assertTrue(R.allowed("ceo", p)[0], p)
            self.assertFalse(R.allowed("dev", p)[0], p)
            self.assertFalse(R.allowed("friends", p)[0], p)
            self.assertFalse(R.allowed(None, p)[0], p)

    def test_server_routes_are_mapped_and_local(self):
        routes = re.findall(r'@app\.(get|post)\("(/api/ghbox[^"]*)", dependencies=(_\w+)\)', SERVER)
        self.assertGreaterEqual(len(routes), 14)
        for _, path, dep in routes:
            self.assertIn(dep, ("_LOCAL", "_PCONLY"), path)
        pc = {p for _, p, d in routes if d == "_PCONLY"}
        self.assertTrue({"/api/ghbox/connect", "/api/ghbox/disconnect"} <= pc)

    def test_read_only_no_write_verbs_towards_github(self):
        src = open(os.path.join(ROOT, "nasko_ghbox.py"), encoding="utf-8").read()
        self.assertIsNone(re.search(r"\.(post|put|patch|delete)\(", src))
        self.assertNotIn('stream("POST"', src)

    def test_editions_strip_the_module_outside_ceo(self):
        self.assertIn("ghbox", E.EXCLUDED_CAPS["dev"])
        self.assertIn("ghbox", E.EXCLUDED_CAPS["friends"])
        self.assertNotIn("ghbox", E.EXCLUDED_CAPS["ceo"])
        self.assertEqual(E.PY_MODULES["ghbox"], ["nasko_ghbox"])
        self.assertEqual(E.js_caps(os.path.join(ROOT, "static", "ghbox.js")), {"ghbox"})       # supprimé des éditions Dev / Friends


if __name__ == "__main__":
    unittest.main(verbosity=1)
