import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
  deleteDocumentHandler,
  getDocumentHandler,
  listDocumentsHandler,
  postDocument,
  recallHandler,
  searchHandler,
} from "./memory.controller.js";

export const memoryRouter = Router();

/**
 * Documentos e busca no mesmo módulo: a busca não tem sentido sem o que a
 * ingestão escreve, e a ingestão existe para a busca encontrar.
 */
memoryRouter.use("/documents", requireSession);
memoryRouter.use("/memory", requireSession);

memoryRouter.post("/documents", postDocument);
memoryRouter.get("/documents", listDocumentsHandler);
memoryRouter.get("/documents/:documentId", getDocumentHandler);
memoryRouter.delete("/documents/:documentId", deleteDocumentHandler);

memoryRouter.get("/memory/search", searchHandler);
memoryRouter.get("/memory/recall", recallHandler);
