import type { FolderNode } from "@/domain/library";
import { sizeLabel } from "@/domain/attachments";
import type { MessageKey } from "@/lib/messages";
import type { Preview } from "@/server/library-preview";
import { LibrarySelect } from "./LibrarySelect";

type Act = (form: FormData) => void | Promise<void>;
// source: for a lesson, where it comes from; own = written from this project, href = that project's Library when it can be opened.
export type LibraryRow = { key: string; title: string; ext: string; size: string; date: string; iso: string; bytes: number; by: string | null; source?: { label: string; own: boolean; href?: string } };
export type LibraryTile = { at: string; name: string; count: number; kind: "folder" | "lessons" | "stream"; note?: string };
type Props = {
  t: (key: MessageKey) => string;
  project: { id: string; name: string }; workspaceId: string; projectParam: string;
  at: string; heading: string;
  total: number; q: string; origin: "all" | "own" | "inherited";
  recent: (LibraryRow & { at: string })[]; tiles: LibraryTile[];
  subfolders: FolderNode[]; counts: Record<string, number>; rows: LibraryRow[];
  selected: string | null; preview: Preview | null;
  canWrite: boolean; canCreateFolder: boolean;
  view: "list" | "grid"; sort: "name" | "new" | "old" | "size"; up: string | null;
  href: (at: string, file?: string | null, extra?: Record<string, string>) => string;
  actions: { add: Act; remove: Act; removeMany: Act; newFolder: Act };
};

// A coloured badge for the file type, like the icons of a file manager.
const Ext = ({ ext }: { ext: string }) => <span className="lb-ext" data-ext={ext.toLowerCase()} aria-hidden="true">{ext || "—"}</span>;
const FolderIcon = ({ kind }: { kind: LibraryTile["kind"] }) => (
  <span className="lb-folder" data-kind={kind} aria-hidden="true">
    <svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.4l2 2h8.6A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5Z" fill="currentColor" /></svg>
  </span>
);

// The Library: total and search on top, recently added files and folders as tiles, then every file of the open folder in a table.
// Lessons learned are shared by all projects; each one says which project it came from, so inherited lessons stand out.
export function LibraryView({ t, project, workspaceId, projectParam, at, heading, total, q, origin, recent, tiles, subfolders, counts, rows, selected, preview, canWrite, canCreateFolder, view, sort, up, href, actions }: Props) {
  const isProject = at.startsWith("p:");
  const isLessons = at === "lessons";
  const n = (s: string, v: number | string) => s.replace("{n}", String(v));
  return (
    <main id="main" className={preview ? "page lb lb-with-preview" : "page lb"}>
      <div className="lb-main">
        <header className="lb-head panel">
          <h1 className="lb-total sr-only">{t("app.library")} <span>({total})</span></h1>
          {/* File explorer controls: up one folder, list or grid, order. */}
          <div className="lb-tools" role="group" aria-label={t("library.explorer")}>
            {up ? <a className="lb-tool" href={up} aria-label={t("library.up")} title={t("library.up")}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M4 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></a>
              : <span className="lb-tool" aria-disabled="true" title={t("library.up")}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M4 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>}
            <span className="lb-seg" role="group" aria-label={t("library.view")}>
              <a href={href(at, null, { view: "list" })} aria-current={view === "list" ? "true" : undefined} aria-label={t("library.view.list")} title={t("library.view.list")}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></a>
              <a href={href(at, null, { view: "grid" })} aria-current={view === "grid" ? "true" : undefined} aria-label={t("library.view.grid")} title={t("library.view.grid")}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg></a>
            </span>
            <details className="lb-sort">
              <summary className="lb-tool-text" aria-label={t("library.sort")}>{t(`library.sort.${sort}`)}<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2.5 4 5 6.5 7.5 4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg></summary>
              <div className="lb-menu-pop">
                {(["name", "new", "old", "size"] as const).map((k) => <a key={k} href={href(at, null, { sort: k })} aria-current={sort === k ? "true" : undefined}>{sort === k ? "✓ " : ""}{t(`library.sort.${k}`)}</a>)}
              </div>
            </details>
          </div>
          <form className="lb-search" role="search" action="/app/library">
            {projectParam && <input type="hidden" name="project" value={projectParam} />}
            <input type="hidden" name="at" value={at} />
            {view === "grid" && <input type="hidden" name="view" value="grid" />}
            {sort !== "name" && <input type="hidden" name="sort" value={sort} />}
            <input type="search" name="q" defaultValue={q} placeholder={t("library.search")} aria-label={t("library.search")} />
          </form>
          <div className="lb-acts">
            {canCreateFolder && isProject && (
              <details className="rk-add lb-newfolder">
                <summary className="btn btn-soft btn-sm">+ {t("library.newFolder")}</summary>
                <form action={actions.newFolder} className="rk-pop">
                  <input type="hidden" name="projectId" value={project.id} /><input type="hidden" name="project" value={projectParam} /><input type="hidden" name="parent" value={at.slice(2)} />
                  <label className="rk-lab">{t("library.folderName")}<input name="name" className="rk-in" required maxLength={40} /></label>
                  <button type="submit" className="btn btn-primary btn-sm">{t("library.createFolder")}</button>
                </form>
              </details>
            )}
            {canWrite && (
              <details className="rk-add lb-upload">
                <summary className="btn btn-primary btn-sm">+ {t("library.upload")}</summary>
                <form action={actions.add} className="rk-pop">
                  <input type="hidden" name="workspaceId" value={workspaceId} /><input type="hidden" name="project" value={projectParam} />
                  {isProject ? <><input type="hidden" name="projectId" value={project.id} /><input type="hidden" name="path" value={at.slice(2)} /></> : <input type="hidden" name="sourceProjectId" value={project.id} />}
                  <label className="rk-lab">{t("risks.newTitle")}<input name="title" className="rk-in" maxLength={200} /></label>
                  <label className="rk-lab">{t("library.file")}<input type="file" name="file" className="rk-in" /></label>
                  <label className="rk-lab">{t("library.text")}<textarea name="text" className="rk-in" rows={4} maxLength={20000} /></label>
                  <button type="submit" className="btn btn-primary btn-sm">{t("library.addButton")}</button>
                </form>
              </details>
            )}
          </div>
        </header>

        {recent.length > 0 && (
          <section className="lb-sec" aria-labelledby="lb-recent">
            <h2 id="lb-recent">{t("library.recent")}</h2>
            <ul className="lb-tiles">
              {recent.map((r) => (
                <li key={r.key}><a className="lb-tile panel" href={href(r.at, r.key)}><Ext ext={r.ext} /><span><b>{r.title}</b><small>{r.date}</small></span></a></li>
              ))}
            </ul>
          </section>
        )}

        <section className="lb-sec panel lb-table-wrap" aria-labelledby="lb-h">
          <div className="lb-table-top">
            <h2 id="lb-h" className="sr-only">{heading}</h2>
            {isLessons && (
              <nav className="lb-origin" aria-label={t("library.origin")}>
                {(["all", "own", "inherited"] as const).map((o) => <a key={o} href={href(at, null, o === "all" ? {} : { origin: o })} aria-current={origin === o ? "page" : undefined}>{t(`library.origin.${o}`)}</a>)}
              </nav>
            )}
          </div>
          {isLessons && <p className="meta">{t("library.lessonsHint")}</p>}
          {at === "stream" && <p className="meta">{t("library.streamHint")}</p>}
          {view === "grid" ? (
            <ul className="lb-tiles lb-grid">
              {tiles.filter((f) => f.kind !== "folder").map((f) => (
                <li key={f.at}><a className="lb-tile panel" href={href(f.at)}><FolderIcon kind={f.kind} /><span><b>{f.name}</b><small>{f.note ?? n(t("library.files"), f.count)}</small></span></a></li>
              ))}
              {subfolders.map((f) => (
                <li key={f.path}><a className="lb-tile panel" href={href(`p:${f.path}`)}><FolderIcon kind="folder" /><span><b>{f.name}</b><small>{n(t("library.files"), counts[`p:${f.path}`] ?? 0)}</small></span></a></li>
              ))}
              {rows.map((r) => (
                <li key={r.key}><a className="lb-tile panel" href={href(at, r.key)} aria-current={selected === r.key ? "true" : undefined}><Ext ext={r.ext} /><span><b>{r.title}</b><small>{r.size === "—" ? r.date : `${r.size} · ${r.date}`}</small></span></a></li>
              ))}
            </ul>
          ) : (
            <>
            <table id="lb-list" className="lb-table" role="grid" aria-multiselectable="true" aria-label={heading}>
              <thead><tr><th scope="col" className="lb-pick"><button type="button" className="lb-round" data-all="" role="checkbox" aria-checked="false" tabIndex={-1} aria-label={t("library.selectAll")} /></th><th scope="col">{t("library.col.name")}</th><th scope="col">{t("library.col.size")}</th><th scope="col">{t("library.col.type")}</th><th scope="col">{t("library.col.added")}</th><th scope="col"><span className="sr-only">{t("library.actions")}</span></th></tr></thead>
              <tbody>
                {tiles.filter((f) => f.kind !== "folder").map((f) => (
                  <tr key={f.at} role="row" aria-selected="false" data-key={`r:${f.at}`} data-open={href(f.at)}>
                    <td className="lb-pick"><button type="button" className="lb-round" role="checkbox" aria-checked="false" tabIndex={-1} aria-label={n(t("library.select"), f.name)} /></td>
                    <td><a className="lb-name" href={href(f.at)}><FolderIcon kind={f.kind} /><span>{f.name}</span></a></td>
                    <td className="meta">{f.note ?? n(t("library.files"), f.count)}</td><td className="meta">{t("library.type.folder")}</td><td /><td />
                  </tr>
                ))}
                {subfolders.map((f) => (
                  <tr key={f.path} role="row" aria-selected="false" data-key={`f:${f.path}`} data-open={href(`p:${f.path}`)}>
                    <td className="lb-pick"><button type="button" className="lb-round" role="checkbox" aria-checked="false" tabIndex={-1} aria-label={n(t("library.select"), f.name)} /></td>
                    <td><a className="lb-name" href={href(`p:${f.path}`)}><FolderIcon kind="folder" /><span>{f.name}</span></a></td>
                    <td className="meta">{n(t("library.files"), counts[`p:${f.path}`] ?? 0)}</td><td className="meta">{t("library.type.folder")}</td><td /><td />
                  </tr>
                ))}
                {rows.map((r) => (
                  <tr key={r.key} role="row" aria-selected="false" data-key={r.key} data-open={href(at, r.key)} data-removable={canWrite && r.key.startsWith("d:") ? "true" : undefined} aria-current={selected === r.key ? "true" : undefined}>
                    <td className="lb-pick"><button type="button" className="lb-round" role="checkbox" aria-checked="false" tabIndex={-1} aria-label={n(t("library.select"), r.title)} /></td>
                    <td>
                      <a className="lb-name" href={href(at, r.key)}><Ext ext={r.ext} /><span>{r.title}</span></a>
                      {r.source && (r.source.href ? <a className="lb-src" data-own={r.source.own ? "" : undefined} href={r.source.href}>{r.source.label}</a> : <span className="lb-src" data-own={r.source.own ? "" : undefined}>{r.source.label}</span>)}
                    </td>
                    <td className="meta">{r.size}</td>
                    <td className="meta">{r.ext || "—"}</td>
                    <td className="meta">{r.by ? t("library.addedBy").replace("{date}", r.date).replace("{who}", r.by) : r.date}</td>
                    <td>
                      <details className="lb-menu">
                        <summary aria-label={n(t("library.more"), r.title)} title={t("library.actions")}>⋮</summary>
                        <div className="lb-menu-pop">
                          <a href={href(at, r.key)}>{t("library.view")}</a>
                          {canWrite && r.key.startsWith("d:") && (
                            <form action={actions.remove}><input type="hidden" name="id" value={r.key.slice(2)} /><input type="hidden" name="at" value={at} /><input type="hidden" name="project" value={projectParam} /><button type="submit">{t("library.remove")}</button></form>
                          )}
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <LibrarySelect table="lb-list" action={actions.removeMany} hidden={{ at, project: projectParam }} canRemove={canWrite}
              labels={{ selected: t("library.selected"), clear: t("library.clearSelection"), remove: t("library.remove"), title: t("library.removeMany.title"), titleOne: t("library.removeMany.titleOne"), body: t("library.removeMany.body"), cancel: t("ui.dialog.cancel"), confirm: t("library.removeMany.confirm") }} />
            </>
          )}
          {rows.length === 0 && subfolders.length === 0 && <p className="meta lb-empty">{q ? t("library.noMatch") : t("library.emptyFolder")}</p>}
        </section>
      </div>

      {preview && (
        <aside className="panel lb-preview" aria-labelledby="lb-p">
          <div className="lb-preview-top">
            <Ext ext={preview.ext} />
            <h2 id="lb-p">{preview.title}</h2>
            <a className="lb-close" href={href(at)} aria-label={t("library.closePreview")} title={t("library.closePreview")}>✕</a>
          </div>
          <p className="meta">{[preview.filename, preview.sizeBytes ? sizeLabel(preview.sizeBytes) : "", preview.source].filter(Boolean).join(" · ")}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL, not optimizable */}
          {preview.kind === "image" && preview.imageUrl && <img className="lb-img" src={preview.imageUrl} alt={preview.title} />}
          {preview.kind === "text" && (preview.text ? <pre className="lb-text">{preview.text.slice(0, 6000)}{preview.text.length > 6000 ? "…" : ""}</pre> : <p className="meta">{t("library.noText")}</p>)}
          {preview.kind === "other" && <p className="meta">{t("library.noPreview")}</p>}
          <div className="rk-actions">
            {preview.downloadUrl && <a className="btn btn-primary btn-sm" href={preview.downloadUrl} target="_blank" rel="noopener noreferrer">{t("library.download")}</a>}
            {canWrite && preview.key.startsWith("d:") && (
              <form action={actions.remove}><input type="hidden" name="id" value={preview.key.slice(2)} /><input type="hidden" name="at" value={at} /><input type="hidden" name="project" value={projectParam} /><button type="submit" className="btn btn-soft btn-sm">{t("library.remove")}</button></form>
            )}
          </div>
        </aside>
      )}
    </main>
  );
}
