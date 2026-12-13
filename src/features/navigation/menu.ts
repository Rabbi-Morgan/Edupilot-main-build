// The one place that says which modules and pages appear in the signed-in menu (sidebar and
// phone bottom bar), with their icons, labels, routes and who may see them.
// Each `show` uses the same permission checks as the page itself. Hiding a link is not
// protection: every page still calls requirePermission and every service calls assertCan.
// Hidden items are left out of the menu entirely (not rendered and hidden with CSS).
import type { IconName } from "@/components/Icon/Icon";
import type { BottomNavTab, SidebarLink } from "@/components/AppShell/AppShell";
import { mayOpenFeeItems, mayOpenInvoices } from "@/features/fees/access";
import { mayViewPracticeResults } from "@/features/mock-results/service";
import { mayOpenNotices } from "@/features/notices/broadcasts";
import { can, type Actor } from "@/features/permissions/actor";
import { isParentOnly, mayUsePortal } from "@/features/portal/children";
import { mayOpenReports } from "@/features/reports/access";
import { mayOpenResultLinks } from "@/features/result-links/links";
import { transportMenu } from "@/features/transport/access";
import { mayUseIdCards, mayUseStaffCards } from "@/features/id-cards/rules";
import { signatureRole } from "@/features/signatures/service";
import { mayManagePayroll, mayViewPayroll } from "@/features/payroll/rules";

type Rule = (actor: Actor) => boolean;

export type MenuPage = { href: string; label: string; show?: Rule };

// A module is either a single link (`href`) or a group of pages (`pages`). A group whose
// pages are all hidden is left out; its row opens the pages, so it needs no route of its own.
export type MenuModule = {
  key: string;
  label: string;
  icon: IconName;
  show?: Rule;
  href?: string;
  pages?: MenuPage[] | ((actor: Actor) => MenuPage[]);
};

const seesResultsApproval: Rule = (a) => can(a, "results.approve") || can(a, "results.edit_any");
const managesCalendar: Rule = (a) => can(a, "calendar.manage");

// Staff menu, in Figma's order (A01 sidebar: Home first). Comments name the Figma frame each
// module follows; pages Figma lacks are listed in docs/DESIGN-GAPS.md.
export const STAFF_MENU: MenuModule[] = [
  { key: "home", label: "Home", icon: "home", href: "/" },
  // Figma A05.1. Enrollments is not built (BACKLOG).
  {
    key: "pupils",
    label: "Pupils and families",
    icon: "users",
    show: (a) => can(a, "pupils.view"),
    pages: [
      { href: "/pupils", label: "Pupils" },
      { href: "/pupils/guardians", label: "Guardians" },
      { href: "/pupils/families", label: "Families and QR" },
      // S21 (Figma A05.6). Not in the A05.1 sidebar (docs/DESIGN-GAPS.md).
      { href: "/pupils/id-cards", label: "ID cards", show: (a) => mayUseIdCards(a) },
    ],
  },
  // Figma A06. The gate scanner opens full screen at /gate.
  {
    key: "attendance",
    label: "Attendance",
    icon: "attendance",
    pages: [
      { href: "/attendance", label: "Attendance monitor", show: (a) => can(a, "attendance.view") },
      { href: "/attendance/absentees", label: "Absentees", show: (a) => can(a, "attendance.view") },
      { href: "/attendance/corrections", label: "Corrections", show: (a) => can(a, "attendance.correct") },
      { href: "/attendance/register", label: "Class register", show: (a) => can(a, "attendance.take") },
      { href: "/gate", label: "Gate scanner", show: (a) => can(a, "attendance.gate") },
    ],
  },
  // Figma A07 (S8 report cards, S11 result links, S16 Practice results).
  {
    key: "results",
    label: "Results",
    icon: "results",
    pages: [
      { href: "/results", label: "Score entry", show: (a) => can(a, "scores.enter") || seesResultsApproval(a) },
      { href: "/results/approval", label: "Approval", show: seesResultsApproval },
      { href: "/results/schemes", label: "Report schemes", show: (a) => can(a, "school.manage") },
      { href: "/results/reports", label: "Report cards", show: mayOpenReports },
      { href: "/results/links", label: "Result links", show: mayOpenResultLinks },
      { href: "/results/practice", label: "Practice results", show: mayViewPracticeResults },
      // S22 (Figma A07.22 / A07.23). Not in the A07 sidebars (docs/DESIGN-GAPS.md).
      { href: "/account/signature", label: "My signature", show: (a) => signatureRole(a) !== null },
    ],
  },
  // Figma A10 (S14).
  {
    key: "promotion",
    label: "Promotion",
    icon: "cap",
    show: (a) => can(a, "promotion.view"),
    pages: [
      { href: "/promotion", label: "Promotion run" },
      { href: "/promotion/review", label: "Class review" },
      { href: "/promotion/rules", label: "Rules" },
      { href: "/promotion/history", label: "History" },
    ],
  },
  // Figma A08. The lists are tabs of /fees.
  {
    key: "fees",
    label: "Fees",
    icon: "wallet",
    pages: [
      { href: "/fees", label: "Invoices", show: mayOpenInvoices },
      { href: "/fees?tab=confirm", label: "Payments to confirm", show: mayOpenInvoices },
      { href: "/fees?tab=receipts", label: "Receipts", show: mayOpenInvoices },
      { href: "/fees/items", label: "Fee items", show: mayOpenFeeItems },
    ],
  },
  // Figma A14.
  {
    key: "notices",
    label: "Notices",
    icon: "bell",
    pages: [
      { href: "/notices", label: "Broadcast", show: mayOpenNotices },
      { href: "/notices/new", label: "New broadcast", show: (a) => can(a, "notices.send") },
      { href: "/notices/log", label: "Queue and log", show: (a) => can(a, "messages.view") },
      { href: "/setup/notifications", label: "Delivery settings", show: (a) => can(a, "school.manage") },
    ],
  },
  // Figma A12: transport/access.ts decides which of the six pages each role sees.
  { key: "transport", label: "Transport", icon: "bus", pages: (a) => transportMenu(a) },
  // Figma A11.d1.
  {
    key: "admissions",
    label: "Admissions",
    icon: "cap",
    show: (a) => can(a, "admissions.view"),
    pages: [
      { href: "/admissions", label: "Pipeline" },
      { href: "/admissions/new", label: "New application", show: (a) => can(a, "admissions.manage") },
    ],
  },
  // Figma A13.d1. Everyone signed in has a calendar.
  {
    key: "calendar",
    label: "Calendar",
    icon: "calendar",
    pages: [
      { href: "/calendar", label: "Month view" },
      { href: "/calendar/events", label: "Events" },
      { href: "/calendar/approval", label: "Approval", show: (a) => can(a, "calendar.approve") || managesCalendar(a) },
      { href: "/calendar/import", label: "Import", show: managesCalendar },
      { href: "/calendar/open-days", label: "Open days", show: managesCalendar },
    ],
  },
  // Figma A19.1; the Director's sidebar (A19.8) adds Payroll runs here, view only.
  {
    key: "staff",
    label: "Staff",
    icon: "cap",
    show: (a) => can(a, "staff.manage"),
    pages: [
      { href: "/staff", label: "Staff list" },
      { href: "/staff/new", label: "Add staff" },
      { href: "/staff/id-cards", label: "Staff ID cards", show: (a) => mayUseStaffCards(a) },
      { href: "/payroll/runs", label: "Payroll runs", show: (a) => mayViewPayroll(a) && !mayManagePayroll(a) },
    ],
  },
  // Figma A19.4–A19.7: the Accountant's Payroll module (S23). Off with the school's payroll switch.
  {
    key: "payroll",
    label: "Payroll",
    icon: "wallet",
    show: mayManagePayroll,
    pages: [
      { href: "/payroll", label: "Pay structure" },
      { href: "/payroll/runs", label: "Payroll runs" },
    ],
  },
  // Figma A18 (S17: past results only).
  {
    key: "data",
    label: "Data Centre",
    icon: "download",
    show: (a) => can(a, "data.import"),
    pages: [
      { href: "/data/import", label: "Import past results" },
      { href: "/data/imports", label: "Import history" },
    ],
  },
  // Figma A03.1.
  {
    key: "setup",
    label: "School setup",
    icon: "sliders",
    show: (a) => can(a, "school.manage"),
    pages: [
      { href: "/setup/profile", label: "School profile" },
      { href: "/setup/terms", label: "Terms and sessions" },
      { href: "/setup/classes", label: "Classes and subjects" },
      { href: "/setup/assignments", label: "Teacher assignments" },
      { href: "/setup/admissions", label: "Online applications" },
      { href: "/setup/calendar", label: "Calendar" },
      { href: "/setup/attendance", label: "Attendance" },
      { href: "/setup/grading", label: "Grading" },
      { href: "/setup/notifications", label: "Notifications" },
    ],
  },
  // A staff member who is also a parent at the school (S11).
  { key: "my-children", label: "My children", icon: "home", href: "/parent", show: mayUsePortal },
  // Figma A04.1, for people who manage users. Everyone else gets the three links below.
  {
    key: "access",
    label: "Users and access",
    icon: "shield",
    show: (a) => can(a, "users.view"),
    pages: [
      { href: "/access/users", label: "Users" },
      { href: "/access/groups", label: "Groups" },
      { href: "/access/permissions", label: "Permissions matrix" },
      { href: "/access/audit", label: "Audit log", show: (a) => can(a, "audit.view") },
      // S24: grant or decline Edupilot support's requests (Figma P03, school side).
      { href: "/access/support", label: "Support access", show: (a) => can(a, "users.manage") },
      { href: "/account/sessions", label: "Sessions" },
      { href: "/account/password", label: "Password" },
    ],
  },
  { key: "audit", label: "Audit log", icon: "shield", href: "/access/audit", show: (a) => !can(a, "users.view") && can(a, "audit.view") },
  { key: "sessions", label: "Your sessions", icon: "clock", href: "/account/sessions", show: (a) => !can(a, "users.view") },
  { key: "password", label: "Password", icon: "lock", href: "/account/password", show: (a) => !can(a, "users.view") },
];

// Parents (S11, Figma A09.d1). Figma's "Messages" is not in the plan (DESIGN-GAPS).
export const PARENT_MENU: MenuModule[] = [
  { key: "home", label: "Home", icon: "home", href: "/parent" },
  { key: "attendance", label: "Attendance", icon: "attendance", href: "/parent/attendance" },
  { key: "results", label: "Results", icon: "results", href: "/parent/results" },
  // Hidden when the platform owner switches the school's fees off (Figma P01.8).
  { key: "fees", label: "Fees", icon: "wallet", href: "/parent/fees", show: (a) => a.school.features.fees },
  { key: "calendar", label: "Calendar", icon: "calendar", href: "/calendar" },
  { key: "notices", label: "Notices", icon: "bell", href: "/parent/notices" },
  { key: "more", label: "More", icon: "users", href: "/parent/more" },
];

// Phone bottom bar (Figma 2049:262): the first five that apply, in this order.
type Tab = BottomNavTab & { show?: Rule };

const PARENT_TABS: Tab[] = [
  { href: "/parent", icon: "home", label: "Home" },
  { href: "/parent/attendance", icon: "attendance", label: "Attendance" },
  { href: "/parent/results", icon: "results", label: "Results" },
  { href: "/parent/fees", icon: "wallet", label: "Fees", show: (a) => a.school.features.fees },
  { href: "/parent/more", icon: "sliders", label: "More" },
];

const STAFF_TABS: Tab[] = [
  { href: "/", icon: "home", label: "Home" },
  { href: "/gate", icon: "qr", label: "Gate", show: (a) => can(a, "attendance.gate") },
  { href: "/attendance/register", icon: "attendance", label: "Register", show: (a) => can(a, "attendance.take") },
  { href: "/attendance", icon: "attendance", label: "Attendance", show: (a) => can(a, "attendance.view") },
  { href: "/results/approval", icon: "results", label: "Results", show: (a) => can(a, "results.approve") },
  { href: "/results", icon: "results", label: "Results", show: (a) => !can(a, "results.approve") && can(a, "scores.enter") },
  { href: "/fees", icon: "wallet", label: "Fees", show: mayOpenInvoices },
  { href: "/notices", icon: "bell", label: "Notices", show: mayOpenNotices },
  { href: "/pupils", icon: "users", label: "Pupils", show: (a) => can(a, "pupils.view") },
  { href: "/admissions", icon: "cap", label: "Admissions", show: (a) => can(a, "admissions.view") },
  { href: "/calendar", icon: "calendar", label: "Calendar" },
  { href: "/setup", icon: "sliders", label: "Setup", show: (a) => can(a, "school.manage") },
  { href: "/access/users", icon: "shield", label: "Users", show: (a) => can(a, "users.view") },
  { href: "/access/permissions", icon: "lock", label: "Permissions", show: (a) => can(a, "users.view") },
  { href: "/access/audit", icon: "shield", label: "Audit", show: (a) => can(a, "audit.view") },
  { href: "/account/sessions", icon: "clock", label: "Sessions" },
];

const allowed = (actor: Actor, item: { show?: Rule }) => !item.show || item.show(actor);

// Turns the config into the sidebar links this person may use.
export function buildMenu(modules: MenuModule[], actor: Actor): SidebarLink[] {
  const links: SidebarLink[] = [];
  for (const mod of modules) {
    if (!allowed(actor, mod)) continue;
    if (!mod.pages) {
      links.push({ key: mod.key, href: mod.href ?? "/", icon: mod.icon, label: mod.label });
      continue;
    }
    const pages = (typeof mod.pages === "function" ? mod.pages(actor) : mod.pages).filter((p) => allowed(actor, p));
    if (!pages.length) continue;
    links.push({
      key: mod.key,
      href: pages[0].href,
      icon: mod.icon,
      label: mod.label,
      children: pages.map(({ href, label }) => ({ href, label })),
    });
  }
  return links;
}

export function menuFor(actor: Actor): SidebarLink[] {
  return buildMenu(isParentOnly(actor) ? PARENT_MENU : STAFF_MENU, actor);
}

export function bottomNavFor(actor: Actor): BottomNavTab[] {
  const tabs = isParentOnly(actor) ? PARENT_TABS : STAFF_TABS;
  // A phone bottom bar holds five tabs at most; the rest stay in the menu.
  return tabs
    .filter((t) => allowed(actor, t))
    .slice(0, 5)
    .map(({ href, icon, label }) => ({ href, icon, label }));
}
