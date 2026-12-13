// Feature switches per school (Platform Console, Figma P01.8) and what each one turns off in the
// school app. The owner sets them; the school app reads them here. A switched-off module is
// removed from the person's permissions when they sign in (permissions/actor.ts), so its menu
// items, pages and server actions all refuse it the same way as a missing permission.
import type { SchoolStatus } from "@/db/schema";

export type FeatureKey = "gate" | "fees" | "payroll" | "idCards" | "landscapeCards" | "sms" | "parentPortal";
export type Features = Record<FeatureKey, boolean>;

// What the school app needs to know about its own school on every page (status and switches).
export type SchoolState = { status: SchoolStatus; graceEndsOn: string | null; features: Features };

// The Figma P01.8 list, in its order, with its words.
export const FEATURES: { key: FeatureKey; label: string; hint: string }[] = [
  { key: "gate", label: "Gate QR attendance", hint: "Scan pupils in and out at the gate." },
  { key: "fees", label: "Fees and invoices", hint: "Accountant and Director only." },
  { key: "payroll", label: "Payroll", hint: "Basic payroll for the Accountant. Off until the school asks." },
  { key: "idCards", label: "ID cards", hint: "Print pupil and staff cards with gate QR." },
  { key: "landscapeCards", label: "Landscape report cards", hint: "Third report card layout." },
  { key: "sms", label: "SMS alerts to parents", hint: "Needs SMS credit on the school account." },
  { key: "parentPortal", label: "Parent portal", hint: "Parents see results, fees and attendance." },
];

// Permissions that belong to a module. Payroll (S23) has none yet; its sprint adds them here.
// ID cards (S21), landscape cards and SMS are not permissions: id-cards/service.ts,
// reports/layouts.ts and notices/channels.ts read those switches.
const FEATURE_PERMISSIONS: Partial<Record<FeatureKey, string[]>> = {
  gate: ["attendance.gate"],
  fees: ["fees.view", "payments.confirm", "fees.items", "fees.override", "payments.record", "transport.fees", "transport.midterm"],
  parentPortal: ["portal.view"],
};

// While a school is suspended, staff and parents cannot sign in, but a gate phone that is already
// signed in keeps recording scans (plan S19, owner's choice): only this permission is kept.
const KEPT_WHILE_SUSPENDED = ["attendance.gate"];

export function allowedPermissions(permissions: Iterable<string>, school: { status: SchoolStatus; features: Features }): Set<string> {
  const off = new Set(
    (Object.keys(FEATURE_PERMISSIONS) as FeatureKey[]).filter((key) => !school.features[key]).flatMap((key) => FEATURE_PERMISSIONS[key] ?? []),
  );
  const kept = [...permissions].filter((p) => !off.has(p));
  if (school.status === "suspended") return new Set(kept.filter((p) => KEPT_WHILE_SUSPENDED.includes(p)));
  return new Set(kept);
}

// The columns on `schools`, as a Features object.
export function featuresOf(row: {
  featureGate: boolean;
  featureFees: boolean;
  featurePayroll: boolean;
  featureIdCards: boolean;
  featureLandscapeCards: boolean;
  featureSms: boolean;
  featureParentPortal: boolean;
}): Features {
  return {
    gate: row.featureGate,
    fees: row.featureFees,
    payroll: row.featurePayroll,
    idCards: row.featureIdCards,
    landscapeCards: row.featureLandscapeCards,
    sms: row.featureSms,
    parentPortal: row.featureParentPortal,
  };
}

// The other way: a Features object as column values, for the console's save.
export function featureColumns(f: Features) {
  return {
    featureGate: f.gate,
    featureFees: f.fees,
    featurePayroll: f.payroll,
    featureIdCards: f.idCards,
    featureLandscapeCards: f.landscapeCards,
    featureSms: f.sms,
    featureParentPortal: f.parentPortal,
  };
}
