import type { NextFunction, Request, Response } from "express";
import { databaseFor } from "../../db/request-database.js";
import { requireActor } from "../../middlewares/require-session.js";
import { toPlanStateResponse } from "./plan-response.dto.js";
import { planState } from "./plan.service.js";

export async function getPlanState(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await planState(databaseFor(req), requireActor(req));
    res.status(200).json(toPlanStateResponse(result));
  } catch (error) {
    next(error);
  }
}
