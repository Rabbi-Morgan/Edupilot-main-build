// "/" — no home screen until role dashboards (S13). Sends each person to the first page
// they may open: Users for those who can see people, then attendance pages, otherwise their
// own Sessions. Gate Staff open on the gate scanner (Figma A01 Home / Gate, S6).
import { redirect } from "next/navigation";
import { getActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";

export default async function Home() {
  const actor = await getActor();
  if (!actor) redirect("/sign-in");
  if (can(actor, "users.view")) redirect("/access/users");
  if (can(actor, "attendance.view")) redirect("/attendance");
  if (can(actor, "attendance.take")) redirect("/attendance/register");
  if (can(actor, "attendance.gate")) redirect("/gate");
  redirect("/account/sessions");
}
