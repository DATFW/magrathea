import type { NextFunction, Request, Response } from "express";
import { databaseFor } from "../../db/request-database.js";
import { AppError } from "../../errors/app-error.js";
import { zodDetails } from "../../errors/zod-details.js";
import { languageModelFor } from "../../intelligence/request-model.js";
import { requireActor } from "../../middlewares/require-session.js";
import {
  toDocumentListResponse,
  toDocumentResponse,
  toRecallResponse,
  toSearchResponse,
} from "./document-response.dto.js";
import {
  createDocumentSchema,
  documentIdSchema,
  listDocumentsSchema,
  recallSchema,
  searchSchema,
} from "./memory.schemas.js";
import {
  getDocument,
  ingestDocument,
  listDocuments,
  recall,
  removeDocument,
  searchMemory,
} from "./memory.service.js";

function documentIdFrom(req: Request): string {
  const parsed = documentIdSchema.safeParse(req.params);
  if (!parsed.success) {
    throw AppError.validation("Invalid document id", zodDetails(parsed.error));
  }
  return parsed.data.documentId;
}

export async function postDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = createDocumentSchema.safeParse(req.body);
  if (!parsed.success) {
    next(AppError.validation("Invalid document", zodDetails(parsed.error)));
    return;
  }

  try {
    const result = await ingestDocument(
      databaseFor(req),
      languageModelFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(201).json({
      document: toDocumentResponse(result.document),
      chunks: result.chunks,
      model: result.model,
    });
  } catch (error) {
    next(error);
  }
}

export async function listDocumentsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = listDocumentsSchema.safeParse(req.query);
  if (!parsed.success) {
    next(AppError.validation("Invalid query", zodDetails(parsed.error)));
    return;
  }

  try {
    const rows = await listDocuments(
      databaseFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(200).json(toDocumentListResponse(rows, parsed.data.limit));
  } catch (error) {
    next(error);
  }
}

export async function getDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const row = await getDocument(
      databaseFor(req),
      requireActor(req),
      documentIdFrom(req)
    );
    res.status(200).json({ document: toDocumentResponse(row) });
  } catch (error) {
    next(error);
  }
}

export async function deleteDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await removeDocument(
      databaseFor(req),
      requireActor(req),
      documentIdFrom(req)
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function searchHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = searchSchema.safeParse(req.query);
  if (!parsed.success) {
    next(AppError.validation("Invalid query", zodDetails(parsed.error)));
    return;
  }

  try {
    const result = await searchMemory(
      databaseFor(req),
      languageModelFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(200).json(toSearchResponse(result));
  } catch (error) {
    next(error);
  }
}

export async function recallHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = recallSchema.safeParse(req.query);
  if (!parsed.success) {
    next(AppError.validation("Invalid query", zodDetails(parsed.error)));
    return;
  }

  try {
    const result = await recall(
      databaseFor(req),
      languageModelFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(200).json(toRecallResponse(result));
  } catch (error) {
    next(error);
  }
}
