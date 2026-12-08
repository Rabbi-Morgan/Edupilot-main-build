import type { Metadata } from "next";
import { inter, jakarta, jetbrains } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Edupilot",
  description: "School management for Edupilot schools",
};

// data-theme picks the school colour (indigo, teal or rose). It is fixed to indigo
// until S2 loads it from the school's settings.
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
