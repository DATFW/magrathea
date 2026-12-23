/**
 * Guarda do alvo de testes.
 *
 * O gate de integração da norma exige que o alvo seja provadamente descartável
 * antes de qualquer migração ou limpeza. Um sufixo `_test` no nome não é prova:
 * uma base de produção chamada `app_test` existiria e seria apagada. Por isso
 * verificam-se quatro coisas — `NODE_ENV`, a variável dedicada, o porto do
 * serviço Docker e o nome da base — e recusa-se qualquer coisa ambígua.
 */

/** Porto publicado pelo `compose.test.yaml`. Não é o 5432. */
const DOCKER_TEST_PORT = "55432";
const EXPECTED_DATABASE = "plano_financeiro_test";

export function resolveTestDatabaseUrl(): string {
  if (process.env.NODE_ENV !== "test") {
    throw new Error(
      `Refusing to resolve the test database: NODE_ENV is "${process.env.NODE_ENV ?? "unset"}", expected "test"`
    );
  }

  const raw = process.env.DATABASE_URL_TEST;
  if (!raw) {
    throw new Error(
      "Refusing to resolve the test database: DATABASE_URL_TEST is not set. " +
        "The application's DATABASE_URL is never used as a fallback."
    );
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("DATABASE_URL_TEST is not a valid URL");
  }

  if (url.port !== DOCKER_TEST_PORT) {
    throw new Error(
      `Refusing to use ${url.host}: the Docker test service publishes port ${DOCKER_TEST_PORT}. ` +
        "A host or application PostgreSQL is not a valid target."
    );
  }

  const databaseName = url.pathname.replace(/^\//, "");
  if (databaseName !== EXPECTED_DATABASE) {
    throw new Error(
      `Refusing to use database "${databaseName}": expected "${EXPECTED_DATABASE}".`
    );
  }

  return raw;
}
