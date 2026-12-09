// Mid-term join or leave (Figma A12.d7, brief 17). Nothing is prorated automatically (owner's
// choice): the Accountant works out a charge or credit and gives the reason. It lands on the
// pupil's invoice for the open term as a line, and in the audit log. Role matrix A12: only the
// Accountant enters these ("Enter mid-term bus charges and credits"); the Director sees them
// ("View fees and revenue").
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { invoiceLines, invoices, pupils, routes, transportAssignments, transportChanges, type TransportChangeKind } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { feeToday } from "@/features/fees/block";
import { feeLinesNet } from "@/features/fees/ledger-calc";
import { loadInvoice } from "@/features/fees/ledger";
import { naira, parseAmount } from "@/features/fees/money";
import { assertCan, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { seesMidTerm } from "./access";
import { openTerm } from "@/features/results/access";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";

export type MidTermInput = { pupil: string; kind: string; effectiveOn: string; direction: string; amount: string; reason: string };

export async function listMidTermChanges(actor: Actor, db: Db = getDb()) {
  if (!seesMidTerm(actor)) throw new ForbiddenError("transport.midterm");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({ change: transportChanges, firstName: pupils.firstName, lastName: pupils.lastName })
        .from(transportChanges)
        .innerJoin(pupils, eq(pupils.id, transportChanges.pupilId))
        .orderBy(desc(transportChanges.createdAt));
      return rows.map((r) => ({ ...r.change, pupilName: `${r.firstName} ${r.lastName}` }));
    },
    db,
  );
}

export async function addMidTermChange(actor: Actor, input: MidTermInput, now = new Date(), db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.midterm");
  const kind: TransportChangeKind | null = input.kind === "join" ? "join" : input.kind === "leave" ? "leave" : null;
  if (!kind) throw new InputError("Choose whether the pupil joins or leaves the bus.");
  const effectiveOn = parseDate(input.effectiveOn);
  if (!effectiveOn) throw new InputError("Enter the date the change takes effect.");
  if (input.direction !== "charge" && input.direction !== "credit") throw new InputError("Choose credit or charge.");
  const amount = parseAmount(input.amount);
  const reason = input.reason.trim();
  if (!reason) throw new InputError("Enter the reason. It is shown in the invoice history and the audit log.");
  if (reason.length > 200) throw new InputError("Keep the reason to 200 characters.");
  const signed = input.direction === "charge" ? amount : -amount;

  await withSchool(
    actor.schoolId,
    async (tx) => {
      const text = input.pupil.trim().toUpperCase();
      if (!text) throw new InputError("Enter the pupil's School ID.");
      const [pupil] = await tx.select().from(pupils).where(eq(pupils.admissionNumber, text));
      if (!pupil) throw new InputError(`No pupil has the School ID ${text}.`);
      const name = `${pupil.firstName} ${pupil.lastName}`;
      const term = await openTerm(tx);
      const [invoiceRow] = await tx
        .select({ id: invoices.id })
        .from(invoices)
        .where(and(eq(invoices.pupilId, pupil.id), eq(invoices.termId, term.id)));
      if (!invoiceRow) throw new InputError(`${name} has no invoice for ${term.label} yet. Issue invoices first (Fees).`);
      const { today } = await feeToday(tx, now);
      const invoice = (await loadInvoice(tx, invoiceRow.id, today))!;

      // The route named in the history: the bus the pupil is on, or was last on.
      const [bus] = await tx
        .select({ routeName: routes.name })
        .from(transportAssignments)
        .innerJoin(routes, eq(routes.id, transportAssignments.routeId))
        .where(eq(transportAssignments.pupilId, pupil.id))
        .orderBy(desc(transportAssignments.createdAt))
        .limit(1);
      const routeName = bus?.routeName ?? "";
      if (invoice.total + signed < invoice.paid) throw new InputError("This would leave the invoice below what has already been paid.");

      let lineId: string;
      if (signed > 0) {
        const [line] = await tx
          .insert(invoiceLines)
          .values({
            schoolId: actor.schoolId,
            invoiceId: invoice.id,
            kind: "fee",
            name: `Bus fee (mid-term)${routeName ? ` · ${routeName}` : ""}`,
            amount: signed,
            reason,
            createdBy: actor.userId,
          })
          .returning({ id: invoiceLines.id });
        lineId = line.id;
      } else {
        // A credit reduces the bus fee line already on the invoice.
        const [busFee] = await tx
          .select({ id: invoiceLines.id })
          .from(invoiceLines)
          .where(and(eq(invoiceLines.invoiceId, invoice.id), eq(invoiceLines.kind, "fee"), isNull(invoiceLines.feeItemId)));
        const net = busFee ? feeLinesNet(invoice.lines).find((l) => l.id === busFee.id) : undefined;
        if (!busFee || !net) throw new InputError(`${invoice.number} has no bus fee to credit.`);
        if (amount > net.due) throw new InputError(`The bus fee has only ${naira(net.due)} left to credit.`);
        const [line] = await tx
          .insert(invoiceLines)
          .values({
            schoolId: actor.schoolId,
            invoiceId: invoice.id,
            kind: "adjustment",
            name: `Credit · ${net.name}`,
            amount: signed,
            adjustmentType: "credit",
            adjustsLineId: busFee.id,
            reason,
            createdBy: actor.userId,
          })
          .returning({ id: invoiceLines.id });
        lineId = line.id;
      }
      await tx.insert(transportChanges).values({
        schoolId: actor.schoolId,
        pupilId: pupil.id,
        kind,
        routeName,
        effectiveOn,
        amount: signed,
        reason,
        invoiceLineId: lineId,
        enteredBy: actor.userId,
        enteredByName: actor.fullName,
      });
      await auditAs(tx, actor, {
        action: "transport.mid_term_line",
        summary: `${signed > 0 ? "Charge" : "Credit"} of ${naira(amount)} for ${name} (${kind === "join" ? "joins" : "leaves"} the bus) on ${invoice.number}`,
        recordType: "invoice",
        recordId: invoice.id,
        recordLabel: invoice.number,
        oldValue: { total: invoice.total },
        newValue: { total: invoice.total + signed, amount: signed, kind, effectiveOn, reason },
      });
    },
    db,
  );
}
