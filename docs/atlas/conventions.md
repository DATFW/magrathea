# Convenções de código

A base é a norma Protel `scalable-node-rest`. O que está aqui são as suas
regras aplicadas a este projeto, mais as decisões que a norma deixa em aberto.

## Idioma

| O quê | Idioma |
| --- | --- |
| Comentários de código | **inglês** |
| Mensagens de commit | **inglês**, em Conventional Commits |
| Identificadores, nomes de ficheiros, erros da API, contrato OpenAPI | **inglês** |
| Documentação em `docs/atlas/` e `api/docs/` | **inglês** — em migração; ver abaixo |

Isto mudou. A regra anterior punha os comentários em português, e a razão estava
escrita: *«o projeto tem um autor, que pensa em português, e os comentários
existem para ele os ler daqui a um ano»*. Essa razão caducou no dia em que o
projeto passou a ter mais gente — um comentário que metade da equipa não lê é
pior do que nenhum, porque dá a impressão de que o código está explicado.

**A mudança é para a frente, não para trás.** Há milhares de linhas de
comentário em português no repositório, e traduzi-las em bloco seria um diff
enorme sem um único teste a protegê-lo. Traduz-se o que se toca: o ficheiro que
abres para mudar sai em inglês.

Os documentos também passam a inglês, e por uma razão prática: o repositório
vai ser público. [`braindump.md`](braindump.md),
[`sdd.md`](sdd.md) e [`dados-pessoais.md`](dados-pessoais.md) já estão
traduzidos; os restantes ainda não, e **este ficheiro é um deles**. Uma tradução
parcial é um estado de transição honesto; uma que diverge do original é um
defeito, e reporta-se como qualquer outro.

## Ficheiros e nomes

| Coisa | Padrão | Exemplo |
| --- | --- | --- |
| Ficheiros de módulo | `<domínio>.<papel>.ts` | `finance.service.ts` |
| DTO | `<domínio>-response.dto.ts` | `event-response.dto.ts` |
| Componentes React | PascalCase | `MonthCard.tsx` |
| Motores e utilitários | camelCase | `scenarios.ts`, `brLoan.ts` |
| Testes de motor | `<nome>.test.ts` | `engine.test.ts` |
| Testes de API | `<nome>.spec.ts` | `health.spec.ts` |
| Testes de integração | `<nome>.int.spec.ts` | `events.int.spec.ts` |
| Tabelas e colunas | snake_case | `plan_events`, `occurred_at` |
| Campos do contrato | camelCase | `occurredAt`, `nextCursor` |

A separação `.test.ts` / `.spec.ts` / `.int.spec.ts` não é estética: são três
suites com dependências diferentes. `pnpm test` corre as duas primeiras e não
precisa de nada; a terceira exige Docker. Misturá-las faria o comando mais
comum falhar quando a base de dados não está a correr, escondendo a diferença
entre «o código está errado» e «a base não está a correr».

## Imports

ESM com `NodeNext`. **Imports relativos levam `.js` explícito**, mesmo
apontando para `.ts`:

```ts
import { runCashflow } from "./engine.js";
```

Não é opcional e não é um erro de digitação — é como o Node resolve ESM. O
`tsconfig` do cliente usa resolução de bundler e perdoa a omissão; o da API
não. Foi assim que doze ficheiros de `shared/finance/` apareceram sem extensão e
só a API os apanhou.

Aliases: `@shared/*` para `shared/`, `@/*` para `client/src/`. Nunca `../../..`.

## Comentários

Comentam-se **razões**, não mecânica.

```ts
// Mau: incrementa o contador
counter++;

// Bom: o limite é o tamanho da árvore — uma referência circular pára aqui
// em vez de pendurar a interface.
while (current && chain.length <= tree.length) {
```

Vale sempre um comentário: uma guarda de segurança, uma fronteira de transação,
um timeout, uma chave de idempotência, uma restrição de compatibilidade, e
qualquer sítio onde o óbvio está errado.

Não vale: repetir a assinatura, explicar sintaxe, ou código morto comentado.

Um ficheiro complexo ganha um `.md` ao lado quando o contrato não cabe num
comentário de topo. Uma pasta importante ganha um `README.md` com dono,
dependências permitidas, pontos de entrada e onde estão os testes.

## Erros

Um `AppError` com código estável, um handler final de quatro argumentos, e
nada mais a escrever corpos de erro.

| Código | Estado | Quando |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400, 413, 415 | entrada recusada |
| `UNAUTHORIZED` | 401 | sem sessão válida |
| `FORBIDDEN` | 403 | com sessão, sem direito |
| `NOT_FOUND` | 404 | rota ou recurso |
| `CONFLICT` | 409 | violação de constraint conhecida |
| `INTERNAL_ERROR` | 500 | tudo o resto |

Só um `AppError` atravessa com a sua mensagem. Qualquer outro erro vira 500
genérico, com o diagnóstico só no log correlacionado. Nunca se confia no
`status` nem na `message` de um erro arbitrário — é por aí que fogem detalhes
internos.

Violações de constraint mapeiam-se **pelo nome da constraint**, nunca pelo
texto da mensagem do driver.

## Logs

Pino. `console.*` não é registo aplicacional — é depuração que ficou esquecida.

Redigir sempre: `authorization`, `cookie`, `password`, `token`. Nunca registar
payloads crus de pedidos: num sistema que guarda finanças e conversas, o log
passa a ser uma segunda cópia dos dados, sem os mesmos controlos.

## Propriedade

**Nenhuma query sem o dono no predicado.** Nem de leitura, nem de escrita, nem
«só para contar».

Enquanto não houver autenticação, o ator vem de um middleware que lê um dono
único de configuração. Quando a autenticação entrar, substitui-se esse
middleware — e nenhum SQL muda. É esse o teste de que a regra foi respeitada:
se a fatia de autenticação obrigar a mexer em repositórios, a regra foi
quebrada algures.

O dono nunca é projetado num DTO. Quem chama só vê o que é seu, por isso o
campo não transporta informação e expõe o identificador.

## Testes

### SDD antes de TDD

Antes do primeiro teste, a spec: propósito, atores, permissões, DTO de entrada
e saída, estados, dados e migrações, garantias de falha, e os cenários
numerados com identificador. Cada cenário vira um teste que cita o
identificador no comentário.

### Red tem de ser provado

Correr o teste antes de existir implementação e guardar o que falhou. **A
asserção de comportamento tem de falhar pela razão certa.** Um módulo em falta,
um erro de compilação, Docker em baixo ou uma base suja não são Red — são o
teste a não ter corrido.

Quando o comportamento já funciona, escreve-se um teste de caracterização e
diz-se que é isso. Não se fabrica uma falha.

### Green é o mínimo

A implementação mais pequena que faz passar o mesmo teste, sem enfraquecer a
asserção, sem saltar o caminho triste, sem acrescentar dependências para
contornar a falha.

### O gate de integração

PostgreSQL real, em Docker, local e no CI. **Nenhuma base alternativa conta** —
nem SQLite, nem em memória, nem ORM simulado, nem a base da aplicação.

```powershell
pnpm test:db:up
pnpm db:test:migrate
pnpm test:integration
pnpm test:db:down
```

O alvo é validado antes de qualquer ligação: `NODE_ENV=test`,
`DATABASE_URL_TEST` explícito, o porto do serviço Docker e o nome exacto da
base. Um sufixo `_test` não prova nada — uma base de produção chamada
`app_test` existiria e seria truncada pela suite. Ver `api/src/db/test-target.ts`.

Se o Docker não estiver disponível, o gate reporta-se **bloqueado**. Não se
substitui a base e não se declara verde.

### O que se testa

| Regra | Caminho feliz | Caminho triste |
| --- | --- | --- |
| Autenticação | sessão válida funciona | token errado, malformado, antigo, revogado |
| Autorização | o dono lê e escreve | outro dono não vê nem altera; estado inalterado |
| Validação | entrada válida, datas ISO | campos em falta, JSON partido, campo desconhecido |
| Persistência | linhas e constraints certas | conflito conhecido, rollback sem escrita parcial |
| Erros | erro conhecido cumpre o contrato | exceção inesperada dá 500 genérico |

Para uma mutação recusada, provar que **nada mudou** — não basta o código de
estado.

### Motores

Os motores de `shared/` testam-se sem base de dados e sem rede. São puros.

Quando um valor por omissão muda, os testes históricos não podem partir: fixam
o cenário da altura. É para isso que existe `shared/finance/fixtures.ts` — mudar
`DEFAULT_ASSUMPTIONS` partiu 26 testes de uma vez antes de ele existir.

**Nenhum teste lê `defaults.ts`.** Os cenários congelados estão em `fixtures.ts`
com valores literais, e a semente da aplicação pode ser substituída sem tocar
num teste. Isto não é arrumação: a semente de hoje são factos reais de uma
pessoa e tem de sair — [`dados-pessoais.md`](dados-pessoais.md).

## Commits

Conventional Commits, em inglês:

```
feat(finance): add scenario wizard
fix(api): mount static files before the 404 handler
docs(atlas): record the architecture decisions
refactor(plan): extract the surface builder
test(events): cover the swallowed-decision guard
```

O histórico tem uma faixa de mensagens em português, de quando o projeto tinha
um autor só. Não se reescreve — reescrever o histórico para arrumar a prosa é
trocar um incómodo por um risco. Daqui para a frente, inglês.

Ramo principal e ramos de funcionalidade. Sem Git Flow — ver
[ADR-008](decisions.md).

## O que não fazer

- Repositórios genéricos que espelham a ORM.
- Contentor de injeção de dependências, barramento de eventos, CQRS.
- Classes com `.execute()` para operações simples.
- Abstrair antes do segundo caso real.
- DTO reaproveitado como payload de insert.
- `float` para dinheiro. Cêntimos, como inteiro.
- Listas sem limite e sem ordenação.
- Uma transação com um pedido HTTP lá dentro.


## Diagramas

Os diagramas da documentação são **PNG gerados por código**, em
`scripts/diagrams.py`, e gravados em `docs/atlas/diagrams/`.

    python -I scripts/diagrams.py

Não se desenham à mão numa ferramenta externa. A razão é a mesma que leva a
paleta da arte a ser extraída do atlas em vez de escrita à mão: um desenho
mantido à parte fica desactualizado em silêncio no dia em que a arquitetura
muda, e a partir daí há duas versões sem ninguém saber qual é a verdadeira.
Sendo código, o diagrama vive ao lado do que descreve e corrigi-lo é uma linha.

Duas regras para quem os mexer:

- **a cor diz o que está provado.** Verde é exercido por testes; laranja é
  escrito e nunca exercido. Um diagrama que esconda essa diferença mente por
  omissão, e é precisamente a distinção que este projeto faz em todo o lado;
- **sem dependências novas.** Usa-se o PIL, que já cá estava. Desenha-se ao
  dobro e reduz-se, para as arestas saírem suaves sem depender do antialiasing
  de texto do sistema.
