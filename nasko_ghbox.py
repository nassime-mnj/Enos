"""ENTREPÔT GITHUB (profil CEO uniquement) : tout GitHub comme une box, sans taper une commande git.

  * EXPLORER   : tous vos dépôts (perso, collaborateur, organisations), dossiers et fichiers navigables comme dans un explorateur ;
                 aperçu des textes et des images, choix de la branche, téléchargement d'un fichier ou du ZIP complet.
  * ACTIVITÉ   : un fil unique de ce qui se passe (push, branches, pull requests, issues, releases, commentaires, étoiles…),
                 rédigé en français, avec un badge « nouveau » depuis votre dernière visite.
  * DÉTAIL     : pour un dépôt : branches, derniers commits, PR et issues ouvertes, releases, état des GitHub Actions.
  * MIROIR     : « SYNCHRONISER » copie chaque dépôt (branche par défaut) dans Stockage/GitHub/<propriétaire>/<dépôt>, comme une box ;
                 seuls les dépôts modifiés depuis la dernière synchro sont retéléchargés ; synchro automatique optionnelle (toutes les 30 min).

SÉCURITÉ
  * Lecture seule : aucune requête GitHub n'écrit quoi que ce soit (uniquement des GET). Rien n'est jamais poussé, supprimé ni modifié sur GitHub.
  * Le jeton (Personal Access Token) reste sur ce PC : chiffré par Windows (DPAPI, lié à votre session) dans data/ghbox_token.bin ;
    ailleurs, fichier lisible par vous seul. Il n'est JAMAIS renvoyé à l'interface (seul le nom du compte l'est).
    Sans jeton enregistré, le jeton de la CLI officielle `gh` est utilisé s'il existe (`gh auth token`).
  * Propriétaire / dépôt / branche / chemin sont validés avant d'être mis dans une URL (pas de `..`, pas de caractère de contrôle).
  * Miroir : extraction protégée (aucun chemin absolu, aucun `..`, pas de lien symbolique, plafonds de taille) puis remplacement atomique du dossier.
"""
from __future__ import annotations

import base64
import datetime as dt
import json
import logging
import os
import re
import shutil
import stat
import subprocess
import tempfile
import threading
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

from nasko_core import app_dir, data_dir, ssl_context

log = logging.getLogger("nasko.ghbox")

API = "https://api.github.com"
TIMEOUT = 20.0
UA = "ENOS-Entrepot-GitHub"
NOWIN = getattr(subprocess, "CREATE_NO_WINDOW", 0)

OWNER_RE = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})")
REPO_RE = re.compile(r"[A-Za-z0-9._-]{1,100}")
REF_RE = re.compile(r"[A-Za-z0-9._/@+-]{1,200}")
TOKEN_RE = re.compile(r"[A-Za-z0-9_]{20,255}")

MAX_PREVIEW = 512 * 1024              # aperçu texte
MAX_RAW = 60 * 1024 * 1024            # fichier téléchargé un par un
MAX_ZIP = 2 * 1024 ** 3               # archive d'un dépôt
MAX_UNZIPPED = 6 * 1024 ** 3          # garde-fou « bombe zip »
MAX_ENTRIES = 300_000
AUTO_EVERY = 30 * 60                  # synchro automatique : toutes les 30 min
CACHE_S = 20.0                        # même requête rejouée dans ce délai : réponse en mémoire (GitHub limite à 5000 requêtes / h)

IMG_EXT = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".bmp": "image/bmp",
           ".ico": "image/x-icon", ".svg": "image/svg+xml"}


class GhError(Exception):
    """Erreur affichable telle quelle (français)."""


# ============================================================================ chemins
def root_dir():
    return os.path.join(app_dir(), "Stockage", "GitHub")


def downloads_dir():
    return os.path.join(root_dir(), "_Téléchargements")


def _state_path():
    return os.path.join(data_dir(), "ghbox_state.json")


def _token_path():
    return os.path.join(data_dir(), "ghbox_token.bin")


# ============================================================================ état persistant (sans secret)
_lock = threading.RLock()


def _load_state():
    try:
        with open(_state_path(), encoding="utf-8") as f:
            d = json.load(f)
        if isinstance(d, dict):
            return d
    except (OSError, ValueError):
        pass
    return {}


def _save_state(d):
    p = _state_path()
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, indent=1, ensure_ascii=False)
    os.replace(tmp, p)


def _update_state(**kw):
    with _lock:
        d = _load_state()
        d.update(kw)
        _save_state(d)
        return d


# ============================================================================ jeton (chiffré DPAPI sous Windows)
def _dpapi(data: bytes, protect: bool) -> bytes:
    import ctypes
    from ctypes import wintypes

    class BLOB(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    buf = ctypes.create_string_buffer(data, len(data))
    src = BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    out = BLOB()
    crypt32, kernel32 = ctypes.windll.crypt32, ctypes.windll.kernel32
    fn = crypt32.CryptProtectData if protect else crypt32.CryptUnprotectData
    if not fn(ctypes.byref(src), None, None, None, None, 0x01, ctypes.byref(out)):   # 0x01 = CRYPTPROTECT_UI_FORBIDDEN
        raise OSError("DPAPI")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        kernel32.LocalFree(out.pbData)


def _write_token(tok: str):
    p = _token_path()
    os.makedirs(os.path.dirname(p), exist_ok=True)
    raw = tok.encode()
    if os.name == "nt":
        blob = b"DPAPI1" + _dpapi(raw, True)
    else:
        blob = b"PLAIN1" + raw
    fd = os.open(p + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(blob)
    os.replace(p + ".tmp", p)
    try:
        os.chmod(p, stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass


def _read_saved_token():
    try:
        with open(_token_path(), "rb") as f:
            blob = f.read()
    except OSError:
        return ""
    try:
        if blob.startswith(b"DPAPI1"):
            return _dpapi(blob[6:], False).decode()
        if blob.startswith(b"PLAIN1"):
            return blob[6:].decode()
    except (OSError, ValueError, AttributeError):
        log.warning("Entrepôt GitHub : jeton illisible (autre session Windows ?)")
    return ""


def _gh_cli_token():
    exe = shutil.which("gh")
    if not exe:
        return ""
    try:
        p = subprocess.run([exe, "auth", "token"], capture_output=True, text=True, timeout=8, creationflags=NOWIN)
    except (OSError, subprocess.SubprocessError):
        return ""
    t = (p.stdout or "").strip()
    return t if p.returncode == 0 and TOKEN_RE.fullmatch(t) else ""


def _token():
    """(jeton, source) ; source : 'enos' (enregistré ici) | 'gh' (CLI GitHub) | ''."""
    t = _read_saved_token()
    if t:
        return t, "enos"
    t = _gh_cli_token()
    return (t, "gh") if t else ("", "")


# ============================================================================ HTTP (GET uniquement, ETag + petit cache)
_cache = {}          # url -> (t, etag, data)
_rate = {"limit": 0, "remaining": 0, "reset": 0}


def _client(**kw):
    import httpx
    return httpx.Client(timeout=TIMEOUT, verify=ssl_context(), follow_redirects=True, **kw)


def _headers(tok, accept="application/vnd.github+json"):
    h = {"Accept": accept, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": UA}
    if tok:
        h["Authorization"] = "Bearer " + tok
    return h


def _note_rate(r):
    try:
        _rate.update(limit=int(r.headers.get("x-ratelimit-limit", 0)), remaining=int(r.headers.get("x-ratelimit-remaining", 0)),
                     reset=int(r.headers.get("x-ratelimit-reset", 0)))
    except ValueError:
        pass


def _err(r):
    try:
        msg = (r.json() or {}).get("message", "")
    except ValueError:
        msg = ""
    if r.status_code == 401:
        return GhError("Jeton GitHub refusé (expiré ou révoqué). Reconnectez l'Entrepôt avec un nouveau jeton.")
    if r.status_code in (403, 429) and r.headers.get("x-ratelimit-remaining") == "0":
        when = dt.datetime.fromtimestamp(_rate.get("reset") or time.time()).strftime("%H:%M")
        return GhError(f"Limite de requêtes GitHub atteinte : réessayez après {when}.")
    if r.status_code == 404:
        return GhError("Introuvable sur GitHub (supprimé, renommé, ou le jeton n'y a pas accès).")
    if r.status_code == 403:
        return GhError("Accès refusé par GitHub : le jeton n'a pas cette permission" + (f" ({msg})." if msg else "."))
    return GhError(f"GitHub a répondu {r.status_code}" + (f" : {msg}" if msg else "."))


def get(path, params=None, tok=None, cache=True):
    """GET JSON sur l'API GitHub. `path` commence par « / ». Requêtes conditionnelles (ETag) : un 304 ne consomme pas de quota."""
    tok = tok if tok is not None else _token()[0]
    if not tok:
        raise GhError("Entrepôt non connecté : ajoutez votre jeton GitHub.")
    url = API + path
    key = url + "?" + json.dumps(params or {}, sort_keys=True)
    hit = _cache.get(key)
    if cache and hit and time.time() - hit[0] < CACHE_S:
        return hit[2]
    h = _headers(tok)
    if hit and hit[1]:
        h["If-None-Match"] = hit[1]
    import httpx
    try:
        with _client() as c:
            r = c.get(url, params=params, headers=h)
    except httpx.HTTPError as e:
        raise GhError("GitHub injoignable : vérifiez la connexion Internet (" + e.__class__.__name__ + ").") from e
    _note_rate(r)
    if r.status_code == 304 and hit:
        _cache[key] = (time.time(), hit[1], hit[2])
        return hit[2]
    if r.status_code >= 400:
        raise _err(r)
    data = r.json()
    _cache[key] = (time.time(), r.headers.get("etag", ""), data)
    if len(_cache) > 600:
        for k in sorted(_cache, key=lambda k: _cache[k][0])[:200]:
            _cache.pop(k, None)
    return data


def _stream_to(path, dest, accept, limit, tok=None, params=None):
    """Télécharge `path` (API) vers le fichier `dest` en flux, sans dépasser `limit` octets. Retourne la taille."""
    tok = tok if tok is not None else _token()[0]
    if not tok:
        raise GhError("Entrepôt non connecté : ajoutez votre jeton GitHub.")
    import httpx
    n = 0
    try:
        with _client() as c, c.stream("GET", API + path, params=params, headers=_headers(tok, accept)) as r:
            _note_rate(r)
            if r.status_code >= 400:
                r.read()
                raise _err(r)
            with open(dest, "wb") as f:
                for chunk in r.iter_bytes(1 << 16):
                    n += len(chunk)
                    if n > limit:
                        raise GhError(f"Fichier trop volumineux (plus de {limit // (1024 * 1024)} Mo).")
                    f.write(chunk)
    except httpx.HTTPError as e:
        raise GhError("Téléchargement interrompu (" + e.__class__.__name__ + ").") from e
    return n


def raw_bytes(full, path, ref=""):
    """Contenu brut d'un fichier (<= MAX_RAW) : (octets, type MIME)."""
    o, r = split_full(full)
    p = clean_path(path)
    if not p:
        raise GhError("Chemin de fichier manquant.")
    fd, tmp = tempfile.mkstemp(prefix="ghbox_")
    os.close(fd)
    try:
        _stream_to(f"/repos/{o}/{r}/contents/{quote(p)}", tmp, "application/vnd.github.raw", MAX_RAW, params=_ref(ref))
        with open(tmp, "rb") as f:
            data = f.read()
    finally:
        _rm(tmp)
    return data, IMG_EXT.get(os.path.splitext(p)[1].lower(), "application/octet-stream")


# ============================================================================ validation
def split_full(full):
    full = (full or "").strip()
    if full.count("/") != 1:
        raise GhError("Dépôt invalide (attendu : propriétaire/dépôt).")
    o, r = full.split("/")
    if not OWNER_RE.fullmatch(o) or not REPO_RE.fullmatch(r) or r in (".", ".."):
        raise GhError("Nom de dépôt invalide.")
    return o, r


def clean_path(path):
    p = (path or "").replace("\\", "/").strip("/")
    if not p:
        return ""
    parts = p.split("/")
    for s in parts:
        if s in ("", ".", "..") or any(ord(ch) < 32 or ch in '<>:"|?*' for ch in s) or len(s) > 255:
            raise GhError("Chemin invalide.")
    if len(p) > 1000:
        raise GhError("Chemin trop long.")
    return p


def clean_ref(ref):
    ref = (ref or "").strip()
    if not ref:
        return ""
    if not REF_RE.fullmatch(ref) or ".." in ref or ref.startswith(("/", "-")) or ref.endswith("/"):
        raise GhError("Nom de branche invalide.")
    return ref


def _ref(ref):
    ref = clean_ref(ref)
    return {"ref": ref} if ref else None


def _safe_name(s):
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", s).strip(" .")
    return s or "_"


def _rm(p):
    try:
        os.remove(p)
    except OSError:
        pass


# ============================================================================ connexion
def status():
    tok, src = _token()
    st = _load_state()
    out = {"connected": False, "source": src, "login": "", "name": "", "avatar": "", "root": root_dir(), "auto_sync": bool(st.get("auto_sync")),
           "last_sync": st.get("last_sync", 0), "rate": dict(_rate), "sync": job()}
    if not tok:
        return out
    try:
        me = get("/user", tok=tok)
    except GhError as e:
        out["error"] = str(e)
        return out
    out.update(connected=True, login=me.get("login", ""), name=me.get("name") or "", avatar=me.get("avatar_url", ""), rate=dict(_rate))
    if st.get("login") != out["login"]:
        _update_state(login=out["login"])
    return out


def connect(token):
    token = (token or "").strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    if not TOKEN_RE.fullmatch(token):
        raise GhError("Ce n'est pas un jeton GitHub valide (il commence en général par « ghp_ » ou « github_pat_ »).")
    me = get("/user", tok=token, cache=False)
    _write_token(token)
    _cache.clear()
    _update_state(login=me.get("login", ""))
    return status()


def disconnect():
    _rm(_token_path())
    _cache.clear()
    _update_state(login="")
    return {"ok": True}


# ============================================================================ dépôts
def _repo_card(x):
    return {"full": x.get("full_name", ""), "name": x.get("name", ""), "owner": (x.get("owner") or {}).get("login", ""), "private": bool(x.get("private")),
            "desc": x.get("description") or "", "branch": x.get("default_branch") or "main", "pushed": x.get("pushed_at") or "", "updated": x.get("updated_at") or "",
            "size_kb": int(x.get("size") or 0), "lang": x.get("language") or "", "stars": int(x.get("stargazers_count") or 0),
            "issues": int(x.get("open_issues_count") or 0), "url": x.get("html_url", ""), "archived": bool(x.get("archived")), "fork": bool(x.get("fork"))}


def repos():
    out, seen = [], set()
    for page in range(1, 11):
        chunk = get("/user/repos", {"per_page": 100, "page": page, "sort": "pushed", "affiliation": "owner,collaborator,organization_member"})
        for x in chunk:
            c = _repo_card(x)
            if c["full"] and c["full"] not in seen:
                seen.add(c["full"])
                out.append(c)
        if len(chunk) < 100:
            break
    synced = _load_state().get("synced", {})
    for c in out:
        s = synced.get(c["full"])
        c["mirror"] = "a_jour" if s and s.get("pushed") == c["pushed"] else ("ancien" if s else "")
    out.sort(key=lambda c: c["pushed"], reverse=True)
    return out


def tree(full, path="", ref=""):
    """Contenu d'un dossier : dossiers d'abord, puis fichiers (ordre alphabétique)."""
    o, r = split_full(full)
    p = clean_path(path)
    data = get(f"/repos/{o}/{r}/contents/{quote(p)}" if p else f"/repos/{o}/{r}/contents", _ref(ref))
    if isinstance(data, dict):
        raise GhError("Ce chemin est un fichier, pas un dossier.")
    items = [{"name": x.get("name", ""), "path": x.get("path", ""), "type": {"dir": "dir", "file": "file", "symlink": "link", "submodule": "sub"}.get(x.get("type"), "file"),
              "size": int(x.get("size") or 0)} for x in data]
    items.sort(key=lambda x: (x["type"] != "dir", x["name"].lower()))
    return {"full": full, "path": p, "ref": clean_ref(ref), "items": items}


def _looks_binary(b):
    return b"\x00" in b[:8000]


def file_info(full, path, ref=""):
    """Métadonnées + aperçu : texte (<= 512 Ko), image (chargée à part), ou binaire (téléchargement seulement)."""
    o, r = split_full(full)
    p = clean_path(path)
    if not p:
        raise GhError("Chemin de fichier manquant.")
    meta = get(f"/repos/{o}/{r}/contents/{quote(p)}", _ref(ref))
    if isinstance(meta, list):
        raise GhError("Ce chemin est un dossier.")
    size = int(meta.get("size") or 0)
    ext = os.path.splitext(p)[1].lower()
    out = {"full": full, "path": p, "name": meta.get("name", ""), "size": size, "url": meta.get("html_url", ""), "sha": meta.get("sha", ""), "kind": "binary", "text": ""}
    if ext in IMG_EXT and size <= MAX_RAW:
        out["kind"] = "image"
        return out
    if size > MAX_PREVIEW:
        out["kind"] = "big"
        return out
    content = meta.get("content")
    if content and meta.get("encoding") == "base64":
        b = base64.b64decode(content)
    else:
        b, _ = raw_bytes(full, p, ref)
    if not _looks_binary(b):
        out["kind"], out["text"] = "text", b.decode("utf-8", "replace")
    return out


def save_file(full, path, ref=""):
    """Enregistre un fichier dans Stockage/GitHub/_Téléchargements/<dépôt>/<chemin>."""
    o, r = split_full(full)
    p = clean_path(path)
    data, _ = raw_bytes(full, p, ref)
    dest = os.path.join(downloads_dir(), _safe_name(f"{o}-{r}"), *[_safe_name(s) for s in p.split("/")])
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "wb") as f:
        f.write(data)
    return {"ok": True, "dest": dest, "size": len(data)}


def save_zip(full, ref=""):
    """Archive ZIP du dépôt (branche choisie) dans Stockage/GitHub/_Téléchargements."""
    o, r = split_full(full)
    ref = clean_ref(ref)
    os.makedirs(downloads_dir(), exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M")
    dest = os.path.join(downloads_dir(), _safe_name(f"{o}-{r}" + (f"-{ref.replace('/', '_')}" if ref else "") + f"-{stamp}.zip"))
    try:
        n = _stream_to(f"/repos/{o}/{r}/zipball" + (f"/{quote(ref)}" if ref else ""), dest + ".part", "application/vnd.github+json", MAX_ZIP)
        os.replace(dest + ".part", dest)
    finally:
        _rm(dest + ".part")
    return {"ok": True, "dest": dest, "size": n}


def _safe(fn, default):
    try:
        return fn()
    except GhError as e:
        log.info("Entrepôt GitHub : %s", e)
        return default


def detail(full):
    """Vue d'ensemble d'un dépôt (requêtes en parallèle ; une section en erreur n'empêche pas les autres)."""
    o, r = split_full(full)
    b = f"/repos/{o}/{r}"
    jobs = {
        "info": lambda: _repo_card(get(b)),
        "branches": lambda: [{"name": x.get("name", ""), "protected": bool(x.get("protected"))} for x in get(b + "/branches", {"per_page": 100})],
        "commits": lambda: [{"sha": x.get("sha", "")[:7], "msg": ((x.get("commit") or {}).get("message") or "").split("\n")[0][:200],
                             "author": ((x.get("author") or {}).get("login")) or ((x.get("commit") or {}).get("author") or {}).get("name", ""),
                             "at": ((x.get("commit") or {}).get("author") or {}).get("date", ""), "url": x.get("html_url", "")} for x in get(b + "/commits", {"per_page": 20})],
        "pulls": lambda: [{"n": x.get("number"), "title": x.get("title", ""), "user": (x.get("user") or {}).get("login", ""), "at": x.get("updated_at", ""),
                           "draft": bool(x.get("draft")), "url": x.get("html_url", ""), "head": (x.get("head") or {}).get("ref", "")} for x in get(b + "/pulls", {"state": "open", "per_page": 20})],
        "issues": lambda: [{"n": x.get("number"), "title": x.get("title", ""), "user": (x.get("user") or {}).get("login", ""), "at": x.get("updated_at", ""),
                            "comments": x.get("comments", 0), "url": x.get("html_url", "")}
                           for x in get(b + "/issues", {"state": "open", "per_page": 30}) if "pull_request" not in x][:20],
        "releases": lambda: [{"tag": x.get("tag_name", ""), "name": x.get("name") or x.get("tag_name", ""), "at": x.get("published_at") or x.get("created_at", ""),
                              "pre": bool(x.get("prerelease")), "url": x.get("html_url", ""),
                              "assets": [{"name": a.get("name", ""), "size": a.get("size", 0), "dl": a.get("download_count", 0)} for a in x.get("assets") or []]}
                             for x in get(b + "/releases", {"per_page": 10})],
        "runs": lambda: [{"name": x.get("name") or x.get("display_title", ""), "title": x.get("display_title", ""), "branch": x.get("head_branch", ""),
                          "status": x.get("status", ""), "result": x.get("conclusion") or "", "at": x.get("updated_at", ""), "url": x.get("html_url", "")}
                         for x in (get(b + "/actions/runs", {"per_page": 10}) or {}).get("workflow_runs", [])],
    }
    defaults = {"info": None, "branches": [], "commits": [], "pulls": [], "issues": [], "releases": [], "runs": []}
    with ThreadPoolExecutor(max_workers=7) as ex:
        futs = {k: ex.submit(_safe, fn, defaults[k]) for k, fn in jobs.items()}
        out = {k: f.result() for k, f in futs.items()}
    if out["info"] is None:
        out["info"] = _repo_card(get(b))                       # l'essentiel : on laisse remonter l'erreur
    s = _load_state().get("synced", {}).get(full)
    out["mirror"] = {"path": mirror_path(full), "exists": os.path.isdir(mirror_path(full)), "at": (s or {}).get("at", 0), "pushed": (s or {}).get("pushed", "")}
    return out


# ============================================================================ fil d'activité
def _short(s, n=140):
    s = (s or "").split("\n")[0].strip()
    return s if len(s) <= n else s[:n - 1] + "…"


def describe(ev):
    """Événement GitHub -> carte en français {id, type, icon, actor, repo, text, detail, url, at} ; None si sans intérêt."""
    t, p = ev.get("type", ""), ev.get("payload") or {}
    actor = (ev.get("actor") or {}).get("display_login") or (ev.get("actor") or {}).get("login", "")
    repo = (ev.get("repo") or {}).get("name", "")
    url, icon, text, detail = f"https://github.com/{repo}", "•", "", ""
    if t == "PushEvent":
        br = (p.get("ref") or "").replace("refs/heads/", "")
        commits = p.get("commits") or []
        n = p.get("distinct_size") or p.get("size") or len(commits)
        icon = "⬆"
        text = f"a poussé {n} commit{'s' if n != 1 else ''} sur « {br} »" if n else f"a poussé sur « {br} »"
        detail = " · ".join(_short(c.get("message"), 80) for c in commits[-3:][::-1])
        if p.get("head"):
            url = f"https://github.com/{repo}/commit/{p['head']}"
    elif t == "CreateEvent":
        kind = {"branch": "la branche", "tag": "le tag", "repository": "le dépôt"}.get(p.get("ref_type"), p.get("ref_type", ""))
        icon, text = "✚", f"a créé {kind}" + (f" « {p.get('ref')} »" if p.get("ref") else "")
    elif t == "DeleteEvent":
        kind = {"branch": "la branche", "tag": "le tag"}.get(p.get("ref_type"), p.get("ref_type", ""))
        icon, text = "✖", f"a supprimé {kind} « {p.get('ref', '')} »"
    elif t == "PullRequestEvent":
        pr = p.get("pull_request") or {}
        act = p.get("action", "")
        if act == "closed" and pr.get("merged"):
            act_fr, icon = "a fusionné", "⇄"
        else:
            act_fr = {"opened": "a ouvert", "closed": "a fermé", "reopened": "a rouvert", "ready_for_review": "a marqué prête", "synchronize": "a mis à jour"}.get(act, act)
            icon = "⇅"
        text, detail, url = f"{act_fr} la PR #{pr.get('number', p.get('number', ''))}", _short(pr.get("title")), pr.get("html_url") or url
    elif t == "PullRequestReviewEvent":
        pr, rv = p.get("pull_request") or {}, p.get("review") or {}
        st = {"approved": "a approuvé", "changes_requested": "a demandé des changements sur", "commented": "a commenté la revue de"}.get(rv.get("state", ""), "a relu")
        icon, text, detail, url = "✔", f"{st} la PR #{pr.get('number', '')}", _short(pr.get("title")), rv.get("html_url") or pr.get("html_url") or url
    elif t == "PullRequestReviewCommentEvent":
        pr, cm = p.get("pull_request") or {}, p.get("comment") or {}
        icon, text, detail, url = "💬", f"a commenté le code de la PR #{pr.get('number', '')}", _short(cm.get("body")), cm.get("html_url") or url
    elif t == "IssuesEvent":
        iss = p.get("issue") or {}
        act = {"opened": "a ouvert", "closed": "a fermé", "reopened": "a rouvert", "assigned": "a assigné", "labeled": "a étiqueté"}.get(p.get("action", ""), p.get("action", ""))
        icon, text, detail, url = "◉", f"{act} l'issue #{iss.get('number', '')}", _short(iss.get("title")), iss.get("html_url") or url
    elif t == "IssueCommentEvent":
        iss, cm = p.get("issue") or {}, p.get("comment") or {}
        what = "la PR" if iss.get("pull_request") else "l'issue"
        icon, text, detail, url = "💬", f"a commenté {what} #{iss.get('number', '')}", _short(cm.get("body")), cm.get("html_url") or url
    elif t == "ReleaseEvent":
        rl = p.get("release") or {}
        icon, text, detail, url = "🚀", f"a publié la version « {rl.get('tag_name', '')} »", _short(rl.get("name")), rl.get("html_url") or url
    elif t == "ForkEvent":
        icon, text, url = "⑂", f"a forké vers {(p.get('forkee') or {}).get('full_name', '')}", (p.get("forkee") or {}).get("html_url") or url
    elif t == "WatchEvent":
        icon, text = "★", "a mis une étoile"
    elif t == "PublicEvent":
        icon, text = "🌐", "a rendu le dépôt public"
    elif t == "MemberEvent":
        icon, text = "👤", f"a ajouté {(p.get('member') or {}).get('login', '')} comme collaborateur"
    elif t == "CommitCommentEvent":
        cm = p.get("comment") or {}
        icon, text, detail, url = "💬", "a commenté un commit", _short(cm.get("body")), cm.get("html_url") or url
    elif t == "GollumEvent":
        icon, text = "📖", "a modifié le wiki"
    else:
        return None
    return {"id": str(ev.get("id", "")), "type": t, "icon": icon, "actor": actor, "repo": repo, "text": text, "detail": detail, "url": url, "at": ev.get("created_at", "")}


_last = {"top": ""}            # événement le plus récent déjà reçu (horloge de GitHub)


def feed(limit=150):
    """Fil d'activité : vos propres actions + ce qui arrive sur vos dépôts les plus actifs (dédupliqué, du plus récent au plus ancien)."""
    st = _load_state()
    login = st.get("login") or (get("/user") or {}).get("login", "")
    sources = [f"/users/{login}/events"]
    try:
        top = repos()[:12]
    except GhError:
        top = []
    sources += [f"/repos/{c['full']}/events" for c in top]
    with ThreadPoolExecutor(max_workers=6) as ex:
        lists = list(ex.map(lambda s: _safe(lambda: get(s, {"per_page": 60}), []), sources))
    seen, out = set(), []
    for lst in lists:
        for ev in lst or []:
            if not isinstance(ev, dict) or ev.get("id") in seen:
                continue
            seen.add(ev.get("id"))
            c = describe(ev)
            if c:
                out.append(c)
    out.sort(key=lambda c: c["at"], reverse=True)
    out = out[:limit]
    if out:
        _last["top"] = max(_last["top"], out[0]["at"])
    seen_at = st.get("seen_at", "")
    for c in out:
        c["new"] = bool(seen_at) and c["at"] > seen_at
    return {"events": out, "seen_at": seen_at}


def badge():
    st = _load_state()
    if not _token()[0]:
        return {"new": 0}
    try:
        ev = feed(80)["events"]
    except GhError:
        return {"new": 0}
    seen_at = st.get("seen_at", "")
    return {"new": sum(1 for c in ev if seen_at and c["at"] > seen_at) if seen_at else 0}


def mark_seen():
    now = max(dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), _last["top"])   # horloge du PC en retard sur GitHub : rien ne reste « nouveau »
    _update_state(seen_at=now)
    return {"ok": True, "seen_at": now}


# ============================================================================ miroir local (« box »)
def mirror_path(full):
    o, r = split_full(full)
    return os.path.join(root_dir(), _safe_name(o), _safe_name(r))


def safe_extract(zip_path, dest):
    """Extrait l'archive GitHub (dossier racine « owner-repo-sha/ » retiré) dans `dest` (qui ne doit pas exister). Retourne le nombre de fichiers."""
    os.makedirs(dest)
    base = os.path.realpath(dest)
    n, total = 0, 0
    with zipfile.ZipFile(zip_path) as z:
        infos = z.infolist()
        if len(infos) > MAX_ENTRIES:
            raise GhError("Archive trop grande (trop de fichiers).")
        for i in infos:
            name = i.filename.replace("\\", "/")
            parts = name.split("/")[1:]                         # retire « owner-repo-sha/ »
            if not parts or not "/".join(parts).strip("/"):
                continue
            mode = (i.external_attr >> 16) & 0o170000
            if mode == 0o120000:                                # lien symbolique : ignoré
                continue
            if any(s in ("..", ".") for s in parts if s) or name.startswith("/") or re.match(r"^[A-Za-z]:", parts[0] or ""):
                continue
            safe_parts = [_safe_name(s) for s in parts if s]
            target = os.path.realpath(os.path.join(base, *safe_parts))
            if not (target == base or target.startswith(base + os.sep)):
                continue
            if name.endswith("/"):
                os.makedirs(target, exist_ok=True)
                continue
            total += i.file_size
            if total > MAX_UNZIPPED:
                raise GhError("Archive trop volumineuse une fois décompressée.")
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with z.open(i) as src, open(target, "wb") as out:
                shutil.copyfileobj(src, out, 1 << 16)
            n += 1
    return n


def _swap(new_dir, final):
    """Remplace `final` par `new_dir` (l'ancien est supprimé seulement une fois le nouveau en place)."""
    old = final + ".ancien"
    if os.path.exists(old):
        shutil.rmtree(old, ignore_errors=True)
    if os.path.exists(final):
        os.replace(final, old)
    try:
        os.replace(new_dir, final)
    except OSError:
        if os.path.exists(old) and not os.path.exists(final):
            os.replace(old, final)                              # rien n'est perdu
        raise
    shutil.rmtree(old, ignore_errors=True)


def mirror_repo(card, force=False):
    """Met à jour le miroir d'un dépôt (branche par défaut). Retourne 'a_jour' | 'synchro' ; lève GhError."""
    full = card["full"]
    st = _load_state().get("synced", {}).get(full)
    final = mirror_path(full)
    if not force and st and st.get("pushed") == card.get("pushed") and os.path.isdir(final):
        return "a_jour"
    if card.get("size_kb", 0) * 1024 > MAX_ZIP:
        raise GhError("dépôt trop volumineux pour la synchro (> 2 Go)")
    o, r = split_full(full)
    parent = os.path.dirname(final)
    os.makedirs(parent, exist_ok=True)
    fd, tmpzip = tempfile.mkstemp(prefix=".ghbox_", suffix=".zip", dir=parent)
    os.close(fd)
    tmpdir = os.path.join(parent, f".{_safe_name(r)}.nouveau")
    try:
        _stream_to(f"/repos/{o}/{r}/zipball/{quote(card.get('branch') or '')}" if card.get("branch") else f"/repos/{o}/{r}/zipball",
                   tmpzip, "application/vnd.github+json", MAX_ZIP)
        if os.path.exists(tmpdir):
            shutil.rmtree(tmpdir, ignore_errors=True)
        safe_extract(tmpzip, tmpdir)
        _swap(tmpdir, final)
    except zipfile.BadZipFile as e:
        raise GhError("archive reçue illisible") from e
    finally:
        _rm(tmpzip)
        if os.path.exists(tmpdir):
            shutil.rmtree(tmpdir, ignore_errors=True)
    with _lock:
        d = _load_state()
        d.setdefault("synced", {})[full] = {"pushed": card.get("pushed", ""), "at": time.time(), "branch": card.get("branch", "")}
        _save_state(d)
    return "synchro"


JOB = {"running": False, "done": 0, "total": 0, "current": "", "updated": 0, "same": 0, "errors": [], "started": 0, "ended": 0}


def job():
    return dict(JOB, errors=list(JOB["errors"]))


def _run_sync(only=None, force=False):
    try:
        cards = repos()
        if only:
            cards = [c for c in cards if c["full"] in only]
        cards = [c for c in cards if not c["archived"] or only]
        JOB.update(total=len(cards))
        for c in cards:
            JOB["current"] = c["full"]
            try:
                res = mirror_repo(c, force=force)
                JOB["updated" if res == "synchro" else "same"] += 1
            except (GhError, OSError) as e:
                JOB["errors"].append(f"{c['full']} : {e}")
            JOB["done"] += 1
        _update_state(last_sync=time.time())
    except GhError as e:
        JOB["errors"].append(str(e))
    finally:
        JOB.update(running=False, current="", ended=time.time())


def start_sync(only=None, force=False):
    with _lock:
        if JOB["running"]:
            return job()
        if not _token()[0]:
            raise GhError("Entrepôt non connecté : ajoutez votre jeton GitHub.")
        if only:
            for f in only:
                split_full(f)
        JOB.update(running=True, done=0, total=0, current="", updated=0, same=0, errors=[], started=time.time(), ended=0)
    threading.Thread(target=_run_sync, args=(list(only or []), force), daemon=True, name="ghbox-sync").start()
    return job()


def set_auto(on):
    _update_state(auto_sync=bool(on))
    if on:
        ensure_auto()
    return {"auto_sync": bool(on)}


_auto = {"thread": None}


def _auto_loop():
    while True:
        st = _load_state()
        if not st.get("auto_sync"):
            _auto["thread"] = None
            return
        if time.time() - float(st.get("last_sync") or 0) >= AUTO_EVERY and not JOB["running"] and _token()[0]:
            try:
                start_sync()
            except GhError as e:
                log.info("Entrepôt GitHub (synchro auto) : %s", e)
        time.sleep(60)


def ensure_auto():
    """Démarre la boucle de synchro automatique si l'option est cochée (appelé au démarrage d'E.N.O.S.)."""
    if _load_state().get("auto_sync") and not (_auto["thread"] and _auto["thread"].is_alive()):
        _auto["thread"] = threading.Thread(target=_auto_loop, daemon=True, name="ghbox-auto")
        _auto["thread"].start()


def open_folder(full=""):
    p = mirror_path(full) if full else root_dir()
    if not os.path.isdir(p):
        p = root_dir()
    os.makedirs(p, exist_ok=True)
    if os.name == "nt":
        os.startfile(p)                                         # noqa: S606 — dossier local d'E.N.O.S., chemin construit ici
    return {"ok": True, "path": p}
