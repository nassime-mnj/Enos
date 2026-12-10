"""Chaque fichier /static/… appelé par index.html (ou par un script) doit être servi par nasko_server (liste blanche _STATIC_FILES). Lancer : python tests/test_static_files.py"""
import ast
import os
import re
import sys
import unittest

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def served():
    src = open(os.path.join(ROOT, "nasko_server.py"), encoding="utf-8").read()
    start = src.index("_STATIC_FILES = {")
    depth, i = 0, src.index("{", start)
    for j in range(i, len(src)):
        depth += src[j] == "{"
        depth -= src[j] == "}"
        if depth == 0:
            return set(ast.literal_eval(src[i:j + 1])) | set(re.findall(r'@app\.get\("/static/([A-Za-z0-9_.\-]+)"\)', src))   # + routes dédiées (app.js)
    raise AssertionError("_STATIC_FILES introuvable")


class Static(unittest.TestCase):
    def test_every_file_referenced_by_index_is_served(self):
        html = open(os.path.join(ROOT, "static", "index.html"), encoding="utf-8").read()
        refs = set(re.findall(r"/static/([A-Za-z0-9_.\-]+\.(?:js|css|png|json|woff2))", html))
        missing = sorted(n for n in refs if n not in served() and os.path.isfile(os.path.join(ROOT, "static", n)))
        self.assertEqual(missing, [], "fichiers référencés mais NON servis (404 dans l'application) : %s" % missing)

    def test_every_served_file_exists(self):
        gone = sorted(n for n in served() if not os.path.isfile(os.path.join(ROOT, "static", n)))
        self.assertEqual(gone, [], gone)

    def test_every_tool_identity_has_its_window_and_art(self):
        """static/toolart.js : chaque outil déclaré correspond à une fenêtre de index.html et a son illustration static/apps/<art>.webp"""
        js = open(os.path.join(ROOT, "static", "toolart.js"), encoding="utf-8").read()
        html = open(os.path.join(ROOT, "static", "index.html"), encoding="utf-8").read()
        tools = re.findall(r'^\s{4}([a-z]+): \{ art: "([a-z_]+)"', js, re.M)
        self.assertGreaterEqual(len(tools), 10, tools)
        bad = [(k, a) for k, a in tools if ('<section id="%s"' % k) not in html or not os.path.isfile(os.path.join(ROOT, "static", "apps", a + ".webp"))]
        self.assertEqual(bad, [], "outil sans fenêtre ou sans illustration : %s" % bad)
        self.assertIn("/static/toolart.js", html)

    def test_every_learn_file_type_is_served(self):
        """static/learn/ (version PC des échecs) : toute extension présente doit être dans _LEARN_MIME (sinon 404, ex. les .mp3 de GLORIUS, Lethe, G.R.I.N.)"""
        src = open(os.path.join(ROOT, "nasko_server.py"), encoding="utf-8").read()
        i = src.index("{", src.index("_LEARN_MIME = {"))
        mime = ast.literal_eval(src[i:src.index("}", i) + 1])
        exts = set()
        for d, _, files in os.walk(os.path.join(ROOT, "static", "learn")):
            exts |= {os.path.splitext(f)[1].lower() for f in files}
        missing = sorted(exts - set(mime) - {".txt", ""})
        self.assertEqual(missing, [], "types de fichiers de static/learn NON servis : %s" % missing)


if __name__ == "__main__":
    unittest.main(verbosity=1)
