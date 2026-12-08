// Usage: <Avatar name="Grace Adeyemi" />  → shows "GA". <Avatar name="Grace Adeyemi" size={32} />
// Figma: Avatar 2024:33 (40 px, brand-tinted circle with initials). No photo variant in
// Figma; with `photoUrl` (S3 pupil photos) the photo fills the same circle.
import styles from "./Avatar.module.css";

type AvatarProps = {
  name: string;
  size?: number;
  photoUrl?: string | null;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

export function Avatar({ name, size = 40, photoUrl }: AvatarProps) {
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- served by our own route at its final size
      <img className={styles.avatar} src={photoUrl} alt={name} width={size} height={size} style={{ objectFit: "cover" }} />
    );
  }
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
