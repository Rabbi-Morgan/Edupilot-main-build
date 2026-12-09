"use server";
// Server actions for report cards. Each finds the signed-in person and hands over to a
// service, which checks the permission itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { saveReportSettings } from "./layouts";

export type ReportsFormState = { error?: string };

// The form sends one "subject" field per subject, then "group.<id>" and (when ticked)
// "gradeOnly.<id>".
export async function saveReportSettingsAction(_prev: ReportsFormState, form: FormData): Promise<ReportsFormState> {
  const actor = await requireActor();
  const level = String(form.get("level") ?? "");
  const subjects = form.getAll("subject").map(String).map((id) => ({
    id,
    group: String(form.get(`group.${id}`) ?? ""),
    gradeOnly: form.get(`gradeOnly.${id}`) === "on",
  }));
  try {
    await saveReportSettings(actor, level, { layout: String(form.get("layout") ?? ""), subjects });
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/results", "layout");
  redirect(`/results/schemes/${level}?saved=report`);
}
