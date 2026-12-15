import pino from "pino";

/**
 * Logger da aplicação. A norma proíbe `console.*` como registo aplicacional:
 * tudo sai em JSON estruturado, com as credenciais redigidas.
 */
export const logger = pino({
  level:
    process.env.LOG_LEVEL ??
    (process.env.NODE_ENV === "test" ? "silent" : "info"),
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "password",
      "token",
    ],
    censor: "[REDIGIDO]",
  },
});
