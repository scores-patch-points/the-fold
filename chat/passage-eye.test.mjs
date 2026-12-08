// The passage eye ranks sentences by nearness, which has no polarity. It may nominate a sentence; the reader's marks admit it or not.
// Needs the English codec and a local embedder (skipped, and said so, without them).
import test from "node:test"; import assert from "node:assert/strict";
process.env.CHAT_PHAROS_DIR ??= (await import("node:fs")).mkdtempSync((await import("node:path")).join((await import("node:os")).tmpdir(), "passage-eye-"));
const { makeThread } = await import("./thread.mjs");
const { rowsOfFor } = await import("../../Zenodotus/native/reading.js");
const { OLLAMA } = await import("../../Zenodotus/native/adapters/text/embed-personhood.js");
const reader = await rowsOfFor("eng"), embedder = await fetch(`${OLLAMA}/api/tags`).then((r) => r.ok, () => false);
const skip = reader.gap ? `no English codec: ${reader.gap}` : embedder ? false : `no embedder at ${OLLAMA}`;
const ask = async (told, q) => {
  const th = await makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null, getJson: async () => { throw new Error("offline"); } });
  await th.say(told); return String((await th.turn(q))?.text ?? "");
};
// a bare name is the eye's answer given as the answer: that is what must never come from a sentence that does not assert it
const bare = (text, name) => text.replace(/[.!]$/, "") === name;

for (const [told, q, name] of [
  ["Dario did not give Pavel the lantern.", "Who gave Pavel the lantern?", "Dario"],
  ["Mara never signed the contract on Friday.", "Who signed the contract?", "Mara"],
  ["Metro did not approve the contract at the meeting.", "Who approved the contract?", "Metro"],
  ["Dario gave Pavel the lantern. Dario did not give Pavel the lantern.", "Who gave Pavel the lantern?", "Dario"],
  ["Lena doubts that Kofi bought a kettle.", "Who bought a kettle?", "Kofi"],
  ["Nadia didn't send the invoice to Omar.", "Who sent the invoice to Omar?", "Nadia"],
  ["Nobody painted the old fence.", "Who painted the old fence?", "Nobody"],
  ["Priya might sell the blue bicycle.", "Who sold the blue bicycle?", "Priya"],
]) test(`not admitted by nearness: ${told}`, { skip }, async () => { const text = await ask(told, q); assert.ok(!bare(text, name), text); });

for (const [told, q, name] of [
  ["Dario gave Pavel the lantern.", "Who gave Pavel the lantern?", "Dario"],
  ["Mara signed the contract on Friday.", "Who signed the contract?", "Mara"],
]) test(`still answered: ${told}`, { skip }, async () => { assert.ok((await ask(told, q)).includes(name)); });

// a denial is said as a denial: what is missing first, never the sentence stuffed where a name goes
for (const [told, q, want] of [
  ["Dario did not pay the rent.", "Who paid the rent?", /^Nothing here says who\. It does say it was not Dario: /],
  ["Dario did not pay the rent.", "Did Dario pay the rent?", /^No: /],
  ["Nadia never signed the lease.", "Who signed the lease?", /^Nothing here says who\. It does say it was not Nadia: /],
  ["Omar did not repair the gate.", "Did Omar repair the gate?", /^No: /],
]) test(`denial: ${told} / ${q}`, { skip }, async () => {
  const text = await ask(told, q);
  assert.match(text, want); assert.ok(!/you told me/i.test(text), text); assert.ok(!/Not [^:]*did not/.test(text), text);
});
test("an unrelated question is not answered with a denial", { skip }, async () => {
  const text = await ask("Dario did not pay the rent. Maria paid the rent on Friday.", "How much is the rent?");
  assert.ok(!/Dario did not/.test(text), text);
});
