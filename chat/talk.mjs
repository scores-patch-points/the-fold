// talk.mjs — THE MODEL DOES THE TALKING; WHAT IS STATED AS FACT IS NOT ITS TO STATE (the owner, 2026-12-08: "a general chatbot and one that tells the
// truth at the same time"). Open talk, advice, writing and reactions are worded by the small local model, marked as its own, and checked sentence by
// sentence on the reader's rows before they are shown: no experiences or body of its own, no fact about the world carrying a name or a number nobody
// gave, no claim about the person or their people that they did not tell. What a check refuses is dropped; if nothing is left the chat's own reply stands.
// What kind of reply a message calls for is read off its marks; where they do not settle it the model's guess steers (a thought, never a claim).
//   TYPED GAP: a plain general statement with no name and no number ("cats hate water") passes: it is marked as the model's talk, not checked.
import { chat, modelName, BUDGET, withModel } from "./models.mjs";
import { isRemote, modelIs, REMOTE } from "./remote-model.mjs";
import { minimalBrief, chooseModel, escalateTo } from "./prompt-stack.mjs";
import { createTaint, gradeRequest } from "../fold-chat-seal.js";
import { createDeid } from "../fold-chat-deid.js";

const low = (r) => String(r?.lemma ?? r?.form ?? "").toLowerCase();
const feats = (r) => String(r?.feats ?? "").split("|");
const first = (r) => (r.upos === "PRON" || r.upos === "DET") && feats(r).includes("Person=1") && !feats(r).includes("Number=Plur");
const you = (r) => (r.upos === "PRON" && (feats(r).includes("Person=2") || low(r) === "you"));

// ---- DECLARED, typed in, English: the few words each shape and each check is read by
const MODALS = new Set(["can", "could", "will", "would", "may", "might", "shall", "should", "must"]);
const ADVICE_NOUNS = new Set(["tip", "idea", "advice", "suggestion", "recommendation", "way", "option"]);
const TELLING = new Set(["tell", "explain", "describe", "define"]);
// what a program may say of itself: that it can, thinks, hopes or is sorry. Anything else said with "I" is a life it does not have.
const SELF_STANCE = new Set(["understand", "see", "hope", "think", "imagine", "suggest", "recommend", "wonder", "appreciate", "mean", "wish", "help", "guess", "say", "agree", "bet", "suppose"]);
const SELF_IS = new Set(["program", "assistant", "ai", "model", "here", "sorry", "glad", "happy", "curious", "sure", "afraid", "ready", "computer", "software", "chatbot", "tool"]);
// asked what the program IS or CAN REACH: answered from what is running, never by the model
const SELF_WORDS = new Set(["model", "person", "human", "real", "ai", "bot", "robot", "program", "computer", "machine", "chatbot"]);
const REACH = new Set(["look", "search", "browse", "access", "remember", "hear", "connect", "open"]);
const OPINION = new Set(["like", "love", "enjoy", "think", "feel", "prefer", "have", "dream", "want"]);

/** shapeOf(rows of the message, { act }) -> "self" | "reach" | "make" | "advice" | "about-me" | "social" | null (null: the marks do not call for talk) */
export function shapeOf(rows, { act = null } = {}) {
  const words = rows.filter((r) => r.upos !== "PUNCT"); if (!words.length) return null;
  const root = words.find((r) => r.head === 0) ?? words[0];
  const kids = (v) => words.filter((r) => r.head === v?.id);
  const modal = (v) => kids(v).some((r) => r.upos === "AUX" && MODALS.has(low(r)));
  const asks = rows.at(-1)?.form === "?";
  const lastStop = rows.slice(0, -1).map((r) => r.form).lastIndexOf("."), tail = words.filter((r) => rows.indexOf(r) > lastStop);   // the last sentence is what is asked
  const youSubject = words.find((r) => you(r) && String(r.deprel).startsWith("nsubj"));
  const itsVerb = youSubject ? words.find((v) => v.id === youSubject.head) : null;
  if (asks && youSubject && (words.some((r) => SELF_WORDS.has(low(r))) || (low(root) === "who"))) return "self";
  if (asks && youSubject && itsVerb && low(itsVerb) === "do" && words.some((r) => low(r) === "what")) return "help";   // "what can you do?"
  if (asks && youSubject && itsVerb && REACH.has(low(itsVerb))) return "reach";
  const youAsked = youSubject && modal(itsVerb) ? itsVerb : null;   // "can you ...", "would you ..."
  const imperative = feats(root).includes("Mood=Imp") || (root.upos === "VERB" && feats(root).includes("VerbForm=Inf") && !kids(root).some((r) => String(r.deprel).startsWith("nsubj")) && words[0] === root);
  const verb = youAsked ?? (imperative ? root : null);
  // to be made or done. Asked to TELL or EXPLAIN, only a thing to be made ("a joke", "a story") is made; the rest is asked of a source.
  if (verb && !(TELLING.has(low(verb)) && !kids(verb).some((r) => r.deprel === "obj" && kids(r).some((d) => d.upos === "DET" && ["a", "an"].includes(low(d)))))) return "make";
  // what to do: "what should I ...", "how do I ...", "any tips", "a good way to ..."
  const mine = tail.some((r) => first(r) && String(r.deprel).startsWith("nsubj"));
  const should = tail.some((r) => r.upos === "AUX" && ["should", "could", "can", "might"].includes(low(r)));
  const how = tail.some((r) => low(r) === "how") && tail.some((r) => low(r) === "do");
  if (asks && mine && (should || how)) return "advice";
  if (asks && tail.some((r) => r.upos === "NOUN" && ADVICE_NOUNS.has(low(r)))) return "advice";
  // asked of the program itself: what it likes or thinks, or a question-word question about "you" or about something of "yours" (UD marks, any language)
  const questionWord = words.some((r) => feats(r).some((f) => f.startsWith("PronType=") && f.includes("Int")));
  if (asks && youSubject && (OPINION.has(low(root)) || questionWord)) return "about-me";
  if (asks && questionWord && words.some((r) => feats(r).includes("Person=2") && feats(r).includes("Poss=Yes"))) return "about-me";
  if (act === "social") return "social";
  return null;
}

/** the model's guess at what a message wants, for when its marks do not say: "advice" | "write_something" | "small_talk" | "world_fact" | ... or null */
export async function thoughtOf(message, before = "") {
  if (!modelName()) return null;
  const kinds = ["recall_from_this_chat", "world_fact", "advice", "write_something", "small_talk", "about_the_assistant", "calculation"];
  try {
    const out = await chat([{ role: "user", content: `You sort a message someone sent to a chat assistant. wants: recall_from_this_chat = asks about something the person said earlier; world_fact = asks for facts about the world; advice = asks what to do or how; write_something = asks you to write or reword text; small_talk = greeting, feelings, chatting; about_the_assistant = asks about you; calculation = arithmetic, dates, units.\n\n${before ? `Said just before: ${before}\n` : ""}Message: ${message}` }],
      { temperature: 0, maxTokens: 20, seed: 1, timeout: BUDGET.nominate, format: { type: "object", properties: { wants: { type: "string", enum: kinds } }, required: ["wants"] } });
    return JSON.parse(out).wants ?? null;
  } catch { return null; }
}

/** the model's guess whether a message asks after the program itself ("what's up?", "¿qué tal?"): marks cannot say, and no list of greetings is typed in. It steers
 *  which instruction the model is given and states nothing. EXPLORATORY (2026-12-08, gemma2:2b, messages written by hand, 7 languages): 14 of 14 such
 *  taken as such, 1 of 12 others ("how was it?", which the marks rule out first). TYPED GAP: when it says no, a greeting can still be answered as if the
 *  program had a day ("not much"): no mark in such a reply says it speaks of itself, so the talk check cannot catch it. */
export async function asksAfterYou(message) {
  if (!modelName()) return false;
  try {
    const out = await chat([{ role: "user", content: `A person sent this message to a computer program: ${JSON.stringify(message)}\nIs the message asking the program how it is, what is new with it, or how its day or life has been?` }],
      { temperature: 0, maxTokens: 20, seed: 1, timeout: BUDGET.nominate, format: { type: "object", properties: { a: { type: "string", enum: ["yes", "no"] } }, required: ["a"] } });
    return JSON.parse(out).a === "yes";
  } catch { return false; }
}

const SYSTEM = (model) => `You are the voice of The Fold, a chat program running on the person's own computer, using the language model ${model}. You are not a person: you have no body, no past and no experiences, and you never claim any. You cannot browse or look anything up in this reply.
Answer in plain text, warm and direct, and short: a few sentences, or a short list. No headings, no bold.
State no fact about the world that you are not sure of, and add no names, dates or figures the person did not give. Never invent anything about the person or the people they mention.`;
const ASK = Object.freeze({
  make: "Do what the person asks. If they ask for a message or other writing, give the text itself, ready to use, with [square brackets] for any detail you were not given. If they ask you to reword something, keep its meaning and who is asking whom.",
  advice: "Give a few practical suggestions that fit what they said. If you need to know one thing first, ask it at the end.",
  social: "Reply as a good listener would: one to three sentences, taking up what they said. You may ask one friendly question.",
  "about-me": "The person asks about you. Say honestly, in one short sentence, that as a program you have no days, feelings or tastes of your own, then turn to them with a question.",
  told: "The person just told you something about their life. Reply with one short, natural sentence that takes it in, as a friend would. Do not offer help, and do not guess what they need or what happens next.",
});

const bare = (t) => String(t ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ");   // regex-ok: letters and digits apart, any script
/** the draft's lines and sentences, markup stripped (the screen shows plain text) */
export function pieces(text, split) {
  const lines = String(text ?? "").split("\n").map((l) => l.split("**").join("").trimEnd());
  return lines.map((line) => {
    const t = line.trim(); if (!t) return { line, parts: [] };
    const mark = ["* ", "- ", "• "].find((m) => t.startsWith(m)), body = mark ? t.slice(mark.length) : t;
    return { bullet: mark ? "• " : "", parts: split(body) };
  });
}

/** why a sentence may not be shown, or null. said: the words the person has typed in this chat (lower case); names: the people and things they told of */
export function refusal(rows, { said, names = new Set(), shape, universal = false }) {
  const words = rows.filter((r) => r.upos !== "PUNCT"); if (!words.length) return null;
  if (shape === "make") return null;   // a draft speaks as whoever sends it; it is shown as a draft to be checked
  // in a language the English lists below do not cover, only the universal marks are checked: a past life of its own, and a name or figure nobody gave
  if (universal) {
    if (words.some((r) => first(r) && String(r.deprel).startsWith("nsubj")) && words.some((r) => feats(r).includes("Tense=Past") && feats(r).includes("Person=1"))) return "a life or experience of its own";
    if (rows.at(-1)?.form !== "?" && words.some((r) => (r.upos === "PROPN" || r.upos === "NUM") && !said.has(String(r.form).toLowerCase()) && !said.has(low(r)))) return "a name or a figure nobody gave, stated as fact";
    return null;
  }
  const question = rows.at(-1)?.form === "?";
  const at = (id) => words.find((r) => r.id === id);
  const kids = (v) => words.filter((r) => r.head === v?.id);
  const modal = (v) => kids(v).some((r) => r.upos === "AUX" && MODALS.has(low(r)));
  // a life of its own
  for (const s of words.filter((r) => first(r) && String(r.deprel).startsWith("nsubj"))) {
    const v = at(s.head); if (!v || modal(v)) continue;
    // a denial claims no life: "I don't have days", "I am not a person"
    if (kids(v).some((r) => feats(r).includes("Polarity=Neg") || ["not", "n't", "never"].includes(low(r)))) continue;
    if (v.upos === "VERB") { if (!SELF_STANCE.has(low(v)) || feats(v).includes("Tense=Past")) return "a life or experience of its own"; }
    else if (!SELF_IS.has(low(v))) return "something about itself it cannot be";
  }
  const denial = words.some((r) => feats(r).includes("Polarity=Neg") || ["not", "n't", "never", "no"].includes(low(r)));
  if (!denial && words.some((r) => r.deprel === "nmod:poss" && first(r))) { const o = at(words.find((r) => r.deprel === "nmod:poss" && first(r)).head); if (o && !["question", "suggestion", "advice", "tip", "guess", "idea", "best", "condolence", "sympathy", "apology"].includes(low(o))) return "something of its own it cannot have"; }
  if (question) return null;
  const root = words.find((r) => r.head === 0) ?? words[0];
  const hedged = modal(root) || words.some((r) => ["if", "maybe", "perhaps", "might", "may", "seem", "sound", "probably", "likely"].includes(low(r)));
  const order = feats(root).includes("Mood=Imp") || (root.upos === "VERB" && !kids(root).some((r) => String(r.deprel).startsWith("nsubj")));
  if (hedged || order) return null;
  const told = (r) => said.has(low(r)) || said.has(String(r.form).toLowerCase());
  // a fact about the world that carries a name or a figure nobody gave
  if (words.some((r) => (r.upos === "PROPN" || r.upos === "NUM") && !told(r))) return "a name or a figure nobody gave, stated as fact";
  // a claim about the person, or about someone they told of, read off the claim's OWN verb (a warm opening used to excuse what followed it: "That's cool,
  // you'll need it for that project"). A feeling ("you must be tired") or a suggestion ("you can bring it") is no claim; "you will" is one.
  const claims = words.filter((r) => String(r.deprel).startsWith("nsubj") && (you(r) || names.has(low(r)))).map((r) => at(r.head)).filter((v) => v
    && !kids(v).some((r) => r.upos === "AUX" && MODALS.has(low(r)) && low(r) !== "will") && !["be", "sound", "seem"].includes(low(v)) && v.upos !== "ADJ");
  if (claims.length && words.some((r) => ["NOUN", "VERB", "PROPN", "ADJ"].includes(r.upos) && !told(r))) return "a claim about you or your people that you did not make";
  return null;
}

// WHAT THE MODEL IS HANDED IS WHAT THE MESSAGE IS ABOUT (found 2026-12-08: asked "How are you today?" after a horse had been told of, it was handed that
// sentence and the turns about it, and answered "I do not experience selling a horse"; "how do I cook rice?" got "Selling a horse is a big deal"). A small
// model talks about whatever it is given. So, read off the reader's marks, in any language it reads:
//   about something told   a person pointed at ("he", "they"), or a thing or name said before     -> what was told, and the earlier turns
//   follows on             points at what was just said ("that", "sold it"), answers the chat's
//                          question, or is a few words after the model's own talk                 -> the last exchange only
//   on its own             anything else                                                          -> nothing earlier
// A subject "it" (neuter) points at nothing here ("how's it going?"), nor does a bare time word ("today"). A draft to be written keeps what it had.
const words = (t) => String(t ?? "").toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);   // regex-ok: letters and digits apart, any script
const timeWord = (r) => String(r?.deprel) === "obl:unmarked" || String(r?.deprel) === "obl:tmod";
const neuterSubject = (r) => feats(r).includes("Gender=Neut") && String(r.deprel).startsWith("nsubj");
const thirds = (rows) => rows.filter((r) => r.upos === "PRON" && feats(r).includes("Person=3") && !String(r.deprel).startsWith("expl"));
/** pointsAtTold(rows, sentences said before) -> a person is pointed at, or a thing or name said before is named */
export function pointsAtTold(rows, saidBefore) {
  const before = new Set(saidBefore.flatMap(words));
  return thirds(rows).some((r) => !feats(r).includes("Gender=Neut")) || rows.some((r) => (r.upos === "NOUN" || r.upos === "PROPN") && !timeWord(r) && (before.has(low(r)) || before.has(String(r.form).toLowerCase())));
}
/** bearsOn(rows of the message, history, told) -> { history, told }: what of the earlier chat the message is about */
export function bearsOn(rows, history = [], told = []) {
  const content = rows.filter((r) => r.upos !== "PUNCT"), last = history.at(-1);
  if (pointsAtTold(content, [...told, ...history.map((h) => h.you)])) return { history, told };
  const demonstrative = content.some((r) => r.upos === "PRON" && feats(r).includes("PronType=Dem"));   // a bare "that"; "this evening" is now, and "that canoe" is caught by its noun
  const answering = !!last && String(last.it).trim().endsWith("?") && rows.at(-1)?.form !== "?";
  const follows = demonstrative || answering || thirds(content).some((r) => !neuterSubject(r)) || (last?.voice === "model" && content.length <= 3);
  return { history: follows ? history.slice(-1) : [], told: [] };
}

/** the remote is only asked when the person's privacy door lets it be and its own listing holds the one remote model (opencode.available). */
async function frontierAvailable() {
  if (process.env.FOLD_REMOTE === "0") return { ok: false, why: "the remote model is switched off (FOLD_REMOTE=0)" };
  try { const O = await import("./opencode.mjs"); return await O.available(); } catch (e) { return { ok: false, why: String(e?.message ?? e).slice(0, 80) }; }
}

/** chosenModel(message, rows, current) -> { model, layer, why }: the escalation call site. The message is read off the reader's marks (escalateTo);
 *  only a frontier message, with the remote available, leaves the local model. Injected `available` is for a caller that has already asked the door. */
export async function chosenModel(message, rows, current = modelName(), { available = frontierAvailable } = {}) {
  const want = escalateTo(message, rows);
  if (want.layer !== "frontier" || isRemote(current)) return chooseModel({ message, rows, current, remote: REMOTE.name, remoteAvailable: isRemote(current) });
  const a = await available();
  return chooseModel({ message, rows, current, remote: REMOTE.name, remoteAvailable: !!a.ok });
}

/** talk({ message, shape, history: [{ you, it }], told: [sentences], names, rowsOf, split, persona, onPart }) -> { ok, text, refused: [{ text, why }], model } */
export async function talk({ message, shape, history = [], told = [], names = new Set(), rowsOf, split, persona = null, onPart = null, generate = chat, language = null, found = null, window = 8, available = frontierAvailable }) {
  if (!modelName()) return { ok: false, why: "no model" };
  if (shape === "chat") return chatTalk({ message, model: modelName(), history, told, persona, onPart, generate, language, found, window, rowsOf });
  // the call site of the escalation spine: a message the local layer cannot settle goes to the frontier when the remote is available.
  const pick = await chosenModel(message, rowsOf ? rowsOf(message) ?? [] : [], modelName(), { available });
  const given = shape === "make" ? { history, told } : bearsOn(rowsOf(message) ?? [], history, told);   // `told` and `history` whole still say which names and figures are the person's own (below)
  const localTold = given.told.slice(-8), briefTold = rowsOf ? minimalBrief(message, told, { rowsOf }).told.map((t) => (typeof t === "string" ? t : t?.text ?? "")) : null, hist = given.history.slice(-4);
  const said = new Set([message, ...told, ...history.map((h) => h.you)].join(" ").toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean));   // regex-ok: letters and digits apart, any script
  const ask = { temperature: shape === "make" ? 0.5 : 0.4, maxTokens: shape === "make" ? 320 : shape === "told" || shape === "social" ? 90 : 240, seed: 7 };

  const judge = (draft, model, extra = {}) => {
    const refused = [], out = [];
    for (const p of pieces(draft, split)) {
      if (!p.parts.length) { out.push(""); continue; }
      const kept = p.parts.filter((s) => { const why = bare(s) === bare(message) && !(shape === "about-me" && s.trim().endsWith("?")) ? "your own words said back" : refusal(rowsOf(s) ?? [], { said, names, shape, universal: !!language }); if (why) refused.push({ text: s, why }); return !why; });
      if (kept.length) { const line = `${p.bullet}${kept.join(" ").trim()}`; out.push(line); onPart?.(line); }
    }
    let text = out.join("\n").trim();
    while (text.includes("\n\n\n")) text = text.split("\n\n\n").join("\n\n");
    return text ? { ok: true, text, refused, model, ...extra } : { ok: false, why: "nothing it said could be shown", refused, model, ...extra };
  };

  /** one model's try. The frontier is handed the message and the brief with every name the reader marks replaced by an opaque id (the key stays
   *  here); the outbound request is graded before it is sent and any leak is held back; the reply is put back into real names before the checks read it. */
  const attempt = async (model) => {
    if (isRemote(model) && !rowsOf) return { ok: false, why: "the frontier is not handed the message without the reader's names masked", model };
    if (!isRemote(model)) {
      // the local path is unchanged: a small model on this computer, the instructions with the person's words as they always were
      const system = [SYSTEM(model), persona?.instructions?.length ? `Manner to keep: ${persona.instructions.slice(0, 3).join(" ")}` : null, localTold.length ? `What the person has told you in this chat:\n${localTold.map((t) => `- ${t}`).join("\n")}` : null, ASK[shape] ?? ASK.social, language ? `Reply in ${language}.` : null].filter(Boolean).join("\n\n");
      const turns = hist.flatMap((h) => [{ role: "user", content: h.you }, { role: "assistant", content: h.it }]);
      const messages = [...turns, { role: "user", content: `${system}\n\nThe person says: ${message}` }];
      let draft;
      try { draft = await (model === modelName() ? generate(messages, ask) : withModel(model, () => generate(messages, ask))); }
      catch (e) { return { ok: false, why: String(e?.message ?? e).slice(0, 120), model }; }
      return judge(draft, model);
    }
    // the frontier: every name the reader marks (and every private detail the masker knows) is replaced with a per-turn id, and the key stays here
    const texts = [message, ...(briefTold ?? []), ...hist.flatMap((h) => [String(h.you ?? ""), String(h.it ?? "")])], toldN = (briefTold ?? []).length;
    const taint = createTaint();
    for (const t of texts) for (const r of rowsOf(t) ?? []) if (r?.upos === "PROPN") taint.add(r.form, "name");
    for (const n of names) taint.add(String(n), "name");
    const deid = createDeid({ taint }), masked = deid.maskAll(texts);
    const outMessage = masked[0], outTold = masked.slice(1, 1 + toldN), rest = masked.slice(1 + toldN);
    const outHist = hist.map((h, i) => ({ ...h, you: rest[i * 2] ?? "", it: rest[i * 2 + 1] ?? "" }));
    const system = [SYSTEM(model), persona?.instructions?.length ? `Manner to keep: ${persona.instructions.slice(0, 3).join(" ")}` : null, outTold.length ? `What the person has told you in this chat:\n${outTold.map((t) => `- ${t}`).join("\n")}` : null, ASK[shape] ?? ASK.social, language ? `Reply in ${language}.` : null].filter(Boolean).join("\n\n");
    const turns = outHist.flatMap((h) => [{ role: "user", content: h.you }, { role: "assistant", content: h.it }]).filter((m) => String(m.content).trim());
    const outbound = [{ role: "system", content: system }, ...turns, { role: "user", content: outMessage }];
    const segments = outbound.map((m) => ({ role: m.role, provenance: m.role === "system" ? "template" : "masked", chars: String(m.content ?? "").length }));
    const grade = gradeRequest({ messages: outbound, segments, gate: true }, { taint });
    const sealed = { level: grade.level, leaks: grade.leaks.length, masked: deid.stats().count };
    if (grade.leaks.length || grade.level === "gate") return { ok: false, why: `the outbound grade held this back (${grade.level}${grade.leaks.length ? `, ${grade.leaks.length} leak(s)` : ""})`, model, grade: sealed };
    let draft;
    try { draft = await withModel(model, () => generate(outbound, ask)); }
    catch (e) { return { ok: false, why: String(e?.message ?? e).slice(0, 120), model, grade: sealed }; }
    return judge(deid.unmask(draft), model, { grade: sealed });
  };

  let res = await attempt(pick.model);
  // evidence: the local layer produced nothing usable (or failed): ask the frontier if the person has let it be asked.
  if (!res.ok && pick.layer === "local" && !isRemote(pick.model) && pick.why !== "frontier_unavailable") {
    const a = await available();
    if (a.ok) { const second = await attempt(REMOTE.name); if (second.ok) return { ...second, layer: "frontier", why: "local_failed" }; }
  }
  return { ...res, layer: pick.layer, why: res.why ?? pick.why };
}

/** what the chat's own look at a message produced, when it produced something that stands on a source: a computation, the clock, a correction of the record, or words with a source behind them. → { text, from: [labels] } | null.
 *  It goes to the model as INFORMATION (never as an instruction, never as the reply): the model says it. */
export function foundOf(r) {
  if (!r || r.handled === false || !String(r.text ?? "").trim()) return null;
  const grounded = ["calculation", "time", "correction"].includes(r.type) || (r.cites ?? []).length > 0 || (r.evidence ?? []).length > 0;
  if (!grounded) return null;
  return { text: String(r.text).slice(0, 600), from: [...new Set((r.cites ?? []).map((c) => c?.label).filter(Boolean))].slice(0, 3) };
}

/** DIRECT CHAT: the model speaks to the person, in Gary's order. ONE system message that STATES what is so (who the model is, what program it is talking through, what the person has told the program), no instruction about what not to say
 *  (information-not-prohibition); then the conversation as it was said, both ways; then the person's own message LAST and verbatim (question-last). Nothing the model says is struck by the content filter that the small local models need:
 *  the reply is marked as the model's own words, not checked against any source, and says where the model runs. A reply that only repeats the person's words is the one thing dropped. */
async function chatTalk({ message, model, history, told, persona, onPart, generate, language, found = null, window = 8, rowsOf = null }) {
  const who = isRemote(model) ? REMOTE.label : model, home = modelIs(model).remote ? "on OpenCode's computers" : "on the person's own computer";
  const system = [
    `You are ${who}, a language model running ${home}, talking with a person through The Fold, a chat program that keeps a record of what the person tells it.`,
    "Reply to the person's message directly, in plain text, at the length it deserves.",
    persona?.instructions?.length ? `Manner to keep: ${persona.instructions.slice(0, 3).join(" ")}` : null,
    found ? `The program looked at the message before it reached you and produced: ${found.text}${found.from.length ? ` (from ${found.from.join(", ")})` : ""}` : null,
    told.length ? `What the person has told the program in this chat that bears on your message:\n${(isRemote(model) && rowsOf ? minimalBrief(message, told, { rowsOf }).told : told.slice(-40)).map((t, i) => `${i + 1}. ${t}`).join("\n")}` : null,
    language ? `Reply in ${language}.` : null,
  ].filter(Boolean).join("\n\n");
  const turns = (window === Infinity ? history : history.slice(-window)).flatMap((h) => [{ role: "user", content: h.you }, { role: "assistant", content: h.it }]).filter((m) => String(m.content ?? "").trim());
  let draft;
  try { draft = await generate([{ role: "system", content: system }, ...turns, { role: "user", content: message }], { temperature: 0.6, maxTokens: 700, seed: 7, timeout: 90_000 }); }
  catch (e) { return { ok: false, why: String(e?.message ?? e).slice(0, 160) }; }
  const text = String(draft ?? "").split("\n").map((l) => l.trimEnd()).join("\n").trim();
  if (!text || bare(text) === bare(message)) return { ok: false, why: "nothing it said could be shown", refused: [], model };
  for (const line of text.split("\n")) if (line.trim()) onPart?.(line);
  return { ok: true, text, refused: [], model };
}

/** how a reply of the model's own is marked on the screen */
export const markOf = (shape, model, name = null) => (shape === "make" ? `A draft by ${model}, ${modelIs(name ?? String(model).replace(/[“”]/g, "")).remote ? modelIs(name ?? String(model).replace(/[“”]/g, "")).plain : "the small model on this computer"}. Check the details before you use it.` : `${model}'s own words, not checked against any source.${modelIs(name ?? String(model).replace(/[“”]/g, "")).remote ? " Said by a model on OpenCode's computers." : ""}`);

const WANTS = Object.freeze({ advice: "advice", write_something: "make", small_talk: "social" });
// replies that stand: what was computed, read from the person, or quoted from a source
const STANDS = new Set(["calculation", "time", "correction", "recall", "puzzle", "meta"]);
/** the steps of a reply that say the chat asked a source or tried a door: what such a reply found, including nothing, is the chat's finding */
export const LOOKED = new Set(["source", "own_sources", "research", "description_gap", "reference", "hunt", "life_event"]);   // own_sources: the person's own sources were asked, which is a lookup like any other (found 2026-12-09: a short question they had answered could be steered into the model's generic talk)

/** route({ message, rows, reply, spokeLast, aboutTold, thought }) -> { talk: shape } | { say: "self" | "reach" } | null (null: the chat's own reply stands) */
export async function route({ message, rows, reply, spokeLast = false, lastShape = null, aboutTold = false, thought = thoughtOf, before = "", saidBefore = [], after = asksAfterYou, direct = false }) {
  const shape = shapeOf(rows, { act: reply?.acts?.working });
  // A PERSONA ANSWERED ABOUT ITSELF: what its prompt says (or its typed gap, "that isn't something my instructions say") is the whole answer. The program's own description is not the persona,
  // and a model asked to speak "as" it is no giver either. The persona's branch says so in its trace; no word of the question does (found 2026-12-10).
  if ((reply?.trace ?? []).some((x) => x?.step === "self" && x?.persona === true)) return null;
  // DIRECT: the person picked a model for this message, and it is the one that is asked (the owner, 2026-12-11: "i can't get it to chat with me with deep seek", then "when i select a model it doesnt seem to send to that model").
  // Found the same day with ten ordinary messages: "hi" was answered "Hello." by the chat itself, "who are you?" with the program's own description, a Wikipedia quote answered "explain recursion", and what did reach the model came back
  // stripped to "What draws you to them?". So EVERY message goes to the model, except a slash command (the chat's own) and a persona's own answer about itself (above). What the chat itself worked out (a sum, the clock, a lookup with its
  // source, a correction of the record) is not thrown away: it is handed to the model as information (`foundOf`), so the model says it in its own words and is not left to guess it.
  if (direct) return String(message ?? "").trim().startsWith("/") ? null : { talk: "chat" };
  if (reply?.type === "recall") return null;
  if (shape === "self" || shape === "reach" || shape === "help") return { say: shape };
  // asked what you yourself did ("what did I have for breakfast?"): only what you told answers it, never the model
  const past = rows.at(-1)?.form === "?" && rows.some((r) => first(r) && String(r.deprel).startsWith("nsubj")) && rows.some((r) => feats(r).includes("Tense=Past")) && !rows.some((r) => r.upos === "AUX" && MODALS.has(low(r)));
  if (past) return null;
  if (STANDS.has(reply?.type)) return null;
  // A QUESTION WHOSE PRONOUN HAS NOBODY TO POINT TO is the chat's own finding, said plainly ("I don't know who you mean"): the model's guess does not turn it into small talk (found 2026-12-10: "what year is it?" was
  // answered "How are you doing today?"). The reader found the gap in the question as it stands; no word does.
  if (reply?.gap === "no_antecedent" && ["?", "？", "؟"].includes(rows.at(-1)?.form)) return null;
  if (shape === "advice" || shape === "make" || shape === "about-me") return { talk: shape };
  // A LOOKUP THAT ANSWERED IS THE FINDING (found live 2026-12-09: "who is the ceo of anthropic?", answered from Wikipedia, still waited 2.6 s for a model to be asked whether it was asking after the program): what the
  // chat's own process settled, with a source it asked, is not put to a model again. The process says so (a step of looked-up work and a handled reply), no word does.
  const settled = (reply?.trace ?? []).some((x) => LOOKED.has(x?.step)) && reply?.handled !== false && reply?.type !== "clarify";
  if (settled && reply?.type !== "read") return null;
  // a short question that names no one and nothing said before may be asking after the program, whatever it is made of; a past "it" ("how was it?") points back
  const real = rows.filter((r) => r.upos !== "PUNCT");
  if (["?", "？", "؟"].includes(rows.at(-1)?.form) && real.length <= 6 && !real.some((r) => r.upos === "PROPN") && !pointsAtTold(real, saidBefore)
    && !(real.some(neuterSubject) && real.some((r) => feats(r).includes("Tense=Past"))) && (await after(message))) return { talk: "about-me" };
  // told something: a reaction where it is about the speaker; a plain telling about others is taken in without a performance
  if (reply?.type === "read") {
    if (!rows.some((r) => String(r.deprel).startsWith("nsubj"))) return { talk: "social" };   // nobody does anything in it ("bye for now"): it is not a fact
    return rows.some((r) => feats(r).includes("Person=1")) ? { talk: "told" } : { say: "ack" };
  }
  const words = rows.filter((r) => r.upos !== "PUNCT");
  const asksTold = aboutTold && rows.at(-1)?.form === "?";
  const failed = reply?.handled === false || reply?.type === "clarify";
  // following on from the model's own talk ("another one", "do they need space?")
  if (spokeLast && !asksTold && (failed || shape === "social") && (words.length <= 3 || bearsOn(rows, [{ you: "", it: "", voice: "model" }]).history.length)) return { talk: lastShape === "make" || lastShape === "advice" ? lastShape : "social" };   // "another one" is another of the same
  if (shape === "social" && reply?.type !== "smalltalk") return { talk: "social" };
  // MARKS FIRST (found 2026-12-09: "when is larry ellison testifying?", asked right after "India", got the model's guess "advice" and the chat's own "no live source" gap was replaced by generic talk; the same question gave
  // "about the assistant" or "calculation" after other messages, never the right kind). A gap that came from the chat's OWN LOOKUP is its finding: the process says so (a source was asked, a door was tried), no word does.
  // The model may steer toward talk only where nothing was looked up and the marks do not settle it.
  const looked = (reply?.trace ?? []).some((x) => LOOKED.has(x?.step));
  // the marks do not settle it: the model's guess steers, and only toward talk (facts are never its to give)
  if (!asksTold && !looked && (failed || (words.length <= 4 && rows.at(-1)?.form === "?" && reply?.type === "answer"))) {
    const w = await thought(message, before);
    if (WANTS[w]) return { talk: WANTS[w] };
  }
  return null;
}
