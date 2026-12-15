import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { t } from "@/lib/messages";
import { OverviewView, type OverviewData } from "./OverviewView";

const data: OverviewData = {
  projectName: "Pump", dateLabel: "Tuesday", headline: "Pump is at risk", timelineHref: "/tl", reviewHref: "/rv", newTaskHref: "/new", membersHref: "/m",
  health: { label: "At risk", tone: "warn", note: "Gearbox is late", author: "Marta", dateLabel: "27 Oct" },
  attention: [{ id: "a", title: "Gearbox delivery", href: "/b", chip: "Blocked", tone: "bad", meta: "Marta · 28 Nov" }],
  suggestion: { title: "Resequence install", details: "d", reason: "The supplier moved delivery", href: "/src" }, waiting: 1,
  percent: 40, counts: { done: 2, in_progress: 1, blocked: 1, todo: 1 }, overdue: 1,
  nextMilestone: { title: "Energise", days: 12 }, risks: { open: 3, high: 1 },
  phases: [{ name: "Civil", label: "In progress", tone: "info", percent: 58, finish: "6 Dec" }],
  week: [{ key: "todo", label: "To do", count: 1, tasks: [{ id: "w1", title: "Order pump", href: "/b", chip: "High", tone: "bad", date: "9 Nov", initials: "MK" }] }],
  calendar: { title: "November 2026", prevHref: "/p", nextHref: "/n", days: ["Mon"], cells: [{ n: 1, today: true, milestone: true }] },
  crew: [{ role: "Member", people: [{ initials: "MK", name: "Marta K" }], pending: [{ initials: "RS", email: "r.smit@x.example" }] }], crewTotal: 6, canInvite: true,
  events: [{ text: "Permit approved", dateLabel: "27 Oct" }],
};
const render = (d: OverviewData) => renderToStaticMarkup(<OverviewView t={t} data={d} />);

describe("OverviewView", () => {
  it("shows the heading, the four figures, phases, the week, calendar, crew and the suggestion with its source link", () => {
    const html = render(data);
    for (const s of ["<h1>Pump</h1>", "Today, Tuesday", "40%", "2 of 5 tasks are done", "1 overdue", "Waiting for a decision", "1 items need a decision", "Open risks", "1 high", "12 days to Energise", "Progress by group", "Civil", "58%", "6 Dec", "To do", "November 2026", "Resequence install", 'href="/src"', "Gearbox delivery", "Marta K", "See everyone", "Grouped by role", "Permit approved", "Gearbox is late"]) expect(html).toContain(s);
  });
  it("shows the first crew member with an accessible tile, the head count and Invite only for people who can invite", () => {
    const html = render(data);
    for (const s of ["Crew", "6 people", 'aria-label="Marta K, Member"', ">Invite<"]) expect(html).toContain(s);
    expect(render({ ...data, canInvite: false })).not.toContain(">Invite<");
    expect(render({ ...data, crewTotal: 1 })).toContain("1 person");
    expect(render({ ...data, crew: [], crewTotal: 0 })).not.toContain("ovx-crew");
  });
  it("links the review step, never applies from the Overview", () => {
    const html = render(data);
    expect(html).toContain('href="/rv"');
    expect(html).not.toContain("Apply");
  });
  it("matches the empty frame when there is nothing to show", () => {
    const html = render({ ...data, suggestion: null, waiting: 0, phases: [], events: [], health: null, attention: [], overdue: 0, nextMilestone: null, risks: { open: 0, high: 0 } });
    for (const s of ["Resequence install", "Progress by group", "Recent project activity", "overdue", "ovx-more"]) expect(html).not.toContain(s);
    for (const s of ["Nothing waiting on you", "0 high", "No upcoming milestone", "—"]) expect(html).toContain(s);
  });
});

describe("overview.css", () => {
  const css = readFileSync(new URL("../overview.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  it("uses tokens only, no raw colors", () => expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i));
});
