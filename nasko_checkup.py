"""Vérificateur d'installation : contrôle sur CE PC que tout ce dont E.N.O.S. a besoin est en place (clés, Code Academy, échecs, son, réseau Friends…).

Chaque contrôle renvoie {id, group, label, level, detail, fix, action} :
  level  ok | warn (fonction secondaire indisponible) | bad (fonction principale cassée) | info
  action None, ou une réparation en un clic, toujours prise dans une LISTE FERMÉE (jamais une commande ou une adresse venue de l'interface) :
         {"kind": "key", "id": <clé de nasko_keys>}    ouvre la page de création de la clé
         {"kind": "fix", "id": <FIXES>}                lance l'installation (winget / pacman) dans une fenêtre visible, ou ouvre la page de téléchargement
Les clés sont testées pour de vrai (requête légère, sans consommer de crédit) ; leur valeur n'est jamais renvoyée.
"""
import os
import shutil
import subprocess
import time
import webbrowser
from concurrent.futures import ThreadPoolExecutor

import nasko_core

NEWCON = getattr(subprocess, "CREATE_NEW_CONSOLE", 0)
GROQ = "https://api.groq.com/openai/v1"
ELEVEN = "https://api.elevenlabs.io/v1"

PACMAN = "pacman -S --needed --noconfirm gcc make gdb clang bc tree diffutils || pacman -Sy --needed --noconfirm gcc make gdb clang bc tree diffutils"
# Réparations autorisées : winget (paquet officiel), commande MSYS2, ou page de téléchargement.
FIXES = {
    "msys2": {"winget": "MSYS2.MSYS2", "url": "https://www.msys2.org/"},
    "msys_tools": {"pacman": PACMAN, "url": "https://www.msys2.org/"},
    "git": {"winget": "Git.Git", "url": "https://git-scm.com/download/win"},
    "node": {"winget": "OpenJS.NodeJS.LTS", "url": "https://nodejs.org/"},
    "python": {"winget": "Python.Python.3.12", "url": "https://www.python.org/downloads/"},
    "java": {"winget": "EclipseAdoptium.Temurin.21.JDK", "url": "https://adoptium.net/"},
    "vscode": {"winget": "Microsoft.VisualStudioCode", "url": "https://code.visualstudio.com/"},
    "webview2": {"winget": "Microsoft.EdgeWebView2Runtime", "url": "https://developer.microsoft.com/microsoft-edge/webview2/"},
    "stockfish": {"internal": "stockfish", "url": "https://stockfishchess.org/download/"},
}


class CheckError(Exception):
    pass


def _c(id_, group, label, level, detail, fix="", action=None):
    return {"id": id_, "group": group, "label": label, "level": level, "detail": detail, "fix": fix, "action": action}


def _http_get(url, headers=None, timeout=6):
    import httpx
    with httpx.Client(timeout=timeout, verify=nasko_core.ssl_context()) as c:
        return c.get(url, headers=headers or {})


# ------------------------------------------------------------------ contrôles
def check_internet():
    try:
        r = _http_get(GROQ + "/models", timeout=5)                     # sans clé : 401 = le service répond, donc Internet aussi
        return _c("internet", "Système", "Connexion Internet", "ok", f"Services joignables (réponse {r.status_code}).")
    except Exception as e:                                             # noqa: BLE001
        return _c("internet", "Système", "Connexion Internet", "bad", "Aucun service en ligne joignable : " + type(e).__name__,
                  "Vérifie ta connexion. L'IA, les voix et le réseau Friends en ont besoin ; les jeux et les cours marchent hors ligne.")


def check_groq(cfg):
    key = str(cfg.get("llm_api_key") or "").strip()
    if not key:
        return _c("groq", "Clés", "Clé Groq (IA)", "bad", "Aucune clé : le chat, la dictée et les commentaires d'ETO sont coupés.",
                  "Crée ta clé gratuite puis colle-la dans Réglages → Clés API.", {"kind": "key", "id": "groq"})
    base = str(cfg.get("llm_base_url") or "").rstrip("/")
    if "groq" not in base and cfg.get("llm_provider") != "openai":
        return _c("groq", "Clés", "Clé IA", "info", "Une clé IA est renseignée (autre fournisseur que Groq) : non testée ici.")
    try:
        r = _http_get((base or GROQ) + "/models", {"Authorization": f"Bearer {key}"})
    except Exception as e:                                             # noqa: BLE001
        return _c("groq", "Clés", "Clé Groq (IA)", "warn", "Clé présente, test impossible (" + type(e).__name__ + ").", "Réessaie une fois connecté.")
    if r.status_code == 200:
        return _c("groq", "Clés", "Clé Groq (IA)", "ok", "Clé valide · modèle " + str(cfg.get("llm_model") or "par défaut") + ".")
    if r.status_code in (401, 403):
        return _c("groq", "Clés", "Clé Groq (IA)", "bad", "Groq refuse la clé (révoquée ou mal copiée).",
                  "Crée une nouvelle clé et recolle-la dans Réglages → Clés API.", {"kind": "key", "id": "groq"})
    return _c("groq", "Clés", "Clé Groq (IA)", "warn", f"Groq répond {r.status_code} (limite atteinte ou service indisponible).", "Réessaie plus tard.")


def check_eleven(cfg, persona):
    kid = "eleven_" + persona
    who = "E.N.O.S." if persona == "enos" else "ETO"
    key = str(cfg.get("elevenlabs_api_key" if persona == "enos" else "elevenlabs_eto_api_key") or "").strip()
    voice = str(cfg.get("elevenlabs_voice_id" if persona == "enos" else "elevenlabs_eto_voice_id") or "").strip()
    label = f"Clé ElevenLabs (voix d'{who})" if persona == "eto" else "Clé ElevenLabs (voix d'E.N.O.S.)"
    if not key:
        return _c(kid, "Clés", label, "warn", f"Aucune clé : la voix d'{who} en direct est coupée (les voix enregistrées des jeux restent là).",
                  "Crée ta clé puis colle-la dans Réglages → Clés API.", {"kind": "key", "id": kid})
    try:
        r = _http_get(ELEVEN + "/user/subscription", {"xi-api-key": key})
    except Exception as e:                                             # noqa: BLE001
        return _c(kid, "Clés", label, "warn", "Clé présente, test impossible (" + type(e).__name__ + ").", "Réessaie une fois connecté.")
    if r.status_code in (401, 403):
        try:
            perm = "missing_permissions" in r.text
        except Exception:                                              # noqa: BLE001
            perm = False
        if perm and voice:                                             # clé restreinte (sans droit « user_read ») : elle peut tout de même parler
            return _c(kid, "Clés", label, "ok", "Clé acceptée (permissions restreintes : quota non lisible).")
        return _c(kid, "Clés", label, "bad", "ElevenLabs refuse la clé.", "Crée une nouvelle clé et recolle-la.", {"kind": "key", "id": kid})
    if r.status_code != 200:
        return _c(kid, "Clés", label, "warn", f"ElevenLabs répond {r.status_code}.", "Réessaie plus tard.")
    try:
        j = r.json()
        left = int(j.get("character_limit", 0)) - int(j.get("character_count", 0))
    except Exception:                                                  # noqa: BLE001
        left = None
    if not voice:
        return _c(kid, "Clés", label, "warn", "Clé valide mais aucune voix choisie.", "Réglages → Clés API : TESTER puis choisis la voix.", {"kind": "key", "id": kid})
    if left is not None and left <= 0:
        return _c(kid, "Clés", label, "warn", "Clé valide, mais plus aucun caractère ce mois-ci : la voix se coupera.", "Attends le renouvellement ou change de forfait.")
    return _c(kid, "Clés", label, "ok", "Clé valide" + (f" · {left} caractères restants ce mois-ci." if left is not None else "."))


def check_webview2():
    if os.name != "nt":
        return _c("webview2", "Système", "Moteur d'affichage (WebView2)", "info", "Hors Windows.")
    import winreg
    gid = r"{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
    for hive, path in ((winreg.HKEY_LOCAL_MACHINE, "SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\" + gid),
                       (winreg.HKEY_LOCAL_MACHINE, "SOFTWARE\\Microsoft\\EdgeUpdate\\Clients\\" + gid),
                       (winreg.HKEY_CURRENT_USER, "Software\\Microsoft\\EdgeUpdate\\Clients\\" + gid)):
        try:
            with winreg.OpenKey(hive, path) as k:
                v = winreg.QueryValueEx(k, "pv")[0]
                if v and v != "0.0.0.0":
                    return _c("webview2", "Système", "Moteur d'affichage (WebView2)", "ok", "Version " + v + ".")
        except OSError:
            continue
    return _c("webview2", "Système", "Moteur d'affichage (WebView2)", "warn", "Introuvable : la fenêtre d'E.N.O.S. peut s'ouvrir dans le navigateur à la place.",
              "Installe le runtime WebView2 de Microsoft.", {"kind": "fix", "id": "webview2"})


def check_disk():
    try:
        free = shutil.disk_usage(nasko_core.data_dir()).free / 1024 ** 3
    except OSError as e:
        return _c("disk", "Système", "Espace disque", "warn", "Illisible : " + str(e)[:80])
    lvl = "ok" if free >= 3 else "warn" if free >= 1 else "bad"
    return _c("disk", "Système", "Espace disque", lvl, f"{free:.1f} Go libres.", "" if lvl == "ok" else "Libère de la place (les rendus vidéo et la Piscine en demandent).")


def check_datadir():
    d = nasko_core.data_dir()
    p = os.path.join(d, ".checkup.tmp")
    try:
        with open(p, "w", encoding="utf-8") as f:
            f.write(str(time.time()))
        os.remove(p)
        return _c("data", "Système", "Dossier de données", "ok", "Lecture et écriture possibles.")
    except OSError as e:
        return _c("data", "Système", "Dossier de données", "bad", "Écriture impossible : " + str(e)[:100],
                  "Installe E.N.O.S. dans un dossier où ton compte peut écrire, ou lance-le une fois en administrateur.")


def check_audio():
    try:
        import sounddevice as sd
        out = sd.query_devices(kind="output")
        return _c("audio", "Système", "Sortie audio (voix, musiques)", "ok", str(out.get("name", "périphérique par défaut")))
    except Exception:                                                  # noqa: BLE001
        return _c("audio", "Système", "Sortie audio (voix, musiques)", "warn", "Aucune sortie audio détectée : les voix resteront muettes.",
                  "Branche un casque ou des haut-parleurs, puis relance la vérification.")


def check_academy():
    out = []
    try:
        import nasko_academy
        import nasko_piscine
    except Exception:                                                  # noqa: BLE001
        return [_c("academy", "Code Academy", "Code Academy", "info", "Module absent de cette édition.")]
    pt = nasko_piscine.tools()
    if not pt["msys"]:
        out.append(_c("msys2", "Code Academy", "MSYS2 (compilateur C de la Piscine)", "bad", "Absent de C:\\msys64 : la Piscine ne peut ni compiler ni corriger.",
                      "Installe MSYS2 (un clic), puis installe ses outils.", {"kind": "fix", "id": "msys2"}))
    elif not pt["gcc"]:
        out.append(_c("msys2", "Code Academy", "Outils MSYS2 (gcc, make, gdb, clang…)", "bad", "MSYS2 est là, mais pas le compilateur.",
                      "Installe les outils (fenêtre MSYS2, 5 à 15 minutes).", {"kind": "fix", "id": "msys_tools"}))
    else:
        out.append(_c("msys2", "Code Academy", "MSYS2 + compilateur C", "ok", "gcc trouvé" + (" · clang-format présent." if pt["clang_format"] else " (clang-format absent : la mise en forme automatique est coupée).")))
    out.append(_c("piscine", "Code Academy", "Exercices de la Piscine", "ok" if pt["data"] else "warn",
                  "Exercices installés." if pt["data"] else "Dossier introuvable : " + nasko_piscine.HOME,
                  "" if pt["data"] else "Relance INSTALLER.bat du paquet (il copie les exercices), sans déplacer ce dossier ensuite."))
    t = nasko_academy.tools()
    rows = (("python", "Python (cours Python)", "python", "bad" if not t.get("python") else "ok"),
            ("c", "Compilateur C / C++ (cours C, C++)", "msys_tools", None),
            ("shell", "Bash (cours Shell)", "git", None),
            ("js", "Node.js (cours JavaScript)", "node", None),
            ("java", "Java JDK (cours Java)", "java", None),
            ("vscode", "VS Code (ouvrir les exercices)", "vscode", None))
    for k, label, fix, _ in rows:
        ok = bool(t.get(k))
        lvl = "ok" if ok else ("warn" if k in ("python", "c", "shell") else "info")
        out.append(_c("acad_" + k, "Code Academy", label, lvl, "Trouvé." if ok else "Absent : ce cours ne pourra pas exécuter le code.",
                      "" if ok else "Installation en un clic.", None if ok else {"kind": "fix", "id": fix}))
    return out


def check_stockfish():
    try:
        import nasko_chess
        p = nasko_chess.stockfish_path()
    except Exception:                                                  # noqa: BLE001
        return _c("stockfish", "Échecs", "Moteur Stockfish (PC)", "info", "Module absent de cette édition.")
    if p:
        return _c("stockfish", "Échecs", "Moteur Stockfish (PC)", "ok", os.path.basename(p))
    return _c("stockfish", "Échecs", "Moteur Stockfish (PC)", "warn", "Pas encore téléchargé : il le sera tout seul à la première partie (Internet requis).",
              "Le télécharger maintenant.", {"kind": "fix", "id": "stockfish"})


def check_ffmpeg():
    try:
        import imageio_ffmpeg
        p = imageio_ffmpeg.get_ffmpeg_exe()
        if p and os.path.isfile(p):
            return _c("ffmpeg", "Création", "ffmpeg (vidéo, Studio média, Chess Edit)", "ok", "Fourni avec E.N.O.S.")
    except Exception:                                                  # noqa: BLE001
        pass
    if shutil.which("ffmpeg"):
        return _c("ffmpeg", "Création", "ffmpeg (vidéo, Studio média, Chess Edit)", "ok", "Trouvé sur le PC.")
    return _c("ffmpeg", "Création", "ffmpeg (vidéo, Studio média, Chess Edit)", "warn", "Introuvable : les exports vidéo échoueront.", "Réinstalle E.N.O.S.")


def check_friends():
    try:
        import nasko_friends
        st = nasko_friends.status()
    except Exception as e:                                             # noqa: BLE001
        return _c("friends", "Réseau Friends", "Réseau Friends", "warn", "Indisponible : " + str(e)[:80])
    if not st["configured"]:
        return _c("friends", "Réseau Friends", "Réseau Friends", "warn", "Pas encore rejoint : pas d'échecs ni de chat avec les amis.",
                  "Ouvre FRIENDS (menu) et colle le code d'invitation reçu.")
    if st["link"] == "on":
        n = sum(1 for m in st["members"] if m["online"])
        return _c("friends", "Réseau Friends", "Réseau Friends", "ok", f"Connecté à « {st['network']} » · {n} ami(s) en ligne.")
    return _c("friends", "Réseau Friends", "Réseau Friends", "warn", "Relais injoignable pour l'instant (" + (st.get("error") or "connexion…") + ").",
              "Vérifie Internet ; la liaison se rétablit toute seule.")


def check_edition():
    import nasko_roles
    ed, role = nasko_roles.edition(), nasko_roles.current()
    v = ""
    try:
        with open(nasko_core.resource_path("version.txt"), encoding="utf-8") as f:
            v = f.read().strip()
    except OSError:
        pass
    return _c("edition", "Système", "Édition d'E.N.O.S.", "info", f"Édition {ed}" + (f" · version {v}" if v else "") + (f" · profil {nasko_roles.LABELS.get(role, role)}" if role else ""))


def run_all():
    """Tous les contrôles (en parallèle : les tests réseau ne s'additionnent pas). Liste triée par groupe."""
    cfg = nasko_core.load_config()
    jobs = [check_edition, check_internet, lambda: check_groq(cfg), lambda: check_eleven(cfg, "enos"), lambda: check_eleven(cfg, "eto"),
            check_webview2, check_disk, check_datadir, check_audio, check_academy, check_stockfish, check_ffmpeg, check_friends]

    def safe(fn):
        try:
            return fn()
        except Exception as e:                                         # noqa: BLE001 — un contrôle cassé ne doit pas masquer les autres
            return _c("err_" + getattr(fn, "__name__", "x"), "Système", "Contrôle", "warn", "Erreur pendant le contrôle : " + str(e)[:100])

    with ThreadPoolExecutor(max_workers=8) as ex:
        res = list(ex.map(safe, jobs))
    items = []
    for r in res:
        items.extend(r if isinstance(r, list) else [r])
    order = ["Système", "Clés", "Code Academy", "Échecs", "Création", "Réseau Friends"]
    items.sort(key=lambda x: order.index(x["group"]) if x["group"] in order else 99)
    count = {lvl: sum(1 for i in items if i["level"] == lvl) for lvl in ("ok", "warn", "bad", "info")}
    return {"items": items, "count": count, "t": time.time()}


# ------------------------------------------------------------------ réparations en un clic
def _console(cmd_line):
    """Fenêtre de console VISIBLE (l'utilisateur voit l'installation et peut répondre à Windows)."""
    subprocess.Popen(["cmd", "/c", cmd_line], creationflags=NEWCON)


def fix(fix_id, opener=None):
    f = FIXES.get(fix_id)
    if not f:
        raise CheckError("Réparation inconnue.")
    if os.name != "nt":
        (opener or webbrowser.open)(f["url"], 2)
        return {"ok": True, "how": "page", "url": f["url"]}
    if f.get("internal") == "stockfish":
        import nasko_chess
        p = nasko_chess.install_stockfish()
        return {"ok": True, "how": "installed", "detail": os.path.basename(p)}
    if f.get("pacman"):
        import nasko_piscine
        root = nasko_piscine.msys_root()
        if not root:
            raise CheckError("Installe d'abord MSYS2.")
        bash = os.path.join(root, "usr", "bin", "bash.exe")
        _console(f'title E.N.O.S. - outils MSYS2 && set MSYSTEM=MSYS&& "{bash}" -lc "{f["pacman"]}" && echo. && echo Termine : relance la verification dans E.N.O.S. && pause')
        return {"ok": True, "how": "console"}
    if f.get("winget") and shutil.which("winget"):
        _console(f'title E.N.O.S. - installation && winget install --id {f["winget"]} -e --accept-package-agreements --accept-source-agreements'
                 ' && echo. && echo Termine : relance la verification dans E.N.O.S. && pause')
        return {"ok": True, "how": "console"}
    (opener or webbrowser.open)(f["url"], 2)
    return {"ok": True, "how": "page", "url": f["url"]}
