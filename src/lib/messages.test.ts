import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { messages, t } from "@/lib/messages";
import { findHardCodedStrings } from "../../scripts/check-strings.mjs";

describe("t", () => {
  it("returns the English string for a key", () => {
    expect(t("app.name")).toBe("Plenum");
  });

  it("returns the Dutch string when asked", () => {
    expect(t("app.signOut", "nl")).toBe("Uitloggen");
  });

  it("has no empty strings in any language", () => {
    for (const lang of Object.values(messages)) {
      for (const value of Object.values(lang)) expect(value.trim()).not.toBe("");
    }
  });

  it("has the same keys in every language", () => {
    const keys = Object.keys(messages.en).sort();
    for (const lang of Object.values(messages)) expect(Object.keys(lang).sort()).toEqual(keys);
  });

  // A Dutch value equal to the English one is probably an untranslated copy; shared words are listed here.
  const sameInDutch = ["app.name", "app.team", "timesheets.col.week", "timesheets.col.status", "board.statusLabel", "settings.project", "risk.open", "risks.metric.open", "audit.item", "link.details", "ui.lang.en", "ui.lang.nl", "ui.segmented.items", "ui.segmented.gantt", "gantt.title", "search.document", "doc.revision", "shell.inbox", "shell.group.project", "app.stream", "stream.source.teams", "stream.source.app", "source.app", "source.teams", "gantt.start", "gantt.zoom", "gantt.week", "gantt.slipShort", "board.group.status", "items.col.id", "overview.later", "items.heading", "items.chip.status", "items.role.manager", "risks.kind.issue", "risks.score", "risks.id", "risks.detailsTitle", "risks.filter", "risks.filter.issue", "risks.tab.details", "risks.step.accepted", "ps.agent", "ps.weekShort", "stream.agent.name", "timelines.f.start", "timelines.scale.week", "shell.demo", "app.agent", "mine.tab.threads", "mine.threads.one", "mine.threads.other", "mine.thread"];
  it("translates every Dutch string", () => {
    const untranslated = Object.keys(messages.en).filter(
      (k) => !sameInDutch.includes(k) && (messages.nl as Record<string, string>)[k] === (messages.en as Record<string, string>)[k],
    );
    expect(untranslated).toEqual([]);
  });
});

describe("components", () => {
  it("hard-code no interface strings", () => {
    expect(findHardCodedStrings()).toEqual([]);
  });

  it("catches text, quoted children and label attributes", () => {
    const dir = mkdtempSync(join(tmpdir(), "strings-"));
    writeFileSync(join(dir, "A.tsx"), `<p>Hello there</p>; <b>{"Quoted text"}</b>; <input placeholder="Type here" label="Name" />; <i>{t("ok")}</i>`);
    expect(findHardCodedStrings(dir)).toHaveLength(4);
  });
});
