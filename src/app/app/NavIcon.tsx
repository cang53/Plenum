// Open line icons from the canvas, keyed by page path. Decorative: the link carries the name.
const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const ICONS: Record<string, React.ReactNode> = {
  "/app": <><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></>,
  "/app/stream": <path d="M20.5 12a8.5 8 0 0 1-12.3 7.2L3.5 20.5l1.4-4.1A8.5 8 0 1 1 20.5 12z" />,
  "/app/gantt": <path d="M4 6h9M8 12h12M6 18h8" />,
  "/app/board": <><rect x="3.5" y="4" width="17" height="16" rx="3" /><path d="M9.5 4v16M15 4v16" /></>,
  "/app/items": <><rect x="4" y="3.5" width="16" height="17" rx="3" /><path d="M8.5 9h7M8.5 13h7M8.5 17h4" /></>,
  "/app/risks": <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17v.5" /></>,
  "/app/library": <path d="M3.5 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
  "/app/reports": <><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>,
  "/app/members": <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></>,
  "/app/timelines": <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M7 9h6M9 12.5h8M7 16h5" /></>,
  "/app/agent": <><rect x="5" y="7.5" width="14" height="11" rx="3" /><path d="M12 7.5V4.5M9.5 12.5v1M14.5 12.5v1M3 12v3M21 12v3" /></>,
  "/app/settings": <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></>,
  bell: <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />,
  home: <><path d="M3.5 10.5 12 4l8.5 6.5" /><path d="M5.5 9v10.5h13V9" /><path d="M10 19.5v-5h4v5" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
  projects: <><rect x="3.5" y="7" width="17" height="12.5" rx="2.5" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17" /></>,
  panel: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15M13.5 10l2 2-2 2" /></>,
  "panel-close": <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15M15.5 10l-2 2 2 2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  updown: <path d="M8 9.5l4-4 4 4M8 14.5l4 4 4-4" />,
  hash: <path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h15M4 15h15" />,
  sliders: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
};
export function NavIcon({ name, size = 21 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" {...p}>{ICONS[name]}</svg>;
}
