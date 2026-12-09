import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

/** Operator session. This is not a Supabase Auth cookie. */
export const OPERATOR_COOKIE = "dc_admin_session";

const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

type Payload = { email: string; exp: number };

function secret(): string | null {
  const value = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!value || value.length < 16) return null;
  return value;
}

function sign(body: string, key: string): string {
  return createHmac("sha256", key).update(body).digest("base64url");
}

export function hasSessionSecret(): boolean {
  return secret() !== null;
}

/** Seal an operator email into a cookie value. Null when the secret is missing. */
export function sealOperatorSession(email: string): string | null {
  const key = secret();
  if (!key) return null;
  const body = Buffer.from(
    JSON.stringify({
      email,
      exp: Date.now() + MAX_AGE_SECONDS * 1000,
    } satisfies Payload),
  ).toString("base64url");
  return `${body}.${sign(body, key)}`;
}

/** Open a cookie value. Null when the seal, shape, or expiry is wrong. */
export function openOperatorSession(token: string | undefined): Payload | null {
  const key = secret();
  if (!key || !token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = sign(body, key);
  const given = Buffer.from(mac);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as Payload;
    if (typeof payload.email !== "string" || typeof payload.exp !== "number") {
      return null;
    }
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function readOperatorCookie(): Promise<Payload | null> {
  const jar = await cookies();
  return openOperatorSession(jar.get(OPERATOR_COOKIE)?.value);
}

export async function writeOperatorCookie(email: string): Promise<boolean> {
  const token = sealOperatorSession(email);
  if (!token) return false;
  const jar = await cookies();
  jar.set(OPERATOR_COOKIE, token, cookieOptions(MAX_AGE_SECONDS));
  return true;
}

export async function clearOperatorCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(OPERATOR_COOKIE, "", cookieOptions(0));
}
