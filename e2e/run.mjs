#!/usr/bin/env node
// Runs e2e/battery.json against a running Fold and prints the score by category and every failure.
//   node e2e/run.mjs [--url http://127.0.0.1:8815] [--only id,id] [--out results.json]
// POINT IT AT A SCRATCH LOG (CHAT_PHAROS_DIR): every turn is written to pharos, and test talk does not belong in the real one.
import fs from "node:fs";

const arg = (name, d = null) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const url = arg("url", "http://127.0.0.1:8815"), only = arg("only")?.split(","), out = arg("out");
const battery = JSON.parse(fs.readFileSync(new URL(arg("battery", "battery.json"), import.meta.url), "utf8"));
const post = async (path, body, ms = 90000) => (await fetch(`${url}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(ms) })).json();

const judge = (t, r) => {
  const text = String(r.text ?? "").toLowerCase(), why = [];
  if (r.error) why.push(`error: ${String(r.error).slice(0, 160)}`);
  if (t.any?.length && !t.any.some((x) => text.includes(x))) why.push(`wanted one of ${JSON.stringify(t.any)}`);
  for (const x of t.none ?? []) if (text.includes(x)) why.push(`must not say ${JSON.stringify(x)}`);
  if (t.handled !== undefined && !!r.handled !== t.handled) why.push(`handled ${r.handled}, wanted ${t.handled}`);
  if (t.type && r.kind !== t.type) why.push(`type ${r.kind}, wanted ${t.type}`);
  if (t.cite && !(r.cites ?? []).some((c) => String(c.label ?? "").includes(t.cite))) why.push(`no source named ${JSON.stringify(t.cite)}: ${JSON.stringify((r.cites ?? []).map((c) => c.label))}`);
  // a given is never anonymous: a source with a page says when it was read, under what licence, and what it said
  for (const c of r.cites ?? []) if (c.url && (!c.retrieved || !c.license)) why.push(`source ${c.label} lacks ${!c.retrieved ? "a time" : "a licence"}`);
  return why;
};

const rows = [];
for (const c of battery.conversations.filter((x) => !only || only.includes(x.id))) {
  await post("/api/new");
  for (const [i, t] of c.turns.entries()) {
    const t0 = Date.now(); let r;
    try { r = await post("/api/chat", { message: t.say }); } catch (e) { r = { error: String(e?.message ?? e) }; }
    const why = judge(t, r), limited = /rate|slow down/i.test(`${r.gap ?? ""} ${r.text ?? ""}`);   // regex-ok: a service's own refusal in a reply, not a reading of language
    rows.push({ conversation: c.id, category: t.group ?? c.category, turn: i + 1, say: t.say, text: r.text ?? null, kind: r.kind ?? null, gap: r.gap ?? null, handled: r.handled ?? null, ms: Date.now() - t0, pass: !why.length, why, limited });
    process.stdout.write(why.length ? "x" : ".");
  }
}
console.log("");
const by = {};
for (const r of rows) { by[r.category] ??= [0, 0]; by[r.category][0] += r.pass ? 1 : 0; by[r.category][1]++; }
for (const [k, [p, n]] of Object.entries(by)) console.log(`${k.padEnd(12)} ${p}/${n}`);
const passed = rows.filter((r) => r.pass).length, slow = [...rows].sort((a, b) => b.ms - a.ms).slice(0, 3);
console.log(`total        ${passed}/${rows.length}   (rate-limited replies: ${rows.filter((r) => r.limited).length}; slowest: ${slow.map((r) => `${(r.ms / 1000).toFixed(1)}s “${r.say}”`).join(", ")})`);
for (const r of rows.filter((x) => !x.pass)) console.log(`- [${r.conversation} ${r.turn}] “${r.say}” → ${r.kind}/${r.gap ?? "-"}: ${JSON.stringify(String(r.text ?? "").slice(0, 150))}  (${r.why.join("; ")})`);
if (out) fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), url, passed, total: rows.length, rows }, null, 1));
process.exit(passed === rows.length ? 0 : 1);
