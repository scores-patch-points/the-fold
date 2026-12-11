// source-answer.mjs — A QUESTION ABOUT THE WORLD IS ANSWERED IN A SOURCE'S OWN SENTENCES, quoted whole and named; never a word cut out of them (found
// 2026-12-08: "What causes tides?" got "Sun.", cut from "The Sun similarly causes tides").
// How: Wikipedia is searched for what the question names; the openings of the first articles are the candidates. A candidate is admitted only if every name in
// the question is in it or in its article's title (so a sentence about the Moon never answers about Mars). The embedding service orders them and the small
// model says which one answers, or none: both only NOMINATE (the owner, 2026-12-08: its thoughts may steer; what is said is the source's sentence).
//   TYPED GAP: nothing here proves a quoted sentence answers the question; it proves only that the source says it. The reply says whose words they are.
import { chat, serviceUrl, modelName, BUDGET } from "./models.mjs";
import { otherPages } from "./references.mjs";
import { pagesOf as ownPagesOf } from "./own-sources.mjs";

const qs = (o) => new URLSearchParams(o).toString();
const api = (wiki) => `https://${wiki}.wikipedia.org/w/api.php`;   // each language's own encyclopedia
const low = (w) => String(w ?? "").toLowerCase();
// words of asking that are not what is asked about (DECLARED, English)
const ASKING = new Set(["tell", "know", "explain", "mean", "say", "describe", "give", "find", "like", "please", "word", "thing", "much", "many", "far", "first", "ten"]);
const hasDigit = (t) => { for (const c of String(t)) if (c >= "0" && c <= "9") return true; return false; };   // whether any numeral stands in the text (a character test, no pattern)
const WEB_BUDGET_MS = 8000;   // the most the pages of one search are waited for together (typed in: a person waits, and the snippets have already been tried)
const WEB_LEAD = 80;   // sentences of a web page that are candidates (typed in: a news story carries its date and its subject well past an opening)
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

const asked = async (content, properties) => JSON.parse(await chat([{ role: "user", content }], { temperature: 0, maxTokens: 40, seed: 1, timeout: BUDGET.nominate, format: { type: "object", properties, required: Object.keys(properties) } }));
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
  // a nomination that is not there in time (or refused) is null: the mechanical choice stands (the opening of the article the question names, or the first sentence that met the demand), never a gap
  try {
    const out = await chat([{ role: "user", content: `Question: ${question}\n\nSentences from an encyclopedia:\n${list}\n\nWhich one sentence answers the question, or shows why the question is mistaken? Reply with its number, or 0 if none does.` }],
      { temperature: 0, maxTokens: 20, seed: 1, timeout: BUDGET.nominate, format: { type: "object", properties: { number: { type: "integer" } }, required: ["number"] } });
    const n = Number(JSON.parse(out).number); return Number.isInteger(n) && n >= 0 && n <= items.length ? n : null;
  } catch { return null; }
}

/** sourceAnswer(question, { rows, getJson, split }) -> { ok, title, url, quote, looked } | { ok: false, gap, looked } */
export async function sourceAnswer(question, opts) {
  try { return await look(question, opts); }
  catch (e) { return { ok: false, gap: e?.rate || String(e?.message).includes("429") ? "source_rate_limited" : e?.code === "FOLD_PRIVACY" ? "held_back_by_privacy" : "source_unreachable", why: String(e?.message ?? e).slice(0, 120), looked: [] }; }
}
async function look(question, { rows, getJson, split, thought = articleThought, pick = pickSentence, rank = embedRank, wiki = "en", getText = undefined, others = otherPages, ahead = null, web = null, own = [], ownOnly = false, ownFirst = true, identity = false }) {
  const API = api(wiki), { names, content } = aboutWords(rows);
  const topic = [...new Set([...names, ...content])].join(" ");
  if (!topic) return { ok: false, gap: "nothing_to_look_up", looked: [] };
  // `ahead` = { meets(rows), rowsOf(text) } (route.mjs): the question asks a time of an event not yet over, so only a sentence that STATES a date from today on can answer. The model is not asked where to look
  // (its guess was "Testimony" for a question about a man), and no model is asked at all until a dated sentence stands.
  const said = wiki === "en" && !ahead && !ownOnly ? await thought(question) : { article: null, kind: "general" };   // the guess names English articles
  const guess = said?.article ?? null;
  // a reference found by a topic's own name is given the nouns of the question ("asthma", "free will"), not its verbs
  const things = rows.filter((r) => ["NOUN", "ADJ", "PROPN"].includes(r.upos) && !ASKING.has(low(r.lemma ?? r.form))).map((r) => r.form).join(" ");
  const wikipedia = async () => {
    const titles = [];
    // what the question NAMES is searched first, so the model's guess cannot take the places the name's own pages should have (found 2026-12-09: four slots, all the guess's); no name, the guess leads
    for (const q of [...new Set(names.length ? [topic, guess] : [guess, topic])].filter(Boolean)) {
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
  // THE WEB is a second giver (web.mjs: search engines and page reading through libraries that have solved it, not scrapers of ours). What the question asks a time of, in the future, is not in an encyclopedia, so for
  // that the web is asked at once, beside Wikipedia; for anything else it is asked when no sentence of Wikipedia's answers. Its sentences go through the SAME admission: the names the question uses, and a stated date
  // from today on where the question demands one. A news snippet and a page's text are candidates like an article's opening; the model only nominates among those that stand.
  // The search results come first and are candidates as they are (a news snippet often carries its subject and its date); the PAGES are read only if no snippet stands, which is quicker and sends fewer requests.
  let webGap = null;
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "the web"; } };
  const webSearch = async () => {
    try {
      const found = await web.search(topic, { kind: ahead ? "news" : "text", n: 5 });
      if (!found?.ok) { webGap = { gap: found?.gap ?? "no_results", why: found?.why ?? null }; return null; }
      return found.results.slice(0, 6);
    } catch (e) { webGap = { gap: e?.code === "FOLD_PRIVACY" ? "held_back_by_privacy" : "web_unreachable", why: String(e?.message ?? e).slice(0, 100) }; return null; }
  };
  const snippets = (hit) => hit.map((r) => ({ source: host(r.href), title: r.title, url: r.href, text: [r.title, r.body].filter(Boolean).join(". "), lead: 6 }));
  const reads = async (hit) => (await Promise.race([Promise.all(hit.slice(0, 3).map((r) => web.read(r.href).then((p) => (p?.ok ? { source: p.host ?? host(r.href), title: p.title || r.title, url: p.url ?? r.href, text: p.text, lead: WEB_LEAD } : null)).catch(() => null))), new Promise((ok) => setTimeout(() => ok([]), WEB_BUDGET_MS))])).filter(Boolean);
  // a sentence is read once per question: the pages are judged again each time another giver adds its own, and the same sentences come back
  const met = new Map(), meetsText = (t) => { if (!met.has(t)) met.set(t, ahead.meets(ahead.rowsOf(t))); return met.get(t); };
  const judge = (all) => {
    const looked = all.map((p) => (p.source === "Wikipedia" ? p.title : `${p.source}: ${p.title}`));
    const about = all.filter((p) => holds(topic, p.title) || (guess && holds(guess, p.title)));
    const items = all.flatMap((p) => (p.whole ? [p.text] : split(p.text).slice(0, p.lead ?? LEAD)).map((text, at) => ({ source: p.source, title: p.title, url: p.url, text: text.trim(), at, mine: about.includes(p), own: !!p.own, whole: !!p.whole, record: p.record ?? null })));
    const named = items.filter((x) => x.text && names.every((n) => holds(x.text, n) || holds(x.title, n)) && (content.some((c) => holds(x.text, c) || holds(x.title, c)) || names.length > 0));
    // the demand is met by arithmetic on the sentence's own stated date, read by the reader: only the sentences that already name what is asked about are read, so this costs next to nothing
    // a sentence can state a date (a year said) only if it has a digit: the rest is not sent to the reader at all (a page has dozens that name the person; each read costs a parse)
    return { looked, items, admitted: ahead ? named.filter((x) => hasDigit(x.text) && meetsText(x.text)) : named };
  };
  // THE PERSON'S OWN SOURCES (own-sources.mjs, typed in Settings). WHICH COMES FIRST IS THE BELIEF SYSTEM'S CALL (the owner, 2026-12-09: "the belief system should actually gauge this"): the thread reads off its log where this
  // conversation has been drawing its answers from (where.mjs `register`) and passes `ownFirst`. Whichever is asked first and answers, through the same admission, IS the answer, and the other is not asked at all (nothing is
  // sent to Wikipedia or the web when your own files answered; nothing is read of yours when the world's answer stood). Only when the first does not answer is the second asked, and its pages go ahead of the first's.
  const ownGaps = [];
  const askOwn = async () => (own.length ? (await Promise.all(own.map((s) => ownPagesOf(s, { topic, names, content }, web).then((r) => { if (r.gap) ownGaps.push({ source: s.label, ...r.gap }); return r.pages.map((p) => ({ ...p, own: true })); })))).flat() : []);
  const askWorld = async (before) => {
    const aheadSearch = web && ahead ? webSearch() : null;   // started at once: an encyclopedia does not hold what is still to come
    // every reference is asked; one that fails (rate limited, switched off) does not silence the rest
    const [w, o] = await Promise.allSettled([wikipedia(), getText === null ? Promise.resolve([]) : others({ topics: [names[0] ?? things, guess], kind: said?.kind ?? "general", lang: wiki, ...(getText ? { getText } : {}) })]);
    let all = [...before, ...(w.status === "fulfilled" ? w.value : []), ...(o.status === "fulfilled" ? o.value : [])];
    if (!all.length && w.status === "rejected" && !web) throw w.reason;
    let got = judge(all);
    const worldStands = (g) => g.admitted.some((x) => !x.own);   // what the person's own sources offered (and the nomination may have turned down) is not the world's answer: it does not keep the web from being asked
    if (web && !worldStands(got)) {   // no sentence of Wikipedia's answers: the web's
      const hit = await (aheadSearch ?? webSearch());
      if (hit?.length) {
        all = [...snippets(hit), ...all]; got = judge(all);
        if (!worldStands(got)) { const more = await reads(hit); if (more.length) { all = [...more, ...all]; got = judge(all); } }
      }
    }
    return { pages: all, seen: got };
  };
  let pages, seen, later = null;   // `later`: the source that has NOT been asked yet, when the first one admitted sentences
  if (ownOnly || ownFirst) {
    const mine = await askOwn(), ownSeen = mine.length ? judge(mine) : null;
    if (ownGaps.length) webGap ??= ownGaps[0];   // the typed sources' own gaps are said when nothing else was reached
    if (ownOnly && !ownSeen?.admitted.length) return { ok: false, gap: ahead ? "no_dated_sentence" : mine.length ? "no_source_sentence" : "no_match", looked: ownSeen?.looked ?? [], ...(webGap ? { web: webGap } : {}) };
    if (ownSeen?.admitted.length) { pages = mine; seen = ownSeen; later = async () => askWorld(mine); } else ({ pages, seen } = await askWorld(mine));
  } else {
    ({ pages, seen } = await askWorld([]));
    if (!seen.admitted.length && own.length) { const mine = await askOwn(); if (mine.length) { pages = [...mine, ...pages]; seen = judge(pages); } }
    else if (own.length) { const first = pages; later = async () => { const mine = await askOwn(); const all = [...mine, ...first]; return { pages: all, seen: judge(all) }; }; }
    if (ownGaps.length) webGap ??= ownGaps[0];
  }
  const conclude = async (pages, seen, tried = new Set()) => {
  const { looked, items } = seen, key = (x) => `${x.url}|${x.at}`, admitted = seen.admitted.filter((x) => !tried.has(key(x)));   // what the nomination has already turned down is not put to it again
  if (!pages.length) return { ok: false, gap: webGap?.gap === "held_back_by_privacy" ? "held_back_by_privacy" : ahead ? "no_dated_sentence" : "no_match", looked: [], ...(webGap ? { web: webGap } : {}) };   // nothing read at all: a question that demands a dated source has none
  if (!admitted.length) return { ok: false, gap: ahead ? "no_dated_sentence" : "no_source_sentence", looked, ...(webGap ? { web: webGap } : {}) };
  // the nomination pool: the first sentence of an article the question names, then the nearest of the rest
  const opening = admitted.filter((x) => x.at === 0 && x.mine).slice(0, 1);
  const rest = (await rank(question, admitted.filter((x) => !opening.includes(x)))).slice(0, 8 - opening.length);
  const pool = [...opening, ...rest];
  const n = await pick(question, pool);
  // no model: the opening of an article the question names; or, where the question DEMANDS a stated date from today on, the first sentence that has already met it (that admission is the strict one)
  // `identity`: the question asks only WHO or WHAT a name is. A record of the person's own that holds the name answers that by construction, so the model's "none answers" (0) is not a veto on it (found live 2026-12-09: the small
  // model vetoed the person's own record of "Larry Ellison" and the question went to the world); it still chooses between records, and still may veto for any other question.
  const vetoed = n === 0 && !(identity && pool.some((x) => x.own));
  const hit = n === null || n === undefined || (n === 0 && !vetoed) ? opening[0] ?? (ahead || identity || admitted.some((x) => x.own) ? pool.find((x) => x.own) ?? pool[0] ?? null : null) : n === 0 ? null : pool[n - 1];
  if (!hit) return { ok: false, gap: "no_source_sentence", looked, rejected: true, tried: [...tried, ...pool.map(key)] };
  // a sentence that points back ("It ...", "This ...") is given with the one before it
  const before = items.find((x) => x.url === hit.url && x.at === hit.at - 1);
  const back = before && (["it", "they", "he", "she"].includes(low(hit.text.split(" ")[0])) || hit.text.split(" ").map(low).some((w) => ["this", "these", "such"].includes(w)));   // "measured this way" leans on the sentence before
  const quote = back ? `${before.text} ${hit.text}` : hit.text;
  return { ok: true, source: hit.source, title: hit.title, url: hit.url, quote, looked, ...(hit.own ? { own: true } : {}), ...(hit.whole ? { whole: true, record: hit.record ?? hit.text } : {}) };
  };
  let out = await conclude(pages, seen);
  // the first source had sentences that stood, and every one was turned down by the nomination: the other is asked before a gap is given (a source that is asked first must never be the only one)
  if (!out.ok && out.rejected && later) { const more = await later(); out = await conclude(more.pages, more.seen, new Set(out.tried)); }
  delete out.rejected; delete out.tried;
  return out;
}
