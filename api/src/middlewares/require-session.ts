import type { NextFunction, Request, Response } from "express";
import { databaseFor } from "../db/request-database.js";
import type { SessionRow, UserRow } from "../db/schema.js";
import { AppError } from "../errors/app-error.js";
import { bearerFrom } from "../modules/auth/credentials.js";
import { resolveSession } from "../modules/auth/auth.service.js";

/** O ator autenticado. Só o identificador — nunca o token nem o hash. */
export interface Actor {
  userId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      actor?: Actor;
      session?: SessionRow;
      user?: UserRow;
    }
  }
}

/**
 * Exige uma sessão válida.
 *
 * Substitui o `resolveActor`, que lia o dono de uma variável de ambiente. Todos
 * os predicados dos repositórios já consomem `actor.userId`, por isso esta
 * troca não mexe em SQL nenhum — era esse o teste de que a regra tinha sido
 * respeitada.
 */
export async function requireSession(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = bearerFrom(req.headers.authorization);

  if (!token) {
    next(AppError.unauthorized("Missing or malformed Bearer token"));
    return;
  }

  try {
    const { session, user } = await resolveSession(databaseFor(req), token);
    req.session = session;
    req.user = user;
    req.actor = { userId: user.id };
    next();
  } catch (error) {
    next(error);
  }
}

/** Lê o ator já resolvido. Chamar antes do middleware é um erro de montagem. */
export function requireActor(req: Request): Actor {
  if (!req.actor) throw new Error("requireSession middleware is not mounted");
  return req.actor;
}

export function currentSession(req: Request): SessionRow {
  if (!req.session) throw new Error("requireSession middleware is not mounted");
  return req.session;
}

export function currentUser(req: Request): UserRow {
  if (!req.user) throw new Error("requireSession middleware is not mounted");
  return req.user;
}
