import { createHash } from "node:crypto";
import type { Database } from "../../db/client.js";
import type { DocumentRow, EntityRow } from "../../db/schema.js";
import { AppError } from "../../errors/app-error.js";
import {
  assertEmbedding,
  type LanguageModel,
} from "../../intelligence/language-model.js";
import type { Actor } from "../../middlewares/require-session.js";
import {
  chunkDocument,
  normalizeDocument,
} from "../../../../../packages/engines/memory/chunk.js";
import { buildChains } from "../../../../../packages/engines/graph/chains.js";
import {
  rankRecall,
  type EntityChains,
  type Reached,
  type RecallSeed,
} from "../../../../../packages/engines/memory/recall.js";
import { decodeCursor } from "../entities/cursor.js";
import {
  findEntitiesByIds,
  findReachableEdgesFrom,
} from "../entities/entities.repository.js";
import {
  deleteDocument,
  DOCUMENT_CONTENT_CONSTRAINT,
  findDocument,
  findDocuments,
  insertDocumentWithChunks,
  searchChunks,
  type DocumentSummaryRow,
  type SearchHit,
} from "./memory.repository.js";
import { driverError } from "../../errors/driver-error.js";
import type {
  CreateDocumentInput,
  ListDocumentsQuery,
  RecallQuery,
  SearchQuery,
} from "./memory.schemas.js";

const DOCUMENT_NOT_FOUND = "Document not found";

/**
 * Política da memória.
 *
 * Lê o repositório do módulo de entidades para confirmar a entidade ligada —
 * num sentido só, como o módulo `plan` lê o dos eventos.
 */

function hashContent(normalized: string): string {
  // Sobre o conteúdo **normalizado**, a mesma forma que o chunker usa, por isso
  // um texto que difere só nos fins de linha é o mesmo documento. É também a
  // razão de `normalizeDocument` ter de ser idempotente.
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

export interface IngestResult {
  document: DocumentRow;
  chunks: number;
  model: string;
}

/**
 * Ingere um documento: divide, gera os vetores, grava.
 *
 * A ordem é `chunk → embed → transação`, e a chamada ao modelo fora da
 * transação não é uma optimização: uma transação não pode ter um pedido HTTP lá
 * dentro. Uma consequência visível é que um modelo que falha deixa a base
 * exactamente como estava — nenhum documento, nenhum pedaço.
 */
export async function ingestDocument(
  db: Database,
  model: LanguageModel,
  actor: Actor,
  input: CreateDocumentInput
): Promise<IngestResult> {
  if (input.entityId !== undefined) {
    // Com o dono no predicado. A chave estrangeira garante que a entidade
    // existe, não que é desta pessoa.
    const owned = await findEntitiesByIds(db, actor.userId, [input.entityId]);
    if (owned.length !== 1) throw AppError.notFound("Entity not found");
  }

  const normalized = normalizeDocument(input.content);
  const pieces = chunkDocument(normalized);

  if (pieces.length === 0) {
    throw AppError.validation("Document has no content to index", [
      { path: "content", message: "is empty after normalisation" },
    ]);
  }

  const embedding = await model.embed(pieces.map(piece => piece.content));
  assertEmbedding(embedding, pieces.length);

  try {
    const written = await insertDocumentWithChunks(
      db,
      {
        userId: actor.userId,
        entityId: input.entityId,
        title: input.title,
        source: input.source,
        content: normalized,
        contentHash: hashContent(normalized),
      },
      pieces.map((piece, index) => ({
        position: piece.position,
        content: piece.content,
        embedding: embedding.vectors[index],
      })),
      embedding.model
    );

    return { ...written, model: embedding.model };
  } catch (error) {
    const { code, constraint } = driverError(error);
    if (code === "23505" && constraint === DOCUMENT_CONTENT_CONSTRAINT) {
      throw AppError.conflict("Document already ingested");
    }
    throw error;
  }
}

export async function getDocument(
  db: Database,
  actor: Actor,
  id: string
): Promise<DocumentRow> {
  const row = await findDocument(db, actor.userId, id);
  if (!row) throw AppError.notFound(DOCUMENT_NOT_FOUND);
  return row;
}

export async function listDocuments(
  db: Database,
  actor: Actor,
  query: ListDocumentsQuery
): Promise<DocumentSummaryRow[]> {
  let cursor;

  if (query.cursor !== undefined) {
    const decoded = decodeCursor(query.cursor);
    if (!decoded) {
      throw AppError.validation("Invalid cursor", [
        { path: "cursor", message: "is not a cursor from this endpoint" },
      ]);
    }
    cursor = decoded;
  }

  return findDocuments(db, actor.userId, query.limit, cursor);
}

export async function removeDocument(
  db: Database,
  actor: Actor,
  id: string
): Promise<void> {
  const deleted = await deleteDocument(db, actor.userId, id);
  if (!deleted) throw AppError.notFound(DOCUMENT_NOT_FOUND);
}

export interface SearchResult {
  query: string;
  model: string;
  hits: SearchHit[];
}

/**
 * Busca por similaridade.
 *
 * O modelo que gerou o vetor da pergunta é o mesmo que filtra os pedaços. É a
 * única forma de a comparação significar algo, e é a razão de `model` sair na
 * resposta: um conjunto de resultados só quer dizer algo relativamente ao
 * espaço em que foi ordenado.
 */
export async function searchMemory(
  db: Database,
  model: LanguageModel,
  actor: Actor,
  query: SearchQuery
): Promise<SearchResult> {
  const embedding = await model.embed([query.q]);
  assertEmbedding(embedding, 1);

  const hits = await searchChunks(
    db,
    actor.userId,
    embedding.vectors[0],
    embedding.model,
    query.limit
  );

  return { query: query.q, model: embedding.model, hits };
}

export interface RecallResult {
  query: string;
  model: string;
  matches: SearchHit[];
  reached: Reached[];
  /** As entidades alcançadas e as dos passos, para o DTO não fazer I/O. */
  entitiesById: Map<string, EntityRow>;
}

/**
 * A pergunta para que o sistema foi construído: «o livro que li em março levou
 * a quê?».
 *
 * Nenhuma das metades responde sozinha. A busca vetorial encontra a nota sobre
 * o livro e não sabe nada do projeto que ele financiou; o grafo tem a cadeia
 * mas precisa que alguém nomeie o livro primeiro, pelo id.
 *
 * A base faz a recuperação e a alcançabilidade — em duas consultas, não em
 * vinte — e o motor puro faz a combinação e a ordenação.
 */
export async function recall(
  db: Database,
  model: LanguageModel,
  actor: Actor,
  query: RecallQuery
): Promise<RecallResult> {
  const embedding = await model.embed([query.q]);
  assertEmbedding(embedding, 1);

  const matches = await searchChunks(
    db,
    actor.userId,
    embedding.vectors[0],
    embedding.model,
    query.seeds
  );

  const seeds: RecallSeed[] = matches.map(hit => ({
    chunkId: hit.chunk.id,
    similarity: hit.similarity,
    entityId: hit.document.entityId,
  }));

  const rootIds = [
    ...new Set(
      seeds.map(seed => seed.entityId).filter((id): id is string => id !== null)
    ),
  ];

  const edgesByRoot = await findReachableEdgesFrom(
    db,
    actor.userId,
    rootIds,
    query.depth
  );

  const chains: EntityChains[] = rootIds.map(entityId => ({
    entityId,
    chains: buildChains(edgesByRoot.get(entityId) ?? [], entityId, query.depth)
      .chains,
  }));

  const reached = rankRecall(seeds, chains, { limit: query.limit });

  // As entidades de tudo o que foi alcançado, mais as dos passos do caminho e
  // as próprias sementes: uma ida à base, e o DTO não precisa de nenhuma.
  const needed = new Set<string>(rootIds);
  for (const hit of reached) {
    needed.add(hit.entityId);
    for (const step of hit.via.steps) needed.add(step.entityId);
  }

  const rows = await findEntitiesByIds(db, actor.userId, [...needed]);

  return {
    query: query.q,
    model: embedding.model,
    matches,
    reached,
    entitiesById: new Map(rows.map(row => [row.id, row])),
  };
}
