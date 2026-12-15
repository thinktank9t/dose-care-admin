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
    redirect(`/admin/users/${id}?grant=${code}`);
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
