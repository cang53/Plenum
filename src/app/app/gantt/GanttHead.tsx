import type { MessageKey } from "@/lib/messages";
import type { GanttGroup } from "@/domain/gantt";
import { AddMenu } from "@/app/AddMenu";
import { ShareLink } from "./ShareLink";

// The Plan top bar: the same 72px bar and breadcrumb as the rest of the app, with Share and Add task on the right.
export function GanttHead({ t, projectId, projectName, workspace, groups, canManage }: { t: (key: MessageKey) => string; projectId: string; projectName: string; workspace: string; groups: GanttGroup[]; canManage: boolean }) {
  return (
    <div className="gantt-head pf-head">
      {/* Same top bar as every other page: workspace / project / Plan. The sidebar card switches project. */}
      <nav className="head-crumbs" aria-label={t("shell.crumbs")}>
        <ol><li>{workspace}</li><li>{projectName}</li><li aria-current="page"><h1 className="pf-title">{t("app.plan")}</h1></li></ol>
      </nav>
      <div className="head-actions">
        <ShareLink label={t("gantt.share")} done={t("gantt.linkCopied")} />
        <AddMenu taskHref={`/app/gantt?project=${projectId}&create=task`} projectId={projectId} groups={groups} canManage={canManage} text={{ add: t("gantt.addTask"), task: t("gantt.add.task"), group: t("gantt.add.group"), groupText: { add: t("gantt.group.add"), name: t("gantt.group.name"), parent: t("gantt.group.parent"), top: t("gantt.group.top"), error: t("gantt.group.error") } }} />
      </div>
    </div>
  );
}

// Share and Add on their own: on the Plan page they sit at the end of the chart's bar, after the views and filters.
export function GanttActions({ t, projectId, groups, canManage }: { t: (key: MessageKey) => string; projectId: string; groups: GanttGroup[]; canManage: boolean }) {
  return (
    <div className="head-actions">
      <ShareLink label={t("gantt.share")} done={t("gantt.linkCopied")} />
      <AddMenu taskHref={`/app/gantt?project=${projectId}&create=task`} projectId={projectId} groups={groups} canManage={canManage} text={{ add: t("gantt.addTask"), task: t("gantt.add.task"), group: t("gantt.add.group"), groupText: { add: t("gantt.group.add"), name: t("gantt.group.name"), parent: t("gantt.group.parent"), top: t("gantt.group.top"), error: t("gantt.group.error") } }} />
    </div>
  );
}
