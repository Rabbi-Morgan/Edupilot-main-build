import type { Metadata } from "next";
import { getEnv } from "@/config/env";
import { forwardIfMoved } from "@/features/school-address/server";
import { NoSchoolHere } from "@/features/school-address/ui/NoSchoolHere";
import { inter, jakarta, jetbrains } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Edupilot",
  description: "School management for Edupilot schools",
};

// data-theme picks the school colour. Indigo here (sign-in pages do not know the school
// yet); the signed-in layout sets the school's own theme on the AppShell.
export default async function RootLayout({ children }: LayoutProps<"/">) {
  // S26: an old school address forwards to the new one; an address with no school says so.
  const address = await forwardIfMoved();
  return (
    <html
      lang="en"
      data-theme="indigo"
      className={`${jakarta.variable} ${inter.variable} ${jetbrains.variable}`}
    >
      <body>
        {address === "unknown" ? (
          <NoSchoolHere findUrl={`${getEnv().APP_URL}/find-school`} />
        ) : (
          children
        )}
      </body>
    </html>
  );
}
