import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("./actions", () => ({ postMessage: async () => {} }));
import { ThreadReply } from "./ThreadReply";

describe("ThreadReply", () => {
  it("sends the words into that thread of that project", () => {
    const html = renderToStaticMarkup(<ThreadReply projectId="p1" threadId="t1" labels={{ send: "Send" }} composer={{ placeholder: "Reply in thread", bold: "B", italic: "I", underline: "U", list: "L", color: "C", colors: ["r", "o", "g", "b", "p"], plain: "P" }} />);
    expect(html).toContain('name="projectId" value="p1"');
    expect(html).toContain('name="thread" value="t1"');
    expect(html).toContain('aria-label="Reply in thread"');
    expect(html).toContain('aria-label="Send"');
  });
});
