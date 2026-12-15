"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { assertAdmin } from "@/lib/auth";
import { getUser } from "@/lib/db/users";
import { adminDb, hasServiceKey } from "@/lib/supabase/admin";

const PERIODS = ["monthly", "yearly"] as const;

/**
 * An operator grant. The only premium write on this page, and it goes through
 * grant_premium so the dates follow the same rules as a payment.
 */
export async function grantPremium(formData: FormData): Promise<void> {
  const gate = await assertAdmin();
  const id = String(formData.get("user_id") ?? "").trim();
  const period = String(formData.get("period") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 160);
  const back = (code: string): never => {
    redirect(grantReturn(String(formData.get("next") ?? ""), id, code));
  };

  if (!gate.ok || !hasServiceKey()) redirect("/sign-in?next=/admin/users");
  if (!id || !PERIODS.includes(period as (typeof PERIODS)[number])) return back("invalid");

  const user = await getUser(id);
  if (!user) return back("missing");
  if (user.is_anonymous) return back("anonymous");

  const reference = `admin_grant:${gate.email}:${reason || "granted"}`.slice(0, 240);
  const { error } = await adminDb().rpc("grant_premium", {
    p_user_id: id,
    p_plan: period,
    p_payment_reference: reference,
    p_source: "admin_grant",
  });

  if (error) {
    console.error("grant_premium failed", { id, period, detail: error.message });
    return back("failed");
  }

  revalidatePath(`/admin/users/${id}`);
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  back("ok");
}

/**
 * Quick grant stays on the users list. The full-profile form sends no `next`
 * and returns to the record. Only an in-app users path is accepted.
 */
function grantReturn(next: string, id: string, code: string): string {
  const fallback = `/admin/users/${id}?grant=${code}`;
  if (
    !next.startsWith("/admin/users") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    next.includes("://")
  ) {
    return fallback;
  }

  const qIndex = next.indexOf("?");
  const path = qIndex === -1 ? next : next.slice(0, qIndex);
  if (path !== "/admin/users") return fallback;

  const params = new URLSearchParams(qIndex === -1 ? "" : next.slice(qIndex + 1));
  params.set("grant", code);
  if (path === "/admin/users") params.set("user", id);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}
