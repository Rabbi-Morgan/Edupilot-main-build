// Usage: <OfflineIndicator online lastSynced="14:02" />
//        <OfflineIndicator online={false} detail="3 scans waiting" />
// Display only: the caller decides whether the device is online (S6 gate/attendance work
// will wire it to real sync state). Figma: Offline Indicator 2024:101.
import { Icon } from "../Icon/Icon";
import styles from "./OfflineIndicator.module.css";

type OfflineIndicatorProps = {
  online: boolean;
  lastSynced?: string;
  // Extra words after "Offline", e.g. "3 scans waiting".
  detail?: string;
};

export function OfflineIndicator({ online, lastSynced, detail }: OfflineIndicatorProps) {
  if (online) {
    return (
      <span className={`${styles.pill} ${styles.online}`} role="status">
        <span className={styles.dot} aria-hidden="true" />
        Online{lastSynced ? ` · synced ${lastSynced}` : ""}
      </span>
    );
  }
  return (
    <span className={`${styles.pill} ${styles.offline}`} role="status">
      <Icon name="wifiOff" size={16} />
      Offline{detail ? ` · ${detail}` : ""}
    </span>
  );
}
