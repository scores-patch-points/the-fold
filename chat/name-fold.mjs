// native/chat/name-fold.mjs — "WHO IS KING LEOPOLD?": a name asked with a title is a gap with several possible beings. (owner 2026-12-05: "'king leopold' must
// be run through the universe to see what folds around it"; "Yes, build it") Nothing folds without candidates, so:
//   1. NOMINATE: Wikidata's people of that name whose description or held office names the title. Each is its own referent (its Wikidata id): never merged by name.
//   2. FOLD our library around the name: every passage with "<title> <name>" is read and placed with the one candidate it points to (their number after the
//      name, and words found only in that candidate's own Wikipedia introduction); a passage that points to none or to two stays unplaced.
//   then ANSWER where one candidate gathers more placed passages than all others together, else ASK which one is meant, the way a person does.
// The library's view is one view and is said to be: whose books, how many. A candidate no book speaks of is still listed (silence is not absence).
// Everything found is kept in the log (phrase-memory.mjs), so the next time asks nothing. In local-only mode the candidates are the numbers the books use.
// DECLARED, typed in, English: the frame (who ... title name), a regnal number as capital letters I V X L, the passage's reach, the caps below.
import fs from "node:fs"; import path from "node:path"; import { execFile } from "node:child_process"; import { fileURLToPath } from "node:url";

export const DIALS = Object.freeze({ reach: 300, search: 30, read: 24, listed: 3 });
const HERE = path.dirname(fileURLToPath(import.meta.url)), LIBRARY = () => process.env.FOLD_LIBRARY || path.resolve(HERE, "..", "..", "Zenodotus");
const low = (s) => String(s ?? "").toLowerCase(), cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const isRoman = (w) => !!w && [...w].every((c) => "IVXL".includes(c));
const wordsOf = (t) => String(t ?? "").split(/[^\p{L}]+/u).filter(Boolean); // regex-ok: letters only

/** titledName(rows) -> { title, name } for "who is <title> <name>?", or null */
export function titledName(rows) {
  if (!rows?.length || low(rows[0].lemma) !== "who") return null;
  const name = rows.find((x) => x.head === 0 && x.upos === "PROPN"); if (!name) return null;
  const title = rows.find((x) => x.head === name.id && x.id < name.id && ["NOUN", "PROPN"].includes(x.upos) && ["nmod:desc", "compound"].includes(x.deprel) && x.id === name.id - 1);
  return title ? { title: low(title.lemma), name: cap(String(name.form)) } : null;
}

const ask = async (url, getJson) => { if (getJson) return getJson(url); const r = await fetch(url, { headers: { "user-agent": "khora-chat", accept: "application/json" }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const WD = "https://www.wikidata.org/w/api.php?format=json&", WP = "https://en.wikipedia.org/w/api.php?format=json&";
/** candidates({ title, name }) -> [{ id, label, description, years, numeral, intro }] */
export async function candidates({ title, name }, { getJson = null } = {}) {
  const found = await ask(`${WD}action=query&list=search&srlimit=${DIALS.search}&srsearch=${encodeURIComponent(`${name} ${title} haswbstatement:P31=Q5`)}`, getJson);
  const ids = (found?.query?.search ?? []).map((x) => x.title); if (!ids.length) return [];
  const got = await ask(`${WD}action=wbgetentities&props=labels|descriptions|claims|sitelinks&languages=en&sitefilter=enwiki&ids=${ids.join("|")}`, getJson);
  const all = ids.map((id) => got?.entities?.[id]).filter(Boolean);
  const offices = [...new Set(all.flatMap((e) => (e.claims?.P39 ?? []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean)))].slice(0, 50);
  const named = offices.length ? await ask(`${WD}action=wbgetentities&props=labels&languages=en&ids=${offices.join("|")}`, getJson) : null;
  const year = (e, p) => e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value?.time?.slice(1, 5) ?? null;
  const out = all.map((e) => {
    const label = e.labels?.en?.value ?? "", description = e.descriptions?.en?.value ?? "", held = (e.claims?.P39 ?? []).map((c) => named?.entities?.[c.mainsnak?.datavalue?.value?.id]?.labels?.en?.value ?? "");
    // the title as theirs: in a held office, or in the description where it does not begin another's name ("18th King Edward's Own Cavalry")
    const theirs = (t) => { const ws = wordsOf(t); return ws.some((w, i) => low(w) === title && !(ws[i + 1] && ws[i + 1][0] !== ws[i + 1][0].toLowerCase())); };
    const titled = held.some((t) => wordsOf(t).map(low).includes(title)) || theirs(description);
    return titled && wordsOf(label).map(low).includes(low(name)) ? { id: e.id, label, description, years: [year(e, "P569"), year(e, "P570")], numeral: wordsOf(label).find(isRoman) ?? null, page: e.sitelinks?.enwiki?.title ?? null, intro: "" } : null;
  }).filter(Boolean);
  const pages = out.filter((c) => c.page).slice(0, 20);
  if (pages.length) {
    const intro = await ask(`${WP}action=query&prop=extracts&exintro=1&explaintext=1&exlimit=20&redirects=1&titles=${encodeURIComponent(pages.map((c) => c.page).join("|"))}`, getJson).catch(() => null);
    for (const p of Object.values(intro?.query?.pages ?? {})) { const c = pages.find((x) => x.page === p.title); if (c) c.intro = p.extract ?? ""; }
  }
  return out;
}

/** passages({ title, name }) -> [{ file, text, numeral }] from the library on this computer */
export async function passages({ title, name }, { root = LIBRARY() } = {}) {
  const shelves = fs.readdirSync(root).filter((d) => d.length > 2 && d[2] === "-" && Number.isInteger(Number(d.slice(0, 2)))).map((d) => path.join(root, d));
  const phrase = `${cap(title)} ${name}`;
  const files = await new Promise((ok, no) => execFile("/usr/bin/env", ["grep", "-rlIF", "--include=*.txt", phrase, ...shelves], { env: { ...process.env, LC_ALL: "C" }, maxBuffer: 1 << 24, timeout: 120000 }, (e, out) => (e && e.code !== 1 ? no(e) : ok(out.split("\n").filter(Boolean)))));
  const found = [];
  for (const f of files) { const t = fs.readFileSync(f, "utf8"); for (let i = t.indexOf(phrase); i >= 0; i = t.indexOf(phrase, i + 1)) { const after = wordsOf(t.slice(i + phrase.length, i + phrase.length + 8))[0] ?? ""; found.push({ file: path.relative(root, f), text: t.slice(Math.max(0, i - DIALS.reach), i + phrase.length + DIALS.reach), numeral: isRoman(after) ? after : null }); } }
  return found;
}

/** fold(candidates, passages, name) -> { candidates with placed, gathers, quote passages }, unplaced */
export function fold(people, found, name) {
  const caps = (t) => new Set(wordsOf(t).filter((w) => w.length > 3 && w[0] !== w[0].toLowerCase() && low(w) !== low(name)));
  const own = people.map((c) => caps(`${c.label} ${c.description} ${c.intro}`));
  const only = own.map((s, i) => new Set([...s].filter((w) => own.every((o, j) => j === i || !o.has(w)))));
  const placed = people.map(() => []); let unplaced = 0;
  for (const p of found) {
    const words = caps(p.text), score = people.map((c, i) => (p.numeral && c.numeral === p.numeral ? 2 : 0) + (p.numeral && c.numeral && c.numeral !== p.numeral ? -2 : 0) + [...only[i]].filter((w) => words.has(w)).length);
    const best = Math.max(0, ...score), who = score.indexOf(best);
    if (best > 0 && score.lastIndexOf(best) === who) placed[who].push(p); else unplaced++;
  }
  const out = people.map((c, i) => { const n = new Map(); for (const p of placed[i]) for (const w of caps(p.text)) if (only[i].has(w)) n.set(w, (n.get(w) ?? 0) + 1); const { intro, ...kept } = c; return { ...kept, placed: placed[i].length, gathers: [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w), passages: placed[i].slice(0, DIALS.read) }; }).sort((a, b) => b.placed - a.placed);
  return { people: out, unplaced, mentions: found.length, books: new Set(found.map((p) => p.file)).size };
}

/** quoteOf(passages, name, { rowsOf, prefetch, split }) -> the first sentence in which that name DOES something (a kartṛ), read, not matched */
export function quoteOf(list, name, { rowsOf, prefetch = null, split }) {
  const sentences = list.flatMap((p) => split(p.text.split("\n").join(" ")).map((s) => ({ s, file: p.file }))).filter((x) => x.s.includes(name) && x.s.length < 260).slice(0, DIALS.read);
  try { prefetch?.(sentences.map((x) => x.s)); } catch { /* each is read alone */ }
  return sentences.find((x) => { const r = rowsOf(x.s) ?? []; return r.some((w) => w.form === name && (w.panini === "kartṛ" || r.some((h) => h.head === w.id && h.panini === "kartṛ") )); }) ?? null;
}

const years = (c) => (c.years?.[0] ? ` (${c.years[0]}–${c.years[1] ?? ""})` : "");
const told = (c) => `${c.label}, ${c.description || "no description"}${c.description?.includes(c.years?.[0] ?? "\u0000") ? "" : years(c)}`;
/** nameReply(message, { rowsOf, prefetch, split, memory, allowed, getJson, onStatus }) -> a reply, or null when no titled name was asked about */
export async function nameReply(message, { rowsOf, prefetch = null, split, memory, getJson = null, find = passages, onStatus = null }) {
  const asked = titledName(rowsOf(message)); if (!asked) return null;
  const said = `${cap(asked.title)} ${asked.name}`, key = `name:${said}`;
  let known = memory.recall(key); const remembered = !!known?.fold;
  if (!remembered) {
    onStatus?.(`Gathering who “${said}” could be, and what my books say…`);
    let people = [], missed = null;
    try { people = await candidates(asked, { getJson }); } catch (e) { missed = String(e?.message ?? e).slice(0, 120); }
    const found = await find(asked);
    if (!people.length) people = [...new Set(found.map((p) => p.numeral).filter(Boolean))].map((n) => ({ id: `books:${asked.name}:${n}`, label: `${asked.name} ${n}`, description: "named so in my books", years: [], numeral: n, intro: "" }));
    if (!people.length) return null;   // nothing to fold: the ordinary way of answering goes on
    const folded = fold(people, found, asked.name);
    const top = folded.people[0], quote = top?.placed ? quoteOf(top.passages, asked.name, { rowsOf, prefetch, split }) : null;
    // the top one's sentences that hold the name are kept, so a follow-up ("what did he do in the Congo?") is answered from the books at once
    const lines = (top?.passages ?? []).flatMap((p) => split(p.text.split(/\s+/).join(" ")).map((s) => ({ s: s.trim(), file: p.file }))).filter((x) => x.s.includes(asked.name) && x.s.length > 40 && x.s.length < 300).slice(0, 60);
    const kept = { ...folded, people: folded.people.map(({ passages, ...c }) => c), quote, missed, lines };
    if (!missed) memory.keep(key, { fold: kept });   // what could not all be asked is not kept as the whole
    known = { fold: kept };
  }
  const f = known.fold, [top, ...rest] = f.people, others = rest.reduce((n, c) => n + c.placed, 0);
  const view = f.mentions ? `My books say “${said}” ${f.mentions} times, in ${f.books} ${f.books === 1 ? "book" : "books"}` : `My books never say “${said}”`;
  const clear = top && top.placed > others;
  const next = rest.slice(0, DIALS.listed - 1);
  const text = clear
    ? `Most likely ${told(top)}. ${view}; of the ${top.placed + others} I could place, ${top.placed} point there${top.gathers.length ? `, with ${top.gathers.join(", ")} around them` : ""}.${next.length ? ` It could also be ${next.map(told).join("; or ")}.` : ""}`
    : f.people.length === 1 ? `${told(top)}. ${view}.`
      : `${view}, and I can't tell from them which one you mean. When you say “${said}”, do you mean ${[top, ...next].map(told).join("; or ")}?`;
  const cites = [...[top, ...next].filter((c) => c.id.startsWith("Q")).map((c) => ({ label: "Wikidata", id: c.id, url: `https://www.wikidata.org/wiki/${c.id}`, quote: told(c) })), ...(clear && f.quote ? [{ label: "the corpus, a book on this computer", id: f.quote.file, quote: f.quote.s }] : [])];
  memory.note("phrase_met", `met:${key}:${Date.now()}`, { question: message, candidates: f.people.map((c) => ({ id: c.id, label: c.label, placed: c.placed })), answered: clear ? top.id : null, unplaced: f.unplaced });
  return { type: "identity", handled: true, question: message, ...(clear ? { who: { label: top.label, description: top.description, id: top.id, name: asked.name, lines: f.lines ?? [] } } : {}), text, cites, evidence: clear && f.quote ? [{ order: null, text: f.quote.s, given: "a book" }] : [], trace: [{ step: "name_fold", asked: said, candidates: f.people.length, mentions: f.mentions, books: f.books, unplaced: f.unplaced, remembered, ...(f.missed ? { gap: f.missed } : {}) }] };
}

/** fromBooks(figure, question rows) -> a reply from the kept sentences that hold what the follow-up asks about, or null */
export function fromBooks(who, rows, { rowsOf = null } = {}) {
  const asks = (rows ?? []).filter((x) => ["NOUN", "PROPN", "VERB", "ADJ"].includes(x.upos) && !["do", "be", "have"].includes(low(x.lemma))).map((x) => low(x.lemma)).filter((w) => w !== low(who.name));
  if (!asks.length) return null;
  // a note or heading is not a sentence about anyone; among the rest, one in which that name DOES something comes first
  const does = (s) => { const r = rowsOf?.(s) ?? []; return r.some((w) => w.form === who.name && (w.panini === "kartṛ" || r.some((h) => h.id === w.head && h.panini === "kartṛ"))); };
  const found = (who.lines ?? []).filter((x) => !x.s.includes("_") && !x.s.includes("Footnote")).map((x) => ({ ...x, n: asks.filter((w) => low(x.s).includes(w)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.s.length - b.s.length).slice(0, 14).map((x) => ({ ...x, d: does(x.s) ? 1 : 0 })).sort((a, b) => b.d - a.d || b.n - a.n);
  const two = []; for (const x of found) { if (two.length === 2) break; if (!two.some((y) => y.file === x.file)) two.push(x); }
  if (!two.length) return null;
  const book = (f) => f.split("/").at(-1).replace(".txt", "").split("-").slice(1).join(" ");
  return { type: "identity", handled: true, books: two.map((x) => book(x.file)), text: `From the books I hold, on ${who.label}: ${two.map((x) => `“${x.s}” (${book(x.file)})`).join(" ")}`, cites: two.map((x) => ({ label: "the corpus, a book on this computer", id: x.file, quote: x.s })), evidence: two.map((x) => ({ order: null, text: x.s, given: "a book" })), trace: [{ step: "from_books", about: asks }] };
}
