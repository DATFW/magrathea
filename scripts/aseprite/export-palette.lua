--[[
  Extrai a paleta canónica do projeto a partir do atlas.

  O atlas do Kenney é um PNG indexado: a paleta está **dentro do ficheiro**, com
  34 cores. Tirá-la de lá em vez de a escrever à mão tem uma razão prática — uma
  lista à mão fica desactualizada em silêncio no dia em que o atlas mudar, e o
  desencontro de paleta é o defeito mais visível que existe num conjunto de
  peças.

  Gera dois ficheiros:

  · `.gpl`  — para abrir no Aseprite e desenhar com ela;
  · `.png`  — uma tira de um pixel por cor, que é o formato que a PixelLab
              aceita em `color_image` para **impor** a paleta à geração.

  Correr:
    aseprite -b --script-param atlas=... --script-param saida=...
             --script scripts/aseprite/export-palette.lua
]]

local atlas = app.params["atlas"]
local saida = app.params["saida"]

if atlas == nil or saida == nil then
  print("faltam parâmetros: atlas e saida")
  return
end

local sprite = app.open(atlas)
if sprite == nil then
  print("não consegui abrir " .. atlas)
  return
end

local paleta = sprite.palettes[1]
local total = #paleta
print("cores no atlas: " .. total)

-- A paleta para o Aseprite.
paleta:saveAs(saida .. ".gpl")

-- A tira de cores para a PixelLab. Um pixel por cor, sem repetições e sem
-- transparência: o que a API quer é a lista, não um desenho.
local tira = Sprite(total, 1, ColorMode.RGB)
local imagem = tira.cels[1].image

for i = 0, total - 1 do
  local cor = paleta:getColor(i)
  imagem:drawPixel(i, 0, Color{ r = cor.red, g = cor.green, b = cor.blue, a = 255 })
end

tira:saveAs(saida .. ".png")
tira:close()
sprite:close()

print("escritos: " .. saida .. ".gpl e " .. saida .. ".png")
