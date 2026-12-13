// Every permission the app knows, in the order the Permissions matrix shows them
// (Figma A04.2, node 2040:372). Server code checks these keys; the UI only hides links.
//
// The default ticks for each group live in SQL (latest version: drizzle/0050_s23_rls.sql, function
// edupilot_seed_school) so new schools get them automatically when their row is created.
// Later sprints enforce the keys they own (e.g. S9 enforces payments.confirm).

export const PERMISSIONS = [
  { key: "pupils.view", label: "View pupils" },
  { key: "pupils.edit", label: "Edit pupils and families" },
  // S6: the class register, for the class teacher's own classes only (Class Teacher).
  { key: "attendance.take", label: "Take attendance" },
  { key: "scores.enter", label: "Enter scores" },
  // S7: subject teachers enter their assigned class and subject, class teachers every subject of
  // their own arm (checked in src/features/results/access.ts). Approve: Director, Management.
  { key: "results.approve", label: "Approve results" },
  // S7. Not in Figma A04.2 (DESIGN-GAPS.md). Administrator: edit any score or comment at any
  // time; an edit after approval clears the approval (drizzle/0016_s7_rls.sql).
  { key: "results.edit_any", label: "Edit any score or comment" },
  // S8. Not in Figma A04.2 (DESIGN-GAPS.md). Administrator, Director, Management,
  // Administration (owner's choice; drizzle/0018_s8_rls.sql). Class teachers preview their own
  // class without it (src/features/reports/access.ts).
  { key: "reports.print", label: "Print report cards" },
  { key: "fees.view", label: "View fees and revenue", locked: true },
  { key: "payments.confirm", label: "Confirm payments", locked: true },
  // S9. Not in Figma A04.2 (DESIGN-GAPS.md). Fee items and fee settings: Administration,
  // Director, Accountant (plan S9). Block override: Administration, Accountant, Director (brief
  // 14.3). Recording a parent's bank transfer: the same three; a person never confirms a
  // payment they recorded (drizzle/0020_s9_rls.sql).
  { key: "fees.items", label: "Set up fee items" },
  { key: "fees.override", label: "Override the fee block" },
  { key: "payments.record", label: "Record payments" },
  { key: "users.view", label: "View users and groups" },
  { key: "users.manage", label: "Manage users and roles" },
  { key: "audit.view", label: "View audit log" },
  { key: "data.export", label: "Export data" },
  // S2. Not in Figma A04.2 (logged in DESIGN-GAPS.md). Defaults: Administrator, Director
  // (drizzle/0005_s2_rls.sql).
  { key: "school.manage", label: "Manage school setup" },
  // S3. Not in Figma A04.2 (DESIGN-GAPS.md). Defaults: Administrator, Director, Administration
  // (drizzle/0008_s3_rls.sql).
  { key: "staff.manage", label: "Manage staff records" },
  // S4. Not in Figma A04.2 (DESIGN-GAPS.md). View: Director, Registrar, Administrator,
  // Administration. Manage (schedule, admit, decline): Registrar, Administrator,
  // Administration (owner's choice; drizzle/0010_s4_rls.sql).
  { key: "admissions.view", label: "View applications" },
  { key: "admissions.manage", label: "Manage admissions" },
  // S5. Not in Figma A04.2 (DESIGN-GAPS.md). Staff calendar: every staff group (sees staff
  // events and pending ones); everyone else sees approved events for parents only. Manage:
  // Administrator, Administration, Director. Approve: Director, Administrator (owner's
  // choice; drizzle/0012_s5_rls.sql).
  { key: "calendar.staff", label: "See staff calendar" },
  { key: "calendar.manage", label: "Manage calendar" },
  { key: "calendar.approve", label: "Approve calendar events" },
  // S6. Not in Figma A04.2 (DESIGN-GAPS.md). Gate: Gate Staff, Administration, Administrator.
  // Correct: Administration, Management, Administrator (plan S6). View (monitor, absentees):
  // those three plus Director (owner's choice; drizzle/0014_s6_rls.sql).
  { key: "attendance.gate", label: "Scan at the gate" },
  { key: "attendance.correct", label: "Correct attendance" },
  { key: "attendance.view", label: "See attendance and absentees" },
  // S10. Not in Figma A04.2 (DESIGN-GAPS.md). Send important notices (Broadcast): Administration,
  // Director (owner's choice). Message queue and delivery log: Administrator, Director,
  // Administration (role matrix A14; drizzle/0023_s10_rls.sql).
  { key: "notices.send", label: "Send important notices" },
  { key: "messages.view", label: "See the message log" },
  // S11. Not in Figma A04.2 (DESIGN-GAPS.md). The parent portal (Parent group): a parent sees only
  // children whose guardian email is their sign-in email. Result links (role matrix A07): create,
  // share, unlock, revoke for Administrator and Administration; see and revoke for the Director
  // (owner's choice; drizzle/0025_s11_rls.sql).
  { key: "portal.view", label: "Use the parent portal" },
  { key: "result_links.manage", label: "Create and share result links" },
  { key: "result_links.view", label: "See and revoke result links" },
  // S12. Not in Figma A04.2 (DESIGN-GAPS.md). Transport, role matrix A12: the Administrator sets
  // up buses, crew, routes and zones; Administration and the Administrator put pupils on buses;
  // zone fees are for Director, Administration and Accountant (the Administrator never handles
  // fees); only the Accountant enters mid-term lines (drizzle/0027_s12_rls.sql).
  { key: "transport.manage", label: "Set up buses, routes and zones" },
  { key: "transport.view", label: "See transport" },
  { key: "transport.assign", label: "Put pupils on buses" },
  { key: "transport.fees", label: "Set zone fees" },
  { key: "transport.midterm", label: "Enter mid-term bus charges and credits" },
  // S14. Not in Figma A04.2 (DESIGN-GAPS.md). Promotion, role matrix A10: Administrator,
  // Director and Administration run the proposal and arrange arms; only the Director changes an
  // outcome, applies, undoes and locks (owner's answer). Rules use school.manage
  // (drizzle/0033_s14_promotion_rls.sql).
  { key: "promotion.view", label: "See promotion and its history" },
  { key: "promotion.manage", label: "Run the promotion proposal and arrange arms" },
  { key: "promotion.decide", label: "Decide promotion outcomes and apply them" },
  // S17. Data Centre (Figma A18): import past results and undo an import. Administrator and
  // Administration, who run the other imports (drizzle/0035_s17_rls.sql).
  { key: "data.import", label: "Import past results and undo imports" },
  // S23. Payroll (Figma A19): the Accountant prepares and pays, the Director views; the
  // Administrator has neither (plan). Both go off with the school's payroll switch (S19).
  { key: "payroll.view", label: "See payroll runs and payslips" },
  { key: "payroll.manage", label: "Prepare and pay payroll" },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];

// Figma: "Fee and revenue access is fixed. Administrator never sees fees or revenue.
// Only Accountant and Director confirm payments. These rows cannot be changed."
export const LOCKED_PERMISSION_GROUPS: Record<string, readonly string[]> = {
  "fees.view": ["director", "accountant"],
  "payments.confirm": ["director", "accountant"],
};

export function isLocked(permission: string): boolean {
  return permission in LOCKED_PERMISSION_GROUPS;
}

export function isPermission(value: string): value is Permission {
  return PERMISSIONS.some((p) => p.key === value);
}

// The standard groups every school starts with (plan S1). Order = display order.
export const GROUP_KEYS = [
  "administrator",
  "director",
  "management",
  "administration",
  "accountant",
  "registrar",
  "class_teacher",
  "subject_teacher",
  "gate_staff",
  "parent",
  "pupil",
] as const;
