import type { NextFunction, Request, Response } from "express";
import { databaseFor } from "../../db/request-database.js";
import { AppError } from "../../errors/app-error.js";
import { zodDetails } from "../../errors/zod-details.js";
import {
  currentSession,
  currentUser,
} from "../../middlewares/require-session.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";
import { login, register, revoke } from "./auth.service.js";
import { toSessionResponse, toUserResponse } from "./user-response.dto.js";

export async function postRegister(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    next(AppError.validation("Invalid registration", zodDetails(parsed.error)));
    return;
  }

  try {
    const issued = await register(databaseFor(req), parsed.data);
    res
      .status(201)
      .json(toSessionResponse(issued.token, issued.expiresAt, issued.user));
  } catch (error) {
    next(error);
  }
}

export async function postLogin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    // Uma entrada malformada no login é 400, não 401: a forma do pedido está
    // errada, e isso não revela nada sobre credenciais.
    next(
      AppError.validation(
        "Invalid credentials payload",
        zodDetails(parsed.error)
      )
    );
    return;
  }

  try {
    const issued = await login(databaseFor(req), parsed.data);
    res
      .status(200)
      .json(toSessionResponse(issued.token, issued.expiresAt, issued.user));
  } catch (error) {
    next(error);
  }
}

export function getMe(req: Request, res: Response): void {
  res.status(200).json({ user: toUserResponse(currentUser(req)) });
}

export async function deleteCurrentSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await revoke(databaseFor(req), currentSession(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
