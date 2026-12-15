"use client";

import { useState } from "react";

// Share: copies the address of this plan, so it can be pasted to a project member. Only members can open it.
export function ShareLink({ label, done }: { label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button type="button" className="pf-share" onClick={copy} aria-live="polite">
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M9 11.5V2.5M5.75 5.75 9 2.5l3.25 3.25M3.75 9.5v4.75a1.25 1.25 0 0 0 1.25 1.25h8a1.25 1.25 0 0 0 1.25-1.25V9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {copied ? done : label}
    </button>
  );
}
