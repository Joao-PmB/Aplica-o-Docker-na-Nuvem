#!/usr/bin/env bash
# Gera apresentacao/Apresentacao_Encurtador_G5.pdf a partir de index.html.
# Requisitos: firefox (modo headless) e ImageMagick (magick).
set -euo pipefail
cd "$(dirname "$0")"
TOTAL=$(grep -c '<section class="slide' index.html)
TMP=$(mktemp -d)
PROFILE=$(mktemp -d)
trap 'rm -rf "$TMP" "$PROFILE"' EXIT
URL="file://$(pwd)/index.html"
for i in $(seq 1 "$TOTAL"); do
  printf -v n '%02d' "$i"
  firefox --headless --no-remote --profile "$PROFILE" --window-size=1920,1080 \
          --screenshot "$TMP/s$n.png" "$URL?export#$i" >/dev/null 2>&1
  echo "slide $i/$TOTAL"
done
magick "$TMP"/s*.png -quality 92 Apresentacao_Encurtador_G5.pdf
echo "OK: apresentacao/Apresentacao_Encurtador_G5.pdf"
