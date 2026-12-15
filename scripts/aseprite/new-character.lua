--[[
  Cria o ficheiro-andaime da personagem, com camadas e direcções.

      Aseprite.exe -b --script-param dst=art/personagem/avatar.aseprite ^
                      --script-param paleta=art/palette/kit.gpl ^
                      --script scripts/aseprite/new-character.lua

  Porque é que isto é um andaime e não um desenho: o desenho é à mão, e é esse
  o ponto — é para isso que o Aseprite serve e é o que permite o detalhe que um
  gerador não dá (cabelo cacheado, barba, um fato). O que o script faz é a
  parte chata e errável: abrir o tamanho certo, criar as camadas com os nomes
  certos, pôr os 16 quadros nas quatro direcções, prender as etiquetas e
  carregar a paleta do mundo.

  A especificação vem de medir o `ethan.png` da referência, não de a imaginar:
  quadros de 32x32, quatro direcções, quatro quadros de andar cada uma. A
  primeira personagem deste projeto tinha 11x22 e estava parada — um terço da
  resolução, sem animação nenhuma. Não era estilo, era especificação.

  As camadas existem para se poder trocar uma peça sem redesenhar a pessoa:
  mudar de fato não devia obrigar a redesenhar a barba.
]]

local function param(nome, omissao)
  local v = app.params[nome]
  if v == nil or v == "" then return omissao end
  return v
end

local dst = param("dst", "art/personagem/personagem.aseprite")
local paleta = param("paleta", "art/palette/kit.gpl")
local largura = tonumber(param("largura", "32"))
local altura = tonumber(param("altura", "32"))

-- As quatro direcções, pela ordem em que uma folha de sprites costuma vir:
-- de frente primeiro, porque é a que se desenha primeiro e serve de referência
-- às outras três.
local DIRECCOES = { "sul", "oeste", "este", "norte" }
local QUADROS = 4

-- De baixo para cima. A ordem importa: a barba tapa o queixo, a roupa tapa o
-- corpo, o chapéu tapa o cabelo. Desenhar com elas trocadas dá um fato por
-- baixo da pele.
local CAMADAS = {
  { nome = "sombra", nota = "a mancha no chao; fica por baixo de tudo" },
  { nome = "pele", nota = "corpo e cabeca" },
  { nome = "olhos", nota = "separados para a expressao se mudar sozinha" },
  { nome = "barba", nota = "tapa o queixo" },
  { nome = "roupa", nota = "o fato" },
  { nome = "cabelo", nota = "cacheado" },
  { nome = "chapeu", nota = "opcional; tapa o cabelo" },
  { nome = "acessorio", nota = "oculos, pasta, o que houver" },
}

local spr = Sprite(largura, altura)
spr.filename = dst

-- A paleta do mundo, para a personagem nascer da cor dele.
local ok = pcall(function()
  spr:setPalette(Palette{ fromFile = paleta })
end)
if not ok then
  print("aviso: nao consegui carregar a paleta " .. paleta)
end

-- Os 16 quadros: quatro por direcção.
local total = #DIRECCOES * QUADROS
while #spr.frames < total do
  spr:newFrame()
end

-- Uma etiqueta por direcção, para o motor pedir "andar para sul" e não
-- "quadros 1 a 4" — um intervalo escrito à mão desalinha-se no dia em que
-- alguém acrescentar um quadro.
for i, direccao in ipairs(DIRECCOES) do
  local de = (i - 1) * QUADROS + 1
  local ate = de + QUADROS - 1
  local tag = spr:newTag(de, ate)
  tag.name = "andar-" .. direccao
  tag.aniDir = AniDir.FORWARD
end

-- As camadas. A primeira do sprite já existe: reaproveita-se em vez de ficar
-- uma "Layer 1" vazia no fundo do ficheiro.
for i, camada in ipairs(CAMADAS) do
  local lay
  if i == 1 then
    lay = spr.layers[1]
  else
    lay = spr:newLayer()
  end
  lay.name = camada.nome
  lay.data = camada.nota
end

-- O guia de proporções, por cima de tudo e desligado.
--
-- Não é arte: são três linhas que dizem onde fica a linha dos olhos, a cintura
-- e o chão, para as quatro direcções ficarem à mesma altura. Desenhar quatro
-- vistas da mesma pessoa sem guia é a forma mais rápida de ter quatro pessoas
-- diferentes.
local guia = spr:newLayer()
guia.name = "guia"
guia.data = "linhas de proporcao; desligar antes de exportar"
guia.isVisible = false

local linhaOlhos = math.floor(altura * 0.34)
local linhaCintura = math.floor(altura * 0.60)
local linhaChao = altura - 2

local img = Image(largura, altura, ColorMode.RGB)
local cor = Color{ r = 255, g = 80, b = 80, a = 110 }
for x = 0, largura - 1 do
  img:drawPixel(x, linhaOlhos, cor)
  img:drawPixel(x, linhaCintura, cor)
  img:drawPixel(x, linhaChao, cor)
end
-- O eixo vertical: sem ele a figura sai torta de uma direcção para a outra.
for y = 0, altura - 1 do
  img:drawPixel(math.floor(largura / 2), y, cor)
end

for f = 1, total do
  spr:newCel(guia, f, img, Point(0, 0))
end

spr:saveAs(dst)

print(string.format(
  "andaime: %dx%d, %d quadros, %d direccoes, %d camadas -> %s",
  largura, altura, total, #DIRECCOES, #CAMADAS + 1, dst
))
