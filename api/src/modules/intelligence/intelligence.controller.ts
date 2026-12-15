import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import { zodDetails } from "../../errors/zod-details.js";
import { languageModelFor } from "../../intelligence/request-model.js";
import { explainSchema } from "./intelligence.schemas.js";
import { explain } from "./intelligence.service.js";

export async function postExplain(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = explainSchema.safeParse(req.body);
    if (!parsed.success) {
      throw AppError.validation("Invalid explain request", zodDetails(parsed.error));
    }

    const result = await explain(
      languageModelFor(req),
      parsed.data.question,
      parsed.data.facts
    );

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
