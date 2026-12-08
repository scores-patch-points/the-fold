// source-answer.mjs — A QUESTION ABOUT THE WORLD IS ANSWERED IN A SOURCE'S OWN SENTENCES, quoted whole and named; never a word cut out of them (found
// 2026-12-08: "What causes tides?" got "Sun.", cut from "The Sun similarly causes tides").
// How: Wikipedia is searched for what the question names; the openings of the first articles are the candidates. A candidate is admitted only if every name in
// the question is in it or in its article's title (so a sentence about the Moon never answers about Mars). The embedding service orders them and the small
// model says which one answers, or none: both only NOMINATE (the owner, 2026-12-08: its thoughts may steer; what is said is the source's sentence).
//   TYPED GAP: nothing here proves a quoted sentence answers the question; it proves only that the source says it. The reply says whose words they are.
import { chat, serviceUrl, modelName } from "./models.mjs";

const qs = (o) => new URLSearchParams(o).toString();
const api = (wiki) => `https://${wiki}.wikipedia.org/w/api.php`;   // each language's own encyclopedia
const low = (w) => String(w ?? "").toLowerCase();
// words of asking that are not what is asked about (DECLARED, English)
const ASKING = new Set(["tell", "know", "explain", "mean", "say", "describe", "give", "find", "like", "please", "word", "thing", "much", "many", "far", "first", "ten"]);
const LEAD = 14;   // sentences of an article's opening that are candidates (typed in: an opening is rarely longer)

/** the words a question is about: names whole ("French Revolution", "Mona Lisa"), then its other content words */
export function aboutWords(rows) {
  const names = []; let run = [];
  const flush = () => { if (run.length) names.push(run.join(" ")); run = []; };
  for (const r of rows) { if (r.upos === "PROPN") run.push(r.form); else flush(); }
  flush();
  const content = rows.filter((r) => ["NOUN", "ADJ", "VERB", "NUM"].includes(r.upos) && !ASKING.has(low(r.lemma ?? r.form))).map((r) => String(r.form));
  return { names, content };
}
const holds = (text, name) => { const t = ` ${low(text)} `; return low(name).split(" ").filter(Boolean).every((w) => t.includes(w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)); };

async function embedRank(question, items) {
  try {
    const r = await (await fetch(`${serviceUrl()}/api/embed`, { method: "POST", signal: AbortSignal.timeout(20_000), body: JSON.stringify({ model: process.env.FOLD_EYE_EMBED ?? "nomic-embed-text", input: [`search_query: ${question}`, ...items.map((x) => `search_document: ${x.title}. ${x.text}`)], keep_alive: "30m" }) })).json();
    const [q, ...docs] = r.embeddings, unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); }, u = unit(q);
    return items.map((x, i) => ({ ...x, near: unit(docs[i]).reduce((s, v, k) => s + v * u[k], 0) })).sort((a, b) => b.near - a.near);
  } catch { return items; }
}

/** the model's own guess at which article explains it ("Why is the sky blue?" -> "Rayleigh scattering"): a thought that steers the search, never said */
export async function articleThought(question) {
  if (!modelName()) return null;
  try {
    const out = await chat([{ role: "user", content: `Which one encyclopedia article explains the answer to this question? Name the underlying subject or process, not the words of the question. Question: ${question}` }],
      { temperature: 0, maxTokens: 30, seed: 1, timeout: 20_000, format: { type: "object", properties: { article: { type: "string" } }, required: ["article"] } });
    const name = String(JSON.parse(out).article ?? "").split("*").join("").split("\"").join("").trim();
    return name && name.length <= 60 ? name : null;
  } catch { return null; }
}

/** which candidate answers, as the model sees it: its number, or 0. Only a nomination. */
export async function pickSentence(question, items) {
  if (!modelName() || !items.length) return null;
  const list = items.map((x, i) => `${i + 1}. [${x.title}] ${x.text}`).join("\n");
  const out = await chat([{ role: "user", content: `Question: ${question}\n\nSentences from an encyclopedia:\n${list}\n\nWhich one sentence answers the question, or shows why the question is mistaken? Reply with its number, or 0 if none does.` }],
    { temperature: 0, maxTokens: 20, seed: 1, timeout: 30_000, format: { type: "object", properties: { number: { type: "integer" } }, required: ["number"] } });
  try { const n = Number(JSON.parse(out).number); return Number.isInteger(n) && n >= 0 && n <= items.length ? n : null; } catch { return null; }
}

/** sourceAnswer(question, { rows, getJson, split }) -> { ok, title, url, quote, looked } | { ok: false, gap, looked } */
export async function sourceAnswer(question, opts) {
  try { return await look(question, opts); }
  catch (e) { return { ok: false, gap: e?.rate || String(e?.message).includes("429") ? "source_rate_limited" : e?.code === "FOLD_PRIVACY" ? "held_back_by_privacy" : "source_unreachable", why: String(e?.message ?? e).slice(0, 120), looked: [] }; }
}
async function look(question, { rows, getJson, split, thought = articleThought, pick = pickSentence, rank = embedRank, wiki = "en" }) {
  const API = api(wiki), { names, content } = aboutWords(rows);
  const topic = [...new Set([...names, ...content])].join(" ");
  if (!topic) return { ok: false, gap: "nothing_to_look_up", looked: [] };
  const titles = [];
  const add = (t) => { if (t && !titles.includes(t)) titles.push(t); };
  const guess = wiki === "en" ? await thought(question) : null;   // the guess names English articles
  for (const q of [...new Set([guess, topic])].filter(Boolean)) {
    const j = await getJson(`${API}?${qs({ action: "query", list: "search", srsearch: q, srlimit: "4", format: "json", origin: "*" })}`);
    for (const x of j?.query?.search ?? []) add(x.title);
  }
  if (!titles.length) return { ok: false, gap: "no_match", looked: [] };
  // an article whose whole title is in the question, or in the model's guess, is what is asked about: it goes first
  const mine = titles.filter((t) => holds(topic, t) || (guess && holds(guess, t))).sort((a, b) => b.length - a.length);
  const chosen = [...new Set([...mine, ...titles])].slice(0, 4);
  const j = await getJson(`${API}?${qs({ action: "query", prop: "extracts|pageprops", exintro: "1", explaintext: "1", redirects: "1", titles: chosen.join("|"), format: "json", origin: "*" })}`);
  const pages = Object.values(j?.query?.pages ?? {}).filter((p) => p.extract && p.pageprops?.disambiguation === undefined);
  pages.sort((a, b) => chosen.indexOf(a.title) - chosen.indexOf(b.title));
  const items = pages.flatMap((p) => split(p.extract.split("\n").filter(Boolean).slice(0, 3).join(" ")).slice(0, LEAD).map((text, at) => ({ title: p.title, text: text.trim(), at })));
  const admitted = items.filter((x) => x.text && names.every((n) => holds(x.text, n) || holds(x.title, n)) && (content.some((w) => holds(x.text, w) || holds(x.title, w)) || names.length > 0));
  const looked = pages.map((p) => p.title);
  if (!admitted.length) return { ok: false, gap: "no_source_sentence", looked };
  // the nomination pool: the first sentence of an article the question names, then the nearest of the rest
  const opening = admitted.filter((x) => x.at === 0 && mine.includes(x.title)).slice(0, 1);
  const rest = (await rank(question, admitted.filter((x) => !opening.includes(x)))).slice(0, 8 - opening.length);
  const pool = [...opening, ...rest];
  const n = await pick(question, pool);
  const hit = n === null || n === undefined ? opening[0] ?? null : n === 0 ? null : pool[n - 1];   // no model: only the opening of an article the question names
  if (!hit) return { ok: false, gap: "no_source_sentence", looked };
  // a sentence that points back ("It ...", "This ...") is given with the one before it
  const before = items.find((x) => x.title === hit.title && x.at === hit.at - 1);
  const quote = before && ["it", "this", "these", "they", "he", "she", "such"].includes(low(hit.text.split(" ")[0])) ? `${before.text} ${hit.text}` : hit.text;
  return { ok: true, title: hit.title, url: `https://${wiki}.wikipedia.org/wiki/${encodeURIComponent(hit.title.split(" ").join("_"))}`, quote, looked };
}
