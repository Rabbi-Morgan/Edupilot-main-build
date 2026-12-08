"use client";
// Dev-only control that swaps the school theme on <html> so you can see every
// component in Indigo, Teal and Rose. Real schools get their theme from settings in S2.
import { useState } from "react";
import { Select } from "@/components/Select/Select";

const THEMES = [
  { value: "indigo", label: "Indigo (Wakefield)" },
  { value: "teal", label: "Teal" },
  { value: "rose", label: "Rose" },
];

export function ThemeSwitcher() {
  const [theme, setTheme] = useState("indigo");
  return (
    <Select
      label="School theme"
      options={THEMES}
      value={theme}
      onChange={(event) => {
        setTheme(event.target.value);
        document.documentElement.dataset.theme = event.target.value;
      }}
    />
  );
}
