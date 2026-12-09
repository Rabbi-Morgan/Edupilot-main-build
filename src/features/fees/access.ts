// Who may open which fee page (owner's choices for S9):
//   - "View fees and revenue" (Accountant, Director; locked): everything, including the totals;
//   - "Record payments" and "Override the fee block" (Administration, plus Accountant and
//     Director): invoices one by one, never the term and session totals;
//   - "Set up fee items" (Administration, Director, Accountant): the fee item list and settings.
// The tech Administrator has none of these (brief: "no business with payment").
import { ForbiddenError, can, type Actor } from "@/features/permissions/actor";

export function mayOpenInvoices(actor: Actor): boolean {
  return can(actor, "fees.view") || can(actor, "payments.record") || can(actor, "fees.override");
}

export function assertInvoices(actor: Actor): void {
  if (!mayOpenInvoices(actor)) throw new ForbiddenError("fees.view, payments.record or fees.override");
}

export function mayOpenFeeItems(actor: Actor): boolean {
  return can(actor, "fees.items") || can(actor, "fees.view");
}

export function assertFeeItems(actor: Actor): void {
  if (!mayOpenFeeItems(actor)) throw new ForbiddenError("fees.items");
}
