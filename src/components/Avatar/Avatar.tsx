// Usage: <Avatar name="Grace Adeyemi" />  → shows "GA". <Avatar name="Grace Adeyemi" size={32} />
// Figma: Avatar 2024:33 (40 px, brand-tinted circle with initials). No photo variant in Figma.
import styles from "./Avatar.module.css";

type AvatarProps = {
  name: string;
  size?: number;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

export function Avatar({ name, size = 40 }: AvatarProps) {
  return (
    <span
      className={styles.avatar}
      style={{ width: size, height: size }}
      role="img"
      aria-label={name}
    >
      {initials(name)}
    </span>
  );
}
