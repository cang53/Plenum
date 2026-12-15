import type { ReactNode } from "react";
import type { ManualItem } from "@/data/live";
import { DEFAULT_COLUMNS, type Column } from "@/domain/itemsView";
import { isEarlyWarning } from "@/domain/rewards";
import { projectPrefix } from "@/domain/board";
import type { MessageKey } from "@/lib/messages";
import { EmptyState } from "./Notice";

type T = (key: MessageKey) => string;

type Row = { item: ManualItem };

const HEAD: Record<Column, MessageKey> = { phase: "items.phase", owner: "items.owner", priority: "items.priority", due: "board.due", site: "items.site", costCode: "items.costCode" };
// Task-list order: priority, group, due date, then who it is assigned to.
const ORDER: readonly Column[] = ["priority", "phase", "due", "owner", "site", "costCode"];
// Groups run from what needs attention to what is finished.
const GROUPS = ["blocked", "in_progress", "todo", "done"] as const;
export const STATUS_ICON: Record<string, string> = { todo: "○", in_progress: "◐", blocked: "⊘", done: "✓", open: "○", closed: "✓", recorded: "◇" };
export const PRIORITY_ICON: Record<string, string> = { urgent: "!!", high: "!", normal: "–", low: "↓" };

type Props = { kind: ManualItem["kind"]; rows: Row[]; t: T; rewards?: boolean; columns?: readonly Column[]; owners?: Record<string, string>; phases?: Record<string, string>; project?: string; locale?: string; selected?: string; sheetHref?: (taskId: string) => string; menu?: (item: ManualItem) => ReactNode; today?: string; addHref?: string };

// One flat table per kind: title with a supporting line, status, then the chosen columns; the open row is outlined.
export function ItemsTable({ kind, rows, t, rewards = false, columns = DEFAULT_COLUMNS, owners = {}, phases = {}, project, locale = "en-GB", selected, sheetHref, menu, addHref, today = new Date().toISOString().slice(0, 10) }: Props) {
  const prefix = project ? projectPrefix(project) : "";
  if (!rows.length) return <EmptyState title={t("items.noItems")} body={t("items.noItemsHelp")} />;
  const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const day = (d: string | null) => (d ? short.format(new Date(`${d}T00:00:00Z`)) : "");
  const state = (i: ManualItem) => (kind === "task" ? i.status : kind === "risk" ? i.status : "recorded");
  const stateLabel = (i: ManualItem) => (kind === "task" ? t(`status.${i.status}` as MessageKey) : kind === "risk" ? t(`risk.${i.status}` as MessageKey) : t("items.recorded"));
  const cell = (i: ManualItem, c: Column): ReactNode => {
    if (c === "owner") {
      const who = i.ownerId ? owners[i.ownerId] ?? "" : "";
      return who ? <span className="who"><span className="who-av" aria-hidden="true">{who.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>{who}</span> : <span className="none">–</span>;
    }
    if (c === "priority") return i.priority ? <span className={`pri pri-${i.priority}`}>{t(`priority.${i.priority}` as MessageKey)}</span> : "–";
    // Each group keeps its colour from the Overview: blue, teal, purple in order.
    if (c === "phase") return i.phaseId && phases[i.phaseId] ? <span className={`grp grp-${Object.keys(phases).indexOf(i.phaseId) % 3}`}>{phases[i.phaseId]}</span> : <span className="none">–</span>;
    if (c === "due") {
      if (kind === "decision") return day((i.createdAt ?? "").slice(0, 10) || null);
      if (i.status === "done" || i.status === "closed") return i.dueDate ? <span className="due-done">{day(i.dueDate)}</span> : "";
      return i.dueDate && i.dueDate < today ? <span className="due-late">{day(i.dueDate)}<small>{t("items.overdue")}</small></span> : i.dueDate ? <span className="due">{day(i.dueDate)}</span> : "";
    }
    return c === "site" ? i.site : i.costCode;
  };
  // Decisions have no owner, priority, site or cost code; risks have an owner and a due date.
  const cols = ORDER.filter((c) => columns.includes(c) && (kind === "task" || (kind === "risk" && (c === "owner" || c === "due")) || (kind === "decision" && c === "due")));
  const heading = (c: Column) => (c === "due" ? t(kind === "task" ? "items.col.dueDone" : kind === "risk" ? "board.due" : "items.col.updated") : t(HEAD[c]));
  const idOf = (i: ManualItem) => (prefix && i.number ? `${prefix}-${i.number}` : "");
  // Tasks read like a task list: one band per status (attention first), each with its count and an add link, no status column.
  const grouped = kind === "task";
  // Tasks band by status; decisions and risks are one band each, keeping their own status column.
  const bands: { key: string; label: string; list: Row[] }[] = grouped
    ? GROUPS.map((g) => ({ key: g, label: t(`status.${g}` as MessageKey), list: rows.filter((r) => r.item.status === g) })).filter((x) => x.list.length)
    : [{ key: kind, label: t(`items.group.${kind}` as MessageKey), list: rows }];
  const table = (list: Row[], caption: string) => (
    <table>
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{t("link.title")}</th>
          {!grouped && <th scope="col">{t("board.statusLabel")}</th>}
          {cols.map((c) => <th key={c} scope="col" className={`col-${c}`}>{heading(c)}</th>)}
          {menu && <th scope="col"><span className="sr-only">{t("items.rowOptions")}</span></th>}
        </tr>
      </thead>
      <tbody>
        {list.map(({ item }) => (
          <tr key={item.id} data-id={item.id} className={item.id === selected ? "sel" : undefined} aria-selected={item.id === selected}>
            <td className="ident">
              {idOf(item) && <span className="item-code">{idOf(item)}</span>}
              <b>{sheetHref ? <a href={sheetHref(item.id)} data-row>{item.title}</a> : item.title}</b>{kind === "risk" && item.riskKind === "issue" && ` (${t("kind.issue")})`}
              {rewards && kind === "risk" && item.riskKind !== "issue" && isEarlyWarning(item.createdAt, item.dueDate) && <> <span className="badge">{t("rewards.early")}</span></>}
              {(item.details || item.site) && <span className="meta">{(item.details || item.site).split("\n")[0]}</span>}
            </td>
            {!grouped && <td className={`state state-${state(item)}`}><span className="state-dot" aria-hidden="true" />{stateLabel(item)}</td>}
            {cols.map((c) => <td key={c} className={`col-${c}`}>{c === "due" && !cell(item, c) && sheetHref && grouped ? <a className="add-date" href={sheetHref(item.id)}>{t("items.addDate")}</a> : cell(item, c)}</td>)}
            {menu && <td className="row-menu">{menu(item)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="items-table items-flat items-bands">
      {bands.map(({ key: g, label, list }) => (
        <details key={g} className="items-band" data-status={g} open>
          <summary>
            <span className="band-dot" aria-hidden="true" />
            <span className="band-name">{label}</span>
            <span className="band-count">{list.length}</span>
            <svg className="band-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5" /></svg>
            {addHref && <a className="band-add" href={addHref} aria-label={t(grouped ? "items.addTask" : `items.create.${kind}` as MessageKey)} title={t(grouped ? "items.addTask" : `items.create.${kind}` as MessageKey)}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></a>}
          </summary>
          {table(list, grouped ? `${t("items.group.task")}: ${label}` : label)}
        </details>
      ))}
    </div>
  );
}
