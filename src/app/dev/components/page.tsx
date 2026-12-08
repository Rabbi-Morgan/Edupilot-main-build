// /dev/components — preview of every base component, to compare with the Figma
// Components page (2020:3). Development only: it returns 404 in production builds.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gallery } from "./Gallery";

export const metadata: Metadata = { title: "Components · Edupilot" };

export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
