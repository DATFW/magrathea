import type { NextFunction, Request, Response } from "express";
import { databaseFor } from "../../db/request-database.js";
import { AppError } from "../../errors/app-error.js";
import { zodDetails } from "../../errors/zod-details.js";
import { requireActor } from "../../middlewares/require-session.js";
import {
  toChainListResponse,
  toEdgeListResponse,
  toEntityListResponse,
  toEntityResponse,
  toRelationResponse,
} from "./entity-response.dto.js";
import {
  chainsQuerySchema,
  createEntitySchema,
  createRelationSchema,
  edgesQuerySchema,
  entityIdSchema,
  listEntitiesSchema,
  relationIdSchema,
  renameEntitySchema,
} from "./entities.schemas.js";
import {
  chainsFrom,
  createEntity,
  createRelation,
  getEntity,
  listEdges,
  listEntities,
  removeEntity,
  removeRelation,
  renameEntity,
} from "./entities.service.js";

/**
 * Entrada e saída HTTP do núcleo.
 *
 * O `entityId` do caminho passa pelo Zod como qualquer outra entrada: um id
 * que não é um uuid é 400 e não chega à base de dados. Sem isto, um caminho
 * com lixo viraria um erro do driver — um 500 que diz «internal» quando o
 * problema era do pedido.
 */
function entityIdFrom(req: Request): string {
  const parsed = entityIdSchema.safeParse(req.params);
  if (!parsed.success) {
    throw AppError.validation("Invalid entity id", zodDetails(parsed.error));
  }
  return parsed.data.entityId;
}

export async function postEntity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = createEntitySchema.safeParse(req.body);
  if (!parsed.success) {
    next(AppError.validation("Invalid entity", zodDetails(parsed.error)));
    return;
  }

  try {
    const row = await createEntity(
      databaseFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(201).json({ entity: toEntityResponse(row) });
  } catch (error) {
    next(error);
  }
}

export async function listEntitiesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = listEntitiesSchema.safeParse(req.query);
  if (!parsed.success) {
    next(AppError.validation("Invalid query", zodDetails(parsed.error)));
    return;
  }

  try {
    const rows = await listEntities(
      databaseFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(200).json(toEntityListResponse(rows, parsed.data.limit));
  } catch (error) {
    next(error);
  }
}

export async function getEntityHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const row = await getEntity(
      databaseFor(req),
      requireActor(req),
      entityIdFrom(req)
    );
    res.status(200).json({ entity: toEntityResponse(row) });
  } catch (error) {
    next(error);
  }
}

export async function patchEntity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = renameEntitySchema.safeParse(req.body);
  if (!parsed.success) {
    next(
      AppError.validation("Invalid entity update", zodDetails(parsed.error))
    );
    return;
  }

  try {
    const row = await renameEntity(
      databaseFor(req),
      requireActor(req),
      entityIdFrom(req),
      parsed.data
    );
    res.status(200).json({ entity: toEntityResponse(row) });
  } catch (error) {
    next(error);
  }
}

export async function deleteEntityHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await removeEntity(databaseFor(req), requireActor(req), entityIdFrom(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function listEdgesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = edgesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    next(AppError.validation("Invalid query", zodDetails(parsed.error)));
    return;
  }

  try {
    const edges = await listEdges(
      databaseFor(req),
      requireActor(req),
      entityIdFrom(req),
      parsed.data
    );
    res.status(200).json(toEdgeListResponse(edges));
  } catch (error) {
    next(error);
  }
}

export async function listChainsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = chainsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    next(AppError.validation("Invalid query", zodDetails(parsed.error)));
    return;
  }

  try {
    const result = await chainsFrom(
      databaseFor(req),
      requireActor(req),
      entityIdFrom(req),
      parsed.data
    );
    res.status(200).json(toChainListResponse(result));
  } catch (error) {
    next(error);
  }
}

export async function postRelation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = createRelationSchema.safeParse(req.body);
  if (!parsed.success) {
    next(AppError.validation("Invalid relation", zodDetails(parsed.error)));
    return;
  }

  try {
    const row = await createRelation(
      databaseFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(201).json({ relation: toRelationResponse(row) });
  } catch (error) {
    next(error);
  }
}

export async function deleteRelationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = relationIdSchema.safeParse(req.params);
  if (!parsed.success) {
    next(AppError.validation("Invalid relation id", zodDetails(parsed.error)));
    return;
  }

  try {
    await removeRelation(
      databaseFor(req),
      requireActor(req),
      parsed.data.relationId
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
