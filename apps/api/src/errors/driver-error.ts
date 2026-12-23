/**
 * O erro do driver PostgreSQL, encontrado por baixo do que o ORM atirou.
 *
 * ## Porque é que isto não é só um cast
 *
 * O `drizzle-orm` 0.44 deixou de propagar o erro do `pg` como ele vem: agora
 * embrulha-o num `DrizzleQueryError`, que guarda a consulta e os parâmetros e
 * põe o erro original em `cause`. O `code` e o `constraint` — que são a única
 * forma honesta de reconhecer uma violação de unicidade — deixaram de estar à
 * superfície.
 *
 * O preço disso é silencioso e é o pior tipo: `error.code === "23505"` passa a
 * ser `undefined === "23505"`, ninguém reclama, e um 409 que o código tem toda
 * a intenção de dar sai como 500. Foi exactamente o que aconteceu — quatro
 * testes de integração a dizer «esperava 409, recebi 500» no primeiro dia em
 * que o gate conseguiu correr.
 *
 * Por isso desce-se a cadeia de `cause` em vez de se olhar só para o topo. E
 * desce-se com limite: uma cadeia circular é possível e um ciclo aqui seria um
 * processo preso dentro de um handler de erro.
 */

/** Os campos do `pg` que valem como prova; o resto é texto de diagnóstico. */
export interface PgDriverError {
  code?: string;
  constraint?: string;
}

/** Quantos níveis de `cause` se percorrem antes de desistir. */
const FUNDO = 5;

/**
 * O primeiro erro da cadeia que traz um `code` do PostgreSQL.
 *
 * Devolve um objecto vazio quando não há nenhum — e não `null` — para que
 * quem chama possa desestruturar sem guarda. Um `code` ausente nunca é igual
 * a um código, por isso a comparação a seguir falha pelo lado seguro.
 */
export function driverError(error: unknown): PgDriverError {
  let atual: unknown = error;
  for (let nivel = 0; nivel <= FUNDO; nivel += 1) {
    if (typeof atual !== "object" || atual === null) return {};
    const candidato = atual as PgDriverError & { cause?: unknown };
    if (typeof candidato.code === "string") {
      return { code: candidato.code, constraint: candidato.constraint };
    }
    atual = candidato.cause;
  }
  return {};
}
