# Stack

Versões fixadas. A norma Protel exige que as versões do projeto e as versões
suportadas de Node e PostgreSQL estejam documentadas — isto é esse documento.

## Núcleo

| Camada | Escolha | Versão | Nota |
| --- | --- | --- | --- |
| Runtime | Node.js | 20.11+ | o que a máquina tem hoje |
| Linguagem | TypeScript | 5.6.3 | `strict`, ESM/NodeNext, imports `.js` explícitos |
| Servidor | Express | 5.x | o 4 chegou a fim de vida; a sintaxe de rotas mudou |
| Validação | Zod | 4.x | toda a entrada consumida, sem exceção |
| Base de dados | PostgreSQL | 16.4 | a mesma major em dev, teste e produção |
| Extensão | pgvector | 0.7+ | embeddings na mesma base |
| ORM | Drizzle | 0.44.x | com o driver `pg` |
| Logs | Pino + pino-http | 9.x / 10.x | JSON estruturado, credenciais redigidas |
| Contrato | OpenAPI | 3.1 | validado no CI |
| Testes | Vitest + Supertest | 2.x / 7.x | `createApp()`, sem abrir portas |
| Cliente | React + Vite | 19.2 / 6.x | Vite 6, não 7 — ver abaixo |
| Estilos | Tailwind | 4.x | |
| 3D | three + @react-three/fiber | 0.187 / 9.x | só onde há duas entradas e uma saída |
| Local LLM | Ollama | — | atrás da interface `LanguageModel` |
| Infra | Docker + Nginx | — | Postgres sempre em contentor |

### Porque Vite 6 e não 7

O Vite 7 chama `crypto.hash`, que só existe a partir do Node 20.19. Nesta
máquina (20.11) o build rebenta. Quando o Node subir, o Vite pode subir.

### Porque PostgreSQL 16.4 exatamente

A norma exige *«the project's supported PostgreSQL major with a dedicated test
instance»*. A mesma major em todo o lado, fixada no `compose.test.yaml`. Uma
diferença de major entre teste e produção transforma o gate de integração numa
cerimónia: passa no sítio onde ninguém vai correr o código.

## O que ficou de fora, e porquê

| Rejeitado | Vinha de | Razão | Decisão |
| --- | --- | --- | --- |
| Kubernetes, serverless | PRD | um utilizador, um processo | [ADR-001](decisions.md) |
| Neo4j | PRD | `WITH RECURSIVE` chega e permite `JOIN` com o resto | [ADR-002](decisions.md) |
| MongoDB | PRD | `jsonb` faz o mesmo na mesma base | [ADR-002](decisions.md) |
| Pinecone, Weaviate | PRD | `pgvector` chega até ~1M de chunks | [ADR-002](decisions.md) |
| Kafka, RabbitMQ | PRD | não há produtores nem consumidores independentes | [ADR-001](decisions.md) |
| Redis | PRD | sem problema de cache medido | [ADR-002](decisions.md) |
| tRPC | protótipo | o contrato tem de ser legível por Python e MCP | [ADR-003](decisions.md) |
| JWT | protótipo | não se revoga; sete dias de janela | [ADR-004](decisions.md) |
| Nx, Turborepo | PRD | um repositório, um build | [ADR-001](decisions.md) |
| Git Flow | PRD | cinco ramos para um programador | [ADR-008](decisions.md) |
| LangChain | brain dump | ver abaixo | — |

### Sobre o LangChain

O brain dump prevê «Python + LangChain, quando necessário». Fica de fora **por
agora**, não por princípio.

A razão é concreta: o que o LangChain traz — encadear chamadas, dividir texto,
gerir prompts — são dezenas de linhas de TypeScript que já se escrevem neste
repositório. O que traz em troca é uma dependência grande, com API instável, e
um segundo runtime. O protótipo já a tinha no `package.json` com cinco pacotes
`@langchain/*`, e nenhum deles é usado em nenhum ficheiro.

Entra quando houver uma necessidade com nome: um orquestrador multiagente real,
ou um conjunto de ferramentas que não vale a pena reimplementar. Nessa altura,
atrás da interface `LanguageModel`, como tudo o resto.

## Ferramentas de desenvolvimento

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | cliente Vite |
| `pnpm api:dev` | API com recarga |
| `pnpm check` | typecheck do cliente e da API |
| `pnpm test` | motores e contrato HTTP, sem dependências externas |
| `pnpm test:db:up` | PostgreSQL descartável em Docker |
| `pnpm db:test:migrate` | migrações contra a instância de teste |
| `pnpm test:integration` | testes contra PostgreSQL real |
| `pnpm test:db:down` | remove o contentor e o volume |
| `pnpm build` | cliente + bundle do servidor |

## Variáveis de ambiente

| Variável | Obrigatória | Nota |
| --- | --- | --- |
| `DATABASE_URL` | sim, em produção | sem valor por omissão, de propósito |
| `DATABASE_URL_TEST` | só nos testes | nunca cai para a `DATABASE_URL` |
| `PORT` | não | 3001 |
| `NODE_ENV` | sim nos testes | o gate exige `test` |
| `LOG_LEVEL` | não | `silent` em teste |
| `OLLAMA_URL` | quando houver LLM local | |
| `EMBEDDING_MODEL` | quando houver memória | gravado em cada vetor |

Sem valores por omissão para ligações a bases de dados. Um `DATABASE_URL` com
valor por omissão é como uma corrida de testes acaba a escrever na base errada.
