import { sql } from "drizzle-orm";
import {
  bigserial,
  check,
  index,
  jsonb,
  pgTable,
  integer,
  real,
  text,
  timestamp,
  unique,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

/**
 * Contas. O email é único na base de dados e não por verificação prévia: dois
 * registos simultâneos passariam os dois num `SELECT` e só um falharia no
 * insert. A violação da constraint é mapeada para 409 pelo nome.
 */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Sessões Bearer opacas.
 *
 * Guarda-se o **resumo** do token, nunca o token. Um token é uma credencial
 * portadora — guardá-lo é guardar uma palavra-passe, e uma cópia de segurança
 * roubada daria sessões utilizáveis. SHA-256 e não bcrypt porque o token já
 * tem 256 bits de entropia: não há nada para forçar à bruta, e um hash lento
 * em cada pedido seria um estrangulamento auto-infligido.
 */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [index("sessions_user_idx").on(table.userId)]
);

export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;

/**
 * O registo imutável de factos do plano.
 *
 * `seq` existe à parte de `occurred_at` porque os factos chegam fora de ordem:
 * o saldo real de outubro pode ser lançado depois de uma despesa de novembro.
 * A ordem de gravação é a única que um fold pode usar como desempate estável,
 * e é também o cursor da listagem.
 */
export const planEvents = pgTable(
  "plan_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: bigserial("seq", { mode: "number" }).notNull().unique(),
    /** Dono do evento. Entra em todos os predicados, de leitura e de escrita. */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    /** Quando o facto aconteceu — não quando foi registado. */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    payload: jsonb("payload").notNull(),
  },
  table => [index("plan_events_user_seq_idx").on(table.userId, table.seq)]
);

export type PlanEventRow = typeof planEvents.$inferSelect;

/**
 * O núcleo comum de toda a entidade do Magrathea: identidade, dono, tipo, título.
 *
 * É o que permite ligar domínios sem que eles se conheçam. As colunas próprias
 * de cada domínio — o autor de um livro, o montante de um investimento — vivem
 * em tabelas à parte, com as suas constraints, e chegam com o domínio (ADR-005).
 *
 * `kind` é um slug e não um enum, porque o núcleo tem de aceitar um domínio que
 * ainda não existe. O formato é validado na entrada: `Book`, `book` e `books `
 * seriam três tipos com um significado só, e a deriva é silenciosa — o filtro
 * da listagem apenas deixa de corresponder.
 */
export const entities = pgTable(
  "entities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("entities_user_kind_idx").on(table.userId, table.kind),
    // A listagem é paginada por chave em (created_at desc, id desc); sem este
    // índice o custo de uma página cresce com a tabela.
    index("entities_user_created_idx").on(
      table.userId,
      table.createdAt.desc(),
      table.id.desc()
    ),
  ]
);

/**
 * Uma aresta dirigida e pesada entre duas entidades do mesmo dono.
 *
 * A identidade de uma aresta é o triplo `(source, target, kind)` — daí a
 * unicidade e daí não haver `UPDATE`: uma aresta errada apaga-se e cria-se
 * outra.
 *
 * As três constraints repetem regras que o Zod também impõe, de propósito. O
 * Zod dá ao chamador um 400 legível; a constraint é o que sobrevive a um
 * segundo caminho de código, a um script de migração ou a uma sessão de `psql`.
 * Uma regra que vive só na aplicação é uma regra que se mantém até alguém
 * escrever um segundo escritor.
 *
 * `weight` é atenuação em [0, 1]: a força de uma cadeia é o produto dos pesos,
 * por isso uma ligação fraca enfraquece tudo o que está a jusante dela.
 */
export const relations = pgTable(
  "relations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    targetId: uuid("target_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    weight: real("weight").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    unique("relations_edge_unique").on(
      table.sourceId,
      table.targetId,
      table.kind
    ),
    check("relations_no_self", sql`${table.sourceId} <> ${table.targetId}`),
    check(
      "relations_weight_range",
      sql`${table.weight} >= 0 and ${table.weight} <= 1`
    ),
    index("relations_source_idx").on(table.userId, table.sourceId),
    index("relations_target_idx").on(table.userId, table.targetId),
  ]
);

export type EntityRow = typeof entities.$inferSelect;
export type RelationRow = typeof relations.$inferSelect;

/**
 * Documentos ingeridos: o texto bruto de que a memória é feita.
 *
 * `entityId` com `set null` e não `cascade`: apagar o livro não deve apagar as
 * notas sobre ele. É a junta entre a memória e o grafo — um documento pode
 * pendurar-se na entidade de que fala, e então uma cadeia que passe por essa
 * entidade tem texto para mostrar.
 *
 * O par `(user_id, content_hash)` é único para ingerir o mesmo texto duas vezes
 * ser um 409 em vez de um segundo conjunto de embeddings. Gerar embeddings é a
 * operação cara do sistema, e pagá-la duas vezes pelos mesmos bytes é o
 * desperdício mais fácil de evitar e o mais difícil de notar. O hash é sobre o
 * conteúdo **normalizado**, a mesma forma que o chunker usa, por isso um texto
 * que difere só nos fins de linha é o mesmo documento.
 */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id").references(() => entities.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    source: text("source").notNull(),
    content: text("content").notNull(),
    contentHash: text("content_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    unique("documents_content_unique").on(table.userId, table.contentHash),
    index("documents_user_created_idx").on(
      table.userId,
      table.createdAt.desc(),
      table.id.desc()
    ),
    index("documents_entity_idx").on(table.userId, table.entityId),
  ]
);

/**
 * Pedaços indexáveis, com o vetor ao lado.
 *
 * A coluna `model` não é uma nota: é um **predicado da busca**. Vetores de
 * modelos diferentes não são comparáveis, e sem o filtro trocar o
 * `EMBEDDING_MODEL` corrompe a recuperação em silêncio — os resultados
 * continuam a aparecer, ordenados e plausíveis, porque a distância cosseno
 * entre dois espaços sem relação é um número como qualquer outro. Com o
 * filtro, os pedaços antigos deixam simplesmente de ser encontrados, o que se
 * vê: a contagem cai e reingerir é o passo óbvio.
 */
export const chunks = pgTable(
  "chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    content: text("content").notNull(),
    /**
     * 768 em literal, e não a constante `EMBEDDING_DIMENSIONS`.
     *
     * O `drizzle-kit` carrega este ficheiro com um loader CJS que não resolve
     * os imports relativos com extensão `.js`, por isso importar a constante
     * impede a geração de migrações. A duplicação fica presa por um teste —
     * `api/tests/memory/schema.spec.ts` compara as duas.
     */
    embedding: vector("embedding", { dimensions: 768 }).notNull(),
    model: text("model").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    unique("chunks_position_unique").on(table.documentId, table.position),
    index("chunks_embedding_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    ),
    index("chunks_user_model_idx").on(table.userId, table.model),
  ]
);

export type DocumentRow = typeof documents.$inferSelect;
export type ChunkRow = typeof chunks.$inferSelect;
