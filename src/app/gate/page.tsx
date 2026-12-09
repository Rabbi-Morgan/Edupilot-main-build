// /gate — the gate scanner (Figma A06 Gate, plan S6). Full screen on the gate phone, so it sits
// outside the (app) folder and has no menu. Gate Staff land here after signing in (Figma
// "A01 Home / Gate opens on the scan screen").
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { gateStats } from "@/features/attendance/gate";
import { GateScanner } from "@/features/attendance/ui/GateScanner";

export const metadata: Metadata = { title: "Gate · Edupilot" };

export default async function GatePage() {
  const actor = await requirePermission("attendance.gate");
  const stats = await gateStats(actor);
  return <GateScanner schoolName={actor.schoolName} initialStats={stats} />;
}
