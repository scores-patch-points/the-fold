// How an answer was made, in four steps of depth. Nothing here reads language: the words, their parse and where each came from are
// computed by the engine (/api/disclose) with the chat's own reader. Every string is set as text, never as markup.
//   1  one line under the answer: told by you, looked up (which source, which entry) or computed
//   2  "How this was answered": plain steps, then sources, tools, steps and checks
//   3  every word of the answer, parsed
//   4  a window on one word or one source: the original text, the word marked in it, and how that original was parsed
import { sourcesOf, originOf, plainSteps, gapWords, webUrl } from "./givers.js";

export const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = String(text); return n; };
const add = (node, ...kids) => { node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== "")); return node; };
const button = (cls, text, onClick) => { const b = el("button", cls, text); b.type = "button"; b.onclick = () => onClick(b); return b; };
const words = (s) => String(s ?? "").split("_").join(" ");
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); };
const lf = (s) => String(s).split("\r\n").join("\n").split("\r").join("\n");   // the engine counts places in this form of a text
const LONG = 700, PAGE = 12;   // an original longer than this is quoted in part; sentences are drawn this many at a time

// TEXT IN ANY SCRIPT: every piece of someone's words takes its own direction (right-to-left languages), and is tagged with its language so the right letter shapes are drawn
const own = (node, language = null) => { node.dir = "auto"; if (language) { try { node.lang = Intl.getCanonicalLocales(language)[0]; } catch { /* a code the browser does not know: no tag */ } } return node; };

// ---- the labels, in plain words (the tags are Universal Dependencies and Pāṇini's; the glosses are ours)
const POS = { NOUN: "noun", PROPN: "name", VERB: "verb", AUX: "helper verb", PRON: "pronoun", DET: "determiner", ADP: "preposition", ADJ: "adjective", ADV: "adverb", NUM: "number", PUNCT: "punctuation", CCONJ: "joining word", SCONJ: "clause opener", PART: "particle", INTJ: "interjection", SYM: "symbol", X: "other" };
const REL = { root: "main word", nsubj: "subject", csubj: "clause as subject", obj: "object", iobj: "indirect object", ccomp: "clause as object", xcomp: "open complement", obl: "other complement", nmod: "noun modifier", amod: "adjective modifier", advmod: "adverb modifier", advcl: "adverb clause", acl: "clause about a noun", appos: "same thing again", nummod: "number modifier", det: "determiner", clf: "classifier", case: "case marker", mark: "clause marker", aux: "helper", cop: "linking verb", conj: "joined item", cc: "joiner", compound: "part of a compound", flat: "part of a name", fixed: "fixed phrase", goeswith: "part of a word", vocative: "address", expl: "placeholder", discourse: "aside", dislocated: "moved phrase", parataxis: "side clause", list: "list item", orphan: "left over", reparandum: "self-correction", punct: "punctuation", dep: "unclear" };
const relWords = (d) => { if (!d) return ""; const [base, sub] = d.split(":"); return `${REL[base] ?? base}${sub === "pass" ? " (passive)" : sub === "poss" ? " (possessor)" : sub ? ` (${sub})` : ""}`; };

// ---- asking the engine to parse and trace one reply (once per message; asked again after a failure)
const asked = new WeakMap();
function parsed(ctx) {
  let p = asked.get(ctx.m);
  if (!p) {
    const sources = ctx.sources.flatMap((s) => s.texts.map((t) => ({ key: t.key, text: t.text, ...(Number.isInteger(t.order) ? { order: t.order, thread: ctx.thread } : {}) })));
    p = fetch("/api/disclose", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answer: ctx.reply.text ?? "", sources, strict: ctx.reply.handled === false, calc: ctx.reply.calc ?? null }) })
      .then(async (res) => {
        const old = "The engine that is running cannot parse words yet. Restart The Fold, then open this again.";
        if (res.status === 404) throw new Error(old);
        const j = await res.json().catch(() => { throw new Error(old); });
        if (!res.ok || j.error) throw new Error(`The engine could not parse this: ${j.error ?? res.status}`);
        return j;
      }, () => { throw new Error("The engine is not answering."); });
    p.catch(() => asked.delete(ctx.m));
    asked.set(ctx.m, p);
  }
  return p;
}
/** fills a box once the parse is here */
function whenParsed(box, ctx, draw) {
  const note = el("p", "dx-note", "Parsing…"); note.setAttribute("role", "status");
  box.replaceChildren(note); box.setAttribute("aria-busy", "true");
  // a long wait is said and explained: nothing else on the page moves while a language's reader loads
  const slow = setTimeout(() => { note.textContent = "Still parsing. The first time a language is read, its reader has to load, which can take a few minutes."; }, 6000);
  return parsed(ctx).finally(() => clearTimeout(slow)).then((data) => { box.replaceChildren(...draw(data).filter(Boolean)); box.removeAttribute("aria-busy"); },
    (e) => { box.replaceChildren(el("p", "dx-note dx-warn", e.message), button("dx-btn", "Try again", () => whenParsed(box, ctx, draw))); box.removeAttribute("aria-busy"); });
}

// ---- pieces
/** a <details> whose inside is built the first time it is opened */
function level(cls, title, hint, build) {
  const d = el("details", cls), s = el("summary"), inner = el("div", "dx-inner");
  add(s, el("span", "dx-sum", title), hint ? el("span", "dx-hint", hint) : null);
  add(d, s, inner);
  let built = false;
  d.addEventListener("toggle", () => { if (d.open && !built) { built = true; build(inner); } });
  return d;
}

function link(url) {
  const u = webUrl(url); if (!u) return null;
  const a = el("a", "dx-link", u.href); a.href = u.href; a.target = "_blank"; a.rel = "noopener noreferrer"; return a;
}

/** where it is, when it was read, under what licence; for a web source a missing one is said */
function facts(source) {
  const dl = el("dl", "dx-facts");
  const row = (k, v) => { if (v === null) return; add(dl, el("dt", "", k), add(el("dd", v === undefined ? "dx-missing" : ""), v === undefined ? "not given by the engine" : v)); };
  const web = source.kind === "looked";
  if (source.local) row("Where", "a file in the reading collection on this computer");
  row("Link", link(source.url) ?? (web && !source.local ? undefined : null));
  row("Read on", source.retrieved ? when(source.retrieved) : web ? undefined : null);
  row("Licence", source.license ?? (web ? undefined : null));
  return dl.childElementCount ? dl : null;
}

const placeOf = (t) => (t.where ? `from your message number ${t.where.n}${t.where.message.trim() === t.text.trim() ? "" : " (one sentence of it)"}` : null);

/** the original text, quoted exactly, with ranges marked: ranges = [{ start, end, cls }] in the text, not overlapping. `part` quotes only that stretch of it, with … where it goes on */
function quote(text, ranges = [], part = null) {
  const q = own(el("blockquote", "dx-quote")), t = lf(text), from = part?.from ?? 0, to = part?.to ?? t.length; let at = from;
  if (from > 0) add(q, "… ");
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    if (r.start < at || r.end > to) continue;
    add(q, t.slice(at, r.start), el("mark", r.cls, t.slice(r.start, r.end))); at = r.end;
  }
  add(q, t.slice(at, to), to < t.length ? " …" : null);
  return q;
}
/** a long original opened at one sentence: that sentence and its neighbours, and a button for all of it */
function excerpt(text, ranges, sentences, at) {
  if (lf(text).length <= LONG) return quote(text, ranges);
  const a = sentences[Math.max(0, at - 1)], b = sentences[Math.min(sentences.length - 1, at + 1)], box = el("div");
  const all = button("dx-btn", "Show the whole original", () => { const q = quote(text, ranges); box.replaceChildren(q); bringIntoView(q.querySelector(".dx-focus")); });
  return add(box, quote(text, ranges, { from: a.offset, to: b.offset + b.text.length }), all);
}
/** a long list drawn a page at a time */
function paged(items, size, draw, noun) {
  const box = el("div"), list = el("div"); let at = 0;
  const next = (focus) => {
    const nodes = items.slice(at, at + size).map((x, i) => draw(x, at + i)); at += nodes.length; list.append(...nodes);
    const left = items.length - at; more.hidden = !left; more.textContent = `Show ${Math.min(size, left)} more ${noun} (${left} left)`;
    if (focus && nodes[0]) { nodes[0].tabIndex = -1; nodes[0].focus(); }
  };
  const more = button("dx-btn", "", () => next(true));
  add(box, list, more); next(false);
  return box;
}

function quoteNote(source, t) {
  if (t.asked) return "Your question, which holds the numbers.";
  if (source.kind === "told") return placeOf(t) ? `You wrote this: ${placeOf(t)}.` : "You wrote this.";
  if (t.record || source.record) return "Wikidata stores facts as data, not sentences. This line is the engine’s wording of the record.";
  return null;
}

// A MARK is what the reader tagged as punctuation AND holds no letter or digit: a reader that tags a number "punctuation" (Persian digits, 2026-11-30) must not make it vanish
const isMark = (t) => (t.upos === "PUNCT" || t.upos === "SYM") && !/[\p{L}\p{N}]/u.test(t.form);   // regex-ok: asks whether the characters include any letter or digit, a property of the script and not of a language
const headOf = (sentence, tok) => (tok.head === 0 ? null : sentence.tokens.find((x) => x.id === tok.head)?.form);
const KIND = { found: "found in an original", computed: "computed", none: "no source" };

// the grammatical roles: a word that only serves its head is written bare inside the head's brackets, in a quieter colour
const SERVES = new Set(["viśeṣaṇa", "vibhakti", "sahāyaka", "samāsa", "samuccaya", "nipāta", "virāma"]);
// ---- the bracket layout: fit on one line, or break every child onto its own (the pretty-printers' rule: Oppen 1980, Wadler's `group`). It is measured, not
// counted: the same sentence takes more lines in a narrow column than in a wide one, in any script
function layTree(box) {
  box.classList.add("dx-try");   // as one line, to measure it, closing brackets included
  const range = document.createRange(); range.selectNodeContents(box);
  const fits = range.getBoundingClientRect().width <= box.clientWidth - parseFloat(getComputedStyle(box).paddingInlineStart) + 0.5;
  box.classList.remove("dx-try");
  box.classList.add(fits ? "dx-flat" : "dx-broken");
  if (!fits) for (const k of box.querySelectorAll(":scope > .dx-node")) layTree(k);
}
function layOut(line, text) {
  // the sentence sets the direction of the whole block, by the browser's own first-strong-letter rule (no list of languages)
  if (!line.dir) { const probe = el("span", "", text); probe.dir = "auto"; line.append(probe); line.dir = getComputedStyle(probe).direction; probe.remove(); }
  // a deep parse can outrun a narrow column: then the step narrows, and after that a role may stand on the line above its word; only then does the block scroll sideways
  for (const tight of [[], ["dx-narrow"], ["dx-narrow", "dx-loose"]]) {
    line.classList.remove("dx-narrow", "dx-loose"); line.classList.add(...tight);
    for (const n of line.querySelectorAll(".dx-flat, .dx-broken")) n.classList.remove("dx-flat", "dx-broken");
    for (const n of line.querySelectorAll(":scope > .dx-node")) layTree(n);
    if (line.scrollWidth <= line.clientWidth) break;
  }
}
/** lay the tree out when it first has a width (a closed level has none), and again whenever that width changes */
function watchTree(line, text) {
  let width = 0;
  new ResizeObserver(() => requestAnimationFrame(() => { const now = line.clientWidth; if (now && now !== width) { width = now; layOut(line, text); } })).observe(line);
}

/** the sentence as its parse tree in prefix notation: (head role:word role:(head word word)). The head comes first; brackets hold a word with
 *  everything that belongs to it, so "belongs to" needs no column. Bare words come first after the head, the rest in sentence order. Every word stands once; punctuation is left to the full table.
 *  Layout (layTree): a bracket stays on one line if it fits; otherwise its head and bare words keep the first line and every other child starts its own, indented.
 *  `kindOf` underlines a word by where it came from. */
export function tree(sentence, labels, { mark = new Map(), onPick = null, kindOf = null } = {}) {
  const words = sentence.tokens.filter((t) => !isMark(t)), byId = new Map(sentence.tokens.map((t) => [t.id, t]));
  // a word's parent is the nearest word above it (a mark in between is stepped over); a word with none stands at the top
  const parent = (t) => { let h = byId.get(t.head), n = 0; while (h && isMark(h) && n++ < 8) h = byId.get(h.head); return h && h !== t ? h.id : 0; };
  const kids = new Map(); for (const t of words) { const p = parent(t); const a = kids.get(p); if (a) a.push(t); else kids.set(p, [t]); }
  // a bare word (one that only serves, with nothing under it) is listed right after its head, ahead of the brackets, so it is not left behind them
  const bare = (t) => SERVES.has(t.panini) && !kids.get(t.id)?.length;
  const seen = new Set();

  const word = (tok) => {
    const role = tok.panini ? labels?.[tok.panini] ?? tok.panini : "", part = POS[tok.upos] ?? tok.upos ?? "", kind = kindOf ? kindOf(tok) : null;
    const cls = ["dx-w", kind ? `dx-${kind}` : "", SERVES.has(tok.panini) ? "dx-serves" : "", mark.get(tok.id) ?? ""].filter(Boolean).join(" ");
    const cell = own(onPick ? button(cls, tok.form, (b) => onPick(tok, b)) : el("span", cls, tok.form), sentence.language);
    const head = headOf(sentence, tok);
    cell.title = [role, part, tok.lemma && tok.lemma !== tok.form ? `dictionary form: ${tok.lemma}` : null, `${relWords(tok.deprel)}${head ? ` of “${head}”` : ""}`, tok.panini, tok.written ? `written “${tok.written}”` : null, tok.recased?.typed ? `typed “${tok.recased.typed}”` : null].filter(Boolean).join(" · ");
    if (onPick) cell.setAttribute("aria-label", [tok.form, part, role, kind ? KIND[kind] : null].filter(Boolean).join(", "));
    return cell;
  };
  // a UNIT is kept together: the role, the opening bracket and the word they belong to, and later any brackets that close after that word
  const node = (tok, depth) => {
    seen.add(tok.id);
    const under = (kids.get(tok.id) ?? []).filter((k) => !seen.has(k.id)), box = el("span", "dx-node"), first = el("span", "dx-head"), unit = el("span", "dx-unit");
    add(box, add(first, unit));
    // the role is written once, before the word or the bracket it names; the top of the tree and the serving words need none.
    // Its name is isolated and the colon is not, so in a right-to-left sentence the colon still stands between the role and its word
    if (depth && tok.panini && !SERVES.has(tok.panini)) add(unit, add(el("span", "dx-role"), el("bdi", "", labels?.[tok.panini] ?? tok.panini), ":"));
    if (!under.length) { add(unit, word(tok)); return box; }
    const paren = (c) => el("span", `dx-paren dx-d${depth % 3}`, c);
    add(unit, paren("("), word(tok));
    for (const k of under.filter(bare)) add(first, " ", node(k, depth + 1));
    for (const k of under.filter((k) => !bare(k))) add(box, " ", node(k, depth + 1));
    // a closing bracket is tied to the last word written, so it never starts a line
    [...box.querySelectorAll(".dx-unit")].at(-1).append(paren(")"));
    return box;
  };
  const line = el("div", "dx-tree");
  for (const t of [...(kids.get(0) ?? []), ...words]) if (!seen.has(t.id)) add(line, line.childNodes.length ? " " : null, node(t, 0));
  watchTree(line, words.map((t) => t.form).join(" "));
  return line;
}

/** every field of a sentence's words, one row a word */
function table(sentence, labels, { mark = new Map(), onPick = null, only = null } = {}) {
  const wrap = el("div", "dx-tablewrap"), t = el("table", "dx-table"), head = el("tr");
  add(head, ["Word", "Part of speech", "Relation", "Role (Pāṇini)"].map((c) => { const th = el("th", "", c); th.scope = "col"; return th; }));
  const body = el("tbody");
  for (const tok of sentence.tokens) {
    if (only !== null && tok.id !== only) continue;   // one row, with its head still named from the whole sentence
    const tr = el("tr", mark.get(tok.id) ?? ""), owner = headOf(sentence, tok);
    const word = add(el("span"), own(onPick ? button("dx-word", tok.form, (b) => onPick(tok, b)) : el("span", "dx-form", tok.form), sentence.language),
      tok.lemma && tok.lemma !== tok.form ? el("span", "dx-lemma", ` (${tok.lemma})`) : null, tok.written ? el("span", "dx-lemma", ` written “${tok.written}”`) : null, tok.recased?.typed ? el("span", "dx-lemma", ` typed “${tok.recased.typed}”`) : null);
    const two = (main, rawTag) => add(el("span"), main || "—", rawTag ? el("span", "dx-raw", ` ${rawTag}`) : null);
    const cells = [word, two(POS[tok.upos] ?? tok.upos, tok.upos), two(`${relWords(tok.deprel)}${owner ? ` → ${owner}` : ""}`, tok.deprel), two(tok.panini ? labels?.[tok.panini] ?? tok.panini : null, tok.panini)];
    add(tr, cells.map((c) => add(el("td"), c)));
    body.append(tr);
  }
  add(t, add(el("thead"), head), body);
  return add(wrap, t);
}
const parseView = (sentence, labels, opts = {}) => add(el("div", "dx-parse"), tree(sentence, labels, opts), level("dx-level dx-full", "Full table", "", (inner) => add(inner, table(sentence, labels, opts))));

const readNote = (s) => [s.held ? "This is the very reading the conversation holds." : null, s.readAs, s.by ? `Reader: khora ${s.by}.` : null].filter(Boolean).join(" ");
const gapNote = (r) => (r?.gap ? el("p", "dx-note dx-warn", `Not parsed: ${gapWords(r.gap.gap)}${r.language ? ` (${r.language})` : ""}. ${r.gap.detail ?? ""}`) : null);

// ---- level 4: the window
let dialog = null, stack = [], opener = null;
function ensureDialog() {
  if (dialog) return dialog;
  dialog = el("dialog", "dx-modal"); dialog.setAttribute("aria-labelledby", "dxTitle");
  dialog.addEventListener("close", () => { stack = []; const back = opener; opener = null; if (back?.isConnected) back.focus(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  return dialog;
}
function show(page, from) {
  const d = ensureDialog();
  if (!d.open) { opener = from ?? document.activeElement; stack = []; }
  stack.push(page); paint(); if (!d.open) d.showModal();
  d.querySelector(".dx-title").focus();
}
function paint() {
  const page = stack.at(-1), bar = el("div", "dx-bar"), body = el("div", "dx-body");
  const title = el("h2", "dx-title", page.title); title.id = "dxTitle"; title.tabIndex = -1;
  add(bar, stack.length > 1 ? button("dx-btn", "Back", () => { stack.pop(); paint(); dialog.querySelector(".dx-title").focus(); }) : null, title, button("dx-btn dx-close", "Close", () => dialog.close()));
  dialog.replaceChildren(bar, body); body.scrollTop = 0;
  page.draw(body);
}
const section = (title, ...kids) => add(el("section", "dx-sec"), el("h3", "", title), ...kids);
const bringIntoView = (node) => requestAnimationFrame(() => node?.scrollIntoView({ block: "nearest" }));

// ---- level 4: one source
export function openSource(ctx, source, from) {
  show({ title: source.kind === "told" ? "What you told me" : source.name, draw: (body) => {
    if (source.kind === "told") add(body, el("p", "dx-note", "The source is you, in this chat."));
    if (!source.named) add(body, el("p", "dx-note dx-warn", "The engine did not name this source precisely."));
    add(body, facts(source));
    if (source.kind === "computed" && ctx.reply.calc) add(body, section("What was computed", el("p", "dx-expr", `${ctx.reply.calc.expression} = ${ctx.reply.calc.value}`)));
    const all = ctx.sources.filter((s) => s === source || (source.kind === "computed" && s.kind === "told"));
    const texts = all.flatMap((s) => s.texts.map((t) => ({ s, t })));
    if (!texts.length) { add(body, section("The original", el("p", "dx-note dx-warn", source.kind === "looked" ? "No original text came with this source: the engine sent no quote, so none is shown." : "This source has no text to quote."))); return; }
    const box = el("div"); add(body, box);
    whenParsed(box, ctx, (data) => texts.map(({ s, t }, i) => {
      const read = data.sources.find((x) => x.key === t.key);
      const used = [];   // the words of this original that stand in the answer too
      for (const a of data.answer.sentences) for (const tok of a.tokens) for (const f of tok.from ?? []) if (f.source === t.key) {
        const sent = read?.sentences[f.sentence], w = sent?.tokens.find((x) => x.id === f.token);
        if (w && w.start !== null) used.push({ start: sent.offset + w.start, end: sent.offset + w.end, cls: "dx-used", sentence: f.sentence, token: f.token });
      }
      const note = quoteNote(s, t);
      const sentences = read?.sentences ?? [];
      const one = (sent, si) => add(el("div", "dx-sentenceblock"), parseView(sent, data.labels, { mark: new Map(used.filter((u) => u.sentence === si).map((u) => [u.token, "dx-hit"])) }));
      return section(texts.length > 1 ? `Original text ${i + 1}` : "The original, word for word", note ? el("p", "dx-note", note) : null, quote(t.text, used),
        used.length ? el("p", "dx-note", "Marked words also stand in the answer.") : null,
        sentences.length ? add(el("div"), el("h4", "", "How the original was parsed"), el("p", "dx-note", readNote(sentences[0])), paged(sentences, PAGE, one, "sentences")) : gapNote(read),
        read?.truncated || read?.cut ? el("p", "dx-note dx-warn", "This text is very long: only its first part is parsed.") : null);
    }));
  } }, from);
}

// ---- level 4: all of several sources, each named, to choose from
function openList(ctx, sources, from) {
  show({ title: `${sources.length} sources`, draw: (body) => add(body, add(el("ol", "dx-list"), sources.map((s) => add(el("li"), button("dx-name", s.name, (b) => openSource(ctx, s, b)))))) }, from);
}

// ---- level 4: one word of the answer
const RECORD = "Wikidata stores facts as data, not sentences, so this is the engine’s wording of the record.";
function openWord(ctx, data, si, tok, from) {
  const sentence = data.answer.sentences[si];
  show({ title: `“${tok.form}”`, draw: (body) => {
    const marked = sentence.tokens.filter((t) => t.id === tok.id && t.start !== null).map((t) => ({ start: t.start, end: t.end, cls: "dx-focus" }));
    add(body, section("In the answer", quoteLine(sentence.text, marked), table(sentence, data.labels, { only: tok.id }), el("p", "dx-note", [tok.written ? `In the sentence this is part of the written word “${tok.written}”.` : null, tok.karakaVia ? `Role decided by: ${words(tok.karakaVia)}.` : null, readNote(sentence)].filter(Boolean).join(" "))));
    add(body, whereFrom(ctx, data, tok));
  } }, from);
}
const quoteLine = (text, ranges) => { const q = quote(text, ranges); q.className = "dx-line"; return q; };

function whereFrom(ctx, data, tok) {
  const textOf = (key) => { for (const s of ctx.sources) { const t = s.texts.find((x) => x.key === key); if (t) return { s, t }; } return null; };
  const cited = ctx.sources.filter((s) => s.kind !== "told" || s.texts.some((t) => !t.asked));
  const openers = (list) => add(el("div", "dx-openers"), list.map((s) => button("dx-btn", `Open: ${s.name}`, (b) => openSource(ctx, s, b))));
  if (isMark(tok)) return section("Where it came from", el("p", "dx-note", "Punctuation is not traced to a source."));
  if (tok.computed && ctx.reply.calc) {
    const computer = ctx.sources.find((s) => s.kind === "computed"), yours = ctx.sources.flatMap((s) => s.texts.filter((t) => t.asked).map((t) => ({ s, t })))[0];
    const read = yours && data.sources.find((x) => x.key === yours.t.key);
    return section("Where it came from", el("p", "", `It was computed. ${ctx.reply.calc.by} worked out:`), el("p", "dx-expr", `${ctx.reply.calc.expression} = ${ctx.reply.calc.value}`),
      yours ? add(el("div"), el("p", "dx-note", "The numbers were read from your message:"), quote(yours.t.text), el("h4", "", "How your message was parsed"), paged(read?.sentences ?? [], PAGE, (s) => parseView(s, data.labels), "sentences")) : null,
      computer ? openers([computer]) : null);
  }
  const found = (tok.from ?? []).map((f) => ({ f, ...textOf(f.source) })).filter((x) => x.t);
  if (found.length) {
    const places = found.map(({ f, s, t }) => () => {
    const read = data.sources.find((x) => x.key === f.source), sent = read.sentences[f.sentence], w = sent.tokens.find((x) => x.id === f.token);
    const run = sent.tokens.filter((x) => f.words.includes(x.id) && x.start !== null), ranges = [];
    if (w.start !== null) {
      const from0 = Math.min(...run.map((x) => x.start)), to = Math.max(...run.map((x) => x.end)), o = sent.offset;
      if (from0 < w.start) ranges.push({ start: o + from0, end: o + w.start, cls: "dx-run" });
      ranges.push({ start: o + w.start, end: o + w.end, cls: "dx-focus" });
      if (to > w.end) ranges.push({ start: o + w.end, end: o + to, cls: "dx-run" });
    }
    const how = [f.how === "form" ? "The same word stands here." : `The same dictionary form stands here: the original says “${w.form}”.`,
      f.run > 1 ? `It is one of ${f.run} words that match in the same order.` : "Only this word matches, so it shows the word is there, not that the answer copied it."].join(" ");
    const q = excerpt(t.text, ranges, read.sentences, f.sentence);
    return section(s.kind === "told" ? "Found in what you told me" : `Found in ${s.name}`, el("p", "dx-note", [how, t.record || s.record ? RECORD : null, s.kind === "told" && placeOf(t) ? `You wrote it ${placeOf(t).replace("from your", "in your")}.` : null].filter(Boolean).join(" ")),
      q, facts(s), el("h4", "", "How that original sentence was parsed"), parseView(sent, data.labels, { mark: new Map([...f.words.map((id) => [id, "dx-near"]), [f.token, "dx-hit"]]) }), el("p", "dx-note", readNote(sent)), openers([s]));
    });
    // the first place is shown; any others wait one step further in, so the text keeps the room
    return add(el("div"), places[0](), places.length > 1 ? level("dx-level", `Also found in ${places.length - 1} other place${places.length > 2 ? "s" : ""}`, "", (inner) => add(inner, places.slice(1).map((p) => p()))) : null);
  }
  const withText = cited.filter((s) => s.texts.some((t) => !t.asked)), without = cited.filter((s) => !s.texts.length && s.kind === "looked");
  const why = ctx.reply.handled === false ? `The fold wrote this sentence itself to say what it could not do. This word was not found in any original.${without.length ? " The pages it cites came without their original text, so nothing can be shown from them." : ""}`
    : ctx.reply.kind === "read" ? "These are the fold’s own words, acknowledging what you told it."
    : withText.length ? "This word was not found in the original text that came with the answer, so no source is shown for it. The fold writes some wording itself, and may write a value differently from its source."
    : without.length ? "The reply cites a source, but no original text came with it, so this word cannot be shown in it."
    : "The reply came with no source. These are the fold’s own words.";
  return section("No source for this word", el("p", "", why), ctx.reply.handled !== false && without.length && withText.length ? el("p", "dx-note", "Some cited sources came without their original text.") : null, cited.length ? openers(cited) : null);
}

// ---- level 3: every word of the answer
function wordsPanel(inner, ctx) {
  const box = el("div"); inner.append(box);
  whenParsed(box, ctx, (data) => {
    const sentences = data.answer.sentences;
    if (!sentences.length) return [gapNote(data.answer) ?? el("p", "dx-note", "This reply has no words to parse.")];
    const kindOf = (tok) => (tok.computed ? "computed" : tok.from?.length ? "found" : "none");
    const one = (s, si) => add(el("div", "dx-sentenceblock"), parseView(s, data.labels, { kindOf, onPick: (tok, b) => openWord(ctx, data, si, tok, b) }));
    return [el("p", "dx-note", "(head role:word). Choose a word for its source. Underline: solid in a source, double computed, dotted none."),
      paged(sentences, PAGE, one, "sentences"),
      data.answer.cut || data.answer.truncated ? el("p", "dx-note dx-warn", "This answer is very long: only its first part is parsed.") : null,
      el("p", "dx-note", readNote(sentences[0]))];
  });
}

// ---- level 2: sources, tools, steps and checks
const STANDING = { supported: "holds", licensed: "rests on a source’s word", refuted: "ruled out", unresolved: "open", suspended: "on hold", candidate: "not tested", unlicensed: "has no ground", stale: "needs re-checking", withdrawn: "withdrawn" };
const pretty = (v) => { try { return JSON.stringify(typeof v === "string" ? JSON.parse(v) : v, null, 2); } catch { return String(v); } };
const raw = (title, value) => level("dx-level dx-raw", title, "", (inner) => add(inner, el("pre", "dx-pre", pretty(value))));

function details(inner, ctx) {
  const r = ctx.reply;
  const cards = ctx.sources.map((s) => add(el("div", "dx-card"),
    button("dx-name", s.kind === "told" ? "You, in this chat" : s.name, (b) => openSource(ctx, s, b)),
    facts(s),
    s.texts.map((t) => add(el("div"), quoteNote(s, t) ? el("p", "dx-note", quoteNote(s, t)) : null, quote(t.text.length > 400 ? `${t.text.slice(0, 400)}…` : t.text))),
    !s.texts.length && s.kind === "looked" ? el("p", "dx-note dx-missing", "No original text: the engine sent no quote.") : null));
  add(inner, section("Sources", cards.length ? cards : el("p", "dx-note", "This reply came with no source.")));
  const tools = r.tools ?? [];
  if (tools.length) add(inner, section("Tools used", add(el("ol", "dx-list"), tools.map((t) => {
    const li = el("li"), res = String(t.result ?? "");
    add(li, el("code", "", t.name), ` asked: ${Object.values(t.args ?? {}).join(", ") || "nothing"}`);
    return add(li, res.length > 160 ? raw("What it returned", res) : el("div", "dx-sub", `returned: ${res}`));
  }))));
  const trace = r.trace ?? [];
  if (trace.length) add(inner, section("Steps recorded", add(el("ol", "dx-list"), trace.map((t) => {
    const { step, ...rest } = t, li = el("li"); add(li, el("code", "", words(step)));
    return add(li, Object.keys(rest).length ? raw("Details", rest) : null);
  }))));
  const th = r.thought;
  if (th) add(inner, section("Checks (janus)", !th.on ? el("p", "dx-note dx-warn", `Nothing was tested: ${th.why ?? "janus is not mounted"}.`) : add(el("ul", "dx-list"), (th.claims ?? []).map((c) => {
    const li = el("li");
    add(li, el("span", `dx-stand dx-${c.standing}`, STANDING[c.standing] ?? c.standing), ` ${c.label}`);
    return add(li, el("div", "dx-sub", [c.assessed?.by ? `tested by ${c.assessed.by}` : "not tested", c.assessed?.method ? `by ${c.assessed.method}` : null, c.assessed?.basis ?? c.because?.join("; ")].filter(Boolean).join(" · ")));
  }))));
  if (r.gap) add(inner, section("Why there is no answer", el("p", "", `${gapWords(r.gap)}.`), el("p", "dx-note", `Engine’s name for this: ${r.gap}`)));
  add(inner, raw("The whole record from the engine", r));
}

/** WHAT WAS SENT TO THE MODEL, exactly (the owner, 2026-12-11: "we need to see precisely what was prompted"): every model call this reply's turn made, verbatim, in the order made. For each: which model, where it ran, what went out (for the
 *  remote model the exact string handed to the opencode program; for a local one the messages as they were handed to it, role by role), what Gary read of it, and what came back or why it did not. Nothing is summarised. Pure: it draws what the engine sent. */
function promptedPanel(inner, calls) {
  calls.forEach((c, i) => {
    const remote = c.where !== "this computer", head = `${i + 1}. To ${c.model ?? "no model"}, ${remote ? `on ${c.where}` : "on this computer"}${c.schema ? " · with a schema (a decoder's call)" : ""}${c.chars ? ` · ${c.chars.toLocaleString()} characters` : ""}`;
    const box = el("div", "dx-call"); add(box, el("h4", "dx-callhead", head));
    if (c.gary) add(box, el("p", "dx-note", c.gary.refused?.length ? `Gary refused it: ${c.gary.refused.join(", ")}.` : `Gary read it: ${c.gary.findings?.length ? c.gary.findings.map((f) => `${f.rule} (${f.severity})`).join(", ") : "no findings"}${c.gary.struckChars ? `; struck ${c.gary.struckChars} characters of addresses` : ""}${c.gary.gaps?.length ? `; not checked: ${c.gary.gaps.join(", ")}` : ""}.`));
    const sent = c.sent != null ? c.sent : (c.messages ?? []).map((m) => `[${m.role}]\n${m.content}`).join("\n\n");
    add(box, el("h5", "dx-calllabel", remote && c.sent != null ? "What was handed to the opencode program, exactly" : "What was sent, message by message, exactly"), el("pre", "dx-pre dx-prompt", sent));
    if (c.sentCut || (c.messages ?? []).some((m) => m.cut)) add(box, el("p", "dx-note dx-warn", "Long: the text above is cut where the engine's record stops, and the rest was still sent."));
    add(box, el("p", "dx-note", `Settings: temperature ${c.options?.temperature}, at most ${c.options?.maxTokens} tokens${c.options?.seed != null ? `, seed ${c.options.seed}` : ""}.`));
    if (c.error) add(box, el("p", "dx-note dx-warn", `It did not answer: ${c.error}`));
    else if (c.reply != null) add(box, el("h5", "dx-calllabel", "What came back, exactly"), el("pre", "dx-pre dx-prompt", c.reply));
    add(inner, box);
  });
}

/** everything under one reply: the origin line, and "How this was answered", closed until asked for */
export function disclosure({ m, reply, question, history, thread }) {
  const ctx = { m, reply, thread, sources: sourcesOf(reply, { question, history }) };
  const o = originOf(reply, ctx.sources), line = el("p", `dx-origin dx-o-${o.kind}`);
  add(line, el("span", "dx-tag", o.tag), " ", o.parts.map((p) => (typeof p === "string" ? p : own(button("dx-src", p.text, (b) => (p.all ? openList(ctx, p.all, b) : openSource(ctx, p.source, b)))))));
  if (reply.error) return [line, el("p", "dx-note dx-warn", reply.error)];
  const named = o.tag ? [line] : [];
  const how = level("dx-level dx-how", "How this was answered", "", (inner) => {
    add(inner, add(el("ol", "dx-steps"), plainSteps(reply, ctx.sources).map((s) => el("li", "", s))),
      level("dx-level", "Sources, tools and checks", "", (more) => details(more, ctx)),
      level("dx-level", "Every word of the answer, parsed", "", (more) => wordsPanel(more, ctx)));
  });
  const prompted = Array.isArray(reply.prompted) && reply.prompted.length ? level("dx-level dx-prompted", "What was sent to the model", `${reply.prompted.length} call${reply.prompted.length === 1 ? "" : "s"}, exactly as sent`, (inner) => promptedPanel(inner, reply.prompted)) : null;
  return [...named, how, ...(prompted ? [prompted] : [])];
}
