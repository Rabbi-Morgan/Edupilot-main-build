// The school's bank account, shown to parents (brief 14.2: "the school's account number is
// displayed to the parent"). Used on Fees, on Results under the fee block, and on result links.
import styles from "./portal.module.css";

type Bank = { schoolName: string; bankName: string; accountName: string; accountNumber: string };

export function BankDetails({ bank }: { bank: Bank }) {
  if (!bank.accountNumber) {
    return (
      <div className={styles.card}>
        <p className={styles.meta}>Please contact {bank.schoolName || "the school"} for its bank details.</p>
      </div>
    );
  }
  return (
    <div className={styles.card}>
      <p className={styles.cardTitle}>Pay by bank transfer</p>
      <dl className={styles.bank}>
        <dt>Bank</dt>
        <dd>{bank.bankName}</dd>
        <dt>Account name</dt>
        <dd>{bank.accountName}</dd>
        <dt>Account number</dt>
        <dd className={styles.mono}>{bank.accountNumber}</dd>
      </dl>
    </div>
  );
}
