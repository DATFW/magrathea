# Testing

Três suites, separadas porque não têm as mesmas dependências.

| Suite | Comando | Precisa de |
| --- | --- | --- |
| Motores (puros) | `pnpm test` | nada |
| Contrato HTTP | `pnpm test` | nada — `createApp()` em memória, sem abrir portas |
| Integração | `pnpm test:integration` | PostgreSQL em Docker |

`pnpm test` corre as duas primeiras: **458 testes, sem dependência externa**. A
suite de integração tem configuração própria de propósito — misturá-las faria o
`pnpm test` falhar quando o Docker está em baixo, o que esconde a diferença
entre «o código está errado» e «a base não está a correr».

## O que é testável sem base de dados

Mais do que parece, e é deliberado.

**`credentials.spec.ts`** cobre tokens, resumos, bcrypt e o parsing do cabeçalho
`Authorization`. São funções puras, e são precisamente as partes onde um erro
não dá erro nenhum — dá uma vulnerabilidade.

**`chains.test.ts`** cobre a composição de caminhos do grafo: o produto dos
pesos, a deteção de ciclos, o limite de profundidade, o tecto de cadeias e a
ordenação. O motor é puro de propósito — fazer a composição em SQL punha a
regra do ciclo atrás do gate de Docker, e é a regra que mais precisa de ser
demonstrável.

**`fold.test.ts`** cobre o fold do registo: a ordem por `seq` em vez de
`occurredAt`, o sinal aplicado pelo tipo do evento, a recusa de uma asserção com
o tipo errado, e a ida e volta da migração. É o ficheiro que torna a migração do
`localStorage` demonstrável antes de existir base de dados para a receber.

**`migration.spec.ts`** é o único sítio onde o motor puro e o schema do contrato
se encontram: verifica que todo o evento que a migração emite é aceite por
`createEventSchema`, e que todo o tipo do contrato é reconhecido pelo fold. A
segunda metade é a que apanha um tipo acrescentado ao contrato e esquecido no
fold — passaria na escrita e desaparecia na leitura.

**`chunk.test.ts`** cobre a divisão de documentos por propriedades e não por
exemplos: nenhuma palavra perdida, nenhuma palavra inventada, a ordem
preservada. Um chunker que perde um parágrafo produz uma memória com um buraco
invisível — a busca simplesmente nunca devolve aquele texto, e não há nada
contra o que comparar.

**`language-model.spec.ts`** cobre a fronteira do modelo com o `fetch`
injetado, sem rede. O que prova é a guarda que impede uma memória inteira de
ficar errada sem ninguém ver: com os vetores noutra ordem, nada falha, a busca
continua a responder, e os embeddings são imutáveis.

**`schema.spec.ts`** prende a duplicação do 768 entre a coluna `vector` e a
constante da fronteira do modelo. A coluna não pode importar a constante — o
loader do `drizzle-kit` não resolve imports com extensão `.js` — por isso o
número está em literal e o teste é o que impede as duas metades de divergirem.

**`recall.test.ts`** cobre a aritmética da recuperação híbrida. Dois dos seus
testes são a calibração do `HOP_DECAY`: se alguém mudar a constante, são eles
que falham, e dizem o que o número significava.

**`cursor.spec.ts`** cobre o cursor da listagem. Nove cursores inválidos, todos
a devolver `null` em vez de rebentar e em vez de se transformarem em «começa do
princípio» — que é o erro que serve a página errada em silêncio.

**`entities.spec.ts`** exerce os schemas como unidades, e não por HTTP. Ao
contrário da autenticação, no núcleo não há rota pública: sem sessão, um corpo
inválido é 401 e não 400, por isso a validação não é alcançável por HTTP sem uma
base onde exista uma sessão. A segunda metade do ficheiro verifica que as nove
rotas exigem sessão, com a app criada sem base nenhuma.

**`auth.spec.ts`** cobre tudo o que é recusado **antes** de a persistência ser
tocada: validação Zod e cabeçalhos malformados. A app é criada sem base
nenhuma, por isso se algum destes caminhos passasse a ir à base de dados, o
teste rebentava com «DATABASE_URL is not set». É também uma guarda contra uma
validação que deixe de ser a primeira coisa a acontecer.

## O gate de integração

PostgreSQL em Docker. Uma base no anfitrião não é alternativa, nem SQLite, nem
base em memória.

- Imagem: `pgvector/pgvector:pg16` — a oficial do Postgres não traz o
  `pgvector`, e a memória vetorial precisa dele
- Serviço: `postgres-test` no `compose.test.yaml`
- Porto publicado: **55432**, não 5432, para uma instância do anfitrião não
  poder atender por acidente
- Base: `plano_financeiro_test`, utilizador `plano_test`
- Armazenamento: `tmpfs` — os dados nunca chegam ao disco

```powershell
pnpm test:db:up
```

```powershell
pnpm db:test:migrate
```

```powershell
pnpm test:integration
```

```powershell
pnpm test:db:down
```

`-p plano-test` dá à corrida um projeto Compose próprio, por isso o
`down --volumes` remove apenas o que essa corrida criou.

### Sem Docker: o mesmo gate em WASM

```powershell
pnpm test:integration:pglite
```

Um comando, e levanta a base, migra, corre os testes e desliga.

O `PGlite` é o PostgreSQL compilado para WebAssembly. Corre dentro do processo
de Node, em memória, sem imagem, sem rede e sem privilégios; o
`@electric-sql/pglite-socket` põe-lhe à frente um socket que fala o protocolo
do PostgreSQL, no porto **55432** e com o `pgvector` carregado. Daí para cima
nada muda: o `pg`, o `drizzle-kit` e as seis suites não sabem que do outro lado
não está um servidor.

**Porque é que existe um segundo caminho.** Porque o primeiro esteve em baixo
semanas e o preço foi todo o código que fala com a base ficar por exercer. Uma
máquina avariada não devia poder decidir que a norma não se cumpre. O Compose
continua a ser o caminho de referência — é um PostgreSQL verdadeiro, da mesma
família que a produção um dia terá — e o `api/scripts/pglite.mjs` é o que
garante que o gate corre hoje.

**O que os dois têm em comum, e não é por acaso:** a guarda do alvo. O
`test-target.ts` não foi tocado, e é ele que exige o porto 55432, o nome
`plano_financeiro_test` e o `NODE_ENV=test` nos dois caminhos. Duas regras
seriam uma a mais, e seria a esquecida que apagava a base errada.

O nome da base no URL é ignorado pelo PGlite, que só tem uma. Isso não
enfraquece a guarda: ela corre deste lado e recusa qualquer outro nome antes de
se abrir a ligação.

### Porque o alvo é validado antes de qualquer ligação

`api/src/db/test-target.ts` resolve o URL de teste e recusa-o salvo se quatro
coisas se verificarem: `NODE_ENV=test`, `DATABASE_URL_TEST` definido
explicitamente, o porto 55432 do serviço Docker, e o nome exacto da base. A
`DATABASE_URL` da aplicação nunca é alternativa.

Um sufixo `_test` não prova nada — uma base de produção chamada `app_test`
existiria e seria truncada pela suite. `api/tests/db/test-target.spec.ts` trava
esse caso em particular.

A migração e o runner resolvem o URL pela mesma função, por isso não é possível
migrar uma base e testar contra outra.

### Isolamento

A suite corre com `fileParallelism: false` porque os ficheiros partilham uma
base. `resetDatabase` trunca `chunks`, `documents`, `plan_events`, `relations`,
`entities`, `sessions` e `users` com
`RESTART IDENTITY CASCADE` antes de cada teste: os testes do cursor afirmam
números de sequência e, sem o reinício, passavam ou falhavam conforme a ordem
dos ficheiros. Os pools fecham-se no `afterAll`.

## Estado actual do gate

**Verde.** A 8 de Dezembro de 2026 as seis suites de integração correram
inteiras pela primeira vez — 102 testes — pelo caminho do PGlite. O que vem a
seguir é o historial, que fica porque explica o que custou, e depois o que a
primeira corrida encontrou.

### Historial: o Docker em baixo

**Bloqueado nesta máquina, e não por culpa do projeto.**

O Docker Desktop está instalado e o problema inicial — a conta não constava no
token de sessão, apesar de pertencer ao grupo `docker-users` — resolveu-se com o
reinício. O que ficou foi outro:

```
Proxy error handling "/v1.45/version": connect tcp 192.168.65.7:2375:
no route to host
```

O backend do Docker Desktop não alcança a sua própria VM. As distribuições WSL
`docker-desktop` e `docker-desktop-data` aparecem como *Running*, mas a rede
entre o proxy e o motor não está a funcionar. Tentou-se reiniciar o Docker
Desktop e correr `wsl --shutdown` seguido de novo arranque; o sintoma manteve-se.

O que isso significa para a entrega:

- **Escritos e verificados por typecheck:** schema, migração, repositórios,
  serviços, middleware, controladores, rotas e as suites de integração.
- **Nunca executados:** `auth.int.spec.ts`, `events.int.spec.ts`,
  `entities.int.spec.ts`, `plan.int.spec.ts`, `memory.int.spec.ts` e
  `recall.int.spec.ts`.
- **Logo:** nenhum dos módulos que fala com a base de dados está pronto para
  uma etapa de aplicação. Nenhuma base substituta foi usada para dar a entender
  o contrário.
- **Nota de processo:** o Red foi provado para os motores puros — o chunker e o
  fold rebentaram em comportamento antes da implementação. Para a fronteira do
  modelo escrevi a implementação primeiro e os testes a seguir, que é uma
  divergência da norma e fica registada como tal.

Isto esteve escrito aqui semanas, e a frase que o fechava — «quando o Docker
voltar» — era a parte errada: esperar por uma máquina não é um plano.


## `intelligence` (Dezembro/2026)

A fatia da explicação acrescenta um módulo à lista, mas **não** acrescenta
dívida na mesma proporção, e vale a pena dizer porquê.

A parte onde um erro não dá erro — a verificação de que o modelo não inventou
números — é um motor puro, com 20 testes que correm sem rede e sem base de
dados. O serviço tem mais 7, com o modelo injectado.

O que continua por exercer é o mesmo dos outros cinco: a rota **com** sessão
(precisa do Postgres) e o comportamento contra um **Ollama a correr**. Até lá,
o endpoint está escrito e tipado e nunca respondeu a um pedido real.


### O Docker, diagnosticado (Dezembro/2026)

O que estava escrito aqui — `no route to host` para `192.168.65.7:2375` — **já
não é o sintoma**, e provavelmente nunca foi a causa. O estado de hoje:

| | |
| --- | --- |
| `docker version` | `Internal Server Error` na rota da API, pelo named pipe |
| VMs do WSL (`docker-desktop`, `docker-desktop-data`) | **Running** |
| `com.docker.backend`, `Docker Desktop` | a correr |
| **`com.docker.service`** | **Stopped** |

É o serviço privilegiado do Windows que serve o named pipe. Com ele parado, o
cliente fala com um pipe que ninguém atende — e o 500 vem daí, não da rede.

**Arrancá-lo precisa de Administrador**, e por isso fica para quem tem a
máquina. Numa PowerShell **como administrador**:

    Start-Service com.docker.service

Depois disso, o gate corre com `pnpm test:integration` (ver acima). A 8 de
Dezembro o serviço estava a correr e o motor continuava a devolver *Internal
Server Error* em todas as rotas da API, nos dois canais — pelo que a causa
mudou outra vez e deixou de valer a pena perseguir. É esse o dia em que o
caminho do PGlite foi escrito.


## O que a primeira corrida encontrou (8/Dez/2026)

Sete testes falharam. Nenhum deles por causa do PGlite — os três defeitos eram
do código e estavam lá à espera. Vale registar porque é o argumento inteiro
para o gate existir: código tipado, revisto e nunca executado não é código que
funciona.

### 1. Quatro conflitos a sair como 500

`expected 500 to be 409`, em quatro rotas: email repetido, aresta repetida,
documento repetido.

As três reconheciam a violação de unicidade por `error.code === "23505"` e pelo
**nome** da constraint, que é a forma certa de o fazer. O que mudou debaixo
delas foi o ORM: o `drizzle-orm` 0.44 deixou de propagar o erro do `pg` como
ele vem e passou a embrulhá-lo num `DrizzleQueryError`, com o original em
`cause`. À superfície já não há `code`.

O defeito é do tipo mais caro que há: `undefined === "23505"` não é um erro, é
apenas falso. Nada nos registos, nada a rebentar — só um 409 que a aplicação
tinha toda a intenção de dar a sair como 500.

A correcção é o `api/src/errors/driver-error.ts`, que desce a cadeia de `cause`
até encontrar um `code`. Era um helper duplicado em dois módulos e escrito à
mão num terceiro; passou a ser um, com testes seus em
`api/tests/errors/driver-error.spec.ts`.

### 2. Uma cadeia cortada a dizer que tinha acabado

`expected 'end' to be 'depth'`. Uma cadeia de sete nós pedida à profundidade
três respondia que tinha chegado ao fim do grafo.

A travessia recursiva trazia as arestas até `maxDepth` e o motor puro decide
`end` ou `depth` olhando para as saídas do último nó. Trazendo só até ao corte,
o nó do corte aparecia sem saídas — e toda a cadeia cortada passava por fim de
linha. Uma mentira sobre a forma do grafo, no sítio onde isso mais importa.

O CTE passou a trazer **um nível além** do limite. Esse nível nunca é
percorrido; serve de prova e não de caminho.

### 3. Zero pedaços em todos os documentos

`expected 0 to be greater than 0`. A listagem de documentos dizia que nenhum
tinha pedaços, com os pedaços gravados e contáveis ao lado.

A contagem era uma subconsulta correlacionada escrita à mão. Quando a consulta
tem uma tabela só, o drizzle escreve as colunas **sem** o nome da tabela — e
`where "document_id" = "id"` dentro de um `select ... from chunks` compara o
`chunks.document_id` com o `chunks.id`. Nunca é verdade. O resultado era zero,
que é um número plausível, e por isso era um defeito capaz de viver anos.

Passou a ser um `left join` com `group by`, onde é o drizzle que qualifica tudo.
Não é só a correcção deste caso: é deixar de depender de uma regra de escrita
que ninguém se lembra ao ler.
