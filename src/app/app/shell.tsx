"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Bell } from "./Bell";
import { ThemeToggle } from "./ThemeToggle";
import { CommandMenu } from "./CommandMenu";
import { SideIcon } from "./SideIcons";
import { NavIcon } from "./NavIcon";
import { faceStyle } from "@/lib/avatars";
import { createChatroom, setThreadDone } from "./actions";

type Group = "rail" | "top" | "more" | "settings";
type Item = { path: string; label: string; group: Group };
export type Room = { id: string; name: string; emoji: string; general: boolean; threads: { id: string; title: string; done: boolean }[] };

type Props = {
  projects: { id: string; name: string }[];
  // Chatrooms of each project with their latest threads. Missing for a project until the chatroom migration is applied.
  rooms?: Record<string, Room[]>;
  workspace?: string;
  itemsByProject: Record<string, Item[]>;
  fallbackItems: Item[];
  email: string;
  // The signed-in person's role in each project, already translated.
  roleByProject: Record<string, string>;
  unread: number;
  streamNew: Record<string, number>;
  labels: Record<"brand" | "main" | "projects" | "account" | "signOut" | "bell" | "theme" | "newTask" | "streamNew" | "railExpand" | "railCollapse", string> & Partial<Record<"home" | "chatrooms" | "crumbs" | "sections" | "search" | "myChatroom" | "project" | "switchProject" | "addChatroom" | "showThreads" | "hideThreads" | "doneThreads" | "markDone" | "reopen" | "threadDone" | "threadReopen" | "libLessons" | "libStream" | "chatroomName" | "back" | "forward" | "searchIn" | "pinned" | "demo" | "collapse" | "expand", string>> & { privacy: Record<"body" | "link", string>; menu: React.ComponentProps<typeof CommandMenu>["labels"] };
  // A template with {n}: functions cannot be passed from the server layout to this client component.
  unreadLabel: string;
  children: ReactNode;
};

// Whether the sidebar is open. Kept in localStorage when it works, in memory when it does not.
let sideMemory = true;
const subscribeSide = (cb: () => void) => { window.addEventListener("plenum-side", cb); return () => window.removeEventListener("plenum-side", cb); };
const readSide = () => { try { return localStorage.getItem("plenum-side") !== "closed"; } catch { return sideMemory; } };
// Phone width: the sidebar is a drawer over the page, opened per visit, not remembered.
const PHONE = "(max-width: 47.5rem)";
const subscribePhone = (cb: () => void) => { const m = window.matchMedia(PHONE); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
const readPhone = () => window.matchMedia(PHONE).matches;
const writeSide = (open: boolean) => {
  sideMemory = open;
  try { localStorage.setItem("plenum-side", open ? "open" : "closed"); } catch { /* not saved */ }
  window.dispatchEvent(new Event("plenum-side"));
};

export function Shell({ projects, rooms = {}, workspace, itemsByProject, fallbackItems, email, roleByProject, unread, streamNew, unreadLabel, labels, children }: Props) {
  const pathname = usePathname();
  const account = useRef<HTMLDetailsElement>(null);
  const open = useSyncExternalStore(subscribeSide, readSide, () => true);
  const phone = useSyncExternalStore(subscribePhone, readPhone, () => false);
  // The drawer belongs to the page it was opened on: going anywhere closes it.
  const [drawerFor, setDrawerFor] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // Chatrooms whose thread list was folded or unfolded by hand; otherwise only the open chatroom shows its threads.
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  // The account menu closes on a click elsewhere or Escape.
  useEffect(() => {
    const shut = (e: Event) => {
      const d = account.current;
      if (d?.open && (e.type === "keydown" ? (e as KeyboardEvent).key === "Escape" : !d.contains(e.target as Node))) d.open = false;
      if (e.type === "keydown" && (e as KeyboardEvent).key === "Escape") setDrawerFor(null);
    };
    document.addEventListener("click", shut);
    document.addEventListener("keydown", shut);
    return () => { document.removeEventListener("click", shut); document.removeEventListener("keydown", shut); };
  }, []);
  const params = useSearchParams();
  const place = `${pathname}?${params.toString()}`;
  const drawer = phone && drawerFor === place;
  const expanded = phone ? drawer : open;
  const toggleSide = () => (phone ? setDrawerFor(drawer ? null : place) : writeSide(!open));
  const project = projects.find((p) => p.id === params.get("project")) ?? projects[0];
  const items = (project && itemsByProject[project.id]) || fallbackItems;
  const href = (path: string) => (project ? `${path}?project=${project.id}` : path);
  const current = (path: string) => (path === "/app" ? pathname === path : pathname.startsWith(path));
  const fresh = project ? (streamNew[project.id] ?? 0) : 0;
  const role = project ? roleByProject[project.id] : undefined;
  // The open project's pages head the sidebar under "Project", in place of Home; chat lives under the chatrooms.
  const projectOpen = folds.project ?? true;
  const roomsOpen = folds.rooms ?? true;
  // Plan and Board are views of Tasks (switched from its second bar), so the sidebar lists Tasks only and keeps it lit on all three.
  const views = ["/app/gantt", "/app/board"];
  const tools = items.filter((i) => i.group === "rail" && i.path !== "/app/stream" && !views.includes(i.path));
  const lit = (path: string) => current(path) || (path === "/app/items" && views.some((v) => pathname.startsWith(v))) || (path === "/app/timelines" && pathname.startsWith("/app/timeline"));
  const tool = (i: Item) => (
    <li key={i.path}><a className="side-row" href={href(i.path)} aria-current={lit(i.path) ? "page" : undefined}><NavIcon name={i.path} size={20} /><span className="side-label">{i.label}</span></a></li>
  );
  const here = [...items].filter((i) => current(i.path)).sort((a, b) => b.path.length - a.path.length)[0];
  const settings = items.find((i) => i.group === "top");
  const roomId = params.get("room");
  const threadId = params.get("thread");
  const onStream = pathname.startsWith("/app/stream");
  const projectRooms = (project && rooms[project.id]) || [];
  const room = onStream ? projectRooms.find((r) => r.id === roomId) ?? projectRooms.find((r) => r.general) : undefined;
  const unfolded = (r: Room) => folds[r.id] ?? r.id === room?.id;
  const roomTitle = room ? `${room.emoji ? room.emoji + " " : ""}${room.name}` : undefined;
  // A thread opened in the big column: its chatroom becomes a link back in the breadcrumb, and the thread is the page title.
  const fullThread = onStream && params.get("full") === "1" ? room?.threads.find((t) => t.id === threadId) : undefined;
  const roomHref = project && room ? `/app/stream?project=${project.id}&room=${room.id}` : undefined;
  // The Library's open folder carries on the breadcrumb (Library / Drawings / Sub), each part a way back up.
  const libAt = pathname.startsWith("/app/library") ? params.get("at") : null;
  const libBase = `/app/library?project=${project?.id ?? ""}`;
  const libParts = libAt?.startsWith("p:") ? libAt.slice(2).split("/").filter(Boolean) : libAt === "lessons" ? [labels.libLessons ?? ""] : libAt === "stream" ? [labels.libStream ?? ""] : [];
  const libCrumbs = libParts.map((label, i) => ({ label, href: i < libParts.length - 1 ? `${libBase}&at=p:${libParts.slice(0, i + 1).join("/")}` : undefined }));
  const crumbs = [{ label: workspace }, { label: project?.name }, { label: roomTitle ?? (here && here.path !== "/app" ? here.label : undefined), href: fullThread ? roomHref : libParts.length ? `${libBase}&at=p:` : undefined }, { label: fullThread?.title }, ...libCrumbs].filter((c): c is { label: string; href?: string } => !!c.label);
  // Folded sidebar on wide screens: the same menu as an icon rail, labels shown as tooltips.
  const rail = !open && !phone;
  const demo = !!project && /\s*\(demo\)$/i.test(project.name);
  const shortName = project?.name.replace(/\s*\(demo\)$/i, "") ?? "";
  const initials = (name: string) => name.split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "#";
  const toggle = (cls: string) => (
    <button type="button" className={cls} aria-expanded={expanded} aria-controls="shell-side" aria-label={expanded ? labels.railCollapse : labels.railExpand} title={expanded ? labels.railCollapse : labels.railExpand} onClick={toggleSide}>
      {cls.includes("side-open") ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M9.5 4.5v15" stroke="currentColor" strokeWidth="1.7" /></svg> : <><NavIcon name={expanded ? "panel-close" : "panel"} size={20} /><span className="side-label" aria-hidden="true">{expanded ? labels.railCollapse : labels.railExpand}</span></>}
    </button>
  );
  return (
    <div className="shell" data-side={open ? "open" : "closed"} data-drawer={drawer ? "open" : "closed"}>
      {drawer && <button type="button" className="side-scrim" aria-label={labels.railCollapse} onClick={() => setDrawerFor(null)} />}
      <aside className="shell-side" id="shell-side" aria-label={labels.main}>
        <div className="side-head">
          {/* One card names the open project and opens the project list. A sample project shows "Demo" in the hint instead of "(demo)" in its name. */}
          <a className="side-switch" href="/app/projects" title={labels.switchProject ?? labels.projects}>
            {project ? <span className="rail-initials side-mark" aria-hidden="true">{initials(shortName)}</span> : <span className="side-emblem" aria-hidden="true" />}
            <span className="side-switch-text">
              <span className="side-name">{shortName || workspace || labels.brand}</span>
              <span className="side-hint">{[demo && labels.demo, labels.switchProject ?? labels.projects].filter(Boolean).join(" · ")}</span>
            </span>
            <svg className="side-chev" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M6 7.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </a>
          {toggle("side-toggle")}
        </div>
        <nav className="side-nav">
          {/* No search row: the command menu stays on Ctrl/Cmd+K. */}
          <CommandMenu project={project?.id} labels={{ ...labels.menu, open: labels.search ?? labels.menu.open }} icon={<NavIcon name="search" size={20} />} />
          {project && (
            <>
              <button type="button" className="side-group" aria-expanded={projectOpen} aria-controls="project-tools" onClick={() => setFolds({ ...folds, project: !projectOpen })}>
                {labels.project ?? "Project"}
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              <div className="room-fold" id="project-tools" data-open={projectOpen || rail ? "" : undefined} inert={!projectOpen && !rail}>
                <ul className="side-tools">{tools.map(tool)}</ul>
              </div>
            </>
          )}
        </nav>
        <div className="side-mine">
          <a className="side-mine-link" href={href("/app/mine")} aria-current={pathname.startsWith("/app/mine") ? "page" : undefined}>{labels.myChatroom ?? "My Chatroom"}</a>
          <button type="button" className="side-fold" aria-expanded={roomsOpen} aria-controls="shell-tree" aria-label={labels.myChatroom ?? "My Chatroom"} onClick={() => setFolds((f) => ({ ...f, rooms: !roomsOpen }))}><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
        </div>
        <nav className="shell-tree" id="shell-tree" hidden={!roomsOpen && !rail} aria-label={labels.chatrooms ?? "Chatrooms"}>
          {/* Only the open project's chatrooms; other projects are one click away through Switch project. */}
          {rail && project && (
            <a className="side-row" href={`/app/stream?project=${project.id}`} aria-current={onStream ? "page" : undefined}><NavIcon name="/app/stream" size={20} /><span className="side-label">{labels.chatrooms ?? "Chatrooms"}</span></a>
          )}
          {!rail && projects.filter((p) => p.id === project?.id).map((p) => (
            <div key={p.id}>
              <ul className="side-rooms">
                {(rooms[p.id] ?? []).map((r) => (
                  <li key={r.id}>
                    <a className="side-row" href={`/app/stream?project=${p.id}&room=${r.id}`} aria-current={p.id === project?.id && pathname.startsWith("/app/stream") && (roomId === r.id || (!roomId && r.general)) && !threadId ? "page" : undefined}>
                      {r.emoji ? <span className="room-mark" aria-hidden="true">{r.emoji}</span> : <NavIcon name="/app/stream" size={18} />}<span className="side-text">{r.name}</span>
                      {r.general && p.id === project?.id && fresh > 0 && <span className="dot" role="status" aria-label={labels.streamNew.replace("{n}", String(fresh))} />}
                    </a>
                    {r.threads.length > 0 && (() => {
                      const open = r.threads.filter((t) => !t.done);
                      const done = r.threads.filter((t) => t.done);
                      const say = (s: string | undefined, n: string) => (s ?? "{n}").replace("{n}", n);
                      const row = (t: Room["threads"][number]) => (
                        <li key={t.id}>
                          <a className="side-row" href={`/app/stream?project=${p.id}&room=${r.id}&thread=${t.id}&full=1`} aria-current={threadId === t.id ? "page" : undefined}><NavIcon name="hash" size={20} /><span className="side-text">{t.title}</span></a>
                          <form className="thread-done" action={setThreadDone}>
                            <input type="hidden" name="threadId" value={t.id} />
                            <input type="hidden" name="done" value={t.done ? "0" : "1"} />
                            <button type="submit" aria-label={say(t.done ? labels.reopen : labels.markDone, t.title)} title={say(t.done ? labels.reopen : labels.markDone, t.title)}>
                              {t.done ? <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.5 8a4.5 4.5 0 1 0 1.3-3.2M3.5 2.8v2.4h2.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                : <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                            </button>
                          </form>
                        </li>
                      );
                      const doneKey = `done:${r.id}`;
                      const doneOpen = folds[doneKey] ?? done.some((t) => t.id === threadId);
                      return (
                        <>
                          <button type="button" className="room-fold-btn" aria-expanded={unfolded(r)} aria-controls={`threads-${r.id}`} aria-label={say(unfolded(r) ? labels.hideThreads : labels.showThreads, r.name)} title={say(unfolded(r) ? labels.hideThreads : labels.showThreads, r.name)} onClick={() => setFolds({ ...folds, [r.id]: !unfolded(r) })}>
                            {!unfolded(r) && open.length > 0 && <span className="room-count" aria-hidden="true">{open.length}</span>}
                            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          </button>
                          <div className="room-fold" id={`threads-${r.id}`} data-open={unfolded(r) ? "" : undefined} inert={!unfolded(r)}>
                            <div>
                              {open.length > 0 && <ul className="room-threads">{open.map(row)}</ul>}
                              {done.length > 0 && (
                                <>
                                  <button type="button" className="side-row done-toggle" aria-expanded={doneOpen} aria-controls={`done-${r.id}`} onClick={() => setFolds({ ...folds, [doneKey]: !doneOpen })}>
                                    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                    <span>{labels.doneThreads ?? "Done"}</span><span className="room-count">{done.length}</span>
                                  </button>
                                  <div className="room-fold" id={`done-${r.id}`} data-open={doneOpen ? "" : undefined} inert={!doneOpen}>
                                    <ul className="room-threads room-done">{done.map(row)}</ul>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </li>
                ))}
                {!rooms[p.id] && <li><a className="side-row" href={`/app/stream?project=${p.id}`}><span className="room-mark" aria-hidden="true">#</span><span className="side-text">{items.find((i) => i.path === "/app/stream")?.label}</span></a></li>}
                {p.id === project?.id && rooms[p.id] && (
                  <li>
                    {adding ? (
                      <form className="side-add" action={createChatroom}>
                        <input type="hidden" name="projectId" value={p.id} />
                        <input name="name" className="side-input" required maxLength={80} autoFocus autoComplete="off" aria-label={labels.chatroomName} placeholder={labels.chatroomName} />
                      </form>
                    ) : (
                      <button type="button" className="side-row side-addrow" onClick={() => setAdding(true)}><NavIcon name="plus" size={18} />{labels.addChatroom}</button>
                    )}
                  </li>
                )}
              </ul>
            </div>
          ))}
        </nav>
        <div className="shell-side-foot">
          <Bell href={href("/app/notifications")} initial={unread} label={labels.bell} current={pathname.startsWith("/app/notifications")} countLabel={(n) => unreadLabel.replace("{n}", String(n))} />
          {settings && <a className="side-row" href={href(settings.path)} aria-current={current(settings.path) ? "page" : undefined}><NavIcon name="/app/settings" size={20} /><span className="side-label">{settings.label}</span></a>}
          <details className="shell-account" ref={account}>
            <summary title={email}>
              <span className="av side-av" aria-hidden="true" style={faceStyle(email)}>{email.charAt(0).toUpperCase()}</span>
              <span className="shell-who"><span>{email}</span>{role && <span className="muted">{role}</span>}</span>
            </summary>
            <div className="shell-menu">
              {items.filter((i) => i.group === "more").map((i) => <a key={i.path} href={href(i.path)} aria-current={current(i.path) ? "page" : undefined}>{i.label}</a>)}
              <div className="shell-theme"><span>{labels.theme}</span><ThemeToggle label={labels.theme} /></div>
              <form action="/auth/signout" method="post" aria-label={labels.account}>
                <button type="submit" className="shell-signout">{labels.signOut}</button>
              </form>
            </div>
          </details>
        </div>
      </aside>
      <div className="shell-main">
        <header className="shell-head">
          <div className="head-row">
            <button type="button" className="head-collapse" aria-expanded={expanded} aria-controls="shell-side" onClick={toggleSide}>
              <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><rect x="2.5" y="3.33" width="15" height="13.33" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M7.5 3.33v13.33M12.5 8l-1.8 2 1.8 2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={expanded ? undefined : { transform: "scaleX(-1)", transformOrigin: "11.6px 10px" }} /></svg>
              {expanded ? labels.collapse ?? labels.railCollapse : labels.expand ?? labels.railExpand}
            </button>
            <nav className="head-crumbs" aria-label={labels.crumbs ?? "Breadcrumb"}><ol>{crumbs.map((c, i) => <li key={i} aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.href ? <Link href={c.href} scroll={false}>{c.label}</Link> : c.label}</li>)}</ol></nav>
          </div>
          {onStream && room && (
            <div className="head-title">
              <h1>{fullThread ? `# ${fullThread.title}` : roomTitle}</h1>
              {fullThread && (
                <form className="head-done" action={setThreadDone}>
                  <input type="hidden" name="threadId" value={fullThread.id} />
                  <input type="hidden" name="done" value={fullThread.done ? "0" : "1"} />
                  <button type="submit" className="tp-done" aria-pressed={fullThread.done}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    {fullThread.done ? labels.threadReopen : labels.threadDone}
                  </button>
                </form>
              )}
              {project && !fullThread && <a className="head-pin" href={`/app/stream?project=${project.id}&room=${room.id}&view=decisions`} aria-label={labels.pinned ?? "Pinned"} title={labels.pinned ?? "Pinned"}><SideIcon name="pin" size={22} /></a>}
              {project && (
                <form className="head-search" action="/app/search" method="get" role="search">
                  <input type="hidden" name="project" value={project.id} />
                  <SideIcon name="find" size={19} />
                  <input type="search" name="q" maxLength={200} autoComplete="off" aria-label={(labels.searchIn ?? "{n}").replace("{n}", room.name)} placeholder={(labels.searchIn ?? "{n}").replace("{n}", room.name)} />
                </form>
              )}
            </div>
          )}
        </header>
        <div className="shell-body">
          {children}
          <footer className="shell-foot">{labels.privacy.body} <a href={href("/app/privacy")}>{labels.privacy.link}</a></footer>
        </div>
      </div>
    </div>
  );
}
