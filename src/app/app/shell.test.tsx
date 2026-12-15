import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Shell } from "./shell";

vi.mock("next/navigation", () => ({ usePathname: () => "/app/stream", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: () => {} }) }));

const menu = { open: "Search or jump to…", title: "t", placeholder: "p", actions: "a", results: "r", empty: "e", newTask: "New task", search: "s", task: "Task", message: "Message", decision: "Decision" };
const labels = {
  brand: "Plenum", main: "Main", projects: "Projects", account: "Account", signOut: "Sign out", bell: "Inbox", theme: "Light theme", newTask: "New task", streamNew: "{n} new in stream", railExpand: "Show menu", railCollapse: "Hide menu",
  privacy: { body: "Only project mail is read.", link: "How it works" }, menu,
};

const items = [
  { path: "/app", label: "Overview", group: "rail" as const },
  { path: "/app/stream", label: "Stream", group: "rail" as const },
  { path: "/app/members", label: "Team", group: "rail" as const },
  { path: "/app/settings", label: "Settings", group: "top" as const },
  { path: "/app/charter", label: "Charter", group: "more" as const },
];
const rooms = { p1: [
  { id: "r1", name: "General", emoji: "", general: true, threads: [{ id: "t1", title: "Gearbox delay", done: false }, { id: "t2", title: "Old permit", done: true }] },
  { id: "r2", name: "Site", emoji: "🏗️", general: false, threads: [] },
] };
const render = (projects: { id: string; name: string }[], streamNew: Record<string, number>, extra: { rooms?: typeof rooms; workspace?: string } = {}) =>
  renderToStaticMarkup(<Shell projects={projects} itemsByProject={{}} fallbackItems={items} email="a@b.c" roleByProject={{ p1: "Project manager" }} unread={0} unreadLabel="{n}" streamNew={streamNew} labels={labels} {...extra}>x</Shell>);

describe("Shell", () => {
  it("heads the sidebar with the open project's pages under Project, with no header tabs and only chats under the chatrooms", () => {
    const html = render([{ id: "p1", name: "Pump" }], { p1: 3 });
    expect(html).toContain('class="shell-side"');
    expect(html).toContain("Search or jump to…");
    expect(html).not.toContain("shell-tabs");
    expect(html).toMatch(/class="side-nav">.*class="side-tools">.*Overview.*href="\/app\/members\?project=p1".*Team.*<\/nav>/);
    expect(html).not.toMatch(/class="side-tools">(?:(?!<\/ul>).)*Stream/);
    expect(html).not.toMatch(/class="shell-tree".*class="side-tools"/);
    expect(html).toContain("Settings");
  });
  it("lists each project's chatrooms with their threads, and marks the current one", () => {
    const html = render([{ id: "p1", name: "Pump" }], { p1: 3 }, { rooms });
    expect(html).toContain("Gearbox delay");
    expect(html).toContain("🏗️");
    expect(html).toContain("/app/stream?project=p1&amp;room=r1&amp;thread=t1&amp;full=1");
    expect(html).toMatch(/aria-current="page" href="\/app\/stream\?project=p1&amp;room=r1"|href="\/app\/stream\?project=p1&amp;room=r1" aria-current="page"/);
    expect(html).toContain("3 new in stream");
  });
  it("falls back to a single stream link while chatrooms are not available", () => {
    const html = render([{ id: "p1", name: "Pump" }], {});
    expect(html).toContain('href="/app/stream?project=p1"');
  });
  it("shows a breadcrumb with the workspace and project, and a toggle that starts open", () => {
    const html = render([{ id: "p1", name: "Pump" }], {}, { workspace: "Acme" });
    expect(html).toMatch(/<ol><li>Acme<\/li><li>Pump<\/li><li aria-current="page">Stream<\/li><\/ol>/);
    expect(html).toContain('data-side="open"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-label="Hide menu"');
  });
  it("shows the role, the trust line and the other pages in the account menu", () => {
    const html = render([{ id: "p1", name: "Pump" }], {});
    expect(html).toContain("Project manager");
    expect(html).toContain("Only project mail is read.");
    expect(html).toMatch(/<details class="shell-account".*Charter.*Sign out/);
  });
});

describe("Shell sidebar from the design", () => {
  it("shows the open project in a switch-project card, the Project section, My Chatroom and Add chatrooms", () => {
    const html = renderToStaticMarkup(<Shell projects={[{ id: "p1", name: "Pump" }]} rooms={rooms} workspace="Acme" itemsByProject={{}} fallbackItems={items} email="a@b.c" roleByProject={{}} unread={0} unreadLabel="{n}" streamNew={{}} labels={{ ...labels, search: "Search", myChatroom: "My Chatroom", addChatroom: "Add chatrooms", chatroomName: "Name" }}>x</Shell>);
    expect(html).toContain('<span class="side-name">Pump</span>');
    expect(html).toMatch(/<a class="side-switch" href="\/app\/projects"/);
    expect(html).toMatch(/class="side-group" aria-expanded="true" aria-controls="project-tools"/);
    expect(html).toContain("My Chatroom");
    expect(html).toContain("Add chatrooms");
    expect(html).not.toContain("side-cta");
  });
  it("names a sample project without its (demo) suffix and says Demo in the switch hint", () => {
    const html = renderToStaticMarkup(<Shell projects={[{ id: "p1", name: "Line 4 retrofit (demo)" }]} workspace="Acme" itemsByProject={{}} fallbackItems={items} email="a@b.c" roleByProject={{}} unread={0} unreadLabel="{n}" streamNew={{}} labels={{ ...labels, demo: "Demo", switchProject: "Switch project", collapse: "Collapse menu" }}>x</Shell>);
    expect(html).toContain('<span class="side-name">Line 4 retrofit</span>');
    expect(html).toContain('<span class="side-hint">Demo · Switch project</span>');
    expect(html).toContain(">LR<");
    expect(html).toMatch(/class="head-collapse" aria-expanded="true"[^>]*>.*Collapse menu<\/button>/);
  });
  it("lists open threads with a done button and folds done threads into their own group with reopen", () => {
    const html = renderToStaticMarkup(<Shell projects={[{ id: "p1", name: "Pump" }]} rooms={rooms} itemsByProject={{}} fallbackItems={items} email="a@b.c" roleByProject={{}} unread={0} unreadLabel="{n}" streamNew={{}} labels={{ ...labels, doneThreads: "Done", markDone: "Mark {n} as done", reopen: "Reopen {n}" }}>x</Shell>);
    expect(html).toContain('aria-label="Mark Gearbox delay as done"');
    expect(html).toMatch(/class="room-threads room-done">.*Old permit.*aria-label="Reopen Old permit"/);
    expect(html).toMatch(/class="side-row done-toggle" aria-expanded="false"/);
  });
});

describe("Shell on phones", () => {
  it("starts with the sidebar drawer closed, no scrim, and a menu button that says it is collapsed", () => {
    const html = render([{ id: "p1", name: "Pump" }], {}, { rooms });
    expect(html).toContain('data-drawer="closed"');
    expect(html).not.toContain("side-scrim");
    expect(html).toContain('aria-controls="shell-side"');
  });
});

describe("Shell header from the design", () => {
  it("shows the chatroom title and a search box on the stream page, with the room in the breadcrumb", () => {
    const html = renderToStaticMarkup(<Shell projects={[{ id: "p1", name: "Pump" }]} rooms={rooms} workspace="Acme" itemsByProject={{}} fallbackItems={items} email="a@b.c" roleByProject={{}} unread={0} unreadLabel="{n}" streamNew={{}} labels={{ ...labels, back: "Back", forward: "Forward", searchIn: "Search in {n}" }}>x</Shell>);
    expect(html).toContain("<h1>General</h1>");
    expect(html).toContain('placeholder="Search in General"');
    expect(html).toContain('action="/app/search"');
    expect(html).toMatch(/<li aria-current="page">General<\/li>/);
  });
  it("links the pin icon to the room's pinned decisions", () => {
    const html = renderToStaticMarkup(<Shell projects={[{ id: "p1", name: "Pump" }]} rooms={rooms} workspace="Acme" itemsByProject={{}} fallbackItems={items} email="a@b.c" roleByProject={{}} unread={0} unreadLabel="{n}" streamNew={{}} labels={{ ...labels, pinned: "Pinned decisions" }}>x</Shell>);
    expect(html).toMatch(/class="head-pin" href="\/app\/stream\?project=p1&amp;room=[^&]+&amp;view=decisions" aria-label="Pinned decisions"/);
  });
});
