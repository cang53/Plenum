// Seeds one rich, fully fictional demo project ("Northgate cold store") into the LOCAL Supabase stack, plus illustrated
// avatars in public/avatars. Every person, company and address is made up; emails use example.test.
// Usage: npm run seed:showcase   (reads .env.local; safe to re-run: it deletes and rebuilds the two demo projects)
import { createClient } from "@supabase/supabase-js";
import { randomUUID, createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import people from "../src/data/demoPeople.json" with { type: "json" };

const url = process.env.SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url)) throw new Error(`Refusing to seed: ${url || "SUPABASE_URL"} is not a local Supabase.`);
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const ins = async (table, rows) => ok(await db.from(table).insert(rows, { defaultToNull: false }));

const MAIN = "Northgate cold store (demo)";
const SOURCE = "Riverside depot extension (demo)";

// ---------- Avatars: flat illustrated faces, no photos ----------
const pick = (h, i, list) => list[h[i] % list.length];
function face(email) {
  const h = createHash("sha256").update(email).digest();
  const bg = pick(h, 0, ["#F4C7A1", "#B9D8F0", "#C8E6C9", "#E1C9F0", "#FFE08A", "#F7B7C4", "#B2DFDB"]);
  const skin = pick(h, 1, ["#F2D3B3", "#E5B48F", "#C68A62", "#8D5A3B", "#5C3A26"]);
  const hair = pick(h, 2, ["#2B1D14", "#5A3825", "#A0522D", "#D9B26F", "#1C1C1C", "#8C8C8C"]);
  const shirt = pick(h, 3, ["#2F5D8A", "#3C7A5A", "#8A3C5D", "#E07A3C", "#4A4A6A", "#2E8B8B"]);
  const style = h[4] % 4;
  const glasses = h[5] % 3 === 0;
  const hairBack = style === 1 ? `<path d="M17 30 Q16 12 32 11 Q48 12 47 30 L48 46 L16 46 Z" fill="${hair}"/>` : "";
  const hairTop = [
    `<path d="M18 27 Q18 12 32 12 Q46 12 46 27 Q40 18 32 19 Q24 18 18 27 Z" fill="${hair}"/>`,
    `<path d="M18 28 Q18 12 32 12 Q46 12 46 28 Q38 17 26 20 Q21 22 18 28 Z" fill="${hair}"/>`,
    `<circle cx="32" cy="9" r="6" fill="${hair}"/><path d="M18 27 Q18 13 32 13 Q46 13 46 27 Q40 19 32 19 Q24 19 18 27 Z" fill="${hair}"/>`,
    [20, 26, 32, 38, 44].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 14 : 17}" r="6" fill="${hair}"/>`).join(""),
  ][style];
  const specs = glasses ? `<g fill="none" stroke="#2B2B2B" stroke-width="1.4"><circle cx="27" cy="30" r="3.6"/><circle cx="37" cy="30" r="3.6"/><path d="M30.6 30 H33.4"/></g>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Illustrated avatar">
<circle cx="32" cy="32" r="32" fill="${bg}"/>
${hairBack}
<path d="M12 64 Q12 46 32 46 Q52 46 52 64 Z" fill="${shirt}"/>
<rect x="28" y="38" width="8" height="10" rx="3" fill="${skin}"/>
<circle cx="32" cy="28" r="14" fill="${skin}"/>
${hairTop}
<circle cx="27" cy="30" r="1.6" fill="#2B2B2B"/><circle cx="37" cy="30" r="1.6" fill="#2B2B2B"/>
${specs}
<path d="M27 35 Q32 39 37 35" fill="none" stroke="#2B2B2B" stroke-width="1.6" stroke-linecap="round"/>
</svg>
`;
}
mkdirSync("public/avatars", { recursive: true });
for (const p of people) writeFileSync(`public/avatars/${p.email.split("@")[0]}.svg`, face(p.email));

// ---------- People ----------
const { users } = ok(await db.auth.admin.listUsers({ perPage: 1000 }));
const uid = {};
for (const p of people) {
  uid[p.email] = users.find((u) => u.email === p.email)?.id ?? ok(await db.auth.admin.createUser({ email: p.email, email_confirm: true })).user.id;
  ok(await db.from("profiles").upsert({ id: uid[p.email], display_name: p.name, email: p.email }));
}
const P = Object.fromEntries(people.map((p) => [p.email.split(/[.@]/)[0], { id: uid[p.email], name: p.name, email: p.email }]));
const robin = P.demo;

let ws = ok(await db.from("workspace_members").select("workspace_id").eq("user_id", robin.id).limit(1))[0]?.workspace_id;
if (!ws) {
  ws = ok(await db.from("workspaces").insert({ name: "Demo workspace" }).select("id").single()).id;
  await ins("workspace_members", { workspace_id: ws, user_id: robin.id, kind: "staff", role: "admin" });
}
for (const p of people) ok(await db.from("workspace_members").upsert({ workspace_id: ws, user_id: uid[p.email], kind: p.kind, role: p.email === robin.email ? "admin" : "member" }, { onConflict: "workspace_id,user_id", ignoreDuplicates: true }));

// ---------- Start clean ----------
const old = ok(await db.from("projects").select("id").eq("workspace_id", ws).in("name", [MAIN, SOURCE])).map((r) => r.id);
if (old.length) {
  ok(await db.from("library_documents").delete().in("source_project_id", old));
  ok(await db.from("projects").delete().in("id", old));
}

// ---------- Time helpers (relative to today, so the demo stays current) ----------
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ago = (hours) => new Date(Date.now() - hours * 36e5).toISOString();
const monday = (weeksBack) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7 * weeksBack); return d.toISOString().slice(0, 10); };
const minus = (d, n) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);

// ---------- Projects ----------
const src = randomUUID(), pid = randomUUID();
await ins("projects", [
  { id: src, workspace_id: ws, name: SOURCE, email_slug: "demo-riverside", created_by: robin.id, archived_at: ago(24 * 200) },
  { id: pid, workspace_id: ws, name: MAIN, email_slug: "demo-northgate", created_by: robin.id },
]);
await ins("project_members", people.filter((p) => p.email !== robin.email).map((p) => ({ project_id: pid, user_id: uid[p.email], role: p.role })));
await ins("invitations", { project_id: pid, email: "hana.hvac@example.test", role: "contributor", invited_by: robin.id });

// ---------- Plan: groups, tasks, milestones, dependencies ----------
const ph = {};
const phase = async (key, name, position, parent) => { ph[key] = randomUUID(); await ins("phases", { id: ph[key], project_id: pid, name, position, parent_id: parent ? ph[parent] : null }); };
await phase("design", "Design & permits", 1);
await phase("structure", "Structure", 2);
await phase("found", "Foundations", 1, "structure");
await phase("steel", "Steel frame", 2, "structure");
await phase("envelope", "Envelope", 3);
await phase("mep", "Refrigeration & MEP", 4);
await phase("refr", "Refrigeration", 1, "mep");
await phase("elec", "Electrical & ventilation", 2, "mep");
await phase("hand", "Commissioning & handover", 5);

const T = {};
let pos = 0;
const task = (key, phaseKey, title, owner, start, due, status, extra = {}) => {
  T[key] = randomUUID();
  return { id: T[key], project_id: pid, phase_id: phaseKey ? ph[phaseKey] : null, title, owner_id: owner?.id ?? null, start_date: day(start), due_date: day(due), status, priority: "normal", position: ++pos, ...extra };
};
const ms = (key, phaseKey, title, owner, at, status) => task(key, phaseKey, title, owner, at, at, status, { is_milestone: true, priority: "high" });
await ins("tasks", [
  task("concept", "design", "Concept design sign-off", robin, -70, -60, "done"),
  task("permitApp", "design", "Building permit application", P.lina, -65, -45, "done", { cost_code: "01-100" }),
  ms("permit", "design", "Permit granted", P.lina, -40, "done"),
  task("calcs", "design", "Structural calculations", P.bram, -55, -35, "done"),
  task("clear", "found", "Site clearance and setting out", P.sanne, -38, -30, "done", { site: "Plot 7" }),
  task("piles", "found", "Pile foundations", P.fay, -30, -14, "done", { site: "Plot 7", cost_code: "02-210" }),
  task("slab", "found", "Ground slab with underfloor heating", P.fay, -16, 3, "in_progress", { priority: "high", site: "Hall A", cost_code: "02-230", details: "Underfloor heating keeps the ground below the freezer hall from freezing and lifting the slab. It must run before the first pull-down." }),
  task("frame", "steel", "Steel frame erection", P.bram, -4, 12, "in_progress", { priority: "high", site: "Hall A", cost_code: "03-300" }),
  ms("topped", "steel", "Frame topped out", P.bram, 12, "todo"),
  task("walls", "envelope", "Insulated wall panels, Hall A", P.kit, 10, 28, "todo", { priority: "high", site: "Hall A", cost_code: "04-410" }),
  task("roof", "envelope", "Roof panels and waterproofing", P.ivy, 14, 30, "todo", { cost_code: "04-420" }),
  task("doors", "envelope", "Rapid-roll doors and dock levellers", P.ivy, 24, 34, "blocked", { priority: "high", details: "Blocked: the door supplier quotes 10 weeks lead time." }),
  ms("tight", "envelope", "Building weathertight", robin, 35, "todo"),
  task("select", "refr", "Choose refrigeration plant (CO2 or ammonia)", P.theo, -20, -5, "done"),
  task("pack", "refr", "Refrigeration plant delivery", P.theo, -10, 20, "blocked", { priority: "high", cost_code: "05-500", details: "Frostline moved the ex-works date of the compressor pack by two weeks." }),
  task("evap", "refr", "Install evaporators and pipework", P.kit, 36, 55, "todo", { site: "Hall A" }),
  task("charge", "refr", "Pressure test and charge with CO2", P.theo, 56, 62, "todo", { site: "Plant room" }),
  task("grid", "elec", "Grid connection request", P.oscar, -30, 15, "in_progress", { priority: "high" }),
  task("switch", "elec", "Main switchboard and cabling", P.oscar, 20, 45, "todo", { site: "Plant room", cost_code: "06-600" }),
  task("ducts", "elec", "Plant room ventilation ductwork", P.dirk, 30, 44, "todo", { site: "Plant room" }),
  task("pulldown", "hand", "Temperature pull-down test to −25 °C", P.theo, 63, 70, "todo", { priority: "high" }),
  task("asbuilt", "hand", "As-built drawings and O&M manuals", P.lina, 50, 75, "todo"),
  task("training", "hand", "Client staff training", P.sanne, 72, 76, "todo", { priority: "low" }),
  ms("handover", "hand", "Handover to client", robin, 80, "todo"),
]);
// Subtasks (one level deep) and a checklist.
const sub = (key, parent, title, owner, start, due, status) => ({ ...task(key, "steel", title, owner, start, due, status), parent_id: T[parent] });
await ins("tasks", [
  sub("cols", "frame", "Columns, grid A–D", P.bram, -4, 2, "done"),
  sub("trusses", "frame", "Roof trusses", P.bram, 3, 8, "in_progress"),
  sub("bracing", "frame", "Bracing and purlins", P.bram, 8, 12, "todo"),
]);
await ins("task_checklist", ["Panel shop drawings approved", "Fixing brackets on site", "Cherry picker booked", "Joint sealant in stock (−30 °C grade)"].map((text, i) => ({ task_id: T.walls, text, done: i < 2, position: i })));

const dep = (a, b, kind = "FS", lag_days = 0) => ({ predecessor_id: T[a], successor_id: T[b], kind, lag_days });
await ins("task_dependencies", [
  dep("concept", "permitApp"), dep("permitApp", "permit"), dep("calcs", "piles"), dep("permit", "clear"), dep("clear", "piles"),
  dep("piles", "slab"), dep("slab", "frame"), dep("frame", "topped"), dep("topped", "walls"), dep("walls", "roof", "SS", 4),
  dep("walls", "doors"), dep("roof", "tight"), dep("doors", "tight"), dep("select", "pack"), dep("pack", "evap"),
  dep("tight", "evap"), dep("evap", "charge"), dep("grid", "switch"), dep("switch", "charge"), dep("charge", "pulldown"),
  dep("ducts", "pulldown"), dep("pulldown", "handover"), dep("asbuilt", "handover"), dep("training", "handover"),
]);
// A contract baseline from before the slips, so the Plan shows the drift.
const base = randomUUID();
await ins("baselines", { id: base, project_id: pid, name: "Contract baseline", created_at: ago(24 * 75) });
const slip = { [T.pack]: 14, [T.doors]: 10, [T.frame]: 5, [T.slab]: 4, [T.grid]: 21 };
const planned = ok(await db.from("tasks").select("id, start_date, due_date").eq("project_id", pid));
await ins("baseline_tasks", planned.map((t) => ({ baseline_id: base, task_id: t.id, start_date: minus(t.start_date, slip[t.id] ?? 0), due_date: minus(t.due_date, slip[t.id] ?? 0) })));

// ---------- Chatrooms, threads, emails and the agent ----------
const general = ok(await db.from("chatrooms").select("id").eq("project_id", pid).eq("is_general", true).single()).id;
const room = {};
for (const [k, name, emoji] of [["site", "Site", "🏗️"], ["refr", "Refrigeration", "❄️"], ["design", "Design & permits", "📐"]]) {
  room[k] = randomUUID();
  await ins("chatrooms", { id: room[k], project_id: pid, name, emoji, created_by: robin.id });
}
let n = 0;
const msg = async ({ who, body, h, roomKey, thread, replyTo, subject = "", email }) => {
  const id = randomUUID();
  const from = email ?? { name: who.name, address: who.email };
  await ins("messages", {
    id, project_id: pid, source: email ? "email" : "app", external_id: `showcase-${++n}`, from_name: from.name, from_address: from.address,
    to_addresses: email ? ["demo-northgate@plenum.example.test"] : [], subject, body_text: body, sent_at: ago(h), received_at: ago(h),
    chatroom_id: roomKey ? room[roomKey] : general, thread_id: thread ?? null, reply_to: replyTo ?? null,
  });
  return id;
};
const AGENT = { name: "Plenum agent", email: "agent@plenum.app" };
const agent = (to, body, h, thread, roomKey) => msg({ who: AGENT, body, h, roomKey, thread, replyTo: to });
const startThread = async (rootId, roomKey, title, by, doneHoursAgo) => {
  const id = randomUUID();
  await ins("threads", { id, project_id: pid, chatroom_id: roomKey ? room[roomKey] : general, title, root_message_id: rootId, created_by: by.id, done_at: doneHoursAgo ? ago(doneHoursAgo) : null, done_by: doneHoursAgo ? by.id : null });
  ok(await db.from("messages").update({ thread_id: id }).eq("id", rootId));
  return id;
};
const react = (message_id, emoji, who) => ({ message_id, project_id: pid, emoji, user_id: who?.id ?? null, agent: !who });
const POLLY = { name: "Polly Pantry (Polar Pantry Foods, fictional)", address: "polly.pantry@polarpantry.example.test" };
const FRIDA = { name: "Frida Frost (Frostline Refrigeration, fictional)", address: "frida.frost@frostline.example.test" };

// General
const welcome = await msg({ who: robin, h: 24 * 21, body: "Morning all, welcome to Northgate. The plan is under Tasks and the risk register is filling up. If you can't find something, tag @CobIA and ask." });
const ledMail = await msg({ h: 24 * 30, subject: "Lighting in the freezer hall", email: POLLY, body: "Robin, we would like LED high-bay lighting with motion sensors in the freezer hall instead of the specified fittings. Happy to cover the extra cost." });
const pour = await msg({ who: P.sanne, h: 24 * 4, body: "Slab pour for bay 3 went well. Cubes are taken, results on Friday." });
const coffee = await msg({ who: P.sanne, h: 24 * 3, body: "Also: the coffee machine in the site cabin is broken again 😩" });
const polly = await msg({ h: 50, subject: "Extra dock leveller", email: POLLY, body: "Hi Robin,\n\nOur new distribution contract starts in March and we will need a fourth dock leveller on the east side. Can you price this and tell us what it does to the handover date?\n\nThanks, Polly" });
await msg({ who: P.lina, h: 30, body: "Last week's status report is out. The grid connection date is still the big unknown." });
const gridMail = await msg({ h: 26, subject: "Connection request NG-2231: planning", email: { name: "Connections desk, GridCo (fictional)", address: "connections@gridco.example.test" }, body: "Dear Mr Outlet,\n\nThank you for your connection request NG-2231. Due to high demand we plan the connection works in week 6 of 2027 at the earliest. We will confirm a firm date four weeks before the works.\n\nKind regards,\nConnections desk" });
await ins("message_pins", { message_id: welcome, project_id: pid, pinned_by: robin.id });
await ins("message_reactions", [react(welcome, "👍", P.sanne), react(welcome, "👍", P.theo), react(welcome, "❤️", P.lina), react(pour, "🎉", P.bram), react(pour, "🎉", robin), react(coffee, "😄", P.oscar)]);

// Site
const crane = await msg({ who: P.bram, h: 24 * 6, roomKey: "site", body: "Crane plan for the steel frame: 60 t mobile crane on the north side, two weeks. Fay, can the slab edge take the outrigger loads?" });
const craneT = await startThread(crane, "site", "Crane plan for steel erection", P.bram, 24 * 4);
await msg({ who: P.fay, h: 24 * 6 - 2, thread: craneT, body: "Bays 1 and 2 yes. Bay 3 is curing until Thursday, so put the outriggers on the gravel strip instead." });
const outriggers = await msg({ who: P.bram, h: 24 * 6 - 3, thread: craneT, body: "Okay: outriggers on the gravel strip with 2 m mats. Lift plan updated." });
await msg({ who: P.sanne, h: 24 * 5, thread: craneT, body: "I'll brief the gatekeeper. Crane arrivals only in the 07:00 window." });
const wind = await msg({ who: P.bram, h: 20, roomKey: "site", body: "Wind forecast is 14 m/s on Tuesday afternoon. We stop lifting above 12." });
const windT = await startThread(wind, "site", "Wind stop on Tuesday", P.bram);
await msg({ who: P.sanne, h: 19, thread: windT, body: "Fine. I'll move the toolbox talk to Tuesday 13:00." });
const askTruss = await msg({ who: robin, h: 18, thread: windT, body: "@CobIA can the roof trusses move one day without hurting the milestone?" });
const trussReply = await agent(askTruss, "Yes. 'Roof trusses' can move one day: 'Bracing and purlins' still finishes before 'Frame topped out', which keeps its date. I've put the change below. It only happens when a project manager clicks Accept.", 17.98, windT);
await ins("message_reactions", react(trussReply, "👍", robin));
await msg({ who: P.sanne, h: 6, roomKey: "site", body: "Daily log is in. 14 people on site, frame bays 1 to 3 standing." });

// Refrigeration
const choose = await msg({ who: P.theo, h: 24 * 17, roomKey: "refr", body: "Decision needed: CO2 transcritical or ammonia with glycol? CO2 is simpler to permit, ammonia is a bit cheaper to run." });
const chooseT = await startThread(choose, "refr", "CO2 or ammonia?", P.theo, 24 * 16);
await msg({ who: P.lina, h: 24 * 17 - 1, thread: chooseT, body: "Ammonia needs an external safety report for the permit. That adds 6 to 8 weeks." });
const goCo2 = await msg({ who: robin, h: 24 * 16, thread: chooseT, body: "Then CO2. Let's record it as a decision." });
const fr1 = await msg({ h: 70, roomKey: "refr", subject: "Delivery date CO2 refrigeration pack", email: FRIDA, body: "Dear Theo,\n\nThe compressor pack failed one point of our factory test and is being reworked. The new ex-works date is 18 December, two weeks later than agreed.\n\nWe can partly make up for it by shipping the evaporators early, in week 51.\n\nBest regards,\nFrida Frost" });
await msg({ h: 60, roomKey: "refr", subject: "Re: Delivery date CO2 refrigeration pack", email: { name: P.theo.name, address: P.theo.email }, body: "Thanks Frida. Please ship the evaporators early in week 51 and confirm the new pack date in writing." });
const fr3 = await msg({ h: 48, roomKey: "refr", subject: "Re: Delivery date CO2 refrigeration pack", email: FRIDA, body: "Confirmed: evaporators ship in week 51, the compressor pack ex-works 18 December. Revised delivery schedule rev C follows by post." });
const askBlock = await msg({ who: P.theo, h: 10, roomKey: "refr", body: "@CobIA what is blocking the refrigeration work right now?" });
await agent(askBlock, "Two things:\n1. 'Refrigeration plant delivery' is blocked. Frostline moved the compressor pack to 18 December (Frida Frost's email, 3 days ago).\n2. 'Install evaporators and pipework' waits for 'Building weathertight', due in 5 weeks.\nThe evaporators arrive early, so receiving them can be planned now. I also suggest a link so the pressure test cannot start before the pack is in. Both are below for a project manager to accept.", 9.98, null, "refr");

// Design & permits
const permitMail = await msg({ h: 24 * 40, roomKey: "design", subject: "Building permit granted: Northgate cold store", email: { name: "Permit desk, Town of Exampleton (fictional)", address: "permits@exampleton.example.test" }, body: "Dear Ms Ledger,\n\nThe building permit for the cold store at Plot 7 is granted. Conditions: the condenser units may not exceed 45 dB(A) at the nearest house between 19:00 and 07:00, and a noise report is needed before commissioning.\n\nPermit desk" });
const askNoise = await msg({ who: P.lina, h: 24 * 39, roomKey: "design", body: "@CobIA what does the permit say about noise?" });
await agent(askNoise, "The permit (Permit desk email of 40 days ago) limits the condenser units to 45 dB(A) at the nearest house between 19:00 and 07:00, and asks for a noise report before commissioning. There is no task for that report yet, so I've proposed one.", 24 * 39 - 0.02, null, "design");
const ducts = await msg({ h: 28, roomKey: "design", subject: "Ductwork drawings rev B", email: { name: P.dirk.name, address: P.dirk.email }, body: "Hello, ductwork drawings rev B for the plant room are on the shared drive. Rev B moves the exhaust 600 mm east to clear the switchboard. Please confirm we can build from rev B before we order the ducts." });

// ---------- What CobIA proposed (always waiting for a person's click) ----------
const noiseTask = randomUUID();
await ins("tasks", { id: noiseTask, project_id: pid, phase_id: ph.hand, title: "Noise report for condenser units", owner_id: P.theo.id, start_date: day(40), due_date: day(55), status: "todo", position: ++pos, source_message_id: askNoise });
await ins("agent_actions", [
  { project_id: pid, message_id: askNoise, kind: "create_task", title: "Noise report for condenser units", details: "Measure and report condenser noise at the nearest house (limit 45 dB(A), 19:00–07:00).", start_date: day(40), due_date: day(55), reason: "The permit asks for a noise report before commissioning.", status: "accepted", resolved_by: robin.id, resolved_by_name: robin.name, resolved_at: ago(24 * 38), created_task_id: noiseTask },
  { project_id: pid, message_id: askTruss, kind: "update_task", task_id: T.trusses, title: "Roof trusses", start_date: day(4), due_date: day(9), prev_start_date: day(3), prev_due_date: day(8), reason: "No lifting on Tuesday because of wind; one day of float is available." },
  { project_id: pid, message_id: askBlock, kind: "create_task", title: "Receive and store evaporators (week 51)", details: "Frostline ships the evaporators early. Store them dry and frost-free in Hall B.", start_date: day(18), due_date: day(20), reason: "Frida Frost confirmed the evaporators ship in week 51." },
  { project_id: pid, message_id: askBlock, kind: "add_dependency", task_id: T.charge, predecessor_id: T.pack, title: "Refrigeration plant delivery → Pressure test and charge with CO2", details: "Finish-to-start: \"Refrigeration plant delivery\" must finish before \"Pressure test and charge with CO2\" can start.", reason: "The CO2 charge needs the compressor pack on site." },
]);

// ---------- Suggestions from messages (inbox: approve or dismiss) ----------
const sug = (message_id, kind, title, reason, extra = {}) => ({ project_id: pid, message_id, kind, title, reason, status: "pending", ...extra });
const decided = (who, h, status = "accepted") => ({ status, resolved_by: who.id, resolved_at: ago(h) });
await ins("suggestions", [
  sug(gridMail, "risk", "Grid connection may come after commissioning", "GridCo plans the works in week 6 of 2027 at the earliest; the pull-down test is planned before that.", { risk_kind: "risk", likelihood: 3, severity: 5, details: "Without a grid connection the refrigeration cannot be commissioned. Ask about a temporary generator." }),
  sug(polly, "change_request", "Fourth dock leveller on the east side", "Polly Pantry asks for an extra leveller for a contract that starts in March.", { details: "Price it and check the effect on the handover date." }),
  sug(ducts, "decision", "Build the plant room ducts from rev B", "Dirk Ducting asks to confirm rev B before ordering.", { details: "Rev B moves the exhaust 600 mm east to clear the switchboard." }),
  sug(fr3, "task", "Plan delivery of the evaporators in week 51", "Frostline offers to ship the evaporators early.", { details: "Book unloading and dry storage." }),
  sug(fr1, "risk", "Refrigeration pack arrives two weeks late", "Frostline moved the ex-works date to 18 December.", { risk_kind: "risk", likelihood: 4, severity: 4, ...decided(robin, 65) }),
  sug(choose, "decision", "Use a CO2 transcritical refrigeration plant", "The team agreed in the thread; ammonia would add 6 to 8 weeks of permits.", decided(robin, 24 * 16)),
  sug(coffee, "task", "Repair the site cabin coffee machine", "Sanne says the coffee machine is broken.", decided(robin, 24 * 3 - 1, "dismissed")),
]);

// ---------- Risks and issues ----------
const R = {};
const risk = (key, kind, title, owner, likelihood, severity, extra = {}) => { R[key] = randomUUID(); return { id: R[key], project_id: pid, kind, title, owner_id: owner.id, likelihood, severity, status: "open", remediation: "none", created_by: robin.id, ...extra }; };
await ins("risks", [
  risk("pack", "risk", "Refrigeration pack arrives two weeks late", P.theo, 4, 4, { source_message_id: fr1, linked_task_id: T.pack, due_date: day(14), remediation: "in_remediation", details: "Frostline's new ex-works date is 18 December." }),
  risk("heave", "risk", "Frost heave under the slab if the floor heating fails", P.fay, 2, 5, { linked_task_id: T.slab, due_date: day(30), remediation: "in_remediation", details: "A freezer hall at −25 °C freezes the ground within one winter if the underfloor heating stops." }),
  risk("wind", "risk", "Strong wind stops crane lifts", P.bram, 3, 3, { source_message_id: wind, linked_task_id: T.frame }),
  risk("panels", "risk", "Panel supplier short of capacity in January", P.kit, 2, 4, { linked_task_id: T.walls, due_date: day(10) }),
  risk("noise", "risk", "Condensers exceed the night noise limit", P.theo, 2, 3, { source_message_id: permitMail, due_date: day(45) }),
  risk("doors", "issue", "Dock door supplier lead time is 10 weeks", P.ivy, 5, 3, { linked_task_id: T.doors, remediation: "in_remediation", due_date: day(7) }),
  risk("grid", "issue", "Grid connection date not confirmed", P.oscar, 4, 4, { source_message_id: gridMail, linked_task_id: T.grid, due_date: day(5) }),
  risk("cure", "issue", "Slab bay 3 cures slowly in cold weather", P.fay, 4, 2, { source_message_id: pour, status: "closed", remediation: "remediated" }),
]);
await ins("risk_plan_steps", [
  { risk_id: R.heave, project_id: pid, title: "Fit temperature sensors in the slab", start_date: day(1), due_date: day(3), owner_id: P.fay.id, origin: "ai", status: "proposed", reason: "Lesson from Riverside: frost was found late because nothing measured it." },
  { risk_id: R.heave, project_id: pid, title: "Alarm on underfloor heating to the building management system", start_date: day(20), due_date: day(30), owner_id: P.oscar.id, origin: "ai", status: "accepted", reason: "A failed heater must page someone within the hour.", resolved_by: robin.id },
  { risk_id: R.heave, project_id: pid, title: "Weekly slab temperature check in the first winter", start_date: day(70), due_date: day(160), owner_id: P.sanne.id, origin: "manual", status: "accepted", created_by: robin.id },
  { risk_id: R.pack, project_id: pid, title: "Install evaporators before the pack arrives", start_date: day(36), due_date: day(45), owner_id: P.kit.id, origin: "ai", status: "proposed", gap_note: "Needs the building weathertight first." },
]);

// ---------- Decisions and change requests ----------
await ins("decisions", [
  { project_id: pid, title: "Use a CO2 transcritical refrigeration plant", details: "Ammonia would need an external safety report and add 6 to 8 weeks.", source_message_id: goCo2, created_by: robin.id, created_at: ago(24 * 16) },
  { project_id: pid, title: "Crane outriggers on the gravel strip, not the slab edge", details: "2 m mats; bay 3 was still curing.", source_message_id: outriggers, created_by: P.bram.id, created_at: ago(24 * 6) },
  { project_id: pid, title: "No crane lifts above 12 m/s wind", source_message_id: wind, created_by: robin.id, created_at: ago(19) },
]);
await ins("change_requests", [
  { project_id: pid, title: "LED high-bay lighting with motion sensors in the freezer hall", details: "Client pays the extra cost.", status: "approved", source_message_id: ledMail, created_by: robin.id, created_at: ago(24 * 29) },
  { project_id: pid, title: "Move the plant room exhaust 600 mm east", details: "Clears the main switchboard.", status: "proposed", source_message_id: ducts, created_by: P.oscar.id, created_at: ago(20) },
]);

// ---------- Library and inherited lessons ----------
for (const path of ["Drawings", "Drawings/Structural", "Drawings/Refrigeration", "Contracts", "Permits", "Reports"]) await ins("library_folders", { project_id: pid, path, created_by: robin.id });
const doc = (folder_path, title, body_text, by) => ({ workspace_id: ws, project_id: pid, folder: "project", folder_path, title, body_text, created_by: by.id });
await ins("library_documents", [
  doc("Drawings", "Ground floor plan rev D", "Freezer hall 3,200 m² at −25 °C, chill zone 600 m² at +2 °C, four loading docks on the north side, plant room on the west gable.", P.lina),
  doc("Drawings/Structural", "Steel frame general arrangement rev C", "Portal frames at 7.2 m centres, 12 m eaves height, bracing in bays 1 and 9. Columns on pile caps per the structural calculations.", P.bram),
  doc("Drawings/Refrigeration", "Refrigeration P&ID rev B", "CO2 transcritical pack with two compressor racks, six ceiling evaporators in the freezer hall, gas cooler on the roof of the plant room.", P.theo),
  doc("Contracts", "Main contract summary", "Design and build contract with Polar Pantry Foods (fictional). Handover in about 80 days; delay damages apply per week after handover.", robin),
  doc("Permits", "Building permit conditions", "Night noise limit 45 dB(A) at the nearest house. Noise report needed before commissioning. Working hours 07:00–19:00 on weekdays.", P.lina),
  doc("Reports", "Soil investigation summary", "Sandy clay over sand at 9 m. Piles to 14 m. Ground water at 1.8 m below surface; frost protection under the freezer floor is needed.", P.bram),
]);
const lesson = (title, body_text, by) => ({ workspace_id: ws, project_id: null, folder: "lessons", folder_path: "", title, body_text, created_by: by.id, source_project_id: src });
await ins("library_documents", [
  lesson("Order the refrigeration plant before the frame goes up", "On Riverside the compressor pack took 22 weeks. Order it at design freeze, not after the building is weathertight.", P.theo),
  lesson("Run the floor heating before the first pull-down", "Riverside's slab lifted 8 mm in the first winter because the floor heating was switched on after the freezer was cold. Commission it first and log slab temperatures weekly.", P.fay),
  lesson("Book dock doors at contract award", "Rapid-roll doors and levellers had 10 to 12 weeks lead time. Ordering late held up weathertightness by three weeks.", P.ivy),
  lesson("Get the grid connection date in writing early", "The network operator gave Riverside a verbal date that slipped twice. Ask for a written date at permit stage and plan a temporary generator.", P.oscar),
]);

// ---------- Status reports, health updates, site logs ----------
await ins("status_reports", [
  { project_id: pid, week_start: monday(3), sent_at: ago(24 * 17), sent_by: robin.id, body_text: "Week summary\n\nDone: piles complete, permit conditions logged.\nNext: ground slab bays 1–3, crane plan for the steel frame.\nRisks: dock door lead time (issue).\nHealth: on track." },
  { project_id: pid, week_start: monday(2), sent_at: ago(24 * 10), sent_by: robin.id, body_text: "Week summary\n\nDone: slab bays 1 and 2 poured, refrigeration plant chosen (CO2).\nNext: steel frame starts, bay 3 pour.\nRisks: grid connection date still open.\nHealth: on track." },
  { project_id: pid, week_start: monday(1), sent_at: ago(24 * 3), sent_by: robin.id, body_text: "Week summary\n\nDone: bay 3 poured, columns grid A–D standing.\nNext: roof trusses, panel shop drawings.\nRisks: Frostline moved the refrigeration pack two weeks; GridCo says week 6 of 2027 at the earliest.\nHealth: at risk." },
]);
await ins("project_updates", [
  { project_id: pid, health: "on_track", note: "Foundations finished on time.", author_id: robin.id, created_at: ago(24 * 17) },
  { project_id: pid, health: "at_risk", note: "Refrigeration pack two weeks late; looking at installing the evaporators first.", author_id: robin.id, created_at: ago(24 * 3) },
  { project_id: pid, health: "at_risk", note: "Grid connection not before week 6. Asking GridCo for a firm date and pricing a temporary generator.", author_id: robin.id, created_at: ago(5) },
]);
await ins("site_logs", [
  { project_id: pid, site: "Plot 7", log_date: day(-2), weather: "Cloudy, 4 °C", headcount: 12, work_done: "Bay 3 slab curing under blankets. Column bases grid C prepared.", delays: "", submitted_by: P.sanne.id, submitted_at: ago(46) },
  { project_id: pid, site: "Plot 7", log_date: day(-1), weather: "Dry, 6 °C, light wind", headcount: 15, work_done: "Columns grid A–D erected and plumbed.", delays: "Crane 1 hour late at the gate.", submitted_by: P.sanne.id, submitted_at: ago(22) },
  { project_id: pid, site: "Plot 7", log_date: day(0), weather: "Sunny, 3 °C", headcount: 14, work_done: "First roof trusses on bays 1 to 3.", delays: "", submitted_by: P.sanne.id, submitted_at: ago(6) },
]);

// ---------- Timesheets (last week) ----------
const week = monday(1);
const entries = [];
for (const [who, t, hours] of [[P.sanne, "slab", 8], [P.bram, "frame", 7.5], [P.theo, "pack", 4], [P.oscar, "grid", 3]]) for (let d = 0; d < 5; d++) entries.push({ project_id: pid, task_id: T[t], user_id: who.id, work_date: minus(week, -d), hours });
await ins("timesheet_entries", entries);
await ins("timesheet_weeks", [
  { project_id: pid, user_id: P.sanne.id, week_start: week, status: "approved", submitted_at: ago(24 * 3), decided_by: robin.id, decided_at: ago(24 * 2) },
  { project_id: pid, user_id: P.bram.id, week_start: week, status: "submitted", submitted_at: ago(30) },
  { project_id: pid, user_id: P.theo.id, week_start: week, status: "sent_back", note: "Please split the hours between delivery and selection.", submitted_at: ago(50), decided_by: robin.id, decided_at: ago(40) },
]);

console.log(`Seeded "${MAIN}" with ${people.length} people. Sign in as ${robin.email} at http://localhost:3000/login`);
