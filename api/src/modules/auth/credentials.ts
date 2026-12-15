import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

/**
 * Peças puras da autenticação: gerar tokens, resumi-los, e tratar palavras-passe.
 *
 * Sem Express, sem base de dados. É o que permite testá-las sem Docker — e são
 * precisamente as partes onde um erro não dá erro nenhum, só uma vulnerabilidade.
 */

/** 32 bytes aleatórios em hexadecimal. O padrão de referência da norma. */
const TOKEN_BYTES = 32;
export const TOKEN_LENGTH = TOKEN_BYTES * 2;

/** Custo do bcrypt. Documentado porque é uma decisão de segurança, não um número. */
export const BCRYPT_COST = 10;

/**
 * Limites da palavra-passe.
 *
 * O máximo é 72 **bytes** e não 72 caracteres: o bcrypt trunca em silêncio aos
 * 72 bytes, e um acento conta dois. Sem este limite, duas palavras-passe
 * diferentes mas com os mesmos 72 primeiros bytes abririam a mesma conta.
 */
export const PASSWORD_MIN_BYTES = 8;
export const PASSWORD_MAX_BYTES = 72;

export function passwordByteLength(password: string): number {
  return Buffer.byteLength(password, "utf8");
}

export function isPasswordLengthValid(password: string): boolean {
  const bytes = passwordByteLength(password);
  return bytes >= PASSWORD_MIN_BYTES && bytes <= PASSWORD_MAX_BYTES;
}

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("hex");
}

/**
 * Resumo do token, para guardar em vez dele.
 *
 * SHA-256 e não bcrypt: o token já tem 256 bits de entropia, por isso não há
 * nada para forçar à bruta. Um hash lento aqui seria pago em cada pedido
 * autenticado, sem ganho nenhum.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Compara dois resumos em tempo constante.
 *
 * A procura na base é por índice único, por isso esta comparação é uma rede de
 * segurança e não o caminho principal. Fica porque é barata e porque uma
 * comparação com `===` num segredo é o tipo de detalhe que sobrevive a um
 * refactor e vira um canal lateral.
 */
export function tokenHashEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function hashPassword(password: string): Promise<string> {
  if (!isPasswordLengthValid(password)) {
    // Uma palavra-passe fora dos limites nunca deve chegar ao bcrypt: é lá que
    // o truncamento silencioso acontece.
    throw new Error("password length must be validated before hashing");
  }
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  // Não se valida o comprimento aqui: uma palavra-passe errada demasiado longa
  // tem de falhar como qualquer outra, não com um erro diferente que a
  // distinguisse.
  return bcrypt.compare(password, hash);
}

/**
 * Extrai o token de um cabeçalho `Authorization`.
 *
 * Exige exactamente «Bearer» e um segmento não vazio. `Bearer`, `Bearer a b` e
 * `Basic x` são todos recusados — aceitar um cabeçalho malformado como anónimo
 * daria ao cliente a ideia falsa de não estar autenticado por opção.
 */
export function bearerFrom(header: string | undefined): string | null {
  if (!header) return null;
  const parts = header.split(" ");
  if (parts.length !== 2) return null;
  if (parts[0] !== "Bearer") return null;
  if (parts[1].length === 0) return null;
  return parts[1];
}

/** Validade de uma sessão nova. */
export const SESSION_DAYS = 30;

export function sessionExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}
