"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { assertAdmin } from "@/lib/auth";
import {
  countEnabledOperators,
  createOperator,
  normalizeOperatorEmail,
  setOperatorDisabled,
} from "@/lib/operators";
import { hasServiceKey } from "@/lib/supabase/admin";

const PAGE = "/admin/operators";

function back(query: string): never {
  redirect(query ? `${PAGE}?${query}` : PAGE);
}

export async function addOperator(formData: FormData): Promise<void> {
  const gate = await assertAdmin();
  if (!gate.ok || !hasServiceKey()) redirect("/sign-in?next=/admin/operators");

  try {
    const result = await createOperator({
      email: String(formData.get("email") ?? ""),
      name: String(formData.get("name") ?? ""),
      password: String(formData.get("password") ?? ""),
    });
    revalidatePath(PAGE);
    if (result === "created") back("added=1");
    if (result === "exists") back("error=exists");
    back("error=invalid");
  } catch {
    back("error=failed");
  }
}

export async function toggleOperator(formData: FormData): Promise<void> {
  const gate = await assertAdmin();
  if (!gate.ok || !hasServiceKey()) redirect("/sign-in?next=/admin/operators");

  const email = normalizeOperatorEmail(String(formData.get("email") ?? ""));
  const turnOff = String(formData.get("disabled") ?? "") === "1";
  if (!email) back("error=invalid");

  if (turnOff) {
    const enabled = await countEnabledOperators();
    if (enabled <= 1) back("error=last");
  }

  try {
    await setOperatorDisabled(email, turnOff);
    revalidatePath(PAGE);
    back("");
  } catch {
    back("error=failed");
  }
}
