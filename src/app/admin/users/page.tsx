import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { grantPremium } from "@/app/admin/users/[id]/actions";
import { UserRow } from "@/app/admin/users/UserRow";
import { FilterPill, Pagination, SearchForm } from "@/components/Filters";
import { Forbidden, MissingServiceKey } from "@/components/Forbidden";
import { KpiGrid, type Kpi } from "@/components/Kpi";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { Td, Th } from "@/components/Table";
import { CheckIcon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import {
  USERS_PAGE_SIZE,
  USER_FILTERS,
  USER_SORTS,
  countUsersByState,
  getUser,
  listUsers,
  type UserFilter,
  type UserSort,
} from "@/lib/db/users";
import { premiumState, type UserRow as UserRecord } from "@/lib/db/types";
import { hasServiceKey } from "@/lib/supabase/admin";
import { formatCount, formatDate, orDash } from "@/lib/format";
import {
  FILTER_LABELS,
  SORT_LABELS,
  USERS_VIEW_DEFAULTS,
  userStateTiles,
  usersHref,
} from "@/lib/user-views";
import { intParam, oneOf, strParam } from "@/lib/url";

export const metadata: Metadata = {
  title: "Users — Dose Care Admin",
};

const PILL_LABELS: Record<UserFilter, string> = {
  ...FILTER_LABELS,
  expiring: "Expiring",
};

const GRANT_COPY: Record<string, string> = {
  ok: "Monthly Premium granted.",
  anonymous: "An anonymous account cannot be granted Premium. They need a Google sign-in first.",
  missing: "That user is no longer there.",
  invalid: "Choose monthly or yearly.",
  failed: "Could not grant Premium. Try again.",
};

function initials(name: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : (parts[0][1] ?? "");
  return `${first}${last}`.toUpperCase();
}

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const gate = await requireAdmin("/admin/users");
  if (!gate.ok) return <Forbidden email={gate.email} />;
  if (!hasServiceKey()) return <MissingServiceKey />;

  const params = await searchParams;

  const filter = oneOf<UserFilter>(params.status, USER_FILTERS, "all");
  const sort = oneOf<UserSort>(params.sort, USER_SORTS, "joined");
  const dir = oneOf(params.dir, ["asc", "desc"] as const, "desc");
  const page = intParam(params.page, 1);
  const q = strParam(params.q);
  const requested = strParam(params.user);
  const grantCode = strParam(params.grant);
  const grant = GRANT_COPY[grantCode] ?? "";

  const [counts, result] = await Promise.all([
    countUsersByState(),
    listUsers({ filter, sort, dir, page, q }),
  ]);

  const carry = { status: filter, sort, dir, q, page };
  const onPage = result.rows.find((row) => row.id === requested) ?? null;
  // A profile's "All users" link names the person even when they are not on
  // this page of the table. The panel still shows them.
  const selected =
    onPage ?? (requested ? await getUser(requested) : null) ?? result.rows[0] ?? null;

  const tiles: Kpi[] = [
    ...userStateTiles(counts),
    {
      key: "lapsed",
      label: "Lapsed",
      value: formatCount(counts.expired),
      hint: "Paid once, now expired",
      href: usersHref({ status: "expired" }),
    },
  ];

  function sortFor(column: UserSort) {
    const active = sort === column;
    const nextDir = active && dir === "desc" ? "asc" : "desc";
    return {
      dir: active ? dir : null,
      href: usersHref({ ...carry, sort: column, dir: nextDir, page: 1 }),
    } as const;
  }

  return (
    <div className="container-wide py-8">
      <PageHeader
        title="Users"
        subtitle="Filter patient accounts on the left and inspect or grant Premium in the quick panel."
      />

      <KpiGrid heading="User totals" id="user-kpis" tiles={tiles} />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-12">
        <section className="card min-w-0 overflow-hidden lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg-alt/50 px-4 py-3">
            <nav className="flex flex-wrap items-center gap-1.5" aria-label="Filter users">
              {USER_FILTERS.map((f) => (
                <FilterPill
                  key={f}
                  href={usersHref({ ...carry, status: f, page: 1, user: undefined })}
                  active={f === filter}
                >
                  {PILL_LABELS[f]}
                </FilterPill>
              ))}
            </nav>
            <SearchForm
              action="/admin/users"
              defaultValue={q}
              placeholder="Name, email or id"
              compact
              hidden={{
                status: filter === USERS_VIEW_DEFAULTS.status ? undefined : filter,
                sort: sort === USERS_VIEW_DEFAULTS.sort ? undefined : sort,
                dir: dir === USERS_VIEW_DEFAULTS.dir ? undefined : dir,
              }}
            />
          </div>

          {result.rows.length === 0 ? (
            <p className="px-4 py-10 text-small text-ink-2">
              {q ? `No user matches “${q}”.` : "No user in this group."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[14px]">
                <thead>
                  <tr>
                    <Th sort={sortFor("name")}>{SORT_LABELS.name}</Th>
                    <Th>Status</Th>
                    <Th align="right" sort={sortFor("joined")}>
                      {SORT_LABELS.joined}
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((u) => {
                    const state = premiumState(u);
                    const active = selected?.id === u.id;
                    const href = usersHref({ ...carry, user: u.id });
                    return (
                      <UserRow
                        key={u.id}
                        href={href}
                        selected={active}
                        userId={u.id}
                        status={state}
                      >
                        <Td>
                          <Link
                            href={href}
                            className={`block truncate font-medium ${active ? "text-accent" : "text-ink"}`}
                          >
                            {u.name ?? "Unnamed"}
                          </Link>
                          <p className="truncate text-small text-ink-2">
                            {u.email ??
                              (u.is_anonymous ? "Anonymous account" : "—")}
                          </p>
                        </Td>
                        <Td>
                          <StatusPill status={state} />
                        </Td>
                        <Td align="right" className="text-ink-2">
                          {formatDate(u.created_at)}
                        </Td>
                      </UserRow>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {result.total > 0 ? (
            <div className="border-t border-line bg-bg-alt/40 px-4 py-2.5">
              <Pagination
                embedded
                page={page}
                pageSize={USERS_PAGE_SIZE}
                total={result.total}
                hrefFor={(p) => usersHref({ ...carry, page: p })}
              />
            </div>
          ) : null}
        </section>

        <UserInspector
          user={selected}
          listHref={selected ? usersHref({ ...carry, user: selected.id }) : "/admin/users"}
          grant={grant}
          grantCode={grantCode}
        />
      </div>
    </div>
  );
}

function UserInspector({
  user,
  listHref,
  grant,
  grantCode,
}: {
  user: UserRecord | null;
  listHref: string;
  grant: string;
  grantCode: string;
}) {
  if (!user) {
    return (
      <aside className="card min-w-0 p-5 text-small text-ink-2 lg:col-span-4">
        Select a user to inspect them.
      </aside>
    );
  }

  const state = premiumState(user);

  return (
    <aside className="card flex min-w-0 flex-col gap-4 p-5 lg:col-span-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft font-heading text-[15px] text-accent-ink">
          {initials(user.name)}
        </div>
        <div className="min-w-0">
          <p className="truncate font-heading text-[16px] text-ink">
            {user.name ?? "Unnamed user"}
          </p>
          <p className="font-mono text-[12px] text-ink-3">{user.id.slice(0, 8)}</p>
        </div>
      </div>

      <dl className="text-[14px]">
        <InspectorRow label="Status">
          <StatusPill status={state} />
        </InspectorRow>
        <InspectorRow label="Timezone">{orDash(user.timezone)}</InspectorRow>
        <InspectorRow label="Last synced">{formatDate(user.last_synced_at)}</InspectorRow>
      </dl>

      {grant ? (
        <p
          className={`text-small ${grantCode === "ok" ? "text-success-ink" : "text-danger"}`}
          role={grantCode === "ok" ? "status" : "alert"}
        >
          {grant}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <Link href={`/admin/users/${user.id}`} className="btn btn-primary w-full">
          Open full profile
        </Link>
        {user.is_anonymous ? (
          <button type="button" className="btn btn-secondary w-full" disabled>
            <CheckIcon size={16} />
            Quick grant Monthly
          </button>
        ) : (
          <form action={grantPremium}>
            <input type="hidden" name="user_id" value={user.id} />
            <input type="hidden" name="period" value="monthly" />
            <input type="hidden" name="reason" value="quick grant" />
            <input type="hidden" name="next" value={listHref} />
            <button type="submit" className="btn btn-secondary w-full">
              <CheckIcon size={16} />
              Quick grant Monthly
            </button>
          </form>
        )}
        {user.is_anonymous ? (
          <p className="text-small text-ink-3">
            An anonymous account needs a Google sign-in before Premium.
          </p>
        ) : null}
      </div>
    </aside>
  );
}

function InspectorRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/70 py-2 last:border-b-0">
      <dt className="label-micro">{label}</dt>
      <dd className="text-right text-ink">{children}</dd>
    </div>
  );
}
