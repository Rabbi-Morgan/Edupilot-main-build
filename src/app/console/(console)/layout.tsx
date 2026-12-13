// Every signed-in Platform Console page (Figma P01–P04). requireOwner() checks the console's own
// cookie on the server; a school account has no such cookie, so it is sent to the console
// sign-in, whatever its permissions in its school. Every service checks the owner again.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell, type BottomNavTab, type SidebarLink } from "@/components/AppShell/AppShell";
import { getEnv } from "@/config/env";
import { consoleSignOutAction } from "@/features/platform/actions";
import { requireOwner } from "@/features/platform/session";

export const metadata: Metadata = { title: "Platform Console · Edupilot", robots: { index: false } };

const NAV: SidebarLink[] = [
  {
    key: "console-schools",
    href: "/console/schools",
    icon: "school",
    label: "Schools",
    children: [
      { href: "/console/schools", label: "All schools" },
      { href: "/console/schools/new", label: "Add school" },
      { href: "/console/schools/import", label: "Import schools" },
      { href: "/console/schools?status=onboarding", label: "Onboarding" },
      { href: "/console/schools?status=suspended", label: "Suspended" },
    ],
  },
  {
    key: "console-licences",
    href: "/console/licences",
    icon: "wallet",
    label: "Licences",
    children: [
      { href: "/console/licences", label: "Renewals" },
      { href: "/console/licences/invoices", label: "Invoices" },
    ],
  },
  { key: "console-support", href: "/console/support", icon: "lock", label: "Support access" },
  {
    key: "console-operations",
    href: "/console/operations",
    icon: "sliders",
    label: "Operations",
    children: [
      { href: "/console/operations", label: "System health" },
      { href: "/console/operations/backups", label: "Backups and drills" },
      { href: "/console/operations/releases", label: "Releases" },
      { href: "/console/operations/hosting", label: "Hosting and alerts" },
    ],
  },
  {
    key: "console-audit",
    href: "/console/audit",
    icon: "book",
    label: "Platform audit",
    children: [
      { href: "/console/audit", label: "Console actions" },
      { href: "/console/audit/security", label: "Owner security" },
    ],
  },
  {
    key: "console-data",
    href: "/console/data",
    icon: "download",
    label: "Data and erasure",
    children: [
      { href: "/console/data", label: "Exports" },
      { href: "/console/data/erasure", label: "Erasure requests" },
    ],
  },
];

const TABS: BottomNavTab[] = [
  { href: "/console/schools", icon: "school", label: "Schools" },
  { href: "/console/licences", icon: "wallet", label: "Licences" },
  { href: "/console/support", icon: "lock", label: "Support" },
  { href: "/console/operations", icon: "sliders", label: "Operations" },
];

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const owner = await requireOwner();
  return (
    <AppShell
      schoolName="Platform Console"
      // Figma: "Owner · 2-step sign-in on". Every console session has passed the second step.
      user={{ name: owner.fullName, role: `${owner.role === "owner" ? "Owner" : "Support"} · 2-step sign-in on` }}
      nav={NAV}
      bottomNav={TABS}
      contextChip={getEnv().IS_PRODUCTION ? "Production" : "Development"}
      signOutAction={consoleSignOutAction}
      sidebarTone="dark"
      accordion
      rememberAs={`console-${owner.id}`}
    >
      {children}
    </AppShell>
  );
}
