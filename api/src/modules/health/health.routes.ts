import { Router } from "express";
import { getHealth } from "./health.controller.js";

export const healthRouter = Router();

// Pública: não revela nada privado e serve de sonda de arranque.
healthRouter.get("/health", getHealth);
