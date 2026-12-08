// source-answer.mjs — A QUESTION ABOUT THE WORLD IS ANSWERED IN A SOURCE'S OWN SENTENCES, quoted whole and named; never a word cut out of them (found
// 2026-12-08: "What causes tides?" got "Sun.", cut from "The Sun similarly causes tides").
// How: Wikipedia is searched for what the question names; the openings of the first articles are the candidates. A candidate is admitted only if every name in
// the question is in it or in its article's title (so a sentence about the Moon never answers about Mars). The embedding service orders them and the small
// model says which one answers, or none: both only NOMINATE (the owner, 2026-12-08: its thoughts may steer; what is said is the source's sentence).
//   TYPED GAP: nothing here proves a quoted sentence answers the question; it proves only that the source says it. The reply says whose words they are.
import { chat, serviceUrl, modelName } from "./models.mjs";
import { otherPages } from "./references.mjs";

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

const asked = async (content, properties) => JSON.parse(await chat([{ role: "user", content }], { temperature: 0, maxTokens: 40, seed: 1, timeout: 20_000, format: { type: "object", properties, required: Object.keys(properties) } }));
/** the model's own thoughts about where to look: the article that explains it ("Why is the sky blue?" -> "Rayleigh scattering") and the kind of question.
 *  Two small questions, each asked plainly (asked together it called every health question general). They steer; they are never said. */
export async function articleThought(question) {
  if (!modelName()) return { article: null, kind: "general" };
  const [article, kind] = await Promise.all([asked(`Which one encyclopedia article explains the answer to this question? Name the underlying subject or process, not the words of the question. Question: ${question}`, { article: { type: "string" } })
    .then((o) => String(o.article ?? "").split("*").join("").split("\"").join("").trim()).catch(() => ""),
    asked(`Sort the question into one kind. health: illness, symptoms, treatment, medicine, food and the body. philosophy: ideas such as knowledge, mind, free will, ethics, justice, meaning. general: anything else.\n\nQuestion: ${question}`, { kind: { type: "string", enum: ["health", "philosophy", "general"] } })
    .then((o) => o.kind ?? "general").catch(() => "general")]);
  return { article: article && article.length <= 60 ? article : null, kind };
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
async function look(question, { rows, getJson, split, thought = articleThought, pick = pickSentence, rank = embedRank, wiki = "en", getText = undefined, others = otherPages }) {
  const API = api(wiki), { names, content } = aboutWords(rows);
  const topic = [...new Set([...names, ...content])].join(" ");
  if (!topic) return { ok: false, gap: "nothing_to_look_up", looked: [] };
  const said = wiki === "en" ? await thought(question) : { article: null, kind: "general" };   // the guess names English articles
  const guess = said?.article ?? null;
  // a reference found by a topic's own name is given the nouns of the question ("asthma", "free will"), not its verbs
  const things = rows.filter((r) => ["NOUN", "ADJ", "PROPN"].includes(r.upos) && !ASKING.has(low(r.lemma ?? r.form))).map((r) => r.form).join(" ");
  const wikipedia = async () => {
    const titles = [];
    for (const q of [...new Set([guess, topic])].filter(Boolean)) {
      const j = await getJson(`${API}?${qs({ action: "query", list: "search", srsearch: q, srlimit: "4", format: "json", origin: "*" })}`);
      for (const x of j?.query?.search ?? []) if (x.title && !titles.includes(x.title)) titles.push(x.title);
    }
    if (!titles.length) return [];
    // an article whose whole title is in the question, or in the model's guess, is what is asked about: it goes first
    const mine = titles.filter((t) => holds(topic, t) || (guess && holds(guess, t))).sort((a, b) => b.length - a.length);
    const chosen = [...new Set([...mine, ...titles])].slice(0, 4);
    const j = await getJson(`${API}?${qs({ action: "query", prop: "extracts|pageprops", exintro: "1", explaintext: "1", redirects: "1", titles: chosen.join("|"), format: "json", origin: "*" })}`);
    return Object.values(j?.query?.pages ?? {}).filter((p) => p.extract && p.pageprops?.disambiguation === undefined)
      .sort((a, b) => chosen.indexOf(a.title) - chosen.indexOf(b.title))
      .map((p) => ({ source: "Wikipedia", title: p.title, url: `https://${wiki}.wikipedia.org/wiki/${encodeURIComponent(p.title.split(" ").join("_"))}`, text: p.extract.split("\n").filter(Boolean).slice(0, 3).join(" ") }));
  };
  // every reference is asked; one that fails (rate limited, switched off) does not silence the rest
  const [w, o] = await Promise.allSettled([wikipedia(), getText === null ? Promise.resolve([]) : others({ topics: [names[0] ?? things, guess], kind: said?.kind ?? "general", lang: wiki, ...(getText ? { getText } : {}) })]);
  const pages = [...(w.status === "fulfilled" ? w.value : []), ...(o.status === "fulfilled" ? o.value : [])];
  if (!pages.length && w.status === "rejected") throw w.reason;
  const looked = pages.map((p) => (p.source === "Wikipedia" ? p.title : `${p.source}: ${p.title}`));
  if (!pages.length) return { ok: false, gap: "no_match", looked: [] };
  const about = pages.filter((p) => holds(topic, p.title) || (guess && holds(guess, p.title)));
  const items = pages.flatMap((p) => split(p.text).slice(0, LEAD).map((text, at) => ({ source: p.source, title: p.title, url: p.url, text: text.trim(), at, mine: about.includes(p) })));
  const admitted = items.filter((x) => x.text && names.every((n) => holds(x.text, n) || holds(x.title, n)) && (content.some((c) => holds(x.text, c) || holds(x.title, c)) || names.length > 0));
  if (!admitted.length) return { ok: false, gap: "no_source_sentence", looked };
  // the nomination pool: the first sentence of an article the question names, then the nearest of the rest
  const opening = admitted.filter((x) => x.at === 0 && x.mine).slice(0, 1);
  const rest = (await rank(question, admitted.filter((x) => !opening.includes(x)))).slice(0, 8 - opening.length);
  const pool = [...opening, ...rest];
  const n = await pick(question, pool);
  const hit = n === null || n === undefined ? opening[0] ?? null : n === 0 ? null : pool[n - 1];   // no model: only the opening of an article the question names
  if (!hit) return { ok: false, gap: "no_source_sentence", looked };
  // a sentence that points back ("It ...", "This ...") is given with the one before it
  const before = items.find((x) => x.url === hit.url && x.at === hit.at - 1);
  const back = before && (["it", "they", "he", "she"].includes(low(hit.text.split(" ")[0])) || hit.text.split(" ").map(low).some((w) => ["this", "these", "such"].includes(w)));   // "measured this way" leans on the sentence before
  const quote = back ? `${before.text} ${hit.text}` : hit.text;
  return { ok: true, source: hit.source, title: hit.title, url: hit.url, quote, looked };
}
