// S26. Shown at <name>.edu-pilot.net when no school has that address (and none had it recently).
import styles from "./NoSchoolHere.module.css";

export function NoSchoolHere({ findUrl }: { findUrl: string }) {
  return (
    <div className={styles.page}>
      <main className={styles.box}>
        <h1 className={styles.title}>No school at this address</h1>
        <p className={styles.text}>
          Check the address your school gave you, or <a href={findUrl}>find your school by name</a>.
        </p>
      </main>
    </div>
  );
}
