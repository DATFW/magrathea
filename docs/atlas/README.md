# ATLAS — arquitetura e padrões

Esta aplicação financeira é o **primeiro módulo do ATLAS**, não um projeto
isolado. Estes documentos fixam a arquitetura, a stack e os padrões de código
que valem para o sistema inteiro.

**Entra-se por aqui:** [`braindump.md`](braindump.md) diz o que é e porquê;
[`sdd.md`](sdd.md) diz o que se construiu e como se trabalha. São os dois
curtos, e juntos chegam para um integrante novo começar. Os dois estão em inglês.

| Documento | O que fixa |
| --- | --- |
| [`braindump.md`](braindump.md) | a intenção, os quatro princípios que o código obriga, e o que não se constrói |
| [`sdd.md`](sdd.md) | a spec do sistema: atores, dados, contrato, garantias de falha, cenários |
| [`decisions.md`](decisions.md) | as oito decisões que definem o projeto, com a razão e o custo de cada uma |
| [`architecture.md`](architecture.md) | estrutura de pastas, fronteiras, modelo de dados, camada cognitiva, simulação |
| [`stack.md`](stack.md) | versões fixadas, e o que ficou de fora com o porquê |
| [`conventions.md`](conventions.md) | nomes, imports, erros, logs, testes, commits |
| [`lobby.md`](lobby.md) | a interface: o lobby como forma da aplicação, os lugares, as fases |
| [`dados-pessoais.md`](dados-pessoais.md) | o que é dado real, e o que tem de sair antes do repositório partilhado |

## As fontes, e o que vale cada uma

| Fonte | Autoridade | Uso |
| --- | --- | --- |
| [**Brain dump**](braindump.md) | a intenção do autor | fonte de verdade em arquitetura e princípios |
| **Norma Protel** `scalable-node-rest` | obrigatória | estrutura, contrato, auth, SDD/TDD, gate Docker |
| **PRD Final** (PDF) | visão de produto | modelo de domínio, UX, World Engine, agentes |
| **Protótipo** (zip) | referência | mostra o que tentar e o que evitar |

O PRD diverge do brain dump em tudo o que decide infraestrutura: pede
microserviços, Kubernetes, Neo4j, MongoDB, Pinecone e Kafka — para um
utilizador. O brain dump diz o contrário, com razão explícita. Onde divergem,
vale o brain dump, e a divergência fica registada em `decisions.md`.

## O resumo, em oito linhas

1. Um monólito modular, não microserviços.
2. Uma base de dados: PostgreSQL com pgvector.
3. REST com OpenAPI 3.1, não tRPC.
4. Sessões Bearer opacas, não JWT.
5. Tabelas por domínio sobre um núcleo comum, não um objeto genérico.
6. O cálculo é determinístico e testado; o LLM interpreta e explica.
7. Local-first, com a fronteira do modelo isolada atrás de duas operações.
8. SDD → TDD com Red provado, e PostgreSQL real em Docker no gate.
9. A interface é um lobby habitável, não um painel de controlo.

## Onde está o projeto hoje

**Feito e verificado (458 testes, sem dependências externas):**

- Motor financeiro puro em `shared/finance/` — projeção de 66 meses,
  estratégias, empréstimos, cenários, assistente de decisão e superfície de
  sensibilidade.
- API em `api/` na estrutura da norma: composição sem `listen()`, handler de
  erros de quatro argumentos, Pino com redação, OpenAPI 3.1 válido.
- **Autenticação**: sessões Bearer opacas, resumo SHA-256 em vez do token,
  bcrypt com custo 10, limite da palavra-passe em bytes. O `resolveActor`
  desapareceu — e nenhum SQL mudou, que era o teste de que a propriedade
  estava bem posta desde o início.
- Módulo de eventos, agora protegido por sessão real.
- **Núcleo de entidades e relações**: o grafo dentro do Postgres. `entities` e
  `relations`, travessia recursiva com limite de profundidade, e a composição
  de caminhos num motor puro — `shared/graph/chains.ts`, 25 testes sem base de
  dados, porque a regra do ciclo e o produto dos pesos são justamente as partes
  onde um erro não dá erro, dá uma resposta errada com boa aparência.
- **O fold do registo**: `shared/finance/fold.ts` transforma eventos no estado
  do plano e o estado em eventos. A segunda direção é a migração do
  `localStorage`, e a propriedade que a torna segura — `estado → eventos →
  fold → estado` — é verificável sem base de dados. `GET /plan/state` serve o
  estado dobrado; as escritas continuam a entrar só em `POST /events`.
- O vocabulário de eventos passou de 5 para 11 tipos. A migração mostrou que o
  cliente guardava cinco coisas que nenhum evento sabia dizer, e migrar assim
  perdia-as em silêncio.
- **Memória vetorial**: `documents` e `chunks` com `pgvector`, divisão em
  pedaços num motor puro, ingestão numa transação com a chamada ao modelo fora
  dela, e busca por similaridade filtrada pelo modelo que gerou os vetores — a
  coluna `model` é um predicado e não uma nota.
- **A fronteira do modelo** (ADR-007): a interface `LanguageModel` com duas
  operações, o adaptador do Ollama, e a guarda que verifica a contagem e a
  dimensão antes de emparelhar um vetor com um pedaço. O adaptador pede um
  texto por pedido: com os vetores noutra ordem nada falha, a busca responde com
  confiança, e os embeddings são imutáveis.
- **Recuperação híbrida**: `GET /memory/recall` responde à pergunta para que o
  sistema foi construído — «o livro que li em março levou a quê?». A busca
  vetorial encontra a porta de entrada, o grafo diz para onde foi, e a
  ordenação é `similaridade × força × 0,7^saltos`. O 0,7 é uma calibração com
  nome e com dois testes a prendê-la.
- Cliente React com o simulador mês a mês e o assistente de decisão, ainda com
  o plano em `localStorage` — a troca para a API espera que o gate consiga
  provar o endpoint.

**Escrito mas nunca executado:**

- `auth.int.spec.ts`, `events.int.spec.ts` e `entities.int.spec.ts`. O gate
  de integração está
  bloqueado — o Docker Desktop não alcança a sua própria VM
  (`no route to host` para 192.168.65.7:2375). Detalhe em
  `api/docs/testing.md`. Os três módulos **não** estão prontos para uma etapa
  de aplicação.

**A seguir, por ordem:**

1. Correr o gate de integração assim que o Docker voltar. São cinco suites, e
   a de memória precisa também de um Ollama a correr para ser exercida contra
   um modelo real — os testes usam um modelo determinístico.
2. Trocar o `PlanContext` do `localStorage` para a API — a peça que falta é o
   cliente, e só faz sentido depois de o gate provar `GET /plan/state`.
3. **O lobby** (ADR-009): o cliente inteiro passa a ser um espaço habitável e as
   onze páginas desaparecem. Cinco fases em [`lobby.md`](lobby.md), nenhuma
   delas dependente do Docker.
4. Servidor MCP: a porta por onde uma interface externa fala com o segundo
   cérebro. É também o primeiro chamador do `complete`, que existe desde a
   fatia da memória e ainda não interpreta nada.
