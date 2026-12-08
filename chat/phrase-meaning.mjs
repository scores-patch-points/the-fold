// native/chat/phrase-meaning.mjs — ASKING PLAINLY, "what's the deal with the horses?": no command. When the thread has no answer but a single word's
// definition or none, the words that frame the question are looked up as a PHRASE in Wiktionary. Only a dictionary entry for the whole phrase counts, so no
// list of idioms or slang is kept here. The reply gives that reading, what was told that bears on it, and leaves the plain sense open.
// DECLARED, typed in, English only: the frame is "what" + a form of "be" + the next word, an owner or article written as "the".
// Only the phrase is sent, never the sentence around it.
import { phraseExamples, archiveExamples } from "./phrase-source.mjs";
import { definitionOf } from "../../Zenodotus/native/adapters/text/wiktionary-definition.mjs";

/** frameOf(rows) -> { phrase, word, about } | null */
export function frameOf(rows) {
  const words = (rows ?? []).filter((x) => x.upos !== "PUNCT");
  if (words.length < 3 || String(words[0].lemma).toLowerCase() !== "what" || String(words[1].lemma).toLowerCase() !== "be") return null;
  let i = 2, owned = false;
  while (words[i] && (words[i].upos === "DET" || String(words[i].deprel).startsWith("nmod:poss"))) { owned = true; i++; }
  const head = words[i]; if (!head) return null;
  const rest = words.slice(i + 1), about = rest.filter((x) => ["NOUN", "PROPN", "PRON"].includes(x.upos)).at(-1) ?? null;
  const word = String(head.form).toLowerCase();
  return { phrase: `what's ${owned ? "the " : ""}${word}`, word, about };
}

const bare = (html) => { let out = "", inTag = false; for (const c of String(html ?? "")) { if (c === "<") inTag = true; else if (c === ">") inTag = false; else if (!inTag) out += c; } return out.split(/\s+/).filter(Boolean).join(" "); }; // regex-ok: white space only
// the definition address is only the cited name of the entry: the words are read from the local pack (owner 2026-12-07), nothing is sent
const get = async (url) => definitionOf(decodeURIComponent(url.slice(url.lastIndexOf("/") + 1)).split("_").join(" "));

/** the sentences told that bear on a word: those holding it, and those with a pronoun for anything those hold */
export function bearing(parse, cast, lemma) {
  const refsIn = (p) => p.rows.map((x) => cast?.mentionOf?.[`${p.order}.${x.id}`]).filter(Boolean);
  const direct = parse.filter((p) => p.rows.some((x) => String(x.lemma).toLowerCase() === lemma));
  const refs = new Set(direct.flatMap(refsIn));
  return [...new Set(parse.filter((p) => direct.includes(p) || p.rows.some((x) => x.upos === "PRON" && refs.has(cast?.mentionOf?.[`${p.order}.${x.id}`]))).map((p) => p.text))];
}

const looking = new Set();
const forgetful = () => { const m = new Map(); return { recall: (p) => m.get(p) ?? null, keep: (p, part) => m.set(p, { ...m.get(p), phrase: p, ...part }), note: () => {} }; };
/** one gathering of real uses behind a reply: asked once, kept when it answers, asked again another time if it failed */
const behind = (memory, phrase, part, gather) => { const key = `${part}:${phrase}`; if (memory.recall(phrase)?.[part] || looking.has(key)) return; looking.add(key); gather(phrase).then((x) => memory.keep(phrase, { [part]: x })).catch(() => {}).finally(() => looking.delete(key)); };

/** phraseMeaning(r, question, { parse, cast, rowsOf, memory, slot, background, archive, getJson, examples }) -> the reply, or r untouched */
export async function phraseMeaning(r, question, { parse, cast, rowsOf, memory = forgetful(), slot = null, background = false, archive = false, getJson = get, examples = archiveExamples }) {
  const definitionOnly = (r?.cites ?? []).length > 0 && r.cites.every((c) => String(c.url ?? "").includes("wiktionary.org"));
  if (!r || !String(question).trim().endsWith("?") || !(r.handled === false || definitionOnly)) return r;
  const f = frameOf(rowsOf(question)); if (!f) return r;
  const title = f.phrase.split(" ").join("_"), url = `https://en.wiktionary.org/wiki/${encodeURIComponent(title)}`;
  let known = memory.recall(f.phrase); const remembered = known?.gloss !== undefined;
  if (!remembered) {
    let entry = null; try { entry = await getJson(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(title)}`); } catch (e) { return { ...r, trace: [...(r.trace ?? []), { step: "phrase", ok: false, gap: String(e?.message ?? e).slice(0, 120) }] }; }
    memory.keep(f.phrase, { gloss: (entry?.en ?? []).flatMap((e) => e.definitions ?? []).map((d) => bare(d.definition)).find(Boolean) ?? null, url });
    known = memory.recall(f.phrase);
  }
  const gloss = known.gloss; if (!gloss) return r;
  const lemma = f.about ? String(f.about.lemma).toLowerCase() : null, told = lemma ? bearing(parse, cast, lemma) : [];
  // real uses are gathered behind the reply, so no reply waits for them; once kept they stand among its sources
  if (archive) behind(memory, f.phrase, "uses", examples);
  if (background) behind(memory, f.phrase, "papers", async (p) => (await phraseExamples(p)).examples);
  const about = f.about ? ` about ${String(f.about.form).toLowerCase()}` : "";
  let open = null, missed = null;
  if (told.length && slot) { try { open = await slot(gloss, parse.filter((p) => told.includes(p.text))); } catch (e) { missed = { step: "slot", ok: false, gap: String(e?.message ?? e).slice(0, 120) }; } }
  const said = told.length ? `You told me ${told.map((x) => `“${x}”`).join(" ")}` : `I haven't been told anything${about}.`;
  const text = !told.length ? `${said} When you say “${f.phrase}”, do you mean it as the phrase (“${gloss}”), or “${f.word}” in its plain sense?`
    : !open ? `${said} That is all I have been told that bears on it. When you say “${f.phrase}”, do you mean it as the phrase (“${gloss}”), or “${f.word}” in its plain sense?`
    : open.filled ? `${said} ${open.filled.fit === "filled" ? "You did tell me why" : "The likely reason I am holding, not a settled one, is"}: “${open.filled.by}”`
    : `${said} You haven't told me why: “${open.of.sentence}” When you say “${f.phrase}”, do you mean why, or “${f.word}” in its plain sense?`;
  memory.note("phrase_met", `met:${f.phrase}:${Date.now()}`, { phrase: f.phrase, question, told, slot: open ? { slot: open.slot, of: open.of.sentence, filled: open.filled } : null });
  const cites = [{ label: "English Wiktionary", id: f.phrase, url, quote: gloss }, ...(known.uses ?? []).map((u) => ({ label: "Internet Archive", id: u.year ? `${u.title} (${u.year})` : u.title, url: u.url, quote: u.quote })), ...(known.papers ?? []).slice(0, 3).map((u) => ({ label: "Library of Congress newspaper", id: u.date, url: u.url, quote: u.quote }))];
  return { ...r, type: "answer", handled: true, gap: null, text, cites, evidence: told.map((t) => ({ text: t })), slot: open && !open.filled ? open : null, trace: [...(r.trace ?? []), { step: "phrase", phrase: f.phrase, giver: remembered ? "remembered" : "English Wiktionary" }, ...(missed ? [missed] : [])] };
}
