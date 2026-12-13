"use client";
// "Draw or upload" (Figma A07.22 / A07.23): draw with a finger, pen or mouse, or upload an
// image; "How it prints" shows the line as it will appear on report cards. Saved as a PNG with
// a clear background, trimmed to the ink, at most 60 KB.
import { useActionState, useEffect, useRef, useState, startTransition, type PointerEvent } from "react";
import { Button } from "@/components/Button/Button";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { saveSignatureAction } from "../actions";
import styles from "./signature.module.css";

const WIDTH = 900;
const HEIGHT = 240;

export function SignaturePad({ name, role, current }: { name: string; role: string; current: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [preview, setPreview] = useState<string | null>(current);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string>();
  const [state, run, pending] = useActionState<FormState, FormData>(saveSignatureAction, {});

  const ctx = () => canvas.current!.getContext("2d")!;

  // Start from the saved signature, so "Save" without changes keeps it.
  useEffect(() => {
    if (!current) return;
    const img = new Image();
    img.onload = () => ctx().drawImage(img, 0, 0, Math.min(WIDTH, img.width), Math.min(HEIGHT, img.height));
    img.src = current;
  }, [current]);

  function point(e: PointerEvent<HTMLCanvasElement>) {
    const box = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - box.left) * WIDTH) / box.width, y: ((e.clientY - box.top) * HEIGHT) / box.height };
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    drawing.current = true;
    canvas.current!.setPointerCapture(e.pointerId);
    const p = point(e);
    const c = ctx();
    c.lineWidth = 4;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = getComputedStyle(canvas.current!).color;
    c.beginPath();
    c.moveTo(p.x, p.y);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const p = point(e);
    ctx().lineTo(p.x, p.y);
    ctx().stroke();
  }
  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    setDirty(true);
    setPreview(trimmed()?.toDataURL("image/png") ?? null);
  }
  function clear() {
    ctx().clearRect(0, 0, WIDTH, HEIGHT);
    setPreview(null);
    setDirty(true);
  }
  function upload(file: File | undefined) {
    setError(undefined);
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return setError("Choose a PNG or JPG image.");
    if (file.size > 5 * 1024 * 1024) return setError("Choose an image up to 5 MB.");
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(WIDTH / img.width, HEIGHT / img.height, 1);
      ctx().clearRect(0, 0, WIDTH, HEIGHT);
      ctx().drawImage(img, (WIDTH - img.width * scale) / 2, (HEIGHT - img.height * scale) / 2, img.width * scale, img.height * scale);
      setDirty(true);
      setPreview(trimmed()?.toDataURL("image/png") ?? null);
    };
    img.src = URL.createObjectURL(file);
  }

  // The ink only, with a small margin, so it sits on the card's line.
  function trimmed(): HTMLCanvasElement | null {
    const data = ctx().getImageData(0, 0, WIDTH, HEIGHT).data;
    let [left, top, right, bottom] = [WIDTH, HEIGHT, -1, -1];
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        if (data[(y * WIDTH + x) * 4 + 3] > 0) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
    if (right < 0) return null;
    const pad = 6;
    const out = document.createElement("canvas");
    out.width = Math.min(WIDTH, right - left + pad * 2);
    out.height = Math.min(HEIGHT, bottom - top + pad * 2);
    out.getContext("2d")!.drawImage(canvas.current!, left - pad, top - pad, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  function save() {
    setError(undefined);
    const out = trimmed();
    if (!out) return setError("Draw or upload your signature first.");
    out.toBlob((blob) => {
      if (!blob) return setError("The signature could not be read. Draw it again.");
      const form = new FormData();
      form.set("signature", new File([blob], "signature.png", { type: "image/png" }));
      startTransition(() => run(form));
      setDirty(false);
    }, "image/png");
  }

  return (
    <div className={styles.stack}>
      <h2 className={styles.label}>Draw or upload</h2>
      <div className={styles.padBox}>
        <canvas
          ref={canvas}
          width={WIDTH}
          height={HEIGHT}
          className={styles.pad}
          aria-label="Signature pad: draw your signature"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        {!preview && <p className={styles.hint}>Draw with your finger, a pen or a mouse</p>}
      </div>
      <div className={styles.row}>
        <Button type="button" variant="secondary" onClick={clear}>
          Clear
        </Button>
        <label className={styles.upload}>
          <input type="file" accept="image/png,image/jpeg" onChange={(e) => upload(e.target.files?.[0])} />
          Upload image
        </label>
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save signature"}
        </Button>
      </div>
      {(error || state.error) && (
        <p className={styles.error} role="alert">
          {error || state.error}
        </p>
      )}
      {!dirty && !error && state.message && (
        <p className={styles.saved} role="status">
          {state.message}
        </p>
      )}
      <h2 className={styles.label}>How it prints</h2>
      <div className={styles.printBox}>
        <div className={styles.line}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the signature being drawn */}
          {preview ? <img src={preview} alt="Your signature" className={styles.lineImage} /> : <span className={styles.lineName}>{name}</span>}
        </div>
        <p className={styles.role}>{role}</p>
      </div>
    </div>
  );
}
