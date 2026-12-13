"use client";
// Pupil photo (Figma A05.4 "Pupil photo"): Take photo (phone camera) or Choose file.
// The browser crops the picture to a square and saves it as a 400 × 400 JPEG under
// 120 KB, as the Figma note says, so the server never resizes images (no image library).
// The result is put into a hidden file input called "photo" that the form sends.
import { useRef, useState } from "react";
import { Button } from "@/components/Button/Button";
import styles from "./people.module.css";

const SIZE = 400;
const TARGET_BYTES = 120 * 1024;

// Also used by bulk photos on Import pupils (PhotoImport).
export async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  if (bitmap.width < 300 || bitmap.height < 300) throw new Error("The photo must be at least 300 × 300 px.");
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  // Lower the quality step by step until it fits.
  for (const quality of [0.85, 0.75, 0.65, 0.5, 0.4]) {
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg", quality));
    if (blob.size <= TARGET_BYTES || quality === 0.4) return blob;
  }
  throw new Error("Could not make the photo small enough.");
}

export function PhotoPicker({ currentUrl, name }: { currentUrl: string | null; name: string }) {
  const sendInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentUrl);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState<string>();

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(undefined);
    if (!/^image\/(jpeg|png)$/.test(file.type)) return setError("Choose a JPG or PNG photo.");
    if (file.size > 5 * 1024 * 1024) return setError("Choose a photo up to 5 MB.");
    try {
      const blob = await toSquareJpeg(file);
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" }));
      sendInput.current!.files = transfer.files;
      setPreview(URL.createObjectURL(blob));
      setRemoved(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That photo could not be read.");
    }
  };

  const remove = () => {
    sendInput.current!.value = "";
    setPreview(null);
    setRemoved(true);
  };

  return (
    <div className={styles.form}>
      <div className={styles.photoBox}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or our own photo route */}
        {preview ? <img src={preview} alt={`Photo of ${name || "the pupil"}`} /> : "No photo"}
      </div>
      <div className={styles.formActions} style={{ justifyContent: "center" }}>
        <Button variant="secondary" onClick={() => cameraInput.current?.click()}>
          Take photo
        </Button>
        <Button variant="secondary" onClick={() => fileInput.current?.click()}>
          Choose file
        </Button>
        {preview && (
          <Button variant="ghost" onClick={remove}>
            Remove
          </Button>
        )}
      </div>
      <p className={`${styles.muted} ${styles.center}`}>
        JPG or PNG. Upload up to 5 MB, at least 300 × 300 px. Saved as a 400 × 400 px square, under 120 KB.
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <input ref={sendInput} type="file" name="photo" hidden aria-hidden tabIndex={-1} />
      {removed && <input type="hidden" name="removePhoto" value="1" />}
      <input ref={fileInput} type="file" accept="image/jpeg,image/png" hidden aria-label="Choose photo file" onChange={(e) => pick(e.target.files?.[0])} />
      <input
        ref={cameraInput}
        type="file"
        accept="image/jpeg,image/png"
        capture="user"
        hidden
        aria-label="Take photo"
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  );
}
