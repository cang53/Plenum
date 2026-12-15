import { supabaseServer } from "@/auth/supabase";
import { listBoardTasks, listPendingSuggestions } from "@/data/live";
import { currentProject, listMembers, listProjects } from "@/data/projects";
import { getLocale, getT } from "@/lib/locale";
import { projectPrefix } from "@/domain/board";
import { Board } from "@/app/demo/board/Board";
import { AddMenu } from "@/app/AddMenu";
import { TaskSheet } from "../tasks/[id]/TaskSheet";
import { createBoardTask, saveTaskStatus } from "./actions";

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ project?: string; task?: string }> }) {
  const t = await getT();
  const locale = await getLocale();
  const supabase = await supabaseServer();
  const { project: chosen, task } = await searchParams;
  const project = currentProject(await listProjects(supabase), chosen);
  if (!project) return <main id="main" className="page"><p>{t("projects.empty")}</p></main>;
  const tasks = await listBoardTasks(supabase, project.id);
  const [members, { data: { user } }] = await Promise.all([listMembers(supabase, project.id), supabase.auth.getUser()]);
  const me = members.find((m) => m.userId === user?.id)?.name;
  const pending = (await listPendingSuggestions(supabase, project.id)).length;
  return (
    <main id="main" className="page board-page">
      <h1 className="sr-only">{t("board.title")}</h1>
      <Board key={project.id} lead={
        <nav className="items-views" aria-label={t("items.views")}>
          <a href={`/app/items?project=${project.id}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>{t("items.view.list")}</a>
          <a href={`/app/board?project=${project.id}`} aria-current="page"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="3" /><path d="M9.5 4v16M15 4v16" /></svg>{t("board.title")}</a>
          <a href={`/app/gantt?project=${project.id}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 6h9M8 12h12M6 18h8" /></svg>{t("app.plan")}</a>
        </nav>
      } trail={<AddMenu projectId={project.id} groups={[]} canManage={false} taskHref={`/app/items?project=${project.id}&create=task`} text={{ add: t("gantt.add"), task: t("gantt.add.task"), group: t("gantt.add.group"), groupText: { add: "", name: "", parent: "", top: "", error: "" } }} />} me={me} pending={pending} reviewHref={`/app/notifications?project=${project.id}`} initialTasks={tasks} onMove={saveTaskStatus} onAdd={createBoardTask.bind(null, project.id)} locale={locale} prefix={projectPrefix(project.name)} openBase={`/app/board?project=${project.id}&task=`} />
      {task && <TaskSheet id={task} closeHref={`/app/board?project=${project.id}`} />}
    </main>
  );
}
