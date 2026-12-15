# ATLAS — o projeto inteiro

Este documento não é a lista da fase do jogo. É o **projeto todo**: o que o
ATLAS tem de ser, por fases, com o que está feito, o que falta e o que está
bloqueado. A versão anterior deste ficheiro só listava o lobby, e isso dava a
impressão errada — a de que o lobby é o projeto.

## O veredicto honesto, antes das tabelas

**Dezembro/2026 fechou a distância mais larga: o mundo passou a ser a
aplicação.** Cinco edifícios abrem painéis com os números dele, a personagem
é dele, e há uma criatura que o segue e lhe diz factos do plano.

Por baixo: 589 testes verdes, um motor financeiro que projeta 66 meses e
reconcilia com o extrato, um grafo dentro do Postgres, memória vetorial,
recuperação híbrida, autenticação com sessões opacas.

Por cima, e já não é a barraca sozinha: o banco, o mercado com a loja de
roupa, o cartório, a casa com o guarda-roupa da semana, a torre com o
calendário de 2027, e a sombra. O que falta é nomeável e é menos do que era:

1. **A inteligência tem um chamador mas não tem voz.** O `POST
   /intelligence/explain` existe e o verificador está testado; o que ainda
   não acontece é um modelo escrever uma frase que chegue ao mundo. A sombra
   fala com frases de molde (S2, S3) porque a S4 espera pelo Ollama a correr.
2. **Dois dos quatro domínios têm lugar no mundo.** O dinheiro e os livros
   têm; a memória vetorial e o grafo continuam a ser API sem interface. A
   pergunta que justifica o ATLAS — «o livro que li em março levou a quê?» —
   ainda não tem o outro lado da seta.
3. **A arte deixou de ser um esboço só na personagem.** As folhas do Aseprite
   são finais; os edifícios continuam a ser o kit CC0, e isso é para ficar.

As fases abaixo estão por ordem de quanto fecham essa distância.

---

## F0 · Fundações — **feito**

| Peça | Estado |
| --- | --- |
| Motor financeiro puro (66 meses, estratégias, cenários, assistente, superfície) | feito, 99 testes contra a folha original |
| Composição de caminhos do grafo (`shared/graph/chains.ts`) | feito |
| Fold do registo de eventos → estado do plano, e o inverso | feito |
| Divisão de documentos e recuperação híbrida (motores puros) | feito |
| API: auth com sessões Bearer opacas, eventos, entidades, plano, memória | escrita; **nunca exercida contra Postgres** (ver Dívida) |
| Fronteira do modelo: interface `LanguageModel` + adaptador Ollama | a interface e o `embed` ligados; o `complete` **sem chamador** |
| OpenAPI 3.1 válido, 0.7.0 | feito |
| Cadeia de produção de arte (Aseprite headless + PixelLab, paleta imposta) | feito |

## F1 · O mundo — **feito, e é um esboço**

| Peça | Estado |
| --- | --- |
| Chão, luz, sombras, chuva, poeira, candeeiros | feito |
| Personagem que anda (WASD, clique, correr), colisão com subdivisão, câmara que segue e faz zoom | feito |
| A vila: casas com volume, telhados grandes, árvores, cerca | feito |
| O lobby é a aplicação: ocupa o `/`, ecrã inteiro, sem cabeçalho | feito |
| Hotspots: aproximar, `E`, painel, `Esc` | feito |
| A cópia do `lofi-lobby` passa a ser a porta de entrada (`/`); a aplicação antiga fica em `/antigo.html` | feito |
| Os cinco lugares abrem painéis reais, numa moldura sobre o mundo (`/painel.html?lugar=…`) | feito |
| A interface do mundo em português | feito |
| A ligação de multijogador desligada atrás de `MULTIJOGADOR` — eram 126 falhas de WebSocket contra uma sala que não é nossa | feito |

## F2 · O banco — o financeiro como lugar

O **banco medieval** substitui a barraca como lugar do controlo financeiro.
Pedra, pórtico, arcada, cofre — um sítio onde se guarda dinheiro lê-se como um
sítio onde se guarda dinheiro, e isso faz metade do trabalho que um sprite de
mercador fazia mal.

| # | Tarefa | Estado |
| --- | --- | --- |
| F2.1 | O edifício: pedra, pórtico sobre colunas, arcada, telhado de ardósia | **feito** |
| F2.2 | A estante dos 66 meses | **morta** — tentada duas vezes, recusada à terceira. Ver a nota abaixo |
| F2.3 | O livro-razão: `E` abre os 66 meses legíveis | **feito**, e agora numa página de livro em vez de um modal escuro |
| F2.4 | O assistente de decisão dentro do banco | feito |
| F2.5 | Editar um mês e fixar o saldo do extrato **de dentro do mundo** | falta |
| F2.8 | **O banco parecer um banco** | **feito com o que havia** — pódio, escadaria, colunata, luz pela porta, candeeiros. Sem pacotes novos |
| F2.9 | Arcas, cofre e balança **dentro** do pórtico — o que falta para dizer «tesouraria» e não só «edifício civil». Vêm do *Survival Kit* ou do *Pirate Kit* do Kenney, ambos CC0 | descarregar um dos dois |
| F2.6 | Olhar para um frasco e ter o número dito — precisão sem grelha | **morta com os frascos** (F2.2) |
| F2.7 | Os **cenários** como parte do banco | **feito** — aba «Os caminhos», 18 finais ordenados pelo dinheiro, com o custo de escolher cada um |
| F2.10 | A **superfície de sensibilidade** como parte do banco | **feito** — linha de equilíbrio primeiro, grelha a seguir |

### Nota sobre a estante dos 66 meses (F2.2) — morta

Construída duas vezes, retirada duas vezes, e **recusada à terceira pelo autor
do projeto, em Dezembro de 2026**, quando lhe foi proposta outra vez:

> «frascos?? é uma ideia muito ruim .. que possamos entrar no banco .. ver as
> finanças»

A decisão não é sobre a execução — é sobre a ideia. O que ela diz, e que as
duas tentativas não tinham percebido: **a fachada não é onde os números vivem.
A fachada diz que ali há um banco; entra-se para os ver.** Um frasco por mês é
um gráfico de barras disfarçado de objecto, e um gráfico de barras dentro de um
jogo é a aplicação financeira a espreitar — que é o que o lobby existe para
evitar.

Em Dezembro de 2026 a matemática da prateleira (`jarSlot`, `jarX`, `jarY`,
`jarZ`, `JAR_ROWS`, `JAR_COLS`) saiu do `village.ts`. Estava exportada,
documentada e **nunca tinha sido chamada por ninguém**: código morto a
descrever uma ideia viva, que parece uma peça por ligar em vez de uma decisão
tomada. Ficou lá uma lápide a explicar porquê, para não haver quarta tentativa.

O que fica no lugar: o aviso à porta de cada lugar deixou de ser um
substantivo — «E O banco» — e passou a ser o que se faz lá, «E entrar no
banco». Era o único grupo de avisos da vila que não dizia um verbo, e eram
precisamente os cinco que abrem a aplicação.

O que se segue abaixo é o registo das duas tentativas, mantido porque explica
*porque* é que a terceira foi recusada.

**Primeira versão:** a *altura do frasco* era o saldo. Parece óbvio e não é —
66 cilindros de alturas diferentes não se lêem como frascos, lêem-se como
barras. Um gráfico de barras dentro de um jogo é a aplicação financeira a
espreitar outra vez, que é precisamente o que o lobby existe para evitar.

**Segunda versão:** todos os frascos iguais, a variar o recheio. A metáfora
estava certa — um frasco de moedas meio cheio — e continuou a não funcionar:
doze colunas por seis fileiras de objectos pequenos lêem-se como uma textura,
não como 66 coisas, e a grelha acesa tapava o banco inteiro.

**O diagnóstico que vale mais do que as duas:** o autor do projeto, que sabia
do que se tratava, perguntou «o que são essas coisas amarelas?». Quando quem
desenhou a coisa não a reconhece, a ideia não está a funcionar — e isso é um
dado melhor do que qualquer opinião sobre se está bonita.

**O que ficou por resolver, e já não se resolve aqui:** 66 de qualquer coisa é
muito para se ler de relance. A resposta não é mostrar menos frascos — é não
mostrar frascos. A pergunta «quanto foi em Novembro?» quer um número alinhado
numa grelha, e essa grelha existe, dentro do banco, na aba do livro-razão.

### As onze páginas, e onde foram parar

Apagadas em Dezembro/2026, com o `AppShell`, o `wouter`, a rota `/financeiro` e
o `NotFound`. O `App.tsx` é o lobby e mais nada.

| Página antiga | Onde está no mundo |
| --- | --- |
| `Simulador`, `Fluxo` | banco · **Livro-razão** (mês a mês) |
| `Panorama` | banco · **Livro-razão** (ano a ano, linha do tempo) |
| `Cenarios` | banco · **Os caminhos** |
| `Sensibilidade` | banco · **Aluguel vs empréstimo** |
| `Mudanca` | banco · **Aluguel vs empréstimo** (o tecto do aluguel) |
| `Estrategias` | banco · **O conselho** (as alavancas) |
| `Compra`, `AlugarComprar`, `Emprestimo`, `Mestrados` | **O cartório** |
| — | banco · **O conselho** (o assistente, que nunca teve página) |
| — | mercado · **lançar um gasto** |
| — | torre · **a lista de livros** |

### A conferência antes de apagar, e o que ela apanhou

A condição era conferir os números painel a painel contra a página que cada um
substituía, porque **uma página apagada leva com ela a única forma de saber se
o painel a copiou bem**. Valeu a pena: quatro defeitos que teriam ido para
dentro sem nada falhar.

| o que apanhou | porque importava |
| --- | --- |
| a taxa do empréstimo arredondada de 7,81% para 7,8% | é a secção cuja razão de existir é a diferença entre 7,45% anunciados e 7,81% cobrados; a uma casa decimal ela encolhe para um erro de arredondamento |
| a parcela a dizer «R$1819,931» | um float cru a passar por dinheiro |
| três colunas em falta em alugar contra comprar | uma delas era a **conclusão** («Compensa?») |
| cinco preços em falta de sete na faixa da compra | a página mostrava os sete |

Nenhum destes dava erro. O compilador estava contente, os testes passavam, e o
painel mostrava um número errado com toda a confiança — o mesmo modo de falha
que esta sessão apanhou na câmara, nas paredes do kit e nas alavancas.

Também se confirmou uma diferença que **é por desenho**: com uma alavanca
ligada o painel diverge da página, porque as alavancas passaram a mover o plano
inteiro e a página antiga não as via. A conferência foi feita com elas
desligadas, que é o controlo certo.

## F3 · O mercado — os custos adicionais

A barraca deixa de ser o financeiro e passa a ser **onde se simula o gasto do
mês**: comprar no mercado lança uma despesa num mês do plano, e a estante do
banco muda de forma à frente de quem comprou. O mecanismo já existe no motor —
`addEntry(mês, rótulo, valor)` — e nunca teve forma no mundo.

| # | Tarefa | Estado |
| --- | --- | --- |
| F3.1 | A barraca mantém-se, com toldo e balcão, como mercado | **feito** |
| F3.2 | Painel do mercado: lançar uma despesa num mês, ver o efeito no mês apertado | **feito** |
| F3.3 | Artigos com preço: cada um é uma despesa típica | **feito na loja de roupa** — seis peças, de 15 € a 180 € |
| F3.4 | Comprar um artigo lança a despesa | **feito** — `addEntry(mês, rótulo, −preço)`, e o mês mais apertado muda à vista |
| F3.6 | **A loja de roupa**: o mercado com outro inventário. Uma peça que não se compra não se veste | **feito** — três fechaduras: o selector, o `vestivel()` e o salto do `G` |
| F3.5 | O frasco do mês afectado reage à vista, enquanto se compra | **morto com os frascos** (ver F2.2) |
| F3.7 | Bancadas com mercadoria **no mundo**, sem abrir painel nenhum | falta |

## F4 · A torre de Alexandria — a memória

A biblioteca não é uma estante: é uma **torre**, o marco mais alto da vila, com
o fogo no topo. É onde a lista de livros vive, e é a cara da memória vetorial
que já existe na API.

| # | Tarefa | Estado |
| --- | --- | --- |
| F4.1 | A torre: escalonada, varanda no degrau, farol no topo | **feito** — 7,8 de altura contra 3–4 das casas |
| F4.2 | Painel da torre: a lista de livros, com estado de leitura e notas | **feito** (local; migra para a API) — com busca, agrupada por estado, a gravar quando se pára de escrever e a confirmar antes de apagar uma nota |
| F4.6 | O **calendário de leitura de 2027** na torre: 34 títulos por mês, com a carga de cada um e as três regras de ritmo | **feito** — vista «ano», `+ estante` por título e «pôr o mês todo» |
| F4.3 | Ligar à memória real: ingestão de documento, pedaços, embeddings | falta — a API já corre contra uma base real (`pnpm db:dev`) e já foi exercida por `curl`: registar, entrar, criar e listar. Falta o Ollama para os vetores |
| F4.4 | Procurar e ver **o que a pergunta alcançou** — a recuperação híbrida com cara | falta |
| F4.5 | Os andares da torre mostram as áreas; os livros ocupam-nos | **meio feito** — os livros ocupam a varanda, três anéis por estado de leitura (`client/src/modules/lobby/livros-na-torre.ts`). As **áreas** faltam: um livro ainda não tem assunto, e sem campo não há andar que o mostre. |

## F5 · O quadro de fios — o grafo

| # | Tarefa | Estado |
| --- | --- | --- |
| F5.1 | O lugar: um quadro com pregos e fios, entidades e relações | falta |
| F5.2 | As cadeias (`chains.ts`) desenhadas como fios, com a força na espessura | falta |
| F5.3 | Criar uma relação arrastando um fio de um prego para outro | falta |

## F10 · A casa, a roupa e a semana — Dezembro/2026

Pedido em Dezembro, e lido à letra como o que já era: a casa são os **custos
fixos** que o motor já modela, e a loja é o **mercado** com outro inventário.
A regra que governa os três:

> **Nada se veste, compra ou entra sem deixar rasto no plano. Se não custa
> nada, não vai para o mundo.**

| # | Tarefa | Estado |
| --- | --- | --- |
| F10.1 | **A casa** na vila, com cerca, lanterna, árvore e banco | **feito** |
| F10.2 | Painel da casa: `rent2026`, `rentGrowth`, `variableCosts`, `costGrowth`, com os cinco anos somados ao lado | **feito** |
| F10.3 | **A loja de roupa** | **feito** — ver F3.6 |
| F10.4 | **O guarda-roupa da semana** — a única peça que pediu motor novo, porque o financeiro é mensal | **feito** — semana ISO, e o que falta medido em variedade e em repetições |
| F10.5 | A loja com peças **novas** além das seis que existem | depende de arte nova |

## F11 · A sombra — o segundo cérebro com cara

O plano inteiro está em `docs/atlas/sombra.md`. A regra que a salva de virar
mascote, e que vale a pena repetir aqui:

> **A sombra nunca diz nada que não possa citar.**

| # | O que entrega | Estado |
| --- | --- | --- |
| S1 | Existe e segue a personagem. Não fala | **feito** |
| S2 | Fala do **plano**: o mês negativo, o aperto, um gasto lançado, as alavancas | **feito**, sem modelo nenhum |
| S3 | Fala dos **livros**: o atraso, o que o mês pede, o que vem a seguir | **feito** |
| S4 | Fala com o **modelo**, pelo `explain`, e só o que passa no verificador | F6.7 (Ollama a correr) |
| S5 | **Monitoriza**: verifica sozinha e só interrompe quando algo mudou de estado | **feito** — a assinatura dos números, guardada |

**A S2 provou a ideia, que era o que ela tinha para fazer.** Hoje, a correr:
«O saldo fica negativo em Jan 2027: −1.804,60 €», com a fonte colada e sem
um modelo pelo meio. Se uma sombra de molde com factos reais já é útil, o
resto é melhoria; se não fosse, nenhum LLM a salvava.

## F6 · A inteligência — o segundo cérebro · **a maior lacuna**

Isto é o que falta para o ATLAS ser o ATLAS, e não estava na lista anterior.
Hoje o sistema calcula; não interpreta nem explica. O ciclo desenhado na
arquitetura é **interpretar → recuperar → calcular → explicar**, e só o terceiro
passo está ligado.

| # | Tarefa | Depende de |
| --- | --- | --- |
| F6.1 | **Dar um chamador ao `complete`** | **feito** — `POST /intelligence/explain` |
| F6.2 | **Explicar** com a regra do ADR-006 | **feito** — e a regra é **verificada**: todo o número da resposta tem de ser um dos dados, e arredondar conta como inventar |
| F6.2b | Ligar o botão «o banco explica» no painel do banco | F6.1 (a Dívida 1 caiu) |
| F6.3 | **O ciclo completo** num endpoint: pergunta → interpretar → recuperar (vetores + grafo + registos) → calcular → explicar | F6.1, F6.2 (a Dívida 1 caiu) |
| F6.4 | **Extração de factos**: uma nota escrita à mão vira entidades e relações no grafo, com confirmação antes de gravar | F6.1 |
| F6.5 | **O conselheiro no mundo**: perguntar de dentro do banco «consigo mudar em Fevereiro?» e ter resposta com os números por trás | F6.3 |
| F6.9 | **O verificador fora do `explain`**: a regra «todo o número tem de ser um dos dados» aplicada a quem não é modelo nenhum | **feito** — a sombra passa por ele cada frase de molde, e já apanhou um caso a sério (os números dentro dos nomes das alavancas) |
| F6.6 | Registo de cada chamada ao modelo: pergunta, contexto recuperado, resposta — auditável, porque uma resposta sem rasto não se pode contestar | F6.1 |
| F6.7 | Ollama a correr de facto, com um modelo escolhido e fixado | — |
| F6.8 | Reindexar a memória quando o modelo de embeddings mudar | falta (a Dívida 1 caiu) |

## F7 · A personagem

| # | Tarefa | Estado |
| --- | --- | --- |
| F7.1 | A personagem no mundo | **feito, e refeita três vezes** — deixou de ser o modelo 3D do Kenney e passou a ser **ele**, em píxeis. A segunda vez foi pela cara: a cabeça a dez píxeis com o cabelo só por cima deixava uma laje de pele onde nenhum rosto cabia. A terceira foi por fora: o desenho em código chega para a repetição e não chega para o estilo, e a folha que ele veste hoje veio de um gerador e entrou pelo `scripts/folha_gerada.py` — 40 píxeis por quadro, 32 cores, as quatro direcções alinhadas pela cabeça. O Aseprite continua a desenhar os outros cinco visuais, e por isso o guarda-roupa tem duas mãos ao mesmo tempo |
| F7.2 | **Editor de personagem** | **feito** — o guarda-roupa: seis visuais (cabelo, chapéu, cor do fato), troca ao vivo, guardada |
| F7.3 | A escolha persiste e entra na composição do sprite por camadas | **feito por outra via** — cada visual é uma folha inteira exportada do Aseprite, não camadas compostas em tempo de execução |
| F7.4 | Animação de passo | **feito** — quatro fotogramas por direcção, da folha |
| F7.11 | **A sombra, a criatura**: 24×24, halo, corpo e olhos, farrapos irregulares para a silhueta nunca ser um rectângulo; as oito linhas de direcção iguais de propósito | **feito** |
| F7.5 | A arte final, depois de os lugares terem forma | F2–F5 |
| F7.6 | **Kit 3D CC0 para os edifícios** em vez de geometria à mão | **feito** — Kenney «Fantasy Town Kit», CC0 1.0, 167 modelos GLB |
| F7.7 | *See-through* no que fica entre a câmara e a personagem: a 42° os telhados tapam quem anda | **feito, e já estava** — vem da referência (`see-through.js`, ADR 027) e cobre a nossa vila porque o `seeThrough(lobbyRoot)` corre dentro do `prepareTown`, depois de a vila entrar. Verificado no mundo: de pé a sul da torre, o telhado vermelho abre um círculo pontilhado à volta dele. A moldura fica de fora de propósito — está para lá da vila e nunca se mete entre a câmara e ninguém |
| F7.8 | O **chão** deixa de ser o atlas 2D | **feito** — malha com cor por vértice, tirada da paleta do próprio kit |
| F7.10 | Os **candeeiros** ainda são feitos à mão; o kit tem `lantern.glb` | F7.6 |
| F7.9 | Telhados montados peça a peça (`roof-gable`, `roof-corner`) em vez de um bico escalado | F7.6 |

## F8 · A porta — MCP

| # | Tarefa | Depende de |
| --- | --- | --- |
| F8.1 | Servidor MCP: a porta por onde uma interface externa fala com o segundo cérebro | — |
| F8.2 | Ferramentas expostas: recuperar, simular, registar um evento | F8.1 |

## F9 · Os outros domínios da vida

O ATLAS existe para ligar domínios. Com um só, a pergunta que o justifica — *«o
livro que li em março levou a quê?»* — não tem resposta possível, porque não há
nada do outro lado da seta.

| # | Domínio | O que precisa |
| --- | --- | --- |
| F9.1 | **Leitura** | já começa na F4; ligar livro → ideia → decisão |
| F9.2 | **Saúde e treino** | tabelas, motor, lugar no mundo |
| F9.3 | **Carreira e estudo** | o mestrado já está no financeiro; falta o lado não-monetário |
| F9.4 | **Projetos** | o que está em curso, o que travou, porquê |
| F9.5 | Cada um segue o «como nasce um domínio» da arquitetura: spec, OpenAPI, Red provado, migração, serviço, motor puro, lugar | — |

---

## Dívida declarada

| # | Dívida | Porquê está parada |
| --- | --- | --- |
| 1 | ~~**Correr o gate de integração**~~ | **paga a 8/Dez/2026.** As seis suites correram inteiras — 102 testes, verdes — num PostgreSQL em WebAssembly (`pnpm test:integration:pglite`), em memória, sem Docker, sem rede e sem privilégios. A guarda do `test-target.ts` não foi tocada: o porto 55432 e o nome da base valem para os dois caminhos. A primeira corrida encontrou três defeitos reais — conflitos a sair como 500, uma cadeia cortada a dizer que tinha acabado, e zero pedaços em todos os documentos — e está tudo em `api/docs/testing.md` |
| 2 | Migrar o plano de `localStorage` para a API | já não está parada: a 1 caiu |
| 3 | Migrar a lista de livros de `localStorage` para a API | já não está parada: a 1 caiu |
| 4 | A sombra da figura lê-se mal junto a um candeeiro | decisão conjunta com a arte |

**A dívida 1 era a mais pesada e deixou de existir.** Ficou por aqui o que ela
ensinou: esteve parada semanas à espera de uma máquina, e a frase que a fechava
era «quando o Docker voltar». Esperar por uma máquina não é um plano. Quando o
caminho sem Docker foi escrito, a primeira corrida devolveu três defeitos que
estavam no código desde o dia em que foi escrito — a prova de que *tipado e
revisto* não é *executado*.

As dívidas 2 e 3 dependiam desta e já não estão bloqueadas.

---

## A ordem que eu recomendo

Reescrita em Dezembro/2026, depois de três das quatro linhas anteriores
ficarem feitas.

1. **F6.7, e logo a seguir a S4** — pôr o Ollama a correr com um modelo
   escolhido e fixado, e deixar a sombra falar com ele. É o único passo que
   falta para o ciclo **interpretar → recuperar → calcular → explicar** estar
   ligado de ponta a ponta, e a fechadura que o torna seguro já está posta e
   testada: o verificador recusa qualquer frase com um número que não lhe foi
   dado. É também independente do Docker.
2. **F4.3–F4.4** — a memória com cara. A dívida 1 caiu, a API corre contra uma
   base real com um comando, e é isto que estava atrás das duas: é o que dá o
   outro lado da seta à pergunta que justifica o projeto. A ingestão precisa
   do Ollama para os vetores; a lista de livros e as notas não precisam de
   modelo nenhum e podem migrar já.
3. **As dívidas 2 e 3** — o plano e a lista de livros a saírem do
   `localStorage` para a API. Esperavam pelo gate e o gate já corre.
4. **As três peças que faltam ao guarda-roupa** — a boina, a cartola e o
   cabelo curto mudam a forma e não a cor, e por isso são as únicas que
   sobraram da mão do Aseprite enquanto os três fatos já vêm da folha
   gerada. Lado a lado na montra, vê-se.
