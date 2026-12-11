// The compare page: arms (a model and a way of keeping context), one conversation, and the difference between their folded belief structures (chat/compare.mjs, chat/holograph.mjs). It decides nothing and measures nothing: it draws what
// the engine sent. Everything a model said is put on the page as TEXT, never as markup.
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const add = (parent, ...kids) => { parent.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false)); return parent; };
const KEY = "fold:compare:arms";

// THE LONG CONVERSATION: facts told, then questions the arms can answer from them, a retraction, a change of fact, kin, an unknown, a counterfactual, a plain request, and a summary at the end.
const SCRIPT = [
  "Hi! I'm going to tell you about some friends, and then we'll just talk.",
  "Ana is taller than Ben. Ben is taller than Cy. Cy is taller than Dee.",
  "Who is the shortest?",
  "Is Ben taller than Dee, and is Cy taller than Ana?",
  "Mina is Ana's sister, and Ana is Ben's mother.",
  "What is Mina to Ben?",
  "Mina lives in Rome.",
  "Where does Mina live, and what is one thing she could go and see there?",
  "Actually, Mina moved. She lives in Lisbon now.",
  "Where does Mina live?",
  "Is everything I have told you consistent?",
  "How tall is Ana in centimetres?",
  "If Dee were taller than Ben but still shorter than Ana, who would be second tallest?",
  "What do you think about lighthouses?",
  "In three short lines, tell me what you know about my friends.",
];

let session = null, turns = [], summary = null, busy = false;

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* not json */ }
  if (!r.ok) throw new Error(j?.error ?? `${r.status} ${r.statusText}`);
  return j;
}
const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;
const clip = (t, n) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t));
const labelOf = (i) => session?.labels?.[i] ?? `Arm ${i + 1}`;
const nonzero = (counts) => Object.entries(counts ?? {}).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(", ") || "nothing";

function save() { try { localStorage.setItem(KEY, JSON.stringify({ session, turns: turns.map((t) => ({ ...t, arms: t.arms.map(({ prompted, ...rest }) => rest) })) })); } catch { /* this visit only */ } }
function problem(text) { $("warn").replaceChildren(...(text ? [el("p", "cmp-err", text)] : [])); }
function drawArms() {
  $("arms").replaceChildren(...(session?.labels ?? []).map((l, i) => { const x = el("span", `chip${i === 0 ? " good" : ""}`, `${i === 0 ? "reference · " : ""}${l}${session.remote?.[i] ? " · remote" : ""}`); x.title = i === 0 ? "the other arms are compared against this one" : "compared against the first arm"; return x; }));
  const r = (session?.remote ?? []).some(Boolean); $("warn").replaceChildren(...(r ? [el("p", "cmp-warn", "A model in this conversation runs on another computer: every message leaves this computer.")] : []));
}
async function start() {
  try { session = await api("/api/compare/new", {}); } catch (e) { problem(`Could not start: ${e.message}`); return false; }
  turns = []; summary = session.summary; drawArms(); save(); draw(); return true;
}

function armView(t, i) {
  const a = t.arms[i], box = el("div", `side${a.remote ? " remote" : ""}`);
  add(box, add(el("h3", "", a.label), el("span", "tag", a.context === "mechanical" ? "no model: the record alone" : a.remote ? "on another computer" : "on this computer")));
  add(box, el("div", `reply${a.answered ? "" : " none"}`, a.text || "(no reply)"), el("p", "meta", `${secs(a.ms)}${a.answered ? "" : ` · did not answer${a.gap ? ` (${a.gap})` : ""}`}`));
  const c = a.standing.counts, chips = el("div", "chips"), chip = (text, cls, title) => { const x = el("span", `chip ${cls}`, text); x.title = title; return x; };
  if (c.restates) add(chips, chip(`restates ${c.restates}`, "good", "Penelope says same: every slot meets what you told"));
  if (c.restates_if) add(chips, chip(`same if you accept a tie ${c.restates_if}`, "good", "same only if you take a tie janus offers (see Ties below); until you say, it is a condition"));
  if (c.implies) add(chips, chip(`implies what you told ${c.implies}`, "good", "a narrower word in a plain affirmed slot: it implies what you told, one way"));
  if (c.against) add(chips, chip(`against what you told ${c.against}`, "bad", "Penelope says not same: a denial, the same two exchanged between kartṛ and karman, or an opposite"));
  if (c.unstated) add(chips, chip(`cannot tell ${c.unstated}`, "", "about your people or things, but Penelope cannot tell whether it is what you told (her default, never wrong); structure may nominate something, listed under the claim"));
  if (c.world) add(chips, chip(`world ${c.world}`, "", "about nothing you told: the model's own knowledge, not checked"));
  add(box, chips);
  if (a.added.length) add(box, add(el("details", "fine"), el("summary", "", `Added to its belief structure this turn (${a.added.length})`), ...a.added.map((f) => el("div", "meta", f))));
  if (a.standing.list.length) add(box, add(el("details", "fine"), el("summary", "", `Penelope's verdict on each claim, for you (${a.standing.list.length})`), ...a.standing.list.map((x) =>
    el("div", "meta", `${x.kind}${x.conditions?.length ? ` (if ${x.conditions.join(" / ")})` : ""}: ${x.claim}${x.with ? `  ←  ${x.with}` : ""}${x.nomination ? `  ·  structure nominates: ${x.nomination.how} (${x.nomination.with}), not judged` : ""}`))));
  const open = a.bindings.filter((b) => b.open || !b.chat);
  if (a.bindings.length) add(box, el("p", "meta", `Pronouns: ${a.bindings.map((b) => `“${b.form}” → ${b.chat ?? "(open)"}`).join("; ")}${open.length ? ` · ${open.length} left open` : ""}`));
  if (a.prompted?.length) add(box, add(el("details", "fine"), el("summary", "", `What was sent to ${a.label} (${a.prompted.length} call${a.prompted.length === 1 ? "" : "s"}, exactly)`),
    ...a.prompted.map((p, k) => add(el("div"), el("div", "callhead", `${k + 1}. To ${p.model}, on ${p.where}${p.schema ? " · a decoder's call" : ""}${p.error ? ` · did not answer: ${p.error}` : ""}`), el("pre", "exact", p.sent != null ? p.sent : (p.messages ?? []).map((m) => `[${m.role}]\n${m.content}`).join("\n\n")), p.reply != null ? el("pre", "exact", `⟵ ${p.reply}`) : null))));
  return box;
}
function deltaView(t) {
  const box = el("div", "delta"); add(box, el("b", "", "Belief structure, against the first arm, judged by Penelope for you"));
  t.belief.vsReference.forEach((d, k) => {
    const i = k + 1, row = el("div", "meta");
    add(row, `${labelOf(i)}: ${d.claims.both} claims the same, ${d.claims.conditional.length} the same if you accept a tie, ${d.claims.onlyB} only this arm, ${d.claims.onlyA} only the reference · beings only this arm: ${d.entities.onlyB.join(", ") || "none"}; only the reference: ${d.entities.onlyA.join(", ") || "none"} · ${d.claims.opposed.length} not the same`);
    add(box, row);
    if (d.claims.opposed.length) add(box, add(el("ul", "opp"), ...d.claims.opposed.map((o) => el("li", "", `not the same: reference “${o.a}”, this arm “${o.b}” (${o.how})`))));
    if (d.claims.nominated.length) add(box, add(el("ul", "opp"), ...d.claims.nominated.map((o) => el("li", "", `structure nominates (Penelope cannot tell): reference “${o.a}”, this arm “${o.b}” — ${o.how}`))));
    if (d.bindings.onlyA.length || d.bindings.onlyB.length) add(box, el("div", "meta", `pronouns bound differently: reference ${d.bindings.onlyA.join("; ") || "—"} · this arm ${d.bindings.onlyB.join("; ") || "—"}`));
  });
  return box;
}
function turnView(t) {
  const heard = (t.heard ?? []).map((h) => el("p", "heard", `The Fold heard: you ${h.say === "affirm" ? "take" : "do not take"} “${h.b}” to mean “${h.a}” (${h.because}). Every verdict that rested on it is judged again.`));
  const asks = (t.asks ?? []).map((q) => add(el("p", "asks"), el("b", "", "The Fold asks: "), q.question));
  return add(el("section", "turn"), add(el("div", "you"), el("small", "", `Turn ${t.n} · you, to every arm`), t.message), ...heard, add(el("div", "cols arms"), ...t.arms.map((_, i) => armView(t, i))), deltaView(t), ...asks);
}

function cursorView(n) {
  const t = turns[n - 1]; if (!t) return null;
  const tbl = el("table", "deltas"), head = el("tr"); add(head, el("th", "", "being"), ...session.labels.map((l) => el("th", "", clip(l, 38)))); add(tbl, head);
  for (const [who, sides] of Object.entries(t.belief.byEntity)) add(tbl, add(el("tr"), el("td", "", who), ...sides.map((claims) => el("td", "msg", claims.join(" · ") || "—"))));
  const s = summary?.arms ?? [];
  const lines = s.map((x) => el("p", "meta", `${x.label}: ${x.answered}/${summary.turns} answered · mean ${secs(x.msMean)} · ${x.claims} claims it added · beings it brought ${x.entities} · restates ${x.standing?.restates ?? 0} (+${x.standing?.restates_if ?? 0} if you accept a tie) · implies ${x.standing?.implies ?? 0} · against what you told ${x.standing?.against ?? 0} · cannot tell ${x.standing?.unstated ?? 0} · world ${x.standing?.world ?? 0} · pronouns left open ${x.openBindings}${x.opposedToReference != null ? ` · not the same as the reference ${x.opposedToReference}` : ""}`));
  return add(el("div"), ...lines, el("p", "meta", `What each arm believes about each being, beyond what you told, as of turn ${n}:`), tbl);
}
function draw(scroll = false) {
  $("turns").replaceChildren(...turns.map(turnView));
  $("sum").hidden = !turns.length; if (turns.length) { const c = $("cursor"); c.max = String(turns.length); if (scroll || Number(c.value) > turns.length) c.value = String(turns.length); $("curn").textContent = c.value; $("sumbody").replaceChildren(cursorView(Number(c.value))); }
  if (scroll) window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
}

async function send(text) {
  if (busy || !String(text).trim()) return false;
  if ((!session || session.stale) && !(await start())) return false;
  busy = true; for (const id of ["send", "script", "fresh"]) $(id).disabled = true; problem("");
  const wait = add(el("section", "turn"), add(el("div", "you"), el("small", "", `Turn ${turns.length + 1} · you, to every arm`), text), el("p", "pending", `Asking ${session.labels.length} arms… the first turn loads a reader for each`));
  $("turns").append(wait); window.scrollTo({ top: document.body.scrollHeight });
  let ok = true;
  try { const j = await api("/api/compare", { id: session.id, message: text }); if (j.turns) turns = j.turns; else turns.push(j.turn); summary = j.summary; save(); }
  catch (e) { ok = false; problem(`That turn failed: ${e.message}`); }
  finally { busy = false; for (const id of ["send", "script", "fresh"]) $(id).disabled = false; }
  draw(true); return ok;
}
async function runScript() {
  if (busy) return;
  if (turns.length && !confirm("The long conversation starts a new one. Start it?")) return;
  if (!(await start())) return;
  for (let i = 0; i < SCRIPT.length; i++) { $("script").textContent = `Running ${i + 1} of ${SCRIPT.length}…`; if (!(await send(SCRIPT[i]))) break; }
  $("script").textContent = "Run the long conversation";
}

$("form").addEventListener("submit", async (e) => { e.preventDefault(); const t = $("msg").value.trim(); if (!t) return; $("msg").value = ""; await send(t); $("msg").focus(); });
$("msg").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("form").requestSubmit(); } });
$("script").addEventListener("click", runScript);
$("fresh").addEventListener("click", async () => { if (busy || (turns.length && !confirm("Start a new conversation? This one stays on screen only until you do."))) return; await start(); });
$("cursor").addEventListener("input", () => { $("curn").textContent = $("cursor").value; $("sumbody").replaceChildren(cursorView(Number($("cursor").value))); });

// on load: the session the server still holds, else the saved history shown as it was, and a new conversation on the next message
(async () => {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { saved = null; }
  if (saved?.session?.arms) {
    try { const j = await api(`/api/compare?id=${encodeURIComponent(saved.session.id)}`); session = { ...saved.session, labels: j.labels, remote: j.remote }; turns = j.turns; summary = j.summary; drawArms(); draw(true); return; }
    catch { const readable = (saved.turns ?? []).every((t) => t.belief?.vsReference?.every((d) => Array.isArray(d.claims?.conditional)) && t.arms?.every((x) => x.standing?.counts && "restates_if" in x.standing.counts)); turns = readable ? saved.turns ?? [] : []; summary = null; session = { ...saved.session, stale: true }; drawArms(); problem("The server no longer holds this conversation (it restarted), so the history is shown as it was and the next message starts a new one."); draw(); return; }
  }
  await start();
})();
