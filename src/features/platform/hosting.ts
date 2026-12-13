// S24 hosting bills and the hosting card (Figma P04 "Hosting and alerts"). Owner's choice:
// entered by hand; a reminder 7 days before a bill is due and 30 days before the card expires.
//
// CENTRAL PLATFORM DATA: platform_hosting_bills and platform_settings, on the owner connection.
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { platformHostingBills, platformSettings } from "@/db/schema";
import { naira, parseAmount } from "@/features/fees/money";
import { parseDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { assertOwnerRole, type Owner } from "./accounts";
import { readSettings, sendAlertOnce } from "./alerts";
import { recordPlatformAudit } from "./audit";
import { daysBetween } from "./licence-rules";

export const BILL_REMINDER_DAYS = 7;
export const CARD_REMINDER_DAYS = 30;

// "2027-03" → the card works to the end of March 2027.
export function cardExpiryDay(expires: string): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(expires);
  if (!m) return null;
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0));
  return last.toISOString().slice(0, 10);
}

export async function listBills(db: Db = getDb()) {
  return db.select().from(platformHostingBills).orderBy(asc(platformHostingBills.dueOn)).limit(100);
}

export async function addBill(owner: Owner, input: { provider: string; amount: string; dueOn: string }, db: Db = getDb()) {
  assertOwnerRole(owner);
  const provider = input.provider.trim();
  if (!provider) throw new InputError("Enter the provider, e.g. Vercel or Supabase.");
  const amount = parseAmount(input.amount, "the bill amount");
  const dueOn = parseDate(input.dueOn);
  if (!dueOn) throw new InputError("Enter the due date as DD/MM/YYYY.");
  await db.transaction(async (tx) => {
    await tx.insert(platformHostingBills).values({ provider, amount, dueOn });
    await recordPlatformAudit(tx, { owner, action: "hosting.bill_added", summary: `Added the ${provider} bill of ${naira(amount)} due ${formatDay(dueOn)}`, newValue: { provider, amount, dueOn } });
  });
}

export async function markBillPaid(owner: Owner, billId: string, paidOn: string, db: Db = getDb()) {
  assertOwnerRole(owner);
  await db.transaction(async (tx) => {
    const [bill] = await tx.select().from(platformHostingBills).where(eq(platformHostingBills.id, billId));
    if (!bill) throw new InputError("That bill is not in the list.");
    if (bill.paidOn) throw new InputError("That bill is already paid.");
    await tx.update(platformHostingBills).set({ paidOn }).where(eq(platformHostingBills.id, billId));
    await recordPlatformAudit(tx, { owner, action: "hosting.bill_paid", summary: `Paid the ${bill.provider} bill of ${naira(bill.amount)}`, newValue: { paidOn } });
  });
}

export async function saveCard(owner: Owner, input: { cardLabel: string; cardExpires: string }, db: Db = getDb()) {
  assertOwnerRole(owner);
  const cardExpires = input.cardExpires.trim();
  if (cardExpires && !cardExpiryDay(cardExpires)) throw new InputError("Enter the card's expiry month, e.g. 2027-03.");
  await db.transaction(async (tx) => {
    const old = await readSettings(tx);
    const values = { cardLabel: input.cardLabel.trim(), cardExpires };
    await tx.update(platformSettings).set({ ...values, updatedAt: new Date() }).where(eq(platformSettings.id, 1));
    await recordPlatformAudit(tx, { owner, action: "hosting.card_changed", summary: "Changed the hosting payment card", oldValue: { cardLabel: old.cardLabel, cardExpires: old.cardExpires }, newValue: values });
  });
}

// The tick: bills due within 7 days and a card expiring within 30, each alerted once.
export async function sendHostingReminders(now = new Date(), db: Db = getDb()): Promise<number> {
  const today = now.toISOString().slice(0, 10);
  let sent = 0;
  const unpaid = await db.select().from(platformHostingBills).where(and(isNull(platformHostingBills.paidOn)));
  for (const bill of unpaid) {
    const left = daysBetween(today, bill.dueOn);
    if (left > BILL_REMINDER_DAYS) continue;
    const subject = left < 0 ? `${bill.provider} bill is overdue` : `${bill.provider} bill due ${formatDay(bill.dueOn)}`;
    if (await sendAlertOnce({ kind: "hosting", key: `bill:${bill.id}:${left < 0 ? "overdue" : "due"}`, subject, text: `${subject}: ${naira(bill.amount)}.` }, db)) sent += 1;
  }
  const settings = await readSettings(db);
  const expiry = cardExpiryDay(settings.cardExpires);
  if (expiry && daysBetween(today, expiry) <= CARD_REMINDER_DAYS) {
    const subject = `The hosting card (${settings.cardLabel || "card"}) expires ${formatDay(expiry)}`;
    if (await sendAlertOnce({ kind: "hosting", key: `card:${settings.cardExpires}`, subject, text: `${subject}. Update it at each hosting provider before then.` }, db)) sent += 1;
  }
  return sent;
}
