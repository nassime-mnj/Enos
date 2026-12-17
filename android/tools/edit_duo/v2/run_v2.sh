#!/usr/bin/env bash
# Rendu complet de l'edit V2 (E.N.O.S. × ETO). La musique et le coup de feu sont des fichiers PERSO :
# jamais dans le dépôt. Usage : ./run_v2.sh MUSIQUE.mp3 COUP_DE_FEU.mp3 DOSSIER_SORTIE
# Temps mesurés (cloud, 4 cœurs) : extrait 18 s ≈ 6 min ; master 115 s à 60 i/s ≈ 30 min ; tests ON/OFF ≈ 3 min.
set -euo pipefail
MUS="$1"; GUN="${2:-}"; OUT="$3"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
python3 "$HERE/beatmap.py" "$MUS" "$OUT/beatmap.json"
python3 "$HERE/audit_v2.py" manifest "$OUT/beatmap.json" "$OUT/assets_manifest.json"
# 1. extrait test (coup brillant -> portail -> casse -> lettres -> ENOS)
python3 "$HERE/edit_v2.py" --music "$MUS" --beatmap "$OUT/beatmap.json" --gunshot "$GUN" --from 9.0 --to 27.0 --out "$OUT/extrait_test.mp4"
# 2. master 1080x1920, 60 i/s, flou de mouvement sous-image
python3 "$HERE/edit_v2.py" --music "$MUS" --beatmap "$OUT/beatmap.json" --gunshot "$GUN" --out "$OUT/ENOS_ETO_Cosmico_Atomico_V2.mp4" --json "$OUT"
# 3. trois comparaisons flou ON / OFF (côte à côte)
for R in "8.75 10.0 coup_brillant" "14.6 16.2 portail" "18.9 20.5 casse"; do
  set -- $R
  python3 "$HERE/edit_v2.py" --music "$MUS" --beatmap "$OUT/beatmap.json" --from "$1" --to "$2" --out "$OUT/on_$3.mp4"
  python3 "$HERE/edit_v2.py" --music "$MUS" --beatmap "$OUT/beatmap.json" --from "$1" --to "$2" --out "$OUT/off_$3.mp4" --no-blur
  ffmpeg -y -v error -i "$OUT/off_$3.mp4" -i "$OUT/on_$3.mp4" -filter_complex "[0:v][1:v]hstack,scale=1080:-2[v]" -map "[v]" -map 1:a \
    -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac "$OUT/flou_OFF_gauche_ON_droite_$3.mp4"
  rm "$OUT/on_$3.mp4"* "$OUT/off_$3.mp4"*
done
# 4. mesure de la synchronisation des impacts sur le master
python3 "$HERE/audit_v2.py" sync "$OUT/ENOS_ETO_Cosmico_Atomico_V2.mp4" "$OUT/beatmap.json" "$OUT/timeline.json" "$OUT/sync.json"
# 5. aperçu léger 540x960
ffmpeg -y -v error -i "$OUT/ENOS_ETO_Cosmico_Atomico_V2.mp4" -vf scale=540:960 -r 30 -c:v libx264 -crf 26 -c:a aac -b:a 128k "$OUT/apercu_540p.mp4"
