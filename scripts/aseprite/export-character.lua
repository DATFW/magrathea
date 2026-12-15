--[[
  Exporta a personagem para a folha que o jogo carrega.

      Aseprite.exe -b --script-param src=art/personagem/avatar.aseprite ^
                      --script-param dst=client/public/assets/chars/avatar.png ^
                      --script scripts/aseprite/export-character.lua

  O que faz, e porquê cada passo:

  - **desliga o guia**. É uma camada de linhas de proporção e não é arte; sair
    na folha seria pôr réguas vermelhas em cima da personagem;
  - **achata as camadas visíveis**. O jogo quer uma imagem por quadro, não oito
    camadas — a separação existe para desenhar, não para correr;
  - **corta os meios-tons**. O material do jogo usa `alphaTest`: um pixel com
    alpha a meio não fica translúcido, fica uma franja suja à volta da figura;
  - **grava em grelha de 4 por 4**, uma linha por direcção, na ordem das
    etiquetas. É a mesma forma do `ethan.png` da referência, e é a forma que o
    motor sabe ler sem metadados à parte.
]]

local function param(nome, omissao)
  local v = app.params[nome]
  if v == nil or v == "" then return omissao end
  return v
end

local src = param("src", "art/personagem/avatar.aseprite")
local dst = param("dst", "client/public/assets/chars/avatar.png")

local spr = app.open(src)
if spr == nil then
  print("erro: nao abri " .. src)
  return
end

app.activeSprite = spr

-- Fora o guia, e qualquer camada marcada como auxiliar.
local escondidas = 0
for _, lay in ipairs(spr.layers) do
  if lay.name == "guia" then
    lay.isVisible = false
    escondidas = escondidas + 1
  end
end

-- Uma cópia achatada, para não estragar o ficheiro de trabalho.
local plano = Sprite(spr)
app.activeSprite = plano
app.command.FlattenLayers{ visibleOnly = true }

-- Meios-tons fora: o `alphaTest` do lobby descarta a meio, e um alpha
-- intermédio vira franja. Tudo o que não for opaco passa a transparente.
for _, cel in ipairs(plano.cels) do
  local img = cel.image
  for it in img:pixels() do
    local p = it()
    local a = app.pixelColor.rgbaA(p)
    if a > 0 and a < 255 then
      if a < 128 then
        it(app.pixelColor.rgba(0, 0, 0, 0))
      else
        it(app.pixelColor.rgba(
          app.pixelColor.rgbaR(p),
          app.pixelColor.rgbaG(p),
          app.pixelColor.rgbaB(p),
          255
        ))
      end
    end
  end
end

-- A grelha: quatro colunas (os quadros do passo) por quatro linhas (as
-- direcções). Sem espaçamento, para o motor poder calcular o rectângulo de
-- cada quadro com uma multiplicação.
app.command.ExportSpriteSheet{
  ui = false,
  type = SpriteSheetType.ROWS,
  columns = 4,
  textureFilename = dst,
  trimSprite = false,
  trim = false,
  extrude = false,
  openGenerated = false,
}

print(string.format(
  "exportado: %d quadros, %d camadas escondidas -> %s",
  #plano.frames, escondidas, dst
))
