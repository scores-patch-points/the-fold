// native/chat/story-ask.mjs — "WRITE ME A STORY ABOUT HIM", asked plainly. The request is recognized, who "him" is is found in what was told (the reading
// chain, or the one being it can be; two candidates are asked about the way a person would), and Penelope's story organ proposes and gates (organs/story.mjs).
// What comes back is fiction and says so; it is never read into the thread as something told.
// DECLARED, typed in, English: the request is a first-word verb with "story" or "tale" as its thing and an "about".
// TWO MODES OF OUTPUT (owner 2026-12-05: "we can have modes of output, grounded vs creative"): every reply is grounded unless it says mode "creative"; only
// a request to make something sets it. The mode is named on the reply's source line, drawn like any other.
//   env: as the mouth (FOLD_MOUTH names the local model; none means the empty slots are named instead)
import path from "node:path"; import { pathToFileURL } from "node:url";
import { beings, claims as eotClaims } from "./eot-claims.mjs";
import { bindFromChain } from "./chain-who.mjs";
import { makeGary } from "../../Zenodotus/native/organs/gary.js";
import { modelName } from "./models.mjs";

const low = (w) => String(w ?? "").toLowerCase();
/** storyAsk(rows) -> the row the story is to be about, or null */
export function storyAsk(rows) {
  const words = (rows ?? []).filter((x) => x.upos !== "PUNCT"); if (!words.length || words[0].upos !== "VERB") return null;
  const story = words.find((x) => ["story", "tale"].includes(low(x.lemma))); if (!story) return null;
  const at = words.findIndex((x) => x.id > story.id && low(x.lemma) === "about"); if (at < 0) return null;
  return words.slice(at + 1).find((x) => ["PRON", "NOUN", "PROPN"].includes(x.upos)) ?? null;
}
/** anotherAsked(rows) — "tell me another one": a command for one more of what was just made. DECLARED, English: a first-word verb and "another". */
export const anotherAsked = (rows) => { const w = (rows ?? []).filter((x) => x.upos !== "PUNCT"); return w[0]?.upos === "VERB" && w.some((x) => low(x.lemma) === "another"); };
let LOADED = null;
async function load(dir) {
  process.env.PHAROS_LIB ??= pathToFileURL(path.join(process.env.PHAROS_REPO ?? process.env.PHAROS_HOME, "lib", "pharos.mjs")).href;
  const at = (home, f) => import(pathToFileURL(path.join(process.env[home], f)).href);
  const [S, C, W, P] = await Promise.all([at("PENELOPE_HOME", "organs/story.mjs"), at("JANUS_HOME", "native/organs/clauses.mjs"), at("JANUS_HOME", "native/organs/word-ties.mjs"), import(process.env.PHAROS_LIB)]);
  return { S, C, W, P, h: P.open("fold-fiction", { dir, writer: "penelope" }) };
}
const local = (name) => async (messages, seed) => { const r = await fetch(`${process.env.FOLD_MOUTH_URL ?? "http://127.0.0.1:11434"}/api/chat`, { method: "POST", signal: AbortSignal.timeout(90000), body: JSON.stringify({ model: name, messages, stream: false, options: { temperature: 0.8, num_predict: 60, seed } }) }); return (await r.json()).message?.content; };

/** storyReply(message, { parse, cast, refForms, rowsOf, dir }) -> a reply, or null when no story was asked for */
export async function storyReply(message, { parse, cast, refForms, rowsOf, dir }) {
  const rows = rowsOf(message), about = storyAsk(rows); if (!about) return null;
  const answer = (text, trace) => ({ type: "story", mode: trace.fiction ? "creative" : "grounded", handled: true, question: message, text, trace: [{ step: "story", ...trace }], cites: [], evidence: [] });
  if (!parse.length) return answer("I don't know anyone to write about yet. Tell me a little about them first.", { gap: "nothing_told" });
  // the request is read as the next sentence, so the reading chain binds its pronoun and any the thread had left unbound in what was told
  const order = Math.max(...parse.map((p) => p.order)) + 1, probe = { mentionOf: { ...cast.mentionOf }, referents: cast.referents, edges: cast.edges };
  await bindFromChain([...parse, { order, text: message, rows }], probe, { dir: path.join(dir, "who") }).catch(() => {});
  const who = beings(parse, probe);
  // who the story is about is a being's address; its word is only for saying and asking
  let found;
  if (about.upos !== "PRON") found = who.allByHead(about.lemma);
  else {
    found = [probe.mentionOf[`${order}.${about.id}`] ? beings([...parse, { order, text: message, rows }], probe).at(order, about.id) : null].filter(Boolean);
    const at = (pick) => [...new Set(parse.flatMap((p) => p.rows.filter(pick).map((x) => who.at(p.order, x.id))).filter(Boolean))];
    if (!found.length) found = at((x) => x.upos === "PRON" && ["he", "she"].includes(low(x.lemma)));
    if (!found.length) found = at((x) => String(x.deprel).startsWith("nsubj") && x.upos !== "PRON");
  }
  if (!found.length) return answer(`I'm not sure who you mean by “${about.form}”. Tell me about them first.`, { gap: "unknown_referent" });
  const names = found.map((a) => who.head(a) ?? low(about.lemma));
  if (found.length > 1) return answer(`When you say “${about.form}”, do you mean the ${names.slice(0, -1).join(", the ")} or the ${names.at(-1)}?`, { gap: "two_candidates", referents: found });
  const hero = found[0], heroWord = names[0];
  const L = await (LOADED ??= load(dir));
  const readNew = (text) => eotClaims(L.C.clausesOf, who, { rows: rowsOf(text) ?? [], text });
  const told = parse.flatMap((p) => eotClaims(L.C.clausesOf, who, p));
  const mine = told.filter((c) => c.refs.includes(hero));
  if (!mine.length) return answer(`I haven't been told anything about the ${heroWord} yet.`, { gap: "nothing_about", hero });
  const event = mine.at(-1), other = mine.flatMap((c) => c.refs).find((a) => a !== hero && who.head(a)) ?? null;
  const toldWords = new Set(parse.flatMap((p) => p.rows.map((x) => low(x.lemma))));
  const opposite = async (a, b) => { try { return L.W.wordnetTies([["verb", a, b]])[`verb|${a}|${b}`]?.r === "opposite"; } catch { return false; } };
  const slots = L.S.slotsFor({ hero: heroWord, heroRef: hero, thing: other ? who.head(other) : null, thingRef: other, event: { pred: event.pred, sentence: event.sentence } });
  // much told about them is folded into who did what, as everywhere the small model is handed something large
  let sources = [...new Set(mine.map((c) => c.sentence))];
  if (sources.join(" ").length > 400) sources = mine.slice(-12).map((c) => `${Object.values(c.says ?? {}).join(", ")}: ${c.deny ? "not " : ""}${c.pred}`);
  const before = L.P.fold(L.h, {}).entries.filter((e) => e.kind === "story_offered").length;   // asked again, other tries are drawn
  const r = await L.S.tell({ from: before, slots, sources, told, toldWords, read: readNew, opposite, model: modelName() ? local(modelName()) : null, gary: makeGary({}), P: L.P, h: L.h });
  // the invented sentences are kept with who they are about, as addresses
  if (!r.kept.length) return answer(`I couldn't make up a story about the ${heroWord} that holds together with what you told me. What I'd need: ${r.empty.map((s) => s.empty).join("; ")}.`, { gap: "no_slot_filled", hero });
  // the "why" sentence tends to repeat what was told before its "because": only the new part is told
  const told_ = event.sentence.replace(/[.!?]+$/, ""), tidy = (t) => (t.startsWith(`${told_} because`) ? `That happened ${t.slice(told_.length + 1)}` : t); // regex-ok: the end mark of a sentence
  return answer(`Here's one about the ${heroWord}.\n\n${r.kept.map((k) => tidy(k.text)).join(" ")}`, { fiction: true, hero, kept: r.kept.map((k) => k.slot), empty: r.empty.map((s) => s.id) });
}
