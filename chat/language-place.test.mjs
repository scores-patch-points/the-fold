// language-place.test.mjs — placeByPriors and readableWords, with priors and an identifier handed in (no priors home needed). The real-priors cases are in language-gate.test.mjs; the measured numbers in eval/language-gate-short.
import test from "node:test"; import assert from "node:assert/strict";
const { placeByPriors, readableWords } = await import("./language-place.mjs").catch(() => ({}));
const T = { skip: placeByPriors ? false : "language-place.mjs (or the gate it imports) is not in this checkout" };
// a prior holds forms { word: { UPOS: count } }; ANCHOR_COUNT is 10, MIN_WORDS 2 (language-gate.mjs)
const f = (o) => ({ forms: Object.fromEntries(Object.entries(o).map(([w, n]) => [w, { X: n }])) });
const PRIORS = { spa: f({ quién: 40, quien: 264, eres: 8, como: 1593, estas: 136, años: 50, no: 3106 }), glg: f({ como: 365, estas: 67 }), por: f({ como: 748, estas: 12 }), fra: f({ prób: 5, no: 44 }), ita: f({ è: 100, già: 149 }), cat: f({ e: 900, già: 3 }) };
const english = (w) => ["no", "who", "are", "you", "smiled"].includes(w);
const run = (words, text, over = {}) => placeByPriors(words, text, { declared: "eng", declaredKnows: english, isName: () => false, stems: Object.keys(PRIORS), priorOf: (s) => PRIORS[s], identify: (t, o) => ({ confident: true, language: o.stems[o.stems.length - 1], margin: 20 }), ...over });
test("every readable word held by one prior, an anchor, and that language winning the English duel: placed", T, () => {
  const r = run(["quien", "eres"], "quien eres?"); assert.equal(r.language, "spa"); assert.deepEqual(r.candidates, ["spa"]);
});
test("a word typed without marks meets the prior's marked spelling; a word typed WITH marks is looked up exactly", T, () => {
  assert.equal(run(["quién", "eres"], "¿quién eres?")?.language, "spa");
  assert.equal(run(["quien", "años"], "quien años")?.language, "spa");
  assert.equal(run(["anos", "quien"], "anos quien")?.language, "spa", "unmarked 'anos' meets 'años'");
  assert.equal(run(["già", "è"], "già è")?.language, "ita", "marked words are exact: cat holds 'e' and 'già' (3 < anchor), not 'è'");
});
test("no placing without enough evidence: one word, English knows them all, a missing word, no anchor, a folded match only", T, () => {
  assert.equal(run(["quien"], "quien"), null, "one word never places a language (MIN_WORDS)");
  assert.equal(run(["who", "are"], "who are"), null, "English knows every word");
  assert.equal(run(["quien", "zorp"], "quien zorp"), null, "a prior that misses a word has not met the message");
  assert.equal(run(["já", "è"], "já è"), null);
  assert.equal(run(["no", "prob"], "no prob"), null, "'prob' meets Polish-like 'prób' only by folding: no anchor, no placing");
});
test("the language must win the duel against English: shorthand a small prior happens to hold is not another language", T, () => {
  assert.equal(run(["quien", "eres"], "quien eres?", { identify: () => ({ confident: false, language: null, margin: 1 }) }), null);
  assert.equal(run(["quien", "eres"], "quien eres?", { identify: () => ({ confident: true, language: "eng", margin: 30 }) }), null);
});
test("several priors hold every word: the identifier is asked to choose among only those; if it cannot, a typed gap naming them (language null)", T, () => {
  const both = run(["como", "estas"], "como estas?", { identify: (t, o) => ({ confident: o.stems.length === 2 && o.stems[0] === "eng" ? true : o.stems.length > 2 || false, language: o.stems[o.stems.length - 1], margin: 20 }) });
  assert.ok(both.candidates.length > 1);
  const none = run(["como", "estas"], "como estas?", { identify: (t, o) => (o.stems[0] === "eng" ? { confident: true, language: o.stems[1], margin: 20 } : { confident: false, language: null, margin: 1 }) });
  assert.equal(none.language, null); assert.deepEqual(none.candidates.sort(), ["glg", "por", "spa"]);
  const picked = run(["como", "estas"], "como estas?", { identify: (t, o) => (o.stems[0] === "eng" ? { confident: true, language: o.stems[1], margin: 20 } : { confident: true, language: "spa", margin: 20 }) });
  assert.equal(picked.language, "spa");
});
test("readableWords: two or more letters, no digits, a capital in the middle of a sentence is a name's kind of word and is set aside; a capital that opens a sentence is kept", T, () => {
  const rows = (s) => s.split(" ").map((form) => ({ form, upos: form === "." || form === "?" ? "PUNCT" : "X" }));
  assert.deepEqual(readableWords(rows("Zelko met Brannoc .")), ["zelko", "met"]);
  assert.deepEqual(readableWords(rows("I am 5 y ok ?")), ["am", "ok"]);
  assert.deepEqual(readableWords(rows("Hola . Quien eres ?")), ["hola", "quien", "eres"]);
  assert.deepEqual(readableWords(rows("Qui es-tu ?")), ["qui", "es", "tu"], "French inversion: a hyphenated token is several words");
  assert.deepEqual(readableWords(rows("Ask Jean-Pierre please")), ["ask", "please"], "a name with a hyphen, in the middle of a sentence, is still a name");
});
test("no language is special: with Spanish declared as the thread's language, English words are the foreign ones and are placed by the same rule (and Spanish is skipped as a candidate)", T, () => {
  const priors = { ...PRIORS, eng: f({ hello: 50, friend: 30, who: 400 }) };
  const declaredSpa = (w) => !!priors.spa.forms[w];
  const r = placeByPriors(["hello", "friend"], "hello friend", { declared: "spa", declaredKnows: declaredSpa, stems: Object.keys(priors), priorOf: (s) => priors[s], isName: () => false, identify: (t, o) => ({ confident: true, language: o.stems[o.stems.length - 1], margin: 20 }) });
  assert.equal(r.language, "eng");
  assert.equal(placeByPriors(["quien", "eres"], "quien eres?", { declared: "spa", declaredKnows: declaredSpa, isName: () => false, stems: Object.keys(priors), priorOf: (s) => priors[s], identify: () => ({ confident: true, language: "spa", margin: 20 }) }), null, "the declared language's own words are never placed elsewhere");
  assert.equal(placeByPriors(["quien", "eres"], "quien eres?", { declaredKnows: english, isName: () => false, stems: ["spa"], priorOf: (s) => priors[s] }), null, "without a declared language nothing is placed: it is never assumed");
});
test("given names count toward the message's length but are not evidence; a duel won by less than the gate's own margin floor is not a placing", T, () => {
  const names = new Set(["mina", "pedro"]), isName = (w) => names.has(w);
  const base = { declared: "eng", declaredKnows: english, stems: Object.keys(PRIORS), priorOf: (s) => PRIORS[s], isName, identify: (t, o) => ({ confident: true, language: o.stems[o.stems.length - 1], margin: 20 }) };
  assert.equal(placeByPriors(["pedro", "quien", "eres"], "Pedro quien eres", base)?.language, "spa", "a name in front does not stop the other words placing it");
  assert.equal(placeByPriors(["mina", "pedro"], "Mina Pedro", base), null, "names alone are no evidence");
  assert.equal(placeByPriors(["quien", "eres"], "quien eres?", { ...base, identify: (t, o) => ({ confident: true, language: o.stems[o.stems.length - 1], margin: 5 }) }), null, "margin 5 is below the gate's floor");
});
