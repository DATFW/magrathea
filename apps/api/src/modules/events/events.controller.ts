import type { NextFunction, Request, Response } from "express";
import { databaseFor } from "../../db/request-database.js";
import { AppError } from "../../errors/app-error.js";
import { zodDetails } from "../../errors/zod-details.js";
import { requireActor } from "../../middlewares/require-session.js";
import { toEventListResponse, toEventResponse } from "./event-response.dto.js";
import { createEventSchema, listEventsSchema } from "./events.schemas.js";
import { getEvents, recordEvent } from "./events.service.js";

export async function postEvent(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = createEventSchema.safeParse(req.body);
  if (!parsed.success) {
    next(AppError.validation("Invalid event", zodDetails(parsed.error)));
    return;
  }

  try {
    const row = await recordEvent(
      databaseFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(201).json(toEventResponse(row));
  } catch (error) {
    next(error);
  }
}

export async function listEventsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = listEventsSchema.safeParse(req.query);
  if (!parsed.success) {
    next(AppError.validation("Invalid query", zodDetails(parsed.error)));
    return;
  }

  try {
    const rows = await getEvents(
      databaseFor(req),
      requireActor(req),
      parsed.data
    );
    res.status(200).json(toEventListResponse(rows, parsed.data.limit));
  } catch (error) {
    next(error);
  }
}
