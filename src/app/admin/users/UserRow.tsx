"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The row selects the person in the inspector. The name is a real link, so
 * open-in-new-tab still works; clicks on the rest of the row go to the same
 * place.
 */
export function UserRow({
  href,
  selected,
  userId,
  status,
  children,
}: {
  href: string;
  selected: boolean;
  userId: string;
  status: string;
  children: ReactNode;
}) {
  const router = useRouter();

  return (
    <tr
      data-testid="user-row"
      data-user={userId}
      data-plan-status={status}
      aria-selected={selected}
      className={`cursor-pointer border-b border-line align-top last:border-b-0 ${
        selected ? "bg-bg-alt/80" : "hover:bg-bg-alt/40"
      }`}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a")) return;
        router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
