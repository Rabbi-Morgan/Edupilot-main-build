// Layout for every signed-in page: checks there is a signed-in person, then draws the
// AppShell with the menu this person may use (src/features/navigation/menu.ts). Each page
// still checks its own permission (requirePermission) — hiding a menu link is not protection.
// The (app) folder name is in brackets, so it groups pages without adding to the URL.
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { AppShell } from "@/components/AppShell/AppShell";
import { ToastProvider } from "@/components/Toast/Toast";
import { signOutAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { bottomNavFor, menuFor } from "@/features/navigation/menu";
import { getBranding } from "@/features/setup/profile";
import { getCurrentTerm } from "@/features/setup/terms";
import { can } from "@/features/permissions/actor";
import { formatDay } from "@/lib/format";

export default async function SignedInLayout({ children }: LayoutProps<"/">) {
  const actor = await requireActor();
  // Suspended by the platform owner: only an already signed-in gate phone keeps working.
  if (actor.school.status === "suspended") redirect(can(actor, "attendance.gate") ? "/gate" : "/school-suspended");
  const showGraceBanner = actor.school.status === "grace" && actor.groups.some((g) => g.key === "administrator");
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
        nav={menuFor(actor)}
        bottomNav={bottomNavFor(actor)}
        signOutAction={signOutAction}
        theme={branding.theme}
        // The logo from School profile; ?v= changes when a new one is uploaded.
        logoUrl={branding.hasLogo ? `/school/logo?v=${branding.logoVersion}` : null}
        contextChip={term?.label}
        // Sidebar collapse and open modules are remembered for this person on this browser.
        rememberAs={actor.userId}
      >
        {showGraceBanner && (
          <AlertBanner tone="warning" title="Your Edupilot licence has lapsed">
            Sign-in keeps working until {formatDay(actor.school.graceEndsOn)}. Please renew to keep the school running.
          </AlertBanner>
        )}
        {children}
      </AppShell>
    </ToastProvider>
  );
}
