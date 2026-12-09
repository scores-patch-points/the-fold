// chat/organs.mjs — THE ORGANS THE CHAT CALLS ON DEMAND, in one shape, and THE GATE a new one must pass to join them.
//
// AN ORGAN is { id, about, read(rows, ctx) }. read() takes the reader's rows and returns null (not mine: the chat goes on) or { ok, text, cite } | { ok: false, gap, text }.
// It is a pure function: no IO, no model, no network. So any organ, hand-written or grown, can be run and judged the same way.
//
// THE GATE judges a candidate by what it SAYS and, harder, by when it keeps QUIET. It must give each of its own examples exactly, and say nothing to: its own counter-examples,
// every example of every other organ (no poaching), and every ask the chat already handles (the quiet corpus the caller hands in). The first date organ passed its own examples and
// still answered "what did I do 3 days ago?": only a counter-example found it (2026-12-08).
import fs from "node:fs";
import path from "node:path";
import { readWhen, whenParts } from "./when-ask.mjs";
import { readScript, scriptParts, SANSCRIPT } from "./script-ask.mjs";
import { steer } from "./surprise.mjs";
import { readWhenIn, partsOf, vocabularyFor } from "./when-world.mjs";
import { readScriptIn, targetOf } from "./script-world.mjs";
import { given } from "./givens.mjs";

export const ORGANS = Object.freeze([
  Object.freeze({ id: "when", tool: "clock", about: "dates and clock questions, computed", read: readWhen }),
  Object.freeze({ id: "script", tool: "script", about: "a word written in another script", read: readScript }),
]);

// THE ORGANS AS PARSERS (surprise.mjs): each says what it recognised and, where it accounts for the whole message, answers. Accounting for the whole message is accounting for every word.
const everyWord = (rows) => rows.filter((r) => r.upos !== "PUNCT").map((r) => r.id);
const asParser = (o, parts) => ({ id: o.id, parse(rows, ctx) { const answer = o.read(rows, ctx), got = parts(rows); return { found: got.found ?? (answer ? { kind: answer.kind } : null), accounts: answer ? everyWord(rows) : got.accounts, answer }; } });
const ARITHMETIC = Object.freeze({ id: "arithmetic", parse(rows, { compute, text } = {}) { const got = compute?.(text ?? "") ?? null, numbers = rows.filter((r) => r.upos === "NUM").map((r) => r.id);
  return { found: got ? { expression: got.expression } : null, accounts: got ? everyWord(rows) : numbers, answer: got }; } });
export const PARSERS = Object.freeze([ARITHMETIC, asParser(ORGANS[0], whenParts), asParser(ORGANS[1], scriptParts)]);
// in any language but English: the same organs, reading by that language's own marks (ctx: { stem, rowsOf })
const worldWhen = { id: "when", parse(rows, ctx) {
  const answer = readWhenIn(rows, ctx), p = partsOf(rows, vocabularyFor(ctx.stem, ctx.rowsOf));
  const found = { ...(p.offset ? { offset: { n: p.offset.n, unit: p.offset.unit } } : {}), ...(p.date ? { date: p.date } : {}), ...(p.numeric ? { numeric: p.numeric } : {}), ...(p.near ? { near: p.near } : {}), ...(p.asked.length ? { asked: p.asked } : {}) };
  return { found: Object.keys(found).length ? found : null, accounts: answer ? everyWord(rows) : [...p.used], answer };
} };
const worldScript = { id: "script", parse(rows, ctx) {
  const answer = readScriptIn(rows, ctx), t = targetOf(rows.filter((r) => r.upos !== "PUNCT"), Intl.getCanonicalLocales(ctx.stem)[0]);
  return { found: t ? { script: [t.scheme] } : null, accounts: answer ? everyWord(rows) : t ? [t.row.id] : [], answer };
} };
export const WORLD_PARSERS = Object.freeze([worldWhen, worldScript]);

/**
 * askOrgans(rows, ctx) → { steering, made }. Of the parsers that account for the whole message, the one removing the most surprise answers (the first listed, on a tie).
 * `made` is an organ's answer, or null: arithmetic is answered where the chat already answers it, and is read here so that it is steered between and logged.
 */
export function askOrgans(rows, ctx = {}) {
  const steering = steer(rows ?? [], ctx.stem && ctx.stem !== "eng" ? WORLD_PARSERS : PARSERS, ctx), c = steering.chosen, organ = c ? ORGANS.find((o) => o.id === c.parser) : null;
  return { steering, made: organ ? { organ: organ.id, tool: organ.tool, ...c.answer } : null };
}

/** an organ's result as the chat's reply: computed answers stand (types "time" and "calculation"), and each carries who gave it and as of when */
export const organReply = ({ organ, ok, gap, text, cite }) => ({
  type: organ === "script" ? "calculation" : "time", handled: ok, ...(gap ? { gap } : {}), text,
  cites: cite ? [given(cite.label, { quote: cite.quote, ...(cite.id ? { id: cite.id } : cite.label.startsWith("sanscript ") ? { id: dated("sanscript", SANSCRIPT.version) } : {}) })] : [],
});

// ---- WHO GAVE WHAT EACH ORGAN KNOWS, AS OF WHEN, AND HOW IT IS UPDATED. A version's release date is recorded here when the version is taken on; an unrecorded one says so.
export const RELEASED = Object.freeze({ "sanscript 1.3.3": "2025-06-08", "mathjs 15.2.0": "2026-04-07", "mathjs 15.3.0": "2026-11-23" });
const dated = (name, version) => (RELEASED[`${name} ${version}`] ? `released ${RELEASED[`${name} ${version}`]}` : "release date not recorded");
/** "mathjs 15.3.0" → "released 2026-11-23", when the date was recorded */
export const releasedOf = (label) => (RELEASED[label] ? `released ${RELEASED[label]}` : null);
const versionAt = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version; } catch { return null; } };

export function cards() {
  const v = process.versions, math = versionAt(process.env.MATHJS_DIR || path.join(import.meta.dirname, "..", "..", "khora", "node_modules", "mathjs"));
  return [
    { id: "when", on: true, giver: "the calendar and time zone rules this Node ships (ICU, CLDR, IANA tzdata)", version: `ICU ${v.icu}, CLDR ${v.cldr}, tzdata ${v.tz}`, dated: `time zone rules ${v.tz}`, license: "Unicode-3.0; tzdata is public domain",
      url: "https://www.iana.org/time-zones", update: "update Node (it ships the rules), then: node --test chat/when-ask.test.mjs" },
    { id: "script", on: SANSCRIPT.on, giver: "sanscript, by indic-transliteration", package: "@indic-transliteration/sanscript", version: SANSCRIPT.version ?? null, dated: SANSCRIPT.on ? dated("sanscript", SANSCRIPT.version) : SANSCRIPT.why, license: "MIT",
      url: "https://github.com/indic-transliteration/sanscript.js", update: "in the-fold: npm install --save-exact @indic-transliteration/sanscript@VERSION, record its date in RELEASED (chat/organs.mjs), then: node --test chat/organs.test.mjs" },
    { id: "math", on: !!math, giver: "mathjs, by Jos de Jong", package: "mathjs", version: math, dated: math ? dated("mathjs", math) : "not installed: the four operations still work", license: "Apache-2.0",
      url: "https://mathjs.org", update: "in khora: npm install mathjs@VERSION, record its date in RELEASED (chat/organs.mjs), then ask the chat a unit conversion" },
  ];
}

/**
 * gate(read, { answers: [[ask, reply]], quiet: [ask], rowsOf, ctx }) → { pass, said: [of answers given exactly], of, spoke: [asks it should have left alone], threw }
 * `quiet` holds the candidate's counter-examples, the other organs' examples and the chat's own asks together: the gate does not care which.
 */
export function gate(read, { answers = [], quiet = [], rowsOf, ctx = {} }) {
  let said = 0, threw = null; const spoke = [];
  const run = (ask) => { try { return read(rowsOf(ask) ?? [], ctx) ?? null; } catch (e) { threw ??= String(e?.message ?? e).slice(0, 160); return null; } };
  for (const [ask, reply] of answers) if (run(ask)?.text === reply) said++;
  for (const ask of quiet) if (run(ask) !== null) spoke.push(ask);
  return { pass: !threw && said === answers.length && answers.length > 0 && !spoke.length, said, of: answers.length, spoke, threw };
}
