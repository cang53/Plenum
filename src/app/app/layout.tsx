import { cookies } from "next/headers";
import { supabaseServer } from "@/auth/supabase";
import { listProjects, unreadCount } from "@/data/projects";
import { getT } from "@/lib/locale";
import { navItems } from "@/lib/nav";
import type { MessageKey } from "@/lib/messages";
import { Shell, type Room } from "./shell";
import { Shortcuts } from "./Shortcuts";

// Every signed-in page sits in the same shell: sidebar with the project's chatrooms, breadcrumb and page tabs.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return <>{children}</>;
  const projects = await listProjects(supabase);
  const { data: memberships } = await supabase.from("project_members").select("project_id, role").eq("user_id", data.user.id);
  const roles = Object.fromEntries((memberships ?? []).map((m) => [m.project_id, m.role as string]));
  const { data: ws } = projects[0]
    ? await supabase.from("projects").select("workspace_id").eq("id", projects[0].id).single()
    : { data: null };
  const { data: admin } = ws ? await supabase.rpc("is_workspace_admin", { ws: ws.workspace_id }) : { data: false };
  const items = (role?: string) => navItems(role, Boolean(admin)).map((i) => ({ path: i.path, label: t(i.label), group: i.group }));
  const roleByProject = Object.fromEntries(Object.entries(roles).map(([id, r]) => [id, t(`role.${r}` as MessageKey)]));
  const itemsByProject = Object.fromEntries(projects.map((p) => [p.id, items(roles[p.id])]));
  // New stream messages since the stream was last opened on this device; a first visit shows none, like the New line.
  const jar = await cookies();
  const streamNew = Object.fromEntries(await Promise.all(projects.map(async (p) => {
    const since = jar.get(`stream-read-${p.id}`)?.value;
    if (!since || Number.isNaN(Date.parse(since))) return [p.id, 0];
    const { count } = await supabase.from("messages").select("id", { count: "exact", head: true }).eq("project_id", p.id).gt("received_at", since);
    return [p.id, count ?? 0];
  })));
  // Chatrooms with their latest threads, per project. Quietly none until the chatroom migration is applied.
  const ids = projects.map((p) => p.id);
  const { data: roomRows, error: roomError } = ids.length
    ? await supabase.from("chatrooms").select("id, project_id, name, emoji, is_general").in("project_id", ids).order("is_general", { ascending: false }).order("created_at")
    : { data: [], error: null };
  const { data: threadRows } = !roomError && ids.length
    ? await supabase.from("threads").select("id, chatroom_id, title, done_at").in("project_id", ids).order("created_at", { ascending: false }).limit(200)
    : { data: [] };
  const rooms: Record<string, Room[]> = {};
  if (!roomError) {
    for (const id of ids) rooms[id] = [];
    for (const r of roomRows ?? []) rooms[r.project_id]?.push({ id: r.id, name: r.name, emoji: r.emoji, general: r.is_general, threads: [false, true].flatMap((done) => (threadRows ?? []).filter((x) => x.chatroom_id === r.id && !!x.done_at === done).slice(0, 5).map((x) => ({ id: x.id, title: x.title, done }))) });
  }
  const { data: wsRow } = ws ? await supabase.from("workspaces").select("name").eq("id", ws.workspace_id).single() : { data: null };
  return (
    <Shell
      rooms={roomError ? undefined : rooms}
      workspace={wsRow?.name}
      streamNew={streamNew}
      projects={projects.map((p) => ({ id: p.id, name: p.name }))}
      itemsByProject={itemsByProject}
      fallbackItems={items()}
      email={data.user.email ?? ""}
      roleByProject={roleByProject}
      unread={await unreadCount(supabase)}
      unreadLabel={t("notifications.unread")}
      labels={{
        brand: t("app.name"),
        main: t("shell.main"),
        projects: t("shell.projects"),
        streamNew: t("shell.streamNew"),
        railExpand: t("shell.railExpand"),
        railCollapse: t("shell.railCollapse"),
        collapse: t("shell.collapse"),
        expand: t("shell.expand"),
        demo: t("shell.demo"),
        home: t("shell.home"),
        chatrooms: t("shell.chatrooms"),
        search: t("shell.search"),
        myChatroom: t("shell.myChatroom"),
        project: t("shell.group.project"),
        switchProject: t("shell.switchProject"),
        addChatroom: t("shell.addChatroom"),
        showThreads: t("shell.showThreads"),
        hideThreads: t("shell.hideThreads"),
        doneThreads: t("shell.doneThreads"),
        markDone: t("shell.markDone"),
        reopen: t("shell.reopen"),
        threadDone: t("thread.markDone"),
        threadReopen: t("thread.reopen"),
        libLessons: t("library.lessons"),
        libStream: t("library.stream"),
        chatroomName: t("shell.chatroomName"),
        back: t("shell.back"),
        forward: t("shell.forward"),
        searchIn: t("shell.searchIn"),
        pinned: t("stream.pinned"),
        crumbs: t("shell.crumbs"),
        sections: t("shell.sections"),
        account: t("shell.account"),
        signOut: t("app.signOut"),
        bell: t("shell.inbox"),
        theme: t("shell.theme"),
        newTask: t("shell.newTask"),
        menu: {
          open: t("menu.open"), title: t("menu.title"), placeholder: t("menu.placeholder"), actions: t("menu.actions"), results: t("menu.results"), empty: t("menu.empty"),
          newTask: t("shell.newTask"), search: t("menu.search"), task: t("search.task"), message: t("search.message"), decision: t("search.decision"),
        },
        privacy: { body: t("shell.privacy.body"), link: t("shell.privacy.link") },
      }}
    >
      <Shortcuts labels={{ title: t("shortcuts.title"), close: t("shortcuts.close"), search: t("shortcuts.search"), new: t("shortcuts.new"), next: t("shortcuts.next"), prev: t("shortcuts.prev"), help: t("shortcuts.help") }} />
      {children}
    </Shell>
  );
}
