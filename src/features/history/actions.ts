"use server";
// Server actions for the past results import (S17). Each finds the signed-in person; the
// service checks the permission (data.import).
import { revalidatePath } from "next/cache";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { MAX_HISTORY_BYTES } from "./rules";
import { checkHistoryImport, runHistoryImport, undoHistoryImport } from "./service";

export type HistoryImportState = {
  error?: string;
  fileName?: string;
  csv?: string;
  check?: Awaited<ReturnType<typeof checkHistoryImport>>;
  result?: Awaited<ReturnType<typeof runHistoryImport>>;
};

const shown = (error: unknown) => (error instanceof InputError || error instanceof ForbiddenError ? error.message : null);

// Step 2: read and check, nothing saved. The text goes back to the page so step 3 sends
// exactly the same file.
export async function checkHistoryAction(_prev: HistoryImportState, form: FormData): Promise<HistoryImportState> {
  const actor = await requireActor();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (!file.name.toLowerCase().endsWith(".csv")) return { error: "Upload a .csv file. In Excel: File → Save as → CSV UTF-8." };
  if (file.size > MAX_HISTORY_BYTES) return { error: "The file is larger than 2 MB. Split it, for example one session per file." };
  const csv = await file.text();
  try {
    return { fileName: file.name, csv, check: await checkHistoryImport(actor, csv) };
  } catch (error) {
    const message = shown(error);
    if (message) return { error: message };
    throw error;
  }
}

export async function runHistoryAction(_prev: HistoryImportState, form: FormData): Promise<HistoryImportState> {
  const actor = await requireActor();
  const csv = String(form.get("csv") ?? "");
  const fileName = String(form.get("fileName") ?? "");
  try {
    const result = await runHistoryImport(actor, csv, fileName);
    revalidatePath("/data", "layout");
    return { fileName, result };
  } catch (error) {
    const message = shown(error);
    if (message) return { error: message, fileName, csv };
    throw error;
  }
}

export async function undoHistoryAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  try {
    await undoHistoryImport(actor, String(form.get("batchId") ?? ""));
    revalidatePath("/data", "layout");
    return { message: "Import undone." };
  } catch (error) {
    const message = shown(error);
    if (message) return { error: message };
    throw error;
  }
}
