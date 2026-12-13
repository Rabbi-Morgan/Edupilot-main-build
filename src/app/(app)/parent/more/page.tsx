// /parent/more — the parent's profile and everything else (role matrix A09 "Profile and
// notifications"; the "More" tab of Figma A09 mobile). Not drawn in Figma (docs/DESIGN-GAPS.md):
// built from the A09 card style. Own phone and email (audited, the office is told), each
// child's class and teachers (names only), bus route (S12), and links to calendar, notices,
// signed-in devices and sign out. Per-parent channel switches are later work (docs/BACKLOG.md).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Avatar } from "@/components/Avatar/Avatar";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { signOutAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { getParentProfile } from "@/features/portal/account";
import { updateMyContactAction } from "@/features/portal/actions";
import { mayUsePortal, photoUrlFor } from "@/features/portal/children";
import styles from "@/features/portal/ui/portal.module.css";

export const metadata: Metadata = { title: "More · Edupilot" };

export default async function ParentMorePage() {
  const actor = await requireActor();
  if (!mayUsePortal(actor)) redirect("/no-access");
  const profile = await getParentProfile(actor);

  return (
    <div className={styles.page}>
      <div>
        <h1 className={styles.greeting}>{profile.name}</h1>
        <p className={styles.lead}>Parent · {actor.schoolName}</p>
      </div>

      <section className={styles.card} aria-labelledby="contact-title">
        <h2 id="contact-title" className={styles.cardTitle}>
          Your contact details
        </h2>
        <p className={styles.meta}>The school sends absence messages and notices here. When you change them, the school office is told.</p>
        <ActionForm action={updateMyContactAction} submitLabel="Save details" className={styles.form}>
          <Input label="Phone" name="phone" required inputMode="tel" autoComplete="tel" defaultValue={profile.phone} />
          <Input label="Email" name="email" type="email" required autoComplete="email" defaultValue={profile.email} helper="You sign in with this email." />
        </ActionForm>
      </section>

      <h2 className={styles.sectionTitle}>Your children</h2>
      {profile.children.length === 0 && <p className={styles.empty}>No children on record.</p>}
      {profile.children.map(({ child, classTeacher, subjects, bus }) => (
        <section key={child.id} className={styles.card} aria-label={child.name}>
          <div className={styles.cardHead}>
            <Avatar name={child.name} size={52} photoUrl={child.photoVersion ? photoUrlFor(child.id, child.photoVersion) : undefined} />
            <div>
              <p className={styles.name}>{child.name}</p>
              <p className={styles.meta}>
                {child.className} · <span className={styles.mono}>{child.admissionNumber}</span>
              </p>
            </div>
          </div>
          <ul className={styles.list}>
            <li className={styles.row}>
              <span className={styles.rowMeta}>Class teacher</span>
              <span className={styles.rowTitle}>{classTeacher || "Not assigned yet"}</span>
            </li>
            {subjects.map((s) => (
              <li key={s.subject} className={styles.row}>
                <span className={styles.rowMeta}>{s.subject}</span>
                <span className={styles.rowTitle}>{s.teacher}</span>
              </li>
            ))}
            <li className={styles.row}>
              <span className={styles.rowMeta}>Bus route and zone</span>
              <span className={styles.rowTitle}>{bus ? `${bus.routeName} · ${bus.zoneName}` : "Not on a school bus"}</span>
            </li>
            {bus && (
              <li className={styles.row}>
                <span className={styles.rowMeta}>Stop</span>
                <span className={styles.rowTitle}>
                  {[bus.stopName, bus.morningAt && `pick-up ${bus.morningAt}`, bus.afternoonAt && `drop-off ${bus.afternoonAt}`].filter(Boolean).join(" · ")}
                </span>
              </li>
            )}
          </ul>
        </section>
      ))}

      <section className={styles.card} aria-label="More">
        <div className={styles.links}>
          <Link href="/calendar" className={styles.textLink}>
            School calendar
          </Link>
          <Link href="/parent/notices" className={styles.textLink}>
            Notices
          </Link>
          <Link href="/account/sessions" className={styles.textLink}>
            Signed-in devices
          </Link>
          <Link href="/account/password" className={styles.textLink}>
            Change password
          </Link>
        </div>
        <form action={signOutAction}>
          <Button type="submit" variant="secondary">
            Sign out
          </Button>
        </form>
      </section>
    </div>
  );
}
