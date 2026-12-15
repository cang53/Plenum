import { describe, expect, it } from "vitest";
import { filterChats, groupChats, whenLabel } from "./myChatroom";

const rooms = [{ id: "site", name: "Site works", emoji: "", general: false }, { id: "gen", name: "General", emoji: "", general: true }, { id: "eng", name: "Engineering", emoji: "", general: false }];
const threads = [
  { id: "t1", title: "Gearbox installation", chatroomId: "gen", createdAt: "2026-11-30T08:00:00Z" },
  { id: "t2", title: "Layout check", chatroomId: "gen", createdAt: "2026-11-20T08:00:00Z" },
  { id: "t3", title: "Lifting works", chatroomId: "site", createdAt: "2026-11-29T08:00:00Z" },
];
const messages = [
  { threadId: "t1", fromName: "Ann", fromAddress: "ann@x", body: "Can we confirm the sequence?", at: "2026-12-01T08:41:00Z", reply: false },
  { threadId: "t1", fromName: null, fromAddress: "bob@x", body: "\n  Thanks, let's keep it here.\nMore", at: "2026-12-01T08:45:00Z", reply: true },
  { threadId: "t2", fromName: "Me", fromAddress: "me@x", body: "Feedback here", at: "2026-11-26T10:00:00Z", reply: false },
];

describe("groupChats", () => {
  const groups = groupChats(rooms, threads, messages, "2026-12-01T08:42:00Z", "me@x");
  it("puts General first, then the most recently active chats, threads newest first", () => {
    expect(groups.map((g) => g.id)).toEqual(["gen", "site", "eng"]);
    expect(groups[0].threads.map((t) => t.id)).toEqual(["t1", "t2"]);
  });
  it("shows the last message's first line, its author, the reply count, and unread only for others' newer messages", () => {
    expect(groups[0].threads[0]).toMatchObject({ snippet: "Thanks, let's keep it here.", author: "bob@x", replies: 1, unread: true, lastAt: "2026-12-01T08:45:00Z" });
    expect(groups[0].threads[1]).toMatchObject({ unread: false, replies: 0 });
    expect(groups[0].unread).toBe(1);
    expect(groups[1].threads[0]).toMatchObject({ snippet: "", lastAt: "2026-11-29T08:00:00Z", unread: false });
  });
  it("marks nothing unread without a read time", () => {
    expect(groupChats(rooms, threads, messages, undefined, "me@x").every((g) => g.unread === 0)).toBe(true);
  });
});

describe("filterChats", () => {
  const groups = groupChats(rooms, threads, messages, "2026-12-01T08:42:00Z", "me@x");
  it("keeps every chat on All, only unread threads on Unread, chats with threads on Threads", () => {
    expect(filterChats(groups, "all", "").length).toBe(3);
    expect(filterChats(groups, "unread", "").map((g) => [g.id, g.threads.map((t) => t.id)])).toEqual([["gen", ["t1"]]]);
    expect(filterChats(groups, "threads", "").map((g) => g.id)).toEqual(["gen", "site"]);
  });
  it("searches chat names, thread titles and the last message", () => {
    expect(filterChats(groups, "all", "lifting").map((g) => g.id)).toEqual(["site"]);
    expect(filterChats(groups, "all", "keep it").map((g) => [g.id, g.threads.length])).toEqual([["gen", 1]]);
    expect(filterChats(groups, "all", "engin").map((g) => g.id)).toEqual(["eng"]);
  });
});

describe("whenLabel", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  it("says the time today, Yesterday the day before, the date earlier", () => {
    expect(whenLabel("2026-12-01T08:45:00Z", now, "Europe/Brussels", "en-GB", "Yesterday")).toBe("09:45");
    expect(whenLabel("2026-11-30T08:45:00Z", now, "Europe/Brussels", "en-GB", "Yesterday")).toBe("Yesterday");
    expect(whenLabel("2026-11-26T08:45:00Z", now, "Europe/Brussels", "en-GB", "Yesterday")).toBe("26 Nov");
  });
});
