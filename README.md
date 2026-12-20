# Magrathea

> **Formerly ATLAS.** New to the team? Start with [`docs/magrathea/README.md`](docs/magrathea/README.md): who works on what, the architecture, and how to vibe code with the team skills. This README still describes the project under its old name and is being rewritten.

Um sistema cognitivo pessoal: guarda factos sobre a vida de uma pessoa, liga-os
entre domínios, e deixa simular decisões antes de as tomar.

A pergunta que justifica o projeto não é *«quanto gastei em livros?»* — é **«o
livro que li em março levou a quê?»**.

O **simulador financeiro** é o primeiro módulo, e está construído. A memória e
o grafo existem como API e ainda não têm interface.

![A arquitetura do ATLAS](docs/atlas/diagrams/arquitetura.png)

---

## A aplicação é um lugar, não um painel

Não há páginas. Abre-se numa vila à noite e anda-se lá dentro; cada domínio é um
sítio, e carregar em `E` à porta abre o que lá se faz.

| Lugar | O que lá está |
| --- | --- |
| **O banco** | o conselho e as alavancas · o livro-razão dos 66 meses · os 18 caminhos possíveis · aluguel contra empréstimo |
| **O cartório** | a compra · alugar contra comprar · o empréstimo · os mestrados |
| **O mercado** | lançar um gasto num mês e ver o efeito no plano |
| **A torre de Alexandria** | a lista de livros |

![Os lugares, e o que cada um abre](docs/atlas/diagrams/lugares.png)

Isto substituiu onze páginas, que foram apagadas depois de os números de cada
painel terem sido conferidos contra a página que ele substituía. Essa
conferência apanhou quatro defeitos que não davam erro nenhum — está contada em
[`docs/atlas/tarefas.md`](docs/atlas/tarefas.md).

---

## O que está construído, e o que não está

### Construído e verificado — **532 testes, sem rede nem base de dados**

| Peça | O que faz |
| --- | --- |
| `shared/finance/` | projeta 66 meses, reconcilia com o extrato, ordena cenários, resolve a superfície aluguel×empréstimo |
| `shared/graph/chains.ts` | composição de caminhos no grafo, com ciclos, tecto e ordenação |
| `shared/memory/` | divisão de documentos e recuperação híbrida (`similaridade × força × 0,7^saltos`) |
| `shared/intelligence/explain.ts` | **verifica** que o modelo não inventou números |
| `client/src/modules/lobby/engine/` | movimento, colisão com subdivisão, enquadramento da câmara |

### Escrito e **nunca exercido contra um Postgres**

`auth`, `events`, `entities`, `plan`, `memory`, `recall` e `intelligence`. As
suas suites de integração existem e nunca correram, porque o Docker desta
máquina está em baixo — a causa está diagnosticada em
[`api/docs/testing.md`](api/docs/testing.md).

Enquanto durar, **nenhum desses módulos está pronto para uma etapa de
aplicação**, e está escrito assim em vez de ficar implícito.

---

## A regra que define a camada de inteligência

![O ciclo cognitivo](docs/atlas/diagrams/ciclo-cognitivo.png)

O cálculo é determinístico e testado; o LLM interpreta e explica. Isso costuma
viver como uma frase no prompt, e uma frase no prompt não é uma garantia. Aqui
é **verificada**:

> Todo o número que aparece na resposta tem de ser um dos números dados.

Uma resposta que a viole devolve 502 com a lista dos números inventados e **não
é entregue**. Arredondar conta como inventar: «cerca de 1.800 €» sobre um facto
de 1.843 € é um número que não existe no plano.

---

## Como correr

```bash
pnpm install
pnpm dev          # o lobby, em http://localhost:3000
pnpm test         # 600 testes, sem dependências externas
pnpm check        # typecheck
```

Para correr a **API**, é preciso uma base de dados. Esta não precisa de se
instalar — é um PostgreSQL em WebAssembly, com os dados em `.dados/dev`:

```bash
pnpm db:dev       # fica a atender no 55433; Ctrl+C para parar, os dados ficam
pnpm api:dev      # noutro terminal, com o DATABASE_URL do .env.example
```

Apagar `.dados/` é como se recomeça do zero.

O **gate de integração** é outra base, no porto 55432, em memória e truncada
entre testes. Os portos são diferentes de propósito: é o que impede uma corrida
de testes de apagar o trabalho de uma semana.

Ele corre com um comando, que levanta, migra, testa e desliga:

```bash
pnpm test:integration:pglite
```

Com Docker, o caminho de referência é um PostgreSQL verdadeiro com `pgvector`:

```bash
pnpm test:db:up
pnpm test:integration
pnpm test:db:down
```

Os dois passam pela mesma guarda de alvo. Ver
[`api/docs/testing.md`](api/docs/testing.md).

---

## Documentação

Quem chega ao projeto lê dois, por esta ordem:
[`braindump.md`](docs/atlas/braindump.md) — o que isto é e porquê — e
[`sdd.md`](docs/atlas/sdd.md) — o que está construído e como se trabalha aqui.
Os dois estão **em inglês**, que é a língua do código e dos commits —
[`conventions.md`](docs/atlas/conventions.md) diz porquê.

| | |
| --- | --- |
| [`docs/atlas/braindump.md`](docs/atlas/braindump.md) | **a intenção**: a pergunta, os quatro princípios, e o que não se constrói |
| [`docs/atlas/sdd.md`](docs/atlas/sdd.md) | **a spec do sistema**: atores, dados, contrato, falhas, cenários, e o ciclo SDD → Red → Green → gate |
| [`docs/atlas/README.md`](docs/atlas/README.md) | o mapa, e o que vale cada fonte |
| [`docs/atlas/decisions.md`](docs/atlas/decisions.md) | as nove decisões de arquitetura, com a razão e o custo |
| [`docs/atlas/architecture.md`](docs/atlas/architecture.md) | estrutura, fronteiras, modelo de dados, camada cognitiva |
| [`docs/atlas/tarefas.md`](docs/atlas/tarefas.md) | **o projeto inteiro**: feito, a fazer, e a dívida |
| [`docs/atlas/lobby.md`](docs/atlas/lobby.md) | a interface como lugar, e o que ler o código da referência ensinou |
| [`api/docs/testing.md`](api/docs/testing.md) | o que foi provado e o que não foi |
| [`docs/atlas/dados-pessoais.md`](docs/atlas/dados-pessoais.md) | o que neste repositório é dado real de uma pessoa, e o que tem de sair antes de ser partilhado |

---

## Arte

Os modelos 3D e as personagens são do **Kenney**, sob **CC0 1.0**:

- [Fantasy Town Kit](https://kenney.nl/assets/fantasy-town-kit) — edifícios,
  árvores, adereços
- [Mini Characters](https://kenney.nl/assets/mini-characters) — as vinte
  personagens, animadas

As licenças acompanham os ficheiros em `client/public/assets/`. O chão não usa
textura nenhuma: é uma malha com cor por vértice, tirada da paleta do próprio
kit.

A referência de estilo foi [lofi-lobby](https://github.com/YudiG12/lofi-lobby)
(MIT). O que se lhe copiou foi **técnica** — a câmara de lente comprida a 42°,
o nevoeiro que acompanha a distância, o desvanecer do que tapa a personagem. A
arte dela não é copiável: é de terceiros, e o próprio repositório marca-a como
pendente de revisão de licença.
