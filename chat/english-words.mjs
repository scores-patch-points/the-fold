// english-words.mjs — IS THIS A WORD OF ENGLISH? A second giver for the language check. The part-of-speech prior holds 16,654 forms, so "Kai lent me a
// stapler." and "Marco borrowed my kettle." were mostly words it had never met, and were refused as another language and never read (found 2026-12-08:
// the first half of a contradiction was lost this way). WordNet 3.0 (a named giver; no word typed here) lists English lemmas and irregular forms.
//   TYPED GAP: without WordNet or `unzip` it knows no word, and the prior decides alone as before.
import { execFileSync } from "node:child_process";

let table = null;
function words() {
  if (table) return table;
  table = new Set();
  try {
    if (!process.env.WORDNET_ZIP) return table;
    const files = ["index.noun", "index.verb", "index.adj", "index.adv", "noun.exc", "verb.exc", "adj.exc"].map((f) => `wordnet/${f}`);
    for (const line of execFileSync("unzip", ["-p", process.env.WORDNET_ZIP, ...files], { encoding: "utf8", maxBuffer: 1 << 25, stdio: ["ignore", "pipe", "ignore"] }).split("\n")) {
      const at = line.indexOf(" "); if (at > 0) table.add(line.slice(0, at));   // a header line of an index file opens with a space
    }
  } catch { /* no dictionary */ }
  return table;
}

/** englishWord(row, listed) -> the dictionary lists the word as typed, or the lemma the reader gave it ("borrowed" → "borrow") */
export const englishWord = (row, listed = words()) => [row?.form, row?.lemma].some((w) => w && listed.has(String(w).toLowerCase()));
