// Shown when a parent account has no active children on record (e.g. the guardian's email was
// changed by the office, or the children have left).
import styles from "./portal.module.css";

export function NoChildren() {
  return (
    <div className={styles.card}>
      <p className={styles.cardTitle}>No children found</p>
      <p className={styles.meta}>
        The school has no pupils linked to your email address. If this is wrong, please contact the school office.
      </p>
    </div>
  );
}
