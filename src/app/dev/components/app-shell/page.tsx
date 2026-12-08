// /dev/components/app-shell — the AppShell layout with placeholder content, so it can be
// checked at desktop and phone widths. Development only. Nav labels are placeholders;
// the real menu per role is built in S1/S13. Layout follows Figma A01 (2025:2, 2025:205).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell/AppShell";
import { OfflineIndicator } from "@/components/OfflineIndicator/OfflineIndicator";
import { StatCard } from "@/components/StatCard/StatCard";

export const metadata: Metadata = { title: "AppShell · Edupilot" };

export default function AppShellPreview() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <AppShell
      schoolName="Wakefield International School"
      user={{ name: "Grace Adeyemi", role: "Director" }}
      title="Home"
      subtitle="Preview only"
      searchPlaceholder="Search"
      topBarExtras={<OfflineIndicator online lastSynced="14:02" />}
      nav={[
        { href: "#home", icon: "home", label: "Home", active: true },
        { href: "#pupils", icon: "users", label: "Pupils" },
        { href: "#attendance", icon: "attendance", label: "Attendance" },
        { href: "#results", icon: "results", label: "Results" },
        { href: "#fees", icon: "wallet", label: "Fees" },
        {
          href: "#setup",
          icon: "sliders",
          label: "Setup",
          children: [
            { href: "#setup-classes", label: "Classes" },
            { href: "#setup-subjects", label: "Subjects" },
          ],
        },
      ]}
      bottomNav={[
        { href: "#home", icon: "home", label: "Home", active: true },
        { href: "#pupils", icon: "users", label: "Pupils" },
        { href: "#fees", icon: "wallet", label: "Fees" },
        { href: "#setup", icon: "sliders", label: "Setup" },
      ]}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        <StatCard label="Placeholder" value="—" />
        <StatCard label="Placeholder" value="—" />
      </div>
    </AppShell>
  );
}
