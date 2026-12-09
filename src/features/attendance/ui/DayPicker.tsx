// "Show another day" for the monitor and the absentee list: a plain GET form, so the chosen
// day is in the address and can be bookmarked or shared.
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import styles from "./attendance.module.css";

export function DayPicker({ day, max }: { day: string; max: string }) {
  return (
    <form method="get" className={styles.dayPicker}>
      <Input label="Day" type="date" name="day" defaultValue={day} max={max} />
      <Button type="submit" variant="secondary">
        Show
      </Button>
    </form>
  );
}
