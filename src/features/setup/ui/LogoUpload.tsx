"use client";
// Logo upload (Figma A03.1 "Logo and branding"). The file is sent as soon as it is chosen,
// separately from the profile form, so a 2 MB file is not re-sent with every save.
// The file input has no name, so the surrounding profile form does not send it.
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { Icon } from "@/components/Icon/Icon";
import { useToast } from "@/components/Toast/Toast";
import { removeLogoAction, uploadLogoAction } from "../actions";
import styles from "./setup.module.css";

export function LogoUpload({ logoUrl }: { logoUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const upload = (file: File) => {
    const form = new FormData();
    form.set("logo", file);
    startTransition(async () => {
      const result = await uploadLogoAction({}, form);
      setError(result.error);
      if (result.done) toast({ tone: "success", title: "Logo updated" });
      if (input.current) input.current.value = "";
    });
  };

  const remove = () =>
    startTransition(async () => {
      const result = await removeLogoAction();
      setError(result.error);
      if (result.done) toast({ tone: "success", title: "Logo removed" });
    });

  return (
    <div className={styles.form}>
      <div className={styles.logoBox}>
        <div className={styles.logoPreview}>
          {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route, no resizing wanted */}
          {logoUrl ? <img src={logoUrl} alt="School logo" /> : <Icon name="school" size={28} />}
        </div>
        <div className={styles.form}>
          <p className={styles.muted}>
            PNG, SVG or JPG · square or wide · max 2 MB · Printed on report cards, ID cards, receipts and emails
          </p>
          <div className={styles.formActions}>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => input.current?.click()}>
              {pending ? "Saving…" : "Choose file"}
            </Button>
            {logoUrl && (
              <Button size="sm" variant="ghost" disabled={pending} onClick={remove}>
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml"
        hidden
        aria-label="Logo file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
        }}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
