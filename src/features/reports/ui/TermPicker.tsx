// Term picker for report cards: a plain GET form, so it works without JavaScript.
import { Button } from "@/components/Button/Button";
import { Select } from "@/components/Select/Select";
import styles from "@/features/pupils/ui/people.module.css";
import type { ReportTerm } from "../access";

export function TermPicker({ terms, current }: { terms: ReportTerm[]; current: string }) {
  return (
    <form className={styles.search}>
      <Select label="Term" name="term" defaultValue={current} options={terms.map((t) => ({ value: t.id, label: t.label }))} />
      <Button type="submit" variant="secondary">
        Show
      </Button>
    </form>
  );
}
