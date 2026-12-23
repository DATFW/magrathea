import type { ZodError } from "zod";
import type { ErrorDetail } from "./app-error.js";

/**
 * Traduz a falha do Zod para os detalhes do contrato.
 *
 * Só o caminho e a mensagem atravessam. O `input` que o Zod guarda em cada
 * problema **não** entra: devolvê-lo mandaria de volta o corpo cru, e o corpo
 * cru de um registo é uma palavra-passe.
 *
 * `(root)` para o caminho vazio, porque um `path` em branco no JSON faz o
 * cliente mostrar um erro sem assunto.
 */
export function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map(issue => ({
    path: issue.path.join(".") || "(root)",
    message: issue.message,
  }));
}
