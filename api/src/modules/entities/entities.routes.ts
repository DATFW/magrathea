import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
  deleteEntityHandler,
  deleteRelationHandler,
  getEntityHandler,
  listChainsHandler,
  listEdgesHandler,
  listEntitiesHandler,
  patchEntity,
  postEntity,
  postRelation,
} from "./entities.controller.js";

export const entitiesRouter = Router();

/**
 * As relações vivem no mesmo módulo que as entidades de propósito: uma aresta
 * sem as suas pontas não é um recurso, e separá-las daria dois módulos que não
 * conseguem validar nada sozinhos.
 *
 * Tudo é protegido. A sessão é verificada antes do corpo e antes dos
 * parâmetros: um 400 num pedido sem sessão diria a quem não está autenticado
 * que a rota existe e que forma espera.
 */
entitiesRouter.use("/entities", requireSession);
entitiesRouter.use("/relations", requireSession);

entitiesRouter.post("/entities", postEntity);
entitiesRouter.get("/entities", listEntitiesHandler);
entitiesRouter.get("/entities/:entityId", getEntityHandler);
entitiesRouter.patch("/entities/:entityId", patchEntity);
entitiesRouter.delete("/entities/:entityId", deleteEntityHandler);
entitiesRouter.get("/entities/:entityId/relations", listEdgesHandler);
entitiesRouter.get("/entities/:entityId/chains", listChainsHandler);

entitiesRouter.post("/relations", postRelation);
entitiesRouter.delete("/relations/:relationId", deleteRelationHandler);
