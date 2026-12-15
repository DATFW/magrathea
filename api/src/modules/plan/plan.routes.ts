import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { getPlanState } from "./plan.controller.js";

export const planRouter = Router();

// Só leitura. As escritas entram em POST /events: um endpoint que mudasse o
// estado sem deixar um facto atrás seria um segundo escritor sem registo.
planRouter.use("/plan", requireSession);
planRouter.get("/plan/state", getPlanState);
