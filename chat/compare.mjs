// native/chat/compare.mjs — SEVERAL MODELS, ONE CONVERSATION, THE DIFFERENCE TRACKED AS BELIEF STRUCTURE (the owner, 2026-12-11: "chatting with deepseek and with gemma in a visible long-form chat and track the deltas"; "we need the difference to be
// holographical, the belief structure not just the content"; "words are not important, its ingested meaning"; and four arms: DeepSeek handed only the context by Gary, DeepSeek with a growing context, gemma, and a larger local model).
//
// An ARM is a model and a context mode, with a thread of its own:
//   record       ONLY the record is handed over, as Gary's information: what the person told, and what the chat itself worked out. No transcript.
//   transcript   the conversation so far, every turn of it, and nothing else: no record, no findings. The way a plain chat keeps its context.
//   mechanical   NO MODEL AT ALL (the owner, 2026-12-11: "a mechanical answer with no llm at all, which we should have as one of the arms"). The chat answers from its record alone: the reading, the reasoner over what was told, and the
//                mechanical words. Everything it says follows from the record, so it is the closed-world reference: what a model adds beyond it is the model's own.
// Every arm is given the SAME messages in the same order, in direct mode (each model is the one that speaks). After a turn each arm's reply is INGESTED into that arm's own thread as that model's words (thread.say with a giver), so the
// fold holds what the model said as meaning, apart from what the person told. The difference between arms is then the difference between their folded belief structures (holograph.mjs), against the first arm as the reference:
// the entities a side brought, the claims by meaning, the claims opposed, the pronouns bound differently, and where each side's claims stand to the person's told record. Nothing here counts words or asks a model whether two texts agree.
//
// What would prove it wrong: two replies that mean the same in different words and are listed as different; a reply that was not ingested before the next turn; an arm that was handed context it was not meant to have (`prompted` keeps the
// exact prompt of every call with the turn, so that can be read off).
import { splitSentences } from "../../Zenodotus/native/adapters/text/spans.js";
import { withModel, withoutModel, recordingPrompts, isRemote } from "./models.mjs";
import { pieces } from "./talk.mjs";
import { modelIs, REMOTE } from "./remote-model.mjs";
import { holographOf, diffOf, standingOf, byEntity, sayFrame } from "./holograph.mjs";
import { makeJudge } from "./penelope-judge.mjs";
import { sayingsOf, askAbout } from "./tie-sayings.mjs";

let readerHeld = null;
const reader = async () => (readerHeld ??= (async () => { const R = await import("../../Zenodotus/native/reading.js"); return R.rowsOfFor("eng"); })());
const split = (x) => splitSentences(x).map((c) => c.text);
export const labelOf = (name) => (modelIs(name).remote ? REMOTE.label : name);
export const CONTEXTS = Object.freeze({ record: "record only (Gary)", transcript: "growing transcript", nominate: "the model nominates, janus reasons", mechanical: "mechanical, no model" });
export const NO_MODEL = "no model";
export const armLabel = (a) => (a.context === "mechanical" ? "The Fold alone · mechanical, no model" : `${labelOf(a.model)} · ${CONTEXTS[a.context] ?? a.context}`);

/** the running totals per arm over the turns so far */
export function summary(turns, arms) {
  return {
    turns: turns.length,
    arms: arms.map((a, i) => {
      const xs = turns.map((t) => t.arms[i]), last = xs.at(-1), vs = i ? turns.map((t) => t.belief.vsReference[i - 1]).filter(Boolean) : [];
      return { label: armLabel(a), answered: xs.filter((x) => x.answered).length, msMean: xs.length ? Math.round(xs.reduce((n, x) => n + x.ms, 0) / xs.length) : 0,
        claims: last?.made.length ?? 0, standing: last?.standing.counts ?? null, entities: last?.entities.length ?? 0, openBindings: last?.bindings.filter((b) => b.open || !b.chat).length ?? 0,
        opposedToReference: i && vs.length ? vs.at(-1).claims.opposed.length : null };
    }),
  };
}

/** makeCompare({ makeThread, arms: [{ model, context }] }) → { id, arms, labels, send(message), turns(), summary() } */
export function makeCompare({ makeThread, arms, id = `compare:${Date.now().toString(36)}` }) {
  const threads = arms.map(() => null), histories = arms.map(() => []), turns = [], snapshots = [], seen = arms.map(() => 0);   // seen: how many model frames each arm held before the turn; snapshots: each turn's belief structures, kept so a verdict can be judged again
  let localChain = Promise.resolve(), judge = null;   // local models run one after another: they share this machine; the remote one runs beside them
  const theJudge = async () => (judge ??= await makeJudge());
  const threadOf = async (i) => (threads[i] ??= await makeThread({}));
  /** the belief structure's verdicts for one turn's snapshot: each arm's standing to the told record, and each arm against the first, by Penelope's judge for the person */
  async function judged(Hs) {
    const J = await theJudge(), standings = []; for (const H of Hs) standings.push(await standingOf(H, J));
    const vsReference = []; for (const H of Hs.slice(1)) vsReference.push(await diffOf(Hs[0], H, J));
    const ties = new Map(); for (const st of standings) for (const x of st.list) for (const t of x.ties ?? []) if (!ties.has(t.id)) ties.set(t.id, { ...t, stands: J.stands(t.id) });
    return { standings, belief: { vsReference, byEntity: byEntity(Hs), told: Hs[0].entities.told, ties: [...ties.values()] } };
  }
  const standingView = (st) => ({ counts: st.counts, linted: st.counts.restates + st.counts.restates_if + st.counts.against + st.counts.implies, spitballing: st.counts.world, open: st.counts.unstated, list: st.list.map(({ f, kind, with: w, why, conditions, offered, nomination }) => ({ claim: sayFrame(f), kind, with: w ? sayFrame(w) : null, why, conditions, offered, nomination: nomination ? { how: nomination.how, with: sayFrame(nomination.with) } : null })) });
  const askedEver = new Set(); let pending = [];   // the ties on offer after the last turn: { id, a, b, asked } — `asked`: the chat has put the question to the person and it is still open, so a bare yes or no answers it
  async function send(message) {
    const text = String(message ?? "").trim(), n = turns.length + 1;
    // THE PERSON'S SAY comes by chatting: this message may answer the question the chat asked about a tie, or state a tie itself (tie-sayings.mjs reads the reader's rows). It is heard before anything is judged.
    const rd = await reader(), heard = [], J0 = await theJudge();
    for (const sy of sayingsOf(rd.rowsOf(text) ?? [], pending)) { if (sy.say === "affirm") J0.accept(sy.id); else J0.refuse(sy.id); const t = pending.find((x) => x.id === sy.id); heard.push({ ...sy, a: t?.a, b: t?.b }); }
    if (heard.length) for (let k = 0; k < snapshots.length; k++) { const j = await judged(snapshots[k]); turns[k].arms.forEach((a, i) => { a.standing = standingView(j.standings[i]); }); turns[k].belief = j.belief; }
    const run = async (i) => {
      const arm = arms[i], label = armLabel(arm), th = await threadOf(i), t0 = Date.now();
      const mech = arm.context === "mechanical", nominate = arm.context === "nominate";
      const { out, calls } = await recordingPrompts(() => (mech ? withoutModel(() => th.turn(text)) : nominate ? withModel(arm.model, () => th.turn(text, { context: "record" })) : withModel(arm.model, () => th.turn(text, { direct: true, context: arm.context, ...(arm.context === "transcript" ? { transcript: histories[i] } : {}) }))));
      const ms = Date.now() - t0, said = String(out?.text ?? ""), answered = (mech || nominate) ? out?.handled !== false && !!said.trim() : out?.voice === "model";
      if (answered) {
        histories[i].push({ you: text, it: said });
        // INGEST: what the arm said enters its own fold as ITS words, apart from what the person told. The mechanical arm quotes the sentences it rests on: those are the person's, already held, and are taken out first.
        let body = said; if (mech || nominate) for (const e of out?.evidence ?? []) if (e?.text) body = body.split(`“${e.text}”`).join("").split(e.text).join("");
        const sentences = pieces(body, split).flatMap((p) => p.parts).map((s) => s.trim()).filter(Boolean);
        if (sentences.length) await th.say(sentences.join(" "), { given: label });
      }
      const H = holographOf(th), fresh = H.made.slice(seen[i]);
      seen[i] = H.made.length;
      return { H, view: { label, model: mech ? NO_MODEL : arm.model, context: arm.context, remote: !mech && isRemote(arm.model), text: said, answered, gap: out?.gap ?? null, ms,
        added: fresh.map(sayFrame), made: H.made.map(sayFrame), entities: H.entities.model, bindings: H.bindings, prompted: calls } };
    };
    const results = await Promise.all(arms.map((a, i) => {
      if (a.context !== "mechanical" && isRemote(a.model)) return run(i);
      const p = localChain.then(() => run(i)); localChain = p.catch(() => {}); return p;
    }));
    const Hs = results.map((r) => r.H), { standings, belief } = await judged(Hs);
    results.forEach((r, i) => { r.view.standing = standingView(standings[i]); });
    // WHERE A VERDICT TURNS ON A TIE THE PERSON HAS NOT YET SAID ANYTHING ABOUT, THE CHAT ASKS, in the conversation, once; the next message is the answer
    // a question stays OPEN until the person answers it (an answer the reader marks neither way leaves it open, and it is not asked twice); a bare yes or no answers the questions that are open
    const undecided = belief.ties.filter((t) => t.stands === "unsaid"), asks = undecided.filter((t) => !askedEver.has(t.id)).map((t) => ({ id: t.id, a: t.a, b: t.b, question: askAbout(t) }));
    asks.forEach((q) => askedEver.add(q.id));
    pending = undecided.map((t) => ({ id: t.id, a: t.a, b: t.b, asked: askedEver.has(t.id) }));
    const turn = { n, message: text, arms: results.map((r) => r.view), belief, heard, asks };
    turns.push(turn); snapshots.push(Hs); return turn;
  }
  return { id, arms, labels: arms.map(armLabel), send, turns: () => turns, summary: () => summary(turns, arms) };
}
