"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/auth/supabase";

// Row-level rules in set_team_goal let only a project manager through.
export async function setTeamGoal(form: FormData): Promise<void> {
  const supabase = await supabaseServer();
  await supabase.rpc("set_team_goal", {
    p: String(form.get("projectId")),
    p_day: new Date().toISOString().slice(0, 10),
    on_: form.get("on") === "1",
  });
  revalidatePath("/app");
}

// Row-level rules let only a project manager write; the author is the signed-in person.
export async function postHealthUpdate(form: FormData): Promise<void> {
  const supabase = await supabaseServer();
  const { error } = await supabase.from("project_updates").insert({
    project_id: String(form.get("projectId")),
    health: String(form.get("health")),
    note: String(form.get("note")).trim(),
  });
  if (error) throw error;
  revalidatePath("/app");
}

// A new chatroom in a project; row-level rules let members and managers through.
export async function createChatroom(form: FormData): Promise<void> {
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  if (!name) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("create_chatroom", { p_project: String(form.get("projectId")), p_name: name, p_emoji: "" });
  if (error) throw error;
  revalidatePath("/app", "layout");
}

// Marks a thread done or reopens it; set_thread_done lets members and managers through and writes the audit line.
export async function setThreadDone(form: FormData): Promise<void> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("set_thread_done", { p_thread: String(form.get("threadId")), p_done: form.get("done") === "1" });
  if (error) throw error;
  revalidatePath("/app", "layout");
}
