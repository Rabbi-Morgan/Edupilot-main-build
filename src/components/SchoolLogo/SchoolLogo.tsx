"use client";
// Usage: <SchoolLogo name="Wakefield International School" src="/school/logo?v=…" size={28} />
// The logo the Administrator uploads on School profile. With no logo, or if the image fails to
// load, a tile in the school's brand colour shows its initials (up to three letters). Width
// and height are fixed so nothing moves while the image loads.
import { useEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { schoolInitials } from "./initials";
import styles from "./SchoolLogo.module.css";

type SchoolLogoProps = {
  name: string;
  // Leave out (or null) when the school has no logo.
  src?: string | null;
  // In px. Printed cards pass className instead, to size it in mm.
  size?: number;
  className?: string;
};

// An <img> that finished loading with no picture has failed. Checked after the page wakes up,
// because an error that happened before React was ready never reaches onError.
export function imageFailed(img: Pick<HTMLImageElement, "complete" | "naturalWidth"> | null): boolean {
  return Boolean(img && img.complete && img.naturalWidth === 0);
}

// What is drawn, without the loading state, so tests can check both looks.
export function SchoolLogoView({ name, src, size, className, failed, onError, imgRef }: SchoolLogoProps & {
  failed?: boolean;
  onError?: () => void;
  imgRef?: Ref<HTMLImageElement>;
}) {
  const box: CSSProperties | undefined = size ? { width: size, height: size } : undefined;
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- our own logo route, already small; next/image adds nothing here
      <img
        ref={imgRef}
        className={`${styles.logo} ${className ?? ""}`}
        src={src}
        alt={name}
        width={size}
        height={size}
        style={box}
        onError={onError}
      />
    );
  }
  return (
    <span
      className={`${styles.logo} ${styles.initials} ${className ?? ""}`}
      style={size ? { ...box, fontSize: Math.round(size * 0.38) } : undefined}
      role="img"
      aria-label={name}
    >
      {schoolInitials(name)}
    </span>
  );
}

export function SchoolLogo(props: SchoolLogoProps) {
  // Remember which address failed, so a newly uploaded logo (new ?v=) is tried again.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const src = props.src ?? null;

  useEffect(() => {
    if (src && imageFailed(img.current)) setFailedSrc(src);
  }, [src]);

  return <SchoolLogoView {...props} failed={src !== null && failedSrc === src} onError={() => setFailedSrc(src)} imgRef={img} />;
}
