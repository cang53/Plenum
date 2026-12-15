"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Closes the thread panel without a page reload: it slides out first, then the address drops the thread. Esc does the same.
export function ThreadClose({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);
  const close = useCallback(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    link.current?.closest(".thread-panel")?.classList.add("tp-closing");
    setTimeout(() => router.push(href, { scroll: false }), still ? 0 : 180);
  }, [href, router]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Esc inside a text box or an open menu belongs to that control.
      if (e.key !== "Escape" || e.defaultPrevented || (e.target as HTMLElement).closest("input, textarea, [contenteditable], details[open]")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  return (
    <a ref={link} className="tp-close" href={href} aria-label={label} title={label} aria-keyshortcuts="Escape" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); close(); }}>
      <svg viewBox="0 0 19 19" width="19" height="19" aria-hidden="true"><path d="M3.96 3.958 15.04 15.042M15.04 3.958 3.96 15.042" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </a>
  );
}
