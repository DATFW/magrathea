import { describe, expect, it } from "vitest";
import {
  bearerFrom,
  generateToken,
  hashPassword,
  hashToken,
  isPasswordLengthValid,
  PASSWORD_MAX_BYTES,
  passwordByteLength,
  sessionExpiry,
  SESSION_DAYS,
  TOKEN_LENGTH,
  tokenHashEquals,
  verifyPassword,
} from "../../src/modules/auth/credentials.js";

describe("tokens", () => {
  it("têm 64 caracteres hexadecimais", () => {
    const token = generateToken();
    expect(token).toHaveLength(TOKEN_LENGTH);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
  });

  it("não se repetem", () => {
    const tokens = new Set(Array.from({ length: 200 }, generateToken));
    expect(tokens.size).toBe(200);
  });

  it("o resumo é estável e não devolve o token", () => {
    const token = generateToken();
    const digest = hashToken(token);

    expect(hashToken(token)).toBe(digest);
    expect(digest).not.toBe(token);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("tokens diferentes dão resumos diferentes", () => {
    expect(hashToken(generateToken())).not.toBe(hashToken(generateToken()));
  });

  it("compara resumos sem rebentar com comprimentos diferentes", () => {
    const digest = hashToken("a");
    expect(tokenHashEquals(digest, digest)).toBe(true);
    expect(tokenHashEquals(digest, hashToken("b"))).toBe(false);
    expect(tokenHashEquals(digest, "curto")).toBe(false);
  });
});

describe("palavras-passe", () => {
  /**
   * AU-06. O bcrypt trunca aos 72 bytes sem dizer nada: sem este limite, duas
   * palavras-passe diferentes com os mesmos 72 primeiros bytes abririam a
   * mesma conta.
   */
  it("mede o comprimento em bytes, não em caracteres", () => {
    expect(passwordByteLength("abcdefgh")).toBe(8);
    // Cada acento conta dois bytes em UTF-8.
    expect(passwordByteLength("ãããããããã")).toBe(16);
  });

  it("recusa abaixo de 8 bytes e acima de 72", () => {
    expect(isPasswordLengthValid("1234567")).toBe(false);
    expect(isPasswordLengthValid("12345678")).toBe(true);
    expect(isPasswordLengthValid("a".repeat(PASSWORD_MAX_BYTES))).toBe(true);
    expect(isPasswordLengthValid("a".repeat(PASSWORD_MAX_BYTES + 1))).toBe(
      false
    );
    // 36 acentos = 72 bytes: no limite, apesar de serem 36 caracteres.
    expect(isPasswordLengthValid("ã".repeat(36))).toBe(true);
    expect(isPasswordLengthValid("ã".repeat(37))).toBe(false);
  });

  it("recusa-se a gerar hash de uma palavra-passe fora dos limites", async () => {
    await expect(hashPassword("curta")).rejects.toThrow(/validated/);
    await expect(
      hashPassword("a".repeat(PASSWORD_MAX_BYTES + 1))
    ).rejects.toThrow(/validated/);
  });

  it("verifica a palavra-passe certa e recusa a errada", async () => {
    const hash = await hashPassword("palavra-passe-boa");
    expect(hash).not.toContain("palavra-passe-boa");
    await expect(verifyPassword("palavra-passe-boa", hash)).resolves.toBe(true);
    await expect(verifyPassword("palavra-passe-má", hash)).resolves.toBe(false);
  });

  it("a mesma palavra-passe dá hashes diferentes", async () => {
    const [a, b] = await Promise.all([
      hashPassword("a-mesma-palavra"),
      hashPassword("a-mesma-palavra"),
    ]);
    // Sal por hash: duas contas com a mesma palavra-passe não se denunciam.
    expect(a).not.toBe(b);
    await expect(verifyPassword("a-mesma-palavra", b)).resolves.toBe(true);
  });

  /**
   * A demonstração de que o limite não é burocracia.
   *
   * O bcrypt trunca aos 72 bytes sem avisar: o hash de 72 letras valida contra
   * 73 letras, contra 200, contra qualquer coisa que comece pelos mesmos 72
   * bytes. Isto é comportamento do algoritmo e não se corrige — corrige-se na
   * entrada, recusando o que passa do limite antes de lá chegar.
   *
   * Este teste existe para que ninguém «simplifique» o `isPasswordLengthValid`
   * sem perceber o que estava a segurar.
   */
  it("o bcrypt trunca aos 72 bytes — é por isso que a entrada é limitada", async () => {
    const noLimite = "a".repeat(PASSWORD_MAX_BYTES);
    const hash = await hashPassword(noLimite);

    // O que o algoritmo faz, queiramos ou não:
    await expect(verifyPassword(noLimite + "b", hash)).resolves.toBe(true);
    await expect(verifyPassword(noLimite + "x".repeat(50), hash)).resolves.toBe(
      true
    );

    // E a guarda que impede que isso seja explorável:
    expect(isPasswordLengthValid(noLimite + "b")).toBe(false);
    await expect(hashPassword(noLimite + "b")).rejects.toThrow(/validated/);

    // Uma diferença dentro dos 72 bytes é detectada normalmente.
    await expect(
      verifyPassword("b" + noLimite.slice(1), hash)
    ).resolves.toBe(false);
  });
});

describe("cabeçalho Authorization", () => {
  // AU-08
  it("aceita exactamente «Bearer <token>»", () => {
    expect(bearerFrom("Bearer abc123")).toBe("abc123");
  });

  it("recusa tudo o resto", () => {
    expect(bearerFrom(undefined)).toBeNull();
    expect(bearerFrom("")).toBeNull();
    expect(bearerFrom("Bearer")).toBeNull();
    expect(bearerFrom("Bearer ")).toBeNull();
    expect(bearerFrom("Bearer a b")).toBeNull();
    expect(bearerFrom("Basic abc123")).toBeNull();
    expect(bearerFrom("bearer abc123")).toBeNull();
    expect(bearerFrom("abc123")).toBeNull();
  });
});

describe("validade da sessão", () => {
  it("expira 30 dias depois da emissão", () => {
    const now = new Date("2026-12-01T10:00:00.000Z");
    const expiry = sessionExpiry(now);

    expect(SESSION_DAYS).toBe(30);
    expect(expiry.toISOString()).toBe("2026-12-31T10:00:00.000Z");
    expect(expiry.getTime()).toBeGreaterThan(now.getTime());
  });
});
