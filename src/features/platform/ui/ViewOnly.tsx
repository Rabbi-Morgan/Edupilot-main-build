// Shown to a Support account on a page that only changes things. Support views and acknowledges
// only (plan S19); the server refuses their changes in any case (assertOwnerRole).
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import styles from "./console.module.css";

export function ViewOnly({ title }: { title: string }) {
  return (
    <div className={styles.page}>
      <PageHeader title={title} />
      <AlertBanner tone="info" title="Your Support account can view the console but not change anything">
        Ask a platform owner to do this.
      </AlertBanner>
    </div>
  );
}
