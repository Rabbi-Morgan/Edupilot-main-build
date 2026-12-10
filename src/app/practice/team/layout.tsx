// The practice team's pages (Figma Q07–Q12, "PRACTICE TEAM" sidebar). Only editors get in;
// every service checks again. Codes and batches (Q10) and Users and analytics (Q11) belong
// to S16 (docs/DESIGN-GAPS.md).
import type { ReactNode } from "react";
import { AppShell, type BottomNavTab, type SidebarLink } from "@/components/AppShell/AppShell";
import { signOutAction } from "@/features/practice/actions";
import { requireEditor } from "@/features/practice/session";

const NAV: SidebarLink[] = [
  { href: "/practice/team/questions", icon: "book", label: "Question bank" },
  { href: "/practice/team/formats", icon: "sliders", label: "Exam formats" },
  { href: "/practice/team/import", icon: "plus", label: "Question import" },
  { href: "/practice/team/passages", icon: "results", label: "Passages" },
  { href: "/practice/team/schools", icon: "school", label: "School link" },
];
const TABS: BottomNavTab[] = NAV.map(({ href, icon, label }) => ({ href, icon, label }));

export default async function PracticeTeamLayout({ children }: { children: ReactNode }) {
  const editor = await requireEditor();
  return (
    <AppShell schoolName="Practice team" user={{ name: editor.fullName, role: "Editor" }} nav={NAV} bottomNav={TABS} signOutAction={signOutAction}>
      {children}
    </AppShell>
  );
}
