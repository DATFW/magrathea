/** Códigos estáveis do contrato — a tabela de erros da norma. */
export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTERNAL_ERROR";

export interface ErrorDetail {
  path: string;
  message: string;
}

/**
 * Falha esperada, com código e estado conhecidos.
 *
 * Só erros desta classe atravessam para o cliente com a sua mensagem. Tudo o
 * resto vira 500 genérico — nunca se confia no `status` ou na `message` de um
 * erro arbitrário, que é por onde fogem detalhes internos.
 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: ErrorDetail[];

  constructor(
    code: AppErrorCode,
    status: number,
    message: string,
    details?: ErrorDetail[]
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }

  static notFound(message = "Resource not found"): AppError {
    return new AppError("NOT_FOUND", 404, message);
  }

  static validation(message: string, details?: ErrorDetail[]): AppError {
    return new AppError("VALIDATION_ERROR", 400, message, details);
  }

  static unauthorized(message = "Unauthorized"): AppError {
    return new AppError("UNAUTHORIZED", 401, message);
  }

  /**
   * Falhou algo a montante, não quem pediu.
   *
   * O código continua a ser `INTERNAL_ERROR` — a tabela de códigos do contrato
   * é estável e não se alarga por cada dependência nova. O que muda é o
   * estado: 502 diz ao chamador que repetir pode resolver e que a culpa não é
   * do pedido dele, e um 500 não diz nenhuma das duas coisas.
   */
  static upstream(message: string, details?: ErrorDetail[]): AppError {
    return new AppError("INTERNAL_ERROR", 502, message, details);
  }

  static conflict(message: string): AppError {
    return new AppError("CONFLICT", 409, message);
  }
}
