"use server";
// Server actions for /staff/id-cards (S23). The service checks staff.manage and the school's ID
// cards switch. Refusals come back as ?error= on the page.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { printStaffCards, reportStaffCardLost } from "./staff-cards";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function attempt(work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) redirect(`/staff/id-cards?${new URLSearchParams({ error: error.message })}`);
    throw error;
  }
}

// "Print" (one staff member) or "Print all": logs the print and opens the print sheet.
export async function printStaffCardsAction(form: FormData) {
  const actor = await requireActor();
  const one = text(form, "staff");
  await attempt(() => printStaffCards(actor, one ? [one] : null));
  revalidatePath("/staff/id-cards");
  redirect(`/print/staff-cards${one ? `?staff=${one}` : ""}`);
}

export async function reportStaffLostAction(form: FormData) {
  const actor = await requireActor();
  await attempt(() => reportStaffCardLost(actor, text(form, "staff")));
  revalidatePath("/staff/id-cards");
  redirect("/staff/id-cards?lost=1");
}
