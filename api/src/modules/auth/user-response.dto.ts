import type { UserRow } from "../../db/schema.js";

/** Projeção pública de uma conta. Nunca o hash da palavra-passe. */
export interface UserResponseDto {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
}

export interface SessionResponseDto {
  token: string;
  expiresAt: string;
  user: UserResponseDto;
}

export function toUserResponse(row: UserRow): UserResponseDto {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toSessionResponse(
  token: string,
  expiresAt: Date,
  user: UserRow
): SessionResponseDto {
  return {
    token,
    expiresAt: expiresAt.toISOString(),
    user: toUserResponse(user),
  };
}
