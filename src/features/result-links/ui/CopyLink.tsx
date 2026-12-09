"use client";
// The link with a Copy button, for staff to paste into a message by hand.
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import styles from "@/features/pupils/ui/people.module.css";

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className={styles.toolbar}>
      <code className={styles.mono} style={{ overflowWrap: "anywhere" }}>
        {url}
      </code>
      <Button type="button" variant="secondary" size="sm" onClick={copy}>
        {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}
