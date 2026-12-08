// native/chat/mouth-voice.mjs — A LOCAL MODEL, OFF UNLESS ASKED FOR (FOLD_MOUTH=<model>), may word what the fold already decided, or nominate a thought; what
// reaches the person is what Penelope's gate passes (penelope organs/mouth.mjs). The chat is otherwise model-less and answers exactly as it did. Any missing
// piece (janus, penelope, a model that does not answer, a refused wording) leaves the fold's own reply.
//   env: FOLD_MOUTH, FOLD_MOUTH_URL (default the local ollama), PENELOPE_HOME, JANUS_HOME, PHAROS_REPO, FOLD_SUPPORT_AUX, WORDNET_ZIP (for thoughts)
import path from "node:path"; import { pathToFileURL } from "node:url";
import { beings, claims as eotClaims, mostly } from "./eot-claims.mjs";
import { makeGary } from "../../Zenodotus/native/organs/gary.js";
import { manner } from "./manner.mjs";
import { modelName } from "./models.mjs";

const MANNERS = new Map();
const embed = async (texts) => { const r = await fetch(`${process.env.FOLD_MOUTH_URL ?? "http://127.0.0.1:11434"}/api/embed`, { method: "POST", signal: AbortSignal.timeout(60000), body: JSON.stringify({ model: process.env.FOLD_EYE_EMBED ?? "nomic-embed-text", input: texts, keep_alive: "30m" }) }); return (await r.json()).embeddings; };

let LOADED = null;
async function load(dir) {
  const at = (home, f) => import(pathToFileURL(path.join(process.env[home], f)).href);
  process.env.PHAROS_LIB ??= pathToFileURL(path.join(process.env.PHAROS_REPO ?? process.env.PHAROS_HOME, "lib", "pharos.mjs")).href;
  const E = await at("PENELOPE_HOME", "organs/second-eye.mjs");
  const [M, C, W, P] = await Promise.all([at("PENELOPE_HOME", "organs/mouth.mjs"), at("JANUS_HOME", "native/organs/clauses.mjs"), at("JANUS_HOME", "native/organs/word-ties.mjs"), import(process.env.PHAROS_LIB)]);
  return { M, E, C, W, P, h: P.open("fold-demo", { dir, writer: "penelope" }) };
}
const model = (name) => async (messages, seed = null, temperature = null) => { const r = await fetch(`${process.env.FOLD_MOUTH_URL ?? "http://127.0.0.1:11434"}/api/chat`, { method: "POST", signal: AbortSignal.timeout(90000), body: JSON.stringify({ model: name, messages, stream: false, options: seed === null ? { temperature: temperature ?? 0, num_predict: 70, seed: 1 } : { temperature: temperature ?? 0.7, num_predict: 90, seed } }) }); return (await r.json()).message?.content?.split(" ").filter(Boolean).join(" ").trim(); };
const CONTENT = new Set(["NOUN", "PROPN", "VERB", "ADJ", "ADV", "NUM"]);

/** voice(r, question, { parse, cast, refForms, rowsOf, dir }) -> the reply, worded by the model only where the gate passed */
export async function voice(r, question, { parse, cast, refForms, rowsOf, dir, persona = null, onPart = null }) {
  const name = modelName(); if (!name || !r) return r;
  const yes = r.type === "answer" && r.text?.startsWith("Yes: you told me"), no = r.type === "answer" && r.text?.startsWith("No: you told me"), unsaid = r.handled === false && String(question).trim().endsWith("?");
  const heard = r.type === "read" || r.text === "Noted." || r.text === "Okay.";   // being told something: no more "Noted." if the model can say it better and pass
  if (!yes && !no && !unsaid && !heard) return r;
  // a reply that shows what was told is not reworded: "I don't know, but ..." in front of the answer was the model's, and wrong
  if (r.gap === "in_ground") return r;
  try {
    LOADED ??= load(dir); const { M, E, C, W, P, h } = await LOADED;
    // the part of a chosen persona's prompt that bears on this moment, and nothing else of it
    let how = null; if (persona?.instructions?.length) { try { how = await manner({ persona, kind: yes || no ? "verdict" : unsaid ? "unsaid" : "told", message: question, embed, gary: makeGary({}), cache: MANNERS }); } catch (e) { how = { lines: [], gap: String(e?.message ?? e).slice(0, 120) }; } }
    const style = how?.lines?.length ? { from: how.from, lines: how.lines } : null;
    const noted = (x) => (how ? { ...x, trace: [...(x.trace ?? []), { step: "manner", from: how.from ?? null, taken: how.lines.length, of: how.of ?? 0, ...(how.gap ? { gap: how.gap } : {}) }] } : x);
    const who = beings(parse, cast);
    const names = (cast?.referents ?? []).flatMap((x) => (x.forms ?? []).flatMap(([f]) => String(f).split(" ")));
    const told = parse.flatMap((p) => eotClaims(C.clausesOf, who, p)).map((c) => ({ ...c, words: [...c.words, ...names] }));
    const read = (text) => eotClaims(C.clausesOf, who, { rows: rowsOf(text) ?? [], text });
    if (yes || no) {
      const sources = [...new Set((r.evidence ?? []).map((e) => e.text).filter(Boolean))].slice(0, 2);
      const means = parse.filter((p) => sources.includes(p.text)).flatMap((p) => p.rows.filter((x) => x.upos === "PRON" && cast?.mentionOf?.[`${p.order}.${x.id}`]).map((x) => `“${x.form}” means ${(refForms(cast.mentionOf[`${p.order}.${x.id}`]) ?? [])[0]}.`));
      const said = await M.speak({ question, style, verdict: yes ? "yes" : "no", sources, who: means, fallback: r.text, told, read, model: model(name), gary: makeGary({}), P, h });
      const trace = [...(r.trace ?? []), { step: "mouth", by: said.by, why: said.why }];
      return noted(said.by === "model" ? { ...r, text: `${said.text} You told me “${sources[0]}”`, trace } : { ...r, trace });
    }
    // a synonym a giver lists (WordNet, same synset) may stand for a told word
    const synonym = async (w, ok) => { try { const t = W.wordnetTies(["verb", "noun"].flatMap((pos) => ok.slice(0, 40).filter((o) => o !== w).map((o) => [pos, w, o]))); return Object.values(t).some((x) => x.r === "same"); } catch { return false; } };
    if (heard) {
      // a greeting or a remark is not read into the thread: it is then answered from the message itself
      const read_ = parse.filter((p) => String(question).includes(p.text)).map((p) => p.text), mine = read_.length ? read_ : [String(question)];
      const means = parse.filter((p) => mine.includes(p.text)).flatMap((p) => p.rows.filter((x) => x.upos === "PRON" && cast?.mentionOf?.[`${p.order}.${x.id}`]).map((x) => `“${x.form}” means ${(refForms(cast.mentionOf[`${p.order}.${x.id}`]) ?? [])[0]}.`));
      // LARGE CONTENT IS NEVER HANDED WHOLE to the small model (its window is small and it loses the rest without saying): it gets who did what, about those the
      // text is mostly about, and the person's message is named as long. The gate still checks what is said against everything told.
      const large = String(question).length > E.DIALS.large, folded = large ? (() => { const all = told.filter((c) => mine.includes(c.sentence)); return E.fold(all, mostly(all)); })() : null;
      // what the sentence leaves open: its main action was done and nobody is named as doing it (read off the parse; "by" is declared English). Nothing open, no question.
      const unnamed = parse.filter((p) => mine.includes(p.text)).some((p) => p.rows.some((v) => v.head === 0 && v.upos === "VERB"
        // something that HAPPENED ("was signed"), not how a thing is ("is broken"): only a past passive helper says someone did it
        && p.rows.some((c) => c.head === v.id && c.deprel === "aux:pass" && String(c.feats ?? "").split("|").includes("Tense=Past"))
        && !p.rows.some((c) => c.head === v.id && (c.deprel === "obl:agent" || (String(c.deprel).split(":")[0] === "obl" && p.rows.some((m) => m.head === c.id && m.deprel === "case" && String(m.form).toLowerCase() === "by"))))));
      const said = await M.freely({ onPart, open: unnamed ? "who" : null, style, kind: "told", message: question, shown: large ? "(a long text; what it holds is above)" : null, sources: large ? ["It was long. In short, who did what in it:", ...folded] : [...mine, ...means], fallback: r.text, told, read, known: names, synonym, model: model(name), gary: makeGary({}), P, h });
      return noted({ ...r, text: said.text, trace: [...(r.trace ?? []), { step: "mouth", by: said.by, why: said.why, tries: said.tries }] });
    }
    const asked = read(question)[0]; if (!asked) return r;
    const tie = async (a, b) => { try { const x = W.wordnetTies([["verb", a, b]])[`verb|${a}|${b}`]?.r; return ["same", "narrower", "broader"].includes(x) ? `WordNet (${x})` : null; } catch { return null; } };
    const t = await M.think({ asked, told, model: model(name), tie, gary: makeGary({}), P, h });
    // what was told that bears on the question: the sentences sharing a participant with it
    const parts = new Set(Object.values(asked.roles).filter((a) => !a.startsWith("event:")));
    const near = [...new Set(told.filter((c) => c.refs.some((a) => parts.has(a))).map((c) => c.sentence))].slice(-2);
    const hint = t.guess ? `A dictionary lists “${asked.pred}” together with a word they used.` : null;
    const fallback = near.length && r.gap !== "in_ground" ? `${r.text} What you did tell me: ${near.map((x) => `“${x}”`).join(" ")}${t.guess ? ` When you say “${asked.pred}”, do you mean “${t.near}”?` : ""}` : r.text;
    const said = await M.freely({ onPart, style, kind: "unsaid", message: question, sources: near, hint, fallback, told, read, known: [...names, ...(read(question).flatMap((c) => c.words))], synonym, model: model(name), gary: makeGary({}), P, h });
    return noted({ ...r, text: said.text, trace: [...(r.trace ?? []), { step: "mouth", by: said.by, why: said.why, tries: said.tries }, { step: "mouth_thought", passed: !!t.guess, why: t.why }] });
  } catch (e) { return { ...r, trace: [...(r.trace ?? []), { step: "mouth", ok: false, gap: String(e?.message ?? e).slice(0, 160) }] }; }
}
