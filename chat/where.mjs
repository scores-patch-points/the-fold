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

export const KINDS = Object.freeze({ turn: "INS·Figure", mention: "SIG·Figure", revision: "REC·Figure", register: "REC·Figure" });
// declared dials, each a choice that could be otherwise: what a mention weighs by its part, how much a turn's age costs, and how far ahead the leader must stand to be "he"
export const WEIGHT = Object.freeze({ returned: 4, asked: 2, told: 2, answered: 1 });   // "returned": the speaker named it to go back to it
export const DECAY = 0.5;
export const MARGIN = 1.25;

const words = (n) => String(n).toLowerCase().split(" ").filter(Boolean);
const within = (a, b) => a.every((w) => b.includes(w));

export function makeProjection() {
  const turns = [], mentions = [], revisions = [], choices = [];   // choices: the person's own events that bind a name to one standpoint ("the other one"), appended at the turn they were made
  /** apply one entry as the log holds it: { kind, body } */
  function apply({ kind, body }) {
    if (kind === "turn") turns.push(body);
    else if (kind === "mention") mentions.push(body);
    else if (kind === "revision") revisions.push(body);
    else if (kind === "register") choices.push(body);
  }
  /** the position of the turn in progress */
  const position = () => turns.length + 1;
  const withdrawn = () => new Set(revisions.map((r) => r.order));

  /** the people the transcript has mentioned, weighed as of a position: [{ name, cls, score, outside, last }] strongest first. "Tolstoy" and "Leo Tolstoy" are one when one's words are within the other's. */
  function salient(at = position(), upto = Infinity) {   // `upto`: the last turn whose mentions are seen (a cursor); `at`: the position the weights decay from
    const groups = [];
    for (const m of mentions) {
      if (m.at > at || m.at > upto) continue;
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
  /** WHERE THE ANSWERS COME FROM, read off the log like the rest: every turn a giver answered carries `drew` ({ register: "own" | "world", source }), the register of what stood. A turn does not stand when a later turn
   *  REFINED it or the next turn took something back. -> the sourced turns up to a cursor, oldest first: [{ turn, names, register, source }] */
  function draws(at = turns.length) {
    const ts = turns.slice(0, Math.max(0, Math.min(turns.length, at))), refined = new Set(ts.map((t) => t.refines).filter((n) => n != null));
    return ts.flatMap((t, i) => (t.drew && !refined.has(t.n) && ts[i + 1]?.kind !== "correction" ? [{ turn: t.n, names: t.about ?? [], register: t.drew.register, source: t.drew.source ?? null }] : []));
  }
  /** register(names, at) -> { register, source, turn, by: "topic" | "conversation" } or null (nothing yet says): the register that served the LAST turn about one of these names (a name is within another's words, as in salient); with
   *  no such turn, the register of the latest sourced turn of the conversation. It is the belief about where this conversation draws from: no count, no line, only what was last the case. */
  function register(names, at = turns.length) {
    const d = draws(at), want = (names ?? []).map(words).filter((w) => w.length);
    const hits = (list) => list.some((n) => want.some((w) => within(w, words(n)) || within(words(n), w)));
    // HOLOGRAPHIC IDENTITY: a name only nominates; the standpoint decides, and "the other one" is the person's own event. The latest thing that bound this name wins, whether it was an answer that stood or the
    // person's choice (a choice made at the same turn as an answer outranks it: it is what the person asked for). Events are appended and never edited: at an earlier cursor the earlier binding is what was the case.
    const chosen = [...choices].reverse().find((c) => (c.n ?? 0) <= at && hits(c.names ?? []));   // a choice made at turn n is part of the state after message n, and not before it
    const drawn = [...d].reverse().find((x) => hits(x.names));
    if (chosen && (!drawn || (chosen.n ?? 0) >= drawn.turn)) return { turn: chosen.n ?? null, names: chosen.names, register: chosen.register, source: "your choice", by: "choice" };
    if (drawn) return { ...drawn, by: "topic" };
    return d.length ? { ...d.at(-1), by: "conversation" } : null;
  }
  const choicesAt = (at = turns.length) => choices.filter((c) => (c.n ?? 0) <= at).map((c) => ({ ...c }));
  const lastAsked = () => { for (let i = turns.length - 1; i >= 0; i--) { const t = turns[i]; if (t.asked_as && t.kind !== "recall") return { text: t.asked_as, ...(t.value !== undefined && t.value !== null ? { value: t.value } : {}) }; } return null; };
  /** the whole of "where we are", for a reply's trace and the state. `at` is a CURSOR: the projection as it stood when turn `at` had ended (0 = before anything was said); no `at`, now. Past turns are
   *  never changed by later ones, so a snapshot taken then equals the projection asked for now at that cursor: that is the test of it (where.test.mjs). A turn in progress weighs from `at + 1`, as the live one does. */
  function snapshot(at) {
    const present = at === undefined, upto = present ? turns.length : Math.max(0, Math.min(turns.length, Math.trunc(Number(at)) || 0)), ts = turns.slice(0, upto), rv = present ? revisions : revisions.filter((r) => !(r.at > upto));
    const scope = [...ts].reverse().find((t) => t.about?.length)?.about ?? [], refined = new Set(ts.map((t) => t.refines).filter((n) => n != null));
    return { turn: upto, scope, focus: (present ? salient() : salient(upto + 1, upto)).slice(0, 3).map((g) => ({ name: g.name, score: +g.score.toFixed(3), ...(g.cls ? { cls: g.cls } : {}) })),
      standing: { told: ts.filter((t) => t.kind === "read" || t.kind === "correction").length, withdrawn: rv.length },
      open: ts.filter((t) => t.handled === false && t.gap && !refined.has(t.n)).slice(-3).map((t) => ({ asked: t.asked_as ?? t.said, gap: t.gap })) };   // a question a later turn REFINED is replaced by it, from that turn on   // the question as it was read (a fragment said back in full), else as it was said
  }
  return { revisions: () => revisions, apply, rebuild: (entries) => { turns.length = mentions.length = revisions.length = choices.length = 0; for (const e of entries) apply(e); }, position, turns: () => turns, withdrawn, salient, focus, lastAsked, snapshot, draws, register, choices: choicesAt };
}
