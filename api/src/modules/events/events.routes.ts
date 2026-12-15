import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { listEventsHandler, postEvent } from "./events.controller.js";

export const eventsRouter = Router();

// Ambas as operações são protegidas: tocam dados de um dono.
eventsRouter.use("/events", requireSession);
eventsRouter.post("/events", postEvent);
eventsRouter.get("/events", listEventsHandler);
