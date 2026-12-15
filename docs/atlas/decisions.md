# Decisões de arquitetura

Cada decisão tem contexto, a decisão, a razão, o que custa e o que a faria ser
revista. Nenhuma é irreversível; todas são caras de inverter tarde.

Quando o **brain dump**, o **PRD Final** e o protótipo divergem, a ordem de
autoridade é: brain dump (é a intenção do autor) → norma Protel
`scalable-node-rest` → protótipo. O PRD entra para o modelo de domínio e a
visão de produto, não para infraestrutura.

---

## ADR-001 · Monólito modular, não microserviços

**Contexto.** O PRD pede «un enfoque de microservicios» com Kubernetes,
serverless e gRPC. O brain dump diz o contrário: *«Não há necessidade de
distribuir todos os componentes em microserviços.»* A norma Protel também:
*«Do not split processes or databases without a real deployment, reliability,
scaling or ownership need.»*

**Decisão.** Uma aplicação. Módulos por domínio, com contratos explícitos.
Um worker separado só quando existir trabalho assíncrono que precise de
escalar ou parar à parte.

**Porquê.** O ATLAS tem um utilizador. Microserviços não resolvem nenhum
problema que exista aqui e criam três que não existem: consistência entre
bases, latência de rede dentro de uma operação, e um pipeline de deploy por
serviço. O custo é pago já; o benefício só chega com equipas separadas a
trabalhar no mesmo sistema.

**Custo.** Se um domínio precisar mesmo de escalar sozinho, a separação será
feita depois. Fazê-la depois é possível — os módulos têm fronteiras. Juntar
microserviços que não deviam ter sido separados é muito mais caro.

**Revisitar quando.** Houver mais do que um programador a trabalhar em
domínios diferentes em simultâneo, ou um domínio com um perfil de carga
genuinamente distinto (inferência local pesada é o candidato óbvio).

---

## ADR-002 · Uma base de dados: PostgreSQL com pgvector

**Contexto.** O PRD lista Neo4j para grafo, PostgreSQL para relacional,
MongoDB para documentos, Pinecone/Weaviate para vetores, Redis para cache e
Kafka para eventos. Seis sistemas. O brain dump: *«O PostgreSQL pode ser a
primeira base para representar essas relações. Não é necessário introduzir um
banco de grafos independente no início.»*

**Decisão.** PostgreSQL 16, com `pgvector` para embeddings. O grafo de
conhecimento vive numa tabela de arestas. Documentos vivem em `jsonb` quando
são mesmo sem forma, e em colunas quando têm forma. Sem Redis, sem Kafka, sem
Mongo, sem Neo4j.

**Porquê.** Seis bases de dados significam seis modelos de consistência, seis
cópias de backup, seis formas de a informação ficar dessincronizada — e nenhum
`JOIN` entre elas. A pergunta que define o ATLAS, *«como é que o livro que li
se liga ao projeto que comecei e ao dinheiro que gastei?»*, é uma pergunta
relacional. Numa única base é um `JOIN`. Em seis, é código de aplicação a
reconciliar à mão aquilo que um índice fazia.

O Postgres faz recursão (`WITH RECURSIVE`) para travessia de grafo, faz
similaridade vetorial com `pgvector`, e faz documentos com `jsonb`. Para a
escala de um utilizador, nenhum dos especialistas ganha o suficiente para
pagar a sua própria existência.

**Custo.** Travessias de grafo muito profundas são mais verbosas do que em
Cypher. Acima de alguns milhões de vetores, o `pgvector` fica atrás de um
índice dedicado.

**Revisitar quando.** Uma travessia de grafo real passar de ~5 saltos e ficar
lenta com dados reais, ou a memória vetorial passar de ~1 milhão de chunks.
Medir primeiro; nenhuma das duas condições está perto.

---

## ADR-003 · REST com OpenAPI 3.1, não tRPC

**Contexto.** O protótipo usa tRPC. A norma Protel fixa *«OpenAPI 3.1 is the
versioned HTTP contract for this profile»* e valida toda a entrada com Zod.

**Decisão.** REST sob `/api/v1`, com `docs/openapi.yaml` como contrato
versionado. O tRPC sai.

**Porquê.** O tRPC dá tipos end-to-end sem escrever contrato — enquanto o
cliente for TypeScript e viver no mesmo repositório. O ATLAS não vai ficar
assim: o brain dump prevê agentes em Python com LangChain, integração MCP, e o
PRD prevê mobile. Um contrato que só existe como tipos TypeScript não é
legível por nenhum deles.

Há uma perda real: com REST escrevem-se os tipos duas vezes, no schema Zod e no
OpenAPI. Vale a pena porque o contrato passa a ser um artefacto que se lê, se
versiona e se valida em CI — e porque um cliente que não seja TypeScript deixa
de ser um problema.

**Custo.** Mais código por endpoint. Risco de o OpenAPI divergir do Zod, que se
mitiga validando o contrato no mesmo passo dos testes.

**Revisitar quando.** Nunca, provavelmente. Se o OpenAPI começar a divergir
muito, gerar um a partir dos schemas Zod em vez de voltar ao tRPC.

---

## ADR-004 · Sessões Bearer opacas, não JWT

**Contexto.** O protótipo emite JWT com validade de 7 dias. A norma Protel:
*«Default for new native credential auth is opaque Bearer sessions with DB
validation, rotation and bcrypt passwords.»*

**Decisão.** Token opaco, guardado em `sessions` com hash, validado na base a
cada pedido, rodado na renovação. Palavras-passe com bcrypt.

**Porquê.** Um JWT não se revoga. Se o token vazar, é válido até expirar — sete
dias, no protótipo — e não há nada a fazer senão rodar o segredo e terminar
todas as sessões de toda a gente. Para um sistema que guarda finanças,
conversas, documentos e a memória pessoal de alguém, uma janela de sete dias
sem revogação não é um compromisso aceitável.

A vantagem do JWT é não ir à base de dados. Num sistema com um utilizador, essa
leitura é um índice único — microssegundos. Está-se a comprar uma otimização
que não é precisa com uma propriedade de segurança que é.

**Custo.** Uma leitura por pedido autenticado.

**Revisitar quando.** Houver serviços a validar tokens sem acesso à base. Mesmo
aí, a resposta é provavelmente um token de curta duração ao lado da sessão, não
em vez dela.

---

## ADR-005 · Tabelas por domínio, não um objeto genérico

**Contexto.** O protótipo tem uma tabela `intelligent_objects` com um enum de
19 tipos (`Book`, `Project`, `Person`, `Habit`, `Investment`, `Goal`, …), um
`title`, um `description`, um `content` e um `metadata jsonb`. O PRD descreve o
mesmo em prosa: «todo se representa como un objeto inteligente».

**Decisão.** Um núcleo comum — identidade, dono, tipo, timestamps — mais uma
tabela por domínio com as suas próprias colunas e as suas próprias
*constraints*. O que é genuinamente sem forma fica em `jsonb`; o resto são
colunas.

**Porquê.** A abstração é sedutora e a tabela única paga-se na primeira
pergunta séria. Um `Investimento` tem valor, moeda e data de aquisição; um
`Hábito` tem frequência e sequência; um `Livro` tem autor e número de páginas.
Numa tabela só, nada disto pode ser `NOT NULL`, nada pode ter `CHECK`, nada
pode ter chave estrangeira, e nenhum índice serve duas perguntas. A norma
Protel é explícita: *«use DB constraints rather than application pre-checks
alone»* — com 19 tipos numa tabela, não há uma única constraint que se possa
escrever.

E a pergunta que o ATLAS existe para responder — *«quanto gastei em livros
este ano?»* — passa de um `SUM` sobre uma coluna tipada a um
`(metadata->>'amount')::numeric` sobre linhas filtradas por um enum, sem índice
útil e sem garantia de que o campo exista.

**O que se mantém da ideia.** O núcleo comum é real e é o que torna possível
relacionar domínios: toda a entidade tem id, dono, tipo e histórico, e é por
isso que uma aresta do grafo pode ligar um livro a um projeto sem saber o que
são. O erro não é ter um núcleo — é não ter mais nada.

**Custo.** Mais migrações: cada domínio novo traz a sua tabela. É trabalho
visível, ao contrário do custo da tabela única, que só aparece quando os dados
já estão lá.

**Revisitar quando.** Para campos realmente livres de um domínio específico,
`jsonb` nessa tabela resolve. Não é motivo para voltar atrás.

---

## ADR-006 · Cálculo determinístico fora do LLM

**Contexto.** Princípio 10 do brain dump: *«Independência do LLM: inteligência
generativa não deve ser responsável por cálculos determinísticos.»* E,
sobre o módulo financeiro: *«A inteligência não deve inventar dados
financeiros.»*

**Decisão.** Cada domínio tem um motor puro, em TypeScript, testado, sem rede e
sem LLM. O LLM interpreta o pedido, escolhe o motor, passa parâmetros e explica
o resultado. Nunca produz o número.

**Porquê.** Já está provado neste repositório. O `shared/finance/` é exatamente
isso: 99 testes que verificam a projeção contra a folha de cálculo original,
célula a célula. Uma pergunta como *«e se o aluguel subir para €800?»* tem uma
resposta certa, e ela sai de `runCashflow`, não de um modelo. O LLM traduz a
pergunta para uma chamada e o resultado para uma frase.

Isto resolve ao mesmo tempo o custo de inferência, a reprodutibilidade — a
mesma pergunta dá o mesmo número — e a auditabilidade: há um teste que prova
que a conta está certa.

**Custo.** Cada domínio precisa do seu motor escrito à mão. É mais lento a
arrancar do que mandar tudo para um modelo.

**Revisitar quando.** Nunca para números. Para texto, classificação e extração,
o LLM é a ferramenta certa desde o primeiro dia.

---

## ADR-007 · Local-first, com a fronteira do modelo isolada

**Contexto.** Secção 9 do brain dump, as três fases: local gratuito → híbrido →
dedicado. *«A arquitetura deve permitir trocar o motor de inteligência sem
reescrever os módulos de negócio.»*

**Decisão.** Uma interface `LanguageModel` com duas operações — completar e
gerar embeddings. Implementações: Ollama (local) e HTTP (API externa). Nenhum
módulo de domínio importa um SDK de fornecedor. O router escolhe a
implementação por tarefa.

**Porquê.** É a única parte do sistema cuja tecnologia vai mesmo mudar, e mais
de uma vez. Isolá-la é uma das poucas abstrações que se paga antecipadamente.

Nota sobre dimensões de embedding: trocar de modelo de embeddings invalida
todos os vetores guardados. A coluna fixa a dimensão, por isso a mudança é uma
migração com reindexação, não uma troca de variável de ambiente. Registar o
modelo que gerou cada vetor, desde a primeira linha.

**Custo.** Uma camada de indireção que, ao início, tem uma única implementação.

**Revisitar quando.** Não revisitar. Mas resistir a alargar a interface: duas
operações chegam, e cada operação nova é uma amarra nova ao fornecedor que a
inspirou.

---

## ADR-008 · Sem Git Flow e sem meta de cobertura

**Contexto.** O PRD prescreve Git Flow com cinco tipos de ramo e *«un mínimo
del 80%»* de cobertura de testes.

**Decisão.** Ramo principal mais ramos de funcionalidade. Conventional Commits,
isso sim. Sem meta numérica de cobertura: a norma é SDD → TDD com Red e Green
provados.

**Porquê.** Git Flow resolve lançamentos versionados com várias versões em
produção ao mesmo tempo. Nada disso existe aqui. Cinco tipos de ramo para um
programador é cerimónia sem função.

A meta de cobertura é pior do que inútil: 80% é atingível escrevendo testes que
chamam funções sem afirmar nada sobre o resultado, e esses testes passam a
fazer parte do custo de manutenção sem nada em troca. O que a norma Protel pede
é diferente e mais difícil de falsificar — provar que o teste falha pela razão
certa antes de existir implementação. Um teste assim cobre menos linhas e
apanha mais defeitos.

**Custo.** Nenhuma métrica num painel. A qualidade dos testes passa a depender
de revisão, não de um número.

**Revisitar quando.** Houver equipa e for preciso detectar código novo sem
teste nenhum. Mesmo aí, medir a cobertura **do diff**, não do total.

## ADR-009 · O lobby é a interface, não um tema

**Decisão.** A interface do ATLAS é um espaço habitável em 2.5D — uma cena
three.js com sprites como planos iluminados — e cada domínio é um lugar dentro
dele. O cliente actual, com barra de navegação e onze páginas, é substituído.
Referência: [lofi-lobby](https://github.com/YudiG12/lofi-lobby).

Os painéis não desaparecem: são vidro sobre a cena, abertos num hotspot, como o
mural e a horta da referência. «Tudo dentro do mundo» quer dizer **sem
páginas**, não sem painéis.

O detalhe está em [`lobby.md`](lobby.md).

**Porquê.** O ATLAS existe para o contexto se acumular ao longo de anos, e isso
só acontece se a pessoa voltar. Um painel de controlo não é um sítio onde se
volta. A barra de navegação deste próprio projeto já provou o limite: com onze
itens transbordou o contentor e o fluxo foi descrito pelo autor como
«extremamente confuso e contra-intuitivo». Acrescentar a memória e o grafo como
mais dois separadores repetia o erro com mais peças.

Um espaço escala de outra forma: um domínio novo é um lugar novo, e a pessoa
aprende onde fica em vez de procurar numa lista.

**Custo.** É o custo mais alto deste projeto até agora, e vale a pena dizê-lo em
números: onze páginas e a navegação deitadas fora, e uma interface inteira por
escrever. Nada de `shared/` nem de `api/` é tocado — os ~250 testes dos motores
e as cinco fatias da API sobrevivem intactas — mas o cliente recomeça.

Há um custo menos óbvio: **um mundo 3D não mostra um número exacto bem.** Uma
tabela de 66 meses com números alinhados é a forma certa de ler Novembro e é
exactamente o que geometria não faz. A objecção foi levantada antes da decisão e
a decisão foi tomada com ela à vista. A resposta está escrita em `lobby.md`: a
prateleira mostra a forma, o mercador diz o número, o livro-razão tem a tabela.
Se essa divisão não funcionar na prática, é aqui que se volta.

**Revisitar quando.** A L2 estiver de pé e for possível julgar com o espaço à
frente em vez de no papel: se ler o plano de relance na prateleira não for
melhor do que ler a tabela de hoje, o espaço está a custar sem pagar.
