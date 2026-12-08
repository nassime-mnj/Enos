"""Réseau Friends : relie l'E.N.O.S. du propriétaire à ceux de ses amis, par Internet, sans serveur à héberger.

  - chat de groupe et messages privés ;
  - échecs entre amis : face à face (« vs ») ou ensemble contre un bot (« team » : les deux amis jouent le même camp, coup chacun leur tour,
    le bot est calculé par l'E.N.O.S. de celui qui a lancé la partie) ;
  - présence (qui est en ligne).

TRANSPORT : un relais de messages public (ntfy, https://ntfy.sh par défaut ; réglable : tout serveur ntfy, y compris auto-hébergé).
Le réseau est défini par un SECRET de 32 octets partagé par le code d'invitation :
  sujet du relais = empreinte du secret (impossible à deviner) ; chaque message est CHIFFRÉ (AES-256-GCM, clé dérivée du secret) :
  le relais ne voit que du texte chiffré. Qui n'a pas le code ne peut ni lire ni écrire.
Les messages restent 12 h dans le cache du relais : un ami qui rallume son PC rattrape ce qu'il a manqué.

ÉCHECS : chaque E.N.O.S. rejoue tous les coups avec python-chess et refuse un coup illégal, joué hors de son tour ou par le mauvais joueur
(le numéro de demi-coup « ply » rend chaque coup idempotent). Aucune autorité centrale : tout le monde arrive au même état.

Données (propres à chaque PC, dans data/) : friends_net.json (secret, identité, membres), friends_chat.json, friends_games.json.
Un build de l'édition Friends peut embarquer friends_invite.json (code d'invitation du propriétaire) : l'ami est relié au premier lancement.
"""
import base64
import collections
import hashlib
import json
import logging
import os
import re
import secrets
import threading
import time

import chess
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import nasko_core

log = logging.getLogger("nasko.friends")

RELAY_DEFAULT = "https://ntfy.sh"
CODE_PREFIX = "ENOSF1-"
MAX_TEXT = 800
MAX_CHAT = 600
HEARTBEAT_S = 15 * 60            # présence : un « hello » tous les quarts d'heure (le relais public limite le nombre de messages par jour)
ONLINE_S = 20 * 60
PONG_EVERY_S = 120               # on répond à une demande de présence au plus une fois toutes les 2 minutes
INVITE_TTL_S = 2 * 3600
BOT_ELOS = (1400, 1800, 2200, 2600, 3000)
ID_RE = re.compile(r"^[a-f0-9]{8,16}$")
GID_RE = re.compile(r"^[a-f0-9]{8,16}$")
UCI_RE = re.compile(r"^[a-h][1-8][a-h][1-8][qrbn]?$")
RELAY_RE = re.compile(r"^https://[A-Za-z0-9.-]+(:\d+)?(/[A-Za-z0-9._~-]*)*$")

_lock = threading.RLock()
S = {"rev": 0, "link": "off", "error": "", "gen": 0, "thread": None, "hb": None, "seen": collections.deque(maxlen=4000), "seen_set": set(),
     "last_pong": 0.0, "last_ping": 0.0, "last_toast": 0.0, "bot_busy": set(), "loaded": False}
CFG = {}
CHAT = []
GAMES = {}


class FriendsError(Exception):
    """Message lisible, affiché tel quel."""


# ------------------------------------------------------------------ fichiers
def _path(name):
    return os.path.join(nasko_core.data_dir(), name)


def _read(name, default):
    try:
        with open(_path(name), encoding="utf-8") as f:
            v = json.load(f)
        return v if isinstance(v, type(default)) else default
    except (OSError, ValueError):
        return default


def _write(name, data):
    p = _path(name)
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, p)


def _save_cfg():
    _write("friends_net.json", CFG)


def _save_chat():
    del CHAT[:-MAX_CHAT]
    _write("friends_chat.json", CHAT)


def _save_games():
    old = sorted(GAMES.values(), key=lambda g: g.get("updated", 0))
    for g in old[:-60]:                                                     # on garde les 60 parties les plus récentes
        GAMES.pop(g["gid"], None)
    _write("friends_games.json", GAMES)


def _bump():
    S["rev"] += 1


def _load():
    if S["loaded"]:
        return
    with _lock:
        CFG.clear(); CFG.update(_read("friends_net.json", {}))
        CHAT[:] = _read("friends_chat.json", [])
        GAMES.clear(); GAMES.update(_read("friends_games.json", {}))
        S["loaded"] = True


# ------------------------------------------------------------------ crypto et code d'invitation
def _secret():
    return base64.b64decode(CFG["secret"])


def topic_of(secret):
    return "enosf_" + hashlib.sha256(b"enos-friends-topic|" + secret).hexdigest()[:28]


def key_of(secret):
    return hashlib.sha256(b"enos-friends-key|" + secret).digest()


def seal(secret, obj):
    nonce = secrets.token_bytes(12)
    ct = AESGCM(key_of(secret)).encrypt(nonce, json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), topic_of(secret).encode())
    return base64.urlsafe_b64encode(nonce + ct).decode()


def unseal(secret, text):
    """None si le message n'est pas du réseau (mauvaise clé, altéré, illisible)."""
    try:
        raw = base64.urlsafe_b64decode(text.strip().encode())
        pt = AESGCM(key_of(secret)).decrypt(raw[:12], raw[12:], topic_of(secret).encode())
        obj = json.loads(pt)
        return obj if isinstance(obj, dict) else None
    except Exception:                                                       # noqa: BLE001
        return None


def make_code(secret, name, relay):
    body = json.dumps({"s": base64.b64encode(secret).decode(), "n": name, "r": relay}, separators=(",", ":")).encode()
    return CODE_PREFIX + base64.urlsafe_b64encode(body).decode().rstrip("=")


def parse_code(code):
    code = re.sub(r"\s+", "", code or "")
    if not code.startswith(CODE_PREFIX):
        raise FriendsError("Ce n'est pas un code d'invitation E.N.O.S. (il commence par ENOSF1-).")
    b = code[len(CODE_PREFIX):]
    try:
        d = json.loads(base64.urlsafe_b64decode(b + "=" * (-len(b) % 4)))
        secret = base64.b64decode(d["s"])
        assert len(secret) == 32
    except Exception:                                                       # noqa: BLE001
        raise FriendsError("Code d'invitation incomplet ou abîmé : recopie-le en entier.")
    relay = str(d.get("r") or RELAY_DEFAULT)
    if not RELAY_RE.match(relay):
        relay = RELAY_DEFAULT
    return secret, _clean_name(d.get("n") or "Réseau Friends", 40), relay


# ------------------------------------------------------------------ identité
def _clean_name(v, n=24):
    v = re.sub(r"[\x00-\x1f<>]", "", str(v or "")).strip()
    return v[:n]


def _default_name():
    try:
        _, prof = nasko_core.current_profile()
        if prof.get("label"):
            return _clean_name(prof["label"])
    except Exception:                                                       # noqa: BLE001
        pass
    return _clean_name(nasko_core.load_config().get("user_label") or os.environ.get("USERNAME") or "Ami")


def me():
    return CFG.get("me", {})


def configured():
    _load()
    return bool(CFG.get("secret") and CFG.get("me"))


# ------------------------------------------------------------------ relais (ntfy)
def _relay():
    return CFG.get("relay") or RELAY_DEFAULT


def _client(read=15):
    import httpx
    return httpx.Client(timeout=httpx.Timeout(10, read=read), verify=nasko_core.ssl_context(), headers={"User-Agent": "enos-friends/1"})


def _post(sealed):
    """Publie un message déjà chiffré. FriendsError si le relais refuse ou ne répond pas."""
    url = f"{_relay().rstrip('/')}/{topic_of(_secret())}"
    try:
        with _client() as c:
            r = c.post(url, content=sealed.encode(), headers={"X-Cache": "yes", "X-Firebase": "no"})
    except Exception as e:                                                  # noqa: BLE001
        raise FriendsError("Relais injoignable (" + type(e).__name__ + ") : vérifie ta connexion.")
    if r.status_code == 429:
        raise FriendsError("Le relais limite les envois pour l'instant : réessaie dans une minute.")
    if r.status_code >= 300:
        raise FriendsError(f"Le relais a refusé le message ({r.status_code}).")


MAX_SEALED = 3800                 # le relais transforme en pièce jointe tout message de plus de 4 Ko : on reste en dessous
GAME_KINDS = ("inv", "acc", "dec", "mv", "end", "drawo", "drawn")


def send(kind, **body):
    """Enveloppe + chiffrement + application locale immédiate + publication (l'écho du relais est ignoré grâce à « mid »).
    Si la publication échoue, l'effet local d'une action de partie est ANNULÉ (sinon les deux PC ne verraient plus la même partie)."""
    if not configured():
        raise FriendsError("Rejoins d'abord un réseau Friends.")
    env = {"v": 1, "mid": secrets.token_hex(8), "from": me()["id"], "name": me()["name"], "ts": time.time(), "k": kind, **body}
    sealed = seal(_secret(), env)
    if len(sealed) > MAX_SEALED:
        raise FriendsError("Message trop long.")
    gid = body.get("gid")
    with _lock:
        before = json.loads(json.dumps(GAMES[gid])) if kind in GAME_KINDS and gid in GAMES else None
        _handle(env, local=True)
    try:
        _post(sealed)
    except FriendsError:
        with _lock:
            if kind == "chat":                                              # le message n'est pas parti : on le signale dans la conversation
                for m in CHAT:
                    if m.get("mid") == env["mid"]:
                        m["failed"] = True
                _save_chat()
            elif kind in GAME_KINDS and gid:
                if before is None:
                    GAMES.pop(gid, None)
                else:
                    GAMES[gid] = before
                _save_games()
            _bump()
        raise
    return env


def _listen(gen):
    """Abonnement en continu au sujet du relais (flux JSON, une ligne par message ; « keepalive » toutes les 45 s)."""
    backoff = 2
    while S["gen"] == gen:
        try:
            secret = _secret()
            since = CFG.get("since") or "12h"
            with _client(read=100) as c:
                with c.stream("GET", f"{_relay().rstrip('/')}/{topic_of(secret)}/json", params={"since": since}) as r:
                    if r.status_code != 200:
                        raise FriendsError(f"relais {r.status_code}")
                    S.update(link="on", error=""); _bump()
                    backoff = 2
                    for line in r.iter_lines():
                        if S["gen"] != gen:
                            return
                        if not line:
                            continue
                        try:
                            ev = json.loads(line)
                        except ValueError:
                            continue
                        if ev.get("event") != "message":
                            continue
                        env = unseal(secret, ev.get("message") or "")
                        with _lock:
                            if env:
                                _handle(env)
                            if ev.get("id"):
                                CFG["since"] = ev["id"]
                                _save_cfg()
        except Exception as e:                                              # noqa: BLE001
            if S["gen"] != gen:
                return
            S.update(link="off", error=str(e)[:80] or type(e).__name__); _bump()
            log.info("Réseau Friends : liaison coupée (%s), nouvel essai dans %s s", e, backoff)
            for _ in range(backoff * 2):
                if S["gen"] != gen:
                    return
                time.sleep(0.5)
            backoff = min(backoff * 2, 60)


def _heartbeat(gen):
    first = True
    while S["gen"] == gen:
        try:
            send("hello", want=first)                                     # au démarrage : « qui est là ? »
            first = False
        except FriendsError:
            pass
        for _ in range(HEARTBEAT_S):
            if S["gen"] != gen:
                return
            time.sleep(1)


def start():
    """Démarre (ou redémarre) la liaison. Sans réseau : rejoint celui embarqué dans le build (friends_invite.json), s'il existe."""
    _load()
    if not configured():
        try:
            with open(nasko_core.resource_path("friends_invite.json"), encoding="utf-8") as f:
                code = json.load(f).get("code", "")
            if code:
                join(code, _default_name(), _start=False)
                log.info("Réseau Friends : rejoint automatiquement (invitation fournie avec E.N.O.S.)")
        except (OSError, ValueError, FriendsError):
            pass
    if not configured():
        return False
    stop()
    gen = S["gen"]
    S["thread"] = threading.Thread(target=_listen, args=(gen,), daemon=True, name="friends-listen")
    S["hb"] = threading.Thread(target=_heartbeat, args=(gen,), daemon=True, name="friends-hb")
    S["thread"].start(); S["hb"].start()
    return True


def stop():
    S["gen"] += 1
    S.update(link="off")


def shutdown():
    """À la fermeture d'E.N.O.S. : prévient les amis (meilleur effort, sans attendre)."""
    if configured() and S["link"] == "on":
        try:
            send("bye")
        except FriendsError:
            pass
    stop()


# ------------------------------------------------------------------ création / adhésion
def create(name, my_name="", relay=""):
    _load()
    relay = (relay or RELAY_DEFAULT).strip().rstrip("/")
    if not RELAY_RE.match(relay):
        raise FriendsError("Adresse du relais invalide (https://… uniquement).")
    secret = secrets.token_bytes(32)
    with _lock:
        CFG.clear()
        CFG.update(secret=base64.b64encode(secret).decode(), network=_clean_name(name or "Réseau de " + (my_name or _default_name()), 40), relay=relay,
                   me={"id": secrets.token_hex(6), "name": _clean_name(my_name) or _default_name()}, members={}, owner=True, since="")
        CHAT.clear(); GAMES.clear()
        _save_cfg(); _save_chat(); _save_games(); _bump()
    start()
    return status()


def join(code, my_name="", _start=True):
    _load()
    secret, network, relay = parse_code(code)
    with _lock:
        same = CFG.get("secret") == base64.b64encode(secret).decode()
        ident = CFG.get("me") if same and CFG.get("me") else {"id": secrets.token_hex(6), "name": _clean_name(my_name) or _default_name()}
        if my_name:
            ident["name"] = _clean_name(my_name)
        if not same:
            CHAT.clear(); GAMES.clear()
        CFG.clear()
        CFG.update(secret=base64.b64encode(secret).decode(), network=network, relay=relay, me=ident, members={}, owner=False, since="")
        _save_cfg(); _save_chat(); _save_games(); _bump()
    if _start:
        start()
    return status()


def leave():
    _load()
    shutdown()
    with _lock:
        CFG.clear(); CHAT.clear(); GAMES.clear()
        for n in ("friends_net.json", "friends_chat.json", "friends_games.json"):
            try:
                os.remove(_path(n))
            except OSError:
                pass
        _bump()
    return status()


def rename(my_name):
    if not configured():
        raise FriendsError("Rejoins d'abord un réseau Friends.")
    n = _clean_name(my_name)
    if not n:
        raise FriendsError("Indique un nom.")
    with _lock:
        CFG["me"]["name"] = n
        _save_cfg(); _bump()
    try:
        send("hello", want=False)
    except FriendsError:
        pass
    return status()


def invite_code():
    if not configured():
        raise FriendsError("Aucun réseau.")
    return make_code(_secret(), CFG.get("network", ""), _relay())


def ping():
    """Panneau ouvert : demande « qui est là ? » (au plus une fois toutes les 2 minutes)."""
    if not configured() or time.time() - S["last_ping"] < PONG_EVERY_S:
        return False
    S["last_ping"] = time.time()
    try:
        send("hello", want=True)
    except FriendsError:
        return False
    return True


# ------------------------------------------------------------------ réception (appelée sous _lock)
def _member(env):
    fid, name = str(env.get("from", "")), _clean_name(env.get("name"))
    if not ID_RE.match(fid):
        return None
    if fid == me().get("id"):
        return fid
    mem = CFG.setdefault("members", {})
    m = mem.setdefault(fid, {"name": name or "Ami", "last": 0})
    if name:
        m["name"] = name
    m["last"] = max(m.get("last", 0), min(float(env.get("ts") or 0), time.time()))
    m["gone"] = env.get("k") == "bye"
    return fid


def _toast(title, msg):
    if time.time() - S["last_toast"] < 20:
        return
    S["last_toast"] = time.time()
    try:
        import nasko_notify
        threading.Thread(target=nasko_notify.toast, args=(title, msg), daemon=True).start()
    except Exception:                                                       # noqa: BLE001
        pass


def _handle(env, local=False):
    if not isinstance(env, dict) or env.get("v") != 1:
        return
    mid = str(env.get("mid", ""))[:20]
    if not mid or mid in S["seen_set"]:
        return
    if len(S["seen"]) == S["seen"].maxlen:
        S["seen_set"].discard(S["seen"][0])
    S["seen"].append(mid); S["seen_set"].add(mid)
    fid = _member(env)
    if not fid:
        return
    mine = fid == me().get("id")
    k = env.get("k")
    changed = True
    if k == "hello":
        if not mine and env.get("want") and time.time() - S["last_pong"] > PONG_EVERY_S:
            S["last_pong"] = time.time()
            threading.Thread(target=lambda: _safe_send("here"), daemon=True).start()
    elif k in ("here", "bye"):
        pass
    elif k == "chat":
        _on_chat(env, fid, mine, local)
    elif k in ("inv", "acc", "dec", "mv", "end", "drawo", "drawn"):
        changed = _on_game(env, fid, mine, local)
    if not local:
        _save_cfg()
    if changed:
        _bump()


def _safe_send(kind, **kw):
    try:
        send(kind, **kw)
    except FriendsError:
        pass


def _on_chat(env, fid, mine, local):
    text = str(env.get("text") or "")[:MAX_TEXT].strip()
    to = str(env.get("to") or "")
    if not text or (to and not ID_RE.match(to)):
        return
    if to and to != me().get("id") and not mine:
        return                                                              # message privé entre deux autres amis : ignoré
    CHAT.append({"mid": env["mid"], "from": fid, "name": _clean_name(env.get("name")), "to": to, "text": text, "ts": min(float(env.get("ts") or 0), time.time())})
    _save_chat()
    if not mine and not local:
        _toast("E.N.O.S. · " + (_clean_name(env.get("name")) or "Ami"), text[:120])


# ------------------------------------------------------------------ échecs
def _board(g):
    b = chess.Board()
    for u in g["moves"]:
        b.push(chess.Move.from_uci(u))
    return b


def mover(g, ply=None):
    """Qui doit jouer au demi-coup `ply` : id d'un ami, ou « bot »."""
    ply = len(g["moves"]) if ply is None else ply
    color = "w" if ply % 2 == 0 else "b"
    who = g["players"][color]
    if who == "team":
        n = ply // 2                                                        # n-ième coup de l'équipe : les deux amis jouent chacun leur tour
        return g["team"][n % 2]
    return who


def _finish(g, result, reason):
    g.update(status="over", result=result, reason=reason, updated=time.time(), draw_offer="")


def _outcome(g, b):
    o = b.outcome(claim_draw=True)
    if not o:
        return
    res = o.result()
    reason = {chess.Termination.CHECKMATE: "échec et mat", chess.Termination.STALEMATE: "pat", chess.Termination.INSUFFICIENT_MATERIAL: "matériel insuffisant",
              chess.Termination.THREEFOLD_REPETITION: "répétition", chess.Termination.FIVEFOLD_REPETITION: "répétition",
              chess.Termination.FIFTY_MOVES: "règle des 50 coups", chess.Termination.SEVENTYFIVE_MOVES: "règle des 75 coups"}.get(o.termination, "fin")
    _finish(g, res, reason)


def _side_of(g, fid):
    for c in ("w", "b"):
        p = g["players"][c]
        if p == fid or (p == "team" and fid in g.get("team", [])):
            return c
    return ""


def _on_game(env, fid, mine, local):
    gid = str(env.get("gid") or "")
    if not GID_RE.match(gid):
        return False
    k = env["k"]
    g = GAMES.get(gid)
    my = me().get("id")
    if k == "inv":
        if g:
            return False
        to = str(env.get("to") or "")
        mode = env.get("mode")
        hc = env.get("color") if env.get("color") in ("w", "b") else "w"
        if not ID_RE.match(to) or mode not in ("vs", "team") or (my not in (fid, to)):
            return False
        oc = "b" if hc == "w" else "w"
        if mode == "vs":
            players = {hc: fid, oc: to}
            team = []
        else:
            players = {hc: "team", oc: "bot"}
            team = [fid, to]
        elo = int(env.get("elo") or 1800)
        elo = min(BOT_ELOS, key=lambda e: abs(e - elo))
        names = {fid: _clean_name(env.get("name")), to: CFG.get("members", {}).get(to, {}).get("name") or (me()["name"] if to == my else "Ami")}
        GAMES[gid] = {"gid": gid, "mode": mode, "host": fid, "guest": to, "players": players, "team": team, "elo": elo, "names": names,
                      "moves": [], "status": "invited", "result": "", "reason": "", "draw_offer": "", "created": float(env.get("ts") or time.time()),
                      "updated": time.time()}
        if time.time() - GAMES[gid]["created"] > INVITE_TTL_S:
            GAMES[gid]["status"] = "expired"
        elif to == my and not local:
            _toast("E.N.O.S. · défi d'échecs", f"{names[fid]} t'invite à " + ("jouer contre lui." if mode == "vs" else f"jouer avec lui contre un bot ({elo})."))
        _save_games()
        _maybe_bot(gid)
        return True
    if not g:
        return False
    if k == "acc" and g["status"] == "invited" and fid == g["guest"]:
        g.update(status="active", updated=time.time())
    elif k == "dec" and g["status"] == "invited" and fid in (g["guest"], g["host"]):
        g.update(status="declined", updated=time.time())
    elif k == "mv" and g["status"] == "active":
        u, ply = str(env.get("uci") or ""), env.get("ply")
        if not UCI_RE.match(u) or ply != len(g["moves"]):
            return False
        who = mover(g)
        if who == "bot":
            if fid != g["host"]:
                return False
        elif who != fid:
            return False
        b = _board(g)
        m = chess.Move.from_uci(u)
        if m not in b.legal_moves:
            return False
        san = b.san(m)
        b.push(m)
        g["moves"].append(u)
        g.setdefault("sans", []).append(san)
        g.update(updated=time.time(), draw_offer="")
        _outcome(g, b)
        if not mine and not local and g["status"] == "active" and mover(g) == my:
            _toast("E.N.O.S. · échecs", f"{_clean_name(env.get('name'))} a joué {san} : à toi.")
    elif k == "end" and g["status"] in ("active", "invited"):
        why = env.get("why")
        side = _side_of(g, fid)
        if why == "resign" and side:
            _finish(g, "0-1" if side == "w" else "1-0", f"abandon de {_clean_name(env.get('name'))}")
        elif why == "abort" and fid in (g["host"], g["guest"]):
            _finish(g, "*", "partie annulée")
        else:
            return False
    elif k == "drawo" and g["status"] == "active" and _side_of(g, fid):
        if g["mode"] == "team":
            return False
        g["draw_offer"] = fid
    elif k == "drawn" and g["status"] == "active" and g.get("draw_offer") and g["draw_offer"] != fid and _side_of(g, fid):
        _finish(g, "1/2-1/2", "nulle acceptée")
    else:
        return False
    _save_games()
    _maybe_bot(gid)
    return True


def _maybe_bot(gid):
    """Partie « team » lancée par CE PC : le bot joue son coup (Stockfish limité à l'Elo choisi), dans un fil à part."""
    g = GAMES.get(gid)
    if not g or g["status"] != "active" or g["host"] != me().get("id") or mover(g) != "bot" or gid in S["bot_busy"]:
        return
    S["bot_busy"].add(gid)
    threading.Thread(target=_bot_play, args=(gid, len(g["moves"])), daemon=True).start()


def _bot_play(gid, ply):
    try:
        time.sleep(0.6)
        with _lock:
            g = GAMES.get(gid)
            if not g or g["status"] != "active" or len(g["moves"]) != ply:
                return
            b, elo = _board(g), g["elo"]
        uci = bot_move(b, elo)
        _safe_send("mv", gid=gid, ply=ply, uci=uci)
    except Exception:                                                       # noqa: BLE001
        log.exception("Réseau Friends : coup du bot")
    finally:
        S["bot_busy"].discard(gid)


def bot_move(board, elo):
    import chess.engine
    import nasko_chess
    path = nasko_chess.stockfish_path() or nasko_chess.install_stockfish()
    kw = {"creationflags": getattr(__import__("subprocess"), "CREATE_NO_WINDOW", 0)} if os.name == "nt" else {}
    eng = chess.engine.SimpleEngine.popen_uci(path, **kw)
    try:
        try:
            eng.configure({"UCI_LimitStrength": True, "UCI_Elo": max(1320, min(3190, int(elo)))})
        except chess.engine.EngineError:
            pass
        r = eng.play(board, chess.engine.Limit(time=0.4 + min(elo, 3000) / 3000))
        return r.move.uci()
    finally:
        eng.quit()


# ------------------------------------------------------------------ actions de l'utilisateur
def _game(gid):
    _load()
    g = GAMES.get(gid)
    if not g:
        raise FriendsError("Partie introuvable.")
    return g


def invite(to, mode="vs", color="w", elo=1800):
    _load()
    if to not in CFG.get("members", {}):
        raise FriendsError("Ami inconnu : attends qu'il apparaisse dans la liste.")
    if mode not in ("vs", "team"):
        raise FriendsError("Mode inconnu.")
    if color == "r":
        color = secrets.choice("wb")
    gid = secrets.token_hex(6)
    send("inv", gid=gid, to=to, mode=mode, color=color if color in ("w", "b") else "w", elo=int(elo))
    return game_view(gid)


def respond(gid, accept):
    g = _game(gid)
    if g["status"] != "invited" or g["guest"] != me().get("id"):
        raise FriendsError("Cette invitation n'est plus valable.")
    send("acc" if accept else "dec", gid=gid)
    return game_view(gid)


def play(gid, uci):
    g = _game(gid)
    uci = str(uci or "").strip().lower()
    if g["status"] != "active":
        raise FriendsError("La partie n'est pas en cours.")
    if mover(g) != me().get("id"):
        raise FriendsError("Ce n'est pas ton tour.")
    if not UCI_RE.match(uci) or chess.Move.from_uci(uci) not in _board(g).legal_moves:
        raise FriendsError("Coup illégal.")
    send("mv", gid=gid, ply=len(g["moves"]), uci=uci)
    return game_view(gid)


def end(gid, why):
    g = _game(gid)
    if why == "abort" and g["status"] == "invited":
        send("end", gid=gid, why="abort")
    elif why == "resign" and g["status"] == "active":
        send("end", gid=gid, why="resign")
    elif why == "abort" and g["status"] == "active" and not g["moves"]:
        send("end", gid=gid, why="abort")
    else:
        raise FriendsError("Action impossible maintenant.")
    return game_view(gid)


def draw(gid, accept=False):
    g = _game(gid)
    if g["status"] != "active" or g["mode"] != "vs":
        raise FriendsError("Nulle impossible ici.")
    if accept:
        if not g.get("draw_offer") or g["draw_offer"] == me().get("id"):
            raise FriendsError("Aucune proposition de nulle à accepter.")
        send("drawn", gid=gid)
    else:
        send("drawo", gid=gid)
    return game_view(gid)


def say(text, to=""):
    text = str(text or "").strip()[:MAX_TEXT]
    if not text:
        raise FriendsError("Message vide.")
    if to and to not in CFG.get("members", {}):
        raise FriendsError("Ami inconnu.")
    send("chat", text=text, to=to or "")
    return {"ok": True}


# ------------------------------------------------------------------ vues (pour l'interface)
def _name(fid):
    if fid == me().get("id"):
        return me().get("name", "Moi")
    if fid == "bot":
        return "Bot"
    return CFG.get("members", {}).get(fid, {}).get("name", "Ami")


def game_view(gid):
    g = _game(gid)
    my = me().get("id")
    b = _board(g)
    turn = mover(g) if g["status"] == "active" else ""
    mine = _side_of(g, my)
    legal = sorted(m.uci() for m in b.legal_moves) if turn == my else []

    def side(c):
        p = g["players"][c]
        if p == "team":
            return {"label": " & ".join(_name(x) for x in g["team"]), "ids": list(g["team"])}
        if p == "bot":
            return {"label": f"Bot ({g['elo']})", "ids": ["bot"]}
        return {"label": _name(p), "ids": [p]}

    return {"gid": gid, "mode": g["mode"], "status": g["status"], "result": g["result"], "reason": g["reason"], "fen": b.fen(), "moves": g["moves"],
            "sans": g.get("sans", []), "white": side("w"), "black": side("b"), "turn": turn, "turn_name": _name(turn) if turn else "", "my_turn": turn == my,
            "my_color": mine, "legal": legal, "check": b.is_check(), "last": g["moves"][-1] if g["moves"] else "",
            "host": g["host"], "guest": g["guest"], "incoming": g["status"] == "invited" and g["guest"] == my, "draw_offer": g.get("draw_offer", ""),
            "draw_offered_to_me": bool(g.get("draw_offer")) and g.get("draw_offer") != my, "elo": g["elo"], "updated": g["updated"],
            "vs_name": _name(g["guest"] if g["host"] == my else g["host"])}


def status():
    _load()
    if not configured():
        return {"configured": False, "rev": S["rev"], "link": "off", "relay": RELAY_DEFAULT, "bot_elos": list(BOT_ELOS)}
    now = time.time()
    members = [{"id": fid, "name": m.get("name", "Ami"), "online": (not m.get("gone")) and now - m.get("last", 0) < ONLINE_S, "last": m.get("last", 0)}
               for fid, m in CFG.get("members", {}).items()]
    members.sort(key=lambda m: (not m["online"], m["name"].lower()))
    games = sorted((game_view(gid) for gid in list(GAMES)), key=lambda g: -g["updated"])
    return {"configured": True, "rev": S["rev"], "link": S["link"], "error": S["error"], "network": CFG.get("network", ""), "relay": _relay(),
            "owner": bool(CFG.get("owner")), "me": me(), "members": members, "games": games, "bot_elos": list(BOT_ELOS),
            "invites": sum(1 for g in games if g["incoming"]), "my_turns": sum(1 for g in games if g["my_turn"])}


def messages(after=0.0, limit=300):
    _load()
    my = me().get("id")
    out = [m for m in CHAT if m["ts"] > after][-limit:]
    return [{**m, "mine": m["from"] == my} for m in out]
