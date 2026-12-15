// My Chatroom: every chat of the project with its open threads, the way the "Chats & linked threads" list shows them.
export type ChatThread = { id: string; roomId: string; title: string; snippet: string; replies: number; author: string; lastAt: string; unread: boolean };
export type ChatGroup = { id: string; name: string; emoji: string; general: boolean; threads: ChatThread[]; lastAt: string | null; unread: number };
export type ChatTab = "all" | "unread" | "threads";

type Room = { id: string; name: string; emoji: string; general: boolean };
type Thread = { id: string; title: string; chatroomId: string; createdAt: string };
type Message = { threadId: string; fromName: string | null; fromAddress: string; body: string; at: string; reply: boolean };

// A thread is unread when something arrived after the person last read the chat, written by someone else. No read time: nothing is unread.
export function groupChats(rooms: Room[], threads: Thread[], messages: Message[], readAt: string | undefined, me: string | undefined): ChatGroup[] {
  const shaped = threads.map((t): ChatThread => {
    const mine = messages.filter((m) => m.threadId === t.id).sort((a, b) => a.at.localeCompare(b.at));
    const last = mine.at(-1);
    const lastAt = last?.at ?? t.createdAt;
    return {
      id: t.id, roomId: t.chatroomId, title: t.title,
      snippet: (last?.body ?? "").split(/\r?\n/).map((l) => l.trim()).find(Boolean)?.slice(0, 160) ?? "",
      replies: mine.filter((m) => m.reply).length,
      author: last ? last.fromName || last.fromAddress : "",
      lastAt,
      unread: !!readAt && !!last && lastAt > readAt && last.fromAddress !== me,
    };
  });
  return rooms
    .map((r) => {
      const list = shaped.filter((t) => t.roomId === r.id).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
      return { ...r, threads: list, lastAt: list[0]?.lastAt ?? null, unread: list.filter((t) => t.unread).length };
    })
    .sort((a, b) => Number(b.general) - Number(a.general) || (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.name.localeCompare(b.name));
}

// What a tab and a search keep: Unread keeps unread threads only, Threads keeps chats that have threads. A search matches chat names, thread titles and the last message.
export function filterChats(groups: ChatGroup[], tab: ChatTab, q: string): ChatGroup[] {
  const needle = q.trim().toLowerCase();
  const hit = (s: string) => s.toLowerCase().includes(needle);
  return groups
    .map((g) => {
      let threads = tab === "unread" ? g.threads.filter((t) => t.unread) : g.threads;
      if (needle && !hit(g.name)) threads = threads.filter((t) => hit(t.title) || hit(t.snippet));
      return { ...g, threads };
    })
    .filter((g) => (tab === "all" ? !needle || hit(g.name) || g.threads.length > 0 : g.threads.length > 0));
}

// "09:45" today, "Yesterday" the day before, "26 Nov" earlier; days counted in the project's time zone.
export function whenLabel(iso: string, now: Date, timeZone: string, locale: string, yesterday: string): string {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const d = new Date(iso);
  if (day(d) === day(now)) return new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  if (day(d) === day(new Date(now.getTime() - 864e5))) return yesterday;
  return new Intl.DateTimeFormat(locale, { timeZone, day: "numeric", month: "short" }).format(d);
}
