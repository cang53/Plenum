import type { ManualItem } from "@/data/live";
import { ConfirmDialog } from "@/app/app/ConfirmDialog";
import type { MessageKey } from "@/lib/messages";
import { postMessage } from "@/app/app/stream/actions";
import { deleteItem, quickUpdate, toggleRisk } from "./actions";
import { STATUS_ICON } from "./ItemsTable";
import { InspectorKeys } from "./InspectorKeys";
import { CopyLink } from "./CopyLink";
import { InlineTask } from "./InlineTask";
import type { Plan } from "./ItemFields";
import { STATUSES } from "@/domain/board";
import type { Source } from "./ItemFields";

const KIND_ICON = { task: "⊘", decision: "◇", risk: "△" } as const;

type T = (key: MessageKey) => string;
export type Activity = { at: string; who: string; text: string; href?: string };
type Rel = { title: string; href: string };
type Props = {
  t: T;
  locale: string;
  item: ManualItem;
  projectId: string;
  shareHref: string;
  code?: string; // the task number with the project prefix, such as L4R-4
  plan?: Plan; // members, groups and tasks: with it a manager edits a task right in the panel
  owner?: string;
  phase?: string;
  parent?: Rel;
  predecessors?: Rel[];
  source?: Source;
  activity: Activity[];
  canManage: boolean;
  closeHref: string;
  editHref: string;
  hoursHref?: string;
  mine?: boolean;
  today?: string;
};

// Read-only inspector for one task, decision or risk, laid out as in Figma: toolbar, identity, properties, relationships, source, AI review, activity and replies, manager actions.
export function ItemDetail({ t, locale, item, projectId, shareHref, code, plan, owner, phase, parent, predecessors = [], source, activity, canManage, closeHref, editHref, hoursHref, mine = false, today = "" }: Props) {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o });
  const day = (d: string | null) => (d ? fmt({ day: "numeric", month: "short", year: "numeric" }).format(new Date(d)) : "");
  const stamp = (d: string) => fmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
  const prop = (label: string, value: string) => <div key={label} className="rp"><dt>{label}</dt><dd data-empty={!value || undefined}>{value || t("items.none")}</dd></div>;
  const kind = item.kind;
  const heading = t(`items.detail.${kind}` as MessageKey);
  const hidden = <><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={item.id} /></>;
  const state = kind === "task" ? item.status : kind === "risk" ? item.status : "";
  const stateText = kind === "task" ? t(`status.${item.status}` as MessageKey) : kind === "risk" ? t(`risk.${item.status}` as MessageKey) : "";
  const inline = kind === "task" && canManage && !!plan;
  const links = (rows: Rel[]) => rows.length ? rows.map((r) => <a key={r.href} href={r.href}>{r.title} ↗</a>) : t("items.none");
  return (
    <aside className="item-inspector item-detail" aria-label={heading}>
      <InspectorKeys closeHref={closeHref} text={{ title: t("items.unsaved"), body: t("items.discard"), keep: t("items.keepEditing"), discard: t("items.discardGo") }} />
      <header className="insp-head insp-bar">
        <div><h2>{heading}</h2><p>{t("items.detail.context").replace("{role}", t(canManage ? "items.role.manager" : "items.role.member"))}</p></div>
        {canManage && !inline && <a className="insp-edit" href={editHref}>{t("items.rowEdit")}</a>}
        <a className="insp-close" href={closeHref} aria-label={t("taskDetail.close")}><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg></a>
      </header>
      <div className="insp-body insp-read">
        {inline && <InlineTask item={item} plan={plan!} code={code} kindLabel={t(`kind.${kind}` as MessageKey)} kindIcon={KIND_ICON[kind]} t={t} />}
        {!inline && <section className="wide insp-identity">
          <p className="insp-kindline">
            <span className="ik-kind"><span aria-hidden="true">{KIND_ICON[kind]}</span> {t(`kind.${kind}` as MessageKey)}</span>
            {code && <span className="ik-code">{code}</span>}
            {state && <span className="ik-state" data-state={state}><span aria-hidden="true">{STATUS_ICON[state] ?? ""}</span> {stateText}</span>}
            {kind === "task" && item.priority && <span className="ik-pri">{t(`priority.${item.priority}` as MessageKey)}</span>}
          </p>
          <h3 className="insp-title">{item.title}</h3>
          <p className="insp-text">{item.details || t("taskDetail.noDetails")}</p>
        </section>}
        {kind === "task" && (
          <>
          {!inline && <><p className="insp-caption">{t("items.detailsCaption")}</p>
          <dl className="wide insp-props">
            {prop(t("items.owner"), owner ?? "")}{prop(t("items.phase"), phase ?? "")}
            {prop(t("items.start"), day(item.startDate))}{prop(t("board.due"), day(item.dueDate))}
            {prop(t("items.costCode"), item.costCode)}{prop(t("items.priority"), item.priority ? t(`priority.${item.priority}` as MessageKey) : "")}
            <div className="rp full"><dt>{t("items.parentGrouping")}</dt><dd data-empty={!parent || undefined}>{links(parent ? [parent] : [])}</dd></div>
          </dl></>}
          <section className="wide insp-preds" aria-labelledby="insp-preds-h">
            <div className="ip-head"><h4 id="insp-preds-h">{t("items.linkedPredecessors")}</h4><span>{t(predecessors.length === 1 ? "items.dependencyCount.one" : "items.dependencyCount").replace("{n}", String(predecessors.length))}</span></div>
            {predecessors.length ? (
              <ul>{predecessors.map((r) => (
                <li key={r.href}>
                  <span className="ip-rel" aria-hidden="true">↳</span>
                  <a href={r.href}>{r.title}</a>
                  <a className="ip-open" href={r.href} aria-label={r.title}><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3h4v4M13 3 7.5 8.5M11.5 9.5V13H3V4.5h3.5" /></svg></a>
                </li>
              ))}</ul>
            ) : <p className="insp-none">{t("items.none")}</p>}
            <p className="rel-note">{t("items.relNote")}</p>
          </section>
          </>
        )}
        {kind === "risk" && (
          <section className="wide insp-card">
            <p className="insp-card-label">{t("risk.state")}</p>
            <p>{t(`risk.${item.status}` as MessageKey)}{item.dueDate ? ` · ${t("board.due")} ${day(item.dueDate)}` : ""}{owner ? ` · ${owner}` : ""}</p>
            {canManage && (
              <form action={toggleRisk}>
                {hidden}<input type="hidden" name="to" value={item.status === "closed" ? "open" : "closed"} />
                <button className="btn btn-secondary">{t(item.status === "closed" ? "items.reopenRisk" : "items.closeRisk")}</button>
              </form>
            )}
          </section>
        )}
        {source && (
          <section className="wide insp-card" aria-label={t("items.source")}>
            <p className="insp-card-label"><a href={source.href}>{t("items.madeFrom")} ↗</a></p>
            <p>{source.subject || t("taskDetail.sourceMessage")}</p>
            <p className="insp-card-note">{[source.from, stamp(source.receivedAt)].filter(Boolean).join(" · ")}</p>
          </section>
        )}
        <div className="wide insp-attrib"><p>{t("items.createdOn").replace("{date}", stamp(item.createdAt))}</p></div>
        {source?.review && (
          <section className="wide insp-card insp-review" aria-label={t("items.reviewTitle")}>
            <p className="insp-card-label">✧ {t("items.reviewTitle")}</p>
            <p className="strong">{source.review.title}</p>
            {source.review.quote && <p className="quote">“{source.review.quote}”</p>}
            {source.review.meta && <p className="meta">{source.review.meta} ↗</p>}
            <a className="btn btn-secondary" href={source.review.href}>{t("items.reviewLink")} ↗</a>
            <p className="insp-card-note">{t("items.reviewNote")}</p>
          </section>
        )}
        {kind === "task" && mine && !canManage && (
          <form action={quickUpdate} className="wide insp-card insp-quick" aria-label={t("items.quick.title")}>
            <input type="hidden" name="id" value={item.id} />
            <p className="insp-card-label">{t("items.quick.title")}</p>
            <label>{t("items.quick.status")}<select name="status" defaultValue={item.status}>{STATUSES.map((x) => <option key={x} value={x}>{t(`status.${x}` as MessageKey)}</option>)}</select></label>
            <label>{t("items.noteLabel")}<textarea name="note" maxLength={2000} /></label>
            <div className="insp-pair">
              <label>{t("items.quick.hours")}<input type="number" name="hours" min="0" max="24" step="0.25" inputMode="decimal" /></label>
              <label>{t("items.quick.date")}<input type="date" name="date" defaultValue={today} /></label>
            </div>
            <button type="submit" className="btn btn-primary">{t("items.quick.save")}</button>
          </form>
        )}
        <section className="wide insp-activity-block" aria-label={t("items.activityReplies")}>
          <h3 className="insp-sub">{t("items.activityReplies")}</h3>
          {activity.length > 0 && (
            <ol className="insp-timeline">
              {activity.map((a, i) => (
                <li key={i} className="item-act">
                  <p className="item-act-text"><b className="item-act-who">{a.who}</b> {a.text}</p>
                  <p className="insp-card-note">{stamp(a.at)}{a.href && <> · <a href={a.href}>{t("taskDetail.sourceMessage")}</a></>}</p>
                </li>
              ))}
            </ol>
          )}
          {!activity.length && <p className="insp-card-note">{t("items.noActivity")}</p>}
        </section>
        <form action={postMessage} className="wide insp-note">
          <input type="hidden" name="projectId" value={projectId} /><input type="hidden" name="subject" value={item.title} />
          <div className="in-head">
            <label htmlFor={`reply-${item.id}`}>{t("items.replyLabel")}</label>
            <p className="insp-card-note">{owner ? t(mine ? "items.assignedYou" : "items.assignedTo").replace("{name}", owner) : t("items.replyNote")}</p>
          </div>
          <textarea id={`reply-${item.id}`} name="body" required maxLength={5000} placeholder={t("items.replyPlaceholder")} />
          <div className="insp-actions">
            {kind === "task" && hoursHref && <a className="in-hours" href={hoursHref}>{t("items.logHours")}</a>}
            <button type="submit" className="in-send">{t("items.sendReply")}<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 13.3V2.7M12 6.7 8 2.7 4 6.7" /></svg></button>
          </div>
        </form>
      </div>
      {canManage && (
        <footer className="insp-foot insp-manage">
          <CopyLink href={shareHref} label={t("items.copyLink")} done={t("items.linkCopied")} failed={t("items.copyFailed")} />
          <ConfirmDialog trigger={t("items.delete")} title={t("items.deleteTitle")} body={`${item.title}. ${t("items.deleteBody")}`} cancel={t("ui.dialog.cancel")}>
            <form action={deleteItem}>{hidden}<input type="hidden" name="back" value={closeHref} /><button className="btn btn-primary">{t("items.deleteConfirm")}</button></form>
          </ConfirmDialog>
        </footer>
      )}
    </aside>
  );
}
