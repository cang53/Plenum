import { supabaseServer } from "@/auth/supabase";
import { listFolderPaths, listLessons, listProjectDocs, listStreamFiles, type LibraryDoc } from "@/data/library";
import { currentProject, listProjects } from "@/data/projects";
import { sizeLabel } from "@/domain/attachments";
import { extLabel, folderTree, type FolderNode } from "@/domain/library";
import { getLocale, getT } from "@/lib/locale";
import { intlLocale } from "@/lib/messages";
import { previewFor } from "@/server/library-preview";
import { addLibraryDoc, newLibraryFolder, removeLibraryDoc, removeLibraryDocs } from "./actions";
import { LibraryView, type LibraryRow, type LibraryTile } from "./LibraryView";

const findNode = (nodes: FolderNode[], path: string): FolderNode | undefined => nodes.flatMap((n) => (n.path === path ? [n] : findNode(n.children, path) ?? [])).at(0);

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ project?: string; at?: string; file?: string; q?: string; origin?: string; view?: string; sort?: string }> }) {
  const t = await getT();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const project = currentProject(await listProjects(supabase), sp.project);
  if (!project) return <main id="main" className="page"><p>{t("projects.empty")}</p></main>;
  const { data: pr } = await supabase.from("projects").select("workspace_id").eq("id", project.id).single();
  const workspaceId = pr?.workspace_id as string;
  const locale = intlLocale[await getLocale()];
  const [lessons, docs, folderPaths, stream, staff, manager] = await Promise.all([
    listLessons(supabase, workspaceId).catch(() => []), listProjectDocs(supabase, project.id).catch(() => []), listFolderPaths(supabase, project.id).catch(() => []),
    listStreamFiles(supabase, project.id).catch(() => []), supabase.rpc("is_workspace_staff", { ws: workspaceId }), supabase.rpc("can_manage_project", { p: project.id }),
  ]);
  const at = sp.at === "lessons" || sp.at === "stream" || sp.at?.startsWith("p:") ? sp.at : "p:";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const origin = sp.origin === "own" || sp.origin === "inherited" ? sp.origin : "all";
  // How the open folder is shown: as a list or a grid, ordered by name, newest, oldest or size.
  const view = sp.view === "grid" ? "grid" : "list";
  const sort = sp.sort === "new" || sp.sort === "old" || sp.sort === "size" ? sp.sort : "name";
  const tree = folderTree([...folderPaths, ...docs.map((d) => d.folderPath).filter(Boolean)]);
  const counts: Record<string, number> = { lessons: lessons.length, stream: stream.length, "p:": docs.filter((d) => d.folderPath === "").length };
  for (const d of docs) if (d.folderPath) counts[`p:${d.folderPath}`] = (counts[`p:${d.folderPath}`] ?? 0) + 1;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const projectParam = sp.project ?? "";
  // Links keep the chosen view and order.
  const keep: Record<string, string> = { ...(view === "grid" ? { view } : {}), ...(sort !== "name" ? { sort } : {}) };
  const href = (a: string, file?: string | null, extra: Record<string, string> = {}) => `/app/library?${new URLSearchParams({ ...(projectParam ? { project: projectParam } : {}), at: a, ...keep, ...extra, ...(file ? { file } : {}) })}`;
  // A lesson written from this project is its own; any other is inherited, with a link to the project it came from when this person can open it.
  const own = (d: LibraryDoc) => d.source?.id === project.id;
  const source = (d: LibraryDoc) => own(d) ? { label: t("library.thisProject"), own: true }
    : d.source?.name ? { label: t("library.fromProject").replace("{n}", d.source.name), own: false, href: `/app/library?${new URLSearchParams({ project: d.source.id, at: "lessons" })}` }
    : { label: t("library.otherProject"), own: false };
  const docRow = (d: LibraryDoc, withSource = false): LibraryRow => ({ key: `d:${d.id}`, title: d.title, ext: extLabel(d.filename), size: d.sizeBytes ? sizeLabel(d.sizeBytes) : "—", date: date(d.createdAt), iso: d.createdAt, bytes: d.sizeBytes ?? 0, by: d.by, ...(withSource ? { source: source(d) } : {}) });
  const path = at.startsWith("p:") ? at.slice(2) : "";
  const match = (title: string) => !q || title.toLowerCase().includes(q.toLowerCase());
  let rows: LibraryRow[] = [];
  if (at === "lessons") rows = lessons.filter((d) => origin === "all" || (origin === "own") === own(d)).map((d) => docRow(d, true));
  else if (at === "stream") rows = stream.map((f) => ({ key: `s:${f.id}`, title: f.filename, ext: extLabel(f.filename), size: sizeLabel(f.sizeBytes), date: date(f.sentAt), iso: f.sentAt, bytes: f.sizeBytes, by: f.from }));
  else rows = docs.filter((d) => d.folderPath === path).map((d) => docRow(d));
  rows = rows.filter((r) => match(r.title)).sort((a, b) => sort === "new" ? b.iso.localeCompare(a.iso) : sort === "old" ? a.iso.localeCompare(b.iso) : sort === "size" ? b.bytes - a.bytes : a.title.localeCompare(b.title));
  const subfolders = (at.startsWith("p:") ? (path ? findNode(tree, path)?.children ?? [] : tree) : []).filter((f) => match(f.name));
  const crumbs = [{ label: t("library.allFiles"), at: "p:" }, ...path.split("/").filter(Boolean).map((p, i, a) => ({ label: p, at: `p:${a.slice(0, i + 1).join("/")}` }))];
  const heading = at === "lessons" ? t("library.lessons") : at === "stream" ? t("library.stream") : at === "p:" ? t("library.allFiles") : crumbs[crumbs.length - 1].label;
  // The landing view shows the newest files and every top folder as tiles, like a file manager.
  const home = at === "p:" && !q;
  const recent = home ? [...docs.map((d) => ({ ...docRow(d), at: `p:${d.folderPath}`, iso: d.createdAt })), ...lessons.map((d) => ({ ...docRow(d), at: "lessons", iso: d.createdAt }))].sort((a, b) => b.iso.localeCompare(a.iso)).slice(0, 4) : [];
  const inherited = lessons.filter((d) => !own(d)).length;
  const tiles: LibraryTile[] = home ? [
    { at: "lessons", name: t("library.lessons"), count: lessons.length, kind: "lessons", note: inherited ? t("library.inheritedCount").replace("{n}", String(inherited)) : undefined },
    { at: "stream", name: t("library.stream"), count: stream.length, kind: "stream" },
    ...tree.map((n) => ({ at: `p:${n.path}`, name: n.name, count: counts[`p:${n.path}`] ?? 0, kind: "folder" as const })),
  ] : [];
  // "Up": the folder above this one; the lessons and the stream sit at the top level.
  const up = at === "p:" ? null : href(at.startsWith("p:") && path.includes("/") ? `p:${path.split("/").slice(0, -1).join("/")}` : "p:");
  const selected = rows.find((r) => r.key === sp.file)?.key ?? null;
  const preview = selected ? await previewFor(supabase, selected, project.id).catch(() => null) : null;
  return (
    <LibraryView t={t} project={project} workspaceId={workspaceId} projectParam={projectParam} at={at} heading={heading}
      total={docs.length + lessons.length + stream.length} q={q} origin={origin} recent={recent} tiles={tiles} subfolders={subfolders} counts={counts} rows={rows}
      selected={selected} preview={preview} canWrite={at === "lessons" ? Boolean(staff.data) : at === "stream" ? false : Boolean(manager.data)} canCreateFolder={Boolean(manager.data)} href={href} view={view} sort={sort} up={up}
      actions={{ add: addLibraryDoc, remove: removeLibraryDoc, removeMany: removeLibraryDocs, newFolder: newLibraryFolder }} />
  );
}
