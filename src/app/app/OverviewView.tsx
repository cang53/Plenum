import type { MessageKey } from "@/lib/messages";

type Tone = "ok" | "warn" | "bad" | "todo" | "info";
const CHIP: Record<Tone, string> = { ok: "c-green", warn: "c-amber", bad: "c-red", todo: "c-neutral", info: "c-blue" };
type Card = { id: string; title: string; href: string; chip: string; tone: Tone; meta: string };
export type OverviewData = {
  projectName: string;
  dateLabel: string;
  headline: string;
  timelineHref: string;
  reviewHref: string;
  newTaskHref: string;
  membersHref: string;
  health: { label: string; tone: Tone; note: string; author: string; dateLabel: string } | null;
  attention: Card[];
  suggestion: { title: string; reason: string; details: string; href: string } | null;
  waiting: number;
  percent: number;
  counts: { done: number; in_progress: number; blocked: number; todo: number };
  overdue: number;
  nextMilestone: { title: string; days: number } | null;
  risks: { open: number; high: number };
  phases: { name: string; label: string; tone: Tone; percent: number; finish: string | null }[];
  week: { key: string; label: string; count: number; tasks: { id: string; title: string; href: string; chip: string; tone: Tone; date: string; initials: string }[] }[];
  calendar: { title: string; prevHref: string; nextHref: string; days: string[]; cells: { n: number | null; today?: boolean; milestone?: boolean; task?: boolean }[] };
  crew: { role: string; people: { initials: string; name: string }[]; pending: { initials: string; email: string }[] }[];
  crewTotal: number;
  canInvite: boolean;
  events: { text: string; dateLabel: string }[];
};

const Svg = ({ size, children }: { size: number; children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const Arrow = ({ size = 18 }: { size?: number }) => <Svg size={size}><path d="M5 12h14M13 6l6 6-6 6" /></Svg>;

// The Overview from the "Line 4 retrofit · Open overview" frame: heading, project pulse, phases and this week on the left,
// calendar and crew on the right. Updates, the AI suggestion (with its source and the review step) and what needs attention
// follow underneath only when there is something to show. Pure markup from aggregate numbers; the live page and /demo/overview feed it.
export function OverviewView({ t, data, write }: { t: (key: MessageKey) => string; data: OverviewData; write?: React.ReactNode }) {
  const fill = (key: MessageKey, v: Record<string, string | number>) => Object.entries(v).reduce((s, [k, x]) => s.replace(`{${k}}`, String(x)), t(key));
  const chip = (tone: Tone, text: string) => <span className={`chip ${CHIP[tone]}`}>{text}</span>;
  const total = data.counts.done + data.counts.in_progress + data.counts.blocked + data.counts.todo;
  const lead = data.crew.flatMap((c) => [...c.people.map((p) => ({ initials: p.initials, name: p.name, role: c.role, pending: false })), ...c.pending.map((p) => ({ initials: p.initials, name: p.email, role: t("overview.crew.pendingLabel"), pending: true }))])[0];
  const more = data.health || data.suggestion || data.attention.length > 0 || data.events.length > 0 || write;
  return (
    <div className="ovx">
      <header className="ovx-heading">
        <h1>{data.projectName}</h1>
        <p>{fill("overview.today", { date: data.dateLabel })}</p>
      </header>

      <section className="ovx-pulse" aria-label={t("overview.healthTitle")}>
        <div className="ovx-metric ovx-done">
          <h2>{t("overview.m.done")}</h2>
          <div className="ovx-done-row">
            <b>{data.percent}%</b>
            <div>
              <p>{fill("overview.basis", { done: data.counts.done, total })}</p>
              {data.overdue > 0 && <p className="ovx-overdue"><Svg size={16}><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.01" /></Svg>{fill("overview.overdueCount", { n: data.overdue })}</p>}
            </div>
          </div>
          <span className="ovx-track" role="progressbar" aria-valuenow={data.percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("overview.m.done")}><i style={{ width: `${data.percent}%` }} /></span>
        </div>
        <div className="ovx-metric">
          <h2>{t("overview.m.waiting")}</h2>
          <b>{data.waiting}</b>
          {data.waiting > 0 ? <a href={data.reviewHref}>{fill("overview.wait.sub", { n: data.waiting })}</a> : <p>{t("overview.m.waitingNone")}</p>}
        </div>
        <div className="ovx-metric">
          <h2>{t("overview.m.risksOpen")}</h2>
          <b>{data.risks.open}</b>
          <p className={data.risks.high > 0 ? "ovx-bad" : "ovx-ok"}>{fill("overview.m.high", { n: data.risks.high })}</p>
        </div>
        <div className="ovx-metric">
          <h2>{t("overview.m.milestone")}</h2>
          {data.nextMilestone ? <b>{data.nextMilestone.days}</b> : <b className="ovx-none" aria-hidden="true">—</b>}
          <p>{data.nextMilestone ? fill("overview.m.days", { n: data.nextMilestone.days, title: data.nextMilestone.title }) : t("overview.m.daysNone")}</p>
        </div>
      </section>

      <div className="ovx-cols">
        <div className="ovx-main">
          {data.phases.length > 0 && (
            <section className="ovx-phases" aria-labelledby="ovx-phases">
              <div className="ovx-head">
                <div><h2 id="ovx-phases">{t("overview.phases")}</h2><p>{t("overview.phases.sub")}</p></div>
                <a className="ovx-link" href={data.timelineHref}>{t("overview.openPlan")}<Arrow /></a>
              </div>
              <table>
                <thead><tr><th scope="col">{t("overview.col.phase")}</th><th scope="col">{t("timesheets.col.status")}</th><th scope="col">{t("overview.col.progress")}</th><th scope="col">{t("overview.col.finish")}</th></tr></thead>
                <tbody>
                  {data.phases.map((p, i) => (
                    <tr key={p.name}>
                      <td><span className={`ovx-phase ph-${i % 3}`}>{p.name}</span></td>
                      <td><span className={`ovx-status ovx-st-${p.tone}`}>{p.label}</span></td>
                      <td><span className="ovx-prog"><span className="ovx-bar"><i style={{ width: `${p.percent}%` }} /></span><span className={p.percent === 100 ? "ovx-full" : undefined}>{p.percent}%</span></span></td>
                      <td>{p.finish ?? <span className="ovx-dim">–</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <section className="ovx-week" aria-labelledby="ovx-week">
            <h2 id="ovx-week">{t("overview.week.title")}</h2>
            <p>{t("overview.week.sub")}</p>
            <ul>
              {data.week.map((c) => (
                <li key={c.key} className={`wk-${c.key}`}><b>{c.count}</b><span>{c.label}</span></li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="ovx-side">
          <section className="ovx-cal" aria-labelledby="ovx-cal">
            <h2 id="ovx-cal">{t("overview.cal.title")}</h2>
            <p>{t("overview.cal.sub")}</p>
            <div className="ovx-month">
              <h3>{data.calendar.title}</h3>
              <a href={data.calendar.prevHref} aria-label={t("overview.cal.prev")}><Svg size={18}><path d="M14 7l-5 5 5 5" /></Svg></a>
              <a href={data.calendar.nextHref} aria-label={t("overview.cal.next")}><Svg size={18}><path d="M10 7l5 5-5 5" /></Svg></a>
            </div>
            <div className="ovx-grid">
              {data.calendar.days.map((d, i) => <span key={i} className="dow">{d}</span>)}
              {data.calendar.cells.map((c, i) => (
                <span key={i} className={[c.today && "today", i % 7 > 4 && "wkend"].filter(Boolean).join(" ") || undefined}>
                  {c.n}{(c.milestone || c.task) && <i className={c.milestone ? "ms" : "tk"} />}
                  {c.milestone && <span className="sr-only">{t("overview.cal.milestone")}</span>}
                  {c.task && !c.milestone && <span className="sr-only">{t("overview.cal.task")}</span>}
                </span>
              ))}
            </div>
            <div className="ovx-legend"><span><i className="ms" />{t("overview.cal.milestone")}</span><span><i className="tk" />{t("overview.cal.task")}</span></div>
          </section>
          {lead && (
            <section className="ovx-crew" aria-labelledby="ovx-crew">
              <div className="ovx-crew-head">
                <h2 id="ovx-crew">{t("overview.crew.title")}</h2>
                <span>{data.crewTotal === 1 ? t("overview.crew.one") : fill("overview.team.sub", { n: data.crewTotal })}</span>
                {data.canInvite && <a className="ovx-link" href={data.membersHref}><Svg size={18}><circle cx="9" cy="8" r="3.5" /><path d="M3 20a6 6 0 0 1 12 0M19 8v6M16 11h6" /></Svg>{t("overview.team.invite")}</a>}
              </div>
              <div className="ovx-person">
                <span className={`ovx-tile${lead.pending ? " pending" : ""}`} role="img" aria-label={`${lead.name}, ${lead.role}`}>{lead.initials}{!lead.pending && <i />}</span>
                <span><b>{lead.name}</b><span>{lead.role}</span></span>
              </div>
              <div className="ovx-crew-foot">
                <span>{t("overview.crew.grouped")}</span>
                <a className="ovx-link" href={data.membersHref}>{t("overview.team.all")}<Arrow size={17} /></a>
              </div>
            </section>
          )}
        </aside>
      </div>

      {more && (
        <section className="ovx-more" aria-label={t("overview.more")}>
          {write}
          {data.health && (
            <div className="ovx-note">
              {chip(data.health.tone, data.health.label)}
              <p>{data.health.note}</p>
              <span className="ovx-dim">{data.health.author} · {data.health.dateLabel}</span>
            </div>
          )}
          {data.suggestion && (
            <article className="ovx-ai" aria-labelledby="ovx-ai">
              <div className="ovx-head">
                <div><h3 id="ovx-ai">{data.suggestion.title}</h3><p>{data.suggestion.details}</p></div>
                {chip("info", t("overview.aiLabel"))}
              </div>
              <blockquote><p>{data.suggestion.reason}</p><a href={data.suggestion.href}>{t("overview.source")}</a></blockquote>
              <a className="btn btn-primary" href={data.reviewHref}>{t("overview.reviewSuggestion")}</a>
              <p className="ovx-dim">{t("overview.policy")}</p>
            </article>
          )}
          {data.attention.length > 0 && (
            <ul className="ovx-list" aria-label={t("overview.attention")}>
              {data.attention.map((a) => <li key={a.id}><span><a href={a.href}>{a.title}</a><span className="ovx-dim">{a.meta}</span></span>{chip(a.tone, a.chip)}</li>)}
            </ul>
          )}
          {data.events.length > 0 && (
            <div>
              <h3>{t("overview.recent")}</h3>
              <ul className="ovx-list">{data.events.map((e, i) => <li key={i}><span>{e.text}</span><span className="ovx-dim">{e.dateLabel}</span></li>)}</ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
