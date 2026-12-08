// There is no home screen until sign-in exists (S1). Until then the root address
// sends you to the health check.
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/health");
}
