import type { Database } from "../../db/client.js";
import type { SessionRow, UserRow } from "../../db/schema.js";
import { AppError } from "../../errors/app-error.js";
import { driverError } from "../../errors/driver-error.js";
import {
  generateToken,
  hashPassword,
  hashToken,
  sessionExpiry,
  verifyPassword,
} from "./credentials.js";
import {
  deleteSession,
  EMAIL_UNIQUE_CONSTRAINT,
  findLiveSession,
  findUserByEmail,
  insertSession,
  insertUser,
  touchSession,
  type SessionWithUser,
} from "./auth.repository.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

export interface IssuedSession {
  token: string;
  expiresAt: Date;
  user: UserRow;
}

/**
 * Mensagem única para credenciais inválidas.
 *
 * Email desconhecido e palavra-passe errada dão exactamente a mesma resposta.
 * Distingui-las transformaria o login num oráculo que diz quem tem conta.
 */
const INVALID_CREDENTIALS = "Invalid email or password";

/** Reconhece a violação de unicidade do email pelo **nome** da constraint. */
function isDuplicateEmail(error: unknown): boolean {
  const { code, constraint } = driverError(error);
  return code === "23505" && constraint === EMAIL_UNIQUE_CONSTRAINT;
}

async function issue(db: Database, user: UserRow): Promise<IssuedSession> {
  const token = generateToken();
  const expiresAt = sessionExpiry();
  // Guarda-se o resumo; o token só existe nesta resposta e no cliente.
  await insertSession(db, {
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt,
  });
  return { token, expiresAt, user };
}

export async function register(
  db: Database,
  input: RegisterInput
): Promise<IssuedSession> {
  const passwordHash = await hashPassword(input.password);

  try {
    const user = await insertUser(db, {
      email: input.email,
      passwordHash,
      name: input.name,
    });
    // Registar também autentica: uma segunda ida ao login logo a seguir não
    // serve ninguém.
    return await issue(db, user);
  } catch (error) {
    if (isDuplicateEmail(error)) {
      throw AppError.conflict("Email already registered");
    }
    throw error;
  }
}

export async function login(
  db: Database,
  input: LoginInput
): Promise<IssuedSession> {
  const user = await findUserByEmail(db, input.email);

  if (!user) {
    // Sem conta, verifica-se na mesma contra um hash descartável: sem isto, um
    // email desconhecido responderia muito mais depressa do que uma palavra-passe
    // errada, e a diferença de tempo diria quem tem conta.
    await verifyPassword(input.password, DUMMY_HASH);
    throw AppError.unauthorized(INVALID_CREDENTIALS);
  }

  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) throw AppError.unauthorized(INVALID_CREDENTIALS);

  // Um login bem sucedido emite uma sessão nova; as outras continuam válidas,
  // porque a mesma pessoa usa o telemóvel e o portátil.
  return issue(db, user);
}

/**
 * Hash fixo de uma palavra-passe que não é a de ninguém, só para dar ao
 * caminho «email desconhecido» o mesmo custo do caminho normal.
 */
const DUMMY_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8e.V7WEHlgQyQMLKMAYBdtGs7LMoqC";

export async function resolveSession(
  db: Database,
  token: string
): Promise<SessionWithUser> {
  const found = await findLiveSession(db, hashToken(token));
  if (!found) throw AppError.unauthorized("Invalid or expired session");

  // Regista a utilização sem bloquear a resposta: é informação operacional, e
  // falhar a escrita não deve recusar um pedido autenticado.
  void touchSession(db, found.session.id).catch(() => undefined);
  return found;
}

export async function revoke(db: Database, session: SessionRow): Promise<void> {
  await deleteSession(db, session.id);
}
