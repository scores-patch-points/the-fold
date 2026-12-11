// native/chat/record.mjs — EVERYTHING THE CHAT DOES IS WRITTEN TO PHAROS.
// A statement writes its read: the facts it added (the kāraka frames) and the cast (every referent with its forms, and the identity edges).
// A question writes the nine-operator turn through foldcode's own weave (demo/record.mjs: void, thought, candidate, verdict, utterance or
// empty), so a later system reads the same marks and behaves the same. The text itself is written only as the user's own sentences in
// this thread's log (the chat's own record), never to the khora gate's log.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { weaveAsk } from "../../Zenodotus/native/demo/record.mjs";
import { logDir } from "./log-dir.mjs";

const here = new URL(".", import.meta.url).pathname;
const pharosHome = process.env.PHAROS_HOME ? path.resolve(process.env.PHAROS_HOME) : path.resolve(here, "..", "..", "pharos");
const P = await import(pathToFileURL(path.join(pharosHome, "lib", "pharos.mjs")).href);

export const LOG_DIR = logDir();
export function openLog() {
  const h = P.open("fold-demo", { dir: LOG_DIR, writer: "khora-chat" });
  for (const [name, cell] of [["expectation", "SIG·Pattern"], ["utterance", "REC·Figure"], ["translation", "REC·Figure"], ["statement", "INS·Figure"], ["referent", "INS·Figure"], ["identity", "SYN·Pattern"], ["frame", "SYN·Pattern"], ["void", "DEF·Ground"], ["thought", "INS·Figure"], ["candidate", "SEG·Pattern"], ["binding", "CON·Figure"], ["verdict", "EVA·Figure"], ["empty", "NUL·Figure"], ["pin", "EVA·Figure"], ["correction", "REC·Figure"], ["read_comparison", "EVA·Figure"], ["assessment", "EVA·Figure"], ["tool", "INS·Figure"], ["turn", "INS·Figure"], ["parse", "SEG·Figure"], ["mention", "SIG·Figure"], ["revision", "REC·Figure"], ["discourse", "REC·Figure"], ["outcome", "REC·Figure"], ["outcome_verdict", "EVA·Figure"], ["register", "REC·Figure"]]) {
    try { P.weave(h, { cell: "DEF·Figure", kind: "kind", addr: `kind:${name}`, body: { name, cell } }); } catch { /* already declared */ }
  }
  return h;
}

/** one entry / a batch, through this repo's own handle (writer khora-chat); janus and the other repos write through their own doors */
export const weaveOne = (h, entry) => P.weave(h, entry);
// THE ENTRIES OF A FEW KINDS, READ ONCE PER PROCESS AND THEN ONLY WHAT WAS APPENDED (found live 2026-12-09: every new chat built the whole causal view of a 29 MB log, 1.3 s, to filter out a few hundred entries, and
// pharos's own backward reads, `recent` and `current`, are not used here). The log is append-only, so pharos's `Tail` (lib/sig.mjs) reads the bytes added since the last look and checks, by the hash of the bytes just
// before them, that the file was not rewritten (if it was, it reads again from the start). Anyone's appends are seen, this process's own and another's. A sealed (encrypted) log is read as before: the tail reader
// reads files raw. The answer is the same entries as the full fold's, in the entry's own time then id (checked against the fold in record.test.mjs).
const { Tail } = await import(pathToFileURL(path.join(pharosHome, "lib", "sig.mjs")).href);
const TAILS = new Map();
const byTime = (a, b) => (a.at === b.at ? (a.id > b.id ? 1 : -1) : a.at > b.at ? 1 : -1);
function followed(dir, kinds) {
  let t = TAILS.get(dir);
  if (t && kinds.every((k) => t.want.has(k))) return t;
  const want = new Set([...(t?.want ?? []), ...kinds]), seen = new Map();   // a kind not yet followed: read again from the beginning with it included
  const needles = [...want].map((k) => `"kind":"${k}"`);   // canonical JSON writes its keys sorted and compact, so the substring is stable (as pharos's own backward fold relies on)
  const tail = new Tail(dir, { reset: () => seen.clear(), onLine: (text) => { if (!needles.some((n) => text.includes(n))) return; try { const e = JSON.parse(text); if (want.has(e.kind)) seen.set(e.id, e); } catch { /* a torn line */ } } });
  t = { want, seen, tail }; TAILS.set(dir, t); return t;
}
/** readKinds(h, kinds) → the entries of those kinds, oldest first. The first call for a kind reads the log (the cost of a fold); the next ones read only what was added since. */
export function readKinds(h, kinds) {
  const dir = path.resolve(h.dir), want = new Set(kinds);
  let sealed = false; try { sealed = !!P.sealedRoot?.(dir); } catch { sealed = true; }
  if (sealed || process.env.PHAROS_NO_SIG) return P.fold(h, {}).entries.filter((e) => want.has(e.kind));
  const t = followed(dir, kinds); t.tail.advance();
  return [...t.seen.values()].filter((e) => want.has(e.kind)).sort(byTime);
}
/** followKinds(h, kinds): read the log for these kinds now, where waiting is free (the server's start), so the first chat does not pay for it; returns how many entries */
export const followKinds = (h, kinds) => readKinds(h, kinds).length;

// THE SHARED LOG THE GATE WRITES TO, OPENED BEFORE ANYONE IS WAITING. Every read a turn makes is also written through Zenodotus's gate (pharos-gate.mjs) to the shared log named by its holon.json (here `khora`: 160 MB in
// 297 files), and pharos checks that a kind is declared by reading that log, newest file first: about 3.5 s PER KIND, once per kind per process (measured 2026-12-09), so the first turn after a start paid 8 s or more with the
// event loop blocked. The checks are made here instead, one kind at a time with the loop let go between them (a message that comes in waits for one, not for all), and pharos remembers each kind it has found.
// The kinds are the ones the gate writes (pharos-gate.mjs: `act`, `language.loop`, `activation`, and what the fold door writes); a kind not named here is only checked later, as before. pharos could answer all kinds in one pass: said to the owner, not done here.
// TWO LOGS: the gate's own (named by Zenodotus's holon.json: `Zenodotus`, 6 MB) takes `act`, `language.loop` and `activation`; and the FULL READ of every document (weaveFullRead, which names `khora` outright: 160 MB in 297 files)
// takes `being`, `gender`, `proform` and `part_of`. Opening `khora` is 3 s and its one pass over the kinds another 1.3 s (measured on the first turn after a start, 2026-12-09, profile by inclusive time).
export const GATE_KINDS = Object.freeze(["act", "language.loop", "activation"]), FULL_READ_KINDS = Object.freeze(["being", "gender", "proform", "part_of"]);
export async function warmGate({ kinds = GATE_KINDS, fullRead = FULL_READ_KINDS, yieldTo = () => new Promise((ok) => setImmediate(ok)) } = {}) {
  const holon = path.resolve(here, "..", "..", "Zenodotus", "holon.json"); let name = "khora";
  try { name = JSON.parse((await import("node:fs")).default.readFileSync(holon, "utf8")).name || name; } catch { /* the gate's own default */ }
  const t0 = Date.now(), steps = [], step = (what, f) => { const t = Date.now(); const r = f(); steps.push({ step: what, ms: Date.now() - t }); return r; }; await yieldTo();
  const g = step(`open ${name}`, () => P.open(name, { writer: "khora" }));   // the same open the gate makes: the same directory, so pharos's memo of what it found is the gate's too
  for (const kind of kinds) { await yieldTo(); step(kind, () => P.hasKind(g, kind)); }
  await yieldTo(); const k = step("open khora", () => P.open("khora", { writer: "khora" }));
  await yieldTo(); if (typeof P.missingKinds === "function") step(`kinds of khora (${fullRead.length} in one pass)`, () => P.missingKinds(k, [...fullRead]));
  return { name, ms: Date.now() - t0, steps };
}

/** a statement: the sentence as said (the thread's own log), the frames it added, the cast so far; one weaveMany */
export function weaveSay(h, threadId, text, r, cast, { given = null } = {}) {
  const batch = [{ cell: "INS·Figure", kind: "statement", addr: `${threadId}:s${r.sentences}:${Date.now()}`, body: { thread: threadId, text, sentences: r.sentences, ...(given ? { given } : {}) } }];
  (r.facts ?? []).forEach((f, i) => batch.push({ cell: "SYN·Pattern", kind: "frame", addr: `${threadId}:o${f.order}:${f.action}:${i}`, body: { thread: threadId, action: f.action, order: f.order, roles: f.roles.map((x) => ({ role: x.role, text: x.text })) } }));
  for (const b of cast?.referents ?? []) if (b.kind !== "nominal" || b.mentions > 1) batch.push({ cell: "INS·Figure", kind: "referent", addr: `${threadId}:${b.ref}`, body: { thread: threadId, kind: b.kind ?? "name", forms: (b.forms ?? []).slice(0, 12), mentions: b.mentions ?? 0, contested: b.contested ?? 0, first: b.first ?? null, last: b.last ?? null, pronouns: (b.pronouns ?? []).slice(0, 8), proform: b.proform ? { cls: b.proform.cls, contested: !!b.proform.contested } : null } });
  for (const e of cast?.edges ?? []) if (e.type !== "same-head") batch.push({ cell: "SYN·Pattern", kind: "identity", addr: `${threadId}:${e.a}~${e.b}:${e.type}`, body: { thread: threadId, a: e.a, b: e.b, type: e.type, n: e.n ?? 1 } });
  P.weaveMany(h, batch);
  return batch.length;
}

/** a question: the nine-operator turn (foldcode's weave) from the thread's answer */
export function weaveQuestion(h, r) {
  const turn = {
    question: r.question, type: r.type, void: { kind: r.type, layer: r.type === "relational" || r.type === "answer" ? "structure" : "existence" }, admits: null,
    thought: { layer: null, steps: r.trace ?? [] }, answer: r.handled ? r.text : undefined, reason: r.handled ? undefined : (r.gap ?? "no grounded answer"),
    ...(r.ref ? { binding: { pronoun: null, ref: r.ref } } : {}),
  };
  return weaveAsk(h, turn, r.handled ? r.text : null);
}

/** pins: a defect put aside to return to ("why was this binding wrong?"). One pharos entry each, kind `pin`, status open; the body names the
 *  node, what was bound wrongly, the evidence (sentences with their order in the text), and where to look first. Re-weaving the same id
 *  updates it; a pin is closed by weaving it again with status "closed" and what the cause was. */
export function weavePins(h, pins) {
  const batch = pins.map((x) => ({ cell: "EVA·Figure", kind: "pin", addr: `pin:${x.id}`, body: { id: x.id, status: x.status ?? "open", class: x.class, title: x.title, node: x.node ?? null, bound: x.bound ?? null, shouldBe: x.shouldBe ?? null, evidence: (x.evidence ?? []).slice(0, 4), lookFirst: x.lookFirst, repro: x.repro ?? null, found: x.found ?? "2026-11-23" } }));
  P.weaveMany(h, batch); return batch.length;
}
