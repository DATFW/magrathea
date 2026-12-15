import type { NextFunction, Request, Response } from "express";
import { logger } from "../logging/logger.js";
import { AppError } from "./app-error.js";

/** Forma única de erro do contrato. */
export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: { path: string; message: string }[];
  };
}

/**
 * Falhas do parser de corpo, identificadas pelo `type` que o body-parser põe
 * no erro. Casa-se o tipo em vez da mensagem para não devolver ao cliente o
 * corpo cru que ele enviou.
 */
function fromBodyParser(error: unknown): AppError | null {
  if (typeof error !== "object" || error === null) return null;
  const candidate = error as { type?: unknown };
  if (typeof candidate.type !== "string") return null;

  switch (candidate.type) {
    case "entity.parse.failed":
      return AppError.validation("Malformed JSON body");
    case "entity.too.large":
      return new AppError("VALIDATION_ERROR", 413, "Request body too large");
    case "charset.unsupported":
    case "encoding.unsupported":
      return new AppError("VALIDATION_ERROR", 415, "Unsupported encoding");
    default:
      return null;
  }
}

/** Adaptador de rota não encontrada, montado antes do handler de erros. */
export function notFoundHandler(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(AppError.notFound("Unknown route"));
}

/**
 * Handler final de quatro argumentos.
 *
 * Se a resposta já começou a ser enviada, delega — tentar escrever outra vez
 * partiria o stream. Erros desconhecidos saem como 500 genérico, com o
 * diagnóstico a ficar só no log correlacionado.
 */
export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  const known = error instanceof AppError ? error : fromBodyParser(error);

  if (known) {
    const body: ErrorBody = {
      error: { code: known.code, message: known.message },
    };
    if (known.details) body.error.details = known.details;
    res.status(known.status).json(body);
    return;
  }

  req.log?.error({ err: error }, "unhandled error");
  logger.error({ err: error }, "unhandled error");

  const body: ErrorBody = {
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  };
  res.status(500).json(body);
}
