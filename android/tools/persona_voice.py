"""Voix PRÉENREGISTRÉES du roster principal (G.R.I.N., T.I.T.A.N., E.C.H.O., … : js/persona_bots.js). AUCUN appel à ElevenLabs ici :
les fichiers sont produits à part (par le propriétaire) puis importés. Pendant une partie, rien n'est payant ni réseau.

  python android/tools/persona_voice.py export [--out FICHIER.csv]
      liste des répliques à enregistrer : identifiant stable (= nom du fichier attendu), texte exact, enregistrable ou non.
      Les répliques à nombre calculé ({n}, {pct}…) ne sont pas enregistrables telles quelles : elles restent en texte.
  python android/tools/persona_voice.py import DOSSIER [--dry]
      DOSSIER/<identifiant>.mp3 (ex. grin.sac.2.mp3) -> audio/voice/persona/<bot>/<identifiant>.js + js/persona_voice_index.js.
      L'index garde l'empreinte du texte AU MOMENT de l'import : si la réplique est réécrite ensuite, la voix n'est plus jouée.
  python android/tools/persona_voice.py status
      voix présentes, voix périmées (texte modifié depuis), répliques sans voix.
"""
import argparse, base64, csv, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOB = os.path.join(ROOT, "assets", "mobile")
OUT = os.path.join(MOB, "audio", "voice", "persona")
INDEX = os.path.join(MOB, "js", "persona_voice_index.js")
HEAD = '"use strict";\n// GÉNÉRÉ par android/tools/persona_voice.py import — voix préenregistrées du roster principal : identifiant -> empreinte du texte.%s\nwindow.ENOS_PERSONA_VOICE = {\n'


def lines():
    """{identifiant: texte} lu dans js/persona_bots.js (exécuté sous Node avec un faux `window`)."""
    js = ("global.window = {ENOS: {}}; require(%s); const L = window.ENOS.personaBots.LINES, o = {};"
          "for (const b in L) for (const e in L[b]) for (const k in L[b][e]) o[b + '.' + e + '.' + k] = L[b][e][k];"
          "process.stdout.write(JSON.stringify(o));") % json.dumps(os.path.join(MOB, "js", "persona_bots.js"))
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)


def fprint(t):
    """FNV-1a 32 bits sur les unités UTF-16 (identique à E.personaVoice.print)."""
    h, b = 0x811C9DC5, t.encode("utf-16-le")
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return "%08x" % h


def dyn(t):
    return bool(re.search(r"\{\w+\}", t))


def read_index():
    if not os.path.exists(INDEX): return {}
    return dict(re.findall(r'^"([\w.]+)":"([0-9a-f]{8})",?$', open(INDEX, encoding="utf-8").read(), re.M))


def write_index(idx):
    note = "" if idx else " Vide : aucune voix livrée."
    body = ",\n".join('"%s":"%s"' % (k, idx[k]) for k in sorted(idx))
    open(INDEX, "w", encoding="utf-8").write(HEAD % note + body + ("\n" if body else "") + "};\n")


def export(a):
    L = lines()
    out = a.out or os.path.join(ROOT, "art", "voix_persona.csv")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["identifiant (= nom du fichier .mp3)", "bot", "événement", "texte", "enregistrable"])
        for k, t in L.items():
            b, ev = k.split(".")[0], ".".join(k.split(".")[1:-1])
            w.writerow([k, b, ev, t, "non : nombre calculé, reste en texte" if dyn(t) else "oui"])
    st = [k for k, t in L.items() if not dyn(t)]
    print("%d répliques, %d enregistrables (%d caractères), %d à nombre calculé (texte seul) -> %s"
          % (len(L), len(st), sum(len(L[k]) for k in st), len(L) - len(st), out))
    for b in sorted({k.split(".")[0] for k in L}):
        print("  %-6s %3d enregistrables" % (b, sum(1 for k in st if k.startswith(b + "."))))


def is_mp3(raw):
    return raw[:3] == b"ID3" or (len(raw) > 1 and raw[0] == 0xFF and (raw[1] & 0xE0) == 0xE0)


def do_import(a):
    L, idx = lines(), read_index()
    done, bad = 0, []
    for n in sorted(os.listdir(a.dossier)):
        if not n.lower().endswith(".mp3"): continue
        k = n[:-4]
        if k not in L: bad.append("%s : identifiant inconnu" % n); continue
        if dyn(L[k]): bad.append("%s : réplique à nombre calculé, non enregistrable" % n); continue
        raw = open(os.path.join(a.dossier, n), "rb").read()
        if not is_mp3(raw) or len(raw) > 2_000_000: bad.append("%s : pas un mp3 valide (ou > 2 Mo)" % n); continue
        print("%s %-26s %6d o  « %s »" % ("(essai)" if a.dry else "import ", k, len(raw), L[k][:70]))
        if not a.dry:
            d = os.path.join(OUT, k.split(".")[0]); os.makedirs(d, exist_ok=True)
            open(os.path.join(d, k + ".js"), "w", encoding="ascii").write(
                '(window.ENOS_PV=window.ENOS_PV||{})["%s"]="data:audio/mpeg;base64,%s";\n' % (k, base64.b64encode(raw).decode()))
            idx[k] = fprint(L[k])
        done += 1
    if not a.dry: write_index(idx)
    for x in bad: print("ignoré :", x)
    print("%d voix %s ; relancer python build_learn_data.py --sync pour le PC" % (done, "à importer (essai, rien d'écrit)" if a.dry else "importées"))
    return 1 if bad else 0


def status(_):
    L, idx = lines(), read_index()
    stale = [k for k in idx if k not in L or idx[k] != fprint(L[k])]
    miss = [k for k, t in L.items() if not dyn(t) and k not in idx]
    print("%d voix indexées, %d périmées (texte changé ou réplique retirée), %d répliques enregistrables sans voix" % (len(idx), len(stale), len(miss)))
    for k in stale: print("  périmée :", k)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    e = sp.add_parser("export"); e.add_argument("--out")
    i = sp.add_parser("import"); i.add_argument("dossier"); i.add_argument("--dry", action="store_true")
    sp.add_parser("status")
    a = ap.parse_args()
    return {"export": export, "import": do_import, "status": status}[a.cmd](a) or 0


if __name__ == "__main__":
    sys.exit(main())
