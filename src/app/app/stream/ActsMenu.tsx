"use client";

import { useEffect } from "react";

// The hover toolbars of the messages: one popover open at a time, closed by a click elsewhere or Escape,
// and scrolled into view inside the message list when it opens near an edge.
export function ActsMenu() {
  useEffect(() => {
    const opened = () => [...document.querySelectorAll<HTMLDetailsElement>(".mail-acts details[open]")];
    const onToggle = (e: Event) => {
      const d = e.target as HTMLDetailsElement;
      if (!(d instanceof HTMLDetailsElement) || !d.open || !d.closest(".mail-acts")) return;
      for (const o of opened()) if (o !== d) o.open = false;
      d.querySelector<HTMLElement>(":scope > :not(summary)")?.scrollIntoView({ block: "nearest" });
    };
    const onClick = (e: MouseEvent) => { for (const o of opened()) if (!o.contains(e.target as Node)) o.open = false; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      for (const o of opened()) { o.open = false; o.querySelector("summary")?.focus(); }
    };
    document.addEventListener("toggle", onToggle, true);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("toggle", onToggle, true); document.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); };
  }, []);
  return null;
}
