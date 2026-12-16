"""Données scolaires EPITA : emploi du temps ZEUS (export .ics) et échéances MOODLE (export calendrier .ics ou API web service).

Aucun identifiant de compte n'est stocké : seulement les liens d'export que Zeus / Moodle génèrent eux-mêmes (jeton intégré au lien),
rangés dans nasko_config.json comme les autres clés d'API. Les routes ne renvoient JAMAIS ces liens, seulement un état « configuré ».
Dernier résultat gardé en cache disque (data/epita_cache.json) : l'agenda reste lisible hors ligne.

Pas de dépendance ajoutée : l'analyseur iCalendar ci-dessous couvre les export Zeus/Moodle (VEVENT simples, repliement de lignes,
UTC / TZID / dates flottantes). Les règles RRULE ne sont pas développées (aucun des deux services n'en émet).
"""
import json
import logging
import os
import re
import time
from datetime import date, datetime, timedelta, timezone

import httpx

import nasko_core

log = logging.getLogger("nasko.epita")

TTL = 600                                   # secondes avant de re-télécharger un .ics
_mem = {}                                   # source -> {"t": epoch, "items": [...], "error": str|None}
_CACHE_FILE = "epita_cache.json"


# ------------------------------------------------------------------ fuseau Europe/Paris sans base tzdata (absente de ce PC)
def _last_sunday(year, month):
    d = date(year, month, 31 if month in (3, 10) else 30)
    while d.weekday() != 6:
        d -= timedelta(days=1)
    return d


def paris_offset(utc_dt):
    """+1 h l'hiver, +2 h l'été (du dernier dimanche de mars 01:00 UTC au dernier dimanche d'octobre 01:00 UTC)."""
    y = utc_dt.year
    start = datetime.combine(_last_sunday(y, 3), datetime.min.time(), timezone.utc) + timedelta(hours=1)
    end = datetime.combine(_last_sunday(y, 10), datetime.min.time(), timezone.utc) + timedelta(hours=1)
    return timedelta(hours=2) if start <= utc_dt < end else timedelta(hours=1)


def paris_to_utc(naive):
    guess = naive.replace(tzinfo=timezone.utc) - timedelta(hours=1)
    return (naive - paris_offset(guess)).replace(tzinfo=timezone.utc)


def to_paris(utc_dt):
    return (utc_dt + paris_offset(utc_dt)).replace(tzinfo=None)


# ------------------------------------------------------------------ analyseur iCalendar
def _unfold(text):
    return re.sub(r"\r?\n[ \t]", "", text).splitlines()


def _unescape(v):
    return v.replace("\\n", "\n").replace("\\N", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")


def _parse_dt(value, params):
    """-> (datetime heure de Paris sans fuseau, journée_entière). Renvoie (None, False) si illisible."""
    value = value.strip()
    try:
        if params.get("VALUE") == "DATE" or re.fullmatch(r"\d{8}", value):
            return datetime.strptime(value[:8], "%Y%m%d"), True
        if value.endswith("Z"):
            return to_paris(datetime.strptime(value, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)), False
        naive = datetime.strptime(value, "%Y%m%dT%H%M%S")
        tzid = params.get("TZID", "")
        if tzid in ("UTC", "GMT", "Etc/UTC"):
            return to_paris(naive.replace(tzinfo=timezone.utc)), False
        return naive, False                                           # Europe/Paris ou flottante : déjà l'heure murale
    except ValueError:
        return None, False


def parse_ics(text):
    """Texte .ics -> liste d'événements triés : {uid, title, start, end, all_day, location, description, kind}."""
    events, cur = [], None
    for line in _unfold(text):
        if line == "BEGIN:VEVENT":
            cur = {}
        elif line == "END:VEVENT":
            if cur is not None and "DTSTART" in cur:
                events.append(cur)
            cur = None
        elif cur is not None and ":" in line:
            head, _, val = line.partition(":")
            name, *plist = head.split(";")
            params = dict(p.split("=", 1) for p in plist if "=" in p)
            cur[name.upper()] = (val, params)
    out = []
    for ev in events:
        start, all_day = _parse_dt(*ev["DTSTART"])
        if not start:
            continue
        end = _parse_dt(*ev["DTEND"])[0] if "DTEND" in ev else None
        if end is None:
            end = start + (timedelta(days=1) if all_day else timedelta(hours=1))
        title = _unescape(ev.get("SUMMARY", ("", {}))[0]).strip() or "(sans titre)"
        desc = _unescape(ev.get("DESCRIPTION", ("", {}))[0]).strip()
        out.append({
            "uid": ev.get("UID", ("", {}))[0] or f"{title}@{start.isoformat()}",
            "title": title, "start": start.isoformat(timespec="minutes"), "end": end.isoformat(timespec="minutes"),
            "all_day": all_day, "location": _unescape(ev.get("LOCATION", ("", {}))[0]).strip(),
            "description": desc[:600], "kind": classify(title, desc),
            "category": _unescape(ev.get("CATEGORIES", ("", {}))[0]).strip()[:80]})
    out.sort(key=lambda e: e["start"])
    return out


_OPENS = re.compile(r"\b(s[’']ouvre|opens)\s*$", re.I)


def moodle_shape(items):
    """Calendrier Moodle : la matière (CATEGORIES « 2627_I_INF_FISE_S05_CN_CPXA » -> « CPXA ») sert de lieu, et une activité qui
    « s'ouvre » n'est PAS un rendu (marquée `opens` : affichée, jamais annoncée comme une échéance)."""
    for e in items:
        cat = e.get("category", "")
        if cat and not e.get("location"):
            e["location"] = cat.rsplit("_", 1)[-1] if re.fullmatch(r"[\w-]+", cat) else cat
        if _OPENS.search(e["title"]):
            e["opens"] = True
    return items


_EXAM = re.compile(r"\b(contr[oô]le|partiel|examen|exam|soutenance|DS|QCM|TP not[ée]|évaluation|evaluation|rattrapage)\b", re.I)
_DUE = re.compile(r"(rendu|d[ée]p[oô]t|due|deadline|remise|[ée]ch[ée]ance|auto-?[ée]valuation|ferme|closes|devoir)", re.I)


def classify(title, desc=""):
    """exam | deadline | class : sert au code couleur et à l'IA proactive."""
    if _EXAM.search(title):
        return "exam"
    if _DUE.search(title) or _DUE.search(desc[:200]):
        return "deadline"
    return "class"


# ------------------------------------------------------------------ téléchargement asynchrone + cache
def _cache_path():
    import nasko_roles
    return os.path.join(nasko_core.data_dir(), nasko_roles.data_name(_CACHE_FILE))


def _load_disk():
    try:
        with open(_cache_path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _save_disk(source, items):
    data = _load_disk()
    data[source] = {"t": time.time(), "items": items}
    try:
        with open(_cache_path(), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
    except OSError as e:
        log.warning("cache %s non écrit : %s", source, e)


def _check_url(url):
    if not re.match(r"https://[^\s]+$", url or ""):
        raise ValueError("le lien doit commencer par https://")
    return url


async def _download(url):
    async with httpx.AsyncClient(timeout=20, follow_redirects=True, verify=nasko_core.ssl_context()) as c:
        r = await c.get(_check_url(url), headers={"User-Agent": "ENOS/3 (agenda)"})
        r.raise_for_status()
        if "BEGIN:VCALENDAR" not in r.text[:500]:
            raise ValueError("le lien n'a pas renvoyé un fichier .ics (jeton expiré ?)")
        return r.text


def moodle_ws_items(events):
    """Événements de « core_calendar_get_action_events_by_timesort » -> éléments d'agenda. Cette fonction ne renvoie QUE ce qui reste
    à faire (une activité rendue disparaît de la liste) : rien n'est donc marqué « fait » ici. `actionable` faux = pas encore ouverte."""
    items = []
    for e in events:
        st = to_paris(datetime.fromtimestamp(e.get("timesort") or e.get("timestart") or 0, timezone.utc))
        course, action = e.get("course") or {}, e.get("action") or {}
        short = str(course.get("shortname") or "")
        notes = str(course.get("fullname") or "") + ("" if action.get("actionable", True) else " · pas encore ouvert")
        items.append({"uid": f"{e['id']}@moodle", "title": str(e.get("name") or "Échéance"), "start": st.isoformat(timespec="minutes"),
                      "end": st.isoformat(timespec="minutes"), "all_day": False,
                      "location": short.rsplit("_", 1)[-1] if re.fullmatch(r"[\w-]+", short) else (short or str(course.get("fullname") or "")),
                      "description": notes.strip(" ·")[:600], "kind": "deadline", "url": str(action.get("url") or e.get("url") or ""), "done": False})
    items.sort(key=lambda x: x["start"])
    return items


async def _moodle_ws(base, token):
    """API web service Moodle : ce qui reste à faire (devoirs, quiz…), des 14 derniers jours (en retard) aux 120 prochains."""
    base = _check_url(base.rstrip("/") + "/webservice/rest/server.php")
    common = {"wstoken": token, "moodlewsrestformat": "json"}
    now = int(time.time())
    async with httpx.AsyncClient(timeout=20, follow_redirects=True, verify=nasko_core.ssl_context()) as c:
        async def call(fn, **kw):
            r = await c.post(base, data={**common, "wsfunction": fn, **kw})
            r.raise_for_status()
            j = r.json()
            if isinstance(j, dict) and j.get("exception"):
                raise ValueError(j.get("message") or j["exception"])
            return j
        ev = await call("core_calendar_get_action_events_by_timesort", timesortfrom=now - 14 * 86400, timesortto=now + 120 * 86400, limitnum=50)
        return moodle_ws_items(ev.get("events", []))


# ------------------------------------------------------------------ connexion Moodle « en un clic » (même mécanisme que l'application mobile Moodle)
# E.N.O.S. ouvre la page de connexion de l'école dans le navigateur ; une fois connecté (SSO), Moodle renvoie un jeton personnel vers
# « enos-action://token=… » (protocole déjà enregistré pour les notifications). Aucun mot de passe ne passe par E.N.O.S. ; le jeton est
# vérifié (empreinte du site + numéro de passage tiré au hasard, valable 10 minutes) puis rangé dans la configuration du profil.
MOODLE_DEFAULT = "https://moodle.epita.fr"
LINK_TTL = 600
_LINK_FILE = "moodle_link.json"
_CALLBACK = re.compile(r"enos-action://token=([A-Za-z0-9+/=_%-]{20,600})/?")


def _link_path():
    import nasko_roles
    return os.path.join(nasko_core.data_dir(), nasko_roles.data_name(_LINK_FILE))


def moodle_link_start(base=""):
    """Prépare la connexion et retourne l'adresse à ouvrir dans le navigateur."""
    import secrets
    base = _check_url((base or MOODLE_DEFAULT).strip().rstrip("/"))
    passport = secrets.token_hex(12)
    with open(_link_path(), "w", encoding="utf-8") as f:
        json.dump({"passport": passport, "base": base, "t": time.time()}, f)
    return f"{base}/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport={passport}&urlscheme=enos-action"


def is_moodle_callback(u):
    return str(u or "").strip().strip('"').startswith("enos-action://token=")


def moodle_link_finish(u, now=None):
    """Retour de Moodle. Retourne {"ok", "message"} ; n'enregistre le jeton que si la demande vient bien d'E.N.O.S. (empreinte) et date de moins de 10 min."""
    import base64
    import hashlib
    import hmac
    from urllib.parse import unquote
    bad = {"ok": False, "message": "Connexion à Moodle refusée : réponse inattendue. Relance « CONNECTER MON MOODLE »."}
    m = _CALLBACK.fullmatch(str(u or "").strip().strip('"'))
    if not m:
        return bad
    try:
        with open(_link_path(), encoding="utf-8") as f:
            pend = json.load(f)
        raw = unquote(m.group(1))
        parts = base64.b64decode(raw + "=" * (-len(raw) % 4)).decode("ascii").split(":::")
    except (OSError, ValueError):
        return bad
    try:
        os.remove(_link_path())                                       # une demande ne sert qu'une fois
    except OSError:
        pass
    if (now or time.time()) - float(pend.get("t") or 0) > LINK_TTL:
        return {"ok": False, "message": "Connexion à Moodle expirée (10 minutes). Relance « CONNECTER MON MOODLE »."}
    want = hashlib.md5((str(pend.get("base", "")) + str(pend.get("passport", ""))).encode()).hexdigest()
    if len(parts) < 2 or not hmac.compare_digest(parts[0], want) or not re.fullmatch(r"[A-Za-z0-9]{16,128}", parts[1]):
        return bad
    nasko_core.update_config({"moodle_base_url": pend["base"], "moodle_token": parts[1]})
    _mem.pop("moodle", None)
    return {"ok": True, "message": "Moodle est relié : tes rendus à faire arrivent dans l'agenda."}


# ------------------------------------------------------------------ EPITA NEWS (forum Discourse de l'école) : messages du jour / importants
# Lecture seule, avec une « clé d'API utilisateur » Discourse que l'étudiant accorde lui-même sur le forum (bouton « Autoriser ») : le forum
# chiffre la clé avec notre clé publique et la renvoie vers « discourse://auth_redirect?payload=… » (protocole enregistré pour E.N.O.S.),
# ou l'affiche pour un copier-coller si le renvoi est refusé. Aucun mot de passe ne passe par E.N.O.S.
NEWS_BASE = "https://news.epita.fr"
NEWS_TTL = 300
_NEWS_LINK = "news_link.json"
_NEWS_HOT = re.compile(r"(bar[eè]me|mouli|deadline|rendu|soutenance|exam|partiel|obligatoire|urgent|important|report[ée]?\b|annul|modifi|changement|rattrapage|"
                       r"inscription|retard|traces?\b|forbidden|triche|sujet|date limite|rappel|absence|convocation)", re.I)


def _news_link_path():
    import nasko_roles
    return os.path.join(nasko_core.data_dir(), nasko_roles.data_name(_NEWS_LINK))


def news_link_start():
    """Prépare la demande de clé (paire RSA jetable) et retourne l'adresse « Autoriser » du forum."""
    import secrets
    from urllib.parse import urlencode
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    pub = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    pend = {"pem": pem, "nonce": secrets.token_hex(16), "client": "enos-" + secrets.token_hex(12), "t": time.time()}
    with open(_news_link_path(), "w", encoding="utf-8") as f:
        json.dump(pend, f)
    q = {"application_name": "E.N.O.S.", "client_id": pend["client"], "scopes": "read", "public_key": pub, "nonce": pend["nonce"],
         "auth_redirect": "discourse://auth_redirect"}
    return f"{NEWS_BASE}/user-api-key/new?" + urlencode(q)


def is_news_callback(u):
    return str(u or "").strip().strip('"').startswith("discourse://auth_redirect")


def news_link_finish(payload, now=None):
    """`payload` = le lien de retour « discourse://auth_redirect?payload=… » ou le bloc chiffré collé à la main. Retourne {"ok", "message"}."""
    import base64
    from urllib.parse import parse_qs, urlsplit
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    bad = {"ok": False, "message": "Connexion à EPITA News refusée : réponse inattendue. Relance la connexion."}
    text = str(payload or "").strip().strip('"')
    if is_news_callback(text):
        text = (parse_qs(urlsplit(text).query).get("payload") or [""])[0]
    text = re.sub(r"\s+", "", text)
    if not re.fullmatch(r"[A-Za-z0-9+/=]{100,2000}", text):
        return bad
    try:
        with open(_news_link_path(), encoding="utf-8") as f:
            pend = json.load(f)
        if (now or time.time()) - float(pend.get("t") or 0) > 1800:
            return {"ok": False, "message": "Connexion à EPITA News expirée. Relance la connexion."}
        key = serialization.load_pem_private_key(pend["pem"].encode(), None)
        d = json.loads(key.decrypt(base64.b64decode(text), padding.PKCS1v15()))
    except Exception:                                                 # noqa: BLE001 — fichier absent, bloc tronqué, mauvaise clé
        return bad
    if d.get("nonce") != pend.get("nonce") or not re.fullmatch(r"[A-Za-z0-9]{16,128}", str(d.get("key") or "")):
        return bad
    try:
        os.remove(_news_link_path())
    except OSError:
        pass
    nasko_core.update_config({"epita_news_key": d["key"], "epita_news_client": pend["client"]})
    _mem.pop("news", None)
    return {"ok": True, "message": "EPITA News est relié : les messages du jour arrivent dans l'agenda."}


def _news_dt(v):
    try:
        return to_paris(datetime.strptime(str(v)[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc))
    except ValueError:
        return None


def news_items(topics, cats, watch=(), now=None):
    """Sujets Discourse -> messages triés : importants du jour, du jour, importants récents, puis le reste.
    Important = épinglé récemment, mot-clé d'échéance dans le titre (barème, mouli, rendu, report…) ou mot suivi par l'utilisateur."""
    now = now or datetime.now()
    today = now.date()
    watch = [w.strip().lower() for w in watch if w and w.strip()]
    out = []
    for t in topics:
        created, bumped = _news_dt(t.get("created_at")), _news_dt(t.get("bumped_at") or t.get("last_posted_at"))
        if not created or t.get("visible") is False or t.get("archetype", "regular") != "regular":
            continue
        bumped = bumped or created
        title = str(t.get("title") or "")
        low = title.lower()
        why = ""
        if any(w in low for w in watch):
            why = "suivi"
        elif _NEWS_HOT.search(title):
            why = "échéance"
        elif (t.get("pinned") or t.get("pinned_globally")) and (now - created).days <= 30:
            why = "épinglé"
        out.append({"id": t["id"], "title": title[:200], "url": f"{NEWS_BASE}/t/{t.get('slug') or 'topic'}/{t['id']}",
                    "category": cats.get(str(t.get("category_id")), ""), "created": created.isoformat(timespec="minutes"),
                    "bumped": bumped.isoformat(timespec="minutes"), "new": created.date() == today, "today": bumped.date() == today or created.date() == today,
                    "important": bool(why), "why": why, "unread": bool(t.get("unseen") or t.get("unread_posts") or t.get("new_posts")),
                    "replies": max(0, int(t.get("posts_count") or 1) - 1)})
    recent = (now - timedelta(days=7)).isoformat()
    rank = lambda i: 0 if i["important"] and i["today"] else 1 if i["today"] else 2 if i["important"] and i["bumped"] >= recent else 3    # noqa: E731
    out.sort(key=lambda i: i["bumped"], reverse=True)
    out.sort(key=rank)
    return out[:60]


async def news(cfg=None, force=False):
    """{configured, items, error, age_s, today, important}. Ne lève jamais ; hors ligne -> dernier cache disque."""
    cfg = cfg or nasko_core.load_config()
    key = cfg.get("epita_news_key", "")
    if not key:
        return {"configured": False, "items": [], "error": None, "age_s": None, "today": 0, "important": 0}
    watch = [w for w in str(cfg.get("epita_news_watch") or "").split(",")]
    sig = hash((key, cfg.get("epita_news_watch", "")))
    done = lambda topics, cats, err, age: (lambda it: {"configured": True, "items": it, "error": err, "age_s": age,                     # noqa: E731
                                                       "today": sum(1 for i in it if i["today"]), "important": sum(1 for i in it if i["important"] and i["today"])})(news_items(topics, cats, watch))
    m = _mem.get("news")
    if m and not force and time.time() - m["t"] < NEWS_TTL and not m["error"] and m.get("sig") == sig:
        return done(m["topics"], m["cats"], None, int(time.time() - m["t"]))
    disk = _load_disk().get("news") or {}
    try:
        head = {"User-Api-Key": key, "User-Api-Client-Id": cfg.get("epita_news_client", ""), "Accept": "application/json", "User-Agent": "ENOS/3 (news)"}
        async with httpx.AsyncClient(timeout=20, follow_redirects=True, verify=nasko_core.ssl_context(), headers=head) as c:
            topics = []
            for page in (0, 1):
                r = await c.get(f"{NEWS_BASE}/latest.json", params={"page": page, "no_definitions": "true"})
                if r.status_code == 403:
                    raise ValueError("accès refusé : reconnecte EPITA News")
                r.raise_for_status()
                topics += (r.json().get("topic_list") or {}).get("topics") or []
            cats = disk.get("cats") or {}
            if not cats or time.time() - float(disk.get("cats_t") or 0) > 86400:
                r = await c.get(f"{NEWS_BASE}/site.json")
                if r.status_code == 200:
                    cats = {str(x["id"]): x.get("name", "") for x in r.json().get("categories", [])}
        keep = ("id", "title", "slug", "created_at", "bumped_at", "last_posted_at", "pinned", "pinned_globally", "category_id", "visible", "archetype",
                "unseen", "unread_posts", "new_posts", "posts_count")
        topics = [{k: t.get(k) for k in keep if k in t} for t in topics]
        _mem["news"] = {"t": time.time(), "topics": topics, "cats": cats, "error": None, "sig": sig}
        data = _load_disk()
        data["news"] = {"t": time.time(), "topics": topics, "cats": cats, "cats_t": time.time() if cats != disk.get("cats") else disk.get("cats_t", time.time())}
        try:
            with open(_cache_path(), "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
        except OSError:
            pass
        return done(topics, cats, None, 0)
    except Exception as e:                                            # noqa: BLE001
        err = re.sub(r"https?://\S+", "<lien>", str(e))[:200] or e.__class__.__name__
        log.warning("news : %s", err)
        _mem["news"] = {"t": time.time() - NEWS_TTL + 60, "topics": disk.get("topics", []), "cats": disk.get("cats", {}), "error": err, "sig": sig}
        return done(disk.get("topics", []), disk.get("cats", {}), err, int(time.time() - disk["t"]) if disk.get("t") else None)


async def news_topic(tid, cfg=None):
    """Un sujet du forum et ses messages (les 40 premiers) : {id, title, url, category, posts: [{user, created, html}]}. Lève ValueError."""
    cfg = cfg or nasko_core.load_config()
    key = cfg.get("epita_news_key", "")
    if not key:
        raise ValueError("EPITA News n'est pas relié")
    head = {"User-Api-Key": key, "User-Api-Client-Id": cfg.get("epita_news_client", ""), "Accept": "application/json", "User-Agent": "ENOS/3 (news)"}
    try:
        async with httpx.AsyncClient(timeout=20, follow_redirects=True, verify=nasko_core.ssl_context(), headers=head) as c:
            r = await c.get(f"{NEWS_BASE}/t/{int(tid)}.json")
            if r.status_code in (403, 404):
                raise ValueError("sujet introuvable ou accès refusé")
            r.raise_for_status()
            return news_topic_shape(r.json())
    except httpx.HTTPError as e:
        raise ValueError("forum injoignable : " + e.__class__.__name__)


def news_topic_shape(j):
    posts = []
    for p in ((j.get("post_stream") or {}).get("posts") or [])[:40]:
        if p.get("hidden") or p.get("post_type", 1) != 1:
            continue
        dt = _news_dt(p.get("created_at"))
        posts.append({"user": str(p.get("display_username") or p.get("name") or p.get("username") or "")[:60], "staff": bool(p.get("staff") or p.get("admin") or p.get("moderator")),
                      "created": dt.isoformat(timespec="minutes") if dt else "", "html": str(p.get("cooked") or "")[:60000]})
    return {"id": j.get("id"), "title": str(j.get("title") or "")[:200], "url": f"{NEWS_BASE}/t/{j.get('slug') or 'topic'}/{j.get('id')}",
            "total": int(j.get("posts_count") or len(posts)), "posts": posts}


def _config_for(source, cfg):
    if source == "zeus":
        return cfg.get("zeus_ics_url", "")
    return cfg.get("moodle_ics_url", "") or (cfg.get("moodle_base_url", "") and cfg.get("moodle_token", ""))


async def fetch(source, cfg=None, force=False):
    """source = 'zeus' | 'moodle'. Retourne {configured, items, error, age_s}. Ne lève jamais : hors ligne -> dernier cache disque."""
    cfg = cfg or nasko_core.load_config()
    if not _config_for(source, cfg):
        return {"configured": False, "items": [], "error": None, "age_s": None}
    api = source == "moodle" and bool(cfg.get("moodle_base_url") and cfg.get("moodle_token"))
    sig = hash((cfg.get(f"{source}_ics_url", ""), cfg.get("moodle_token", "") if source == "moodle" else ""))    # réglage changé (autre processus) = cache périmé
    m = _mem.get(source)
    if m and not force and time.time() - m["t"] < TTL and not m["error"] and m.get("sig") == sig:
        return {"configured": True, "items": m["items"], "error": None, "age_s": int(time.time() - m["t"])}
    try:
        items = None
        if api:                                                       # le compte relié dit ce qui RESTE à faire ; à défaut, le calendrier .ics
            try:
                items = await _moodle_ws(cfg["moodle_base_url"], cfg["moodle_token"])
            except Exception:                                         # noqa: BLE001
                if not cfg.get("moodle_ics_url"):
                    raise
                log.warning("API Moodle indisponible : repli sur le calendrier .ics")
        if items is None:
            url = cfg["zeus_ics_url"] if source == "zeus" else cfg["moodle_ics_url"]
            items = parse_ics(await _download(url))
            if source == "moodle":
                items = moodle_shape(items)
        _mem[source] = {"t": time.time(), "items": items, "error": None, "sig": sig}
        _save_disk(source, items)
        return {"configured": True, "items": items, "error": None, "age_s": 0}
    except Exception as e:                                            # noqa: BLE001 — hors ligne / lien expiré : on retombe sur le cache
        err = re.sub(r"https?://\S+", "<lien>", str(e))[:200] or e.__class__.__name__    # jamais le lien (il contient le jeton)
        log.warning("%s : %s", source, err)
        disk = _load_disk().get(source) or {}
        _mem[source] = {"t": time.time() - TTL + 60, "items": disk.get("items", []), "error": err, "sig": sig}    # nouvel essai dans 1 min
        return {"configured": True, "items": disk.get("items", []), "error": err,
                "age_s": int(time.time() - disk["t"]) if disk.get("t") else None}


def fetch_sync(source, cfg=None):
    """Version bloquante pour le thread de l'agent proactif."""
    import asyncio
    return asyncio.run(fetch(source, cfg))


def window(items, start, end):
    """Événements qui chevauchent [start, end[ (datetimes naïfs, heure de Paris)."""
    s, e = start.isoformat(timespec="minutes"), end.isoformat(timespec="minutes")
    return [i for i in items if i["start"] < e and i["end"] > s]


def public_status(cfg=None):
    cfg = cfg or nasko_core.load_config()
    return {"zeus": bool(cfg.get("zeus_ics_url")), "moodle": bool(_config_for("moodle", cfg)),
            "moodle_mode": "api" if cfg.get("moodle_base_url") and cfg.get("moodle_token") else ("ics" if cfg.get("moodle_ics_url") else None),
            "news": bool(cfg.get("epita_news_key")), "news_watch": str(cfg.get("epita_news_watch") or "")}
