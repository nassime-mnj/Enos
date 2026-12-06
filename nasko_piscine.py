"""Piscine C/Unix : entraînement façon moulinette pour la Code Academy.

Le contenu (sujets, corrections, tests) est PRIVÉ et vit hors du dépôt, dans ~/ENOS_Academy/piscine_gb/ :
    sujets/            PDF officiels (strictement personnels : ne jamais les publier)
    ref/clang-format   fichier de style fourni par l'école
    data/src/<id>/     un dossier par exercice : meta.json, brief.md, method.md, explain.md, hints.md, starter/, solution/, harness/, data/
    data/piscine.json  catalogue construit par « python nasko_piscine.py build » (sorties attendues calculées avec la correction)

Le correcteur compile avec les drapeaux de l'école (gcc de MSYS2 : fork, exec, open, err.h… disponibles), lance chaque test dans un
dossier neuf, compare sortie + code de retour, puis vérifie le style (clang-format + règles de la coding style).

Ligne de commande :
    python nasko_piscine.py check <id> [-v]    construit et teste un exercice (affiche chaque test)
    python nasko_piscine.py build              construit tout le catalogue
    python nasko_piscine.py serve [port]       petit serveur autonome (Code Academy + correcteur) sur 127.0.0.1
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

NOWIN = getattr(subprocess, "CREATE_NO_WINDOW", 0)
HOME = os.environ.get("ENOS_PISCINE_HOME") or os.path.join(os.path.expanduser("~"), "ENOS_Academy", "piscine_gb")
SRC = os.path.join(HOME, "data", "src")
BUILT = os.path.join(HOME, "data", "piscine.json")
CFLAGS = "-std=c99 -pedantic -Werror -Wall -Wextra -Wvla"
# secondes par test (large : l'antivirus ralentit le premier lancement d'un binaire tout juste compilé).
# ENOS_PISCINE_TIMEOUT l'allonge : sans exception « temps réel », Norton retient ≈ 26 s CHAQUE lancement d'un binaire qui lit stdin.
TEST_TIMEOUT = int(os.environ.get("ENOS_PISCINE_TIMEOUT") or 10)
FIRST_EXTRA = 30            # secondes en plus pour le premier test
MAX_OUT = 20000
MAX_FILE = 200000
_NAME = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.\-]{0,63}$")
_MD = ("brief", "method", "explain", "hints")


# ------------------------------------------------------------------ outils (MSYS2)
def msys_root() -> str:
    for c in (os.environ.get("ENOS_MSYS", ""), r"C:\msys64", r"D:\msys64"):
        if c and os.path.isfile(os.path.join(c, "usr", "bin", "bash.exe")):
            return c
    return ""


def tools() -> dict:
    root = msys_root()
    b = os.path.join(root, "usr", "bin") if root else ""
    has = lambda n: bool(b) and os.path.isfile(os.path.join(b, n + ".exe"))
    return {"msys": bool(root), "gcc": has("gcc"), "clang_format": has("clang-format"), "bash": bool(root), "data": os.path.isfile(BUILT)}


def _hidden() -> dict:
    """Une vraie console, mais cachée, héritée par tout l'arbre (bash, gcc, programmes testés) : sans elle, chaque enfant ouvre sa fenêtre noire."""
    if os.name != "nt":
        return {}
    si = subprocess.STARTUPINFO()
    si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    si.wShowWindow = 0  # SW_HIDE
    return {"startupinfo": si, "creationflags": subprocess.CREATE_NEW_CONSOLE}


def _bash(script: str, cwd: str, timeout: int = 60) -> dict:
    """Lance un script bash (MSYS2) dans cwd. Tue tout l'arbre de processus si le délai est dépassé."""
    root = msys_root()
    if not root:
        return {"code": -1, "out": "", "err": "MSYS2 introuvable (C:\\msys64) : installe-le pour corriger du C et du shell.", "timeout": False}
    env = {"PATH": os.path.join(root, "usr", "bin") + os.pathsep + os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32"),
           "MSYSTEM": "MSYS", "LC_ALL": "C.UTF-8", "HOME": cwd, "TMP": cwd, "TEMP": cwd, "SystemRoot": os.environ.get("SystemRoot", r"C:\Windows"),
           "MSYS": "winsymlinks:lnk", "TERM": "dumb"}
    path = os.path.join(cwd, "_run.sh")
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(script)
    try:
        p = subprocess.Popen([os.path.join(root, "usr", "bin", "bash.exe"), "--noprofile", "--norc", "_run.sh"], cwd=cwd, env=env,
                             stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **_hidden())
    except OSError as e:
        return {"code": -1, "out": "", "err": str(e), "timeout": False}
    try:
        out, err = p.communicate(timeout=timeout)
        return {"code": p.returncode, "out": out.decode("utf-8", "replace"), "err": err.decode("utf-8", "replace"), "timeout": False}
    except subprocess.TimeoutExpired:
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], capture_output=True, creationflags=NOWIN)
        try:
            p.communicate(timeout=5)
        except subprocess.TimeoutExpired:
            pass
        return {"code": -1, "out": "", "err": "délai dépassé", "timeout": True}


def _work() -> str:
    """Dossier de travail unique (compilations et tests) : une seule exclusion antivirus suffit."""
    d = os.path.join(HOME, "tmp")
    os.makedirs(d, exist_ok=True)
    return d


def _write(path: str, text: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text.replace("\r\n", "\n"))


def _read(path: str, limit: int = MAX_OUT) -> str:
    try:
        with open(path, "rb") as fh:
            b = fh.read(limit + 1)
    except OSError:
        return ""
    t = b[:limit].decode("utf-8", "replace")
    return t + ("\n… sortie tronquée" if len(b) > limit else "")


def _q(s: str) -> str:
    return "'" + s.replace("'", "'\\''") + "'"


# ------------------------------------------------------------------ correcteur
def run_tests(ex: dict, files: dict) -> dict:
    """Compile (C) puis lance chaque test dans un dossier neuf. Retour : {compile_error, tests:[{name, cmd, stdin, out, code, err, timeout}]}."""
    d = tempfile.mkdtemp(prefix="psc_", dir=_work())
    try:
        sub = []
        for name in ex["submit"]:
            if name in files and _NAME.match(os.path.basename(name)) and ".." not in name:
                _write(os.path.join(d, name), str(files[name])[:MAX_FILE])
                sub.append(name)
        for name, text in (ex.get("harness") or {}).items():
            _write(os.path.join(d, name), text)
        missing = [n for n in ex["submit"] if n not in sub]
        if missing:
            return {"compile_error": "Fichier(s) manquant(s) : " + ", ".join(missing), "tests": []}
        lines = ["export LC_ALL=C.UTF-8"]
        is_c = ex.get("kind") == "c"
        if is_c:
            srcs = [n for n in list(ex["submit"]) + list((ex.get("harness") or {}).keys()) if n.endswith(".c")]
            lines.append(f"gcc {CFLAGS} {ex.get('cflags', '')} -o prog {' '.join(_q(s) for s in srcs)} {ex.get('ldflags', '')} > _cc.txt 2>&1 || {{ echo fail > _ccfail; exit 0; }}")
        tests = ex.get("tests") or []
        for i, t in enumerate(tests):
            _write(os.path.join(d, f"_cmd{i}.sh"), t.get("cmd", "./prog") + "\n")
            _write(os.path.join(d, f"_in{i}"), t.get("stdin", ""))
            lines.append(f"mkdir -p _t{i}")
            if is_c:
                # lien physique plutôt que copie : l'antivirus n'analyse le binaire qu'une fois
                lines.append(f"ln prog.exe _t{i}/ 2>/dev/null || cp prog.exe _t{i}/ 2>/dev/null || cp prog _t{i}/")
            for n in sub:
                if not is_c or not n.endswith((".c", ".h")):
                    lines.append(f"mkdir -p _t{i}/{_q(os.path.dirname(n) or '.')} && cp {_q(n)} _t{i}/{_q(n)} && chmod +x _t{i}/{_q(n)}")
            if ex.get("data"):
                lines.append(f"cp -r _data/. _t{i}/")
            # premier test : délai allongé, l'antivirus analyse le binaire tout juste compilé à son premier lancement
            tmo = int(t.get("tmo") or TEST_TIMEOUT) + (FIRST_EXTRA if i == 0 else 0)
            lines.append(f"( cd _t{i} && timeout -k 1 {tmo} bash ../_cmd{i}.sh < ../_in{i} > ../_out{i} 2> ../_err{i}; echo $? > ../_code{i} )")
        for name, text in (ex.get("data") or {}).items():
            _write(os.path.join(d, "_data", name), text)
        r = _bash("\n".join(lines) + "\n", d, timeout=30 + FIRST_EXTRA + sum(int(t.get("tmo") or TEST_TIMEOUT) + 2 for t in tests))
        if os.path.exists(os.path.join(d, "_ccfail")):
            return {"compile_error": _read(os.path.join(d, "_cc.txt")) or "erreur de compilation", "tests": []}
        if r["code"] != 0 and not tests:
            return {"compile_error": r["err"] or "échec", "tests": []}
        res = []
        for i, t in enumerate(tests):
            code_txt = _read(os.path.join(d, f"_code{i}")).strip()
            code = int(code_txt) if code_txt.lstrip("-").isdigit() else -1
            res.append({"name": t.get("name", f"test {i + 1}"), "cmd": t.get("cmd", "./prog"), "stdin": t.get("stdin", ""),
                        "out": _read(os.path.join(d, f"_out{i}")), "err": _read(os.path.join(d, f"_err{i}"), 3000), "code": code,
                        "timeout": code in (124, 137) or r["timeout"]})
        return {"compile_error": "", "warnings": _read(os.path.join(d, "_cc.txt"), 4000) if is_c else "", "tests": res}
    finally:
        shutil.rmtree(d, ignore_errors=True)


def _norm_ws(s: str) -> str:
    return "\n".join(x.rstrip() for x in s.replace("\r", "").split("\n")).strip()


def judge(ex: dict, files: dict) -> dict:
    """Corrige une soumission : tests (comparés aux sorties de la correction) + style."""
    r = run_tests(ex, files)
    out = {"compile_error": r["compile_error"], "tests": [], "style": lint(ex, files), "passed": 0, "total": len(ex.get("tests") or [])}
    for t, ref in zip(r["tests"], ex.get("tests") or []):
        exp_out, exp_code = ref.get("exp_out", ""), ref.get("exp_code", 0)
        ok = t["out"] == exp_out and t["code"] == exp_code and not t["timeout"]
        near = not ok and _norm_ws(t["out"]) == _norm_ws(exp_out) and t["code"] == exp_code
        out["tests"].append({**t, "ok": ok, "near": near, "exp_out": exp_out, "exp_code": exp_code, "show_err": bool(ref.get("show_err"))})
        out["passed"] += 1 if ok else 0
    out["ok"] = not r["compile_error"] and out["total"] > 0 and out["passed"] == out["total"]
    out["style_ok"] = not any(s["lv"] == "err" for s in out["style"])
    return out


# ------------------------------------------------------------------ style (coding style EPITA)
def _strip_c(src: str) -> str:
    """Remplace commentaires et contenus de chaînes par des espaces (les lignes et colonnes restent en place)."""
    out, i, n = [], 0, len(src)
    while i < n:
        c = src[i]
        if src.startswith("//", i):
            j = src.find("\n", i)
            j = n if j < 0 else j
            out.append(" " * (j - i))
            i = j
        elif src.startswith("/*", i):
            j = src.find("*/", i + 2)
            j = n if j < 0 else j + 2
            out.append("".join(ch if ch == "\n" else " " for ch in src[i:j]))
            i = j
        elif c in "\"'":
            j = i + 1
            while j < n and src[j] != c and src[j] != "\n":
                j += 2 if src[j] == "\\" else 1
            j = min(j, n - 1)
            out.append(c + " " * max(0, j - i - 1) + (src[j] if j > i else ""))
            i = j + 1
        else:
            out.append(c)
            i += 1
    return "".join(out)


_TYPES = r"(?:const\s+|unsigned\s+|signed\s+|static\s+|volatile\s+)*(?:struct\s+\w+|enum\s+\w+|union\s+\w+|void|char|short|int|long|float|double|size_t|ssize_t|\w+_t)(?:\s+(?:int|long|char|double|const))*"
_CAST = re.compile(r"(?<![\w)\]])\(\s*" + _TYPES + r"\s*\**\s*\)\s*(?=[\w(&*!~\-\"'])")
_DECL_MULTI = re.compile(r"^\s*" + _TYPES + r"\s+\**\w+(?:\[[^\]]*\])*(?:\s*=[^,;(]*)?\s*,\s*\**\w+[^()]*;\s*$")
_GLOBAL = re.compile(r"^(?!typedef|extern|struct\s+\w+\s*;|enum|union|return|#)(?:static\s+)?" + _TYPES + r"\s+\**(\w+)\s*(?:\[[^\]]*\])*\s*(?:=.*)?;\s*$")


def _lint_c(name: str, src: str, ex: dict) -> list:
    v = []
    add = lambda lv, rule, line, msg: v.append({"file": name, "lv": lv, "rule": rule, "line": line, "msg": msg})
    raw = src.split("\n")
    if "\r" in src:
        add("err", "file.dos", 1, "Fins de ligne Windows (CR+LF) interdites : enregistre en LF.")
        src = src.replace("\r", "")
        raw = src.split("\n")
    if src and not src.endswith("\n"):
        add("err", "file.terminate", len(raw), "Le fichier doit se terminer par un saut de ligne.")
    if raw and raw[0].strip() == "":
        add("err", "file.spurious", 1, "Pas de ligne vide au début du fichier.")
    if len(raw) > 2 and raw[-1] == "" and raw[-2].strip() == "":
        add("err", "file.spurious", len(raw) - 1, "Pas de ligne vide à la fin du fichier.")
    clean = _strip_c(src).split("\n")
    blank = 0
    for i, (r, c) in enumerate(zip(raw, clean), 1):
        if len(r) > 80:
            add("err", "80 colonnes", i, f"Ligne de {len(r)} caractères (maximum 80).")
        if "\t" in r:
            add("err", "braces.indent", i, "Tabulation interdite : indente avec 4 espaces.")
        if r != r.rstrip():
            add("err", "file.trailing", i, "Espace(s) en fin de ligne.")
        blank = blank + 1 if r.strip() == "" else 0
        if blank == 2:
            add("err", "lines.empty", i, "Deux lignes vides consécutives.")
        if re.search(r"\bgoto\b", c):
            add("err", "keyword.goto", i, "`goto` est interdit.")
        if re.search(r"\b(asm|__asm__)\b", c):
            add("err", "stat.asm", i, "`asm` est interdit.")
        if re.search(r"\b__builtin_\w+", c):
            add("err", "gcc.builtins", i, "Les builtins gcc sont interdits.")
        if re.search(r"\btypedef\s+(struct|union)\b", c):
            add("err", "name.struct", i, "Pas de `typedef` sur une struct/union (seulement pour les pointeurs de fonction).")
        cm = _CAST.search(c)
        if cm and not re.match(r"\s*#", c) and not re.search(r"\bsizeof\s*$", c[:cm.start()]):
            add("err", "cast", i, "Cast explicite interdit (0 cast autorisé) : utilise une conversion implicite ou une variable du bon type.")
        if _DECL_MULTI.match(c) and not re.match(r"\s*for\b", c):
            add("err", "decl.single", i, "Une seule déclaration par ligne.")
        if re.match(r"\s+#", r):
            add("err", "cpp.mark", i, "Le `#` des directives doit être en colonne 1.")
        if re.search(r"\b(if|while|for|switch)\(", c):
            add("warn", "exp.padding", i, "Mets un espace entre le mot-clé et la parenthèse.")
    # fonctions : longueur, nombre d'arguments, prototype (void), exportées, variables globales
    depth, start, header_line, exported, i = 0, -1, 0, 0, 0
    cur: dict = {}
    while i < len(clean):
        c = clean[i]
        if depth == 0:
            m = _GLOBAL.match(c)
            if m and "(" not in c:
                gname = m.group(1)
                if not ex.get("globals_ok"):
                    add("err", "obligation #2", i + 1, f"Variable globale `{gname}` : interdite sauf autorisation explicite du sujet.")
                elif not gname.startswith("g_"):
                    add("err", "name.prefix.global", i + 1, f"Une variable globale doit commencer par `g_` (`{gname}`).")
        for ch in c:
            if ch == "{":
                if depth == 0:
                    start = i
                    j = i if c.strip() != "{" else i - 1
                    head = ""
                    while j >= 0 and len(head) < 600:
                        if j < i and (not clean[j].strip() or clean[j].rstrip().endswith((";", "}"))):
                            j += 1
                            break
                        head = clean[j] + " " + head
                        if re.match(r"^\S", clean[j]):
                            break
                        j -= 1
                    header_line = max(j, 0) + 1
                    hm = re.search(r"(\w+)\s*\(([^{]*)\)\s*$", head.split("{")[0].strip())
                    is_fun = bool(hm) and not re.match(r"\s*(struct|enum|union|typedef)\b", head) and "=" not in head.split("(")[0]
                    cur = {"fun": is_fun, "name": hm.group(1) if hm else "", "line": header_line}
                    if is_fun:
                        args = hm.group(2).strip()
                        d2, cnt = 0, 1
                        for a in args:
                            d2 += a == "("
                            d2 -= a == ")"
                            cnt += a == "," and d2 == 0
                        if args == "":
                            add("err", "fun.proto.void", header_line, f"`{cur['name']}()` : écris `(void)` quand il n'y a pas d'argument.")
                        elif args != "void" and cnt > 4:
                            add("err", "fun.arg.count", header_line, f"`{cur['name']}` prend {cnt} arguments (maximum 4) : regroupe-les dans une struct.")
                        if not re.search(r"\bstatic\b", head):
                            exported += 1
                        if cur["name"] == "main" and ex.get("main") == "none":
                            add("err", "main interdit", header_line, "Le sujet demande de ne PAS rendre de `main` (sinon la moulinette ne peut pas tester).")
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0 and start >= 0:
                    if cur.get("fun"):
                        body = [x for x in clean[start + 1:i] if x.strip() and x.strip() not in ("{", "}")]
                        if len(body) > 30:
                            add("err", "fun.length", cur["line"], f"`{cur['name']}` fait {len(body)} lignes (maximum 30, conseillé 25) : découpe en fonctions `static`.")
                        elif len(body) > 25:
                            add("warn", "fun.length", cur["line"], f"`{cur['name']}` fait {len(body)} lignes (conseillé : 25 au plus).")
                    start = -1
        i += 1
    if exported > 10:
        add("err", "export.fun", 1, f"{exported} fonctions exportées dans ce fichier (maximum 10) : passe les fonctions internes en `static`.")
    if name.endswith(".h"):
        g = re.sub(r"[^A-Za-z0-9]+", "_", os.path.basename(name)).upper()
        if not re.search(r"#ifndef\s+\w*" + g, src) or not re.search(r"#endif\s*/\*\s*!\s*\w+\s*\*/", src):
            add("err", "cpp.guard", 1, f"En-tête sans garde correcte : `#ifndef {g}` / `#define {g}` … `#endif /* ! {g} */`.")
    allowed = ex.get("headers")
    if allowed is not None and name.endswith(".c"):
        for i, r in enumerate(raw, 1):
            m = re.match(r"#\s*include\s*<([^>]+)>", r)
            if m and m.group(1) not in allowed:
                add("err", "header non autorisé", i, f"`<{m.group(1)}>` n'est pas dans les en-têtes autorisés ({', '.join(allowed) or 'aucun'}).")
    for pat, label in ex.get("forbid") or []:
        for i, c in enumerate(clean, 1):
            if re.search(pat, c):
                add("err", "interdit", i, f"{label}")
                break
    return v


def _lint_sh(name: str, src: str, ex: dict) -> list:
    v = []
    lines = src.split("\n")
    if "\r" in src:
        v.append({"file": name, "lv": "err", "rule": "file.dos", "line": 1, "msg": "Fins de ligne Windows (CR+LF) : le script ne s'exécutera pas sous Unix."})
    if name.endswith(".sh") and not lines[0].startswith("#!"):
        v.append({"file": name, "lv": "err", "rule": "shebang", "line": 1, "msg": "La première ligne doit être le shebang : `#!/bin/sh`."})
    body = "\n".join(re.sub(r"(^|\s)#.*$", "", x) for x in lines[1:])
    for pat, label in ex.get("forbid") or []:
        if re.search(pat, body, re.M):
            v.append({"file": name, "lv": "err", "rule": "interdit", "line": 1, "msg": label})
    return v


def lint(ex: dict, files: dict) -> list:
    """Vérifie le style : règles de la coding style + clang-format (fichier de l'école) pour le C ; shebang et commandes interdites pour le shell."""
    v = []
    cfiles = {n: str(t) for n, t in files.items() if n in ex.get("submit", []) and n.endswith((".c", ".h"))}
    for n, t in files.items():
        if n not in ex.get("submit", []):
            continue
        v += _lint_c(n, str(t), ex) if n in cfiles else _lint_sh(n, str(t), ex)
    cfg = os.path.join(HOME, "ref", "clang-format")
    if cfiles and tools()["clang_format"] and os.path.isfile(cfg):
        d = tempfile.mkdtemp(prefix="fmt_", dir=_work())
        try:
            shutil.copyfile(cfg, os.path.join(d, ".clang-format"))
            for n, t in cfiles.items():
                _write(os.path.join(d, os.path.basename(n)), t)
            names = " ".join(_q(os.path.basename(n)) for n in cfiles)
            r = _bash(f"clang-format --style=file --dry-run {names} 2>&1 | grep -E 'warning: code should be clang-formatted' | head -40\n", d, timeout=30)
            seen = set()
            for line in r["out"].split("\n"):
                m = re.match(r"(.+?):(\d+):(\d+): warning", line)
                if m and (m.group(1), m.group(2)) not in seen:
                    seen.add((m.group(1), m.group(2)))
                    v.append({"file": m.group(1), "lv": "err", "rule": "clang-format", "line": int(m.group(2)), "msg": "Mise en forme différente de celle de clang-format (accolades, espaces, alignement, ordre des #include…)."})
        finally:
            shutil.rmtree(d, ignore_errors=True)
    v.sort(key=lambda s: (s["file"], s["line"]))
    return v[:60]


def clang_format(files: dict) -> dict:
    """Renvoie les fichiers C reformatés par clang-format avec le style de l'école."""
    cfg = os.path.join(HOME, "ref", "clang-format")
    if not tools()["clang_format"] or not os.path.isfile(cfg):
        return {"ok": False, "error": "clang-format ou son fichier de style est introuvable."}
    d = tempfile.mkdtemp(prefix="fmt_", dir=_work())
    try:
        shutil.copyfile(cfg, os.path.join(d, ".clang-format"))
        out = {}
        for n, t in files.items():
            b = os.path.basename(n)
            if not _NAME.match(b) or not b.endswith((".c", ".h")):
                continue
            _write(os.path.join(d, b), str(t)[:MAX_FILE])
            r = _bash(f"clang-format --style=file {_q(b)}\n", d, timeout=20)
            if r["code"] != 0:
                return {"ok": False, "error": r["err"][:500]}
            out[n] = r["out"]
        return {"ok": True, "files": out}
    finally:
        shutil.rmtree(d, ignore_errors=True)


# ------------------------------------------------------------------ construction du catalogue
def _load_dir(sub: str) -> dict:
    out = {}
    if os.path.isdir(sub):
        for root, _dirs, names in os.walk(sub):
            for n in names:
                p = os.path.join(root, n)
                with open(p, encoding="utf-8") as fh:
                    out[os.path.relpath(p, sub).replace("\\", "/")] = fh.read().replace("\r\n", "\n")
    return out


def load_src(ex_id: str) -> dict:
    d = os.path.join(SRC, ex_id)
    with open(os.path.join(d, "meta.json"), encoding="utf-8") as fh:
        ex = json.load(fh)
    ex["id"] = ex_id
    for k in _MD:
        p = os.path.join(d, k + ".md")
        ex[k] = open(p, encoding="utf-8").read().replace("\r\n", "\n").strip() if os.path.isfile(p) else ""
    ex["hints"] = [h.strip() for h in re.split(r"^---+\s*$", ex["hints"], flags=re.M) if h.strip()]
    for k in ("starter", "solution", "harness", "data"):
        ex[k] = _load_dir(os.path.join(d, k))
    return ex


def check(ex_id: str, verbose: bool = False) -> tuple:
    """Construit un exercice : lance la correction, fige les sorties attendues. Retour : (exercice, liste de problèmes)."""
    ex, pb = load_src(ex_id), []
    for k in ("title", "kind", "submit", "tests", "sec"):
        if not ex.get(k):
            pb.append(f"meta.json : champ « {k} » manquant ou vide")
    if pb:
        return ex, pb
    for k in ("brief", "method", "explain"):
        if len(ex[k]) < 80:
            pb.append(f"{k}.md absent ou trop court")
    if len(ex["hints"]) < 2:
        pb.append("hints.md : au moins 2 indices séparés par une ligne ---")
    for n in ex["submit"]:
        if n not in ex["solution"]:
            pb.append(f"solution/{n} manquant")
        if n not in ex["starter"]:
            pb.append(f"starter/{n} manquant")
    if pb:
        return ex, pb
    r = run_tests(ex, ex["solution"])
    if r["compile_error"]:
        return ex, pb + ["la correction ne compile pas :\n" + r["compile_error"]]
    for t, ref in zip(r["tests"], ex["tests"]):
        ref["exp_out"], ref["exp_code"] = t["out"], t["code"]
        if verbose:
            print(f"--- {t['name']}  [{t['cmd']}]  code={t['code']}\n{t['out']}" + (f"(stderr) {t['err']}" if t["err"].strip() else ""))
        if t["timeout"]:
            pb.append(f"test « {t['name']} » : délai dépassé avec la correction")
        if "expect" in ref and t["out"] != ref["expect"]:
            pb.append(f"test « {t['name']} » : la correction donne {t['out']!r} au lieu de la sortie officielle {ref['expect']!r}")
        if "expect_code" in ref and t["code"] != ref["expect_code"]:
            pb.append(f"test « {t['name']} » : code de retour {t['code']} au lieu de {ref['expect_code']}")
        if not t["out"] and t["code"] == 0 and not ref.get("silent"):
            pb.append(f"test « {t['name']} » : sortie vide (le test ne vérifie rien ; ajoute \"silent\": true si c'est voulu)")
    for s in lint(ex, ex["solution"]):
        pb.append(f"style de la correction : {s['file']}:{s['line']} [{s['rule']}] {s['msg']}")
    rs = run_tests(ex, ex["starter"])
    if not rs["compile_error"] and rs["tests"] and all(a["out"] == b["exp_out"] and a["code"] == b["exp_code"] for a, b in zip(rs["tests"], ex["tests"])):
        pb.append("le code de départ réussit déjà tous les tests")
    return ex, pb


def build(ids: list | None = None) -> int:
    order_p = os.path.join(HOME, "data", "order.json")
    groups = json.load(open(order_p, encoding="utf-8")) if os.path.isfile(order_p) else []
    order = [i for g in groups for i in g["ids"]]
    group_of = {i: g["g"] for g in groups for i in g["ids"]}
    names = sorted(n for n in os.listdir(SRC) if os.path.isfile(os.path.join(SRC, n, "meta.json")))
    names.sort(key=lambda n: order.index(n) if n in order else 10 ** 6)
    old = {}
    if ids and os.path.isfile(BUILT):
        old = {e["id"]: e for e in json.load(open(BUILT, encoding="utf-8"))["exercises"]}
    exs, bad = [], 0
    for n in names:
        if ids and n not in ids:
            if n in old:
                exs.append(old[n])
            continue
        ex, pb = check(n)
        ex["group"] = group_of.get(n, ex.get("group") or "Autres")
        if pb:
            bad += 1
            print(f"✗ {n}\n   - " + "\n   - ".join(pb))
            if any("ne compile pas" in p or "manquant" in p for p in pb):
                continue
        else:
            print(f"✓ {n} ({len(ex['tests'])} tests)")
        exs.append(ex)
    os.makedirs(os.path.dirname(BUILT), exist_ok=True)
    with open(BUILT, "w", encoding="utf-8") as fh:
        json.dump({"version": 1, "exercises": exs}, fh, ensure_ascii=False)
    print(f"{len(exs)} exercices dans le catalogue, {bad} avec des problèmes")
    return 1 if bad else 0


# ------------------------------------------------------------------ terminal Linux simulé (Code Academy)
# Le terminal (static/academy/linux.js) gère lui-même les fichiers et la navigation ; seules les commandes qui compilent
# ou lancent un programme passent ici. Le dossier personnel virtuel est recopié dans tmp/linux_home (le seul dossier
# exclu de l'antivirus : aucun programme compilé ne doit tourner ailleurs), la commande y est lancée par le bash de MSYS2,
# puis l'état du dossier (fichiers texte, binaires) est renvoyé au terminal, qui le prend comme nouvelle vérité.
TERM_MAX_TEXT = 200_000
TERM_PRELUDE = r"""
# comme sous Linux : sans -o, gcc produit a.out (MSYS2 produirait a.exe)
_out() { for a in "$@"; do case "$a" in -o|-o*|-c|-E|-S|--version|-v|--help) return 1;; esac; done; return 0; }
gcc() { if _out "$@"; then command gcc "$@" -o a.out; else command gcc "$@"; fi; }
cc() { gcc "$@"; }
export -f _out gcc cc 2>/dev/null
"""


def _term_rel(p: str) -> str | None:
    p = str(p).replace("\\", "/").strip("/")
    if not p or ":" in p or "\x00" in p or any(x in ("", ".", "..") for x in p.split("/")):
        return None
    return p


def _term_snapshot(base: str) -> dict:
    files, bins, dirs = {}, {}, []
    for root, ds, fs in os.walk(base):
        rel = os.path.relpath(root, base).replace("\\", "/")
        rel = "" if rel == "." else rel + "/"
        for d in ds:
            dirs.append(rel + d)
        for f in fs:
            full = os.path.join(root, f)
            name = rel + (f[:-4] if f.endswith(".exe") else f)
            try:
                size = os.path.getsize(full)
                if size <= TERM_MAX_TEXT:
                    with open(full, "rb") as fh:
                        b = fh.read()
                    if b"\x00" not in b:
                        try:
                            files[name] = b.decode("utf-8")
                            continue
                        except UnicodeDecodeError:
                            pass
                bins[name] = {"size": size, "exe": f.endswith(".exe") or f in ("a.out",)}
            except OSError:
                continue
    return {"files": files, "bins": bins, "dirs": sorted(dirs)}


def term_run(files: dict, dirs: list, bins: list, cwd: str, cmd: str) -> dict:
    if not isinstance(files, dict) or not isinstance(dirs, list) or not isinstance(bins, list):
        return {"error": "état invalide"}
    cmd = str(cmd)[:2000]
    base = os.path.join(_work(), "linux_home")
    os.makedirs(base, exist_ok=True)
    want_f = {}
    for k, v in files.items():
        r = _term_rel(k)
        if r:
            want_f[r] = str(v)[:TERM_MAX_TEXT]
    want_d = {r for r in (_term_rel(d) for d in dirs) if r}
    keep_b = {r for r in (_term_rel(b) for b in bins) if r}
    # 1. ce qui a disparu côté terminal disparaît du disque
    for root, ds, fs in os.walk(base, topdown=False):
        rel = os.path.relpath(root, base).replace("\\", "/")
        rel = "" if rel == "." else rel + "/"
        for f in fs:
            name = rel + (f[:-4] if f.endswith(".exe") else f)
            if not (name in want_f or name in keep_b):
                try:
                    os.remove(os.path.join(root, f))
                except OSError:
                    pass
        for d in ds:
            if (rel + d) not in want_d:
                try:
                    os.rmdir(os.path.join(root, d))
                except OSError:
                    pass
    # 2. dossiers et fichiers texte du terminal
    for d in want_d:
        os.makedirs(os.path.join(base, *d.split("/")), exist_ok=True)
    for r, text in want_f.items():
        full = os.path.join(base, *r.split("/"))
        try:
            with open(full, "rb") as fh:
                same = fh.read() == text.encode("utf-8")
        except OSError:
            same = False
        if not same:  # ne pas toucher aux dates : make se fie aux dates de modification
            _write(full, text)
    c = _term_rel(cwd) if cwd else ""
    if c is None or (c and not os.path.isdir(os.path.join(base, *c.split("/")))):
        c = ""
    run_dir = os.path.join(base, *c.split("/")) if c else base
    # le script vit dans tmp/ (à côté du dossier personnel) : il n'apparaît pas dans les « ls » de l'élève
    script = (f'export HOME="$(cygpath -u {_q(base)})"\ncd "$(cygpath -u {_q(run_dir)})" || exit 1\n'
              + TERM_PRELUDE + "\n" + cmd + "\n")
    r = _bash(script, _work(), 20)
    snap = _term_snapshot(base)
    # l'élève est dans « /home/eleve » : on cache le vrai chemin Windows dans les sorties
    unix = "/" + base[0].lower() + base[2:].replace("\\", "/")
    work = _work()
    wunix = "/" + work[0].lower() + work[2:].replace("\\", "/")

    def hide(t: str) -> str:
        t = re.sub(r"_run\.sh: line \d+: ", "bash: ", t)
        t = re.sub(r"bash: +\d+ (Segmentation fault|Aborted|Floating point exception)[^\n]*", r"\1 (core dumped)", t)
        t = re.sub(r"^\[New Thread [^\n]*\n", "", t, flags=re.M)  # bruit propre à gdb sous Windows
        return t.replace(unix, "/home/eleve").replace(base, "/home/eleve").replace(base.replace("\\", "/"), "/home/eleve").replace(wunix, "/tmp")
    return {"out": hide(r["out"][:MAX_OUT]), "err": hide(r["err"][:MAX_OUT]), "code": r["code"], "timeout": r["timeout"], **snap}


# ------------------------------------------------------------------ API (utilisée par nasko_server et par le serveur autonome)
_cat: dict = {"m": 0.0, "v": None}


def catalog_raw() -> dict:
    try:
        m = os.path.getmtime(BUILT)
    except OSError:
        return {"version": 1, "exercises": []}
    if _cat["v"] is None or _cat["m"] != m:
        with open(BUILT, encoding="utf-8") as fh:
            _cat.update(m=m, v=json.load(fh))
    return _cat["v"]


_DECL = re.compile(r"^(const\s+|static\s+|unsigned\s+|signed\s+|struct\s+\w+|enum\s+\w+|"
                   r"(int|char|size_t|ssize_t|long|short|float|double|void|bool|FILE|pid_t|off_t|\w+_t)\b)")


def first_step(ex: dict) -> tuple:
    """Première étape de la correction (dernier indice) : (fichier, extrait) ou (None, "")."""
    sol = ex.get("solution") or {}
    if ex.get("kind") == "c":
        f = next((n for n in ex.get("submit", []) if n.endswith(".c") and n in sol), None)
        if not f:
            return None, ""
        lines = sol[f].split("\n")
        # première définition de fonction : ligne non indentée suivie d'une ligne « { »
        i = next((k for k in range(len(lines) - 1)
                  if lines[k] and not lines[k][0].isspace() and lines[k].rstrip().endswith(")")
                  and lines[k + 1].strip() == "{" and not lines[k].startswith("#")), None)
        if i is None:
            return None, ""
        out, j, seen_stmt = [lines[i], "{"], i + 2, False
        while j < len(lines) and lines[j] != "}":
            ln = lines[j]
            if not ln.strip():
                if seen_stmt or len(out) > 2:
                    break
                j += 1
                continue
            body = ln[4:] if ln.startswith("    ") else ln
            top = ln.startswith("    ") and not ln.startswith("     ")
            if top and not seen_stmt and not _DECL.match(body):
                seen_stmt = True   # premier vrai traitement : on le prend en entier puis on s'arrête
                out.append(ln)
                if ln.rstrip().endswith(";"):
                    break
                j += 1
                # le bloc qui suit : lignes plus indentées et « { » au même niveau, jusqu'au « } » qui le ferme
                while j < len(lines) and len(out) <= 18 and (lines[j].startswith("     ") or lines[j] == "    {"):
                    out.append(lines[j])
                    j += 1
                if j < len(lines) and lines[j].rstrip() == "    }":
                    out.append(lines[j])
                break
            out.append(ln)
            if len(out) > 14:
                break
            j += 1
        out.append("    /* ... la suite, c'est toi ... */")
        out.append("}")
        return f, "\n".join(out)
    # shell : les premières lignes utiles du script
    f = next((n for n in ex.get("submit", []) if n in sol), None)
    if not f:
        return None, ""
    out = []
    for ln in sol[f].split("\n"):
        if ln.startswith("#!"):
            out.append(ln)
            continue
        if not ln.strip():
            if len(out) > 1:
                break
            continue
        out.append(ln)
        if len(out) >= 8:
            break
    out.append("# ... la suite, c'est toi ...")
    return f, "\n".join(out)


def header_info(ex: dict) -> dict:
    """Les .h de l'exercice : à écrire soi-même, à recopier depuis le sujet, ou fournis par l'école."""
    sub = [f for f in ex.get("submit", []) if f.endswith(".h")]
    st, so = ex.get("starter") or {}, ex.get("solution") or {}
    copy = [f for f in sub if st.get(f, "").strip() and st.get(f, "").strip() == so.get(f, "").strip()]
    return {"write": [f for f in sub if f not in copy], "copy": copy,
            "given": sorted(f for f in (ex.get("harness") or {}) if f.endswith(".h"))}


def catalog() -> dict:
    """Catalogue pour l'interface : tout sauf le harnais de test."""
    pub = []
    for e in catalog_raw()["exercises"]:
        x = {k: v for k, v in e.items() if k not in ("harness", "data")}
        x["hdr"] = header_info(e)
        f, code = first_step(e)
        if code:
            lang = "c" if e.get("kind") == "c" else "sh"
            x["hints"] = list(x.get("hints") or []) + [
                f"**La 1ʳᵉ étape du code** (`{f}`), tirée de la correction. Le reste, écris-le toi-même :\n\n```{lang}\n{code}\n```"]
        x["tests"] = [{"name": t.get("name", ""), "cmd": t.get("cmd", "")} for t in e.get("tests", [])]
        x["pdf"] = os.path.isfile(_pdf_path(e))
        pub.append(x)
    # pack facultatif « Pari » (exos parié pour un examen + guide express), privé comme le reste : data/pari.json
    try:
        with open(os.path.join(HOME, "data", "pari.json"), encoding="utf-8") as fh:
            pari = json.load(fh)
    except (OSError, ValueError):
        pari = None
    return {"tools": tools(), "cflags": CFLAGS, "exercises": pub, "pari": pari}


def _find(ex_id: str) -> dict | None:
    return next((e for e in catalog_raw()["exercises"] if e["id"] == ex_id), None)


def judge_api(ex_id: str, files: dict) -> dict:
    ex = _find(str(ex_id))
    if not ex:
        return {"error": "exercice inconnu"}
    if not isinstance(files, dict):
        return {"error": "fichiers invalides"}
    return judge(ex, {str(k): str(v) for k, v in files.items()})


def _pdf_path(ex: dict) -> str:
    sec = {"c": "exercises_c", "shell": "exercises_shell", "checkpoint": "checkpoints"}.get(ex.get("sec", ""), "")
    return os.path.join(HOME, "sujets", f"{sec}__{ex.get('slug', '')}.pdf")


def open_pdf(ex_id: str) -> dict:
    ex = _find(str(ex_id))
    p = _pdf_path(ex) if ex else ""
    if not p or not os.path.isfile(p):
        return {"ok": False, "error": "PDF du sujet introuvable"}
    try:
        os.startfile(p)  # type: ignore[attr-defined]
    except (OSError, AttributeError) as e:
        return {"ok": False, "error": str(e)}
    return {"ok": True}


# ------------------------------------------------------------------ serveur autonome (sans ENOS)
def serve(port: int = 8822) -> None:
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    import nasko_academy

    base = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "academy"))
    vendor = os.path.realpath(os.path.join(os.path.dirname(base), "vendor", "monaco"))
    mime = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf", ".woff2": "font/woff2"}
    hosts = (f"127.0.0.1:{port}", f"localhost:{port}")

    class H(BaseHTTPRequestHandler):
        def _send(self, code, body, ctype="application/json"):
            b = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(b)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(b)

        def _local(self) -> bool:
            # même origine uniquement : une page web tierce ne doit pas pouvoir faire exécuter du code ici
            o = self.headers.get("Origin")
            return self.headers.get("Host", "") in hosts and (o is None or o in tuple("http://" + h for h in hosts))

        def do_GET(self):
            if not self._local():
                return self._send(403, {"detail": "interdit"})
            path = self.path.split("?")[0]
            if path in ("/", "/index.html"):
                self.send_response(302)
                self.send_header("Location", "/static/academy/index.html")
                self.end_headers()
                return None
            if path == "/api/academy/status":
                return self._send(200, nasko_academy.status())
            if path == "/api/academy/piscine":
                return self._send(200, catalog())
            for prefix, root in (("/static/academy/", base), ("/static/ext/monaco/", vendor)):
                if path.startswith(prefix) and "\\" not in path and "\x00" not in path:
                    full = os.path.realpath(os.path.join(root, path[len(prefix):]))
                    ext = os.path.splitext(full)[1].lower()
                    if full.startswith(root + os.sep) and ext in mime and os.path.isfile(full):
                        with open(full, "rb") as fh:
                            return self._send(200, fh.read(), mime[ext])
            return self._send(404, {"detail": "introuvable"})

        def do_POST(self):
            if not self._local() or "application/json" not in self.headers.get("Content-Type", ""):
                return self._send(403, {"detail": "interdit"})
            n = int(self.headers.get("Content-Length", "0") or 0)
            if n > 2_000_000:
                return self._send(413, {"detail": "trop gros"})
            try:
                b = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self._send(400, {"detail": "JSON invalide"})
            p = self.path
            if p == "/api/academy/run":
                return self._send(200, nasko_academy.run(str(b.get("lang", "")), str(b.get("code", "")), str(b.get("stdin", ""))[:20000]))
            if p == "/api/academy/trace":
                return self._send(200, nasko_academy.trace_python(str(b.get("code", ""))))
            if p == "/api/academy/vscode":
                return self._send(200, nasko_academy.open_vscode(str(b.get("lang", "")), str(b.get("code", "")), str(b.get("name", ""))))
            if p == "/api/academy/piscine/judge":
                return self._send(200, judge_api(b.get("id", ""), b.get("files") or {}))
            if p == "/api/academy/piscine/format":
                return self._send(200, clang_format(b.get("files") or {}))
            if p == "/api/academy/piscine/pdf":
                return self._send(200, open_pdf(b.get("id", "")))
            if p == "/api/academy/linux/run":
                return self._send(200, term_run(b.get("files") or {}, b.get("dirs") or [], b.get("bins") or [], str(b.get("cwd", "")), str(b.get("cmd", ""))))
            return self._send(404, {"detail": "introuvable"})

        def log_message(self, *a):
            pass

    print(f"Code Academy + Piscine : http://127.0.0.1:{port}/", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except (AttributeError, ValueError):
        pass
    a = sys.argv[1:]
    if a[:1] == ["check"] and len(a) >= 2:
        _ex, _pb = check(a[1], verbose="-v" in a)
        print("\n".join("PROBLÈME : " + p for p in _pb) if _pb else f"OK {a[1]} ({len(_ex['tests'])} tests)")
        raise SystemExit(1 if _pb else 0)
    if a[:1] == ["build"]:
        raise SystemExit(build(a[1:] or None))
    if a[:1] == ["serve"]:
        serve(int(a[1]) if len(a) > 1 else 8822)
    else:
        print(__doc__)
