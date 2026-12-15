--[[
  A sombra: o segundo cerebro, com corpo.

      Aseprite.exe -b --script-param dst=art/sombra/sombra.aseprite ^
                      --script scripts/aseprite/draw-sombra.lua

  O que ela e, e porque e que tem esta forma:

  A sombra e o bot que le os livros, a agenda e o plano, e diz o que la viu.
  Nao e um assistente numa caixa de texto — e uma presenca que anda atras da
  pessoa, e e essa diferenca que faz valer a pena ter um mundo.

  **Nao tem pernas nem boca.** Flutua e olha. Uma criatura com pernas pede uma
  marcha, e uma marcha a 20 pixeis em oito direccoes sao 32 quadros a desenhar
  para uma coisa que devia parecer que nao anda. O que ela tem e uma base que
  se desfaz em farrapos, e sao os farrapos que se mexem.

  **Dois olhos palidos e mais nada.** A unica luz dela. E o que a torna legivel
  a 20 pixeis: uma silhueta escura sem olhos e uma mancha.

  **Quatro quadros de flutuacao**, nao de passo: sobe um pixel, desce um, e os
  farrapos da base alternam. A diferenca entre «parado» e «a seguir-te» esta na
  velocidade com que os quadros passam, nao no desenho.
]]

local function param(nome, omissao)
  local v = app.params[nome]
  if v == nil or v == "" then return omissao end
  return v
end

local dst = param("dst", "art/sombra/sombra.aseprite")

-- A dormir: os olhos fecham-se e os farrapos ficam quietos. E a unica pose que
-- a sombra tem alem de flutuar, e existe porque o motor pede uma: quando a
-- pessoa se senta, o companheiro deita-se ao lado.
local DORMIR = param("dormir", "nao") == "sim"
local W, H = 24, 24
local QUADROS = 4

local function C(hex, a)
  return Color{ r = (hex >> 16) & 0xff, g = (hex >> 8) & 0xff, b = hex & 0xff, a = a or 255 }
end

local CORPO     = C(0x241f33)
local CORPO_LUZ = C(0x342c4a)
local ORLA      = C(0x161222)
local OLHO      = C(0xa8e6d8)
local OLHO_LUZ  = C(0xe4fbf5)
local BRILHO    = C(0x4a7f74, 90)

local spr = Sprite(W, H)
spr.filename = dst
while #spr.frames < QUADROS do spr:newFrame() end

local function px(img, x, y, c)
  if x >= 0 and y >= 0 and x < W and y < H then img:drawPixel(x, y, c) end
end

local function rect(img, x0, y0, x1, y1, c)
  for y = y0, y1 do for x = x0, x1 do px(img, x, y, c) end end
end

local function arred(img, x0, y0, x1, y1, c, r)
  r = r or 1
  for y = y0, y1 do
    for x = x0, x1 do
      local dx = math.min(x - x0, x1 - x)
      local dy = math.min(y - y0, y1 - y)
      if dx + dy >= r then px(img, x, y, c) end
    end
  end
end

-- A camada do halo fica por baixo: e o que separa a sombra do chao escuro da
-- noite, onde senao desaparecia por completo.
local halo = spr.layers[1]
halo.name = "halo"
local corpo = spr:newLayer(); corpo.name = "corpo"
local olhos = spr:newLayer(); olhos.name = "olhos"

local CX = 12
local TOPO = 5     -- o alto da cabeca, parado
local BASE = 18    -- onde os farrapos comecam

-- Os farrapos da base, por quadro. Cada numero e quanto aquela coluna desce.
-- Sao irregulares de proposito: uma franja regular le-se como uma saia.
local FARRAPOS = {
  { 2, 4, 1, 3, 2, 4, 1, 3 },
  { 3, 2, 4, 1, 3, 2, 4, 1 },
  { 1, 3, 2, 4, 1, 3, 2, 4 },
  { 4, 1, 3, 2, 4, 1, 3, 2 },
}

for f = 1, QUADROS do
  local sobe = (f == 2 or f == 4) and -1 or 0

  local imgHalo = Image(W, H, ColorMode.RGB)
  local imgCorpo = Image(W, H, ColorMode.RGB)
  local imgOlhos = Image(W, H, ColorMode.RGB)

  -- O halo, com a luz a cair do centro para fora em tres degraus.
  --
  -- Em degrau unico lia-se como um anel: o corpo tapa o meio e o que sobrava
  -- era um aro de espessura constante a toda a volta. Tres degraus dao um
  -- brilho que se desvanece, que e o que um halo e.
  for y = TOPO + sobe - 3, BASE + sobe + 5 do
    for x = CX - 9, CX + 9 do
      local dx = (x - CX) / 9
      local dy = (y - (TOPO + sobe + 7)) / 10
      local d = dx * dx + dy * dy
      if d <= 1 then
        px(imgHalo, x, y, Color{
          r = BRILHO.red, g = BRILHO.green, b = BRILHO.blue,
          a = math.floor(BRILHO.alpha * (1 - d) * 1.1),
        })
      end
    end
  end

  -- o corpo: uma gota de cima arredondada
  arred(imgCorpo, CX - 5, TOPO + sobe, CX + 5, BASE - 1 + sobe, CORPO, 3)
  rect(imgCorpo, CX - 3, TOPO + sobe + 1, CX - 1, TOPO + sobe + 1, CORPO_LUZ)

  -- os farrapos
  local linha = FARRAPOS[f]
  for i = 0, 7 do
    local x = CX - 4 + i
    for y = BASE + sobe, BASE + sobe + linha[i + 1] - 1 do
      px(imgCorpo, x, y, CORPO)
    end
  end

  -- Nao se desenha sombra no chao aqui. O motor ja lhe poe uma (`buddySprite.
  -- shadow`), e a que estava pintada na folha ficava uma barra escura solta
  -- por baixo da criatura — lia-se como uma prateleira, nao como sombra.
  -- A `ORLA` fica, para o dia em que houver contorno a serio.

  -- os olhos, as unicas duas luzes
  if DORMIR then
    -- Fechados: um traco de dois pixeis, mais apagado. Olhos fechados a 24
    -- pixeis sao dois tracos; qualquer coisa mais e uma careta.
    for _, dx in ipairs({ -2, 2 }) do
      px(imgOlhos, CX + dx - 1, TOPO + sobe + 6, OLHO)
      px(imgOlhos, CX + dx, TOPO + sobe + 6, OLHO)
    end
  else
    for _, dx in ipairs({ -2, 2 }) do
      px(imgOlhos, CX + dx, TOPO + sobe + 5, OLHO)
      px(imgOlhos, CX + dx, TOPO + sobe + 6, OLHO)
      px(imgOlhos, CX + dx, TOPO + sobe + 5, OLHO_LUZ)
    end
  end

  spr:newCel(halo, f, imgHalo, Point(0, 0))
  spr:newCel(corpo, f, imgCorpo, Point(0, 0))
  spr:newCel(olhos, f, imgOlhos, Point(0, 0))
end

spr:saveAs(dst)
print(string.format("sombra: %dx%d, %d quadros -> %s", W, H, QUADROS, dst))
