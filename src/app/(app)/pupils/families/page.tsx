// /pupils/families — "Families and QR" (sidebar item in Figma A05.1; no frame of its own,
// docs/DESIGN-GAPS.md). One card per family with its gate QR code, guardians and children.
// Printing the page (Ctrl+P) gives a sheet of family cards to cut out.
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requirePermission } from "@/features/auth/current-user";
import { familyQrPayload, listFamilies, qrSvg } from "@/features/pupils/families";
import styles from "@/features/pupils/ui/people.module.css";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Families and QR · Edupilot" };

export default async function FamiliesPage({ searchParams }: PageProps<"/pupils/families">) {
  const actor = await requirePermission("pupils.view");
  const q = (await searchParams).q;
  const search = typeof q === "string" ? q : "";
  const families = await listFamilies(actor, { search });
  const shown = families.filter((f) => f.children.length > 0).slice(0, 200);
  const qrs = await Promise.all(shown.map((f) => qrSvg(familyQrPayload(f.qrToken))));

  return (
    <div className={styles.page}>
      <PageHeader
        title="Families and QR"
        subtitle="One gate QR card per family. Whoever collects the children shows it at the gate."
      />
      <form className={`${styles.search} ${styles.noPrint}`} role="search">
        <Input label="Search families" name="q" placeholder="Family, guardian, phone or child" defaultValue={search} />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {shown.length === 0 && <p className={styles.cardText}>No families {search ? "match" : "yet"}.</p>}
      {families.length > 200 && <p className={styles.muted}>Showing the first 200. Search to find others.</p>}
      <div className={styles.familyGrid}>
        {shown.map((f, i) => (
          <article key={f.id} className={styles.familyCard} aria-label={f.name}>
            <div className={styles.qr} dangerouslySetInnerHTML={{ __html: qrs[i] }} />
            <div className={styles.stack} style={{ gap: 8 }}>
              <h2 className={styles.cardTitle}>{f.name}</h2>
              <div>
                {f.children.map((c) => (
                  <p key={c.id} className={styles.personMeta}>
                    <Link href={`/pupils/${c.id}`} className={styles.personName}>
                      {c.name}
                    </Link>{" "}
                    · {c.className ?? "No class"}
                  </p>
                ))}
              </div>
              <div>
                {f.guardians.map((g) => (
                  <p key={g.id} className={styles.personMeta}>
                    {g.fullName} · {formatPhone(g.phone)}
                  </p>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
