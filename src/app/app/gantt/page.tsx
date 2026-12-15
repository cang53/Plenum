import { supabaseServer } from "@/auth/supabase";
import { getBaselineDates, listBaselines, listGanttPlan, listManualItems, listPendingSuggestions, listPlanChoices, listSourceMessages } from "@/data/live";
import { currentProject, listMembers, listProjects } from "@/data/projects";
import { getLocale, getT } from "@/lib/locale";
import { projectPrefix } from "@/domain/board";
import { InspectorHost } from "@/app/app/items/InspectorHost";
import { Gantt } from "./Gantt";
import { GanttActions } from "./GanttHead";
import { ganttLabels } from "./labels";
import { saveTaskDates } from "./actions";

export default async function GanttPage({ searchParams }: { searchParams: Promise<{ project?: string; baseline?: string; detail?: string }> }) {
  const t = await getT();
  const locale = await getLocale();
  const supabase = await supabaseServer();
  const params = await searchParams;
  const project = currentProject(await listProjects(supabase), params.project);
  if (!project) return <main id="main" className="page"><p>{t("projects.empty")}</p></main>;
  const [plan, baselines, suggestions] = await Promise.all([listGanttPlan(supabase, project.id), listBaselines(supabase, project.id), listPendingSuggestions(supabase, project.id)]);
  const [{ rows: items }, choices, members, { data: { user } }] = await Promise.all([listManualItems(supabase, project.id), listPlanChoices(supabase, project.id), listMembers(supabase, project.id), supabase.auth.getUser()]);
  const sources = await listSourceMessages(supabase, [...new Set(items.flatMap((i) => (i.sourceMessageId ? [i.sourceMessageId] : [])))]);
  const canManage = (await supabase.rpc("can_manage_project", { p: project.id })).data === true;
  const picked = baselines.find((b) => b.id === params.baseline) ?? baselines[0]; // default: the latest
  const baseline = picked ? await getBaselineDates(supabase, picked.id) : null;
  const labels = ganttLabels(t);
  return (
    <main id="main" className="page gantt-page">
      <h1 className="sr-only">{t("app.plan")}</h1>
      <InspectorHost kinds={["task", "decision"]} locale={locale} items={items} plan={{ members, ...choices }} projectId={project.id} projectName={project.name} canManage={canManage} userId={user?.id ?? null} sources={sources} suggestions={suggestions} today={new Date().toISOString().slice(0, 10)} hoursHref={`/app/timesheet?project=${project.id}`} reviewHref={`/app/notifications?project=${project.id}`} streamHref="/app/stream" />
      <Gantt lead={
        <nav className="items-views" aria-label={t("items.views")}>
          <a href={`/app/items?project=${project.id}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>{t("items.view.list")}</a>
          <a href={`/app/board?project=${project.id}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="3" /><path d="M9.5 4v16M15 4v16" /></svg>{t("board.title")}</a>
          <a href={`/app/gantt?project=${project.id}`} aria-current="page"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 6h9M8 12h12M6 18h8" /></svg>{t("app.plan")}</a>
        </nav>
      } trail={<GanttActions t={t} projectId={project.id} groups={plan.groups} canManage={canManage} />} projectId={project.id} key={`${project.id}-${picked?.id}`} tasks={plan.tasks} groups={plan.groups} dependencies={plan.dependencies} onSave={saveTaskDates} more={[{ label: t("timelines.title"), href: `/app/timelines?project=${project.id}` }]} baseline={baseline} baselineName={picked?.name} labels={labels} locale={locale} prefix={projectPrefix(project.name)} />
    </main>
  );
}
