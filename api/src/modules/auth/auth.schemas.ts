import { z } from "zod";
import {
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_BYTES,
  passwordByteLength,
} from "./credentials.js";

/**
 * O comprimento é medido em bytes e não em caracteres.
 *
 * O `.min()` do Zod conta pontos de código; o bcrypt trunca em bytes. Um acento
 * conta dois, por isso 40 caracteres acentuados passariam no `.max(72)` e
 * seriam truncados na mesma. A verificação tem de ser a mesma que o bcrypt usa.
 */
const password = z
  .string()
  .refine(value => passwordByteLength(value) >= PASSWORD_MIN_BYTES, {
    message: `Password must be at least ${PASSWORD_MIN_BYTES} bytes`,
  })
  .refine(value => passwordByteLength(value) <= PASSWORD_MAX_BYTES, {
    message: `Password must be at most ${PASSWORD_MAX_BYTES} bytes`,
  });

const email = z.string().trim().toLowerCase().email().max(254);

export const registerSchema = z
  .object({
    email,
    password,
    name: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const loginSchema = z.object({ email, password }).strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
