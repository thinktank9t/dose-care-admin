import "server-only";

import bcrypt from "bcryptjs";

import { adminDb } from "@/lib/supabase/admin";

const HASH_ROUNDS = 10;

export type Operator = {
  email: string;
  name: string | null;
  createdAt: string;
  disabledAt: string | null;
  hasPassword: boolean;
};

type OperatorRecord = {
  email: string;
  name: string | null;
  password_hash: string | null;
  disabled_at: string | null;
  created_at: string;
};

function toOperator(row: OperatorRecord): Operator {
  return {
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
    disabledAt: row.disabled_at,
    hasPassword: Boolean(row.password_hash),
  };
}

export function normalizeOperatorEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validOperatorEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

async function loadRecord(email: string): Promise<OperatorRecord | null> {
  const { data, error } = await adminDb()
    .from("admin_users")
    .select("email,name,password_hash,disabled_at,created_at")
    .eq("email", normalizeOperatorEmail(email))
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as OperatorRecord | null) ?? null;
}

/** True only when the email has a hash and the password matches it. */
export async function passwordMatches(
  email: string,
  password: string,
): Promise<boolean> {
  const row = await loadRecord(email);
  if (!row?.password_hash || row.disabled_at) return false;
  return bcrypt.compare(password, row.password_hash);
}

export async function listOperators(): Promise<Operator[]> {
  const { data, error } = await adminDb()
    .from("admin_users")
    .select("email,name,password_hash,disabled_at,created_at")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as OperatorRecord[]).map(toOperator);
}

export async function countEnabledOperators(): Promise<number> {
  const { count, error } = await adminDb()
    .from("admin_users")
    .select("email", { count: "exact", head: true })
    .not("password_hash", "is", null)
    .is("disabled_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function operatorCanSignIn(email: string): Promise<boolean> {
  const row = await loadRecord(email);
  return Boolean(row?.password_hash) && !row?.disabled_at;
}

export type CreateOperatorResult = "created" | "exists" | "invalid";

export async function createOperator(input: {
  email: string;
  name: string;
  password: string;
}): Promise<CreateOperatorResult> {
  const email = normalizeOperatorEmail(input.email);
  const name = input.name.trim();
  if (!validOperatorEmail(email) || input.password.length < 8 || name.length > 80) {
    return "invalid";
  }
  const passwordHash = await bcrypt.hash(input.password, HASH_ROUNDS);
  const { error } = await adminDb().from("admin_users").insert({
    email,
    name: name || null,
    password_hash: passwordHash,
  });
  if (error?.code === "23505") return "exists";
  if (error) throw new Error(error.message);
  return "created";
}

export async function setOperatorDisabled(
  email: string,
  disabled: boolean,
): Promise<void> {
  const { error } = await adminDb()
    .from("admin_users")
    .update({ disabled_at: disabled ? new Date().toISOString() : null })
    .eq("email", normalizeOperatorEmail(email));
  if (error) throw new Error(error.message);
}
