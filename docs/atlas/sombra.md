# A sombra, a roupa e a casa

O plano para o que foi pedido em Dezembro/2026: um companheiro que monitoriza,
um personagem que se edita, uma loja de roupa, uma casa, um guarda-roupa da
semana, e a biblioteca com o calendário de leitura de 2027.

Este documento existe antes do código porque é trabalho de dimensão, e porque
há aqui uma ideia estrutural que vale mais do que qualquer uma das peças.

> **Estado, 6 de Dezembro de 2026.** Está tudo construído menos a S4, que
> espera pelo Ollama a correr. O que o plano diz abaixo manteve-se de pé quase
> por inteiro; onde a realidade o corrigiu, está marcado **«na prática»**.

---

## A ideia estrutural: não são enfeites, é o mesmo sistema vestido de outra maneira

A tentação é ler isto como uma lista de coisas bonitas para acrescentar. Não é
— e tratá-lo assim seria construir um jogo ao lado da aplicação em vez de os
fundir.

| O que foi pedido | O que é, por baixo |
| --- | --- |
| a loja de roupa | o **mercado**, com outro inventário. Comprar um chapéu é `addEntry(mês, "chapéu", −30)` — o mecanismo já existe e já está testado |
| a casa | os **custos fixos**, que o motor já modela (`rent2026`, `variableCosts`). O que muda é poder entrar neles |
| o guarda-roupa da semana | uma simulação **semanal**, e o motor é mensal. **É a única peça que pede motor novo** |
| a sombra | a **camada cognitiva** (F6), com cara. Não é um chatbot ao lado: é a interface do que já está construído |
| a biblioteca | a **memória** (F4), com dados reais — o calendário de 2027 |

Isto é uma boa notícia e uma exigência ao mesmo tempo. Boa notícia: quase tudo
assenta em motores que existem e estão testados. Exigência: se o chapéu que se
compra não mexer no plano, isto vira um jogo de vestir com uma folha de cálculo
escondida atrás — exactamente o que o lobby existe para não ser.

**A regra que vale para tudo o que se seguir:** nada se veste, compra ou entra
sem deixar rasto no plano. Se não custa nada, não vai para o mundo.

---

## A sombra

### O que ela é

Um companheiro que anda com a personagem e fala quando tem alguma coisa para
dizer. Monitoriza o que o ATLAS já sabe: o plano, os livros, e — quando
existir — a agenda.

### O risco, dito à cabeça

**É a peça com maior probabilidade de virar brinquedo.** Uma mascote que diz
coisas genéricas («estás a ir bem!») é pior do que não existir: ensina a
ignorá-la, e no dia em que ela tiver algo importante a dizer ninguém lê.

### A regra que a salva

A mesma que já governa a camada de inteligência, aplicada a um companheiro:

> **A sombra nunca diz nada que não possa citar.**

Cada frase dela carrega a sua fonte — um mês do plano, um livro da lista, uma
entrada da agenda. Uma frase sem fonte não sai. O verificador de
`shared/intelligence/explain.ts` já faz metade disto: garante que todo o número
que o modelo escreve é um dos números dados.

Consequência prática: **a sombra cala-se muito.** É o comportamento correcto.
Um companheiro que fala três vezes por dia com um facto na mão vale mais do que
um que fala a toda a hora.

### Fases

| # | O que entrega | Estado |
| --- | --- | --- |
| S1 | A sombra existe e segue a personagem. Não fala | **feito** |
| S2 | Fala do **plano**: o mês apertado, um gasto lançado, uma alavanca ligada. Sem LLM — frases de molde, com o número ao lado | **feito** |
| S3 | Fala dos **livros**: o que está atrasado no calendário, o que vem a seguir | **feito** |
| S4 | Fala com o **modelo**, pelo `explain`, e só o que passa no verificador | falta — espera pelo Ollama (F6.7) |
| S5 | **Monitoriza**: verifica sozinha e só interrompe quando algo mudou de estado | **feito** |

**A S2 é a que prova a ideia** e não precisa de modelo nenhum. Se uma sombra
com frases de molde e factos reais já for útil, o resto é melhoria. Se não for,
nenhum LLM a salva.

### Na prática — o que a construção ensinou

**Verificar frases de molde não é redundante, e é a decisão que mais vale
aqui.** Eu escrevi as frases, os números vêm das variáveis: parecia que o
`verifyAnswer` não tinha nada que fazer na S2. Tem duas coisas. A primeira é
que fecha a porta por onde a S4 vai entrar — quando o modelo começar a
escrever estas frases, a fechadura já está posta e testada em vez de ser
acrescentada por cima. A segunda é que apanhou um caso a sério logo: metade
das alavancas traz números no nome — o nome de uma alavanca é derivado do
plano, e diz o montante que ela move — e nomear uma alavanca ligada sem dar
esse montante como facto **era inventar o número**. O verificador deitou a
frase fora, e tinha razão.

**A assinatura da S5 são os números, não o texto.** Guardar o texto parecia
equivalente. Não é: o texto muda quando eu mexo numa frase de molde, e isso
faria a sombra interromper por causa de um commit meu. Os números só mudam
quando o plano muda, que é a definição de «mudou de estado».

**O `E` dela vem por último no árbitro.** Ela anda sempre a dois metros e meio
da personagem, por isso reclamar o `E` cedo roubava-o a tudo o que tem lugar
fixo. Em campo aberto, onde o `E` não é de ninguém, é dela.

**Quatro segundos de respeito a chegar.** O aviso disparava no primeiro
fotograma em que a sombra existia — por cima do ecrã ainda a aparecer — e o
balão expirava antes de alguém o ler. Um aviso que ninguém lê é um aviso que
não foi dado.

**O `Recado` não mora no motor financeiro.** Mudou para
`shared/intelligence/`, porque o dinheiro é o primeiro domínio de que ela fala
e não o único: deixá-lo em `shared/finance/` obrigava a torre a importar
finanças para falar de livros.

---

## O personagem, a loja e o guarda-roupa

### O que o kit dá, e o que não dá

Verificado no pacote, não presumido: o **Kenney Mini Characters** traz 20
corpos inteiros e acessórios — óculos, óculos de sol, máscara, bengala, espada,
escudo, arco, lança, mala. **Não traz chapéus nem cabelos**: cabelo e roupa
vêm cozidos em cada corpo.

Ou seja, «colocar chapéu, mudar cabelo» **não se faz com o que temos**. Três
caminhos, por ordem de custo:

| Caminho | O que custa |
| --- | --- |
| **20 corpos + acessórios** | nada. É o editor de hoje, mais os acessórios que o pacote já tem |
| **Procurar um pacote modular CC0** | uma busca; o Kenney pode ter um. Por confirmar — não consegui abrir o site |
| **Modelar as peças** | caro, e fora do que este projeto sabe fazer bem |

**Proponho o primeiro agora e o segundo a seguir**, porque o primeiro já dá
uma loja com stock real e o segundo pode nunca existir.

**Na prática, nenhum dos três.** O que aconteceu foi um quarto caminho, que
este plano não previu porque na altura a personagem ainda era um modelo 3D do
Kenney: ela passou a ser **desenhada no Aseprite**, em píxeis, e aí chapéu e
cabelo custam o que custa desenhá-los — que é pouco, porque o `draw-avatar.lua`
já os tem por parâmetro. Seis visuais, e cada um é uma folha inteira.

A consequência para o guarda-roupa é real e está escrita no motor: **cada peça
é um visual inteiro, não uma camada**. Seis peças são seis fatos possíveis e
não seis vezes seis.

### A loja de roupa

A loja **é o mercado com outro inventário**. Cada peça tem preço, e comprá-la:

1. lança a despesa no mês corrente — `addEntry`, que já existe;
2. põe a peça no guarda-roupa;
3. deixa-a disponível para vestir.

**Uma peça que não se compra não se veste.** É isso que faz a loja ser parte da
simulação em vez de um menu de aparência.

### O guarda-roupa da semana

É a peça que pede **motor novo**, e a única. O motor financeiro trabalha em
meses; um guarda-roupa semanal é outra granularidade.

A pergunta que ele responde não é financeira — é «o que visto esta semana com
o que tenho?». O que o liga ao dinheiro é o inverso: **vê-se depressa o que
falta**, e o que falta tem preço na loja.

Motor puro novo, testável sem GPU nem base de dados — como todos os outros.

**Na prática ficou em `client/src/modules/wardrobe/` e não em `shared/`.** O
`shared/` é o que os dois lados usam, e a API não veste ninguém; alargar o
significado de `shared/` para caber um guarda-roupa era a mentira maior.

E a medida do que falta precisou de duas, não de uma. Com duas peças alternadas
a semana já não tem repetições seguidas, por isso «tira zero repetições»
aparecia ao lado de todas as peças — verdade, e inútil: ele veste a mesma coisa
quatro dias em sete. O que a terceira peça melhora é a **variedade**.

### A casa

Entrar na casa e ver os custos fixos como objectos: a renda é a porta, a luz é
o candeeiro, a internet é a mesa. Mexer num deles muda o plano.

É o mesmo que a estante dos 66 meses tentou fazer e falhou duas vezes, e a
lição aplica-se: **poucos objectos, não sessenta e seis.** Os custos fixos são
cinco ou seis. Isso tem hipótese.

**Na prática, metade.** A casa está construída e o painel edita os quatro
números dos custos fixos, com os cinco anos somados ao lado. O que ainda não
existe é a parte de **ver cada custo como um objecto** — a renda na porta, a
luz no candeeiro. Fica por fazer, e continua a ser boa ideia pela mesma razão:
são cinco ou seis coisas, não sessenta e seis.

---

## A biblioteca

O calendário de 2027 — **34 livros, 12 meses** — é o primeiro conjunto de
dados reais que o ATLAS tem fora do financeiro. Entra como tal.

| # | O que entrega | Depende de |
| --- | --- | --- |
| B1 | O calendário carregado na torre: mês, livros, carga | — |
| B2 | Estado de leitura e ritmo: o que está atrasado face ao mês corrente | B1 |
| B3 | As três regras de leitura — principal, paralelo, oportunidade — como campos do livro | B1 |
| B4 | A nota de cada livro indexada na memória vetorial | Dívida 1 |
| B5 | «O livro que li em março levou a quê?» — recuperação híbrida com cara | B4, F5 |

A **B5 é a razão de o ATLAS existir**. Tudo o resto nesta lista é infra-estrutura
para lá chegar.

### Uma nota sobre o ritmo

O calendário diz 30–40 páginas por dia e 3 livros por mês. Setembro tem quatro
e Junho tem um. **A carga não é uniforme e o calendário já o sabe** — a coluna
«carga estimada» diz «muito alta» em cinco meses seguidos, de Maio a Outubro.

Isso é um facto que a sombra pode usar: não «estás atrasado», mas «estás no
quarto mês seguido de carga muito alta». A diferença entre ralhar e informar.

---

## A ordem que recomendo

1. **B1** — o calendário na torre. É dado real, não custa nada, e torna a torre
   dele em vez de um exemplo.
2. **S2** — a sombra a falar do plano, sem LLM. Prova a ideia com frases de
   molde e factos reais.
3. **A loja + os acessórios** — stock pequeno, com preço, a lançar no plano.
4. **A casa** — cinco ou seis custos fixos como objectos.
5. **O guarda-roupa** — motor novo, quando houver roupa que chegue para o
   justificar.

E, atravessado em tudo: **se não custa nada, não vai para o mundo.**
