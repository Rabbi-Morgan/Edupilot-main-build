"use server";
// Server actions for /pupils/id-cards. Each gets the person with requireActor(); the service
// checks pupils.edit and the school's ID cards switch. Refusals come back as ?error= on the page.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { printCards, reportCardLost, saveCardDesign } from "./service";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

function back(arm: string, extra: Record<string, string>) {
  const query = new URLSearchParams({ ...(arm ? { arm } : {}), ...extra });
  return `/pupils/id-cards?${query}`;
}

async function attempt(arm: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) redirect(back(arm, { error: error.message }));
    throw error;
  }
}

export async function saveDesignAction(form: FormData) {
  const actor = await requireActor();
  const arm = text(form, "arm");
  await attempt(arm, () => saveCardDesign(actor, text(form, "design")));
  revalidatePath("/pupils/id-cards");
  redirect(back(arm, { saved: "1" }));
}

// "Print" (one pupil) or "Print class": logs the print and opens the print sheet.
export async function printCardsAction(form: FormData) {
  const actor = await requireActor();
  const arm = text(form, "arm");
  const pupil = text(form, "pupil");
  await attempt(arm, async () => {
    await printCards(actor, pupil ? { pupilIds: [pupil] } : { armId: arm });
  });
  revalidatePath("/pupils/id-cards");
  redirect(`/print/id-cards?${new URLSearchParams(pupil ? { pupil, arm } : { arm })}`);
}

export async function reportLostAction(form: FormData) {
  const actor = await requireActor();
  const arm = text(form, "arm");
  await attempt(arm, () => reportCardLost(actor, text(form, "pupil")));
  revalidatePath("/pupils/id-cards");
  redirect(back(arm, { lost: "1" }));
}
