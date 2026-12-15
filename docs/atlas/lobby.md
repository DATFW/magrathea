# O lobby — a forma da aplicação

Não é um tema aplicado a páginas. É a aplicação.

O ATLAS é um sistema cognitivo pessoal, e um painel de controlo não é um sítio
onde se volta. Um espaço é. Cada domínio passa a ser **um lugar**: o financeiro
é a barraca de um mercador, a memória é onde estão os livros, e um domínio
futuro entra como um lugar novo — não como um separador novo numa barra que já
se provou confusa com onze itens.

Referência: [lofi-lobby](https://github.com/YudiG12/lofi-lobby), MIT.

## O que isto substitui

O `AppShell` com a navegação de dois níveis, as onze páginas de
`client/src/modules/finance/pages/` e o encaminhamento por `wouter`. Uma URL,
um espaço.

**O que não é tocado:** nada da API, e nada de `shared/`. Os motores — os 66
meses, os cenários, o assistente, a superfície, as cadeias do grafo, o chunker,
o recall — são cálculo puro e não sabem o que os desenha. São os ~250 testes que
continuam a valer qualquer que seja a interface, e é por isso que a fronteira
«`shared/` não importa nada de `api/` nem de `client/`» valeu a pena.

A identidade visual também fica: Press Start 2P nos títulos, dourado em
destaque, fundo escuro, sombras duras. Deixa de ser o estilo das páginas e
passa a ser a direcção de arte do espaço.

## A técnica

2.5D, como a referência: **uma cena three.js real, com os personagens e os
adereços desenhados como planos iluminados** — sprites que recebem sombra e
cujo pixel toma a profundidade dos pés. Não é um canvas 2D a fingir
perspectiva, e não é modelação 3D a sério.

`three@0.187.0` já está no projeto, na mesma versão da referência.

### three imperativo, não `@react-three/fiber`

O lobby é um ciclo de jogo — movimento, colisão, interação, câmara — e não uma
árvore declarativa. O React fica com o HUD, que é onde o React é bom.

Há uma segunda razão, concreta e já paga neste projeto: o `@react-three/drei`
foi removido porque as suas muitas sub-dependências opcionais obrigavam o Vite a
reotimizar a meio e o pedido em curso morria com «504 Outdated Optimize Dep».
Não quero esse ecossistema no caminho crítico da única coisa que o utilizador vê.

Consequência: quando as páginas saírem, `@react-three/fiber` sai com elas — a
superfície de sensibilidade é hoje o seu único utilizador, e ela passa a ser um
objecto do mundo. Fica **um** caminho de renderização, não dois.

### Os painéis são vidro sobre a cena

É o padrão da referência: o mural de recados, a horta, o perfil e o correio são
painéis dentro do jogo, abertos por `E` ou por toque num hotspot, não ecrãs
separados. É isso que «tudo dentro do mundo» quer dizer — **sem páginas**, não
sem painéis.

Os painéis são React, montados por cima do canvas, desenhados como parte do
mundo (o livro-razão do mercador, não uma caixa de diálogo de sistema).

## Os lugares

![Os lugares, e o que cada um abre](diagrams/lugares.png)

| Lugar | Domínio | O que lá está |
| --- | --- | --- |
| **O lobby** | — | o átrio. Portais para os outros lugares. |
| **A barraca do mercador** | financeiro | os 66 meses, os cenários, o assistente, a superfície |
| **A estante** | memória | documentos, busca, e o que a pergunta alcançou |
| **O quadro de fios** | grafo | entidades e relações, as cadeias como fios entre pregos |

Os três últimos existem como API desde as fatias anteriores. Nenhum deles tem
interface nenhuma hoje — o cliente só conhece o financeiro.

## O problema que esta decisão cria, e como se resolve

**66 meses com números alinhados não existem como geometria.** Uma tabela é a
forma certa para ler um número exacto, e é precisamente o que um mundo 3D não
faz bem. Levantei isto antes de decidir; a decisão foi tomada com o problema à
vista, e resolvê-lo é trabalho, não desculpa.

A resposta é dividir por aquilo em que cada um é bom:

**A prateleira mostra a forma.** Seis prateleiras na barraca, uma por ano, de
2026 a 2031. Cada mês é um frasco cuja altura é o saldo. O mês mais apertado —
Jan 2027, €232 — brilha a vermelho. A pessoa vê de relance a coisa que uma
tabela de 66 linhas esconde: que o plano tem um gargalo, e onde.

**O mercador diz o número.** Olhar para um frasco põe a frase na boca dele:
«Jan 2027 — 232 €, o mês mais apertado de todos.» Precisão sem grelha, e
diegética.

**O livro-razão tem a tabela.** `E` no balcão abre o painel com os 66 meses
legíveis, para editar um mês, fixar o saldo real do extrato, lançar um gasto. É
o mesmo conteúdo de hoje, dentro do mundo em vez de numa página.

A prateleira responde «como está o plano?». O painel responde «quanto foi
exactamente em Novembro?». São perguntas diferentes e hoje são servidas pela
mesma tabela, mal.

## O que ler o código da referência ensinou

Durante muito tempo derivei o aspecto da referência das **capturas de ecrã**
dela. Foi um erro, e custou meses de aproximações. O código está público e
responde em dez minutos ao que eu andava a adivinhar.

### 1. A câmara estava errada por 23 graus

| | referência | o que eu tinha |
| --- | --- | --- |
| tipo | `PerspectiveCamera(30°)` | `OrthographicCamera` |
| desvio | `(0, 38, 42)` → **42° de inclinação** | `(0, 19.3, 9)` → **65°** |
| distância | 56 unidades | 21 unidades |

A 65° olha-se para os telhados e o mundo lê-se como um mapa. A 42° vêem-se as
fachadas, as silhuetas e as sombras a atravessar o ecrã. **É quase toda a
diferença de aspecto**, e eu tinha escrito no código uma justificação de três
parágrafos para os 65°.

A lente comprida (30° de abertura) é o resto: tem perspectiva suficiente para
haver profundidade e pouca que chegue para as proporções se manterem legíveis
de um lado ao outro do ecrã — que era a razão por que eu tinha escolhido
ortográfica.

### 2. A beleza deles é um modelo de terceiros

O que faz a referência bonita não é técnica nem sprites: é
`public/assets/cidade/source/mdl_FBX_TwinLeafTown.fbx` — **a cidade inteira num
modelo FBX**, com atlas de textura, mais sprites de personagens da mesma
origem.

Isto responde à pergunta «porque é que não copiamos aquilo?»: copiar aquilo é
distribuir arte de terceiros de licença duvidosa. O caminho equivalente e
limpo é um **kit 3D CC0** (o Kenney tem vários), que dá o mesmo tipo de
resultado com direito a usá-lo. Gerar peça a peça na PixelLab nunca ia lá
chegar — não por a ferramenta ser má, mas por ser a ferramenta errada para o
problema: eles não desenharam uma vila, puseram uma vila inteira de uma vez.

### 3. Detalhes que valem a pena copiar

- `BasicShadowMap` em vez de PCF: aresta dura, serve a pixel-art, e é mais barato.
- Nevoeiro com os limites a acompanhar a distância da câmara, senão o zoom
  empurra o mundo para dentro dele.
- *See-through* no que fica entre a câmara e a personagem (ADR-027 deles). A
  42° os telhados tapam quem anda. **Feito**, e com uma lição: desvanecer só a
  malha que o raio atravessa abre um buraco no telhado e deixa as paredes
  opacas. Cada casa é um grupo, e desvanece inteira.
- Desenhar à **resolução inteira**. Esta cena esteve a metade, e isso era uma
  decisão tomada para outro mundo: quando tudo eram sprites, desenhar a meio e
  ampliar com vizinho mais próximo fazia os pixels serem pixels. Com modelos 3D
  não há pixels de arte a preservar, só arestas de geometria a perder.
- **Não escurecer o chão com tinta por cima.** Na referência a relva é verde
  vivo mesmo de noite, e é o contraste entre o verde saturado e o dourado dos
  candeeiros que faz a imagem. Multiplicar tudo por um azul escuro não é fazer
  noite — é fazer lama.

## O que não se traz da referência

| Da referência | Porquê não |
| --- | --- |
| Multijogador, WebSockets | o ATLAS é de uma pessoa. A memória é dela. |
| Cloudflare Workers, Durable Objects, D1 | temos monólito modular e Postgres (ADR-001, ADR-002) |
| Contas por GitHub device flow | temos sessões Bearer opacas (ADR-004) |
| A rádio de YouTube | é o produto deles, não o nosso |
| O modelo FBX da cidade | é de terceiros e de licença desconhecida — e é a cidade deles |

Os adereços são geometria gerada em código e sprites nossos, como o *fallback*
da referência faz quando o modelo não carrega. Começar por aí evita ficar
bloqueado num pipeline de assets antes de haver algo para andar lá dentro.

## Fases

Cada uma acaba em algo que se vê e com que se interage. Nenhuma depende do
Docker.

| Fase | O que entrega | Pronto quando |
| --- | --- | --- |
| **L1** | o espaço vazio: chão, luz, sombras, uma personagem que anda com WASD e clique, colisão, câmara que segue e faz zoom | dá para andar à volta sem nada acontecer, a 60fps |
| **L2** | a barraca: o mercador, as seis prateleiras, os frascos ligados ao motor, o mês apertado a brilhar, a fala ao olhar | o plano lê-se de relance, sem abrir nada |
| **L3** | o livro-razão: `E` no balcão abre o painel com os 66 meses, editar um mês, fixar o saldo | o que a aplicação faz hoje, feito dentro do mundo |
| **L4** | o assistente e a superfície como lugares da barraca | as onze páginas podem ser apagadas |
| **L5** | a estante e o quadro de fios | a memória e o grafo deixam de ser só API |

**Feito em Dezembro/2026.** Saíram o `AppShell`, as onze páginas, o `wouter`,
a rota `/financeiro` e o `NotFound`. O `App.tsx` é o lobby e mais nada — não há
router porque não há para onde navegar: num espaço habitável anda-se, não se
muda de página. É a mesma razão pela qual o lobby nunca teve cabeçalho.

A condição cumprida antes de apagar: conferir os números painel a painel contra
a página que cada um substituía. Apanhou quatro defeitos que não davam erro
nenhum, e estão contados em `tarefas.md`.

## O que decidir antes da L2

Três coisas que o código vai forçar e que é melhor responder com intenção:

1. **A vista.** A referência segue a personagem com zoom e ajusta-se à janela;
   não diz o tipo de câmara. Proponho ortográfica em três quartos — é o que faz
   sprites planos parecerem um mundo e mantém as proporções legíveis.
2. **O estado do plano.** Hoje vem do `localStorage`. Continua a vir de lá até
   o gate de integração provar o `GET /plan/state`; o lobby não deve esperar
   pelo Docker.
3. **A pessoa.** Um sprite nosso, ou uma forma simples gerada em código? A L1
   não precisa de arte para estar pronta, mas precisa de uma escolha.
