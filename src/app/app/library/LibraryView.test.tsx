import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { folderTree } from "@/domain/library";
import { t as tr, type MessageKey } from "@/lib/messages";
import { LibraryView } from "./LibraryView";

const t = (k: MessageKey) => tr(k);
const en = new Proxy({} as Record<MessageKey, string>, { get: (_, k) => tr(k as MessageKey) });
const noop = () => {};
const base = { t, project: { id: "p", name: "Atlas" }, workspaceId: "w", projectParam: "", at: "p:", heading: "Project files",
  tree: folderTree(["Contracts"]), counts: { lessons: 1, "p:": 1, "p:Contracts": 0, stream: 2 }, subfolders: folderTree(["Contracts"]), rows: [{ key: "d:1", title: "Plan", ext: "PDF", size: "1 KB", date: "1 Dec 2026", iso: "2026-12-01T00:00:00Z", bytes: 1024, by: "Ann" }], view: "list" as const, sort: "name" as const, up: "/x?at=p:", total: 4, q: "", origin: "all" as const, recent: [], tiles: [{ at: "lessons", name: "Lessons learned", count: 1, kind: "lessons" as const }],
  selected: "d:1", preview: null, canWrite: true, canCreateFolder: true, href: (a: string, f?: string | null) => `/x?at=${a}${f ? `&file=${f}` : ""}`, actions: { add: noop, remove: noop, removeMany: noop, newFolder: noop } };

describe("LibraryView", () => {
  it("shows the folder tiles, subfolders and files with who added them", () => {
    const h = renderToStaticMarkup(<LibraryView {...base} />);
    expect(h).toContain("Lessons learned"); expect(h).toContain("Contracts"); expect(h).toContain("Plan"); expect(h).toContain("1 Dec 2026 by Ann");
  });
  it("marks inherited lessons with the project they came from and offers the origin filter", () => {
    const rows = [{ key: "d:2", title: "Late crane", ext: "PDF", size: "2 KB", date: "d", iso: "2026-11-01T00:00:00Z", bytes: 2048, by: null, source: { label: "From Dock 3", own: false, href: "/app/library?project=p2&at=lessons" } }];
    const h = renderToStaticMarkup(<LibraryView {...base} at="lessons" rows={rows} />);
    expect(h).toContain('href="/app/library?project=p2&amp;at=lessons"'); expect(h).toContain("From Dock 3");
    expect(h).toContain(en["library.origin.inherited"]);
  });
  it("previews text and offers removal only for library documents", () => {
    const preview = { key: "d:1", title: "Plan", filename: "plan.pdf", contentType: "application/pdf", sizeBytes: 10, kind: "text" as const, text: "Hello body", imageUrl: null, downloadUrl: "https://x/y", source: "Project files", ext: "PDF" };
    const h = renderToStaticMarkup(<LibraryView {...base} preview={preview} />);
    expect(h).toContain("Hello body"); expect(h).toContain(en["library.remove"]);
    expect(renderToStaticMarkup(<LibraryView {...base} preview={{ ...preview, key: "s:1" }} />).split("lb-preview")[1]).not.toContain(en["library.remove"]);
  });
});
