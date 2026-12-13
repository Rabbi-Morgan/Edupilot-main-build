"use server";
// S24 console actions: licences (P02), support access (P03), releases, hosting and alert settings
// (P04). Each checks the console cookie (requireOwner) first; the services check the role.
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { saveAlertSettings } from "./alerts";
import { cancelErasure, eraseSchool, startErasure } from "./erasure";
import { requestExport } from "./exports";
import { addBill, markBillPaid, saveCard } from "./hosting";
import { recordLicencePayment, sendLicenceInvoice } from "./licences";
import { addRelease, markReleased, rollBack, setReleaseSteps } from "./releases";
import { requireOwner } from "./session";
import { cancelSupport, endSupport, requestSupport } from "./support";
import { todayIso } from "@/lib/dates";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

// The service's refusal becomes the form's message; anything else is a real error.
async function run(work: () => Promise<unknown>, message: string, paths: string[]): Promise<FormState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  for (const p of paths) revalidatePath(p);
  return { message };
}

export async function sendInvoiceAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const schoolId = text(form, "schoolId");
  return run(() => sendLicenceInvoice(owner, schoolId, text(form, "amount")), "Invoice sent to the school's Administrators.", ["/console/licences", `/console/licences/${schoolId}`]);
}

export async function recordPaymentAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const schoolId = text(form, "schoolId");
  return run(() => recordLicencePayment(owner, schoolId, text(form, "paidOn")), "Payment recorded. The renewal date has moved on.", ["/console/licences", `/console/licences/${schoolId}`]);
}

export async function requestSupportAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(
    () => requestSupport(owner, { schoolId: text(form, "schoolId"), reason: text(form, "reason"), scope: text(form, "scope"), hours: text(form, "hours") }),
    "Request sent. The school's Administrator decides in Access → Support access.",
    ["/console/support"],
  );
}

export async function changeSupportAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const id = text(form, "grantId");
  const end = text(form, "kind") === "end";
  return run(() => (end ? endSupport(owner, id) : cancelSupport(owner, id)), end ? "Access ended." : "Request cancelled.", ["/console/support"]);
}

export async function addReleaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => addRelease(owner, { version: text(form, "version"), notes: text(form, "notes") }), "Release staged.", ["/console/operations/releases"]);
}

export async function releaseStepsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => setReleaseSteps(owner, text(form, "releaseId"), form.getAll("steps").map(String)), "Steps saved.", ["/console/operations/releases"]);
}

export async function releaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => markReleased(owner, text(form, "releaseId")), "Marked live.", ["/console/operations/releases", "/console/operations"]);
}

// Takes no fields: there is only one live release to roll back.
export async function rollBackAction(): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => rollBack(owner), "Rolled back. Deploy that version at the host if you have not yet.", ["/console/operations/releases", "/console/operations"]);
}

export async function addBillAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => addBill(owner, { provider: text(form, "provider"), amount: text(form, "amount"), dueOn: text(form, "dueOn") }), "Bill added.", ["/console/operations/hosting"]);
}

export async function billPaidAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => markBillPaid(owner, text(form, "billId"), todayIso()), "Marked paid.", ["/console/operations/hosting"]);
}

export async function saveCardAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => saveCard(owner, { cardLabel: text(form, "cardLabel"), cardExpires: text(form, "cardExpires") }), "Card saved.", ["/console/operations/hosting"]);
}

export async function saveAlertsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(
    () =>
      saveAlertSettings(owner, {
        alertEmails: text(form, "alertEmails"),
        alertBackups: form.get("alertBackups") === "on",
        alertRenewals: form.get("alertRenewals") === "on",
        alertHosting: form.get("alertHosting") === "on",
        invoiceBankDetails: text(form, "invoiceBankDetails"),
      }),
    "Alert settings saved.",
    ["/console/operations/hosting"],
  );
}

// ---------------------------------------------------------------- S25 exports and erasure (P06)

export async function requestExportAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  return run(() => requestExport(owner, { schoolId: text(form, "schoolId"), scope: text(form, "scope") }), "Export asked for. It is ready in a few minutes.", ["/console/data"]);
}

export async function startErasureAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const file = form.get("letter");
  const letter = file instanceof File ? Buffer.from(await file.arrayBuffer()) : Buffer.alloc(0);
  return run(
    () => startErasure(owner, { schoolId: text(form, "schoolId"), signedBy: text(form, "signedBy"), signedOn: text(form, "signedOn"), letterName: file instanceof File ? file.name : "", letter }),
    "Request recorded. The final export is being made and the 14-day hold has started.",
    ["/console/data", "/console/data/erasure"],
  );
}

export async function cancelErasureAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const id = text(form, "erasureId");
  return run(() => cancelErasure(owner, id, text(form, "reason")), "Request cancelled. Nothing was deleted.", ["/console/data/erasure", `/console/data/erasure/${id}`]);
}

export async function eraseSchoolAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const id = text(form, "erasureId");
  return run(() => eraseSchool(owner, id, text(form, "schoolName")), "The school is erased. The certificate is ready.", ["/console/data/erasure", `/console/data/erasure/${id}`, "/console/schools"]);
}
