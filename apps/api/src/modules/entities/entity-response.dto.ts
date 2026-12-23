import type { EntityRow, RelationRow } from "../../db/schema.js";
import { encodeCursor } from "./cursor.js";
import type { ChainsResult, ListedEdge } from "./entities.service.js";

/**
 * Projeções públicas do núcleo. Sem I/O e sem permissões — a forma, só.
 *
 * `userId` não entra em nenhuma delas: quem chama vê apenas as suas linhas,
 * por isso o campo não transporta informação e expõe um identificador.
 */
export interface EntityResponseDto {
  id: string;
  kind: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface RelationResponseDto {
  id: string;
  sourceId: string;
  targetId: string;
  kind: string;
  weight: number;
  createdAt: string;
}

export interface EntityListResponseDto {
  items: EntityResponseDto[];
  nextCursor: string | null;
}

export interface EdgeResponseDto {
  relation: RelationResponseDto;
  direction: "out" | "in";
  entity: EntityResponseDto;
}

export interface ChainStepResponseDto {
  relationId: string;
  kind: string;
  weight: number;
  entity: EntityResponseDto;
}

export interface ChainResponseDto {
  steps: ChainStepResponseDto[];
  strength: number;
  stoppedBy: "end" | "depth" | "cycle";
  loopsTo: string | null;
}

export interface ChainListResponseDto {
  root: EntityResponseDto;
  maxDepth: number;
  truncated: boolean;
  chains: ChainResponseDto[];
}

export function toEntityResponse(row: EntityRow): EntityResponseDto {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toRelationResponse(row: RelationRow): RelationResponseDto {
  return {
    id: row.id,
    sourceId: row.sourceId,
    targetId: row.targetId,
    kind: row.kind,
    weight: row.weight,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toEntityListResponse(
  rows: EntityRow[],
  limit: number
): EntityListResponseDto {
  // Só há cursor quando a página veio cheia: uma página curta já é o fim.
  const last =
    rows.length === limit && rows.length > 0 ? rows[rows.length - 1] : null;

  return {
    items: rows.map(toEntityResponse),
    nextCursor: last ? encodeCursor(last) : null,
  };
}

export function toEdgeListResponse(edges: ListedEdge[]): {
  items: EdgeResponseDto[];
} {
  return {
    items: edges.map(edge => ({
      relation: toRelationResponse(edge.relation),
      direction: edge.direction,
      entity: toEntityResponse(edge.entity),
    })),
  };
}

export function toChainListResponse(
  result: ChainsResult
): ChainListResponseDto {
  return {
    root: toEntityResponse(result.root),
    maxDepth: result.maxDepth,
    truncated: result.truncated,
    chains: result.chains.map(chain => ({
      steps: chain.steps.map(step => {
        const entity = result.entitiesById.get(step.entityId);
        // O serviço já garantiu que todas estão aqui; o DTO não vai à base de
        // dados buscar o que falta, porque um DTO que faz I/O deixa de ser um DTO.
        if (!entity) {
          throw new Error(
            `entity missing from chain projection: ${step.entityId}`
          );
        }
        return {
          relationId: step.relationId,
          kind: step.kind,
          weight: step.weight,
          entity: toEntityResponse(entity),
        };
      }),
      strength: chain.strength,
      stoppedBy: chain.stoppedBy,
      loopsTo: chain.loopsTo,
    })),
  };
}
