"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildBars, criticalPath, dayOf, DAY_PX, layoutRows, isoOf, scaleTicks, shiftDates, slipDays, type BaselineDates, type GanttGroup, type GanttTask, type Zoom } from "@/domain/gantt";
import { Dropdown } from "@/app/Dropdown";
import { Pop } from "@/app/Pop";
import { findConflicts, type Dependency } from "@/domain/schedule";
import { intlLocale, t as translate, type Locale, type MessageKey } from "@/lib/messages";

// Row heights and the task column width are the Figma frame's; keep in step with gantt.css.
// Measured from the Figma Plan frame: 118px task rows, 44px group strips, a 336px task column. Bars keep the chart's own 30px.
const TASK_PX = 118;
const PHASE_PX = 44;
const META_PX = 336;
const BAR_PX = 30;
const SYMBOL = { todo: "○", in_progress: "◐", blocked: "!", done: "✓" } as const;
const STATUSES = ["todo", "in_progress", "done", "blocked"] as const;
// Bars sit in the middle of their row.
const BAR_TOP = (TASK_PX - BAR_PX) / 2;
// A bar this wide has room for its dates inside; narrower bars show them beside it.
const DATES_INSIDE_PX = 150;
const ZOOMS: Zoom[] = ["day", "week", "month", "quarter"];
// Empty days drawn after the last task, so the grid carries on; more are added as the person scrolls toward the end.
const TAIL_DAYS = 120;

type Labels = { chart: string; today: string; critical: string; conflict: string; print: string; saveError: string; bar: string; empty: string; saveBaseline: string; baselineName: string; baselineSaved: string; baselineNone: string; baselineLate: string; slip: string; milestone: string; task: string; start: string; end: string; zoom: string; day: string; week: string; month: string; quarter: string; collapse: string; expand: string; noPhase: string; slipShort: string; baselineActive: string; baselineLegend: string; criticalToggle: string };

// A suggested risk waiting for a person; it links to the message it came from and to where it is reviewed.
export type ScheduleRisk = { title: string; quote: string; source: string; sourceHref: string; reviewHref: string };

// Lets another screen (the remediation plan) lay its own bars over the chart: each gets a color class, and may flash or fade out.
export type Proposals = Record<string, { cls: string; flash?: boolean; leaving?: boolean }>;

export function Gantt({ lead, trail, embedded = false, focusId, reveal, proposals, tasks: initial, dependencies, onSave, baseline = null, baselineName = "", labels, locale = "en", prefix = "T", risk, projectId, more = [], groups: groupList = [] }: { lead?: React.ReactNode; trail?: React.ReactNode; more?: { label: string; href: string }[]; embedded?: boolean; groups?: GanttGroup[]; focusId?: string; reveal?: { ids: string[] }; proposals?: Proposals; projectId?: string; tasks: GanttTask[]; dependencies: Dependency[]; onSave?: (id: string, start: string, due: string) => Promise<void>; baseline?: BaselineDates | null; baselineName?: string; labels: Labels; locale?: Locale; prefix?: string; risk?: ScheduleRisk }) {
  const tr = (key: MessageKey) => translate(key, locale);
  const [tasks, setTasks] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) { setSeen(initial); setTasks(initial); } // a new list from the parent replaces the local one before it is drawn
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState<Zoom>("week");
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [showCritical, setShowCritical] = useState(false);
  const [showDeps, setShowDeps] = useState(false);
  const section = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lateOnly, setLateOnly] = useState(false);
  const [phaseFilter, setPhaseFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [view, setView] = useState({ left: 0, width: 880 });
  const scroller = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  const moved = useRef(false);
  const drag = useRef<{ id: string; x: number; days: number } | null>(null);
  const { bars, firstDay, totalDays: planDays } = useMemo(() => buildBars(tasks), [tasks]);
  const [tail, setTail] = useState(TAIL_DAYS);
  const totalDays = planDays + tail;
  const critical = useMemo(() => criticalPath(tasks, dependencies), [tasks, dependencies]);
  const lateIds = useMemo(() => new Set(findConflicts(tasks, dependencies).map((c) => c.successor.id)), [tasks, dependencies]);
  // A group filter keeps the tasks of that group and of the groups inside it.
  const inGroup = (b: { phase: string | null; phaseId?: string | null }) => {
    for (let id: string | null | undefined = b.phaseId ?? b.phase, n = 0; id && n < 20; n++) { if (id === phaseFilter) return true; id = groupList.find((g) => g.id === id)?.parentId; }
    return false;
  };
  const shown = useMemo(() => bars.filter((b) => (!lateOnly || lateIds.has(b.id)) && (!phaseFilter || inGroup(b)) && (!ownerFilter || b.ownerName === ownerFilter)), // eslint-disable-next-line react-hooks/exhaustive-deps
  [bars, lateOnly, lateIds, phaseFilter, ownerFilter, groupList]);
  const phases = useMemo(() => (groupList.length ? groupList : [...new Set(bars.flatMap((b) => (b.phase ? [b.phase] : [])))].map((n) => ({ id: n, name: n, parentId: null }))), [bars, groupList]);
  const owners = useMemo(() => [...new Set(bars.flatMap((b) => (b.ownerName ? [b.ownerName] : [])))], [bars]);
  const predecessors = useMemo(() => new Map(dependencies.map((d) => [d.successorId, tasks.find((t) => t.id === d.predecessorId)?.title] as const).filter(([, title]) => title)), [dependencies, tasks]);
  const slip = useMemo(() => (baseline ? slipDays(tasks, baseline) : new Map<string, number>()), [tasks, baseline]);
  const zoomPx = DAY_PX[zoom];
  const todayOffset = dayOf(new Date().toISOString().slice(0, 10)) - firstDay;
  // Open with today near the left of the chart once; later zoom changes keep the person's place.
  const slideTo = (id: string, behavior: ScrollBehavior) => {
    const el = scroller.current;
    const bar = el?.querySelector<HTMLElement>(`[data-bar-id="${id}"]`);
    if (!el || !bar) return false;
    const a = bar.getBoundingClientRect(), b = el.getBoundingClientRect();
    el.scrollTo({ left: Math.max(0, el.scrollLeft + a.left - b.left - META_PX - 80), top: Math.max(0, el.scrollTop + a.top - b.top - el.clientHeight / 3), behavior });
    return true;
  };
  useEffect(() => {
    const el = scroller.current;
    if (!el || scrolled.current) return;
    scrolled.current = true;
    // The embedded chart opens on the activity it is about; the full page opens near today.
    if (!(focusId && slideTo(focusId, "auto"))) el.scrollLeft = Math.max(0, todayOffset * zoomPx - (el.clientWidth - META_PX) / 4);
  }, [todayOffset, zoomPx, focusId, bars]);
  // Fit everything the agent proposed (and the activity it is about) in view: zoom out if needed, then slide to the earliest one.
  const pending = useRef<number | null>(null);
  useEffect(() => {
    const el = scroller.current;
    const hit = reveal ? bars.filter((b) => reveal.ids.includes(b.id)) : [];
    if (!el || !hit.length) return;
    const from = Math.min(...hit.map((b) => b.startDay)), to = Math.max(...hit.map((b) => b.startDay + b.length));
    const room = el.clientWidth - META_PX - 60;
    const z = ZOOMS.slice(1).find((k) => (to - from) * DAY_PX[k] <= room) ?? "quarter";
    pending.current = Math.max(0, (from - 2) * DAY_PX[z]);
    if (z !== zoom) setZoom(z); else el.scrollTo({ left: pending.current, top: 0, behavior: "smooth" });
  }, [reveal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = scroller.current;
    if (pending.current === null || !el) return;
    el.scrollTo({ left: pending.current, behavior: "instant" });
    pending.current = null;
  }, [zoom]);
  // Pinch on a trackpad, or Ctrl/⌘ + scroll wheel, zooms around the pointer instead of zooming the whole page.
  const zoomNow = useRef(zoom);
  useEffect(() => { zoomNow.current = zoom; }, [zoom]);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let sum = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      sum += e.deltaY;
      if (Math.abs(sum) < 40) return;
      const cur = zoomNow.current, next = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(cur) + (sum > 0 ? 1 : -1)))];
      sum = 0;
      if (next === cur) return;
      const x = Math.max(0, e.clientX - el.getBoundingClientRect().left - META_PX);
      pending.current = Math.max(0, ((el.scrollLeft + x) / DAY_PX[cur]) * DAY_PX[next] - x);
      setZoom(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [bars.length]);
  // The footer's overview needs the visible window from the start, not only after the first scroll.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const sync = () => setView({ left: el.scrollLeft, width: el.clientWidth });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [bars.length]);
  if (!bars.length) return <p className="intro">{labels.empty}</p>;

  const move = async (id: string, days: number) => {
    const task = tasks.find((t) => t.id === id);
    if (!task || !days || embedded) return;
    const next = shiftDates(task, days);
    setTasks((all) => all.map((t) => (t.id === id ? { ...t, ...next } : t)));
    setError(false);
    try {
      await onSave?.(id, next.startDate, next.dueDate);
    } catch {
      setTasks((all) => all.map((t) => (t.id === id ? task : t)));
      setError(true);
    }
  };

  const dayPx = zoomPx;
  const fmt = new Intl.DateTimeFormat(intlLocale[locale], { timeZone: "UTC", day: "numeric", month: "short" });
  const show = (iso: string) => fmt.format(new Date(`${iso}T00:00:00Z`));
  const longDay = new Intl.DateTimeFormat(intlLocale[locale], { timeZone: "UTC", day: "numeric", month: "long" });
  // "November – December 2026", or one month when the view fits in it.
  const monthFmt = new Intl.DateTimeFormat(intlLocale[locale], { timeZone: "UTC", month: "long" });
  const period = (from: string, to: string) => {
    const [a, b] = [new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`)];
    const year = b.getUTCFullYear();
    return a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === year ? `${monthFmt.format(a)} ${year}` : `${monthFmt.format(a)}${a.getUTCFullYear() !== year ? ` ${a.getUTCFullYear()}` : ""} – ${monthFmt.format(b)} ${year}`;
  };
  // One shared list of rows: the task column and the plot draw the same index, so they line up.
  const filtered = lateOnly || !!phaseFilter || !!ownerFilter;
  const rows = layoutRows(shown, groupList, folded, { first: proposals ? (b) => !!proposals[b.id] : undefined, hideEmpty: filtered });
  const tops: number[] = [];
  let height = 0;
  // Each top-level group gets one of six colours; everything inside it (sub-groups, tasks) shares it.
  const tone: (number | undefined)[] = [];
  let phaseNo = -1;
  for (const r of rows) {
    tops.push(height); height += r.group ? PHASE_PX : TASK_PX;
    if (r.group && r.depth === 0) phaseNo++;
    tone.push(r.depth === 0 && !r.group ? undefined : phaseNo < 0 ? undefined : phaseNo % 6);
  }
  const row = new Map(rows.flatMap((r, i) => (r.bar ? [[r.bar.id, i] as const] : [])));
  const today = todayOffset;
  const width = totalDays * dayPx;
  const tickLabel = (iso: string) =>
    zoom === "quarter" ? `Q${Math.floor(new Date(`${iso}T00:00:00Z`).getUTCMonth() / 3) + 1} ${iso.slice(0, 4)}`
    : zoom === "week" || zoom === "day" ? longDay.format(new Date(`${iso}T00:00:00Z`)) : new Intl.DateTimeFormat(intlLocale[locale], { timeZone: "UTC", month: "short", year: "2-digit" }).format(new Date(`${iso}T00:00:00Z`));
  const clamp = (day: number) => Math.min(totalDays - 1, Math.max(0, day));
  const plotWidth = Math.max(0, view.width - META_PX);
  const rangeFrom = isoOf(firstDay + clamp(Math.floor(view.left / dayPx)));
  const rangeTo = isoOf(firstDay + clamp(Math.floor((view.left + plotWidth) / dayPx)));
  const scrollBy = (sign: 1 | -1) => scroller.current?.scrollBy({ left: sign * Math.max(dayPx * 7, plotWidth * 0.75), behavior: "smooth" });
  // Zooming keeps the day in the middle of the view where it is, so the chart grows or shrinks around it.
  const zoomTo = (z: Zoom) => {
    if (z === zoom) return;
    const el = scroller.current;
    if (el) pending.current = Math.max(0, ((el.scrollLeft + plotWidth / 2) / dayPx) * DAY_PX[z] - plotWidth / 2);
    setZoom(z);
  };
  const step = (dir: 1 | -1) => zoomTo(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoom) + dir))]);
  const jump = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    scroller.current?.scrollTo({ left: Math.max(0, ((e.clientX - r.left) / r.width) * width - plotWidth / 2), behavior: "instant" });
  };
  const goToday = () => scroller.current?.scrollTo({ left: Math.max(0, today * dayPx - plotWidth / 2), behavior: "smooth" });
  const attention = (b: (typeof bars)[number]) => b.status === "blocked" || lateIds.has(b.id);
  const weekend = (offset: number) => { const d = (firstDay + offset + 4) % 7; return d === 0 || d === 6; }; // day 0 of the epoch was a Thursday
  const days = Array.from({ length: totalDays }, (_, i) => i);
  return (
    <section ref={section} className="gantt" data-embedded={embedded || undefined} data-critical-path={showCritical} aria-label={labels.chart}>
      {error && <p role="alert">{labels.saveError}</p>}
      <div className="gantt-plan">
        {/* One toolbar on top of the chart, as in the design: what is shown, the period with its steps, then the view options. */}
        <div className="gantt-controls gantt-top">
          {lead}
          <div className="gantt-filters" role="group" aria-label={tr("gantt.filters")}>
            {/* One picker for what is shown: all tasks, the late ones, or one person's. */}
            <Dropdown label={tr("gantt.filterAll")} value={lateOnly ? "late" : ownerFilter ? `o:${ownerFilter}` : ""} onChange={(v) => { setLateOnly(v === "late"); setOwnerFilter(v.startsWith("o:") ? v.slice(2) : ""); }}
              options={[{ value: "", label: tr("gantt.filterAll") }, { value: "late", label: tr("gantt.filterLate") }, ...owners.map((o) => ({ value: `o:${o}`, label: o }))]} />
            <span className="gantt-count" title={tr("gantt.taskCount").replace("{n}", String(shown.length))}>{shown.length}</span>
            {phases.length > 0 && <span className="gantt-groups">{tr(phases.length === 1 ? "gantt.groupCount.one" : "gantt.groupCount").replace("{n}", String(phases.length))}</span>}
          </div>
          <div className="gantt-nav">
            <strong className="gantt-period">{period(rangeFrom, rangeTo)}</strong>
            <button type="button" className="gantt-step" aria-label={tr("gantt.earlier")} onClick={() => scrollBy(-1)}>‹</button>
            <button type="button" className="gantt-step" aria-label={tr("gantt.later")} onClick={() => scrollBy(1)}>›</button>
            <button type="button" className="gantt-pill" onClick={goToday}>{labels.today}</button>
          </div>
          <div className="gantt-view">
            <Dropdown label={tr("gantt.phaseAll")} value={phaseFilter} onChange={setPhaseFilter} options={[{ value: "", label: tr("gantt.phaseAll") }, ...phases.map((p) => ({ value: p.id, label: p.name }))]} />
            <button type="button" className="gantt-ghost" aria-pressed={showDeps} onClick={() => setShowDeps((v) => !v)}>
              <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="M3.5 3.5v5h7M8 6l2.5 2.5L8 11M14.5 14.5v-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>{tr("gantt.dependencies")}
            </button>
            {baseline && <span className="gantt-pill" data-static="true">{labels.baselineActive.replace("{name}", baselineName).replace(/\.$/, "")}</span>}
            <Dropdown label={labels.zoom} value={zoom} onChange={(v) => zoomTo(v as Zoom)} options={ZOOMS.map((z) => ({ value: z, label: labels[z] }))} />
            {!embedded && (
              <button type="button" className="gantt-step" aria-label={tr("gantt.fullscreen")} title={tr("gantt.fullscreen")} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : section.current?.requestFullscreen())}>
                <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            )}
            <Pop label={tr("gantt.more")} role="menu" align="end" className="gantt-more" trigger={<span aria-hidden="true">⋯</span>}>
              {(close) => (
                <>
                  <button type="button" role="menuitem" onClick={() => { setShowCritical((v) => !v); close(); }}>{showCritical ? "✓ " : ""}{labels.criticalToggle}</button>
                  {!embedded && <button type="button" role="menuitem" onClick={() => { close(); window.print(); }}>{labels.print}</button>}
                  {more.map((m) => <a key={m.href} role="menuitem" href={m.href}>{m.label}</a>)}
                </>
              )}
            </Pop>
          </div>
          {trail}
        </div>
        <div className="gantt-scroll" ref={scroller} onScroll={(e) => { const el = e.currentTarget; setView({ left: el.scrollLeft, width: el.clientWidth }); if (el.scrollLeft + el.clientWidth > el.scrollWidth - 400) setTail((n) => n + 90); }} tabIndex={0} role="region" aria-label={labels.chart}>
          <div className="gantt-canvas" style={{ width: `calc(var(--gantt-meta) + ${width}px)` }}>
            <div className="gantt-axis">
              <div className="gantt-corner">
                <strong>{labels.task}</strong>
                <span>{tr("gantt.ownerStatus")}</span>
              </div>
              <div key={zoom} className="gantt-calendar" style={{ width }} aria-hidden="true">
                <div className="gantt-weeks">
                  {scaleTicks(firstDay, totalDays, zoom).map((tick) => <span key={tick.iso} style={{ insetInlineStart: tick.offset * dayPx }}>{tickLabel(tick.iso)}</span>)}
                </div>
                {(zoom === "week" || zoom === "day") && (
                  <div className="gantt-days">
                    {days.map((i) => <span key={i} data-weekend={weekend(i)} data-today={i === today || undefined} style={{ insetInlineStart: i * dayPx, width: dayPx }}>{new Date((firstDay + i) * 86_400_000).getUTCDate()}</span>)}
                  </div>
                )}
              </div>
            </div>
            <div className="gantt-body" style={{ minHeight: height }}>
              <div role="list" aria-label={labels.task}>
                {rows.map((r, i) => {
                  const b = r.bar;
                  return (
                    <div key={r.key} role="listitem" className="gantt-row" data-ph={tone[i]} data-summary={!!r.group} data-nested={r.depth > (r.group ? 0 : 1) || undefined} data-selected={!!b && selected === b.id} style={{ top: tops[i], height: r.group ? PHASE_PX : TASK_PX }}>
                      <div className="gantt-meta" data-attention={!!b && attention(b)}>
                        {r.group ? (
                          <>
                            <button type="button" style={{ marginInlineStart: r.depth * 14 }} data-sub={r.depth > 0 || undefined} aria-expanded={!folded.has(r.group.id)} aria-label={`${folded.has(r.group.id) ? labels.expand : labels.collapse}: ${r.group.name}`}
                              onClick={() => setFolded((f) => { const next = new Set(f); if (!next.delete(r.group!.id)) next.add(r.group!.id); return next; })}>
                              <span aria-hidden="true">{folded.has(r.group.id) ? "▸" : "▾"}</span>{r.depth > 0 && <span aria-hidden="true">↳</span>}<span>{r.group.name}</span>
                            </button>
                            <span className="gantt-phase-count">{r.count}</span>
                          </>
                        ) : (
                          <>
                            <span className="gantt-task-title" style={{ paddingInlineStart: r.depth > 1 ? (r.depth - 1) * 14 : undefined }}><span className="gantt-task-name">{projectId ? <a href={`/app/gantt?project=${projectId}&detail=${b!.id}`}>{b!.title}</a> : b!.title}</span></span>
                            <span className="gantt-task-line">{b!.ownerName ?? tr("gantt.unowned")}{b!.number && <span className="gantt-task-id">{`${prefix}-${b!.number}`}</span>}</span>
                            <span className="gantt-task-line gantt-task-status">
                              {b!.status ? <span className="gantt-status" data-status={b!.status}>{translate(`status.${b!.status}`, locale)}</span> : <span>{`${show(b!.start)} – ${show(b!.due)}`}</span>}
                              {b!.priority && <span className="gantt-priority">{translate(`priority.${b!.priority}`, locale)}</span>}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* Below the last task the task column carries on to the bottom, with a way to add one. */}
              <div className="gantt-row gantt-filler" style={{ top: height, bottom: 0 }}>
                <div className="gantt-meta">{projectId && !embedded && <a className="gantt-add" href={`/app/gantt?project=${projectId}&create=task`}>+ {tr("gantt.addTask")}</a>}</div>
              </div>
              <div key={zoom} className="gantt-plot" style={{ width, height, "--day": `${dayPx}px` } as React.CSSProperties}>
                {days.filter(weekend).map((i) => <div key={i} className="gantt-weekend" aria-hidden="true" style={{ insetInlineStart: i * dayPx, width: dayPx }} />)}
                {rows.map((r, i) => r.group && <div key={`band-${r.key}`} className="gantt-band" data-ph={tone[i]} aria-hidden="true" style={{ top: tops[i], height: PHASE_PX }} />)}
                {today >= 0 && today < totalDays && <div className="gantt-today-col" aria-hidden="true" style={{ insetInlineStart: today * dayPx, width: dayPx }} />}
                {today >= 0 && today < totalDays && <div className="gantt-today" style={{ insetInlineStart: today * dayPx + dayPx / 2 }} />}
                <svg className="gantt-arrows" width={width} height={height} aria-hidden="true">
                  {dependencies.map((d) => {
                    const from = rows[row.get(d.predecessorId) ?? -1]?.bar;
                    const to = rows[row.get(d.successorId) ?? -1]?.bar;
                    const onPath = showCritical && critical.has(d.predecessorId) && critical.has(d.successorId);
                    const touches = selected === d.predecessorId || selected === d.successorId;
                    if (!from || !to || !(onPath || touches || showDeps)) return null;
                    const x1 = (from.startDay + from.length) * dayPx;
                    const y1 = tops[row.get(d.predecessorId)!]! + TASK_PX / 2;
                    const x2 = to.startDay * dayPx;
                    const y2 = tops[row.get(d.successorId)!]! + TASK_PX / 2;
                    return <path key={`${d.predecessorId}-${d.successorId}`} d={`M${x1} ${y1} H${x1 + 6} V${y2} H${x2}`} data-critical={onPath} data-selected={touches} />;
                  })}
                </svg>
                {rows.map((r, i) => r.group && r.count > 0 && <div key={r.key} className="gantt-summary" data-ph={tone[i]} data-sub={r.depth > 0 || undefined} aria-hidden="true" style={{ insetInlineStart: r.startDay * dayPx, width: (r.endDay - r.startDay + 1) * dayPx, top: tops[i]! + (PHASE_PX - 10) / 2 }} />)}
                {rows.map((r, i) => r.bar && baseline?.[r.bar.id] && (
                  // shortcut: a baseline that starts before the first current task is clipped at the left edge, redraw the grid if that matters
                  <div key={`base-${r.key}`} className="gantt-baseline" aria-hidden="true" style={{ insetInlineStart: Math.max(0, dayOf(baseline[r.bar.id].startDate) - firstDay) * dayPx, width: (dayOf(baseline[r.bar.id].dueDate) - dayOf(baseline[r.bar.id].startDate) + 1) * dayPx, top: tops[i]! + TASK_PX - 14 }} />
                ))}
                {rows.map((r, i) => {
                  const b = r.bar;
                  if (!b || b.forecast) return null;
                  const roomy = b.length * dayPx >= DATES_INSIDE_PX && !b.isMilestone;
                  const after = predecessors.get(b.id);
                  return (
                    <div key={`note-${b.id}`} className="gantt-note" data-late={lateIds.has(b.id)} aria-hidden="true" style={{ insetInlineStart: (b.startDay + b.length) * dayPx + 8, top: tops[i]! + BAR_TOP + 7 }}>
                      {!roomy && <span>{`${show(b.start)} – ${show(b.due)}`}</span>}
                      {lateIds.has(b.id) ? <span>{labels.conflict}</span> : after ? <span>{tr("gantt.after").replace("{task}", after)}</span> : null}
                    </div>
                  );
                })}
                {rows.map((r, i) => r.bar?.forecast && (
                  <div key={`forecast-${r.key}`} aria-hidden="true">
                    <div className="gantt-forecast" style={{ insetInlineStart: (dayOf(r.bar.forecast.date) - firstDay) * dayPx, width: dayPx, top: tops[i]! + BAR_TOP - 6 }} />
                    <span className="gantt-forecast-label" style={{ insetInlineStart: (dayOf(r.bar.forecast.date) - firstDay + 1) * dayPx + 8, top: tops[i]! + BAR_TOP - 5 }}>{r.bar.forecast.label}</span>
                  </div>
                ))}
                {rows.map((r, i) => {
                  const b = r.bar;
                  if (!b) return null;
                  const late = lateIds.has(b.id);
                  const days = slip.get(b.id);
                  const roomy = b.length * dayPx >= DATES_INSIDE_PX && !b.isMilestone;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`gantt-bar${proposals?.[b.id] ? ` gantt-proposal ${proposals[b.id].cls}` : ""}`}
                      data-bar-id={b.id}
                      data-ph={tone[i]}
                      data-muted={(!!proposals && Object.keys(proposals).length > 0 && !proposals[b.id] && b.id !== "p-risk") || undefined}
                      data-flash={proposals?.[b.id]?.flash || undefined}
                      data-leaving={proposals?.[b.id]?.leaving || undefined}
                      data-milestone={b.isMilestone}
                      data-critical={critical.has(b.id)}
                      data-late={late}
                      data-status={b.status ?? "todo"}
                      aria-pressed={selected === b.id}
                      onClick={() => { if (!moved.current) setSelected((s) => (s === b.id ? null : b.id)); moved.current = false; }}
                      style={{ insetInlineStart: b.startDay * dayPx, width: b.length * dayPx, top: tops[i]! + BAR_TOP }}
                      aria-label={labels.bar.replace("{title}", b.title).replace("{start}", b.start).replace("{due}", b.due) + (b.isMilestone ? `. ${labels.milestone}` : "") + (critical.has(b.id) ? `. ${labels.critical}` : "") + (late ? `. ${labels.conflict}` : "") + (days ? `. ${labels.slip.replace("{days}", String(days))}` : "")}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); void move(b.id, e.key === "ArrowLeft" ? -1 : 1); }
                      }}
                      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: b.id, x: e.clientX, days: 0 }; }}
                      onPointerMove={(e) => {
                        if (!drag.current) return;
                        drag.current.days = Math.round((e.clientX - drag.current.x) / dayPx);
                        e.currentTarget.style.transform = `translateX(${drag.current.days * dayPx}px)`;
                      }}
                      onPointerUp={(e) => {
                        const d = drag.current;
                        drag.current = null;
                        moved.current = !!d?.days;
                        e.currentTarget.style.transform = "";
                        if (d) void move(d.id, d.days);
                      }}
                    >
                      {!b.isMilestone && <span aria-hidden="true">{SYMBOL[b.status ?? "todo"]}</span>}
                      {roomy && <span aria-hidden="true">{`${show(b.start)} – ${show(b.due)}`}</span>}
                    </button>
                  );
                })}
                {rows.map((r, i) => r.bar && (slip.get(r.bar.id) ?? 0) > 0 && (
                  <em key={`slip-${r.key}`} className="gantt-slip" aria-hidden="true" style={{ insetInlineStart: (r.bar.startDay + r.bar.length) * dayPx + 6, top: tops[i]! + BAR_TOP - 12 }}>{labels.slipShort.replace("{days}", String(slip.get(r.bar.id)))}</em>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="gantt-foot">
          <ul className="gantt-legend">
            {STATUSES.map((st) => <li key={st} className="gantt-dot" data-status={st}>{translate(`status.${st}`, locale)}</li>)}
            {showCritical && <li data-critical="true">{labels.critical}</li>}
            {lateIds.size > 0 && <li data-late="true">{labels.conflict}</li>}
            {baseline && <li data-baseline="true">{labels.baselineLegend}</li>}
            <li><button type="button" className="gantt-today-link" onClick={goToday}>{tr("gantt.todayIs").replace("{date}", show(isoOf(firstDay + today)))}</button></li>
          </ul>
          {/* The whole plan in miniature with the visible part framed; click or drag to move there. */}
          <div className="gantt-mini-wrap">
            <span>{show(isoOf(firstDay))}</span>
            <div className="gantt-mini" role="slider" tabIndex={0} aria-label={tr("gantt.overview")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((view.left / Math.max(1, width - plotWidth)) * 100)}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); jump(e); }} onPointerMove={(e) => { if (e.buttons) jump(e); }}
              onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); scrollBy(e.key === "ArrowLeft" ? -1 : 1); } }}>
              {shown.map((b, i) => <i key={b.id} data-status={b.status ?? "todo"} style={{ left: `${(b.startDay / totalDays) * 100}%`, width: `${Math.max(0.5, (b.length / totalDays) * 100)}%`, top: 4 + (i % 6) * 4 }} />)}
              <b style={{ left: `${Math.min(100, (view.left / width) * 100)}%`, width: `${Math.min(100, (plotWidth / width) * 100)}%` }} />
            </div>
            <span>{show(isoOf(firstDay + totalDays - 1))}</span>
          </div>
          <div className="gantt-zoomer" role="group" aria-label={labels.zoom}>
            <strong>{labels[zoom]}</strong>
            <button type="button" aria-label={tr("gantt.zoomOut")} disabled={zoom === "quarter"} onClick={() => step(1)}>−</button>
            <input type="range" min={0} max={ZOOMS.length - 1} step={1} value={ZOOMS.length - 1 - ZOOMS.indexOf(zoom)} aria-label={labels.zoom} aria-valuetext={labels[zoom]} onChange={(e) => zoomTo(ZOOMS[ZOOMS.length - 1 - Number(e.target.value)])} />
            <button type="button" aria-label={tr("gantt.zoomIn")} disabled={zoom === "day"} onClick={() => step(-1)}>+</button>
          </div>
        </div>
      </div>
      {risk && (
        <article className="gantt-risk" aria-label={tr("gantt.risk.status")}>
          <div className="gantt-risk-head">
            <span className="gantt-risk-by">{tr("gantt.risk.attribution")}</span>
            <span className="gantt-risk-state">{tr("gantt.risk.status")}</span>
          </div>
          <h2>{risk.title}</h2>
          <blockquote>{risk.quote}</blockquote>
          <div className="gantt-risk-foot">
            <a href={risk.sourceHref}>{tr("gantt.risk.source").replace("{source}", risk.source)}</a>
            <a className="btn btn-primary" href={risk.reviewHref}>{tr("gantt.risk.review")}</a>
          </div>
        </article>
      )}
      {!embedded && <p className="gantt-policy">{tr("gantt.risk.policy")}</p>}
    </section>
  );
}
