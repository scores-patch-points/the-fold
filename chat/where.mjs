// native/chat/where.mjs — WHERE WE ARE IS READ OFF THE LOG, NOT KEPT AS A STATE OF ITS OWN.
//
// The conversation is a document in the append-only log: every turn, every name a turn brought up, every revision, written as it happens and never overwritten. "Where we are" is a projection of those
// entries onto the question in hand, in four parts:
//   scope     what was last being talked about
//   focus     whom "he" or "she" most plausibly is: the names the transcript mentioned, weighed by how lately and in what part (asked about, told, answered), and bound ONLY when one stands clear
//             of the rest by a declared margin; otherwise nobody (the fold's own reading decides, or the chat asks which)
//   standing  what the speaker has told, and what was later taken back
//   open      the questions left unanswered, each with the gap's shape
// The fold applies each entry as it is written, so a turn costs the turn, not the conversation; `rebuild(entries)` from the log gives the same projection, which is the test of it.
//
// PURE over the entries. What would prove it wrong: a projection that differs from the one rebuilt from the log; a binding to a name no entry mentions; a revised statement still held as told.

export const KINDS = Object.freeze({ turn: "INS·Figure", mention: "SIG·Figure", revision: "REC·Figure" });
// declared dials, each a choice that could be otherwise: what a mention weighs by its part, how much a turn's age costs, and how far ahead the leader must stand to be "he"
export const WEIGHT = Object.freeze({ returned: 4, asked: 2, told: 2, answered: 1 });   // "returned": the speaker named it to go back to it
export const DECAY = 0.5;
export const MARGIN = 1.25;

const words = (n) => String(n).toLowerCase().split(" ").filter(Boolean);
const within = (a, b) => a.every((w) => b.includes(w));

export function makeProjection() {
  const turns = [], mentions = [], revisions = [];
  /** apply one entry as the log holds it: { kind, body } */
  function apply({ kind, body }) {
    if (kind === "turn") turns.push(body);
    else if (kind === "mention") mentions.push(body);
    else if (kind === "revision") revisions.push(body);
  }
  /** the position of the turn in progress */
  const position = () => turns.length + 1;
  const withdrawn = () => new Set(revisions.map((r) => r.order));

  /** the people the transcript has mentioned, weighed as of a position: [{ name, cls, score, outside, last }] strongest first. "Tolstoy" and "Leo Tolstoy" are one when one's words are within the other's. */
  function salient(at = position()) {
    const groups = [];
    for (const m of mentions) {
      if (m.at > at) continue;
      const w = words(m.name), weigh = (WEIGHT[m.part] ?? 1) * DECAY ** Math.max(0, at - m.at);
      let g = groups.find((x) => within(w, x.words) || within(x.words, w));
      if (!g) groups.push((g = { name: m.name, words: w, cls: null, score: 0, outside: false, last: 0 }));
      if (w.length > g.words.length) { g.words = w; g.name = m.name; }   // the fullest form is the name
      g.score += weigh; g.cls ??= m.cls ?? null; g.outside ||= !!m.outside; g.last = Math.max(g.last, m.at);
    }
    return groups.sort((a, b) => b.score - a.score || b.last - a.last).map(({ words: _, ...g }) => g);
  }
  /** focus(cls) -> the one person a "he" (m) or "she" (f) in the question in hand stands for, from what a GIVER or the chat named, or null: nobody, a tie within the margin, or someone only the speaker spoke of (the fold's binding is theirs) */
  function focus(cls, at = position()) {
    const fit = salient(at).filter((g) => !g.cls || g.cls === cls);
    if (!fit.length || (fit[1] && fit[0].score < MARGIN * fit[1].score)) return null;
    return fit[0].outside ? fit[0] : null;
  }
  const lastAsked = () => { for (let i = turns.length - 1; i >= 0; i--) { const t = turns[i]; if (t.asked_as && t.kind !== "recall") return { text: t.asked_as, ...(t.value !== undefined && t.value !== null ? { value: t.value } : {}) }; } return null; };
  /** the whole of "where we are", for a reply's trace and the state */
  function snapshot() {
    const scope = [...turns].reverse().find((t) => t.about?.length)?.about ?? [];
    return { turn: turns.length, scope, focus: salient().slice(0, 3).map((g) => ({ name: g.name, score: +g.score.toFixed(3), ...(g.cls ? { cls: g.cls } : {}) })),
      standing: { told: turns.filter((t) => t.kind === "read" || t.kind === "correction").length, withdrawn: revisions.length },
      open: turns.filter((t) => t.handled === false && t.gap).slice(-3).map((t) => ({ asked: t.said, gap: t.gap })) };
  }
  return { apply, rebuild: (entries) => { turns.length = mentions.length = revisions.length = 0; for (const e of entries) apply(e); }, position, turns: () => turns, withdrawn, salient, focus, lastAsked, snapshot };
}
