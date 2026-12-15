import type { Milestone, StreakTask } from "@/domain/rewards";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayEnd, dayStart, type Filters } from "@/domain/filters";
import { MANUAL_KINDS, TABLE, toColumns, type ItemInput, type ManualKind } from "@/domain/items";
import type { AuditFilters, AuditRow } from "@/domain/audit";
import { STATUSES, type BoardTask, type TaskStatus } from "@/domain/board";
import { ITEM_KINDS, ITEM_TABLE, isValidDraft, type ItemDraft, type LinkedItem } from "@/domain/linking";
import { PAGE_SIZE, afterFilter, decodeCursor, toPage, type Page } from "@/domain/paging";
import type { Activity } from "@/domain/timesheetDraft";
import type { SiteLogInput } from "@/domain/siteLog";
import type { StoredSuggestion } from "@/domain/triage";
import { fromRow, type MessageRow, type TimelineMessage } from "@/domain/timeline";
import type { ThreadRow } from "@/domain/threadPanel";
import { summarizeThreads, type MyThread } from "@/domain/myThreads";

type TaskRow = {
  id: string;
  title: string;
  status: TaskStatus;
  due_date: string | null;
  priority: BoardTask["priority"];
  position: number;
  number: number;
  site: string;
  phases: { name: string } | null;
  profiles: { display_name: string } | null;
  source?: { subject: string } | null;
};

export function taskFromRow(row: TaskRow): BoardTask {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    phase: row.phases?.name ?? null,
    ownerName: row.profiles?.display_name ?? null,
    dueDate: row.due_date,
    priority: row.priority,
    position: row.position,
    number: row.number,
    site: row.site || null,
    waitingOn: row.status === "blocked" ? row.source?.subject || null : null,
  };
}

// Row-level security limits every read and write here to the signed-in person's projects.
export async function listBoardTasks(client: SupabaseClient, projectId: string): Promise<BoardTask[]> {
  const { data, error } = await client
    .from("tasks")
    .select("id, title, status, due_date, priority, position, number, site, phases(name), profiles:owner_id(display_name), source:messages!source_message_id(subject)")
    .eq("project_id", projectId)
    .is("parent_id", null);
  if (error) throw error;
  return ((data ?? []) as unknown as TaskRow[]).map(taskFromRow);
}

// Adds a task in a column; row-level security decides who may.
export async function addBoardTask(client: SupabaseClient, projectId: string, title: string, status: string): Promise<BoardTask> {
  if (!STATUSES.includes(status as TaskStatus)) throw new Error("unknown status");
  if (!title.trim()) throw new Error("title is required");
  const { data, error } = await client
    .from("tasks")
    .insert({ project_id: projectId, title: title.trim(), status })
    .select("id, title, status, due_date, priority, position, number, site, phases(name), profiles:owner_id(display_name), source:messages!source_message_id(subject)")
    .single();
  if (error) throw error;
  return taskFromRow(data as unknown as TaskRow);
}

// The database trigger writes the audit entry for the change.
export async function setTaskStatus(client: SupabaseClient, taskId: string, status: string): Promise<void> {
  if (!STATUSES.includes(status as TaskStatus)) throw new Error("unknown status");
  const { data, error } = await client.from("tasks").update({ status }).eq("id", taskId).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("task not found or not allowed");
}

export async function listTimelineMessages(client: SupabaseClient, projectId: string, after?: string, f: Filters = {}, pages = 1, room?: string, thread?: string): Promise<Page<TimelineMessage>> {
  const size = PAGE_SIZE * pages;
  const cursor = decodeCursor(after);
  const cols = (html: boolean) => `id, source, from_name, from_address, subject, body_text, ${html ? "body_html, reply_to, " : ""}received_at, message_attachments(id, part_index, filename, content_type, size_bytes, doc_type, doc_ref, revision, superseded)`;
  // Characters that mean something in a PostgREST filter are removed from the typed text.
  const sender = f.sender?.replace(/[%_,()"\\]/g, "");
  let linked: string[] | undefined;
  if (f.kind) {
    const { data: links, error: e } = await client.from(ITEM_TABLE[f.kind]).select("source_message_id").eq("project_id", projectId).not("source_message_id", "is", null);
    if (e) throw e;
    linked = (links ?? []).map((r) => r.source_message_id);
  }
  const build = (html: boolean, inRoom = !!room) => {
    let q = client.from("messages").select(cols(html)).eq("project_id", projectId);
    // A chatroom shows its messages; the replies of a thread are read in the thread.
    if (inRoom) q = q.eq("chatroom_id", room as string).eq("thread_reply", false);
    // A thread opened in the big column: its first message and every reply.
    if (thread) q = q.eq("thread_id", thread);
    if (sender) q = q.or(`from_address.ilike.%${sender}%,from_name.ilike.%${sender}%`);
    if (f.from) q = q.gte("received_at", dayStart(f.from));
    if (f.to) q = q.lt("received_at", dayEnd(f.to));
    if (linked) q = q.in("id", linked);
    if (cursor) q = q.or(afterFilter("received_at", cursor));
    return q.order("received_at", { ascending: false }).order("id", { ascending: false }).limit(size + 1);
  };
  let res = await build(true);
  // Before migration 157 is applied the column does not exist; plain messages still show.
  if (res.error?.code === "42703") res = await build(false);
  // Before the chatroom migrations are applied the columns do not exist; every message shows.
  if (res.error?.code === "42703" && room) res = await build(false, false);
  const { data, error } = res;
  if (error) throw error;
  return toPage(((data ?? []) as unknown as MessageRow[]).map(fromRow), (m) => ({ at: m.receivedAt, id: m.id }), size);
}

export type ThreadChipData = { id: string; count: number; initials: string[] };

// The threads that start at these messages: how many replies each has and who wrote them. Quietly none until the thread migrations are applied.
export async function listThreadChips(client: SupabaseClient, projectId: string, messageIds: string[]): Promise<Map<string, ThreadChipData>> {
  const out = new Map<string, ThreadChipData>();
  if (!messageIds.length) return out;
  const { data: threads } = await client.from("threads").select("id, root_message_id").eq("project_id", projectId).in("root_message_id", messageIds);
  if (!threads?.length) return out;
  const { data: replies } = await client.from("messages").select("thread_id, from_name, from_address, received_at").eq("project_id", projectId).eq("thread_reply", true).in("thread_id", threads.map((t) => t.id)).order("received_at");
  for (const t of threads) {
    const mine = (replies ?? []).filter((r) => r.thread_id === t.id);
    const initials = [...new Set(mine.map((r) => (r.from_name || r.from_address || "?").charAt(0).toUpperCase()))];
    out.set(t.root_message_id as string, { id: t.id as string, count: mine.length, initials });
  }
  return out;
}

export type ThreadDetail = { id: string; title: string; rootId: string | null; done: boolean; rows: ThreadRow[] };

// One thread of a project with its first message and replies, oldest first. Null when it does not exist or cannot be read.
export async function getThread(client: SupabaseClient, projectId: string, threadId: string): Promise<ThreadDetail | null> {
  const { data: t } = await client.from("threads").select("id, title, root_message_id, done_at").eq("project_id", projectId).eq("id", threadId).maybeSingle();
  if (!t) return null;
  const { data } = await client.from("messages").select("id, from_name, from_address, body_text, reply_to, received_at").eq("project_id", projectId).eq("thread_id", threadId).order("received_at").order("id");
  const rows = (data ?? []).map((m) => ({ id: m.id as string, fromName: m.from_name as string | null, fromAddress: m.from_address as string, bodyText: m.body_text as string, replyTo: (m.reply_to as string | null) ?? null, receivedAt: m.received_at as string }));
  return { id: t.id as string, title: t.title as string, rootId: t.root_message_id as string | null, done: !!t.done_at, rows };
}

// The threads of a project that this person has written in, with the chatroom of each and how active it is. Quietly none until the thread migrations are applied.
export async function listMyThreads(client: SupabaseClient, projectId: string, email: string): Promise<MyThread[]> {
  const { data: mine } = await client.from("messages").select("thread_id").eq("project_id", projectId).eq("from_address", email).not("thread_id", "is", null).order("received_at", { ascending: false }).limit(500);
  const ids = [...new Set((mine ?? []).map((m) => m.thread_id as string))];
  if (!ids.length) return [];
  const [threads, rooms, replies] = await Promise.all([
    client.from("threads").select("id, title, chatroom_id, created_at").eq("project_id", projectId).in("id", ids),
    client.from("chatrooms").select("id, name, emoji").eq("project_id", projectId),
    client.from("messages").select("thread_id, received_at").eq("project_id", projectId).eq("thread_reply", true).in("thread_id", ids),
  ]);
  return summarizeThreads(
    (threads.data ?? []).map((t) => ({ id: t.id as string, title: t.title as string, chatroomId: t.chatroom_id as string, createdAt: t.created_at as string })),
    (rooms.data ?? []).map((r) => ({ id: r.id as string, name: r.name as string, emoji: (r.emoji as string) ?? "" })),
    (replies.data ?? []).map((r) => ({ threadId: r.thread_id as string, receivedAt: r.received_at as string })),
  );
}

export type Pin = { messageId: string; pinnedAt: string; pinnedBy: string; message: TimelineMessage };

// Pinned decisions of a project, newest pin first, with who pinned them.
export async function listPins(client: SupabaseClient, projectId: string): Promise<Pin[]> {
  const { data, error } = await client
    .from("message_pins")
    .select("message_id, pinned_at, profiles(display_name), messages(id, source, from_name, from_address, subject, body_text, received_at, message_attachments(id, part_index, filename, content_type, size_bytes, doc_type, doc_ref, revision, superseded))")
    .eq("project_id", projectId).order("pinned_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => {
    const row = r as unknown as { message_id: string; pinned_at: string; profiles: { display_name: string } | null; messages: MessageRow };
    return { messageId: row.message_id, pinnedAt: row.pinned_at, pinnedBy: row.profiles?.display_name ?? "", message: fromRow(row.messages) };
  });
}

export async function listPendingSuggestions(client: SupabaseClient, projectId: string): Promise<StoredSuggestion[]> {
  const { data, error } = await client
    .from("suggestions")
    .select("id, message_id, kind, title, details, reason, status, risk_kind, likelihood, severity")
    .eq("project_id", projectId)
    .eq("status", "pending");
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, messageId: r.message_id, kind: r.kind, title: r.title, details: r.details, reason: r.reason, status: r.status, ...(r.kind === "risk" ? { riskKind: r.risk_kind, likelihood: r.likelihood, severity: r.severity } : {}) }));
}

// Accepted and dismissed counts for one project; never split by person.
export async function suggestionAccuracy(client: SupabaseClient, projectId: string): Promise<{ accepted: number; dismissed: number }> {
  const count = async (status: string) => {
    const { count: n, error } = await client.from("suggestions").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", status);
    if (error) throw error;
    return n ?? 0;
  };
  const [accepted, dismissed] = await Promise.all([count("accepted"), count("dismissed")]);
  return { accepted, dismissed };
}

// Items already made from this project's messages, for the lines under each message.
export async function listLinkedItems(client: SupabaseClient, projectId: string, messageIds: string[]): Promise<LinkedItem[]> {
  if (!messageIds.length) return [];
  const found = await Promise.all(
    ITEM_KINDS.map(async (kind) => {
      // Only risks have a "kind" column (risk or issue).
      const cols = kind === "risk" ? "id, title, source_message_id, kind" : "id, title, source_message_id";
      const { data, error } = await client.from(ITEM_TABLE[kind]).select(cols).eq("project_id", projectId).in("source_message_id", messageIds).returns<{ id: string; title: string; source_message_id: string; kind?: "risk" | "issue" }[]>();
      if (error) throw error;
      return (data ?? []).map((r) => ({ id: r.id, kind, title: r.title, messageId: r.source_message_id, ...(kind === "risk" ? { riskKind: r.kind } : {}) }));
    }),
  );
  return found.flat();
}

// One database call makes the item (linked to the source message) and marks the suggestion accepted.
export async function acceptSuggestion(client: SupabaseClient, id: string, draft: ItemDraft): Promise<void> {
  if (!isValidDraft(draft)) throw new Error("title is required");
  const { error } = await client.rpc("accept_suggestion", {
    p_id: id,
    p_kind: draft.kind,
    p_title: draft.title.trim(),
    p_details: draft.details.trim(),
    ...(draft.kind === "risk" && draft.riskKind ? { p_risk_kind: draft.riskKind, p_likelihood: draft.likelihood, p_severity: draft.severity } : {}),
  });
  if (error) throw error;
}

export async function dismissSuggestion(client: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await client.from("suggestions").update({ status: "dismissed" }).eq("id", id).eq("status", "pending").select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("suggestion not found or not allowed");
}

export type ManualItem = { id: string; kind: ManualKind; title: string; details: string; status: string; riskKind: string; priority: string; startDate: string | null; dueDate: string | null; costCode: string; site: string; isMilestone: boolean; ownerId: string | null; phaseId: string | null; parentId: string | null; predecessorIds: string[]; number: number | null; createdAt: string; sourceMessageId: string | null };

// Tasks, decisions and risks of a project for the edit screen, newest first.
export async function listManualItems(client: SupabaseClient, projectId: string, after?: string): Promise<Page<ManualItem>> {
  const cursor = decodeCursor(after);
  const found = await Promise.all(
    MANUAL_KINDS.map(async (kind) => {
      const cols = kind === "task" ? "id, title, details, status, priority, start_date, due_date, cost_code, site, is_milestone, owner_id, phase_id, parent_id, number, source_message_id, created_at" : kind === "risk" ? "id, title, details, status, kind, due_date, owner_id, source_message_id, created_at" : "id, title, details, source_message_id, created_at";
      let q = client.from(TABLE[kind]).select(cols).eq("project_id", projectId);
      if (cursor) q = q.or(afterFilter("created_at", cursor));
      const { data, error } = await q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE_SIZE + 1);
      if (error) throw error;
      return ((data ?? []) as unknown as Record<string, string | null>[]).map((r) => ({
        id: r.id as string, kind, title: r.title as string, details: r.details ?? "", status: r.status ?? "", riskKind: kind === "risk" ? r.kind ?? "risk" : "", priority: r.priority ?? "", startDate: r.start_date ?? null, dueDate: r.due_date ?? null, costCode: r.cost_code ?? "", site: r.site ?? "", isMilestone: (r.is_milestone as unknown) === true, ownerId: r.owner_id ?? null, phaseId: r.phase_id ?? null, parentId: r.parent_id ?? null, predecessorIds: [] as string[], number: (r.number as unknown as number | null) ?? null, createdAt: r.created_at as string, sourceMessageId: r.source_message_id ?? null,
      }));
    }),
  );
  const merged = found.flat().sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1));
  const page = toPage(merged, (i) => ({ at: i.createdAt, id: i.id }));
  const taskIds = page.rows.filter((i) => i.kind === "task").map((i) => i.id);
  if (taskIds.length) {
    const { data, error } = await client.from("task_dependencies").select("predecessor_id, successor_id").in("successor_id", taskIds);
    if (error) throw error;
    for (const d of data ?? []) page.rows.find((i) => i.id === d.successor_id)?.predecessorIds.push(d.predecessor_id);
  }
  return page;
}

// Adds a dated line to the item's details. Row-level security decides who may.
export async function appendItemNote(client: SupabaseClient, kind: ManualItem["kind"], id: string, note: string, today: string): Promise<void> {
  const text = note.trim();
  if (!text || text.length > 2000) throw new Error("note must be 1 to 2000 characters");
  const { data, error } = await client.from(TABLE[kind]).select("details").eq("id", id).maybeSingle();
  if (error || !data) throw error ?? new Error("item not found or not allowed");
  const { error: e } = await client.from(TABLE[kind]).update({ details: `${data.details ?? ""}\n\n${today}: ${text}`.trim() }).eq("id", id);
  if (e) throw e;
}

export async function setRiskStatus(client: SupabaseClient, id: string, status: "open" | "closed"): Promise<void> {
  const { data, error } = await client.from("risks").update({ status }).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("risk not found or not allowed");
}

export async function deleteManualItem(client: SupabaseClient, kind: ManualItem["kind"], id: string): Promise<void> {
  const { data, error } = await client.from(TABLE[kind]).delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("item not found or not allowed");
}

// Subject and sender line of the messages the items came from, for the "Message source" card.
export async function listSourceMessages(client: SupabaseClient, ids: string[]): Promise<Record<string, { subject: string; from: string; receivedAt: string }>> {
  if (!ids.length) return {};
  const { data, error } = await client.from("messages").select("id, subject, from_name, from_address, received_at").in("id", ids);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((m) => [m.id as string, { subject: (m.subject as string) ?? "", from: ((m.from_name || m.from_address) as string) ?? "", receivedAt: m.received_at as string }]));
}

// Phases and subtask parents to choose from on the items screen.
export async function listPlanChoices(client: SupabaseClient, projectId: string) {
  const [phases, tasks] = await Promise.all([
    client.from("phases").select("id, name, parent_id").eq("project_id", projectId).order("position"),
    client.from("tasks").select("id, title").eq("project_id", projectId).order("title"),
  ]);
  if (phases.error) throw phases.error;
  if (tasks.error) throw tasks.error;
  const byId = new Map((phases.data ?? []).map((p) => [p.id as string, p]));
  // A nested group shows its path, so two "Remediation plan" groups can be told apart.
  const path = (p: { name: string; parent_id: string | null }, n = 0): string => (p.parent_id && n < 10 && byId.get(p.parent_id) ? `${path(byId.get(p.parent_id)!, n + 1)} › ${p.name}` : p.name);
  return { phases: (phases.data ?? []).map((p) => ({ id: p.id as string, name: path(p) })), tasks: (tasks.data ?? []) as { id: string; title: string }[] };
}

// Replaces the task's predecessors. The database refuses a loop and logs each change.
async function setPredecessors(client: SupabaseClient, taskId: string, ids: string[]): Promise<void> {
  const { data, error } = await client.from("task_dependencies").select("predecessor_id").eq("successor_id", taskId);
  if (error) throw error;
  const have = (data ?? []).map((d) => d.predecessor_id as string);
  const drop = have.filter((p) => !ids.includes(p));
  if (drop.length) {
    const { error: e } = await client.from("task_dependencies").delete().eq("successor_id", taskId).in("predecessor_id", drop);
    if (e) throw e;
  }
  const add = ids.filter((p) => !have.includes(p)).map((predecessor_id) => ({ predecessor_id, successor_id: taskId }));
  if (add.length) {
    const { error: e } = await client.from("task_dependencies").insert(add);
    if (e) throw e;
  }
}

export async function createManualItem(client: SupabaseClient, projectId: string, item: ItemInput): Promise<string> {
  // A source must be a message of this project; an item created from a message links to it for good.
  if (item.sourceMessageId) {
    const { data: m, error: e } = await client.from("messages").select("id").eq("id", item.sourceMessageId).eq("project_id", projectId).maybeSingle();
    if (e || !m) throw e ?? new Error("source message not found in this project");
  }
  const { data, error } = await client.from(TABLE[item.kind]).insert({ project_id: projectId, ...toColumns(item), ...(item.sourceMessageId ? { source_message_id: item.sourceMessageId } : {}) }).select("id");
  if (error) throw error;
  if (item.kind === "task" && data?.[0]) await setPredecessors(client, data[0].id, item.predecessorIds);
  return data?.[0]?.id as string;
}

// What is saved now, for the conflict check.
export async function currentItemText(client: SupabaseClient, kind: ManualItem["kind"], id: string): Promise<{ title: string; details: string; status: string | null } | null> {
  const { data, error } = await client.from(TABLE[kind]).select(kind === "decision" ? "title, details" : "title, details, status").eq("id", id).maybeSingle();
  if (error) throw error;
  const row = data as unknown as { title: string; details: string | null; status?: string | null } | null;
  return row ? { title: row.title, details: row.details ?? "", status: row.status ?? null } : null;
}

export async function updateManualItem(client: SupabaseClient, id: string, item: ItemInput): Promise<void> {
  if (item.parentId === id) throw new Error("a task cannot be its own parent");
  const { data, error } = await client.from(TABLE[item.kind]).update(toColumns(item)).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("item not found or not allowed");
  if (item.kind === "task") await setPredecessors(client, id, item.predecessorIds);
}

export async function listAudit(client: SupabaseClient, projectId: string, f: AuditFilters = {}): Promise<AuditRow[]> {
  let q = client.from("audit_log").select("created_at, project_id, actor_id, action, entity_type, entity_id, source_message_id").eq("project_id", projectId);
  if (f.from) q = q.gte("created_at", dayStart(f.from));
  if (f.to) q = q.lt("created_at", dayEnd(f.to));
  if (f.action) q = q.eq("action", f.action);
  const { data, error } = await q
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) throw error;
  return data ?? [];
}

// One page of the log for the screen; the CSV download keeps using listAudit.
export async function listAuditPage(client: SupabaseClient, projectId: string, after?: string, f: AuditFilters = {}): Promise<Page<AuditRow & { id: number }>> {
  const cursor = decodeCursor(after);
  let q = client.from("audit_log").select("id, created_at, project_id, actor_id, action, entity_type, entity_id, source_message_id").eq("project_id", projectId);
  if (f.from) q = q.gte("created_at", dayStart(f.from));
  if (f.to) q = q.lt("created_at", dayEnd(f.to));
  if (f.action) q = q.eq("action", f.action);
  if (cursor) q = q.or(afterFilter("created_at", cursor));
  const { data, error } = await q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE_SIZE + 1);
  if (error) throw error;
  return toPage(data ?? [], (r) => ({ at: r.created_at, id: String(r.id) }));
}

// Dated tasks and their dependencies for the Gantt view.
export async function listGanttPlan(client: SupabaseClient, projectId: string) {
  const [tasks, deps, groups] = await Promise.all([
    client.from("tasks").select("id, title, start_date, due_date, is_milestone, status, priority, number, phase_id, phases(name), profiles:owner_id(display_name)").eq("project_id", projectId).order("start_date", { nullsFirst: false }),
    client.from("task_dependencies").select("predecessor_id, successor_id, kind, lag_days, tasks:successor_id!inner(project_id)").eq("tasks.project_id", projectId),
    client.from("phases").select("id, name, parent_id, after_task_id").eq("project_id", projectId).order("position").order("created_at"),
  ]);
  if (groups.error) throw groups.error;
  if (tasks.error) throw tasks.error;
  if (deps.error) throw deps.error;
  return {
    tasks: ((tasks.data ?? []) as unknown as { id: string; title: string; start_date: string | null; due_date: string | null; is_milestone: boolean; status: TaskStatus; priority: "low" | "normal" | "high"; number: number; phase_id: string | null; phases: { name: string } | null; profiles: { display_name: string } | null }[]).map((r) => ({ id: r.id, title: r.title, startDate: r.start_date, dueDate: r.due_date, isMilestone: r.is_milestone, phase: r.phases?.name ?? null, phaseId: r.phase_id, status: r.status, priority: r.priority, number: r.number, ownerName: r.profiles?.display_name ?? null })),
    groups: (groups.data ?? []).map((g) => ({ id: g.id as string, name: g.name as string, parentId: g.parent_id as string | null, afterTaskId: g.after_task_id as string | null })),
    dependencies: (deps.data ?? []).map((d) => ({ predecessorId: d.predecessor_id as string, successorId: d.successor_id as string, kind: d.kind as "FS" | "SS" | "FF" | "SF", lagDays: d.lag_days as number })),
  };
}

// A manager adds a group, at the top or inside another group of the same project.
export async function createGroup(client: SupabaseClient, projectId: string, name: string, parentId: string | null): Promise<void> {
  const { error } = await client.from("phases").insert({ project_id: projectId, name: name.trim().slice(0, 80), parent_id: parentId || null, position: Date.now() % 2_000_000_000 });
  if (error) throw error;
}

export type BaselineInfo = { id: string; name: string; savedAt: string };

// Saved baselines, newest first.
export async function listBaselines(client: SupabaseClient, projectId: string): Promise<BaselineInfo[]> {
  const { data, error } = await client.from("baselines").select("id, name, created_at").eq("project_id", projectId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id as string, name: r.name as string, savedAt: r.created_at as string }));
}

// Dates per task id for one baseline.
export async function getBaselineDates(client: SupabaseClient, baselineId: string): Promise<Record<string, { startDate: string; dueDate: string }>> {
  const { data, error } = await client.from("baseline_tasks").select("task_id, start_date, due_date").eq("baseline_id", baselineId);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.task_id as string, { startDate: r.start_date as string, dueDate: r.due_date as string }]));
}

// Manager only; the database copies the current task dates and logs the save.
export async function saveBaseline(client: SupabaseClient, projectId: string, name: string): Promise<void> {
  const { error } = await client.rpc("save_baseline", { p_project: projectId, p_name: name });
  if (error) throw error;
}

// The database checks start <= due and logs the change.
export async function setTaskDates(client: SupabaseClient, taskId: string, startDate: string, dueDate: string): Promise<void> {
  const { data, error } = await client.from("tasks").update({ start_date: startDate, due_date: dueDate }).eq("id", taskId).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("task not found or not allowed");
}

// One update for all chosen tasks; the database trigger audits each change. Row-level security hides tasks the person may not edit, so a short count is reported as an error.
export async function bulkUpdateTasks(client: SupabaseClient, ids: string[], patch: Record<string, string | null>): Promise<void> {
  const { data, error } = await client.from("tasks").update(patch).in("id", ids).select("id");
  if (error) throw error;
  if (data?.length !== ids.length) throw new Error("some tasks were not found or not allowed");
}

export type SiteLog = { id: string; site: string; log_date: string; weather: string; headcount: number; work_done: string; delays: string; source_message_id: string | null; submitted_at: string | null; signer: string };

export async function listSiteLogs(client: SupabaseClient, projectId: string): Promise<SiteLog[]> {
  const { data, error } = await client.from("site_logs").select("id, site, log_date, weather, headcount, work_done, delays, source_message_id, submitted_at, profiles:submitted_by(display_name)")
    .eq("project_id", projectId).order("log_date", { ascending: false }).order("site").limit(PAGE_SIZE);
  if (error) throw error;
  return (data ?? []).map(({ profiles, ...l }) => ({ ...l, signer: (profiles as unknown as { display_name: string } | null)?.display_name ?? "" }));
}

// A submitted day is locked: the database refuses further saves.
export async function submitSiteLog(client: SupabaseClient, logId: string): Promise<void> {
  const { error } = await client.rpc("submit_site_log", { p_log: logId });
  if (error) throw error;
}

// One log per site and day: saving again replaces it. The database checks the role and logs the save.
export async function saveSiteLog(client: SupabaseClient, projectId: string, l: SiteLogInput): Promise<void> {
  const { error } = await client.rpc("save_site_log", { p_project: projectId, p_site: l.site, p_date: l.date, p_weather: l.weather, p_headcount: l.headcount, p_work: l.work, p_delays: l.delays, p_source: l.sourceMessageId ?? null });
  if (error) throw error;
}

export async function getMessageForSiteLog(client: SupabaseClient, projectId: string, id: string): Promise<{ subject: string; body_text: string; received_at: string } | null> {
  const { data, error } = await client.from("messages").select("subject, body_text, received_at").eq("project_id", projectId).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export type HoursRow = { task_id: string; work_date: string; hours: number };

// Row-level security returns the caller's own hours only.
export async function listHours(client: SupabaseClient, projectId: string, from: string, to: string): Promise<HoursRow[]> {
  const { data, error } = await client.from("timesheet_entries").select("task_id, work_date, hours")
    .eq("project_id", projectId).gte("work_date", from).lte("work_date", to);
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...r, hours: Number(r.hours) }));
}

// Tasks the person owns, plus any task they already logged on in the shown week.
export async function listMyTasks(client: SupabaseClient, projectId: string, userId: string, extraIds: string[]): Promise<{ id: string; title: string }[]> {
  const mine = `owner_id.eq.${userId}` + (extraIds.length ? `,id.in.(${extraIds.join(",")})` : "");
  const { data, error } = await client.from("tasks").select("id, title").eq("project_id", projectId).or(mine).order("title").limit(PAGE_SIZE);
  if (error) throw error;
  return data ?? [];
}

export async function listWeekActivity(client: SupabaseClient, projectId: string, from: string, to: string): Promise<Activity[]> {
  const { data, error } = await client.rpc("my_week_activity", { p_project: projectId, p_from: from, p_to: to });
  if (error) throw error;
  return data ?? [];
}

export async function saveHours(client: SupabaseClient, e: { taskId: string; date: string; hours: number }): Promise<void> {
  const { error } = await client.rpc("save_hours", { p_task: e.taskId, p_date: e.date, p_hours: e.hours });
  if (error) throw error;
}

export type TimesheetWeek = { user_id: string; week_start: string; status: "submitted" | "approved" | "sent_back"; note: string | null; profiles: { display_name: string } | null };

// RLS: people see their own weeks, project managers see all of the project's.
export async function listTimesheetWeeks(client: SupabaseClient, projectId: string): Promise<TimesheetWeek[]> {
  const { data, error } = await client.from("timesheet_weeks").select("user_id, week_start, status, note, profiles:user_id(display_name)").eq("project_id", projectId).order("week_start", { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as unknown as TimesheetWeek[];
}

// Managers only (the database refuses others): hours per person and week since a date, and one week task by task.
export async function listWeekHours(client: SupabaseClient, projectId: string, from: string): Promise<{ user_id: string; week_start: string; hours: number }[]> {
  const { data, error } = await client.rpc("week_hours", { p: projectId, d_from: from });
  if (error) throw error;
  return (data ?? []).map((r: { user_id: string; week_start: string; hours: number | string }) => ({ ...r, hours: Number(r.hours) }));
}

export async function getWeekDetail(client: SupabaseClient, projectId: string, userId: string, week: string): Promise<{ task: string; work_date: string; hours: number }[]> {
  const { data, error } = await client.rpc("week_detail", { p: projectId, u: userId, w: week });
  if (error) throw error;
  return (data ?? []).map((r: { task: string; work_date: string; hours: number | string }) => ({ ...r, hours: Number(r.hours) }));
}

// Counts only, no names: how many members have submitted the week.
export async function getWeekCounts(client: SupabaseClient, projectId: string, week: string): Promise<{ submitted: number; members: number } | null> {
  const { data, error } = await client.rpc("week_counts", { p: projectId, w: week });
  if (error) throw error;
  return data?.[0] ?? null;
}

// The database checks who may submit, decide or resubmit, locks approved weeks and audits each decision.
export async function setTimesheetWeek(client: SupabaseClient, projectId: string, userId: string, week: string, patch: { status: string; note?: string }): Promise<void> {
  const { error } = await client.from("timesheet_weeks").update(patch).eq("project_id", projectId).eq("user_id", userId).eq("week_start", week);
  if (error) throw error;
}

export async function myWeekStatus(client: SupabaseClient, projectId: string, userId: string, week: string): Promise<TimesheetWeek["status"] | null> {
  const { data, error } = await client.from("timesheet_weeks").select("status").eq("project_id", projectId).eq("user_id", userId).eq("week_start", week).maybeSingle();
  if (error) throw error;
  return data?.status ?? null;
}

export async function submitTimesheetWeek(client: SupabaseClient, projectId: string, userId: string, week: string): Promise<void> {
  const { error } = await client.from("timesheet_weeks").insert({ project_id: projectId, user_id: userId, week_start: week });
  if (error && error.code !== "23505") throw error;
  if (error) await setTimesheetWeek(client, projectId, userId, week, { status: "submitted" });
}

// Approved weeks only; the database refuses anyone but a project manager.
export async function exportTimesheet(client: SupabaseClient, projectId: string, from: string, to: string): Promise<{ person: string; task: string; work_date: string; hours: number }[]> {
  const { data, error } = await client.rpc("timesheet_export", { p: projectId, d_from: from, d_to: to });
  if (error) throw error;
  return (data ?? []).map((r: { hours: string | number }) => ({ ...r, hours: Number(r.hours) }));
}

// Streak inputs: due date, status and last update per task, plus the sites in use. No owner, so nothing per person.
export async function listStreakTasks(client: SupabaseClient, projectId: string): Promise<{ tasks: StreakTask[]; sites: string[] }> {
  const { data, error } = await client.from("tasks").select("due_date, status, updated_at, created_at, site").eq("project_id", projectId);
  if (error) throw error;
  const rows = (data ?? []) as { due_date: string | null; status: string; updated_at: string; created_at: string; site: string | null }[];
  return {
    tasks: rows.map((r) => ({ dueDate: r.due_date, status: r.status, updatedAt: r.updated_at, createdAt: r.created_at })),
    sites: rows.flatMap((r) => (r.site ? [r.site] : [])),
  };
}

// Milestone tasks for the celebration banner: title, date, status and site only.
export async function listMilestones(client: SupabaseClient, projectId: string): Promise<Milestone[]> {
  const { data, error } = await client.from("tasks").select("title, due_date, status, updated_at, site").eq("project_id", projectId).eq("is_milestone", true);
  if (error) throw error;
  return ((data ?? []) as { title: string; due_date: string | null; status: string; updated_at: string; site: string | null }[]).map((r) => ({ title: r.title, dueDate: r.due_date, status: r.status, updatedAt: r.updated_at, site: r.site ?? "" }));
}

export type HealthUpdate = { health: "on_track" | "at_risk" | "off_track"; note: string; author: string; createdAt: string };

// The newest written update; null until a person has posted one.
export async function latestHealthUpdate(client: SupabaseClient, projectId: string): Promise<HealthUpdate | null> {
  const { data, error } = await client.from("project_updates").select("health, note, created_at, profiles:author_id(display_name)").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const who = data.profiles as unknown as { display_name: string } | null;
  return { health: data.health as HealthUpdate["health"], note: data.note as string, author: who?.display_name ?? "", createdAt: data.created_at as string };
}

export type TaskActivity = { at: string; who: string | null; action: string; messageId: string | null; subject: string | null };

// A task's history for anyone on its project; the database function hides the audit log's other rows.
export async function taskActivity(client: SupabaseClient, taskId: string): Promise<TaskActivity[]> {
  const { data, error } = await client.rpc("task_activity", { p_task: taskId });
  if (error) throw error;
  return ((data ?? []) as { at: string; who: string | null; action: string; message_id: string | null; subject: string | null }[]).map((r) => ({ at: r.at, who: r.who, action: r.action, messageId: r.message_id, subject: r.subject }));
}
