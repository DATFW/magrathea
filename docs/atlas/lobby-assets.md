# Folha de especificação — arte do lobby

**Base: [Kenney Tiny Town](https://kenney.nl/assets/tiny-town)** — 130 peças,
16×16, CC0. Mais os outros packs da série Tiny quando faltar alguma coisa: são
da mesma mão e da mesma grelha, por isso misturam-se sem costura.

**[SpriteCook](https://github.com/SpriteCook/spritecook-free-game-assets)**
(CC0) entra só para o **mercador**, reduzido à paleta do atlas. É a galeria de
exemplos de um gerador: cada pasta é consistente por dentro, entre pastas não há
estilo comum — usá-la como base faria exactamente o que esta folha existe para
evitar.

Para gerar ou escolher peças que encaixem. A regra que manda sobre todas as outras:
**consistência vale mais do que qualidade individual.** Dez peças medianas na
mesma paleta e no mesmo ângulo ficam melhor do que três excelentes e
desencontradas — porque o olho apanha a desencontrada e para ali.

## 1. A projecção

**Topo inclinado a 65°, grelha alinhada aos eixos.** Não é isométrico.

É a projecção da série **Tiny** do Kenney, que é a base da arte do lobby: vista
de cima com uma inclinação leve, tiles quadrados, sem losangos 2:1. A câmara do
lobby foi posta nesse ângulo — e foi a arte que o decidiu, não o contrário.

Duas famílias, e trocá-las é o erro mais caro:

| Família | Como se desenha | Porquê |
| --- | --- | --- |
| **Chão e pavimento** | de cima, **quadrado** | a textura vai para um plano 3D e é a câmara que a inclina |
| **Tudo o resto** — barraca, mercador, caixotes, candeeiros, fachadas | de frente, com a face de topo visível | são planos verticais virados para a câmara |

Uma peça desenhada em isométrico **não serve**, por melhor que seja. A pasta
`isometric-buildings` do SpriteCook é o exemplo: 24 peças boas, projecção
errada.

## 2. A escala

**Grelha de 16×16, como o Kenney. 1 tile = 1 unidade do mundo.**

Múltiplos exactos de 16 para tudo. Uma peça que ocupe dois tiles de largura tem
32 px, não 30 nem 34.

| Peça | Tiles | Pixels |
| --- | --- | --- |
| Chão | 1 × 1 | 16 × 16 |
| Pessoa | 1 × 2 | 16 × 32 |
| Caixote | 1 × 1 | 16 × 16 |
| Barraca com toldo | 3 × 2 | 48 × 32 |
| Frasco de prateleira | — | 8 × 8 |
| Candeeiro | 1 × 3 | 16 × 48 |
| Fachada (módulo) | 2 × 3 | 32 × 48 |

A escala desceu de 32 px/unidade para 16. Não é perda: a arte do Kenney é
desenhada a 16, e redimensionar pixel-art para 32 dá pixels de tamanhos
diferentes na mesma imagem, que é o sintoma mais visível de peças coladas.

## 3. A paleta

A paleta manda é a do **Kenney Tiny Town** — a arte veio primeiro, e uma peça
nova tem de usar as cores que já estão no atlas. Os valores abaixo são os da
cena (luz, céu, destaques) e continuam a valer para iluminação e interface.

| Papel | Hex |
| --- | --- |
| Noite / fundo | `#0a0b10` |
| Pedra do chão, tom médio | `#2c303e` |
| Pedra, realce | `#363b4c` |
| Pedra, junta | `#191c25` |
| Madeira (caixotes, barraca) | `#2e2719` |
| Madeira, realce | `#473c26` |
| **Dourado** — só destaques e fontes de luz | `#d4a73c` |
| Dourado, sombra | `#5a4720` |
| Luz de candeeiro | `#ffd79a` |
| Luz quente projectada | `#ffa94d` |
| Luar (realce frio nos topos) | `#aec4ff` |
| Contorno / preto | `#11110f` |

**O dourado é raro.** É a cor das fontes de luz e dos destaques, nunca a cor de
um objecto inteiro. A primeira versão do lobby pintou tudo de dourado e o
resultado foi lama: aplicar «destaque» a tudo é não ter destaque nenhum.

## 4. A luz

**Vem de cima, ligeiramente de trás.** Na imagem: as superfícies de topo são as
mais claras, as faces viradas para quem vê ficam em meio-tom, e as bases são as
mais escuras.

Um fio de luar (`#aec4ff`) nas arestas de topo e um toque de dourado nas arestas
que apanham a luz dos candeeiros. É o que liga a peça ao espaço.

## 5. Regras de aceitação

Uma peça entra se cumprir isto. Se falhar, eu devolvo — não é exigência, é o que
impede o conjunto de desfazer-se.

- PNG com **fundo transparente**, sem matte branco nem cinzento.
- **Sem anti-aliasing.** Arestas duras. Nada de pixels meio-transparentes nos
  contornos — eles ficam com uma franja porque o `alphaTest` corta a 0,5.
- **Sem sombra pintada por baixo** e sem chão por baixo. As sombras do lobby são
  reais e projectadas pela luz; uma elipse pintada faz duas sombras.
- **Sem moldura, sem fundo, sem cenário** dentro da peça. Uma peça é um objecto.
- Cores da paleta. Tons intermédios tolerados, cores novas não.
- A peça assenta na **base da imagem**: a linha de contacto com o chão é o
  pixel de baixo. É por aí que eu a posiciono.
- Altura em pixels exacta, da tabela da escala, em múltiplos de 16.
- Cores tiradas do atlas do Tiny Town quando a peça é um objecto do mundo.

## 6. O que a L2 precisa, por ordem

A barraca do mercador. Se parares a meio, pára depois do 3.

1. **`mercador.png`** — 64 de altura. De frente para a câmara, atrás de um
   balcão. É a peça que dá carácter ao sítio; vale a pena ser a melhor.
2. **`barraca.png`** — 160 × 112. Estrutura de madeira com toldo, balcão à
   frente, prateleiras visíveis por dentro.
3. **`frasco-cheio.png`**, **`frasco-meio.png`**, **`frasco-vazio.png`** — 12 de
   altura cada. São os meses do plano: altura do conteúdo = saldo.
4. **`frasco-apertado.png`** — o mesmo frasco com brilho avermelhado. É o mês de
   Jan/2027, o gargalo de €232.
5. **`caixote.png`** — 64 × 48. Substitui as caixas de geometria.
6. **`candeeiro.png`** — ~110 de altura, com o globo aceso.
7. **`chao-pedra.png`** — 32 × 32, de cima, lado a lado sem costura.
8. **`fachada.png`** — 128 × 160. O módulo que fecha o recinto.

## 7. A cadeia de produção

O Aseprite faz o trabalho determinístico, sem interface, pelo `-b --script`.
Está comprado e instalado, e é melhor nisto do que qualquer código meu — a
conversão de cor é a dele.

**A paleta vem do atlas, não de uma lista.** O PNG do Kenney é indexado e traz
as suas 34 cores lá dentro. `export-palette.lua` tira-as para `art/palette/`,
em dois formatos: `.gpl` para se desenhar com ela no Aseprite, e `.png` com um
pixel por cor, que é o que a PixelLab aceita em `color_image` para **impor** a
paleta à geração. Uma lista escrita à mão ficaria desactualizada em silêncio no
dia em que o atlas mudasse.

```powershell
aseprite -b --script-param atlas=client/public/assets/lobby/tiny-town.png --script-param saida=art/palette/tiny-town --script scripts/aseprite/export-palette.lua
```

**`normalize.lua` aplica as regras de aceitação**, por esta ordem e com esta
razão:

| Passo | Porquê |
| --- | --- |
| cortar os meios-tons | o material do lobby corta a 0,5 de alpha; um pixel meio transparente vira franja |
| aparar a margem | a peça é posicionada pelo pé, e margem transparente põe a figura a flutuar |
| indexar contra a paleta | uma peça com cores próprias lê-se como colada por cima |
| guardar `.aseprite` **e** `.png` | o primeiro para corrigir à mão, o segundo para o jogo |

A ordem importa: indexar antes de cortar os meios-tons faria o Aseprite
escolher uma cor para pixels que vão acabar transparentes.

**`scripts/pixellab.py` gera peças novas** e entrega-as ao mesmo
`normalize.lua`. Não tem normalização própria: duas implementações da mesma
regra divergem na primeira correcção feita só num dos lados.

```powershell
python -I scripts/pixellab.py --listar
```

```powershell
python -I scripts/pixellab.py mercador jogador
```

A chave vive no `.env`, que está no `.gitignore`. Cada pedido custa cerca de um
cêntimo, por isso o script recusa-se a regerar uma peça que já existe sem
`--forcar`.

**As fontes ficam em `art/lobby/`** e o jogo lê de
`client/public/assets/lobby/`. É a separação habitual entre o que se edita e o
que se publica — e é o que permite abrir uma peça no Aseprite, corrigi-la, e
reexportar sem passar outra vez pelo gerador.

## 8. Onde pôr

`client/public/assets/lobby/<nome>.png`, com os nomes acima.

O atlas do Kenney vai para `client/public/assets/lobby/tiny-town.png`, tal como
vem do pack. Não se recorta em ficheiros soltos: um atlas é uma textura e uma
chamada de desenho, 130 ficheiros são 130 de cada.

O carregamento tem **recurso**: se um ficheiro faltar ou não carregar, fica a
versão desenhada em código que já lá está — como a referência faz com o modelo
da cidade. Isso quer dizer que podes entregar uma peça de cada vez e ver o
espaço a mudar à medida, sem nada partir pelo caminho.

## 9. O que eu faço entretanto

A composição, que não depende de arte: fechar o recinto, dar silhueta vertical,
agrupar os objectos, apertar o enquadramento, chuva e ciclo dia/noite. É o que
resolve «não há nada para olhar» — e quando as peças chegarem, entram num sítio
que já funciona.


## 10. O kit 3D (a partir de Dezembro/2026)

Os edifícios, as árvores, as rochas, as cercas, a fonte e as bancas do mercado
vêm do **Kenney «Fantasy Town Kit» 2.0**, CC0 1.0.

| | |
| --- | --- |
| origem | <https://kenney.nl/assets/fantasy-town-kit> |
| licença | CC0 1.0 — uso pessoal, educativo e comercial, sem obrigação de crédito |
| onde | `client/public/assets/kit/`, com a `LICENSE.txt` ao lado |
| formato | 167 `.glb`, 2,9 MB, uma só textura `Textures/colormap.png` |
| grelha | módulo de **1 unidade**, origem na base, paredes finas em X |

**Porquê um kit e não peças geradas.** A folha de especificação acima continua
a valer para sprites — personagens, frascos, ícones. Para *edifícios* a
conclusão foi outra, e veio de ler o código da referência: o que a torna bonita
é a cidade inteira vir de um modelo 3D. Gerar casa a casa nunca lá chegava, e
não por a ferramenta de geração ser má — por ser a ferramenta errada para o
problema.

**Porquê este kit e não o modelo da referência.** O da referência é arte de
terceiros de licença duvidosa (`mdl_FBX_TwinLeafTown.fbx`). Este é CC0 e dá o
mesmo tipo de resultado com direito a usá-lo.

### O chão

Sem textura nenhuma: uma malha de quadrículas de 1 unidade com **cor por
vértice**, e as cores lidas do próprio `colormap.png` do kit em vez de
escolhidas a olho — relva `#51b985`, pedra `#a0a8c9`, areia `#f2bf99`.

Isto substituiu o chão em tiles do atlas 2D do «Tiny Town». O atlas era
pixel-art e os edifícios passaram a ser modelos de faces chapadas: eram duas
estéticas no mesmo ecrã, e o empedrado lia-se como um autocolante debaixo de
peças com volume.

Duas afinações que só o ecrã revelou:

- **o grão não pode ser o mesmo para os três terrenos.** A pedra quer variação
  forte, senão a praça é um rectângulo cinzento; a relva é um tapete e com a
  mesma variação fica manchada, como se estivesse suja;
- **a borda gasta tem de ser estreita.** À primeira a pertença ficava ao acaso
  numa faixa de duas quadrículas para cada lado, e o resultado foi um xadrez de
  relva e pedra à volta da praça inteira — que se lê como avaria, não como
  desgaste.

Com isto saiu todo o caminho do atlas 2D: `tileset.ts` inteiro,
`createAtlasFigure`, `createFloorTexture`, o PNG do atlas no cliente, e os três
mecanismos que existiam só por causa dele — o estado de carregamento, o caso de
falha e o chão de recurso.

**O que fica por fazer:** os candeeiros ainda são os feitos à mão; o kit tem
`lantern.glb` (F7.10).


## 11. A personagem (a partir de Dezembro/2026)

**Kenney «Mini Characters» 2.0**, CC0 1.0: 20 personagens em
`client/public/assets/chars/`, cada um com **32 animações** — `idle`, `walk`,
`sprint`, `sit`, `emote-yes`.

### Porque é que não copiámos a da referência

Vale a pena registar, porque a pergunta volta sempre. A personagem da
referência é 2.5D — um sprite — e isso é verdade. O que ela **é**, segundo a
`ATTRIBUTION.txt` do próprio repo deles:

> `ethan.png` — Ethan (Pokémon HeartGold / SoulSilver protagonist style) (…)
> Pokémon character designs are trademarks/copyright of Nintendo / Creatures
> Inc. / GAME FREAK inc. (…) repository owner review and confirmation of
> third-party art usage terms is required before merging.

Ou seja: a arte é da Nintendo e o próprio repo marca-a como pendente de
revisão de licença. Não é copiável, exactamente como o modelo FBX da cidade.

### O que se aprendeu com ela, e que é copiável

A **especificação**, que são factos de técnica e não arte:

| | `ethan.png` da referência | o nosso `jogador.png` |
| --- | --- | --- |
| folha | 276×138 RGBA | uma imagem |
| quadro | **32×32** | **11×22** |
| direcções | 4 | 1 |
| animação | 4 quadros a andar + 4 a correr | **nenhuma** |

É aqui que estava o defeito. Não era estilo: o nosso sprite tinha **um terço
da resolução** e estava **parado**. Uma figura parada de 11×22 num mundo de
modelos 3D não tem salvação por melhor que seja desenhada.

### A escolha

Com o mundo já feito de modelos 3D, um modelo 3D animado é consistente de
origem e não precisa de pipeline de arte nenhum. Se um dia se quiser voltar ao
2.5D, a especificação a gerar está na tabela acima — 32×32, quatro direcções,
quatro quadros — e não 11×22 parado.

## 12. Uma folha vinda de fora (`scripts/folha_gerada.py`)

O desenho da personagem é código (`scripts/aseprite/draw-avatar.lua`), e isso
dá repetição sem entortar: a mesma pessoa dezasseis vezes, alinhada. O que não
dá é **estilo** — um gerador treinado em arte de píxeis faz num pedido um
cabelo que o código leva horas a aproximar.

Por isso há uma porta de entrada, e uma só:

```powershell
python -I scripts/folha_gerada.py art/personagem/gerado.png --ver
```

```powershell
python -I scripts/folha_gerada.py art/personagem/gerado.png --id avatar
```

Sem `--id` escreve apenas a pré-visualização ao lado do ficheiro — olha-se, e
só depois se substitui.

O que uma folha de fora tem de ter: **4×4**, quatro direcções em linhas pela
ordem sul, oeste, este, norte, e quatro passos em colunas. O resto o script
trata: descobre a ampliação pelo tamanho dos blocos (e reduz escolhendo um
píxel de cada bloco, nunca uma média, que desfoca), tira o fundo pela cor dos
cantos, recorta cada figura e assenta-as todas na mesma linha de chão.

Três decisões que não são óbvias e que se pagam no mundo:

- **O salto do passo fica, dentro da linha.** Se os quadros de uma linha
  diferirem até dois píxeis de altura, isso é o corpo a subir ao andar e
  preserva-se; acima disso é o gerador a pôr a figura onde calha, e aí
  alinha-se tudo pelo chão. **Entre linhas não há salto a preservar:** cada
  linha assenta no seu chão, que é o mesmo chão. Na primeira folha a sério as
  vistas de perfil e de costas vinham dois píxeis mais acima, e isso é a
  pessoa a levitar quando se vira.
- **Os quadros alinham-se uns pelos outros pela cabeça.** O centro de massa
  do terço de cima é a âncora: é a parte que não baloiça. Os braços e as
  pernas abrem e fecham a cada passo e arrastam a caixa inteira com eles; a
  cabeça fica. Num perfil o cabelo empurra-a para um lado, mas empurra-a o
  mesmo em todos os quadros daquela linha, e o que faz tremer uma figura a
  andar é a diferença entre quadros, não um desvio constante.
- **Depois disso, centra-se a linha inteira, não cada quadro.** Centrar cada
  quadro pela sua própria caixa é o erro simétrico do anterior, e dá o mesmo
  salto de lado. Alinhados entre si, os quatro movem-se como um só, e é esse
  conjunto que se põe ao meio.

As duas últimas nasceram do mesmo erro, em sentidos contrários. A primeira
versão centrava **só** por linha, e a primeira folha a sério trazia a figura
seis píxeis mais à esquerda a cada quadro — o gerador desenhou o ciclo a
atravessar a célula. Centrada por linha, essa deriva passou intacta para o
jogo: o motor põe o boneco onde a pessoa está, o desvio dentro do quadro
soma-se a isso, e via-se a pessoa a derrapar de lado a cada passo e a saltar
para trás no fim do ciclo.

### O tamanho do quadro

O `--quadro` não muda o tamanho da pessoa no mundo. O boneco é um plano de
1×1 com `scale.set(5, 5, 1)`, portanto um quadro ocupa sempre cinco unidades,
tenha os píxeis que tiver. O que muda é a resolução. O `avatar-gerado` ficou
a 40 porque a 32 os olhos morriam; a figura mede 38 dos 40, a mesma proporção
que 30 em 32.

**O quadro tem de ser quadrado.** Um quadro mais alto que largo mapeia-se ao
mesmo quadrado de cinco por cinco e a pessoa sai esticada.

### Pôr a folha a vestir

O `client/src/lofi/trainers.js` separa **quem é a peça** de **que ficheiro a
desenha**: o campo `folha` aponta para outro nome, e o `crop` dá-lhe a sua
grelha. O id fica, e tem de ficar — está guardado no `localStorage` de quem
já cá entrou, e trocar-lhe o desenho não pode querer dizer trocar-lhe o nome.

O `.aseprite` do visual substituído deixa de corresponder ao que se vê — a
folha gerada passa a ser a fonte daquele visual, e o `.aseprite` continua a
ser a fonte do ficheiro que leva o seu nome.

### 12.1 Tingir o fato (`scripts/recolorir_fato.py`)

```powershell
python -I scripts/recolorir_fato.py --escrever
```

Três das seis peças do guarda-roupa são a mesma pessoa com o fato de outra
cor, e uma cor não se desenha outra vez — tinge-se. O script pega na folha
gerada e escreve as outras duas.

Sabe o que é fato **pela temperatura da cor**, e não por uma lista de
píxeis: nesta arte a pele, o cabelo e a barba são quentes (mais vermelho do
que azul) e o fato é frio, e a separação é larga — o castanho mais frio tem
ainda 25 de vermelho a mais, o cinzento mais morno do fato tem 9 de azul a
mais. O contorno quase preto fica de fora por um limiar de brilho: é frio,
mas tingi-lo não mudava nada e arriscava a silhueta.

Tinge o tom e a saturação e **preserva o valor**, porque o claro-escuro é o
que dá volume à figura e é o que o desenho original acertou; mudá-lo apaga
as dobras do casaco e deixa uma mancha da cor nova. A única excepção está
escrita no código e é o castanho: à mesma luminosidade ficava no mesmo
claro-escuro do cabelo e da barba, e a figura virava uma mancha só com uma
cara ao meio.

As outras três peças — boina, cartola, cabelo curto — mudam a **forma** e
não a cor, e por isso continuam do Aseprite. Vê-se que são outra mão, e isso
fica por resolver.

---

## 13. O metro (`client/src/lofi/escala.js`)

A vila parecia pequena e a pessoa parecia enorme. Nenhuma das duas coisas
estava errada sozinha: estavam erradas uma em relação à outra, que é a única
forma de uma proporção estar errada. A causa é que **não havia unidade**. A
pessoa media «5» e a casa media o que calhasse da normalização, e cinco não é
nada — é um número que alguém afinou até parecer bem, num dia em que a vila era
outra.

### A régua estava na arte

Não se escolheu uma escala: mediu-se a que já existia. O kit CC0 do Kenney foi
modelado por alguém com régua, e as peças dizem-no quando se lhes pergunta — em
unidades do kit, medidas no browser:

| peça | mede | é, na vida |
| --- | --- | --- |
| `wall-doorway-round` | 1,00 | uma porta: ~2 m |
| `wall` (um piso) | 1,00 | um pé-direito: ~2 m |
| `lantern` | 1,56 | um candeeiro: ~3,1 m |
| `tree-high` | 3,74 | um pinheiro: ~7,5 m |
| `fountain-round` | 2,80 de largo | um chafariz: ~5,6 m |
| `windmill` | 4,98 | um moinho: ~10 m |

Seis peças independentes, todas a dar o mesmo: **uma unidade do kit são dois
metros**. Nenhuma foi escolhida por dar jeito — são as que têm tamanho
conhecido na vida.

O `prepareTown` normaliza qualquer vila para 100 unidades de largura e a nossa
mede 44 do kit. Logo `1 m = 100/44/2 = 1,1364` unidades do mundo, e a conta
está escrita assim, em divisões com nome, para se poder discordar de cada
parcela.

### O que mudou, e o que não

**A vila não se mexeu.** É a referência, porque é a única parte do mundo que foi
medida. O que mudou foi o tamanho de quem lá anda:

| | antes | agora |
| --- | --- | --- |
| a pessoa | 4,40 m | 1,85 m de quadro, 1,76 de figura |
| o gato | 3,08 m | 0,80 m |
| a capivara | 4,40 m ao comprido | 1,50 m |
| a rã | 1,94 m | 0,80 m |
| o companheiro | até 2,2 m | até 0,95 m |

Os bichos continuam maiores do que na vida, de propósito: um gato de 50 cm a
trinta unidades da câmara são três píxeis e não se lê, e isto é um mundo para
se olhar. O que se corrigiu não foi o exagero — foi o exagero **sem tecto**.

### Três decisões de forma

**A tabela está num sítio só.** Uma proporção entre dois números que vivem em
ficheiros diferentes não é uma proporção: são duas decisões que ninguém
comparou. No `TAMANHO` lêem-se uns ao lado dos outros, que é como o olho os vai
ver.

**É constante e não medição.** As personagens nascem antes de a vila acabar de
carregar — as peças vêm de ficheiros. Uma escala assíncrona obrigava cada bicho
a esperar, ou a nascer errado e corrigir-se, e ver uma coisa mudar de tamanho é
pior do que vê-la do tamanho errado desde o início. Os dois números de que
depende são nossos. A rede é o `verificarEscala`, que o `prepareTown` chama com
a escala que ele próprio calculou: se a vila mudar de tamanho e isto não souber,
o aviso diz quanto toda a gente ficou fora de proporção.

**O `comoDantes` existe para não reabrir decisões de arte.** O companheiro foi
afinado para dar pela cintura de uma pessoa de cinco unidades. Essa decisão
continua boa; o que deixou de valer foi a cintura. O `comoDantes(0,105)` diz
exactamente isso e nada mais.

### O que o tamanho arrastou atrás dele

Mudar o tamanho de uma pessoa não muda só o tamanho dela. Tudo o que tinha
sido afinado **contra** ela ficou a dizer outra coisa no dia seguinte, e nada
disso dá erro — dá uma cena que se lê mal e ninguém sabe porquê.

| o que era | porque estava errado | agora |
| --- | --- | --- |
| a sombra de contacto, raio 0,7 | mais larga do que a pessoa: já não a pousava, levantava-a | `comoDantes(0,7)` |
| `BODY_RADIUS = 0,9` | um metro e meio de pessoa ao largo, numa vila de portas de dois metros | `comoDantes(0,9)` |
| `SPEED = 9` | 7,9 m/s — vinte e oito km/h com animação de andar | `metros(3,3)` |
| os nenúfares | jangadas debaixo de um bicho de palmo | encolhem **com a rã** |

**A velocidade é a que menos se esperava e a que mais se vê.** O ciclo de
passos corre a cadência fixa — `tAnim += dt * 8` — e não por distância
percorrida. Logo é a velocidade que decide o tamanho da passada. Uma pessoa com
metade do tamanho à mesma velocidade dá passadas do dobro do corpo, e o olho lê
isso como patinagem. Os 3,3 m/s são o mesmo número de alturas por segundo que
havia antes: a decisão não se reabriu, só deixou de depender de quanto media a
pessoa no dia em que foi tomada. É também o primeiro número a mexer se a vila
passar a parecer grande de mais para se atravessar.

**Os nenúfares mostram porque é que o `comoDantes` pede contra quem.** A pessoa
e a rã não encolheram na mesma proporção — cada uma passou a ter o **seu**
tamanho e não um múltiplo do da outra. Converter os nenúfares pela pessoa dava
nenúfares errados. É por isso que o `ANTES` é uma tabela e não um número, e que
cada linha dela é um tamanho errado guardado só para se poder desfazer o erro
nas coisas que foram medidas por ele. Uma linha sem ninguém a convertê-la deve
ser apagada.

## 14. Os livros na torre

O F4.5 pede que os livros ocupem a torre. O que se desenha **não são livros**:
a câmara abrange vinte e seis metros num ecrã de setecentos píxeis, e um livro
de verdade são sete píxeis de alto por um de largo. O que se lê a essa
distância é uma *fileira*, e é a fileira que se desenha — lombadas em pé na
varanda do degrau, a dar a volta à torre.

Três anéis empilhados, um por estado, do que está feito para o que é intenção:

| anel | estado | cor | como se lê |
| --- | --- | --- | --- |
| de baixo | lido | `0xffc06a`, aceso | o mesmo `windowLit` das janelas |
| do meio | a ler | `0xc08a4a`, quase apagado | quente, sem brilho |
| de cima | quero ler | `0x6a5a44` | escuro |

O aceso em baixo lê-se como alicerce; ao contrário, leria como uma promessa por
cumprir a pesar sobre o que já se fez.

### O tamanho, outra vez

A primeira versão pôs a lombada a 44 cm de alto e 20 cm de passo — um livro
grande a sério. Da praça não se via nada: com cinquenta livros a fileira era
uma linha de três píxeis e só com seiscentos é que aparecia. **Uma coisa que só
se vê quando está cheia não serve para dizer quanto está cheia.**

Agora são 68 cm e 32 cm de passo, que é um livro que não existe. O exagero é a
regra da vila e não uma excepção: o gato mede 80 cm e a rã mede 80 cm (§13). As
coisas pequenas crescem até ao tamanho a que se lêem, e o tecto é não passarem
o que estão em cima de — três anéis somam 1,2 unidades do kit contra as quatro
do fuste.

### Quando o anel enche

O passo encolhe até as lombadas se encostarem e depois sobreporem-se, com um
mínimo de 10 cm, que é a lombada mais fina que ainda não cintila. Não há tecto
e não há contagem escondida: uma prateleira apinhada é o que se vê numa
prateleira apinhada. O calendário de 2027 tem 34 títulos por mês — um anel com
tecto mentia a partir de Fevereiro.

### Como os dados lá chegam

`saveBooks` emite `atlas:livros` depois de gravar, e a torre ouve. O módulo 3D
**não** conhece o `localStorage`: recebe uma `Estante` (`ler()` e `ouvir()`), e
quem constrói a vila é que escolhe qual. Foi isso que tornou a fileira
mensurável sem um browser — os nove testes de
`livros-na-torre.test.ts` correm em Node.
