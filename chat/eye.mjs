// native/chat/eye.mjs — the chat's side of the second eye (penelope organs/second-eye.mjs): who was asked about, the content folded where it is large, the
// local model's one vote beside the door the chat chose, and a limit on what it may add to a reply.
//   env: FOLD_SECOND_EYE=1, FOLD_MOUTH (the local model), PENELOPE_HOME, JANUS_HOME, PHAROS_REPO
import path from "node:path"; import { pathToFileURL } from "node:url";
import { beings, claims as eotClaims } from "./eot-claims.mjs";
import { makeGary } from "../../Zenodotus/native/organs/gary.js";
import { modelName } from "./models.mjs";

// the doors a name can be handed to as it is; others take their own shapes and are only voted on, never swapped in
const BY_NAME = new Set(["person", "wiki", "search"]);
const VOTABLE = ["person", "officeholder", "define", "wiki", "search", "relation", "life"];
let LOADED = null;
async function load(dir) {
  process.env.PHAROS_LIB ??= pathToFileURL(path.join(process.env.PHAROS_REPO ?? process.env.PHAROS_HOME, "lib", "pharos.mjs")).href;
  const at = (home, f) => import(pathToFileURL(path.join(process.env[home], f)).href);
  const [E, C, P] = await Promise.all([at("PENELOPE_HOME", "organs/second-eye.mjs"), at("JANUS_HOME", "native/organs/clauses.mjs"), import(process.env.PHAROS_LIB)]);
  return { E, C, P, h: P.open("fold-eye", { dir, writer: "penelope" }) };
}
const model = async (messages) => { const r = await fetch(`${process.env.FOLD_MOUTH_URL ?? "http://127.0.0.1:11434"}/api/chat`, { method: "POST", signal: AbortSignal.timeout(20000), body: JSON.stringify({ model: modelName(), messages, stream: false, keep_alive: "30m", options: { temperature: 0, num_predict: 20, seed: 1 } }) }); return (await r.json()).message?.content ?? ""; };

// how near the model's words are to each door's, by the local embedding model: a nomination of what it meant, nothing more
const near = async (reply, texts) => { const r = await fetch(`${process.env.FOLD_MOUTH_URL ?? "http://127.0.0.1:11434"}/api/embed`, { method: "POST", signal: AbortSignal.timeout(10000), body: JSON.stringify({ model: process.env.FOLD_EYE_EMBED ?? "nomic-embed-text", input: [reply, ...texts], keep_alive: "30m" }) }); const [a, ...rest] = (await r.json()).embeddings; const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); }, u = unit(a); return rest.map((v) => unit(v).reduce((s, x, i) => s + x * u[i], 0)); };

/** the names a question asks about, each with the title hung on it: "king Leopold" -> { heads: ["leopold"], phrase: "king leopold" } */
export function namesAsked(rows) {
  const heads = (rows ?? []).filter((x) => x.upos === "PROPN" && !["compound", "flat", "flat:name", "nmod:desc"].includes(x.deprel));
  const part = (h) => rows.filter((x) => x === h || (x.head === h.id && ["compound", "flat", "flat:name", "nmod:desc"].includes(x.deprel))).sort((a, b) => a.id - b.id).map((x) => x.form).join(" ");
  return { heads: heads.map((h) => String(h.form)), phrase: heads.length ? part(heads[0]) : null };
}

/** secondEye({ question, mechanical, run, doors, rowsOf, parse, cast, call(name, arg), dir }) -> { door, out, trace }. run: the mechanical door's own call, already started */
export async function secondEye({ question, mechanical, run, doors, rowsOf, parse, cast, call, dir }) {
  if (!process.env.FOLD_SECOND_EYE || !modelName() || !VOTABLE.includes(mechanical)) return { door: mechanical, out: await run, trace: null };
  let L; try { L = await (LOADED ??= load(dir)); } catch (e) { return { door: mechanical, out: await run, trace: { step: "second_eye", gap: String(e?.message ?? e).slice(0, 120) } }; }
  const t0 = Date.now(), rows = rowsOf(question) ?? [], asked = namesAsked(rows);
  const listed = VOTABLE.map((n) => doors.get(n)).filter((d) => d && d.status().on).map((d) => ({ name: d.name, about: d.about.split("(")[0].trim() }));
  // large content is folded into who did what; small content goes as it was said
  const size = parse.reduce((n, p) => n + p.text.length, question.length);
  const ballot = (async () => {
    let content = parse.map((p) => p.text), folded = false, q = question;
    if (size > L.E.DIALS.large) {
      const who = beings(parse, cast), all = parse.flatMap((p) => eotClaims(L.C.clausesOf, who, p)), mine = eotClaims(L.C.clausesOf, who, { rows, text: question });
      content = L.E.fold(all, mine.flatMap((c) => c.refs)); folded = true;
      if (question.length > L.E.DIALS.large) q = L.E.fold(mine).join("; ");
    }
    return { ...(await L.E.vote({ question: q, content, doors: listed, model, near, gary: makeGary({}) })), folded };
  })().catch((e) => ({ voted: null, gap: String(e?.message ?? e).slice(0, 120) }));
  const out = await run, took = Date.now() - t0;
  const v = await Promise.race([ballot, new Promise((ok) => setTimeout(() => ok({ voted: null, late: true }), L.E.DIALS.addsAtMostMs).unref?.())]);
  const d = await L.E.decide({ mechanical, out, voted: v.voted, names: asked.heads, tryDoor: async (name) => (BY_NAME.has(name) && asked.phrase ? call(name, asked.phrase) : null) });
  const added = Date.now() - t0 - took;   // the wait for the vote and for any door it sent us to
  const record = { question, mechanical, voted: v.voted, said: v.said ?? null, took: d.door, why: d.why, folded: !!v.folded, late: !!v.late, added_ms: added };
  try { L.E.logVote(L.P, L.h, record); } catch { /* the record never breaks a reply */ }
  return { door: d.door, out: d.out, trace: { step: "second_eye", ...record, ...(v.gap ? { gap: v.gap } : {}) } };
}
