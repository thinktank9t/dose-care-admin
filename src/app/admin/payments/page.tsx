import Link from "next/link";
import type { Metadata } from "next";

import { RecordTransactionForm } from "@/app/admin/payments/RecordTransactionForm";
import { FilterPill, Pagination, SearchForm } from "@/components/Filters";
import { Forbidden, MissingServiceKey } from "@/components/Forbidden";
import { KpiGrid, type Kpi } from "@/components/Kpi";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { Empty, Identity, Td, Th, Tr } from "@/components/Table";
import { requireAdmin } from "@/lib/auth";
import {
  PAYMENTS_PAGE_SIZE,
  PAYMENT_FILTERS,
  countPendingPayments,
  listPendingPayments,
  type PaymentFilter,
  type PendingPayment,
} from "@/lib/db/payments";
import { listPlans } from "@/lib/db/plans";
import { hasServiceKey } from "@/lib/supabase/admin";
import { formatBdt, formatCount, formatDateTime } from "@/lib/format";
import { href, intParam, oneOf, strParam } from "@/lib/url";

export const metadata: Metadata = {
  // See the note on the overview: `robots` comes from the root layout.
  title: "Payments — Dose Care Admin",
};

const FILTER_LABELS: Record<PaymentFilter, string> = {
  pending: "Pending",
  resolved: "Resolved",
  all: "All",
};

const BASE = "/admin/payments";

// Unlike the users table, the default here is *not* "all". This page is a
// work queue — every pending payment is a person who has sent money and is
// waiting — so it opens on the subset that still needs someone, per admin §5.
const DEFAULTS = { status: "pending", dir: "desc" };

export default async function PaymentsPage({
  searchParams,
}: PageProps<"/admin/payments">) {
  const gate = await requireAdmin("/admin/payments");
  if (!gate.ok) return <Forbidden email={gate.email} />;
  if (!hasServiceKey()) return <MissingServiceKey />;

  const params = await searchParams;

  const filter = oneOf<PaymentFilter>(params.status, PAYMENT_FILTERS, "pending");
  const dir = oneOf(params.dir, ["asc", "desc"] as const, "desc");
  const page = intParam(params.page, 1);
  const q = strParam(params.q);
  // Set by the "Record it" link on an unmatched row, so the id an operator
  // must not retype arrives in the form already filled in.
  const prefillTrx = strParam(params.record);
  // The trigger requires transactions.amount = pending_claims.amount exactly,
  // so the claim's own figure is carried across rather than retyped.
  const prefillAmount = strParam(params.amount);

  const [counts, result, plans] = await Promise.all([
    countPendingPayments(),
    listPendingPayments({ filter, dir, page, q }),
    // resolve_pending_claim() approves a claim only when the paid amount is
    // an active plan price, so the form needs the prices to warn before an
    // operator records a row the trigger will reject as NOT_A_PLAN_PRICE.
    listPlans(),
  ]);

  const planAmounts = plans
    .filter((plan) => plan.is_active && plan.amount !== null)
    .map((plan) => Number(plan.amount));

  const carry = { status: filter, dir, q };
  const linkTo = (next: Record<string, string | number | undefined | null>) =>
    href(BASE, next, DEFAULTS);

  // How many rows on this page quote a transaction id that never arrived.
  // This is the number that decides whether the queue is a morning's work or
  // a problem.
  const unmatched = result.rows.filter(
    (r) => r.transaction === null && r.claim.resolved_at === null,
  ).length;

  const tiles: Kpi[] = [
    {
      key: "pending",
      label: "Pending",
      value: formatCount(counts.pending),
      href: linkTo({ status: "pending" }),
      tone: "warn",
    },
    {
      key: "unmatched",
      label: "No match",
      value: formatCount(unmatched),
      tone: "danger",
    },
    {
      key: "resolved",
      label: "Resolved",
      value: formatCount(counts.resolved),
      href: linkTo({ status: "resolved" }),
      tone: "success",
    },
    {
      key: "total",
      label: "All time",
      value: formatCount(counts.all),
      href: linkTo({ status: "all" }),
      tone: "accent",
    },
  ];

  return (
    <div className="container-wide py-8">
      <PageHeader
        title="Payments"
        subtitle="Reconcile bKash claims on the left, or record a missing statement entry side-by-side."
      />

      <KpiGrid heading="Payment totals" id="payment-kpis" tiles={tiles} />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-7">
      <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg-alt/50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PAYMENT_FILTERS.map((f) => (
            <FilterPill
              key={f}
              href={linkTo({ ...carry, status: f, page: 1 })}
              active={f === filter}
            >
              {FILTER_LABELS[f]}
            </FilterPill>
          ))}
        </div>
        <SearchForm
          action={BASE}
          defaultValue={q}
          placeholder="Transaction id"
          hidden={{
            status: filter === DEFAULTS.status ? undefined : filter,
            dir: dir === DEFAULTS.dir ? undefined : dir,
          }}
        />
      </div>
      {result.rows.length === 0 ? (
        <Empty>
          {q
            ? `No payment quotes a transaction id matching “${q}”.`
            : filter === "pending"
              ? "Nothing is pending. The queue is clear."
              : "No payment in this group."}
        </Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-[14px]">
            <thead>
              <tr>
                <Th>Payer and TrxID</Th>
                <Th>Claimed</Th>
                <Th>Match</Th>
                <Th align="right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <PaymentRow
                  key={row.claim.id}
                  row={row}
                  recordHref={`${linkTo({
                    ...carry,
                    page,
                    record: row.claim.trx_id,
                    amount: row.claim.amount ?? undefined,
                  })}#record-transaction`}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="border-t border-line px-4 py-2">
        <Pagination
          page={page}
          pageSize={PAYMENTS_PAGE_SIZE}
          total={result.total}
          hrefFor={(p) => linkTo({ ...carry, page: p })}
        />
      </div>
      </div>
      </div>

      <div className="min-w-0 lg:col-span-5">
      <RecordTransactionForm
        defaultTrxId={prefillTrx || undefined}
        defaultAmount={prefillAmount || undefined}
        planAmounts={planAmounts}
      />
      </div>
      </div>
    </div>
  );
}

function PaymentRow({
  row,
  recordHref,
}: {
  row: PendingPayment;
  recordHref: string;
}) {
  const { claim, user, transaction } = row;

  // The two amounts are compared, not just displayed: a claim for more than
  // the money that arrived is the quiet failure this page exists to catch.
  const claimed = claim.amount === null ? null : Number(claim.amount);
  const paid = transaction?.amount == null ? null : Number(transaction.amount);
  const mismatch = claimed !== null && paid !== null && claimed !== paid;

  return (
    <Tr
      data-testid="payment-row"
      data-claim={claim.id}
      data-trx={claim.trx_id}
      data-matched={transaction ? "yes" : "no"}
    >
      <Td>
        <Identity
          primary={user?.name ?? "User not found"}
          secondary={
            <Link href={recordHref} className="font-mono tracking-wider text-accent" data-testid="record-link">
              {claim.trx_id}
            </Link>
          }
          tertiary={formatDateTime(claim.created_at)}
        />
      </Td>

      <Td>
        <span className="text-ink">{formatBdt(claimed)}</span>
      </Td>

      <Td>
        <div className="flex flex-col items-start gap-1">
          {transaction ? (
            <span className={`pill ${mismatch ? "bg-warn-soft text-warn" : "bg-success-soft text-success-ink"}`}>
              {mismatch ? "Differs" : formatBdt(paid)}
            </span>
          ) : (
            <span className="pill bg-danger-soft text-danger">No SMS</span>
          )}
          <StatusPill status={claim.status} />
        </div>
      </Td>

      <Td align="right">
        <Link href={`/admin/payments/${claim.id}`} className="btn btn-secondary btn-sm">
          Open
        </Link>
      </Td>
    </Tr>
  );
}
