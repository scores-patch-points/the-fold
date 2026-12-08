// verb-forms.mjs — A PAST FORM BELONGS TO ITS OWN VERB. The reader files some irregular pasts under another verb ("lent" under "loan"), so a question
// with "lend" never met what was told. WordNet's list of irregular verb forms (wordnet/verb.exc, a named giver; no word typed here) says which verb a
// form is of. A past form the list knows, filed under a verb the list does not give for it, is put under the listed one; every other row is left as read.
//   TYPED GAP: without WordNet or `unzip` nothing is changed. English only: another language's forms come through its own reader.
import { execFileSync } from "node:child_process";

let table = null;
function forms() {
  if (table) return table;
  table = new Map();
  try {
    if (process.env.WORDNET_ZIP) for (const line of execFileSync("unzip", ["-p", process.env.WORDNET_ZIP, "wordnet/verb.exc"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n")) {
      const [form, ...bases] = line.split(" ").filter(Boolean); if (form && bases.length) table.set(form, bases);
    }
  } catch { /* no list: the reader's lemmas stand */ }
  return table;
}

/** byForm(row) -> the row, its lemma put right where the list knows the past form under another verb */
export function byForm(row, listed = forms()) {
  const feats = String(row?.feats ?? "");
  if (row?.upos !== "VERB" || !(feats.includes("Tense=Past") || feats.includes("VerbForm=Part"))) return row;
  const bases = listed.get(String(row.form).toLowerCase());
  return !bases || bases.includes(String(row.lemma).toLowerCase()) ? row : { ...row, lemma: bases[0] };
}
