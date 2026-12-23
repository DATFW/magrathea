import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { postExplain } from "./intelligence.controller.js";

export const intelligenceRouter = Router();

// POST e não GET, apesar de não escrever nada: os factos vão no corpo e uma
// lista de quarenta números numa query string é um limite de tamanho à espera
// de acontecer — e ficava nos registos do servidor, que é o pior sítio para
// dados de um plano financeiro.
intelligenceRouter.use("/intelligence", requireSession);
intelligenceRouter.post("/intelligence/explain", postExplain);
