#!/usr/bin/env bash
# O guarda-roupa: gera um .aseprite e uma folha por visual.
#
#     bash scripts/aseprite/guarda-roupa.sh
#
# Cada visual é uma combinação de cabelo, chapéu e fato. O .aseprite de cada um
# fica em `art/personagem/` com as camadas separadas, para se poder abrir e
# corrigir à mão; a folha fica em `client/public/assets/personagem/`, que é o
# que o jogo carrega.
#
# Porque é que são ficheiros gerados e não uma composição em tempo de execução:
# o contorno é **derivado da união das camadas**, e compor três imagens no
# browser daria uma figura com contorno à volta do cabelo por baixo do chapéu.
# Compor bem exigiria refazer o contorno a cada troca de roupa, no cliente, a
# cada frame. Doze PNG de 1,6 KB custam menos do que isso.
set -euo pipefail

cd "$(dirname "$0")/../.."
ASEPRITE="${ASEPRITE:-C:/Program Files/Aseprite/Aseprite.exe}"
ARTE="art/personagem"
FOLHAS="client/public/assets/personagem"
mkdir -p "$ARTE" "$FOLHAS"

# id · cabelo · chapéu · fato
VISUAIS=(
  "avatar cacheado nenhum carvao"
  "avatar-azul cacheado nenhum azul"
  "avatar-castanho cacheado nenhum castanho"
  "avatar-boina cacheado boina carvao"
  "avatar-cartola cacheado cartola azul"
  "avatar-curto curto nenhum carvao"
)

for linha in "${VISUAIS[@]}"; do
  read -r id cabelo chapeu fato <<<"$linha"
  dst="$ARTE/$id.aseprite"
  rm -f "$dst"
  "$ASEPRITE" -b \
    --script-param "dst=$dst" \
    --script-param "paleta=art/palette/kit.gpl" \
    --script scripts/aseprite/new-character.lua >/dev/null
  "$ASEPRITE" -b \
    --script-param "src=$dst" \
    --script-param "cabelo=$cabelo" \
    --script-param "chapeu=$chapeu" \
    --script-param "fato=$fato" \
    --script scripts/aseprite/draw-avatar.lua >/dev/null
  "$ASEPRITE" -b \
    --script-param "src=$dst" \
    --script-param "dst=$FOLHAS/$id.png" \
    --script scripts/aseprite/export-character.lua >/dev/null
  echo "$id: $cabelo · $chapeu · $fato"
done
