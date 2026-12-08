// slot.test.mjs — a reason slot is filled by a reason, held as possible by the next statement about the same beings, and left open by anything else; what
// was found once needs no request again, also after a restart.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { slotOfGloss, openSlot, fitSlot } from "./slot.mjs";
import { openPhraseMemory } from "./phrase-memory.mjs";
import { phraseMeaning } from "./phrase-meaning.mjs";

const c = (sentence, pred, refs, more = {}) => ({ sentence, pred, refs, relation: "root", deny: false, hetu: false, ...more });
const told = [c("The farmer sold a horse.", "sell", ["f", "h"]), c("He regretted it.", "regret", ["f", "h"])];

test("the slot is the reason for the last event told, and only the right shape fills it", () => {
  assert.equal(slotOfGloss("Why did something happen?"), "hetu"); assert.equal(slotOfGloss("A kind of wood."), null);
  const s = openSlot(told); assert.equal(s.of.sentence, "He regretted it."); assert.equal(s.filled, null);
  assert.equal(fitSlot(s, [c("He regretted it because he missed it.", "regret", ["f", "h"], { hetu: true })]).fit, "filled");
  assert.equal(fitSlot(s, [c("She regretted it because it rained.", "regret", ["x"], { hetu: true })]).fit, "no", "another being");
  assert.equal(fitSlot(s, [c("He did not regret it because x.", "regret", ["f"], { hetu: true, deny: true })], { next: true }).fit, "no", "the other polarity");
  assert.equal(fitSlot(s, [c("The horse was his best worker.", "worker", ["h", "f"])], { next: true }).fit, "likely");
  assert.equal(fitSlot(s, [c("The horse was his best worker.", "worker", ["h", "f"])]).fit, "no", "only the very next statement is taken as an answer");
  assert.equal(fitSlot(s, [c("Rain fell.", "fall", ["r"])], { next: true }).fit, "no");
  assert.equal(fitSlot(s, [c("He regretted it.", "regret", ["f", "h"])], { next: true }).fit, "no", "saying it again is no reason");
});

test("found once, kept: the next time asks nothing, even from a fresh start", async () => {
  const dir = mkdtempSync(join(tmpdir(), "phrases-"));
  const w = (id, form, lemma, upos) => ({ id, form, lemma, upos, deprel: "dep" });
  const q = [w(1, "What", "what", "PRON"), w(2, "is", "be", "AUX"), w(3, "the", "the", "DET"), w(4, "deal", "deal", "NOUN")];
  let asked = 0; const getJson = async () => (asked++, { en: [{ definitions: [{ definition: "Why?" }] }] });
  const examples = async () => [{ title: "A book", year: 1953, url: "https://archive.org/details/a", quote: "What's the deal?" }];
  const go = async (memory) => phraseMeaning({ handled: false }, "q?", { parse: [], cast: {}, rowsOf: () => q, memory, getJson, examples, archive: true });
  const first = await go(await openPhraseMemory(dir)); assert.equal(first.cites.length, 1, "the reply does not wait for the uses");
  await new Promise((ok) => setTimeout(ok, 50));
  const again = await go(await openPhraseMemory(dir)); assert.equal(asked, 1); assert.equal(again.cites.length, 2); assert.equal(again.trace.at(-1).giver, "remembered");
});
