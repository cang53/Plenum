"use client";

import { useEffect, useRef, useState } from "react";

type Labels = { selected: string; clear: string; remove: string; title: string; titleOne: string; body: string; cancel: string; confirm: string };

// Makes the file list selectable, like a file manager: the round on each row selects it, Ctrl/⌘-click adds or removes one, Shift-click
// selects a range, Ctrl/⌘+A selects all, the arrows move (Shift extends), Space toggles, Enter or a double-click opens,
// Esc clears, Delete removes what the person may remove. It works on the rows of the table with id `table`
// (each row: data-key, data-open, data-removable), so the server keeps drawing the list.
export function LibrarySelect({ table, labels, action, hidden, canRemove }: { table: string; labels: Labels; action: (form: FormData) => void | Promise<void>; hidden: Record<string, string>; canRemove: boolean }) {
  const [keys, setKeys] = useState<string[]>([]);
  const state = useRef({ keys: [] as string[], anchor: -1, cursor: -1 });
  const dialog = useRef<HTMLDialogElement>(null);
  const removable = useRef<string[]>([]);
  const [removeIds, setRemoveIds] = useState<string[]>([]);

  useEffect(() => {
    const root = document.getElementById(table);
    if (!root) return;
    const rows = () => [...root.querySelectorAll<HTMLTableRowElement>("tbody tr[data-key]")];
    const paint = (next: string[], cursor = state.current.cursor) => {
      state.current = { ...state.current, keys: next, cursor };
      const all = rows();
      all.forEach((r, i) => {
        const on = next.includes(r.dataset.key as string);
        r.setAttribute("aria-selected", String(on));
        r.querySelector(".lb-round")?.setAttribute("aria-checked", String(on));
        r.tabIndex = i === cursor || (cursor < 0 && i === 0) ? 0 : -1;
      });
      all[cursor]?.scrollIntoView({ block: "nearest" });
      root.querySelector(".lb-round[data-all]")?.setAttribute("aria-checked", next.length === 0 ? "false" : next.length === all.length ? "true" : "mixed");
      setKeys(next);
      setRemoveIds(canRemove ? all.filter((r) => next.includes(r.dataset.key as string) && r.dataset.removable === "true").map((r) => r.dataset.key as string) : []);
    };
    const range = (a: number, b: number) => rows().slice(Math.min(a, b), Math.max(a, b) + 1).map((r) => r.dataset.key as string);
    const select = (i: number, how: "one" | "toggle" | "range") => {
      const all = rows();
      const key = all[i]?.dataset.key;
      if (!key) return;
      const { keys: cur, anchor } = state.current;
      if (how === "toggle") { paint(cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key], i); state.current.anchor = i; }
      else if (how === "range") paint(range(anchor < 0 ? i : anchor, i), i);
      else { paint([key], i); state.current.anchor = i; }
      all[i].focus({ preventScroll: true });
    };
    const rowOf = (e: Event) => (e.target as HTMLElement).closest<HTMLTableRowElement>("tbody tr[data-key]");
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // The round on the left toggles one row; the one in the header selects all, or clears when everything is selected.
      const round = target.closest<HTMLElement>(".lb-round");
      if (round) {
        e.preventDefault();
        if (round.hasAttribute("data-all")) { paint(state.current.keys.length === rows().length ? [] : rows().map((r) => r.dataset.key as string), Math.max(0, state.current.cursor)); return; }
        const row = rowOf(e);
        if (row) select(rows().indexOf(row), e.shiftKey ? "range" : "toggle");
        return;
      }
      const row = rowOf(e);
      // Ctrl/⌘ or Shift with a click selects as in a file manager; a plain click follows the link as usual.
      if (!row || target.closest("details, button, form") || !(e.shiftKey || e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      select(rows().indexOf(row), e.shiftKey ? "range" : "toggle");
    };
    const onDouble = (e: MouseEvent) => { const row = rowOf(e); if (row?.dataset.open && !(e.target as HTMLElement).closest("details, button, form")) window.location.assign(row.dataset.open); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, details[open]")) return;
      const all = rows();
      if (!all.length) return;
      const cur = Math.max(0, state.current.cursor);
      const mod = e.metaKey || e.ctrlKey;
      const go = (i: number) => { e.preventDefault(); select(Math.min(all.length - 1, Math.max(0, i)), e.shiftKey ? "range" : "one"); };
      if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); paint(all.map((r) => r.dataset.key as string), cur); state.current.anchor = 0; }
      else if (e.key === "ArrowDown") go(state.current.cursor < 0 ? 0 : cur + 1);
      else if (e.key === "ArrowUp") go(cur - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(all.length - 1);
      else if (e.key === " ") { e.preventDefault(); select(cur, "toggle"); }
      else if (e.key === "Enter") { const open = all[cur]?.dataset.open; if (open) window.location.assign(open); }
      else if (e.key === "Escape") { if (state.current.keys.length) { e.preventDefault(); paint([], cur); } }
      else if ((e.key === "Delete" || e.key === "Backspace") && canRemove) {
        const ids = all.filter((r) => state.current.keys.includes(r.dataset.key as string) && r.dataset.removable === "true");
        if (ids.length) { e.preventDefault(); removable.current = ids.map((r) => r.dataset.key as string); setRemoveIds(removable.current); dialog.current?.showModal(); }
      }
    };
    root.addEventListener("click", onClick);
    root.addEventListener("dblclick", onDouble);
    root.addEventListener("keydown", onKey);
    paint([], -1);
    return () => { root.removeEventListener("click", onClick); root.removeEventListener("dblclick", onDouble); root.removeEventListener("keydown", onKey); };
  }, [table, canRemove]);

  const clear = () => { document.getElementById(table)?.querySelectorAll("tbody tr[aria-selected='true']").forEach((r) => r.setAttribute("aria-selected", "false")); state.current.keys = []; setKeys([]); setRemoveIds([]); };
  const ids = removeIds.map((k) => k.slice(2));
  return (
    <>
      {keys.length > 0 && (
        <div className="lb-selbar" role="status">
          <b>{labels.selected.replace("{n}", String(keys.length))}</b>
          {canRemove && removeIds.length > 0 && <button type="button" className="lb-selbtn lb-danger" onClick={() => dialog.current?.showModal()}>{labels.remove}</button>}
          <button type="button" className="lb-selbtn" onClick={clear}>{labels.clear}</button>
        </div>
      )}
      <dialog ref={dialog} className="dialog" aria-labelledby="lb-del-h">
        <h2 id="lb-del-h">{(ids.length === 1 ? labels.titleOne : labels.title).replace("{n}", String(ids.length))}</h2>
        <p>{labels.body}</p>
        <form action={action}>
          {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {ids.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => dialog.current?.close()}>{labels.cancel}</button>
            <button type="submit" className="btn btn-primary">{labels.confirm}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
