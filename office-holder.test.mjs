// office-holder.test.mjs — "who is the president?": the gap has a shape, a giver fills it, WHICH country is meant is reasoned from the question and the thread (never assumed), and the answer carries its date, its source and its
// reasoning. The giver is a stub here (the shapes of Wikidata's answers, written by the test).
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { officeHolder } from "./office-holder.mjs";

process.env.CHAT_PHAROS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "office-holder-"));
// offices: Q1 is widely known (many editions), Q2 less, Q3 the generic title (no jurisdiction), Q4 has only a holder who starts after "today"
const OFFICES = [{ id: "Q1", label: "President of Freedonia", where: "Freedonia", links: 140 }, { id: "Q2", label: "President of Sylvania", where: "Sylvania", links: 60 }, { id: "Q3", label: "president", where: null, links: 19 }, { id: "Q4", label: "President of Atlantis", where: "Atlantis", links: 200 }];
const holders = [   // [office, person id, label, start]; Q1 carries noise: an older start; an undated holder is not given at all (the query asks for a start)
  ["Q1", "P10", "Ada Reed", "2025-01-20T00:00:00Z"], ["Q1", "P11", "Bo Old", "2018-10-01T00:00:00Z"], ["Q2", "P20", "Cy Lane", "2022-07-25T00:00:00Z"], ["Q4", "P40", "Future Holder", "2031-01-01T00:00:00Z"],
];
const calls = [];
const getJson = async (url) => {
  calls.push(url); const u = new URL(url), p = u.searchParams;
  if (p.get("action") === "wbsearchentities") { const need = p.get("search").toLowerCase().split(" ").filter((w) => w !== "of"); return { search: OFFICES.filter((o) => need.every((w) => o.label.toLowerCase().includes(w))).map(({ id, label }) => ({ id, label })) }; }
  if (p.get("action") === "wbgetentities") return { entities: Object.fromEntries(p.get("ids").split("|").map((id) => [id, { sitelinks: Object.fromEntries(Array.from({ length: OFFICES.find((o) => o.id === id)?.links ?? 0 }, (_, i) => [`l${i}wiki`, {}])) }])) };
  if (u.host === "query.wikidata.org") { const asked = p.get("query"); return { results: { bindings: holders.filter(([o]) => asked.includes(`wd:${o}`) && OFFICES.find((x) => x.id === o).where).map(([o, id, label, s]) => ({ office: { value: `http://www.wikidata.org/entity/${o}` }, person: { value: `http://www.wikidata.org/entity/${id}` }, personLabel: { value: label }, start: { value: s }, jurisdictionLabel: { value: OFFICES.find((x) => x.id === o).where } })) } }; }
  throw new Error(`unexpected ${url}`);
};
const NOW = new Date("2026-11-24T10:00:00Z");

test("no country named anywhere: none is picked; the offices that have a holder are listed with their holders, most widely known first, and the question is put back", async () => {
  const r = await officeHolder("president", { getJson, now: NOW });
  assert.equal(r.ok, true); assert.equal(r.basis, "none"); assert.equal(r.asks, "which office"); assert.equal(r.holder, undefined, "no one is named as THE holder");
  assert.equal(r.text, "That depends on the country. The President of Freedonia is Ada Reed (since January 20, 2025); the President of Sylvania is Cy Lane (since July 25, 2022). Which one did you mean?", "Atlantis starts in 2031 (not yet) and the bare title has no jurisdiction");
  assert.deepEqual(r.candidates.map((c) => c.label), ["President of Freedonia", "President of Sylvania"]); assert.equal(r.introduce, undefined, "nothing is added to the thread as the answer");
  assert.deepEqual(r.cites.map((c) => c.id), ["P10", "P20"]);
  const rows = (r.trail ?? []); assert.match(rows.find((x) => x.rung === "country named in the question").verdict, /does not say which country/); assert.match(rows.find((x) => x.rung === "country named in the thread").where, /nothing has been said/);
  assert.match(rows.find((x) => x.rung === "chose").verdict, /none is taken as the one/);
  const sp = decodeURIComponent(calls.find((u) => u.includes("query.wikidata.org")).split("?")[1].replace(/\+/g, " ")); assert.ok(sp.includes("wdt:P1001") && sp.includes("pq:P580") && sp.includes("FILTER NOT EXISTS"), "an office applies to a jurisdiction, has a start, and no end");
});

test("only one office has a holder: nothing is chosen among alternatives, so it answers plainly", async () => {
  const one = async (url) => { const r = await getJson(url); if (new URL(url).host === "query.wikidata.org") r.results.bindings = r.results.bindings.filter((b) => b.office.value.endsWith("Q1")); return r; };
  const r = await officeHolder("president", { getJson: one, now: NOW }); assert.equal(r.basis, "only"); assert.equal(r.text, "Ada Reed has been the President of Freedonia since January 20, 2025."); assert.match(r.trail.find((x) => x.rung === "chose").verdict, /only office that fits/);
});

test("the question names a place: that office answers, however widely known the others are; a place with no such office is said, not answered for another place", async () => {
  const r = await officeHolder("president", { getJson, now: NOW, places: ["Sylvania"] });
  assert.equal(r.basis, "question"); assert.equal(r.text, "Cy Lane has been the President of Sylvania since July 25, 2022."); assert.equal(r.introduce.text, "Cy Lane is the President of Sylvania."); assert.equal(r.introduce.source, "Wikidata");
  assert.match(r.trail.find((x) => x.rung === "chose").verdict, /office of the place the question names/);
  const none = await officeHolder("president", { getJson, now: NOW, places: ["Narnia"] }); assert.equal(none.ok, false); assert.equal(none.gap, "no_such_office_there"); assert.match(none.text, /no office called “president” of narnia/);
});

test("a place the thread already holds that is the jurisdiction of one office is the evidence: it answers, and says why", async () => {
  const r = await officeHolder("president", { getJson, now: NOW, context: ["Mina", "Sylvania", "Monday"] });
  assert.equal(r.basis, "thread"); assert.equal(r.text, "Cy Lane has been the President of Sylvania since July 25, 2022. I took Sylvania because you mentioned it.");
  assert.match(r.trail.find((x) => x.rung === "country named in the thread").where, /Sylvania/); assert.match(r.trail.find((x) => x.rung === "chose").verdict, /which you mentioned/);
  const noise = officeHolder("president", { getJson, now: NOW, context: ["Mina", "Paris"] }); assert.equal((await noise).basis, "none", "a name that is no office's jurisdiction is no evidence");
});

test("the holder is the latest start no later than the clock the chat is given, the noise is said, and an office with none is a typed gap", async () => {
  const early = await officeHolder("president", { getJson, now: new Date("2020-01-01T00:00:00Z"), places: ["Freedonia"] }); assert.equal(early.holder.label, "Bo Old", "in 2020 the one who started in 2018 is the latest started");
  const now = await officeHolder("president", { getJson, now: NOW, places: ["Freedonia"] }); assert.equal(now.holder.label, "Ada Reed"); assert.ok(now.trail.some((x) => x.rung === "set aside" && x.where.includes("Bo Old") && x.where.includes("started 2018-10-01")));
  const none = await officeHolder("president", { getJson, now: new Date("2010-01-01T00:00:00Z") }); assert.equal(none.ok, false); assert.equal(none.gap, "no_current_holder");
  assert.equal((await officeHolder("", { getJson })).gap, "needs_argument");
  assert.equal((await officeHolder("zzz", { getJson: async (u) => (u.includes("wbsearchentities") ? { search: [] } : {}) })).gap, "no_such_office");
  await assert.rejects(() => officeHolder("president", { getJson: async () => { throw new Error("offline"); } }), /offline/, "a giver that cannot be reached throws to the door, which turns it into a typed gap");
});

// ── through the chat: the description gap is filled by the doors declared for it; without a giver the old typed gap stands ──
let make = null, why = null;
try { const { makeThread } = await import("./thread.mjs"); const know = { async person() { return null; }, async lookup() { return { primary: null }; } };
  make = (over = {}) => makeThread({ hl: "http://127.0.0.1:1", know, codeRouter: null, shelf: null, material: null, getJson, now: () => NOW, ...over }); await make(); } catch (e) { why = String(e?.message ?? e).slice(0, 80); }
const T = { skip: make ? false : `no reader here: ${why}` };
test("“Who is the president?” does not assume a country: it lists, asks, and the one-word answer settles it; a place in the question or the thread decides without asking", T, async () => {
  const th = await make(); const r = await th.turn("Who is the president?");
  assert.equal(r.handled, true, r.text); assert.match(r.text, /^That depends on the country\. The President of Freedonia is Ada Reed/); assert.match(r.text, /Which one did you mean\?$/); assert.equal(r.cites[0].label, "Wikidata");
  const trail = r.detail.rows.map((x) => x.rung); assert.deepEqual(trail.slice(0, 4), ["you asked", "in the thread", "the gap", "handed over"]); assert.match(r.detail.rows[2].verdict, /the doors declared to fill that shape are tried in turn: \/officeholder \(/, "the doors are those declared for the shape, listed from their own declarations");
  const settled = await th.turn("Sylvania."); assert.equal(settled.handled, true, settled.text); assert.match(settled.text, /^Cy Lane has been the President of Sylvania since July 25, 2022\./); assert.equal(settled.paired.rebuilt, "Who is the president of Sylvania?");
  const named = await (await make()).turn("Who is the president of Sylvania?"); assert.match(named.text, /^Cy Lane has been the President of Sylvania/);
  const t3 = await make(); await t3.say("Mina lives in Freedonia."); const ctx = await t3.turn("Who is the president?"); assert.match(ctx.text, /^Ada Reed has been the President of Freedonia since January 20, 2025\. I took Freedonia because you mentioned it\./);
  const t2 = await make(); await t2.say("Ben Carter, the president, signed the bill."); calls.length = 0; const told = await t2.turn("Who is the president?");
  assert.match(told.text, /Ben Carter/); assert.equal(calls.length, 0, "told in the thread: no giver is asked");
  const off = await make({ know: null }); const gap = await off.turn("Who is the president?"); assert.equal(gap.handled, false); assert.equal(gap.gap, "unknown_description"); assert.match(gap.text, /changes over time, and I have no source for it/, "with no giver the honest typed gap stands");
});
test("the thread names no door for this: the gap's shape picks them, and the thread's source says so", () => {
  const src = fs.readFileSync(new URL("./thread.mjs", import.meta.url), "utf8"); assert.ok(!src.split("\n").some((l) => !l.trim().startsWith("//") && l.includes("callDoor(\"officeholder\"")), "no call names the door");
  assert.ok(src.includes('doors.fillers("unknown_description")'), "the doors are asked for by the shape of the gap");
});
