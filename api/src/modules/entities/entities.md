# Módulo `entities`

Contrato em [`docs/specs/entities.md`](../../../docs/specs/entities.md) e em
[`docs/openapi.yaml`](../../../docs/openapi.yaml). Aqui ficam as invariantes que
não são óbvias ao ler o código, e o que não se deve fazer.

## Porque as relações vivem neste módulo

Uma aresta sem as suas pontas não é um recurso. Separar `relations` num módulo
próprio daria dois módulos em que nenhum consegue validar nada sozinho: a
criação de uma relação precisa de confirmar duas entidades, e a listagem de
entidades não precisa de saber nada de arestas. O acoplamento é num sentido só,
e é aqui que ele fica contido.

## As cinco invariantes

**1. O dono entra em todos os predicados, de leitura e de escrita.** Não é
estilo. A chave estrangeira garante que uma entidade *existe*, não que é tua:
um id de outro dono passa a validação e passa a chave estrangeira. `createdRelation`
verifica as duas pontas com `findEntitiesByIds`, que tem `userId` no `where`,
antes do `insert`. Tirar essa verificação não parte nenhum teste de tipo nem
nenhuma constraint — parte a cena RL-05, e é por isso que ela existe.

**2. Outro dono é 404, nunca 403.** Um 403 confirma que o id existe, que é o
facto que um chamador não autorizado está a sondar. A mensagem também não
distingue: `Entity not found` nos dois casos.

**3. A entidade é confirmada antes de se listarem as suas arestas.** Sem o
`getEntity` no início de `listEdges`, um id de outro dono devolveria uma lista
vazia — indistinguível de uma entidade isolada, e portanto uma confirmação
disfarçada de que o id não é teu.

**4. O limite de profundidade está na recursão SQL, não a seguir.** `c.depth <
$3` na parte recursiva do CTE. Filtrar a profundidade *depois* da recursão não
é a mesma coisa: a recursão já teria corrido para sempre num ciclo. E vai haver
ciclos.

**5. O `updated_at` é escrito pelo repositório.** O `default now()` do schema só
se aplica ao `insert`. Deixá-lo de fora do `update` faria a coluna mentir no
primeiro PATCH, e mentir de forma plausível — o valor continuaria a parecer uma
data razoável.

## A divisão com `shared/graph/chains.ts`

A base de dados responde **o que é alcançável**; o motor puro responde **que
caminhos são esses**.

| Pergunta | Onde | Porquê não do outro lado |
| --- | --- | --- |
| que arestas se alcançam a partir daqui | CTE recursivo | na aplicação seriam N+1 consultas por nível |
| que caminhos formam, quanto valem, qual fecha | `shared/graph` | em SQL seria indemonstrável sem Docker |

A consequência prática: a regra do ciclo, o produto dos pesos, o tecto de
cadeias e a ordenação têm testes que correm no `pnpm test`. É deliberado — são
as partes onde um erro não dá erro, dá uma resposta errada com boa aparência.

## O que não fazer

**Não acrescentar um `description` ao núcleo.** Tornar-se-ia o sítio onde cada
domínio despeja o que não conseguiu modelar. As colunas próprias de um domínio
vão para a tabela desse domínio (ADR-005).

**Não transformar o `kind` num enum.** O núcleo existe para aceitar um domínio
que ainda não existe. O slug é a fronteira certa: impede `Book` e `book` de
serem dois tipos, sem exigir uma migração por domínio novo.

**Não permitir `PATCH` ao `kind`.** Reclassificar uma linha para a qual outros
domínios já podem apontar é criar uma entidade nova, não editar uma.

**Não acrescentar `PATCH /relations/{id}`.** A identidade de uma aresta é o
triplo `(source, target, kind)`. Mudar uma das três é outra aresta, e a
unicidade já diz isso.

**Não tirar o tecto de 200 cadeias.** A ramificação é multiplicativa: dez
arestas de saída por nó dão cem mil cadeias à profundidade cinco. O tecto é
aplicado durante a travessia, antes de ordenar, por isso um resultado truncado
traz as primeiras 200 encontradas e **não** as 200 mais fortes. Está escrito no
motor e no OpenAPI para não ser descoberto por quem lê o número.

**Não usar o `offset` para paginar.** A lista cresce pela frente: um offset
devolve a página errada em silêncio assim que uma linha é inserida entre dois
pedidos. O cursor é o par `(created_at, id)`, que é uma ordem total, e tem um
índice feito para ele.

## O que falta

A travessia é só para fora. «O que levou a este investimento?» é a mesma
consulta com `source_id` e `target_id` trocados — não está escrita porque uma
direcção que ninguém usa é uma direcção que ninguém testa.

As tabelas por domínio (`books`, `investments`) chegam com os seus domínios. O
`chunks` e a memória vetorial são a fatia seguinte, e é com a similaridade que
um «relacionado com» passa a ter contra o que ser ordenado.
