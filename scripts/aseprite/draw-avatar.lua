--[[
  Desenha a personagem dentro do andaime: pele, olhos, barba, fato e cabelo,
  nas quatro direccoes e nos quatro quadros de andar.

      Aseprite.exe -b --script-param src=art/personagem/avatar.aseprite ^
                      --script scripts/aseprite/draw-avatar.lua

  Porque e que isto e codigo e nao um desenho a mao: a mesma pessoa tem de
  existir quatro vezes, com quatro quadros cada, e tem de ficar alinhada entre
  elas. A mao e melhor a decidir a forma; o codigo e melhor a repeti-la 16
  vezes sem a entortar. O ficheiro continua a ser um .aseprite com as camadas
  separadas — abrir, pegar no lapis e corrigir uma madeixa e o caminho normal.

  A pessoa: cabelo cacheado, pele clara/morena, barba, veste-se de fato.

  ── o que faz a diferenca entre isto e um quadrado com cores ────────────────

  Medido contra os sprites de 32px da geracao de 2010, que foi a referencia
  pedida. Cinco coisas, por ordem de quanto pesam:

  1. **a cara nao pode ser uma laje**. E a primeira de todas, e custou duas
     tentativas: com a cabeca a dez pixeis e o cabelo so por cima, sobrava um
     rectangulo de pele de seis filas por dez colunas, e nada que se la ponha
     enche aquilo. A cabeca tem oito, o cabelo desce pelos lados, e a janela
     da cara fica em seis — a medida em que um olho, um nariz e uma barba se
     tocam e formam um rosto em vez de flutuarem.
  2. **contorno escuro** em toda a silhueta. Sem ele um fato escuro desaparece
     na pedra da praca. E derivado do desenho, nao pintado a mao.
  3. **cantos comidos**. Cabeca, tronco e sapatos sao rectangulos a que se
     tiram os cantos; sem isso tudo le-se como caixas.
  4. **vao entre as pernas**. Duas pernas coladas sao um bloco com sapatos.
     Ha dois pixeis de vazio entre elas, e e o contorno que entra la.
  5. **silhueta irregular no cabelo**. Bossas de alturas alternadas; nenhuma
     aresta longa no topo.
  6. **tres tons por material**. Um tom chapado e uma mancha.

  ── as medidas, numa coluna so ──────────────────────────────────────────────

  Quatro vistas da mesma pessoa divergem se cada uma tiver as suas medidas.
  Estao todas aqui em cima, e as vistas so decidem **o que se ve**, nunca onde.
]]

local function param(nome, omissao)
  local v = app.params[nome]
  if v == nil or v == "" then return omissao end
  return v
end

local src = param("src", "art/personagem/avatar.aseprite")

-- O visual. São três escolhas, e é delas que sai o guarda-roupa: um fato não
-- obriga a redesenhar a barba, e um chapéu não obriga a redesenhar o fato. É
-- a mesma razão por que as camadas existem.
local CABELO_ESTILO = param("cabelo", "cacheado")  -- cacheado | curto
local CHAPEU = param("chapeu", "nenhum")           -- nenhum | boina | cartola
local FATO = param("fato", "carvao")               -- carvao | azul | castanho

local spr = app.open(src)
if spr == nil then error("nao abri " .. src) end

local W, H = spr.width, spr.height

local function C(hex)
  return Color{ r = (hex >> 16) & 0xff, g = (hex >> 8) & 0xff, b = hex & 0xff, a = 255 }
end

local PELE       = C(0xc98d62)
local PELE_LUZ   = C(0xe3aa7d)
local PELE_SOM   = C(0x9c6844)
local CABELO     = C(0x2b1f18)
local CABELO_LUZ = C(0x4a3729)
local BARBA      = C(0x3a2a1e)
local BARBA_LUZ  = C(0x513c2b)
-- Os fatos. Três tons cada, e o das calças um passo abaixo do casaco: um fato
-- inteiro de uma cor só lê-se como um macacão.
local FATOS = {
  carvao   = { 0x343b4d, 0x454e65, 0x222736, 0x272c3a, 0x343b4d },
  azul     = { 0x2b3f63, 0x3a537f, 0x1c2a44, 0x223350, 0x2b3f63 },
  castanho = { 0x4a3a2a, 0x5f4b36, 0x32271c, 0x3b2e21, 0x4a3a2a },
}
local T = FATOS[FATO] or FATOS.carvao
local CASACO     = C(T[1])
local CASACO_LUZ = C(T[2])
local CASACO_SOM = C(T[3])
local CALCA      = C(T[4])
local CALCA_LUZ  = C(T[5])
local FELTRO     = C(0x1d1a24)
local FELTRO_LUZ = C(0x2b2733)
local BOINA      = C(0x5a2b2b)
local BOINA_LUZ  = C(0x743838)
local BOINA_SOM  = C(0x3c1c1c)
local CAMISA     = C(0xe8e6e0)
local GRAVATA    = C(0x7a2e3a)
local SAPATO     = C(0x15151b)
local OLHO       = C(0x191922)
local CONTORNO   = C(0x12101a)
local SOMBRA     = Color{ r = 0, g = 0, b = 0, a = 70 }

-- ── pinceis ─────────────────────────────────────────────────────────────────

local function Img() return Image(W, H, ColorMode.RGB) end

local function px(img, x, y, c)
  if x >= 0 and y >= 0 and x < W and y < H then img:drawPixel(x, y, c) end
end

local function rect(img, x0, y0, x1, y1, c)
  for y = y0, y1 do for x = x0, x1 do px(img, x, y, c) end end
end

--- Um rectangulo com `r` pixeis comidos a cada canto.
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

local function elipse(img, cx, cy, rx, ry, c)
  for y = cy - ry, cy + ry do
    for x = cx - rx, cx + rx do
      local a, b = (x - cx) / rx, (y - cy) / ry
      if a * a + b * b <= 1.02 then px(img, x, y, c) end
    end
  end
end

-- ── as medidas ──────────────────────────────────────────────────────────────

local CX = 16             -- eixo vertical
-- A cabeca tem oito pixeis de largura e nao dez, e e a medida que mais pesa
-- no resultado. A dez, com o cabelo so por cima, a cara era uma laje de pele
-- de seis filas com dois pontos la dentro: o boneco lia-se como um bloco de
-- madeira com barba. A oito, com o cabelo a descer pelos lados, sobra uma
-- janela de seis para a cara — e seis e o que chega para olhos, nariz e barba
-- sem nada ficar a boiar.
local CAB_X0, CAB_X1 = 12, 19
local CARA_X0, CARA_X1 = 13, 18   -- a janela da cara, entre as madeixas
local CABELO_TOPO = 4     -- onde comecam as bossas
local CAB_Y0, CAB_Y1 = 7, 16
-- As filas da cara, de cima para baixo: testa (9), olhos (10 e 11), macas e
-- nariz (12 e 13), bigode (14), maxilar (15), queixo (16). Os olhos ocupam
-- duas filas de proposito: a um pixel sao pontos, e um ponto nao olha.
local Y_FRANJA = 9        -- onde o cabelo larga a testa
local Y_OLHOS = 10
local Y_BARBA = 14        -- o bigode; o queixo acaba em CAB_Y1
local Y_PESCOCO = 17
local TRO_Y0, TRO_Y1 = 18, 24
local PER_Y0, PER_Y1 = 25, 29
local Y_SAPATO = 30
local CHAO = 31

-- O ciclo: contacto, passo, contacto, passo. O corpo sobe um pixel nos passos
-- — sem isso a pessoa desliza em vez de andar. O lado alterna, senao manca.
local SOBE = { 0, -1, 0, -1 }
local LADO = { 0, 1, 0, -1 }

local function camada(nome)
  for _, l in ipairs(spr.layers) do
    if l.name == nome then return l end
  end
  error("falta a camada " .. nome)
end

local contorno = nil
for _, l in ipairs(spr.layers) do
  if l.name == "contorno" then contorno = l end
end
if contorno == nil then
  contorno = spr:newLayer()
  contorno.name = "contorno"
  contorno.data = "derivado do desenho; refazer com draw-avatar.lua"
  contorno.stackIndex = 2
end

local L = {
  sombra = camada("sombra"),
  pele = camada("pele"),
  olhos = camada("olhos"),
  barba = camada("barba"),
  roupa = camada("roupa"),
  cabelo = camada("cabelo"),
  chapeu = camada("chapeu"),
}

-- ── pecas ───────────────────────────────────────────────────────────────────

--- O cabelo: o alto da cabeca. Dois estilos, a mesma assinatura.
---
--- No cacheado o contorno e que faz o trabalho: bossas de uma ou duas alturas,
--- alternadas de forma irregular. Nenhuma aresta longa no topo, e e isso que
--- se le como caracol antes de qualquer sombreado interior. O volume vem
--- depois, de pontos de luz soltos pela massa — uma fila de luz le-se como uma
--- risca, pontos soltos leem-se como caracois.
---
--- No curto a silhueta e quase recta e o volume vem todo de dentro. Sao duas
--- pessoas diferentes com a mesma cara, que e o ponto de se poder mudar de
--- cabelo.
local function cabelo(img, topo, base)
  if CABELO_ESTILO == "curto" then
    arred(img, CAB_X0, topo + 2, CAB_X1, base, CABELO, 1)
    rect(img, CAB_X0 + 1, topo + 2, CAB_X1 - 1, topo + 2, CABELO_LUZ)
    return
  end
  arred(img, CAB_X0, topo + 2, CAB_X1, base, CABELO, 1)
  local alturas = { 1, 2, 1, 2, 2, 1, 2, 1 }
  for i = 0, CAB_X1 - CAB_X0 do
    local x = CAB_X0 + i
    local h = alturas[(i % #alturas) + 1]
    for y = topo + 2 - h, topo + 1 do px(img, x, y, CABELO) end
  end
  local luzes = { { 1, 0 }, { 3, -1 }, { 5, 0 }, { 6, 1 }, { 2, 2 }, { 4, 1 } }
  for _, l in ipairs(luzes) do px(img, CAB_X0 + l[1], topo + 2 + l[2], CABELO_LUZ) end
end

--- As madeixas dos lados, que sao o que da uma cara em vez de uma laje.
---
--- Acabam a altura dos olhos. Descer ate ao queixo faz da cara um buraco
--- dentro de um capuz preto — e foi o que aconteceu a primeira vez, porque de
--- longe o cabelo e o contorno sao a mesma mancha escura.
local function madeixas(img, cy0, ate)
  for y = cy0 + 2, ate do
    px(img, CAB_X0, y, CABELO)
    px(img, CAB_X1, y, CABELO)
  end
  px(img, CAB_X0, ate, CABELO_LUZ)
  px(img, CAB_X1, ate, CABELO_LUZ)
end

--- O chapeu, por cima do cabelo.
---
--- Desenha-se na sua propria camada para se poder tirar sem mexer no cabelo,
--- que e a razao de a camada existir desde o andaime. Nenhum deles tapa a
--- cara: um chapeu que esconde a pessoa e um capacete.
local function chapeu(img, x0, x1, topo)
  if CHAPEU == "boina" then
    -- A boina tem de **cobrir** o cabelo, e nao assentar nele: as bossas do
    -- cacheado sobem ate `topo`, e uma boina que comece abaixo disso deixa-as
    -- espetadas por cima e le-se como uma fita na testa.
    --
    -- Tres filas de copa e uma de fita, e nao seis de copa: a primeira versao
    -- era alta como um balde e lia-se como um fez. Cai para um lado, e e a
    -- inclinacao que a distingue de uma tampa — o rabinho sai a esquerda e a
    -- copa desce um pixel desse lado.
    arred(img, x0 - 1, topo - 1, x1, topo + 1, BOINA, 1)
    px(img, x0 - 1, topo + 2, BOINA)                      -- a queda, a esquerda
    rect(img, x0, topo - 1, x1 - 3, topo - 1, BOINA_LUZ)  -- a luz no alto
    px(img, x0 - 2, topo, BOINA)                          -- o rabinho
    rect(img, x0 - 1, topo + 2, x1, topo + 2, BOINA_SOM)  -- a fita
  elseif CHAPEU == "cartola" then
    -- A aba sai um pixel para cada lado do cone da cabeca, e a copa sobe tres
    -- filas. E a unica peca que sai do rectangulo da figura, e e por isso que
    -- se ve de longe.
    rect(img, x0 - 2, topo + 3, x1 + 2, topo + 4, FELTRO)
    rect(img, x0 - 2, topo + 3, x1 + 2, topo + 3, FELTRO_LUZ)
    arred(img, x0 + 1, topo - 3, x1 - 1, topo + 2, FELTRO, 1)
    rect(img, x0 + 2, topo - 3, x1 - 2, topo - 3, FELTRO_LUZ)
    -- a fita
    rect(img, x0 + 1, topo + 1, x1 - 1, topo + 1, C(0x15121a))
  end
end

--- O casaco: ombros com queda, lapela, e os bracos a balancar ao contrario
--- das pernas.
local function casaco(img, y0, y1, frente, lado)
  -- os ombros caem: a fila de cima e mais estreita um pixel de cada lado
  rect(img, CAB_X0 + 1, y0, CAB_X1 - 1, y0, CASACO)
  arred(img, CAB_X0, y0 + 1, CAB_X1, y1, CASACO, 1)
  rect(img, CAB_X0 + 2, y0, CAB_X1 - 2, y0, CASACO_LUZ)

  -- os bracos, um pixel a frente e outro atras conforme o passo
  local be = y0 + 1 - math.min(lado, 0)
  local bd = y0 + 1 + math.min(lado, 0)
  rect(img, CAB_X0 - 1, be, CAB_X0 - 1, y1 - 1, CASACO_SOM)
  rect(img, CAB_X1 + 1, bd, CAB_X1 + 1, y1 - 1, CASACO_SOM)
  -- as maos, que sao maos: a primeira versao punha-lhes a cor da camisa e de
  -- longe o homem andava de luvas brancas
  px(img, CAB_X0 - 1, y1 - 1, PELE_SOM)
  px(img, CAB_X1 + 1, y1 - 1, PELE_SOM)

  if frente then
    rect(img, CX - 1, y0, CX, y0 + 1, CAMISA)      -- a camisa ao pescoco
    -- as lapelas, que sao o que diz «fato» e nao «camisola»
    px(img, CX - 2, y0 + 1, CASACO_LUZ)
    px(img, CX + 1, y0 + 1, CASACO_LUZ)
    px(img, CX - 3, y0 + 2, CASACO_LUZ)
    px(img, CX + 2, y0 + 2, CASACO_LUZ)
    rect(img, CX - 1, y0 + 2, CX, y1 - 3, GRAVATA) -- a gravata
    px(img, CX - 1, y1 - 2, GRAVATA)               -- o bico, de lado
  end
end

--- As pernas, com dois pixeis de vao entre elas.
---
--- O vao e o ponto: e por ali que o contorno entra, e sem ele as duas pernas
--- e os dois sapatos sao um bloco escuro unico. `lado` poe uma a frente da
--- outra; a que vai a frente levanta o sapato um pixel.
local function pernas(img, y0, lado, perfil)
  local de = perfil and lado * 2 or lado
  local esq = { x = CAB_X0 + 1 + de, levanta = lado > 0 and 1 or 0 }
  local dir = { x = CAB_X1 - 2 - de, levanta = lado < 0 and 1 or 0 }
  for _, p in ipairs({ esq, dir }) do
    rect(img, p.x, y0, p.x + 1, PER_Y1 - p.levanta, CALCA)
    px(img, p.x, y0, CALCA_LUZ)
    rect(img, p.x, Y_SAPATO - p.levanta,
              p.x + 1 + (perfil and 1 or 0), Y_SAPATO - p.levanta, SAPATO)
  end
end

--- O contorno, derivado da uniao das camadas.
local function orlar(imgs)
  local cheio = {}
  for _, nome in ipairs({ "pele", "olhos", "barba", "roupa", "cabelo", "chapeu" }) do
    local img = imgs[nome]
    for y = 0, H - 1 do
      for x = 0, W - 1 do
        if img:getPixel(x, y) & 0xff000000 ~= 0 then cheio[y * W + x] = true end
      end
    end
  end
  local orla = Img()
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      if not cheio[y * W + x] then
        if cheio[y * W + x - 1] or cheio[y * W + x + 1]
           or cheio[(y - 1) * W + x] or cheio[(y + 1) * W + x] then
          px(orla, x, y, CONTORNO)
        end
      end
    end
  end
  return orla
end

-- ── as quatro vistas ────────────────────────────────────────────────────────

local function vista(direccao, f)
  local sobe, lado = SOBE[f], LADO[f]
  local imgs = {
    sombra = Img(), pele = Img(), olhos = Img(),
    barba = Img(), roupa = Img(), cabelo = Img(), chapeu = Img(),
  }

  -- a sombra fica no chao: nao sobe com o corpo
  elipse(imgs.sombra, CX, CHAO - 1, 6, 2, SOMBRA)

  local cy0, cy1 = CAB_Y0 + sobe, CAB_Y1 + sobe
  local ty0, ty1 = TRO_Y0 + sobe, TRO_Y1 + sobe
  local perfil = (direccao == "oeste" or direccao == "este")

  -- a cabeca, com dois pixeis comidos a cada canto: um oval e nao uma caixa
  arred(imgs.pele, CAB_X0, cy0, CAB_X1, cy1, PELE, 2)
  rect(imgs.pele, CX - 1, cy1 + 1, CX + 1, ty0 - 1, PELE_SOM) -- o pescoco

  casaco(imgs.roupa, ty0, ty1, direccao == "sul", lado)
  pernas(imgs.roupa, PER_Y0 + sobe, lado, perfil)

  if direccao == "sul" then
    cabelo(imgs.cabelo, CABELO_TOPO + sobe, Y_FRANJA + sobe - 1)
    madeixas(imgs.cabelo, cy0, Y_OLHOS + sobe + 1)
    -- a franja desce em bico nos cantos da testa: sao as sobrancelhas sem as
    -- desenhar, e duas filas mais abaixo ficam os olhos
    px(imgs.cabelo, CARA_X0, Y_FRANJA + sobe, CABELO)
    px(imgs.cabelo, CARA_X1, Y_FRANJA + sobe, CABELO)

    for _, x in ipairs({ CARA_X0 + 1, CARA_X1 - 1 }) do
      px(imgs.olhos, x, Y_OLHOS + sobe, OLHO)
      px(imgs.olhos, x, Y_OLHOS + sobe + 1, OLHO)
    end

    px(imgs.pele, CX, Y_OLHOS + sobe + 2, PELE_SOM) -- o nariz

    -- A barba, por filas: bigode estreito, maxilar a toda a largura, queixo a
    -- fechar. Um rectangulo de barba le-se como uma caixa presa a cara, e a
    -- versao anterior tinha exactamente isso.
    local y = Y_BARBA + sobe
    rect(imgs.barba, CARA_X0 + 1, y, CARA_X1 - 1, y, BARBA)
    rect(imgs.barba, CARA_X0, y + 1, CARA_X1, y + 1, BARBA)
    rect(imgs.barba, CARA_X0 + 1, y + 2, CARA_X1 - 1, y + 2, BARBA)
    rect(imgs.barba, CX - 1, y + 2, CX, y + 2, BARBA_LUZ)
    -- as patilhas, a ligar as madeixas a barba
    for _, x in ipairs({ CAB_X0, CAB_X1 }) do
      rect(imgs.barba, x, Y_OLHOS + sobe + 2, x, y, BARBA)
    end

  elseif direccao == "norte" then
    -- De costas e cabelo ate a nuca, e mais nada — mas e esta a vista que se
    -- ve mais tempo, porque e a de quem se afasta. Toda escura, o homem e uma
    -- mancha: por isso leva luz espalhada pelos caracois e o colarinho da
    -- camisa a aparecer entre o cabelo e o casaco.
    cabelo(imgs.cabelo, CABELO_TOPO + sobe, Y_FRANJA + sobe - 1)
    rect(imgs.cabelo, CAB_X0, cy0 + 2, CAB_X1, cy1 - 2, CABELO)
    rect(imgs.cabelo, CAB_X0 + 1, cy1 - 1, CAB_X1 - 1, cy1 - 1, CABELO)
    local luzes = { { 1, 3 }, { 4, 2 }, { 6, 4 }, { 2, 5 }, { 5, 6 }, { 3, 7 } }
    for _, l in ipairs(luzes) do px(imgs.cabelo, CAB_X0 + l[1], cy0 + l[2], CABELO_LUZ) end
    px(imgs.roupa, CX - 1, ty0, CAMISA)
    px(imgs.roupa, CX, ty0, CAMISA)

  else
    -- De perfil. `s` e +1 a olhar para este e -1 para oeste: tudo o que e cara
    -- fica do lado de `s`, tudo o que e nuca do lado oposto. Todas as medidas
    -- aqui sao contadas a partir da linha da cara, e e por isso que as duas
    -- vistas sao a mesma pessoa e nao duas pessoas parecidas.
    --
    -- De lado o cabelo tem de descer pela nuca: a versao anterior punha-o so
    -- no alto da cabeca, e via-se um ovo de pele com um olho encostado a borda.
    local s = (direccao == "este") and 1 or -1
    local cara = (s > 0) and CAB_X1 or CAB_X0
    local nuca = (s > 0) and CAB_X0 or CAB_X1
    local function col(img, a, b, y0, y1, c)
      rect(img, math.min(a, b), y0, math.max(a, b), y1, c)
    end

    cabelo(imgs.cabelo, CABELO_TOPO + sobe, Y_FRANJA + sobe - 1)
    col(imgs.cabelo, nuca, nuca + s, cy0 + 2, Y_BARBA + sobe, CABELO)
    px(imgs.cabelo, nuca + s, Y_FRANJA + sobe + 1, CABELO_LUZ)
    col(imgs.cabelo, cara, cara - s, Y_FRANJA + sobe, Y_FRANJA + sobe, CABELO)

    -- a orelha, duas filas de sombra atras da cara
    px(imgs.pele, cara - 4 * s, Y_OLHOS + sobe + 1, PELE_SOM)
    px(imgs.pele, cara - 4 * s, Y_OLHOS + sobe + 2, PELE_SOM)
    -- o nariz: um pixel fora da linha da cara, e e ele que diz para onde ela olha
    px(imgs.pele, cara + s, Y_OLHOS + sobe + 2, PELE)

    px(imgs.olhos, cara - 2 * s, Y_OLHOS + sobe, OLHO)
    px(imgs.olhos, cara - 2 * s, Y_OLHOS + sobe + 1, OLHO)

    local y = Y_BARBA + sobe
    col(imgs.barba, cara, cara - 4 * s, y, y, BARBA)
    col(imgs.barba, cara, nuca + 2 * s, y + 1, y + 1, BARBA)
    col(imgs.barba, cara - s, nuca + 3 * s, y + 2, y + 2, BARBA)
    px(imgs.barba, cara - s, y + 2, BARBA_LUZ)
    -- a patilha, a descer do cabelo ate ao maxilar
    col(imgs.barba, nuca + 2 * s, nuca + 2 * s, Y_OLHOS + sobe + 2, y, BARBA)
  end

  chapeu(imgs.chapeu, CAB_X0, CAB_X1, CABELO_TOPO + sobe)

  return imgs
end

-- ── montar ──────────────────────────────────────────────────────────────────

local DIRECCOES = { "sul", "oeste", "este", "norte" }
local QUADROS = 4

for d, direccao in ipairs(DIRECCOES) do
  for f = 1, QUADROS do
    local quadro = (d - 1) * QUADROS + f
    local imgs = vista(direccao, f)
    spr:newCel(contorno, quadro, orlar(imgs), Point(0, 0))
    for nome, lay in pairs(L) do
      spr:newCel(lay, quadro, imgs[nome], Point(0, 0))
    end
  end
end

spr:saveAs(src)
print(string.format("desenhado: %d quadros em %s", #spr.frames, src))
