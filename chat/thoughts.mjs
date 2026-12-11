// chat/thoughts.mjs — A MODEL'S THOUGHT, MADE PROPER: nominated, never believed on its say-so, graded by what really happens next, and scored against a seeded null.
//
// THE FIRST KIND: what KIND of message the person will send next. A small model nominates one of six kinds (think.mjs); it is a thought that STEERS and states nothing. It stands at the lowest standing ("possible").
// What makes it proper:
//   1. TYPED. The answer is one of KINDS or it is refused (parseNext): a model's free sentence never becomes a thought.
//   2. FALSIFIABLE, WITH A DEADLINE. The next message refutes or confirms it, and the next message's kind is read by the reader's own marks (acts.mjs), not by the model: every turn the person takes labels the previous guess for free.
//   3. GRADED AS A PROJECTION OF THE RECORD. A grade is never stored: it is read off the ledger at the cursor (gradeOf), so a view at turn k holds only the guesses whose next message had arrived by k.
//   4. SCORED AGAINST WHAT CHANCE GIVES. The hit count must be STRICTLY MORE than the most any of DRAWS seeded shuffles of the guesses gives (the bar of kernel/trail-rules.js: nothing typed as a threshold; a small sample cannot clear it), and the
//      rate is shown beside the plain baseline of always guessing the commonest kind. A model that does not beat its null is SHOWN as not beating it, never trusted.
// FALSIFIED IF: the hit rate is not above the baseline; the hits do not clear the shuffled bar on a record long enough to clear it; a guess is graded by anything but the next message's own marks; the same record and seed give two verdicts.
// PURE: no fetch, no clock, no file.
import { seedOf, rngOf } from "./outcomes.mjs";

export const SCHEMA = "Thoughts@1";
export const KINDS = Object.freeze(["question", "statement", "correction", "request", "social", "fragment"]);
/** the plain words the model is given for each kind (authored chrome, English): what the message DOES */
export const GLOSS = Object.freeze({ question: "asks something", statement: "tells the program something", correction: "says the program was wrong, or adds to what it just said", request: "asks the program to do something", social: "a greeting, thanks or a passing remark", fragment: "a few words that answer, complete or refine the last message" });
/** the kind a message really was, from the act the reader's marks gave it (acts.mjs `working`, and the thread's own: correction, recall, read, answer) */
const GROUND = Object.freeze({ question: "question", calculation: "question", puzzle: "question", recall: "question", composite: "question", statement: "statement", read: "statement", correction: "correction", request: "request", door: "request", social: "social", fragment: "fragment", unread: "fragment", answer: "fragment" });
export const kindOf = (working) => GROUND[working] ?? null;
export const DRAWS = 2000;   // shuffles: the bar is the most any of them gives, so more shuffles only make it harder to clear

/** what a model must answer with: a JSON object whose one field is a kind */
export const SCHEMA_FORMAT = Object.freeze({ type: "object", properties: { next: { type: "string", enum: [...KINDS] } }, required: ["next"] });
/** the kind in a model's answer, or null: anything that is not exactly one of KINDS is refused */
export function parseNext(raw) {
  try { const k = JSON.parse(String(raw ?? "")).next; return KINDS.includes(k) ? k : null; } catch { return null; }
}
const clip = (s, n) => { const t = String(s ?? "").split(" ").filter(Boolean).join(" "); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** the question put to the model: the last turns in plain words, and the six kinds. One plain question; the answer's shape is the decoder's job (format), not the prompt's. */
export function promptFor(recent) {
  const said = (recent ?? []).map((t) => `The person said: “${clip(t.said, 160)}”\nThe program replied: “${clip(t.replied, 160)}”${t.unanswered ? " (it could not answer)" : ""}`).join("\n\n");
  return `A person is talking with a chat program. The last messages:\n\n${said}\n\nWhat will the person's NEXT message most likely be? Choose one kind: ${KINDS.map((k) => `${k} (${GLOSS[k]})`).join("; ")}.`;
}

/** the guesses whose next message had arrived by the cursor: [{ turn, expected, got, hit }]. `expectations[k]` is the guess made after turn k, about turn k+1; `ledger[k]` IS turn k+1. */
export function gradeOf({ ledger = [], expectations = {}, cut = ledger.length } = {}) {
  const out = [];
  for (const [t, e] of Object.entries(expectations)) {
    const k = Number(t); if (!Number.isInteger(k) || k + 1 > cut) continue;
    const got = ledger[k]?.paired ? "fragment" : kindOf(ledger[k]?.act?.working); if (!got || !KINDS.includes(e?.kind)) continue;
    out.push({ turn: k, expected: e.kind, got, hit: e.kind === got, by: e.by ?? null });
  }
  return out.sort((a, b) => a.turn - b.turn);
}

/** calibrationOf(pairs, { seed }): how good the guesses have been, beside what chance and the plain baseline give. No threshold is typed: the bar is the most any seeded shuffle of the guesses gives. */
export function calibrationOf(pairs = [], { seed = 1, draws = DRAWS } = {}) {
  const n = pairs.length; if (!n) return { n: 0, hits: 0, rate: null, baseline: null, bar: null, beatsNull: false, beatsBaseline: false, perKind: [], bySource: [] };
  const hits = pairs.filter((p) => p.hit).length, tally = new Map(); for (const p of pairs) tally.set(p.got, (tally.get(p.got) ?? 0) + 1);
  const [common, count] = [...tally].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0];
  const rng = rngOf(seed), guesses = pairs.map((p) => p.expected), gots = pairs.map((p) => p.got); let bar = 0;
  for (let d = 0; d < draws; d++) {
    for (let i = guesses.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [guesses[i], guesses[j]] = [guesses[j], guesses[i]]; }
    let h = 0; for (let i = 0; i < n; i++) if (guesses[i] === gots[i]) h++; if (h > bar) bar = h;
  }
  const kinds = [...new Set(pairs.map((p) => p.expected))].sort();
  return { n, hits, rate: +(hits / n).toFixed(3), baseline: { kind: common, rate: +(count / n).toFixed(3) }, bar, beatsNull: hits > bar, beatsBaseline: hits / n > count / n,
    perKind: kinds.map((k) => ({ kind: k, n: pairs.filter((p) => p.expected === k).length, hits: pairs.filter((p) => p.expected === k && p.hit).length })),
    bySource: [...new Set(pairs.map((p) => p.by ?? null))].map((by) => ({ by, n: pairs.filter((p) => (p.by ?? null) === by).length, hits: pairs.filter((p) => (p.by ?? null) === by && p.hit).length })) };
}

/** the thoughts at a cursor: the guess standing now about the next message, the record of the ones already settled, and how good they have been */
export function thoughtsOf({ ledger = [], expectations = {}, cut = ledger.length, threadId = null } = {}) {
  const now = expectations[cut], record = gradeOf({ ledger, expectations, cut });
  return { schema: SCHEMA, at: cut, expects: now && KINDS.includes(now.kind) ? { kind: now.kind, gloss: GLOSS[now.kind], by: now.by ?? null, standing: now.mechanical ? "expected" : "possible", mechanical: !!now.mechanical, turn: cut } : null, record, calibration: calibrationOf(record, { seed: seedOf(String(threadId ?? "thread")) }) };
}
