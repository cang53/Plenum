import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ManualItem } from "@/data/live";
import { t as tr } from "@/lib/messages";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("./actions", () => ({ saveItem: async () => ({ status: "idle" }) }));
const T = (k: Parameters<typeof tr>[0]) => tr(k, "en");
const item = { id: "i1", kind: "task", title: "Pour slab", details: "", status: "todo", riskKind: "risk", priority: "high", startDate: "2026-11-01", dueDate: "2026-11-04", costCode: "C-12", site: "Hall 2", isMilestone: true, ownerId: "u1", phaseId: "g1", parentId: null, predecessorIds: ["a", "b"], number: 4, createdAt: "2026-10-01T00:00:00Z", sourceMessageId: "0a1b2c3d-0000-4000-8000-000000000001" } as ManualItem;
const plan = { members: [{ userId: "u1", role: "member", name: "Ana Kok", email: "a@x" }], phases: [{ id: "g1", name: "Site works" }], tasks: [{ id: "i1", title: "Pour slab" }, { id: "t2", title: "Order steel" }] };

describe("InlineTask", () => {
  it("shows every field as an editable control with its current value", async () => {
    const { InlineTask } = await import("./InlineTask");
    const html = renderToStaticMarkup(<InlineTask item={item} plan={plan} code="L4R-4" kindLabel="Task" kindIcon="⊘" t={T} />);
    expect(html).toContain('name="title" value="Pour slab"');
    expect(html).toContain('name="startDate" value="2026-11-01"');
    expect(html).toContain('name="costCode" value="C-12"');
    expect(html).toMatch(/<option value="u1" selected="">Ana Kok<\/option>/);
    expect(html).not.toContain('<option value="i1"'); // a task cannot be its own parent
  });
  it("sends back the fields the panel does not show, so a save never drops them", async () => {
    const { InlineTask } = await import("./InlineTask");
    const html = renderToStaticMarkup(<InlineTask item={item} plan={plan} kindLabel="Task" kindIcon="⊘" t={T} />);
    expect(html).toContain('name="site" value="Hall 2"');
    expect(html).toContain('name="isMilestone" value="on"');
    expect(html).toContain('name="predecessorIds" value="a"');
    expect(html).toContain('name="predecessorIds" value="b"');
    expect(html).toContain('name="sourceMessageId" value="0a1b2c3d-0000-4000-8000-000000000001"');
  });
});
