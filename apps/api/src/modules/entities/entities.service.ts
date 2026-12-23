import type { Database } from "../../db/client.js";
import type { EntityRow, RelationRow } from "../../db/schema.js";
import { AppError } from "../../errors/app-error.js";
import type { Actor } from "../../middlewares/require-session.js";
import { buildChains, type Chain } from "../../../../../packages/engines/graph/chains.js";
import { decodeCursor, type EntityCursor } from "./cursor.js";
import {
  deleteEntity,
  deleteRelation,
  findEdges,
  findEntities,
  findEntitiesByIds,
  findEntity,
  findReachableEdges,
  insertEntity,
  insertRelation,
  RELATION_EDGE_CONSTRAINT,
  updateEntityTitle,
  type EdgeRow,
} from "./entities.repository.js";
import { driverError } from "../../errors/driver-error.js";
import type {
  ChainsQuery,
  CreateEntityInput,
  CreateRelationInput,
  EdgesQuery,
  ListEntitiesQuery,
  RenameEntityInput,
} from "./entities.schemas.js";

const ENTITY_NOT_FOUND = "Entity not found";

/**
 * Política do núcleo de entidades e relações.
 *
 * Uma entidade de outro dono é 404 e nunca 403. Um 403 confirma que o id
 * existe, que é exactamente o facto que um chamador não autorizado está a
 * sondar. A mesma regra vale para uma relação cuja ponta pertence a outra
 * pessoa: a resposta é «entity not found», não «forbidden».
 */

export async function createEntity(
  db: Database,
  actor: Actor,
  input: CreateEntityInput
): Promise<EntityRow> {
  return insertEntity(db, {
    userId: actor.userId,
    kind: input.kind,
    title: input.title,
  });
}

export async function getEntity(
  db: Database,
  actor: Actor,
  id: string
): Promise<EntityRow> {
  const row = await findEntity(db, actor.userId, id);
  if (!row) throw AppError.notFound(ENTITY_NOT_FOUND);
  return row;
}

export async function listEntities(
  db: Database,
  actor: Actor,
  query: ListEntitiesQuery
): Promise<EntityRow[]> {
  let cursor: EntityCursor | undefined;

  if (query.cursor !== undefined) {
    const decoded = decodeCursor(query.cursor);
    // Um cursor ilegível é 400. Tratá-lo como o início serviria a página
    // errada sem ninguém saber que a pergunta tinha mudado.
    if (!decoded) {
      throw AppError.validation("Invalid cursor", [
        { path: "cursor", message: "is not a cursor from this endpoint" },
      ]);
    }
    cursor = decoded;
  }

  return findEntities(db, {
    userId: actor.userId,
    kind: query.kind,
    limit: query.limit,
    cursor,
  });
}

export async function renameEntity(
  db: Database,
  actor: Actor,
  id: string,
  input: RenameEntityInput
): Promise<EntityRow> {
  const row = await updateEntityTitle(db, actor.userId, id, input.title);
  if (!row) throw AppError.notFound(ENTITY_NOT_FOUND);
  return row;
}

export async function removeEntity(
  db: Database,
  actor: Actor,
  id: string
): Promise<void> {
  const deleted = await deleteEntity(db, actor.userId, id);
  if (!deleted) throw AppError.notFound(ENTITY_NOT_FOUND);
}

/**
 * Cria uma aresta entre duas entidades do mesmo dono.
 *
 * As duas pontas são verificadas **antes** do insert, com o dono no predicado.
 * A chave estrangeira não substitui esta verificação: um id de outro dono
 * aponta para uma linha que existe, por isso passaria a chave estrangeira e
 * ligaria o grafo de duas pessoas.
 */
export async function createRelation(
  db: Database,
  actor: Actor,
  input: CreateRelationInput
): Promise<RelationRow> {
  const ends = await findEntitiesByIds(db, actor.userId, [
    input.sourceId,
    input.targetId,
  ]);
  if (ends.length !== 2) throw AppError.notFound(ENTITY_NOT_FOUND);

  try {
    return await insertRelation(db, {
      userId: actor.userId,
      sourceId: input.sourceId,
      targetId: input.targetId,
      kind: input.kind,
      weight: input.weight,
    });
  } catch (error) {
    const { code, constraint } = driverError(error);

    // Pelo nome da constraint, não pela mensagem: a mensagem do driver é
    // texto de diagnóstico e pode mudar numa actualização menor.
    if (code === "23505" && constraint === RELATION_EDGE_CONSTRAINT) {
      throw AppError.conflict("Relation already exists");
    }

    // Uma check violation aqui significa que o Zod foi contornado — uma rota
    // nova, um script. O 400 é mais útil do que um 500, e a constraint é o que
    // de facto segurou.
    if (code === "23514") {
      throw AppError.validation("Relation violates a stored constraint", [
        { path: constraint ?? "(root)", message: "constraint violated" },
      ]);
    }

    throw error;
  }
}

export async function removeRelation(
  db: Database,
  actor: Actor,
  id: string
): Promise<void> {
  const deleted = await deleteRelation(db, actor.userId, id);
  if (!deleted) throw AppError.notFound("Relation not found");
}

export interface ListedEdge extends EdgeRow {
  direction: "out" | "in";
}

export async function listEdges(
  db: Database,
  actor: Actor,
  entityId: string,
  query: EdgesQuery
): Promise<ListedEdge[]> {
  // A entidade é confirmada primeiro: sem isto, um id de outro dono devolveria
  // uma lista vazia, que é indistinguível de uma entidade sem arestas.
  await getEntity(db, actor, entityId);

  const rows = await findEdges(db, actor.userId, entityId, query.direction);

  return rows.map(row => ({
    ...row,
    direction: row.relation.sourceId === entityId ? "out" : "in",
  }));
}

export interface ChainsResult {
  root: EntityRow;
  maxDepth: number;
  truncated: boolean;
  chains: Chain[];
  /** As entidades que os passos atravessam, para o DTO não precisar de I/O. */
  entitiesById: Map<string, EntityRow>;
}

/**
 * As cadeias que saem de uma entidade.
 *
 * A divisão é deliberada: a base de dados responde o que é alcançável, numa
 * consulta recursiva com limite; o motor puro em `shared/graph/chains.ts`
 * compõe os caminhos, multiplica os pesos e deteta os ciclos.
 */
export async function chainsFrom(
  db: Database,
  actor: Actor,
  entityId: string,
  query: ChainsQuery
): Promise<ChainsResult> {
  const root = await getEntity(db, actor, entityId);

  const edges = await findReachableEdges(
    db,
    actor.userId,
    entityId,
    query.depth
  );
  const { chains, truncated } = buildChains(edges, entityId, query.depth);

  const touched = new Set<string>();
  for (const chain of chains) {
    for (const step of chain.steps) touched.add(step.entityId);
  }

  const rows = await findEntitiesByIds(db, actor.userId, [...touched]);
  const entitiesById = new Map(rows.map(row => [row.id, row]));

  // Um passo sem entidade é impossível com a chave estrangeira a funcionar.
  // Se acontecesse, seria uma inconsistência da base e não um caso de domínio
  // a tratar com silêncio.
  for (const id of touched) {
    if (!entitiesById.has(id)) {
      throw new Error(`relation points at a missing entity: ${id}`);
    }
  }

  return { root, maxDepth: query.depth, truncated, chains, entitiesById };
}
