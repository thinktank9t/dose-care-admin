"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { assertAdmin } from "@/lib/auth";
import { adminDb, hasServiceKey } from "@/lib/supabase/admin";

const PAGE = "/admin/coupons";

const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CouponUserHit = {
  id: string;
  name: string | null;
  email: string | null;
  is_anonymous: boolean;
};

function back(query: string): never {
  redirect(query ? `${PAGE}?${query}` : PAGE);
}

/** Name, email, or exact id. Used by the selected-people picker. */
export async function searchCouponUsers(query: string): Promise<CouponUserHit[]> {
  const gate = await assertAdmin();
  if (!gate.ok || !hasServiceKey()) return [];

  const needle = query.replace(/[%,()]/g, "").trim();
  if (needle.length < 2) return [];

  const clauses = [`name.ilike.%${needle}%`, `email.ilike.%${needle}%`];
  if (USER_ID.test(needle)) clauses.push(`id.eq.${needle}`);

  const { data, error } = await adminDb()
    .from("users")
    .select("id,name,email,is_anonymous")
    .or(clauses.join(","))
    .order("name", { ascending: true, nullsFirst: false })
    .limit(8);

  if (error) {
    console.error("searchCouponUsers failed", error.message);
    return [];
  }
  return (data ?? []) as CouponUserHit[];
}

export async function createCoupon(formData: FormData): Promise<void> {
  const gate = await assertAdmin();
  if (!gate.ok || !hasServiceKey()) redirect("/sign-in?next=/admin/coupons");

  const rawCode = String(formData.get("code") ?? "").trim().toLowerCase();
  const kind = String(formData.get("discount_kind") ?? "");
  const value = Number(String(formData.get("discount_value") ?? "").trim());
  const periodRaw = String(formData.get("plan_period") ?? "").trim();
  const audience = String(formData.get("audience") ?? "");
  const maxRaw = String(formData.get("max_redemptions") ?? "").trim();
  const perUser = Number(String(formData.get("per_user_limit") ?? "1").trim());
  const endsRaw = String(formData.get("ends_at") ?? "").trim();
  const userIds = String(formData.get("user_ids") ?? "")
    .split(/[\s,]+/)
    .map((id) => id.trim())
    .filter((id) => USER_ID.test(id));

  const code = rawCode === "" ? null : rawCode;
  const planPeriod = periodRaw === "monthly" || periodRaw === "yearly" ? periodRaw : null;
  const maxRedemptions = maxRaw === "" ? null : Number(maxRaw);

  if (kind !== "percent" && kind !== "fixed") back("error=invalid");
  if (!Number.isFinite(value) || value <= 0) back("error=invalid");
  if (kind === "percent" && (value < 1 || value > 100 || !Number.isInteger(value))) {
    back("error=invalid");
  }
  if (audience !== "everyone" && audience !== "selected") back("error=invalid");
  if (code === null && audience !== "everyone") back("error=code");
  if (code !== null && !/^[a-z0-9][a-z0-9_-]{2,31}$/.test(code)) back("error=code");
  if (!Number.isInteger(perUser) || perUser < 1) back("error=invalid");
  if (maxRedemptions !== null && (!Number.isInteger(maxRedemptions) || maxRedemptions < 1)) {
    back("error=invalid");
  }
  const people = audience === "selected" ? [...new Set(userIds)] : [];
  if (audience === "selected" && people.length === 0) back("error=users");

  const db = adminDb();
  if (people.length > 0) {
    const { data: found, error: foundError } = await db
      .from("users")
      .select("id")
      .in("id", people);
    if (foundError || (found ?? []).length !== people.length) back("error=users");
  }

  const { data, error } = await db
    .from("coupons")
    .insert({
      code,
      discount_kind: kind,
      discount_value: value,
      plan_period: planPeriod,
      audience,
      max_redemptions: maxRedemptions,
      per_user_limit: perUser,
      ends_at: endsRaw === "" ? null : new Date(endsRaw).toISOString(),
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("createCoupon failed", error?.message);
    back(error?.code === "23505" ? "error=duplicate" : "error=failed");
  }

  if (people.length > 0) {
    const { error: linkError } = await db.from("coupon_users").insert(
      people.map((userId) => ({ coupon_id: data.id, user_id: userId })),
    );
    if (linkError) {
      console.error("coupon users failed", linkError.message);
      back("error=users");
    }
  }

  revalidatePath(PAGE);
  back("created=1");
}

export async function retireCoupon(formData: FormData): Promise<void> {
  const gate = await assertAdmin();
  if (!gate.ok || !hasServiceKey()) redirect("/sign-in?next=/admin/coupons");
  const id = String(formData.get("id") ?? "").trim();
  if (!id) back("error=invalid");

  const { error } = await adminDb().from("coupons").update({ is_active: false }).eq("id", id);
  if (error) {
    console.error("retireCoupon failed", error.message);
    back("error=failed");
  }
  revalidatePath(PAGE);
  back("");
}
