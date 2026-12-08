"""Clés API d'E.N.O.S. : catalogue, état (renseignée ou non, jamais la valeur) et « chercheur de clé ».

Le chercheur ouvre, dans le navigateur par défaut de CE PC, la page officielle où l'utilisateur crée lui-même sa clé (connexion, bouton
« Create API Key »), avec la marche à suivre pas à pas. Il la colle ensuite dans E.N.O.S. (assistant d'installation ou Réglages → Clés API) :
la validation et l'enregistrement passent par nasko_onboarding (test réel de la clé avant écriture). Aucune clé n'est créée ni lue à sa place.
"""
import webbrowser

import nasko_core

# Pages officielles de création des clés (https uniquement, liste fermée : l'interface ne peut pas faire ouvrir une autre adresse).
CATALOG = (
    {"id": "groq", "label": "Groq · cerveau IA", "url": "https://console.groq.com/keys",
     "what": "Réponses du chat, dictée vocale, lecture d'images, commentaires d'ETO. Gratuit à l'usage normal.",
     "steps": ["Connecte-toi (compte Google ou e-mail, gratuit).", "Clique sur « Create API Key », donne-lui un nom (ex. ENOS).",
               "Copie la clé (elle commence par gsk_) : elle n'est montrée qu'une fois.", "Colle-la ici puis VALIDER."],
     "prefix": "gsk_", "config": ("llm_api_key",)},
    {"id": "eleven_enos", "label": "ElevenLabs · voix d'E.N.O.S.", "url": "https://elevenlabs.io/app/developers/api-keys",
     "what": "La voix de l'assistant. Sans clé, E.N.O.S. parle avec la voix de Windows ou écrit seulement.",
     "steps": ["Connecte-toi (compte gratuit possible).", "Clique sur « Create API Key » (laisse toutes les permissions).",
               "Copie la clé (elle commence par sk_).", "Colle-la ici, TESTER, puis choisis la voix et ENREGISTRER."],
     "prefix": "sk_", "config": ("elevenlabs_api_key",)},
    {"id": "eleven_eto", "label": "ElevenLabs · voix d'ETO", "url": "https://elevenlabs.io/app/developers/api-keys",
     "what": "La voix d'ETO, le professeur. Tu peux réutiliser la même clé qu'E.N.O.S.",
     "steps": ["Même page que pour E.N.O.S. : tu peux recoller la même clé.", "TESTER, choisis la voix d'ETO, puis ENREGISTRER."],
     "prefix": "sk_", "config": ("elevenlabs_eto_api_key", "elevenlabs_eto_voice_id")},
    {"id": "youtube", "label": "Google Cloud · envoi YouTube", "url": "https://console.cloud.google.com/apis/credentials",
     "what": "Facultatif : seulement pour publier des vidéos sur ta chaîne depuis E.N.O.S.",
     "steps": ["Crée un projet, active « YouTube Data API v3 ».", "Identifiants → Créer → ID client OAuth → « Application de bureau ».",
               "Télécharge le fichier JSON (client_secret.json).", "Dans E.N.O.S. : YouTube Uploader → IMPORTER client_secret.json."],
     "prefix": "", "config": ()},
)
BY_ID = {k["id"]: k for k in CATALOG}


class KeyError_(Exception):
    pass


def _configured(k, cfg):
    if k["id"] == "youtube":
        try:
            import nasko_youtube
            return bool(nasko_youtube.authorized())
        except Exception:                                                     # noqa: BLE001 — module absent de l'édition / pas encore configuré
            return False
    return all(bool(str(cfg.get(c) or "").strip()) for c in k["config"])


def catalog(cfg=None):
    """Catalogue + état. Ne renvoie JAMAIS une valeur de clé."""
    cfg = cfg or nasko_core.load_config()
    return [{**{f: k[f] for f in ("id", "label", "url", "what", "steps", "prefix")}, "configured": _configured(k, cfg)} for k in CATALOG]


def open_page(key_id, opener=None):
    """Ouvre la page officielle de création de la clé dans le navigateur par défaut. `opener` : injection pour les tests."""
    k = BY_ID.get(key_id)
    if not k:
        raise KeyError_("Clé inconnue.")
    if not (opener or webbrowser.open)(k["url"], 2):
        raise KeyError_("Aucun navigateur n'a pu être ouvert : va sur " + k["url"])
    return {"ok": True, "url": k["url"]}


def forget(key_id):
    """Efface une clé enregistrée (bouton OUBLIER des Réglages)."""
    k = BY_ID.get(key_id)
    if not k or not k["config"]:
        raise KeyError_("Clé inconnue.")
    nasko_core.update_config({c: "" for c in k["config"]})
    return {"ok": True}
