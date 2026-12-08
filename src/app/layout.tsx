import type { Metadata } from "next";
import { inter, jakarta, jetbrains } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Edupilot",
  description: "School management for Edupilot schools",
};

// data-theme picks the school colour. Indigo here (sign-in pages do not know the school
// yet); the signed-in layout sets the school's own theme on the AppShell.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="indigo"
      className={`${jakarta.variable} ${inter.variable} ${jetbrains.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
