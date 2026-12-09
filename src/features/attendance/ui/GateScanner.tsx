"use client";
// The gate scanner (Figma A06 Gate 1 Ready, 2 Arrived; plan S6). Full screen on the gate phone.
//   1. The camera looks for a family QR card. A School ID can be typed instead.
//   2. Every child of the family is listed and ticked; untick a child who is not there.
//   3. Arrived or Leaving. The green screen shows who was recorded, then the camera is back.
// QR reading: the phone's own reader (BarcodeDetector, Android Chrome) when there is one,
// otherwise jsQR (iPhone Safari has no built-in reader; docs/DECISIONS.md).
import jsQR from "jsqr";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon/Icon";
import { lookupGateAction, recordGateScanAction } from "../actions";
import type { GateFamily, GateResult, GateStats } from "../gate";
import styles from "./gate.module.css";

type Screen =
  | { kind: "ready" }
  | { kind: "busy"; text: string }
  | { kind: "family"; family: GateFamily; ticked: Set<string> }
  | { kind: "done"; result: GateResult }
  | { kind: "problem"; text: string };

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorClass = new (options: { formats: string[] }) => Detector;

// How long the result stays on screen before the camera is ready again.
const RESULT_MS = 3500;
const OFFLINE = "No connection to the school system. Nothing was recorded. Check the phone's internet and try again.";

// Gate phones lose signal. A failed request must not leave the screen stuck on "Finding…".
async function safely<T>(request: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await request();
  } catch {
    return { error: OFFLINE };
  }
}
// How often a camera frame is checked for a QR code. Fast enough to feel instant on a
// mid-range phone without heating it.
const SCAN_EVERY_MS = 200;

export function GateScanner({ schoolName, initialStats }: { schoolName: string; initialStats: GateStats }) {
  const [screen, setScreen] = useState<Screen>({ kind: "ready" });
  const [stats, setStats] = useState(initialStats);
  const [camera, setCamera] = useState<"starting" | "on" | "off">("starting");
  const [manual, setManual] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The scan loop reads this, so it never starts a second lookup while one is shown.
  const readyRef = useRef(true);
  useEffect(() => {
    readyRef.current = screen.kind === "ready" && !manual;
  }, [screen, manual]);

  const lookup = useCallback(async (code: string) => {
    setScreen({ kind: "busy", text: "Finding the family…" });
    const answer = await safely(() => lookupGateAction(code));
    if ("family" in answer && answer.family) {
      setScreen({ kind: "family", family: answer.family, ticked: new Set(answer.family.children.map((c) => c.id)) });
    } else {
      setScreen({ kind: "problem", text: ("error" in answer && answer.error) || "That card could not be read." });
    }
  }, []);

  // Start the back camera once; stop it when the page closes.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    // No camera API at all (plain http on a phone, old browser): same as a refused camera.
    const request = navigator.mediaDevices
      ? navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      : Promise.reject(new Error("No camera"));
    request
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
        setCamera("on");
      })
      .catch(() => setCamera("off"));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // The scan loop: check a frame every SCAN_EVERY_MS while the screen is "ready".
  useEffect(() => {
    if (camera !== "on") return;
    const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    const detector = Native ? new Native({ formats: ["qr_code"] }) : null;
    let busy = false;
    const timer = window.setInterval(async () => {
      const video = videoRef.current;
      if (busy || !readyRef.current || !video || video.readyState < 2) return;
      busy = true;
      try {
        let code: string | null = null;
        if (detector) {
          code = (await detector.detect(video))[0]?.rawValue ?? null;
        } else if (canvasRef.current) {
          const canvas = canvasRef.current;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (context) {
            context.drawImage(video, 0, 0);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            code = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" })?.data ?? null;
          }
        }
        if (code && readyRef.current) {
          readyRef.current = false;
          await lookup(code);
        }
      } finally {
        busy = false;
      }
    }, SCAN_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [camera, lookup]);

  // After a result, go back to the camera by itself.
  useEffect(() => {
    if (screen.kind !== "done") return;
    const timer = window.setTimeout(() => setScreen({ kind: "ready" }), RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [screen]);

  async function record(direction: "in" | "out") {
    if (screen.kind !== "family") return;
    const ids = [...screen.ticked];
    setScreen({ kind: "busy", text: direction === "in" ? "Recording arrival…" : "Recording leaving…" });
    const answer = await safely(() => recordGateScanAction(direction, ids));
    if ("result" in answer && answer.result) {
      setStats(answer.result.stats);
      setScreen({ kind: "done", result: answer.result });
    } else {
      setScreen({ kind: "problem", text: ("error" in answer && answer.error) || "Not recorded. Try again." });
    }
  }

  function toggle(id: string) {
    if (screen.kind !== "family") return;
    const ticked = new Set(screen.ticked);
    if (ticked.has(id)) ticked.delete(id);
    else ticked.add(id);
    setScreen({ ...screen, ticked });
  }

  const done = screen.kind === "done";
  return (
    <main className={`${styles.gate} ${done ? styles.success : ""}`}>
      <header className={styles.top}>
        <div>
          <p className={styles.place}>Gate</p>
          <p className={styles.device}>{schoolName}</p>
        </div>
        {/* Not "/": that sends Gate Staff straight back here. The calendar has the full menu. */}
        <Link href="/calendar" className={styles.exit}>
          Menu
        </Link>
      </header>

      <section className={styles.middle} aria-live="polite">
        {/* The video stays mounted so the camera does not restart between scans. */}
        <div className={styles.frame} hidden={screen.kind !== "ready" || manual}>
          <video ref={videoRef} className={styles.video} muted playsInline aria-hidden="true" />
          {camera !== "on" && <Icon name="qr" size={48} />}
        </div>
        <canvas ref={canvasRef} hidden />

        {screen.kind === "ready" && !manual && (
          <>
            <h1 className={styles.heading}>Hold the family card in the frame</h1>
            <p className={styles.hint}>
              {camera === "off"
                ? "The camera is not available. Allow the camera, or enter the School ID by hand."
                : "The scan happens automatically."}
            </p>
          </>
        )}

        {screen.kind === "ready" && manual && (
          <form
            className={styles.manual}
            onSubmit={(event) => {
              event.preventDefault();
              const code = String(new FormData(event.currentTarget).get("code") ?? "");
              setManual(false);
              void lookup(code);
            }}
          >
            <label htmlFor="gate-code" className={styles.heading}>
              School ID of any child in the family
            </label>
            <input id="gate-code" name="code" className={styles.codeInput} autoComplete="off" autoFocus />
            <div className={styles.row}>
              <button type="button" className={styles.secondary} onClick={() => setManual(false)}>
                Back to camera
              </button>
              <button type="submit" className={styles.primary}>
                Find family
              </button>
            </div>
          </form>
        )}

        {screen.kind === "busy" && <p className={styles.heading}>{screen.text}</p>}

        {screen.kind === "problem" && (
          <div className={styles.panel}>
            <p className={styles.heading} role="alert">
              {screen.text}
            </p>
            <button type="button" className={styles.primary} onClick={() => setScreen({ kind: "ready" })}>
              Scan again
            </button>
          </div>
        )}

        {screen.kind === "family" && (
          <div className={styles.panel}>
            <h1 className={styles.heading}>{screen.family.title}</h1>
            <p className={styles.hint}>Untick a child who is not here.</p>
            <ul className={styles.children}>
              {screen.family.children.map((child) => (
                <li key={child.id}>
                  <label className={styles.child}>
                    <input type="checkbox" checked={screen.ticked.has(child.id)} onChange={() => toggle(child.id)} />
                    <span>
                      <span className={styles.childName}>{child.name}</span>
                      <span className={styles.childMeta}>
                        {child.className}
                        {child.arrived && ` · Arrived ${child.arrived}${child.late ? " (late)" : ""}`}
                        {child.left && ` · Left ${child.left}`}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className={styles.row}>
              <button type="button" className={styles.primary} disabled={screen.ticked.size === 0} onClick={() => record("in")}>
                Arrived ({screen.ticked.size})
              </button>
              <button type="button" className={styles.secondary} disabled={screen.ticked.size === 0} onClick={() => record("out")}>
                Leaving ({screen.ticked.size})
              </button>
            </div>
            <button type="button" className={styles.linkButton} onClick={() => setScreen({ kind: "ready" })}>
              Cancel
            </button>
          </div>
        )}

        {screen.kind === "done" && (
          <button type="button" className={styles.result} onClick={() => setScreen({ kind: "ready" })}>
            <span className={styles.tick}>
              <Icon name="check" size={48} />
            </span>
            <span className={styles.names}>{screen.result.names.join(", ")}</span>
            <span className={styles.hint}>
              {screen.result.direction === "in" ? `Arrived ${screen.result.time}` : `Left ${screen.result.time}`}
              {screen.result.halfDay && " · afternoon not counted (half day)"}
            </span>
            <span className={styles.hint}>Tap for the next family</span>
          </button>
        )}
      </section>

      <footer className={styles.bottom}>
        <div className={styles.stats}>
          <p className={styles.stat}>
            <span className={styles.statNumber}>{stats.scanned}</span> Scanned today
          </p>
          <p className={styles.stat}>
            <span className={styles.statNumber}>{stats.late}</span> Late
          </p>
        </div>
        {screen.kind === "ready" && !manual && (
          <button type="button" className={styles.manualButton} onClick={() => setManual(true)}>
            Enter pupil manually
          </button>
        )}
      </footer>
    </main>
  );
}
