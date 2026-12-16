"""Calendrier Moodle (.ics) : la matière vient de CATEGORIES, et une activité qui « s'ouvre » n'est pas un rendu (aucune alerte)."""
import unittest
from datetime import datetime, timedelta

import nasko_agenda as A
import nasko_agent as G
import nasko_epita as E

ICS = ("BEGIN:VCALENDAR\r\n"
       "BEGIN:VEVENT\r\nUID:1@moodle\r\nSUMMARY:Exercices de la semaine (8/11) s’ouvre\r\nDTSTART:20261213T230000Z\r\nDTEND:20261213T230000Z\r\n"
       "CATEGORIES:2627_I_INF_FISE_S05_CN_CPXA\r\nEND:VEVENT\r\n"
       "BEGIN:VEVENT\r\nUID:2@moodle\r\nSUMMARY:Exercices de la semaine (7/11) doit être achevée\r\nDTSTART:20261213T235900Z\r\nDTEND:20261213T235900Z\r\n"
       "CATEGORIES:2627_I_INF_FISE_S05_CN_CPXA\r\nEND:VEVENT\r\n"
       "END:VCALENDAR\r\n")


class TestMoodleShape(unittest.TestCase):
    def setUp(self):
        self.items = [A._ext_item("moodle", e) for e in E.moodle_shape(E.parse_ics(ICS))]

    def test_matiere_et_ouverture(self):
        opening, due = self.items
        self.assertEqual((opening["kind"], due["kind"]), ("info", "deadline"))
        self.assertEqual(due["location"], "CPXA")

    def test_une_ouverture_ne_declenche_aucune_alerte(self):
        sent = []
        emit, G._emit = G._emit, lambda d, key, title, *a, **k: sent.append(title)
        try:
            now = datetime.fromisoformat(self.items[0]["start"]) - timedelta(hours=2)
            n = G._alerts({"seen": {}, "feed": []}, self.items, now, {})
        finally:
            G._emit = emit
        self.assertEqual(n, 1)
        self.assertEqual(sent, ["E.N.O.S. — RENDU"])


class TestLinks(unittest.TestCase):
    """Connexions « en un clic » : le jeton n'est rangé que si la réponse correspond à la demande en cours."""

    def setUp(self):
        import tempfile
        self.tmp = tempfile.mkdtemp()
        self.saved = {}
        self._p = (E._link_path, E._news_link_path, E.nasko_core.update_config)
        E._link_path = lambda: self.tmp + "/m.json"
        E._news_link_path = lambda: self.tmp + "/n.json"
        E.nasko_core.update_config = lambda v: self.saved.update(v)

    def tearDown(self):
        E._link_path, E._news_link_path, E.nasko_core.update_config = self._p

    def _moodle_reply(self, url, token="a1B2c3D4e5F6a1B2c3D4e5F6a1B2c3D4", site="https://moodle.epita.fr"):
        import base64, hashlib, re
        passport = re.search(r"passport=(\w+)", url).group(1)
        return "enos-action://token=" + base64.b64encode((hashlib.md5((site + passport).encode()).hexdigest() + ":::" + token + ":::priv").encode()).decode()

    def test_moodle(self):
        url = E.moodle_link_start()
        self.assertTrue(url.startswith("https://moodle.epita.fr/admin/tool/mobile/launch.php?") and url.endswith("urlscheme=enos-action"))
        self.assertFalse(E.moodle_link_finish(self._moodle_reply(url, site="https://evil.example"))["ok"])      # autre site : refusé
        self.assertEqual(self.saved, {})
        self.assertFalse(E.moodle_link_finish(self._moodle_reply(url))["ok"])                                   # la demande ne sert qu'une fois
        url = E.moodle_link_start()
        self.assertFalse(E.moodle_link_finish(self._moodle_reply(url), now=__import__("time").time() + 3600)["ok"])   # expirée
        url = E.moodle_link_start()
        self.assertTrue(E.moodle_link_finish('"' + self._moodle_reply(url) + '/"')["ok"])
        self.assertEqual(self.saved, {"moodle_base_url": "https://moodle.epita.fr", "moodle_token": "a1B2c3D4e5F6a1B2c3D4e5F6a1B2c3D4"})
        for bad in ("", "enos-action://done/ab12cd34ef", "enos-action://token=", "enos-action://token=!!!"):
            self.assertFalse(E.moodle_link_finish(bad)["ok"])

    def test_news(self):
        import base64, json
        from urllib.parse import parse_qs, quote, urlsplit
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import padding
        def reply(url, **over):
            q = parse_qs(urlsplit(url).query)
            pub = serialization.load_pem_public_key(q["public_key"][0].encode())
            body = {"key": "k" * 32, "nonce": q["nonce"][0], "push": False, "api": 4, **over}
            return base64.encodebytes(pub.encrypt(json.dumps(body).encode(), padding.PKCS1v15())).decode()
        url = E.news_link_start()
        self.assertIn("scopes=read", url)
        self.assertFalse(E.news_link_finish(reply(url, nonce="autre"))["ok"])
        self.assertEqual(self.saved, {})
        self.assertTrue(E.news_link_finish("discourse://auth_redirect?payload=" + quote(reply(url)))["ok"])      # retour automatique
        self.assertEqual(self.saved["epita_news_key"], "k" * 32)
        self.saved.clear()
        url = E.news_link_start()
        self.assertTrue(E.news_link_finish(reply(url))["ok"])                                                    # bloc collé à la main (avec retours à la ligne)
        self.assertFalse(E.news_link_finish(reply(url))["ok"])

    def test_tri_des_news(self):
        now = datetime(2026, 12, 12, 18, 0)
        t = lambda i, title, created, **k: {"id": i, "title": title, "slug": "s", "created_at": created + ":00.000Z", "bumped_at": created + ":00.000Z", "category_id": 3, **k}   # noqa: E731
        items = E.news_items([t(1, "Welcome", "2023-07-26T17:50", pinned=True), t(2, "[42SH][CONF] Conférence", "2026-12-12T12:58"),
                              t(3, "[PPEX3][HTTPd] Barème mouli", "2026-12-12T09:00"), t(4, "Soirée jeux", "2026-12-10T09:00"),
                              t(5, "Report de la soutenance", "2026-12-09T09:00"), t(6, "Vie du club httpd", "2026-12-01T09:00")], {"3": "Annonces"}, ["HTTPD"], now)
        self.assertEqual([i["id"] for i in items], [3, 2, 5, 4, 6, 1])                                  # suivi mais vieux de plus de 7 jours : rangé par date
        self.assertEqual([(i["important"], i["today"], i["why"]) for i in items[:3]], [(True, True, "suivi"), (False, True, ""), (True, False, "échéance")])
        self.assertEqual(items[0]["category"], "Annonces")
        self.assertFalse(items[-1]["important"])                                                                 # vieil épinglé : pas important

    def test_api_moodle(self):
        ev = [{"id": 7, "name": "TP 3 doit être rendu", "timesort": 1797200000, "course": {"shortname": "2627_I_INF_FISE_S05_CN_CPXA", "fullname": "Complexité"},
               "action": {"url": "https://moodle.epita.fr/mod/assign/view.php?id=1", "actionable": False}}]
        it = E.moodle_ws_items(ev)[0]
        self.assertEqual((it["location"], it["done"], it["kind"]), ("CPXA", False, "deadline"))                  # pas encore ouvert n'est PAS « fait »
        self.assertIn("pas encore ouvert", it["description"])


if __name__ == "__main__":
    unittest.main()
