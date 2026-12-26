"use client";

import { useLayoutEffect } from "react";
import { keepTheme } from "@/src/lib/theme";

/** Lives in the root layout, so every page keeps its theme. */
export default function ThemeKeeper() {
  useLayoutEffect(() => keepTheme(), []);
  return null;
}
