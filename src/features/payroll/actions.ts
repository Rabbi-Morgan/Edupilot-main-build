"use server";
// Server actions for payroll (S23). The services check payroll.manage themselves.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { parsePayItems } from "./rules";
import { markLinePaid, markRunPaid, savePayRecord, sendPayslip, setDeductions, setHeld, startRun } from "./service";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function run(work: () => Promise<string | void>): Promise<FormState> {
  let message: string | void;
  try {
    message = await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/payroll", "layout");
  return { message: message || "Saved." };
}

export async function savePayRecordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await run(() =>
    savePayRecord(actor, text(form, "staffId"), {
      basicSalary: text(form, "basicSalary"),
      allowances: parsePayItems(text(form, "allowances"), "allowance"),
      payDay: text(form, "payDay"),
      bankName: text(form, "bankName"),
      accountNumber: text(form, "accountNumber"),
      accountName: text(form, "accountName"),
    }),
  );
  if (!result.error) redirect("/payroll");
  return result;
}

export async function startRunAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  let id = "";
  const result = await run(async () => {
    id = (await startRun(actor, text(form, "month"))).id;
  });
  if (!result.error) redirect(`/payroll/runs/${id}`);
  return result;
}

export async function setDeductionsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await setDeductions(actor, text(form, "lineId"), parsePayItems(text(form, "deductions"), "deduction"));
    return "Deductions saved.";
  });
}

export async function setHeldAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const held = text(form, "held") === "yes";
  return run(async () => {
    await setHeld(actor, text(form, "lineId"), held);
    return held ? "Pay held." : "Pay released.";
  });
}

export async function markLinePaidAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await markLinePaid(actor, text(form, "lineId"));
    return "Marked paid.";
  });
}

export async function markRunPaidAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    const n = await markRunPaid(actor, text(form, "runId"));
    return `Marked ${n} staff paid. The run is locked.`;
  });
}

export async function sendPayslipAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => `Payslip sent to ${await sendPayslip(actor, text(form, "lineId"))}.`);
}
