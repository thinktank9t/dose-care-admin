import "server-only";

import { adminDb } from "@/lib/supabase/admin";

export type CouponRow = {
  id: string;
  code: string | null;
  discount_kind: "percent" | "fixed";
  discount_value: number;
  plan_period: string | null;
  audience: "everyone" | "selected";
  max_redemptions: number | null;
  per_user_limit: number;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  created_at: string;
};

export type RedemptionRow = {
  id: string;
  coupon_id: string;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  plan_period: string;
  list_amount: number;
  discount_amount: number;
  amount_due: number;
  trx_id: string | null;
  status: string;
  created_at: string;
  redeemed_at: string | null;
};

const COUPON_COLUMNS =
  "id,code,discount_kind,discount_value,plan_period,audience,max_redemptions,per_user_limit,starts_at,ends_at,is_active,created_at";

export async function listCoupons(): Promise<CouponRow[]> {
  const db = adminDb();
  const { data, error } = await db
    .from("coupons")
    .select(COUPON_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listCoupons: ${error.message}`);
  return (data ?? []) as CouponRow[];
}

export async function listRedemptions(): Promise<RedemptionRow[]> {
  const db = adminDb();
  const { data, error } = await db
    .from("coupon_redemptions")
    .select(
      "id,coupon_id,user_id,plan_period,list_amount,discount_amount,amount_due,trx_id,status,created_at,redeemed_at",
    )
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`listRedemptions: ${error.message}`);
  const rows = (data ?? []) as Omit<RedemptionRow, "user_name" | "user_email">[];
  if (rows.length === 0) return [];

  const ids = [...new Set(rows.map((row) => row.user_id))];
  const { data: people, error: peopleError } = await db
    .from("users")
    .select("id,name,email")
    .in("id", ids);
  if (peopleError) throw new Error(`listRedemptions users: ${peopleError.message}`);

  const byId = new Map(
    ((people ?? []) as { id: string; name: string | null; email: string | null }[]).map(
      (person) => [person.id, person],
    ),
  );

  return rows.map((row) => {
    const person = byId.get(row.user_id);
    return {
      ...row,
      user_name: person?.name ?? null,
      user_email: person?.email ?? null,
    };
  });
}

export async function couponUserIds(couponId: string): Promise<string[]> {
  const db = adminDb();
  const { data, error } = await db
    .from("coupon_users")
    .select("user_id")
    .eq("coupon_id", couponId);
  if (error) throw new Error(`couponUserIds: ${error.message}`);
  return (data ?? []).map((row) => String((row as { user_id: string }).user_id));
}
