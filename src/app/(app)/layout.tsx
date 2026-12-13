// Layout for every signed-in page: checks there is a signed-in person, then draws the
// AppShell with a menu built from their permissions. Each page still checks its own
// permission (requirePermission) — hiding a menu link is not protection.
// The (app) folder name is in brackets, so it groups pages without adding to the URL.
import { AppShell, type BottomNavTab, type SidebarLink } from "@/components/AppShell/AppShell";
import { ToastProvider } from "@/components/Toast/Toast";
import { signOutAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { can, type Actor } from "@/features/permissions/actor";
import { mayOpenFeeItems, mayOpenInvoices } from "@/features/fees/access";
import { mayOpenNotices } from "@/features/notices/broadcasts";
import { transportMenu } from "@/features/transport/access";
import { isParentOnly, mayUsePortal } from "@/features/portal/children";
import { mayOpenResultLinks } from "@/features/result-links/links";
import { mayOpenReports } from "@/features/reports/access";
import { mayViewPracticeResults } from "@/features/mock-results/service";
import { getBranding } from "@/features/setup/profile";
import { getCurrentTerm } from "@/features/setup/terms";

// Figma A03.1 sidebar: "School setup" with its pages underneath. General settings and
// Integrations are not built yet (docs/BACKLOG.md); Online applications (S4), Calendar (S5),
// Attendance (S6), Grading and Notifications are not in Figma (docs/DESIGN-GAPS.md).
const SETUP_LINK: SidebarLink = {
  href: "/setup",
  icon: "sliders",
  label: "School setup",
  children: [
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
};

// Parents (S11, Figma A09.d1 sidebar and A09 mobile bottom nav: Home, Attendance, Results, Fees,
// More). Figma's "Messages" is two-way messaging, not in the plan (docs/DESIGN-GAPS.md).
const PARENT_NAV: SidebarLink[] = [
  { href: "/parent", icon: "home", label: "Home" },
  { href: "/parent/attendance", icon: "attendance", label: "Attendance" },
  { href: "/parent/results", icon: "results", label: "Results" },
  { href: "/parent/fees", icon: "wallet", label: "Fees" },
  { href: "/calendar", icon: "calendar", label: "Calendar" },
  { href: "/parent/notices", icon: "bell", label: "Notices" },
  { href: "/parent/more", icon: "users", label: "More" },
];

const PARENT_TABS: BottomNavTab[] = [
  { href: "/parent", icon: "home", label: "Home" },
  { href: "/parent/attendance", icon: "attendance", label: "Attendance" },
  { href: "/parent/results", icon: "results", label: "Results" },
  { href: "/parent/fees", icon: "wallet", label: "Fees" },
  { href: "/parent/more", icon: "sliders", label: "More" },
];

function sidebarFor(actor: Actor): SidebarLink[] {
  if (isParentOnly(actor)) return PARENT_NAV;
  // Figma A04.1 sidebar: "Users and access" with its pages underneath.
  // Support access is not built yet (docs/BACKLOG.md).
  // Figma A05.1 sidebar: "Pupils and families" with Pupils, Guardians, Families and QR.
  // Enrollments is not built in S3 (docs/BACKLOG.md).
  const pupilLinks: SidebarLink[] = can(actor, "pupils.view")
    ? [
        {
          href: "/pupils",
          icon: "users",
          label: "Pupils and families",
          children: [
            { href: "/pupils", label: "Pupils" },
            { href: "/pupils/guardians", label: "Guardians" },
            { href: "/pupils/families", label: "Families and QR" },
          ],
        },
      ]
    : [];
  // Figma A11.d1 sidebar: "Admissions" (cap icon). Figma also lists Review queue, Entrance
  // tests and Decisions; with the plan's statuses those are filters on the pipeline
  // (docs/DESIGN-GAPS.md).
  const admissionLinks: SidebarLink[] = can(actor, "admissions.view")
    ? [
        {
          href: "/admissions",
          icon: "cap",
          label: "Admissions",
          children: [
            { href: "/admissions", label: "Pipeline" },
            ...(can(actor, "admissions.manage") ? [{ href: "/admissions/new", label: "New application" }] : []),
          ],
        },
      ]
    : [];
  // Figma A19.1 sidebar: "Staff" with Staff list and Add staff.
  const staffLinks: SidebarLink[] = can(actor, "staff.manage")
    ? [
        {
          href: "/staff",
          icon: "cap",
          label: "Staff",
          children: [
            { href: "/staff", label: "Staff list" },
            { href: "/staff/new", label: "Add staff" },
          ],
        },
      ]
    : [];
  // Figma A13.d1 sidebar: "Calendar" with Month view, Events, Approval and Import. Everyone
  // signed in has a calendar (parents see approved events only). Open days is not in Figma
  // (docs/DESIGN-GAPS.md).
  const manageCalendar = can(actor, "calendar.manage");
  const calendarLink: SidebarLink = {
    href: "/calendar",
    icon: "calendar",
    label: "Calendar",
    children: [
      { href: "/calendar", label: "Month view" },
      { href: "/calendar/events", label: "Events" },
      ...(can(actor, "calendar.approve") || manageCalendar ? [{ href: "/calendar/approval", label: "Approval" }] : []),
      ...(manageCalendar
        ? [
            { href: "/calendar/import", label: "Import" },
            { href: "/calendar/open-days", label: "Open days" },
          ]
        : []),
    ],
  };
  // Figma A06 sidebar: "Attendance" with Attendance monitor, Absentees, Corrections (A06.8) and,
  // for a class teacher, Class register (A06.7). Approved absence is not built (BACKLOG); the
  // gate scanner opens full screen at /gate.
  const attendanceChildren = [
    ...(can(actor, "attendance.view")
      ? [
          { href: "/attendance", label: "Attendance monitor" },
          { href: "/attendance/absentees", label: "Absentees" },
        ]
      : []),
    ...(can(actor, "attendance.correct") ? [{ href: "/attendance/corrections", label: "Corrections" }] : []),
    ...(can(actor, "attendance.take") ? [{ href: "/attendance/register", label: "Class register" }] : []),
    ...(can(actor, "attendance.gate") ? [{ href: "/gate", label: "Gate scanner" }] : []),
  ];
  const attendanceLinks: SidebarLink[] = attendanceChildren.length
    ? [{ href: attendanceChildren[0].href, icon: "attendance", label: "Attendance", children: attendanceChildren }]
    : [];
  // Figma A07 sidebar: "Results" with Score entry, Approval and Report schemes. Comments are on
  // the score sheet and the Class comment row (owner's choice); Term schemes, Report generation
  // are later work (BACKLOG).
  const seesApproval = can(actor, "results.approve") || can(actor, "results.edit_any");
  const resultsChildren = [
    ...(can(actor, "scores.enter") || seesApproval ? [{ href: "/results", label: "Score entry" }] : []),
    ...(seesApproval ? [{ href: "/results/approval", label: "Approval" }] : []),
    ...(can(actor, "school.manage") ? [{ href: "/results/schemes", label: "Report schemes" }] : []),
    // S8: everyone who may open report cards (src/features/reports/access.ts decides which classes).
    ...(mayOpenReports(actor) ? [{ href: "/results/reports", label: "Report cards" }] : []),
    // S11 (Figma A07.15): links parents open without signing in.
    ...(mayOpenResultLinks(actor) ? [{ href: "/results/links", label: "Result links" }] : []),
    // S16 (Figma A17.4): mock exams pupils sat in Edupilot Practice, view only.
    ...(mayViewPracticeResults(actor) ? [{ href: "/results/practice", label: "Practice results" }] : []),
  ];
  const resultsLinks: SidebarLink[] = resultsChildren.length
    ? [{ href: resultsChildren[0].href, icon: "results", label: "Results", children: resultsChildren }]
    : [];
  // Figma A18 sidebar: "Data Centre" with Import and Import history (S17: past results only).
  const dataLinks: SidebarLink[] = can(actor, "data.import")
    ? [
        {
          href: "/data/import",
          icon: "download",
          label: "Data Centre",
          children: [
            { href: "/data/import", label: "Import past results" },
            { href: "/data/imports", label: "Import history" },
          ],
        },
      ]
    : [];
  // Figma A10 sidebar: "Promotion" with Promotion run, Class review, Rules and History (S14).
  const promotionLinks: SidebarLink[] = can(actor, "promotion.view")
    ? [
        {
          href: "/promotion",
          icon: "cap",
          label: "Promotion",
          children: [
            { href: "/promotion", label: "Promotion run" },
            { href: "/promotion/review", label: "Class review" },
            { href: "/promotion/rules", label: "Rules" },
            { href: "/promotion/history", label: "History" },
          ],
        },
      ]
    : [];
  // Figma A08 sidebar: "Fees" with Invoices, Fee items, Payments to confirm and Receipts. The
  // lists are tabs of /fees. Adjustments and instalment plans are on each invoice (DESIGN-GAPS).
  const feeChildren = [
    ...(mayOpenInvoices(actor)
      ? [
          { href: "/fees", label: "Invoices" },
          { href: "/fees?tab=confirm", label: "Payments to confirm" },
          { href: "/fees?tab=receipts", label: "Receipts" },
        ]
      : []),
    ...(mayOpenFeeItems(actor) ? [{ href: "/fees/items", label: "Fee items" }] : []),
  ];
  const feeLinks: SidebarLink[] = feeChildren.length ? [{ href: feeChildren[0].href, icon: "wallet", label: "Fees", children: feeChildren }] : [];
  // Figma A14 sidebar: "Notices" with Broadcast, Queue and log and Delivery settings. Messages
  // (two-way) and Templates are not built (DESIGN-GAPS.md).
  const noticeChildren = [
    ...(mayOpenNotices(actor) ? [{ href: "/notices", label: "Broadcast" }] : []),
    ...(can(actor, "notices.send") ? [{ href: "/notices/new", label: "New broadcast" }] : []),
    ...(can(actor, "messages.view") ? [{ href: "/notices/log", label: "Queue and log" }] : []),
    ...(can(actor, "school.manage") ? [{ href: "/setup/notifications", label: "Delivery settings" }] : []),
  ];
  const noticeLinks: SidebarLink[] = noticeChildren.length ? [{ href: noticeChildren[0].href, icon: "bell", label: "Notices", children: noticeChildren }] : [];
  // Figma A12 sidebar: Transport with its six pages (S12), each shown by role (transport/access.ts).
  const transportChildren = transportMenu(actor);
  const transportLinks: SidebarLink[] = transportChildren.length
    ? [{ href: transportChildren[0].href, icon: "bus", label: "Transport", children: transportChildren }]
    : [];
  const setup = [
    // Figma A01 sidebar: Home (the role dashboard, S13) comes first.
    { href: "/", icon: "home" as const, label: "Home" },
    ...pupilLinks,
    ...attendanceLinks,
    ...resultsLinks,
    ...promotionLinks,
    ...feeLinks,
    ...noticeLinks,
    ...transportLinks,
    ...admissionLinks,
    calendarLink,
    ...staffLinks,
    ...dataLinks,
    ...(can(actor, "school.manage") ? [SETUP_LINK] : []),
    // A staff member who is also a parent at the school (S11).
    ...(mayUsePortal(actor) ? [{ href: "/parent", icon: "home" as const, label: "My children" }] : []),
  ];
  if (can(actor, "users.view")) {
    return [
      ...setup,
      {
        href: "/access/users",
        icon: "shield",
        label: "Users and access",
        children: [
          { href: "/access/users", label: "Users" },
          { href: "/access/groups", label: "Groups" },
          { href: "/access/permissions", label: "Permissions matrix" },
          ...(can(actor, "audit.view") ? [{ href: "/access/audit", label: "Audit log" }] : []),
          { href: "/account/sessions", label: "Sessions" },
          { href: "/account/password", label: "Password" },
        ],
      },
    ];
  }
  const links: SidebarLink[] = [...setup];
  if (can(actor, "audit.view")) {
    links.push({ href: "/access/audit", icon: "shield", label: "Audit log" });
  }
  links.push({ href: "/account/sessions", icon: "clock", label: "Your sessions" });
  links.push({ href: "/account/password", icon: "lock", label: "Password" });
  return links;
}

function bottomNavFor(actor: Actor): BottomNavTab[] {
  if (isParentOnly(actor)) return PARENT_TABS;
  const tabs: BottomNavTab[] = [{ href: "/", icon: "home", label: "Home" }];
  if (can(actor, "attendance.gate")) tabs.push({ href: "/gate", icon: "qr", label: "Gate" });
  if (can(actor, "attendance.take")) tabs.push({ href: "/attendance/register", icon: "attendance", label: "Register" });
  if (can(actor, "attendance.view")) tabs.push({ href: "/attendance", icon: "attendance", label: "Attendance" });
  if (can(actor, "results.approve")) tabs.push({ href: "/results/approval", icon: "results", label: "Results" });
  else if (can(actor, "scores.enter")) tabs.push({ href: "/results", icon: "results", label: "Results" });
  if (mayOpenInvoices(actor)) tabs.push({ href: "/fees", icon: "wallet", label: "Fees" });
  if (mayOpenNotices(actor)) tabs.push({ href: "/notices", icon: "bell", label: "Notices" });
  if (can(actor, "pupils.view")) tabs.push({ href: "/pupils", icon: "users", label: "Pupils" });
  if (can(actor, "admissions.view")) tabs.push({ href: "/admissions", icon: "cap", label: "Admissions" });
  tabs.push({ href: "/calendar", icon: "calendar", label: "Calendar" });
  if (can(actor, "school.manage")) tabs.push({ href: "/setup", icon: "sliders", label: "Setup" });
  if (can(actor, "users.view")) {
    tabs.push({ href: "/access/users", icon: "shield", label: "Users" });
    tabs.push({ href: "/access/permissions", icon: "lock", label: "Permissions" });
  }
  if (can(actor, "audit.view")) tabs.push({ href: "/access/audit", icon: "shield", label: "Audit" });
  tabs.push({ href: "/account/sessions", icon: "clock", label: "Sessions" });
  // A phone bottom bar holds five tabs at most (Figma 2049:262); the rest stay in the menu.
  return tabs.slice(0, 5);
}

export default async function SignedInLayout({ children }: LayoutProps<"/">) {
  const actor = await requireActor();
  // The school's theme and open term show on every page for everyone in the school.
  const [branding, term] = await Promise.all([getBranding(actor.schoolId), getCurrentTerm(actor.schoolId)]);

  return (
    <ToastProvider>
      <AppShell
        schoolName={actor.schoolName}
        user={{
          name: actor.fullName,
          role: actor.groups.map((g) => g.name).join(", ") || "No group yet",
        }}
        nav={sidebarFor(actor)}
        bottomNav={bottomNavFor(actor)}
        signOutAction={signOutAction}
        theme={branding.theme}
        contextChip={term?.label}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
