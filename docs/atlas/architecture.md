# Arquitetura do ATLAS

As razões de cada escolha estão em [`decisions.md`](decisions.md). Este
documento descreve o que se constrói, não porquê se descartou o resto.

## O que o ATLAS é

Uma aplicação que guarda factos sobre a vida de uma pessoa, liga-os entre
domínios, e deixa simular decisões antes de as tomar.

O que o distingue de um Notion ou de um gestor de tarefas não é a interface: é
que o contexto se acumula e é consultável. A pergunta que o sistema existe para
responder não é *«quanto gastei em livros?»* — é *«o livro que li em março
levou a quê?»*.

![A arquitetura do ATLAS](diagrams/arquitetura.png)

> Os diagramas são desenhados por `scripts/diagrams.py` e vivem em
> `diagrams/`. São código e não ficheiros de uma ferramenta de desenho, pela
> mesma razão que a paleta da arte é extraída do atlas em vez de escrita à mão:
> um desenho feito à parte fica desactualizado em silêncio, e depois ninguém
> sabe dizer qual das duas versões é a verdadeira.

## Direção arquitetural

**Um monólito modular.** Um processo, um banco de dados, módulos com fronteiras
explícitas. Um worker separado quando houver trabalho assíncrono real.

```
atlas/
├── api/
│   ├── src/
│   │   ├── app.ts                  composição Express; sem listen()
│   │   ├── server.ts               arranque e paragem do processo
│   │   ├── worker.ts               jobs, quando existirem
│   │   ├── config/                 ambiente, lido uma vez
│   │   ├── db/
│   │   │   ├── schema/             um ficheiro por domínio
│   │   │   ├── client.ts           pool
│   │   │   └── test-target.ts      guarda do alvo de testes
│   │   ├── errors/                 AppError + handler de 4 argumentos
│   │   ├── logging/                Pino, com credenciais redigidas
│   │   ├── middlewares/            sessão, ator, limites de transporte
│   │   ├── intelligence/
│   │   │   ├── language-model.ts   a interface; duas operações
│   │   │   ├── ollama.ts           implementação local
│   │   │   ├── remote.ts           implementação HTTP
│   │   │   └── router.ts           escolhe por tarefa
│   │   ├── memory/                 (construído em modules/memory)
│   │   │   ├── ingest.ts           documento → chunks → vetores
│   │   │   ├── retrieve.ts         busca por similaridade + relações
│   │   │   └── graph.ts            recuperação por relações (ver modules/entities)
│   │   └── modules/
│   │       ├── auth/
│   │       ├── entities/            núcleo comum + relações
│   │       ├── finance/
│   │       ├── knowledge/
│   │       ├── memory/              documentos, pedaços, busca vetorial
│   │       ├── plan/                projeção: o fold do registo
│   │       ├── projects/
│   │       ├── routine/
│   │       └── simulation/
│   ├── drizzle/                    migrações SQL versionadas
│   ├── docs/                       openapi.yaml, specs, runbooks
│   └── tests/
├── client/                         React + Vite
├── shared/                         motores puros, usados pelos dois
│   ├── finance/                    motor, cenários, assistente, superfície
│   ├── graph/                      composição de caminhos e deteção de ciclos
│   ├── memory/                     pedaços, e a combinação com o grafo
│   └── <domínio>/                  um por domínio com cálculo próprio
└── docs/atlas/                     estes documentos
```

Cada módulo tem a mesma anatomia:

```
modules/<domínio>/
├── <domínio>.routes.ts           método, caminho, middleware
├── <domínio>.controller.ts       valida a entrada, chama o serviço, mapeia DTO
├── <domínio>.schemas.ts          Zod de tudo o que é consumido
├── <domínio>.service.ts          política, propriedade, transações
├── <domínio>.repository.ts       Drizzle; nenhuma query sem o dono
├── <domínio>-response.dto.ts     projeção pública, sem I/O
└── <domínio>.md                  contrato, invariantes, o que não fazer
```

## Fronteiras

| Camada | Sabe de | Nunca sabe de |
| --- | --- | --- |
| Rotas | método, caminho, middleware | SQL, política |
| Controlador | Zod, DTO, códigos de estado | SQL, decisões de negócio |
| Serviço | política, propriedade, transações | Express, serialização |
| Repositório | Drizzle, predicados, projeções | HTTP, DTO |
| DTO | a forma pública | I/O, permissões |
| Motor (`shared/`) | matemática do domínio | React, Express, base de dados |
| Inteligência | a interface `LanguageModel` | regras de domínio |

A regra que mantém isto de pé: **`shared/` não importa nada de `api/` nem de
`client/`.** É o que permite ao mesmo motor correr no browser e no servidor, e
aos testes do motor não precisarem de base de dados.

## Modelo de dados

### Núcleo comum e tabelas por domínio

Toda a entidade tem um núcleo — identidade, dono, tipo, timestamps — e uma
tabela própria com as suas colunas e as suas constraints.

```sql
create table entities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  kind        text not null,          -- 'book', 'project', 'investment', …
  title       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index entities_user_kind_idx on entities (user_id, kind);

create table books (
  entity_id   uuid primary key references entities(id) on delete cascade,
  author      text not null,
  pages       integer check (pages > 0),
  finished_at date
);

create table investments (
  entity_id     uuid primary key references entities(id) on delete cascade,
  amount_cents  bigint not null check (amount_cents >= 0),
  currency      char(3) not null,
  acquired_at   date not null
);
```

O núcleo é o que torna possível ligar domínios sem os conhecer. As tabelas
próprias são o que torna possível exigir que um investimento tenha montante.

Dinheiro em cêntimos, como inteiro. Nunca `float`.

### Relações: o grafo dentro do Postgres

```sql
create table relations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  source_id   uuid not null references entities(id) on delete cascade,
  target_id   uuid not null references entities(id) on delete cascade,
  kind        text not null,          -- 'inspired', 'funded', 'required', …
  weight      real not null default 1,
  created_at  timestamptz not null default now(),
  constraint relations_edge_unique unique (source_id, target_id, kind),
  constraint relations_no_self check (source_id <> target_id),
  constraint relations_weight_range check (weight >= 0 and weight <= 1)
);
create index relations_source_idx on relations (user_id, source_id);
create index relations_target_idx on relations (user_id, target_id);
```

A cadeia do PRD — livro → nota → projeto → estudo → promoção → investimento —
é uma travessia recursiva:

```sql
with recursive chain as (
  select target_id, kind, 1 as depth
    from relations where source_id = $1 and user_id = $2
  union all
  select r.target_id, r.kind, c.depth + 1
    from relations r
    join chain c on r.source_id = c.target_id
   where r.user_id = $2 and c.depth < 5
)
select * from chain;
```

O limite de profundidade não é opcional. Sem ele, um ciclo — e vai haver
ciclos — corre para sempre. O limite fica **na** recursão: filtrá-lo depois não
é a mesma coisa, porque a recursão já teria corrido.

A base de dados responde o que é alcançável; a composição dos caminhos — o
produto dos pesos, a deteção de ciclos, o tecto de cadeias e a ordenação — é um
motor puro em `shared/graph/chains.ts`, com os seus testes a correr sem Docker.
Está construído: ver [`entities.md`](../../api/src/modules/entities/entities.md).

### Eventos

O que acontece fica registado como facto imutável, não como alteração de
estado. Já existe em `api/src/db/schema.ts` para o plano financeiro, e
generaliza para os outros domínios com a mesma forma: `seq` como ordem total,
`occurred_at` separado de `recorded_at`, payload validado antes de entrar.

Uma correção é um evento novo. Nunca um `UPDATE`.

### Memória vetorial

```sql
create table chunks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  document_id   uuid not null references documents(id) on delete cascade,
  position      integer not null,
  content       text not null,
  embedding     vector(768) not null,
  model         text not null,          -- qual modelo gerou este vetor
  created_at    timestamptz not null default now()
);
create index chunks_embedding_idx on chunks
  using hnsw (embedding vector_cosine_ops);
```

A coluna `model` existe porque vetores de modelos diferentes não são
comparáveis. Sem ela, trocar de modelo de embeddings corrompe a busca em
silêncio — os resultados continuam a aparecer, apenas deixam de fazer sentido.

E não basta a coluna existir: a busca **filtra** por ela. Está construído, com
o `documents` ao lado e a divisão em pedaços num motor puro — ver
[`memory.md`](../../api/src/modules/memory/memory.md).

## A camada cognitiva

![O ciclo cognitivo](diagrams/ciclo-cognitivo.png)

```
pedido
  │
  ├─ interpretar      LLM: o que é que isto quer?
  ├─ recuperar        memória: vetores + relações + registos
  ├─ calcular         motor puro: o número
  └─ explicar         LLM: o que é que o número quer dizer
```

O LLM aparece nas pontas. O meio é determinístico e testado. Um módulo de
domínio nunca importa um SDK de fornecedor — fala com `LanguageModel`:

```ts
export interface LanguageModel {
  complete(prompt: Prompt, options?: CompleteOptions): Promise<string>;
  embed(texts: string[]): Promise<{ vectors: number[][]; model: string }>;
}
```

Duas operações. Cada operação acrescentada é uma amarra ao fornecedor que a
inspirou.

Está construído: a interface, o adaptador do Ollama, e a guarda que verifica a
contagem e a dimensão antes de alguém emparelhar um vetor com um pedaço. O
adaptador pede um texto por pedido — com os vetores noutra ordem, nada falha, a
busca continua a responder com confiança, e os embeddings são imutáveis.

## Simulação

A parte mais madura do sistema, porque já está construída e testada:

| Peça | Onde | O que faz |
| --- | --- | --- |
| Motor | `shared/finance/engine.ts` | projeta 66 meses; 99 testes contra a folha original |
| Decisões | `shared/finance/scenarios.ts` | árvore, fold da raiz à folha, métricas, ranking |
| Assistente | `shared/finance/wizard.ts` | uma pergunta de cada vez, com o efeito ao lado |
| Fold | `shared/finance/fold.ts` | eventos → estado do plano, e o inverso para a migração |
| Sensibilidade | `shared/finance/surface.ts` | duas entradas → uma saída, com a linha de equilíbrio |

A forma generaliza: um domínio simulável precisa de um estado, de decisões que
o transformam, e de métricas comparáveis. A Time Capsule do PRD é esta
estrutura com mais domínios e uma interface diferente — não um sistema novo.

Duas coisas que a implementação atual já ensinou, e que valem para qualquer
domínio:

**Um facto registado não pode ser simulado.** `swallowedByActuals` existe
porque um cenário que mexe dinheiro num mês já reconciliado vê a sua decisão
apagada pelo extrato — e sobe ao topo do ranking com um número certo e uma
conclusão errada. Qualquer domínio com reconciliação vai ter este problema.

**A métrica satura.** O saldo mínimo nunca passa do pior saldo real já
registado, porque um mês fechado é um facto. Uma métrica que satura não é um
defeito, mas quem lê precisa de saber onde está o teto.

## Transações e efeitos

Hoje não há nenhuma: acrescentar um evento é uma linha.

A primeira fronteira real chega com as projeções — ler um intervalo de eventos
e gravar um snapshot derivado tem de ser uma transação, ou um append
concorrente produz um snapshot que não corresponde a estado nenhum.

Efeitos externos (enviar, publicar, chamar uma API de terceiros) ficam fora da
transação e são registados como eventos com o seu próprio estado. Uma transação
não pode ter um pedido HTTP lá dentro.

## Como nasce um domínio

1. **Spec** em `api/docs/specs/<domínio>.md`: propósito, atores, permissões,
   DTO de entrada e saída, estados, dados e migrações, garantias de falha, e os
   cenários numerados.
2. **OpenAPI** atualizado no mesmo passo. O contrato faz parte da spec.
3. **Teste** do primeiro cenário. Correr e **provar o Red** — a asserção de
   comportamento tem de falhar pela razão certa. Um módulo em falta ou um erro
   de compilação não é Red.
4. **Migração**, schema Drizzle, repositório com o dono em todos os predicados.
5. **Serviço**, controlador, rotas — o mínimo para o Green.
6. **Motor puro** em `shared/<domínio>/` se houver cálculo. Testado à parte,
   sem base de dados.
7. **Refactor** com os testes verdes; correr typecheck, lint, build e a suite
   de integração contra o Postgres em Docker.
8. **`<domínio>.md`** com as invariantes que não são óbvias no código.

O passo 3 é o que não se salta. É a diferença entre um teste que prova alguma
coisa e um teste que acompanha o código.
