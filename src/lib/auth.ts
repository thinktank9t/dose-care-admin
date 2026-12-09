import "server-only";

import { redirect } from "next/navigation";

import { operatorCanSignIn } from "@/lib/operators";
import { readOperatorCookie } from "@/lib/session";

/**
 * An operator is a row in `public.admin_users` with a password hash.
 * The session cookie is sealed by this app. Supabase Auth is not consulted,
 * and `ADMIN_EMAILS` is not the gate.
 */
export async function getSessionUser(): Promise<{ email: string } | null> {
  const session = await readOperatorCookie();
  if (!session) return null;
  return { email: session.email };
}

export type AdminGate =
  | { ok: true; email: string }
  | { ok: false; reason: "forbidden"; email: string | null };

/**
 * The gate every admin route opens with.
 *
 * No cookie → sign-in. A cookie whose operator was turned off or removed
 * → the forbidden card, so they can sign out instead of looping.
 */
export async function requireAdmin(nextPath: string): Promise<AdminGate> {
  const session = await getSessionUser();
  if (!session) {
    redirect(`/sign-in?next=${encodeURIComponent(nextPath)}`);
  }

  if (!(await operatorCanSignIn(session.email))) {
    return { ok: false, reason: "forbidden", email: session.email };
  }

  return { ok: true, email: session.email };
}

/** For server actions, where rendering a card is not an option. */
export async function assertAdmin(): Promise<
  { ok: true; email: string } | { ok: false }
> {
  const session = await getSessionUser();
  if (!session || !(await operatorCanSignIn(session.email))) return { ok: false };
  return { ok: true, email: session.email };
}
