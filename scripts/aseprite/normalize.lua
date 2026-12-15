--[[
  Põe uma peça nas regras da folha de especificação.

  É o passo entre «apareceu uma imagem» e «isto entra no jogo», e faz quatro
  coisas que não são cosméticas:

  1. **Converte para indexado contra a paleta do projeto.** Uma peça com cores
     próprias lê-se como colada por cima, e é o defeito mais visível que há num
     conjunto. O Aseprite faz a conversão com o seu próprio arredondamento, que
     é melhor do que o meu.

  2. **Corta os meios-tons.** O material do lobby corta a 0,5 de alpha, por isso
     um pixel meio transparente vira uma franja à volta da peça. Aqui tudo o que
     não é opaco passa a transparente.

  3. **Apara a margem.** A peça é posicionada pelo pé no mundo; uma margem
     transparente em baixo põe a figura a flutuar sem se perceber porquê.

  4. **Guarda as duas formas.** O `.aseprite` com a paleta já carregada, para se
     abrir e corrigir à mão; o `.png` para o jogo.

  Correr:
    aseprite -b --script-param src=bruto.png --script-param dst=art/mercador
             --script-param paleta=art/palette/tiny-town.gpl
             --script scripts/aseprite/normalize.lua
]]

local src = app.params["src"]
local dst = app.params["dst"]
local paletaFicheiro = app.params["paleta"]
-- Opcional. A API da PixelLab tem um mínimo de 1024 px de área, por isso uma
-- peça de 16x24 tem de ser pedida ao dobro e reduzida aqui. Vizinho mais
-- próximo é a única redução que não inventa pixels — qualquer interpolação
-- devolveria os meios-tons que o passo seguinte existe para cortar.
local escala = tonumber(app.params["escala"] or "1")

if src == nil or dst == nil or paletaFicheiro == nil then
  print("faltam parâmetros: src, dst, paleta")
  return
end

local sprite = app.open(src)
if sprite == nil then
  print("não consegui abrir " .. src)
  return
end

-- Trabalha em RGBA para poder mexer no alpha antes de indexar.
if sprite.colorMode ~= ColorMode.RGB then
  app.command.ChangePixelFormat{ format = "rgb" }
end

if escala ~= 1 then
  app.command.SpriteSize{
    width = math.floor(sprite.width * escala),
    height = math.floor(sprite.height * escala),
    method = "nearest",
  }
end

-- 2. meios-tons fora, antes de qualquer outra coisa: indexar primeiro faria o
-- Aseprite escolher uma cor para pixels que vão acabar transparentes.
local cel = sprite.cels[1]
local imagem = cel.image
local cortados = 0

for it in imagem:pixels() do
  local valor = it()
  local a = app.pixelColor.rgbaA(valor)
  if a > 0 and a < 255 then
    if a < 128 then
      it(app.pixelColor.rgba(0, 0, 0, 0))
    else
      it(app.pixelColor.rgba(
        app.pixelColor.rgbaR(valor),
        app.pixelColor.rgbaG(valor),
        app.pixelColor.rgbaB(valor),
        255))
    end
    cortados = cortados + 1
  end
end

-- 3. apara
app.command.AutocropSprite()

-- 1. indexa contra a paleta do projeto
local paleta = Palette{ fromFile = paletaFicheiro }
if paleta == nil then
  print("não consegui ler a paleta " .. paletaFicheiro)
  sprite:close()
  return
end

sprite:setPalette(paleta)
app.command.ChangePixelFormat{ format = "indexed", dithering = "none" }

-- 4. as duas formas
sprite:saveAs(dst .. ".aseprite")
sprite:saveCopyAs(dst .. ".png")

print(string.format(
  "%s: %dx%d, %d pixels de meio-tom cortados, %d cores",
  dst, sprite.width, sprite.height, cortados, #sprite.palettes[1]))

sprite:close()
