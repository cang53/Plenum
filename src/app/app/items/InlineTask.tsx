"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { ManualItem } from "@/data/live";
import { STATUSES } from "@/domain/board";
import { PRIORITIES } from "@/domain/items";
import type { SaveResult } from "@/domain/saveState";
import type { MessageKey } from "@/lib/messages";
import { saveItem } from "./actions";
import type { Plan } from "./ItemFields";

// The task details, editable where they stand: every field looks like the read-only panel and saves on its own
// (a choice at once, typed text when the field is left). Fields the panel does not show travel along unchanged.
export function InlineTask({ item, plan, code, kindLabel, kindIcon, t }: { item: ManualItem; plan: Plan; code?: string; kindLabel: string; kindIcon: string; t: (key: MessageKey) => string }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [state, run, pending] = useActionState(saveItem, { status: "idle" } as SaveResult);
  useEffect(() => { if (state.status === "saved") startTransition(() => router.refresh()); }, [state, router]);
  const save = () => form.current?.requestSubmit();
  // Typed text saves when the field is left, and only if it changed.
  const onBlurSave = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { if (e.currentTarget.value !== e.currentTarget.defaultValue) save(); };
  const enterSaves = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } };
  const note = pending ? t("items.inline.saving") : state.status === "saved" ? t("items.inline.saved") : state.status === "invalid" ? t(state.message) : state.status === "error" || state.status === "conflict" ? t("items.inline.failed") : "";
  const others = plan.tasks.filter((x) => x.id !== item.id);
  return (
    <form ref={form} action={run} className="inline-task" aria-label={t("items.detail.task")}>
      <input type="hidden" name="kind" value="task" />
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="site" value={item.site} />
      <input type="hidden" name="riskKind" value={item.riskKind} />
      {item.isMilestone && <input type="hidden" name="isMilestone" value="on" />}
      {item.sourceMessageId && <input type="hidden" name="sourceMessageId" value={item.sourceMessageId} />}
      {item.predecessorIds.map((p) => <input key={p} type="hidden" name="predecessorIds" value={p} />)}

      <section className="wide insp-identity">
        <p className="insp-kindline">
          <span className="ik-kind"><span aria-hidden="true">{kindIcon}</span> {kindLabel}</span>
          {code && <span className="ik-code">{code}</span>}
          <span className="ik-state ie-pill" data-state={item.status}>
            <span aria-hidden="true" />
            <select name="status" defaultValue={item.status} aria-label={t("board.statusLabel")} onChange={save}>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}` as MessageKey)}</option>)}
            </select>
          </span>
          <span className="ie-note" role="status" data-state={state.status}>{note}</span>
        </p>
        <input className="insp-title ie" name="title" defaultValue={item.title} required maxLength={200} aria-label={t("items.title")} onBlur={onBlurSave} onKeyDown={enterSaves} />
        <textarea className="insp-text ie" name="details" defaultValue={item.details} rows={1} placeholder={t("taskDetail.noDetails")} aria-label={t("items.detailsCaption")} onBlur={onBlurSave} />
      </section>
      <p className="insp-caption">{t("items.detailsCaption")}</p>
      <div className="wide insp-props ie-props">
        <label className="rp"><span>{t("items.owner")}</span>
          <select name="ownerId" defaultValue={item.ownerId ?? ""} onChange={save}>
            <option value="">{t("items.none")}</option>
            {plan.members.map((m) => <option key={m.userId} value={m.userId}>{m.name || m.email}</option>)}
          </select>
        </label>
        <label className="rp"><span>{t("items.phase")}</span>
          <select name="phaseId" defaultValue={item.phaseId ?? ""} onChange={save}>
            <option value="">{t("items.none")}</option>
            {plan.phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="rp"><span>{t("items.start")}</span><input type="date" name="startDate" defaultValue={item.startDate ?? ""} onChange={save} /></label>
        <label className="rp"><span>{t("board.due")}</span><input type="date" name="dueDate" defaultValue={item.dueDate ?? ""} onChange={save} /></label>
        <label className="rp"><span>{t("items.costCode")}</span><input name="costCode" defaultValue={item.costCode} placeholder={t("items.none")} maxLength={40} onBlur={onBlurSave} onKeyDown={enterSaves} /></label>
        <label className="rp"><span>{t("items.priority")}</span>
          <select name="priority" defaultValue={item.priority || "normal"} onChange={save}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}` as MessageKey)}</option>)}
          </select>
        </label>
        <label className="rp full"><span>{t("items.parentGrouping")}</span>
          <select name="parentId" defaultValue={item.parentId ?? ""} onChange={save}>
            <option value="">{t("items.none")}</option>
            {others.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>
        </label>
      </div>
    </form>
  );
}
