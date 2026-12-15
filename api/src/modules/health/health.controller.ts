import type { Request, Response } from "express";
import { toHealthResponse } from "./health-response.dto.js";

/**
 * Não consome entrada, por isso não há schema Zod a aplicar aqui — a norma
 * exige validação do que é consumido, e este operação não consome nada.
 */
export function getHealth(_req: Request, res: Response): void {
  res.status(200).json(toHealthResponse(process.uptime()));
}
