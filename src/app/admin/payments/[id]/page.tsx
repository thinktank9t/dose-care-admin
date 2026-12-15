import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { RecordTransactionForm } from "@/app/admin/payments/RecordTransactionForm";
import { Forbidden, MissingServiceKey } from "@/components/Forbidden";
import { StatusPill } from "@/components/StatusPill";
import { ArrowLeftIcon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import { getPendingPayment, type PriorClaim } from "@/lib/db/payments";
import { listPlans } from "@/lib/db/plans";
import { premiumState } from "@/lib/db/types";
import { formatDuration } from "@/lib/duration";
import { hasServiceKey } from "@/lib/supabase/admin";
import { formatBdt, formatDate, formatDateTime, plural } from "@/lib/format";

export const metadata: Metadata = {
  title: "Payment — Dose Care Admin",
};

export default async function PaymentDetailPage({
  params,
}: PageProps<"/admin/payments/[id]">) {
  const gate = await requireAdmin("/admin/payments");
  if (!gate.ok) return <Forbidden email={gate.email} />;
  if (!hasServiceKey()) return <MissingServiceKey />;

  const { id } = await params;
  const found = await getPendingPayment(id);
  if (!found) notFound();

  const { payment, prior } = found;
  const { claim, user, transaction } = payment;
  const plans = await listPlans();
  const claimed = claim.amount === null ? null : Number(claim.amount);
  const paid = transaction?.amount == null ? null : Number(transaction.amount);
  const mismatch = claimed !== null && paid !== null && claimed !== paid;
  const pending = claim.resolved_at === null;
  const matchedPlan = plans.find(
    (plan) => claimed !== null && Number(plan.amount) === claimed && plan.is_active,
  );
  const planAmounts = plans
    .filter((plan) => plan.is_active && plan.amount != null)
    .map((plan) => Number(plan.amount));

  return (
    <div className="container-wide py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/payments" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-accent">
          <ArrowLeftIcon size={16} />
          All payments
        </Link>
        <span className="text-small text-ink-2 tabular-nums">
          Submitted {formatDateTime(claim.created_at)}
        </span>
      </div>

      <section className="card mt-6 flex flex-wrap items-center justify-between gap-6 p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px]">
              TrxID <span className="font-mono">{claim.trx_id}</span>
            </h1>
            <StatusPill status={claim.status} />
            {!transaction && pending ? (
              <span className="pill bg-danger-soft text-danger">No payment found</span>
            ) : null}
          </div>
          <p className="mt-2 text-small text-ink-2">
            Compare the claim against the bKash statement before treating it as paid.
          </p>
        </div>
        <div className="flex items-end gap-8">
          <div className="text-right">
            <p className="label-micro">Claimed</p>
            <p className="font-heading text-[22px] text-ink">{formatBdt(claimed)}</p>
          </div>
          <div className="text-right">
            <p className="label-micro">Plan</p>
            <p className="font-heading text-[16px] capitalize text-ink">
              {matchedPlan
                ? `${matchedPlan.period} (${formatDuration(matchedPlan.duration)})`
                : "No active plan at this price"}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <article className="card overflow-hidden">
            <header className="flex items-center justify-between border-b border-line bg-bg-alt/60 px-5 py-3">
              <h2 className="label-micro">Claim vs bKash statement</h2>
              <span className={`text-[12px] font-medium ${transaction && !mismatch ? "text-success-ink" : "text-danger"}`}>
                {transaction ? (mismatch ? "Amounts differ" : "Matched") : "Unmatched"}
              </span>
            </header>
            <div className="grid sm:grid-cols-2 sm:divide-x sm:divide-line">
              <div className="space-y-2 p-5">
                <p className="label-micro">User claimed</p>
                <Row label="TrxID" value={claim.trx_id} mono />
                <Row label="Amount" value={formatBdt(claimed)} />
                <Row label="Note" value={claim.reason ?? "—"} />
              </div>
              <div className={`space-y-2 p-5 ${transaction ? "" : "bg-danger-soft/40"}`}>
                <p className="label-micro">bKash received</p>
                {transaction ? (
                  <>
                    <Row label="Amount" value={formatBdt(paid)} />
                    <Row label="Sender" value={transaction.sender ?? "—"} mono />
                    <Row
                      label="Paid at"
                      value={formatDateTime(transaction.occurred_at ?? transaction.received_at)}
                    />
                  </>
                ) : (
                  <p className="text-small text-danger">
                    No SMS recorded. Check the bKash statement
                    {claimed !== null ? ` for ${formatBdt(claimed)}` : ""} and record it below if it is there.
                  </p>
                )}
              </div>
            </div>
            {pending && !transaction ? (
              <div className="border-t border-line p-5">
                <RecordTransactionForm
                  embedded
                  defaultTrxId={claim.trx_id}
                  defaultAmount={claimed === null ? undefined : String(claimed)}
                  planAmounts={planAmounts}
                />
              </div>
            ) : null}
          </article>

          <article className="card overflow-hidden">
            <header className="flex items-center justify-between border-b border-line bg-bg-alt/60 px-5 py-3">
              <h2 className="label-micro">Payer account</h2>
              {user ? (
                <Link href={`/admin/users/${user.id}`} className="text-[12px] font-medium text-accent hover:underline">
                  Open user profile
                </Link>
              ) : null}
            </header>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Name" value={user?.name ?? "User not found"} />
              <Field label="Email" value={user?.email ?? (user?.is_anonymous ? "Anonymous account" : "—")} />
              <div>
                <p className="label-micro">Current tier</p>
                <div className="mt-1">
                  {user ? <StatusPill status={premiumState(user)} /> : <span className="text-ink-3">—</span>}
                </div>
              </div>
              <Field label="Other claims" value={priorSummary(prior)} />
            </div>
          </article>
        </div>

        <section className="card space-y-3 p-6 lg:col-span-5">
          <h2 className="font-heading text-[18px] text-ink">Decision</h2>
          <p className="text-small text-ink-2">{decisionCopy(pending, Boolean(transaction), mismatch, user?.name)}</p>
          {!pending && claim.resolved_at ? (
            <p className="text-small text-ink-2">Resolved {formatDateTime(claim.resolved_at)}.</p>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 text-small">
      <span className="text-ink-2">{label}</span>
      <span className={mono ? "font-mono text-ink" : "text-ink"}>{value}</span>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="label-micro">{label}</p>
      <p className="mt-1 break-all text-small text-ink">{value}</p>
    </div>
  );
}

function priorSummary(prior: PriorClaim[]): string {
  if (prior.length === 0) return "None";
  const open = prior.filter((row) => row.resolved_at === null).length;
  const latest = formatDate(prior[0]?.created_at);
  if (open > 0) return `${plural(open, "other still pending", "others still pending")} (${latest})`;
  return `${plural(prior.length, "earlier claim", "earlier claims")} (${latest})`;
}

function decisionCopy(
  pending: boolean,
  hasPayment: boolean,
  mismatch: boolean,
  name: string | null | undefined,
): string {
  const who = name ?? "this person";
  if (!pending) return `This claim for ${who} is already settled. The status above is the recorded outcome.`;
  if (!hasPayment) return `No bKash message matches this id yet. Record it only if the statement shows the same transaction.`;
  if (mismatch) return `The claimed amount and the bKash amount are different. Do not treat them as the same payment.`;
  return `The claim and the bKash message agree for ${who}. Premium is granted when that amount is an active plan price.`;
}
