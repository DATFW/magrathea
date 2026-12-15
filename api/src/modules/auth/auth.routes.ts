import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
  deleteCurrentSession,
  getMe,
  postLogin,
  postRegister,
} from "./auth.controller.js";

export const authRouter = Router();

// Públicas: são a forma de obter uma sessão.
authRouter.post("/auth/register", postRegister);
authRouter.post("/auth/login", postLogin);

// Protegidas.
authRouter.get("/auth/me", requireSession, getMe);
authRouter.delete("/auth/session", requireSession, deleteCurrentSession);
