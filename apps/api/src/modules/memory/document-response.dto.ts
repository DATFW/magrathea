import type { DocumentRow } from "../../db/schema.js";
import { encodeCursor } from "../entities/cursor.js";
import type { DocumentSummaryRow, SearchHit } from "./memory.repository.js";
import type { RecallResult, SearchResult } from "./memory.service.js";

/**
 * Projeções públicas da memória.
 *
 * O `content` só sai na leitura de um documento. Na listagem sai o comprimento
 * — é o que o leitor quer saber sobre o que não está a ver — porque vinte
 * documentos de duzentos mil caracteres não são uma página.
 *
 * O `embedding` nunca sai, em nenhuma projeção: são 768 números que o chamador
 * não consegue usar para nada e que multiplicam o tamanho de cada resultado
 * por dez.
 */
export interface DocumentResponseDto {
  id: string;
  entityId: string | null;
  title: string;
  source: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentSummaryDto {
  id: string;
  entityId: string | null;
  title: string;
  source: string;
  characters: number;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SearchHitDto {
  similarity: number;
  chunk: { id: string; position: number; content: string };
  document: {
    id: string;
    title: string;
    source: string;
    entityId: string | null;
  };
}

export function toDocumentResponse(row: DocumentRow): DocumentResponseDto {
  return {
    id: row.id,
    entityId: row.entityId,
    title: row.title,
    source: row.source,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toDocumentSummary(row: DocumentSummaryRow): DocumentSummaryDto {
  return {
    id: row.id,
    entityId: row.entityId,
    title: row.title,
    source: row.source,
    characters: row.characters,
    chunkCount: row.chunkCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toDocumentListResponse(
  rows: DocumentSummaryRow[],
  limit: number
): { items: DocumentSummaryDto[]; nextCursor: string | null } {
  const last =
    rows.length === limit && rows.length > 0 ? rows[rows.length - 1] : null;

  return {
    items: rows.map(toDocumentSummary),
    nextCursor: last ? encodeCursor(last) : null,
  };
}

export function toSearchHit(hit: SearchHit): SearchHitDto {
  return {
    similarity: hit.similarity,
    chunk: {
      id: hit.chunk.id,
      position: hit.chunk.position,
      content: hit.chunk.content,
    },
    document: {
      id: hit.document.id,
      title: hit.document.title,
      source: hit.document.source,
      entityId: hit.document.entityId,
    },
  };
}

export function toSearchResponse(result: SearchResult): {
  query: string;
  model: string;
  results: SearchHitDto[];
} {
  return {
    query: result.query,
    model: result.model,
    results: result.hits.map(toSearchHit),
  };
}

export interface ReachedDto {
  score: number;
  hops: number;
  entity: EntityBriefDto;
  via: {
    seedEntity: EntityBriefDto;
    similarity: number;
    strength: number;
    steps: { kind: string; weight: number; entity: EntityBriefDto }[];
  };
}

export interface EntityBriefDto {
  id: string;
  kind: string;
  title: string;
}

export interface RecallResponseDto {
  query: string;
  model: string;
  matches: SearchHitDto[];
  reached: ReachedDto[];
}

/**
 * Projeção da recuperação híbrida.
 *
 * `matches` e `reached` ficam separados de propósito. Juntá-los numa lista só
 * exigiria um score que comparasse «um pedaço de texto» com «uma entidade», e
 * essas não são respostas do mesmo tipo.
 */
export function toRecallResponse(result: RecallResult): RecallResponseDto {
  const brief = (id: string): EntityBriefDto => {
    const entity = result.entitiesById.get(id);
    // O serviço já trouxe todas; um DTO que vai à base buscar o que falta
    // deixa de ser um DTO.
    if (!entity)
      throw new Error(`entity missing from recall projection: ${id}`);
    return { id: entity.id, kind: entity.kind, title: entity.title };
  };

  return {
    query: result.query,
    model: result.model,
    matches: result.matches.map(toSearchHit),
    reached: result.reached.map(hit => ({
      score: hit.score,
      hops: hit.hops,
      entity: brief(hit.entityId),
      via: {
        seedEntity: brief(hit.via.seedEntityId),
        similarity: hit.via.similarity,
        strength: hit.via.strength,
        steps: hit.via.steps.map(step => ({
          kind: step.kind,
          weight: step.weight,
          entity: brief(step.entityId),
        })),
      },
    })),
  };
}
