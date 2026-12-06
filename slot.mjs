// native/chat/slot.mjs — THE SHAPE THAT SATISFIES. (owner 2026-12-05: "a response fills a void, there is a shape that satisfies") When a reading asks why, the
// empty slot is a reason (hetu) for the last event told that bears on the question. It is tested on the reading's own roles (EOT, kāraka arcs), never on shared words:
//   filled   a clause told with the same predicate and polarity, about the same beings, with a hetu arc of its own
//   likely   the very next statement, about the same beings, that is another event: offered as the answer, held as possible, never settled
//   no       anything else; the slot stays open
// DECLARED, typed in, English only: a dictionary reading that asks "why" opens a hetu slot. The reader marks hetu for "because"; "as" and "since" it does not yet.
//   env (as the mouth): JANUS_HOME, PHAROS_REPO, FOLD_SUPPORT_AUX
import path from "node:path"; import { pathToFileURL } from "node:url";
import { beings, claims as eotClaims } from "./eot-claims.mjs";

export const slotOfGloss = (gloss) => (String(gloss ?? "").toLowerCase().split(/[^a-z]+/).includes("why") ? "hetu" : null); // regex-ok: words of a dictionary gloss
let CLAUSES = null;
const janus = () => (CLAUSES ??= (async () => { process.env.PHAROS_LIB ??= pathToFileURL(path.join(process.env.PHAROS_REPO ?? process.env.PHAROS_HOME, "lib", "pharos.mjs")).href;
  return (await import(pathToFileURL(path.join(process.env.JANUS_HOME, "native", "organs", "clauses.mjs")).href)).clausesOf; })());

/** clausesFor(parse entries, cast, { thread }) -> EOT claims, their beings as addresses (eot-claims.mjs). thread: all the entries, which the addresses come from */
export async function clausesFor(parse, cast, { clausesOf = null, thread = parse } = {}) {
  const cut = clausesOf ?? (await janus()), who = beings(thread, cast);
  return parse.flatMap((p) => eotClaims(cut, who, p));
}
const main = (c) => ["root", "conj", "parataxis"].includes(c.relation);
const shares = (a, b) => a.refs.some((r) => b.refs.includes(r));
/** openSlot(clauses told, in order) -> { slot: "hetu", of, filled: sentence | null } | null */
export function openSlot(told, { held = new Map() } = {}) {
  const reasons = new Set([...held.values()].map((h) => h.by));
  const of = told.filter((c) => main(c) && !reasons.has(c.sentence)).at(-1); if (!of) return null;
  const marked = told.find((c) => c.hetu && c.pred === of.pred && c.deny === of.deny && shares(c, of));
  return { slot: "hetu", of, filled: marked ? { fit: "filled", by: marked.sentence } : held.get(of.sentence) ?? null };
}
/** fitSlot(slot, clauses newly told, { next }) -> { fit: "filled" | "likely" | "no", by } */
export function fitSlot(s, said, { next = false } = {}) {
  const marked = said.find((c) => c.hetu && c.pred === s.of.pred && c.deny === s.of.deny && shares(c, s.of));
  if (marked) return { fit: "filled", by: marked.sentence };
  const near = next ? said.find((c) => main(c) && c.pred !== s.of.pred && shares(c, s.of)) : null;
  return near ? { fit: "likely", by: near.sentence } : { fit: "no", by: null };
}
