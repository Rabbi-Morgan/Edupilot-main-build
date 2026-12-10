// The practice team's pages (Figma Q07–Q12, "PRACTICE TEAM" sidebar). Only editors get in;
// every service checks again. S16 adds Mock exams (the mock builder) and Codes and batches
// (Q10). Users and analytics (Q11) is in docs/BACKLOG.md.
import type { ReactNode } from "react";
import { AppShell, type BottomNavTab, type SidebarLink } from "@/components/AppShell/AppShell";
import { signOutAction } from "@/features/practice/actions";
import { requireEditor } from "@/features/practice/session";

const NAV: SidebarLink[] = [
  { href: "/practice/team/questions", icon: "book", label: "Question bank" },
  { href: "/practice/team/formats", icon: "sliders", label: "Exam formats" },
  { href: "/practice/team/import", icon: "plus", label: "Question import" },
  { href: "/practice/team/mocks", icon: "clock", label: "Mock exams" },
  { href: "/practice/team/codes", icon: "qr", label: "Codes and batches" },
  { href: "/practice/team/passages", icon: "results", label: "Passages" },
  { href: "/practice/team/schools", icon: "school", label: "School link" },
];
// Phones have room for five tabs; Exam formats and Passages stay in the menu.
const TABS: BottomNavTab[] = NAV.filter((n) => !["/practice/team/formats", "/practice/team/passages"].includes(n.href)).map(({ href, icon, label }) => ({ href, icon, label }));

export default async function PracticeTeamLayout({ children }: { children: ReactNode }) {
  const editor = await requireEditor();
  return (
    <AppShell schoolName="Practice team" user={{ name: editor.fullName, role: "Editor" }} nav={NAV} bottomNav={TABS} signOutAction={signOutAction}>
      {children}
    </AppShell>
  );
}
