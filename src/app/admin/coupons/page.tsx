import type { Metadata } from "next";

import { createCoupon, retireCoupon } from "@/app/admin/coupons/actions";
import { CouponPeople } from "@/app/admin/coupons/CouponPeople";
import { Forbidden, MissingServiceKey } from "@/components/Forbidden";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { Empty, Identity, TableCard, Td, Th, Tr } from "@/components/Table";
import { requireAdmin } from "@/lib/auth";
import { listCoupons, listRedemptions } from "@/lib/db/coupons";
import { formatBdt, formatDateTime } from "@/lib/format";
import { hasServiceKey } from "@/lib/supabase/admin";
import { strParam } from "@/lib/url";

export const metadata: Metadata = {
  title: "Coupons — Dose Care Admin",
};

const ERRORS: Record<string, string> = {
  invalid: "Check the discount, the limits, and the plan.",
  code: "A code is 3–32 letters, digits, _ or -. Leave it empty only for an automatic offer for everyone.",
  users: "Choose at least one person. Search by name or email and select them.",
  duplicate: "That code is already in use.",
  failed: "Could not save the coupon. Try again.",
};

export default async function CouponsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const gate = await requireAdmin("/admin/coupons");
  if (!gate.ok) return <Forbidden email={gate.email} />;
  if (!hasServiceKey()) return <MissingServiceKey />;

  const params = await searchParams;
  const error = ERRORS[strParam(params.error)] ?? "";
  const created = strParam(params.created) === "1";
  const [coupons, redemptions] = await Promise.all([listCoupons(), listRedemptions()]);

  return (
    <div className="container-wide py-8">
      <PageHeader
        title="Coupons"
        subtitle="A lower price for everyone, a code anyone can use, or a code for specific people. 100% off activates Premium with no bKash payment. The plan price itself stays where it is."
      />

      {created ? (
        <p className="mt-6 text-small text-accent-ink" role="status">
          Coupon saved. It applies the next time someone opens Get Premium.
        </p>
      ) : null}
      {error ? (
        <p className="mt-6 text-small text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
        <TableCard
          minWidth={0}
          flush
          empty={coupons.length === 0 ? <Empty>No coupons yet. Add one below.</Empty> : undefined}
        >
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Discount</Th>
              <Th>Plan</Th>
              <Th>Who</Th>
              <Th>Uses</Th>
              <Th>Status</Th>
              <Th align="right">Retire</Th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((coupon) => (
              <Tr key={coupon.id}>
                <Td className="font-mono text-[13px]">
                  {coupon.code ?? "Automatic"}
                </Td>
                <Td>
                  {coupon.discount_kind === "percent"
                    ? `${coupon.discount_value}%`
                    : formatBdt(Number(coupon.discount_value))}
                </Td>
                <Td className="capitalize">{coupon.plan_period ?? "Both"}</Td>
                <Td>{coupon.audience === "everyone" ? "Everyone" : "Selected"}</Td>
                <Td>
                  {coupon.per_user_limit} each
                  {coupon.max_redemptions ? `, ${coupon.max_redemptions} total` : ""}
                </Td>
                <Td>
                  <StatusPill status={coupon.is_active ? "active" : "none"} />
                </Td>
                <Td align="right">
                  {coupon.is_active ? (
                    <form action={retireCoupon}>
                      <input type="hidden" name="id" value={coupon.id} />
                      <button type="submit" className="btn btn-secondary btn-sm">
                        Turn off
                      </button>
                    </form>
                  ) : (
                    <span className="text-small text-ink-3">Off</span>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableCard>

        <div>
          <h2 className="font-heading text-[19px] text-ink">Recent redemptions</h2>
          <div className="mt-4">
            <TableCard
              minWidth={0}
              flush
              empty={
                redemptions.length === 0 ? <Empty>No one has used a coupon yet.</Empty> : undefined
              }
            >
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>User</Th>
                  <Th>Plan</Th>
                  <Th>Due</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {redemptions.map((row) => (
                  <Tr key={row.id}>
                    <Td>{formatDateTime(row.redeemed_at ?? row.created_at)}</Td>
                    <Td>
                      <Identity
                        primary={row.user_name || row.user_email || "Unnamed"}
                        secondary={row.user_name && row.user_email ? row.user_email : undefined}
                      />
                    </Td>
                    <Td className="capitalize">{row.plan_period}</Td>
                    <Td>{formatBdt(Number(row.amount_due))}</Td>
                    <Td>{row.status}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableCard>
          </div>
        </div>
        </div>

      <form action={createCoupon} className="card min-w-0 space-y-4 p-6 lg:col-span-5">
        <h2 className="font-heading text-[19px] text-ink">Add a coupon</h2>
        <p className="text-small text-ink-2">
          Leave the code empty to discount every signed-in person automatically.
          For selected people, search by name or email and pick who can use it.
        </p>
        <div>
          <label htmlFor="coupon-code" className="label-micro block">
            Code
          </label>
          <input id="coupon-code" name="code" className="field mt-2 lowercase" autoComplete="off" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="coupon-kind" className="label-micro block">
              Kind
            </label>
            <select id="coupon-kind" name="discount_kind" className="field mt-2" defaultValue="percent">
              <option value="percent">Percent</option>
              <option value="fixed">Fixed taka</option>
            </select>
          </div>
          <div>
            <label htmlFor="coupon-value" className="label-micro block">
              Value
            </label>
            <input
              id="coupon-value"
              name="discount_value"
              type="number"
              min="1"
              required
              className="field mt-2"
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="coupon-period" className="label-micro block">
              Plan
            </label>
            <select id="coupon-period" name="plan_period" className="field mt-2" defaultValue="">
              <option value="">Monthly and yearly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <CouponPeople />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="coupon-per-user" className="label-micro block">
              Uses per person
            </label>
            <input
              id="coupon-per-user"
              name="per_user_limit"
              type="number"
              min="1"
              defaultValue="1"
              required
              className="field mt-2"
            />
          </div>
          <div>
            <label htmlFor="coupon-max" className="label-micro block">
              Total uses
            </label>
            <input id="coupon-max" name="max_redemptions" type="number" min="1" className="field mt-2" />
          </div>
        </div>
        <div>
          <label htmlFor="coupon-ends" className="label-micro block">
            Ends
          </label>
          <input id="coupon-ends" name="ends_at" type="datetime-local" className="field mt-2" />
        </div>
        <button type="submit" className="btn btn-primary">
          Save coupon
        </button>
      </form>
      </div>
    </div>
  );
}
