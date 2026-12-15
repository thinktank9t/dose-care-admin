import type { Metadata } from "next";

import { addOperator, toggleOperator } from "@/app/admin/operators/actions";
import { Forbidden, MissingServiceKey } from "@/components/Forbidden";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { Empty, TableCard, Td, Th, Tr } from "@/components/Table";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { listOperators } from "@/lib/operators";
import { hasServiceKey } from "@/lib/supabase/admin";
import { strParam } from "@/lib/url";

export const metadata: Metadata = {
  title: "Operators — Dose Care Admin",
};

const ERRORS: Record<string, string> = {
  exists: "That email is already an operator.",
  invalid: "Enter a valid email and a password of at least 8 characters.",
  last: "The last operator who can sign in stays on.",
  failed: "Could not save that change. Try again.",
};

export default async function OperatorsPage({
  searchParams,
}: PageProps<"/admin/operators">) {
  const gate = await requireAdmin("/admin/operators");
  if (!gate.ok) return <Forbidden email={gate.email} />;
  if (!hasServiceKey()) return <MissingServiceKey />;

  const params = await searchParams;
  const error = ERRORS[strParam(params.error)] ?? "";
  const added = strParam(params.added) === "1";
  const operators = await listOperators();

  return (
    <div className="container-wide py-8">
      <PageHeader
        title="Operators"
        subtitle="People who can sign in here. An operator is not an app account, and adding one does not create a patient."
      />

      {added ? (
        <p className="mt-6 text-small text-accent-ink" role="status">
          Operator added. They can sign in with the email and password you set.
        </p>
      ) : null}
      {error ? (
        <p className="mt-6 text-small text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
        <TableCard
          minWidth={0}
          flush
          empty={
            operators.length === 0 ? (
              <Empty>No operators yet. Add the first one below.</Empty>
            ) : undefined
          }
        >
          <thead>
            <tr>
              <Th>Email</Th>
              <Th>Name</Th>
              <Th>Added</Th>
              <Th>Status</Th>
              <Th align="right">Access</Th>
            </tr>
          </thead>
          <tbody>
            {operators.map((operator) => {
              const on = operator.hasPassword && !operator.disabledAt;
              return (
                <Tr key={operator.email}>
                  <Td className="font-medium">{operator.email}</Td>
                  <Td>{operator.name || "—"}</Td>
                  <Td>{formatDate(operator.createdAt)}</Td>
                  <Td>
                    <StatusPill status={on ? "enabled" : "off"} />
                  </Td>
                  <Td align="right">
                    {operator.hasPassword ? (
                      <form action={toggleOperator}>
                        <input type="hidden" name="email" value={operator.email} />
                        <input type="hidden" name="disabled" value={on ? "1" : "0"} />
                        <button type="submit" className="btn btn-secondary btn-sm">
                          {on ? "Turn off" : "Turn on"}
                        </button>
                      </form>
                    ) : (
                      <span className="text-small text-ink-3">No password</span>
                    )}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </TableCard>
        </div>

      <form action={addOperator} className="card min-w-0 space-y-3 p-6 lg:col-span-5">
        <h2 className="text-[20px]">Add an operator</h2>
        <div>
          <label htmlFor="operator-email" className="label-micro block">
            Email
          </label>
          <input
            id="operator-email"
            name="email"
            type="email"
            required
            autoComplete="off"
            className="field mt-2"
          />
        </div>
        <div>
          <label htmlFor="operator-name" className="label-micro block">
            Name
          </label>
          <input id="operator-name" name="name" type="text" maxLength={80} className="field mt-2" />
        </div>
        <div>
          <label htmlFor="operator-password" className="label-micro block">
            Password
          </label>
          <input
            id="operator-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className="field mt-2"
          />
        </div>
        <button type="submit" className="btn btn-primary">
          Add operator
        </button>
      </form>
      </div>
    </div>
  );
}
