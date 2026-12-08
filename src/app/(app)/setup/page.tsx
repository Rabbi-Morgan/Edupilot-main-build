// /setup — the School setup menu link points here; the first tab is the profile.
import { redirect } from "next/navigation";

export default function SetupPage() {
  redirect("/setup/profile");
}
