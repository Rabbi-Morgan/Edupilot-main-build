// /console — the console opens on Schools (Figma P01).
import { redirect } from "next/navigation";

export default function ConsoleHome() {
  redirect("/console/schools");
}
