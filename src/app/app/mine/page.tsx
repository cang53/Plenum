import { cookies } from "next/headers";
import { supabaseServer } from "@/auth/supabase";
import { getThread } from "@/data/live";
import { currentProject, listMembers, listProjects } from "@/data/projects";
import { demoProject } from "@/data/demo";
import { filterChats, groupChats, whenLabel, type ChatTab } from "@/domain/myChatroom";
import { panelMessages } from "@/domain/threadPanel";
import { AGENT_ADDRESS } from "@/domain/agent";
import type { MentionItem } from "@/domain/mentions";
import { ThreadReply } from "../stream/ThreadReply";
import { composerLabels } from "../stream/StreamView";
import { createChatroom } from "../actions";
import { getLocale, getT } from "@/lib/locale";
import { intlLocale, type MessageKey } from "@/lib/messages";

export const dynamic = "force-dynamic";

const Svg = ({ size, children }: { size: number; children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const Hash = ({ size }: { size: number }) => <Svg size={size}><path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h15M4 15h15" /></Svg>;
const Bubble = () => <Svg size={15}><path d="M4 5h16v11H9l-5 4zM8 9h8M8 12.5h5" /></Svg>;

// My Chatroom from the "Line 4 retrofit · My chatroom" frame: every chat with its linked threads on the left, the picked thread on the right
// with its replies and a reply box. Only messages sent to the project are read; nothing is counted per person.
export default async function MyChatroomPage({ searchParams }: { searchParams: Promise<{ project?: string; tab?: string; q?: string; thread?: string }> }) {
  const t = await getT();
  const locale = intlLocale[await getLocale()];
  const supabase = await supabaseServer();
  const { project: chosen, tab: tabParam, q = "", thread: threadParam } = await searchParams;
  const project = currentProject(await listProjects(supabase), chosen);
  if (!project) return <main id="main" className="page"><p>{t("projects.empty")}</p></main>;
  const tab: ChatTab = tabParam === "unread" || tabParam === "threads" ? tabParam : "all";
  const me = (await supabase.auth.getUser()).data.user?.email ?? undefined;
  const tz = demoProject.timeZone;
  const now = new Date();
  const fill = (key: MessageKey, v: Record<string, string | number>) => Object.entries(v).reduce((s, [k, x]) => s.replace(`{${k}}`, String(x)), t(key));
  const count = (n: number, one: MessageKey, other: MessageKey) => (n === 1 ? t(one) : fill(other, { n }));
  const when = (iso: string) => whenLabel(iso, now, tz, locale, t("mine.yesterday"));

  // Quietly empty until the chatroom migrations are applied.
  const [{ data: roomRows }, { data: threadRows }] = await Promise.all([
    supabase.from("chatrooms").select("id, name, emoji, is_general").eq("project_id", project.id),
    supabase.from("threads").select("id, title, chatroom_id, created_at").eq("project_id", project.id).is("done_at", null),
  ]);
  const ids = (threadRows ?? []).map((r) => r.id as string);
  const { data: msgRows } = ids.length
    ? await supabase.from("messages").select("thread_id, from_name, from_address, body_text, received_at, thread_reply").eq("project_id", project.id).in("thread_id", ids).order("received_at", { ascending: false }).limit(2000)
    : { data: [] };
  const readAt = (await cookies()).get(`stream-read-${project.id}`)?.value;
  const all = groupChats(
    (roomRows ?? []).map((r) => ({ id: r.id as string, name: r.name as string, emoji: (r.emoji as string) ?? "", general: !!r.is_general })),
    (threadRows ?? []).map((r) => ({ id: r.id as string, title: r.title as string, chatroomId: r.chatroom_id as string, createdAt: r.created_at as string })),
    (msgRows ?? []).map((m) => ({ threadId: m.thread_id as string, fromName: m.from_name as string | null, fromAddress: m.from_address as string, body: (m.body_text as string) ?? "", at: m.received_at as string, reply: !!m.thread_reply })),
    readAt, me,
  );
  const groups = filterChats(all, tab, q);
  const threadTotal = all.reduce((n, g) => n + g.threads.length, 0);
  const unreadTotal = all.reduce((n, g) => n + g.unread, 0);
  const shownThreads = groups.reduce((n, g) => n + g.threads.length, 0);

  const link = (p: Record<string, string | undefined>) => {
    const s = new URLSearchParams({ project: project.id, ...(tab !== "all" ? { tab } : {}), ...(q ? { q } : {}) });
    for (const [k, v] of Object.entries(p)) if (v) s.set(k, v); else s.delete(k);
    return `/app/mine?${s.toString()}`;
  };
  // The picked thread, else the most recent one shown.
  const pickedId = threadParam ?? groups.flatMap((g) => g.threads).sort((a, b) => b.lastAt.localeCompare(a.lastAt))[0]?.id;
  const pickedRoom = all.find((g) => g.threads.some((x) => x.id === pickedId));
  const detail = pickedId ? await getThread(supabase, project.id, pickedId) : null;
  const time = new Intl.DateTimeFormat(locale, { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
  const shown = detail?.rootId ? panelMessages(detail.rows, detail.rootId, (iso) => time.format(new Date(iso))) : null;
  const isAgent = (id: string) => detail?.rows.find((r) => r.id === id)?.fromAddress === AGENT_ADDRESS;
  const people = detail ? await listMembers(supabase, project.id).catch(() => []) : [];
  const mentions: MentionItem[] = [
    ...people.map((m) => ({ id: m.userId, type: "person" as const, label: m.name || m.email, href: `/app/members?project=${project.id}` })),
    { id: "cobia", type: "agent", label: t("stream.agent.name"), href: `/app/stream?project=${project.id}` },
  ];
  const tabs: { key: ChatTab; label: string; n: number }[] = [
    { key: "all", label: t("mine.tab.all"), n: all.length },
    { key: "unread", label: t("mine.tab.unread"), n: unreadTotal },
    { key: "threads", label: t("mine.tab.threads"), n: threadTotal },
  ];

  return (
    <main id="main" className="page chatroom">
      <header className="cr-heading">
        <div>
          <h1>{t("mine.title")}</h1>
          <p>{t("mine.lead")}</p>
        </div>
        <form className="cr-search" action="/app/mine" method="get" role="search">
          <input type="hidden" name="project" value={project.id} />
          {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
          <Svg size={18}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></Svg>
          <input type="search" name="q" defaultValue={q} maxLength={200} autoComplete="off" aria-label={t("mine.search")} placeholder={t("mine.search")} />
        </form>
        <details className="cr-new">
          <summary><Svg size={20}><path d="M12 5v14M5 12h14" /></Svg>{t("mine.newChat")}</summary>
          <form action={createChatroom}>
            <input type="hidden" name="projectId" value={project.id} />
            <input name="name" className="field" required maxLength={80} autoComplete="off" aria-label={t("shell.chatroomName")} placeholder={t("shell.chatroomName")} />
            <button type="submit" className="btn btn-primary">{t("mine.newChat")}</button>
          </form>
        </details>
      </header>

      <div className="cr-filters">
        <nav aria-label={t("mine.tabs")}>
          {tabs.map((x) => <a key={x.key} href={link({ tab: x.key === "all" ? undefined : x.key, thread: undefined })} aria-current={tab === x.key ? "page" : undefined}>{x.label}<span>{x.n}</span></a>)}
        </nav>
        <span className="cr-order"><Svg size={17}><rect x="4" y="5" width="16" height="5" rx="1.5" /><rect x="4" y="14" width="16" height="5" rx="1.5" /></Svg>{t("mine.groupBy")}</span>
        <span className="cr-order">{t("mine.sortLatest")}<Svg size={17}><path d="M8 4v16M5 7l3-3 3 3M16 20V4M13 17l3 3 3-3" /></Svg></span>
      </div>

      <div className="cr-cols">
        <section className="cr-list" aria-labelledby="cr-list">
          <div className="cr-list-head"><h2 id="cr-list">{t("mine.listTitle")}</h2><span>{t("mine.sortLatest")}</span></div>
          {groups.length === 0 && <p className="cr-dim">{q ? t("mine.none") : t("mine.empty")}</p>}
          {groups.map((g) => (
            <details key={g.id} className="cr-chat" open>
              <summary>
                <span className="cr-hash"><Hash size={23} /></span>
                <span className="cr-chat-name">
                  <a href={`/app/stream?project=${project.id}&room=${g.id}`}>{g.emoji ? `${g.emoji} ` : ""}{g.name}</a>
                  <small>{count(g.threads.length, "mine.threads.one", "mine.threads.other")}</small>
                </span>
                {g.unread > 0 && <span className="cr-unread">{fill("mine.unread", { n: g.unread })}</span>}
                {g.lastAt && <span className="cr-time">{when(g.lastAt)}</span>}
                <span className="cr-chev" role="img" aria-label={fill("mine.fold", { n: g.name })}><Svg size={16}><path d="M7 10l5 5 5-5" /></Svg></span>
              </summary>
              {g.threads.length === 0 ? <p className="cr-dim cr-empty">{t("mine.noThreads")}</p> : (
                <ul>
                  {g.threads.map((x) => (
                    <li key={x.id}>
                      <a href={link({ thread: x.id })} aria-current={x.id === pickedId ? "true" : undefined} className={x.unread ? "unread" : undefined}>
                        <b>{x.title}</b>
                        <time dateTime={x.lastAt}>{when(x.lastAt)}</time>
                        {x.snippet && <span className="cr-snippet">{x.snippet}</span>}
                        <span className="cr-meta"><span className="cr-replies"><Bubble />{count(x.replies, "mine.replies.one", "mine.replies.other")}</span>{x.author && <span>·  {x.author}</span>}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          ))}
          <footer className="cr-foot"><span>{fill("mine.footer", { chats: groups.length, threads: shownThreads })}</span><span>{t("mine.footerNote")}</span></footer>
        </section>

        <section className="cr-preview chat" aria-labelledby="cr-preview">
          {detail && shown?.root ? (
            <>
              <div className="cr-crumb">
                <a href={`/app/stream?project=${project.id}&room=${pickedRoom?.id ?? ""}`}><Hash size={16} />{pickedRoom?.name}</a>
                <Svg size={14}><path d="M10 7l5 5-5 5" /></Svg>
                <span>{t("mine.thread")}</span>
                <a className="cr-expand" href={`/app/stream?project=${project.id}&room=${pickedRoom?.id ?? ""}&thread=${detail.id}&full=1`} aria-label={t("mine.expand")} title={t("mine.expand")}><Svg size={18}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Svg></a>
              </div>
              <h2 id="cr-preview">{detail.title}</h2>
              <p className="cr-dim cr-count">{count(shown.replies.length, "mine.replies.one", "mine.replies.other")}</p>
              <article className="cr-msg cr-root">
                <span className={`cr-av${isAgent(shown.root.id) ? " agent" : ""}`} aria-hidden="true">{shown.root.initial}</span>
                <div><p className="cr-who"><b>{shown.root.who}</b><time>{shown.root.time}</time></p>{shown.root.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
              </article>
              {shown.replies.length > 0 && <p className="cr-sep"><span>{count(shown.replies.length, "mine.replies.one", "mine.replies.other")}</span></p>}
              {shown.replies.map((m) => (
                <article key={m.id} className="cr-msg">
                  <span className={`cr-av${isAgent(m.id) ? " agent" : ""}`} aria-hidden="true">{m.initial}</span>
                  <div><p className={`cr-who${isAgent(m.id) ? " agent" : ""}`}><b>{m.who}</b><time>{m.time}</time></p>{m.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
                </article>
              ))}
              <ThreadReply projectId={project.id} threadId={detail.id} labels={{ send: t("stream.send") }} composer={composerLabels(t, t("thread.reply"))} mentions={mentions} />
            </>
          ) : <p id="cr-preview" className="cr-dim">{t("mine.pick")}</p>}
        </section>
      </div>
    </main>
  );
}
