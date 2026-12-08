// "/" — no home screen until role dashboards (S13). Sends each person to the first page
// they may open: Users for those who can see people, otherwise their own Sessions.
import { redirect } from "next/navigation";
import { getActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";

export default async function Home() {
  const actor = await getActor();
  if (!actor) redirect("/sign-in");
  redirect(can(actor, "users.view") ? "/access/users" : "/account/sessions");
}
