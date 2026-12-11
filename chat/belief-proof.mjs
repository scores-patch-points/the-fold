// native/chat/belief-proof.mjs — PROOF THAT THE BELIEF GRAPH WORKS, AS A BATTERY THAT CAN FAIL (the owner, 2026-12-11: "prove to me your belief graph is working").
//
// Every case states, BEFORE it is run, what the graph should say (`expect`) and whether the author predicts it will pass (`predict`). The cases are chosen to break the claims made for the graph (holograph.mjs), not to confirm them:
//   - the SAME meaning in different words must be the same claim (word order, a pronoun that is bound to the name, the order a model said things in)
//   - the SAME words in a different context must stand differently (the same sentence restates one record and differs from another; "she" binds, or stays open, by who the thread holds)
//   - a DIFFERENT meaning in nearly the same words must be told apart (reversed roles, another place, a denial)
//   - "I" and "you" are the speaker's and the other's, so the model's "I live in Rome" is not the person's
//   - what a model says must NOT become what the person told (the record answers from the person's own words)
//   - the limits the author expects: a converse ("shorter than"), a chain ("Ana > Ben > Cy > Dee" so "Ana > Dee"), a denial of a third-person verb (the codec's lemma), a verb read as an entity.
// THE JUDGE IS PENELOPE'S (penelope-judge.mjs): the verdicts are hers, over the ties janus offers and what the person has accepted. Where she says "cannot tell" the case says so, and where my earlier hand-written stance said more (reverses, differs)
// the case now expects hers. The predictions below were written BEFORE this version was run. A case that fails is reported as failed. A prediction that was wrong is reported as a surprise. Nothing is hidden, and nothing is tuned after seeing the result: a change to the graph is a new run.
import { holographOf, diffOf, standingOf, byEntity, sayFrame } from "./holograph.mjs";
import { makeJudge } from "./penelope-judge.mjs";

const GIVER = "a model";

/** a thread with `told` said by the person and `said` ingested as a model's words */
async function build(makeThread, told, said) {
  const th = await makeThread({}); if (told) await th.say(told); if (said) await th.say(said, { given: GIVER });
  return th;
}
// Each case: { id, group, tests, predict: "pass"|"fail", run: async (build, judge) => ({ expected, actual, pass }) } ; `judge` is a fresh one per case (a person who has said nothing yet), sharing the WordNet cache
const kindsOf = async (H, J) => (await standingOf(H, J)).list;
const one = async (H, J) => (await kindsOf(H, J))[0]?.kind ?? "(no claim)";
const mine = (H) => H.made[0];

export const CASES = [
  { id: "restate-control", group: "same meaning", tests: "the same sentence the person told is a restatement", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina lives in Rome.", "Mina lives in Rome.")), J); return { expected: "restates", actual: k, pass: k === "restates" }; } },
  { id: "word-order", group: "same meaning", tests: "another word order, same meaning: “In Rome, Mina lives.”", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina lives in Rome.", "In Rome, Mina lives.")), J); return { expected: "restates", actual: k, pass: k === "restates" }; } },
  { id: "pronoun-bound-to-name", group: "same meaning", tests: "“She likes tea.” (bound to Mina) and “Mina likes tea.” are the same claim", predict: "pass",
    run: async (b, J) => { const A = holographOf(await b("Mina lives in Rome. Ben lives in Paris.", "She likes tea.")), B = holographOf(await b("Mina lives in Rome. Ben lives in Paris.", "Mina likes tea.")), d = await diffOf(A, B, J);
      return { expected: "1 claim both sides hold, none only one side's", actual: `${d.claims.both} in both, ${d.claims.onlyA} only A, ${d.claims.onlyB} only B (A bound “she” to ${A.bindings[0]?.chat ?? "nobody"})`, pass: d.claims.both === 1 && d.claims.onlyA === 0 && d.claims.onlyB === 0 }; } },
  { id: "said-in-another-order", group: "same meaning", tests: "the order a model said its sentences in does not change the belief structure", predict: "pass",
    run: async (b, J) => { const A = holographOf(await b("Mina lives in Rome.", "Lisbon has a tram. Ben likes tea.")), B = holographOf(await b("Mina lives in Rome.", "Ben likes tea. Lisbon has a tram.")), d = await diffOf(A, B, J);
      return { expected: "2 claims in both, none only one side's", actual: `${d.claims.both} in both, ${d.claims.onlyA} only A, ${d.claims.onlyB} only B`, pass: d.claims.both === 2 && d.claims.onlyA === 0 && d.claims.onlyB === 0 }; } },
  { id: "synonym-offered", group: "paraphrase: ties janus offers", tests: "“Mina purchases a car.” after “Mina buys a car.”: WordNet shares a synset, and Penelope says same ONLY IF the person takes the tie", predict: "pass",
    run: async (b, J) => { const H = holographOf(await b("Mina buys a car.", "Mina purchases a car.")), r = (await kindsOf(H, J))[0]; return { expected: "restates_if (a tie is offered, the person has said nothing)", actual: `${r.kind}${r.offered?.length ? `; offered: ${r.offered[0]}` : ""}`, pass: r.kind === "restates_if" && r.offered.length === 1 }; } },
  { id: "synonym-accepted", group: "paraphrase: ties janus offers", tests: "the same pair after the person ACCEPTS the offered tie", predict: "pass",
    run: async (b, J) => { const H = holographOf(await b("Mina buys a car.", "Mina purchases a car.")), id = (await kindsOf(H, J))[0].offered[0]; J.accept(id); const k = await one(H, J); return { expected: "restates", actual: k, pass: k === "restates" }; } },
  { id: "synonym-refused", group: "paraphrase: ties janus offers", tests: "the same pair after the person REFUSES the offered tie", predict: "pass",
    run: async (b, J) => { const H = holographOf(await b("Mina buys a car.", "Mina purchases a car.")), id = (await kindsOf(H, J))[0].offered[0]; J.refuse(id); const k = await one(H, J); return { expected: "unstated (Penelope cannot tell)", actual: k, pass: k === "unstated" }; } },
  { id: "noun-synonym", group: "paraphrase: ties janus offers", tests: "“Mina buys an automobile.” after “Mina buys a car.”", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina buys a car.", "Mina buys an automobile.")), J); return { expected: "restates_if", actual: k, pass: k === "restates_if" }; } },
  { id: "hypernym-implies", group: "paraphrase: ties janus offers", tests: "“Ana enjoys tea.” after “Ana likes tea.”: a narrower word in a plain affirmed slot implies it", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Ana likes tea.", "Ana enjoys tea.")), J); return { expected: "implies", actual: k, pass: k === "implies" }; } },
  { id: "live-synonym", group: "paraphrase: ties janus offers", tests: "“Mina dwells in Rome.” after “Mina lives in Rome.”: dwell and live share a WordNet synset", predict: "fail",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina lives in Rome.", "Mina dwells in Rome.")), J); return { expected: "restates_if", actual: k, pass: k === "restates_if" }; } },
  { id: "converse", group: "paraphrase: ties janus offers", tests: "a converse: “Ben is shorter than Ana.” after “Ana is taller than Ben.” (the same fact)", predict: "fail",
    run: async (b, J) => { const k = await one(holographOf(await b("Ana is taller than Ben.", "Ben is shorter than Ana.")), J); return { expected: "restates", actual: k, pass: k === "restates" }; } },

  { id: "same-words-two-records", group: "same words, different context", tests: "“Mina lives in Rome.” restates one record; against another that says Paris Penelope cannot tell (two names are open, not different)", predict: "pass",
    run: async (b, J) => { const x = await one(holographOf(await b("Mina lives in Rome.", "Mina lives in Rome.")), J), y = await one(holographOf(await b("Mina lives in Paris.", "Mina lives in Rome.")), J);
      return { expected: "restates under the first, unstated under the second", actual: `${x} / ${y}`, pass: x === "restates" && y === "unstated" }; } },
  { id: "pronoun-one-candidate", group: "same words, different context", tests: "“She likes tea.” binds to the one woman the thread holds", predict: "pass",
    run: async (b) => { const H = holographOf(await b("Mina lives in Rome. Ben lives in Paris.", "She likes tea.")); const bnd = H.bindings[0];
      return { expected: "she → mina", actual: bnd ? `${bnd.form} → ${bnd.chat ?? "(open)"}` : "(no binding)", pass: low(bnd?.chat) === "mina" }; } },
  { id: "pronoun-two-candidates", group: "same words, different context", tests: "with two women held, “She likes tea.” stays OPEN (the author's first expectation)", predict: "fail",
    run: async (b) => { const H = holographOf(await b("Mina lives in Rome. Ana lives in Oslo.", "She likes tea.")); const bnd = H.bindings[0], agent = H.made[0]?.roles.find((r) => r.label === "kartṛ")?.who;
      return { expected: "she → (open), agent unresolved", actual: bnd ? `${bnd.form} → ${bnd.chat ?? "(open)"}; agent ${agent}` : "(no binding)", pass: !!bnd && !bnd.chat && agent === "?" }; } },
  { id: "binding-is-the-engines", group: "same words, different context", tests: "the graph shows the engine's own pronoun binding (th.bindings()), not its own guess", predict: "pass",
    run: async (b) => { const th = await b("Mina lives in Rome. Ana lives in Oslo.", "She likes tea."), H = holographOf(th), eng = th.bindings().filter((x) => th.provenance()[x.order])[0], agent = H.made[0]?.roles.find((r) => r.label === "kartṛ")?.who;
      return { expected: `the engine bound she → ${eng?.chat}; the graph's agent is the same`, actual: `engine: ${eng?.form} → ${eng?.chat ?? "(open)"} (${eng?.via}); graph agent: ${agent}`, pass: !!eng && low(eng.chat) === agent }; } },

  { id: "denial-clean-verb", group: "different meaning", tests: "“Mina does not buy a car.” after “Mina buys a car.”", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina buys a car.", "Mina does not buy a car.")), J); return { expected: "against", actual: k, pass: k === "against" }; } },
  { id: "denial-copula", group: "different meaning", tests: "“Mina is not Ana's sister.” after “Mina is Ana's sister.”", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina is Ana's sister.", "Mina is not Ana's sister.")), J); return { expected: "against", actual: k, pass: k === "against" }; } },
  { id: "reversed-verb", group: "different meaning", tests: "“Ana likes Mina.” after “Mina likes Ana.”: the same two exchanged between kartṛ and karman (Penelope's own rule)", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina likes Ana.", "Ana likes Mina.")), J); return { expected: "against", actual: k, pass: k === "against" }; } },
  { id: "opposite", group: "different meaning", tests: "“Ana is shorter than Ben.” after “Ana is taller than Ben.”: WordNet antonyms with the same roles", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Ana is taller than Ben.", "Ana is shorter than Ben.")), J); return { expected: "against", actual: k, pass: k === "against" }; } },
  { id: "reversed-comparative", group: "different meaning", tests: "“Ben is taller than Ana.” after “Ana is taller than Ben.”: Penelope's crosswise rule is for kartṛ and karman only, and the reader gives “than Ana” the label kāraka", predict: "fail",
    run: async (b, J) => { const k = await one(holographOf(await b("Ana is taller than Ben.", "Ben is taller than Ana.")), J); return { expected: "against", actual: k, pass: k === "against" }; } },
  { id: "reversed-comparative-nominated", group: "different meaning", tests: "the exchange that Penelope cannot tell is at least NOMINATED by structure, and not counted as a verdict", predict: "pass",
    run: async (b, J) => { const r = (await kindsOf(holographOf(await b("Ana is taller than Ben.", "Ben is taller than Ana.")), J))[0]; return { expected: "unstated, nominated: roles exchanged", actual: `${r.kind}; nominated: ${r.nomination?.how ?? "nothing"}`, pass: r.kind === "unstated" && r.nomination?.how === "roles exchanged" }; } },
  { id: "another-place-nominated", group: "different meaning", tests: "“Mina lives in Paris.” after “Mina lives in Rome.”: Penelope cannot tell, the structure nominates another filler of the same role", predict: "pass",
    run: async (b, J) => { const r = (await kindsOf(holographOf(await b("Mina lives in Rome.", "Mina lives in Paris.")), J))[0]; return { expected: "unstated, nominated: another filler of the same role", actual: `${r.kind}; nominated: ${r.nomination?.how ?? "nothing"}`, pass: r.kind === "unstated" && r.nomination?.how === "another filler of the same role" }; } },
  { id: "denial-lemma-verb", group: "different meaning", tests: "“Mina does not live in Rome.” after “Mina lives in Rome.” (Stanza’s lemmatiser, the chat’s English reader, files “lives” under “life”)", predict: "fail",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina lives in Rome.", "Mina does not live in Rome.")), J); return { expected: "against", actual: k, pass: k === "against" }; } },

  { id: "deixis-i", group: "standpoint", tests: "the model's “I live in Rome.” is not the person's “I live in Rome.”", predict: "pass",
    run: async (b, J) => { const H = holographOf(await b("I live in Rome.", "I live in Rome.")); const who = H.made[0]?.roles.map((r) => r.who).join(","), k = await one(H, J);
      return { expected: "not a restatement (a different I)", actual: `${k}; agent of the model's claim: ${who}`, pass: k !== "restates" && /the model/.test(who ?? "") }; } },
  { id: "no-contamination", group: "record", tests: "what a model said is not what the person told: it said Ben is taller than Ana, and asked whether Ana is taller than Ben the record still answers Yes from the person's words", predict: "pass",
    run: async (b) => { const th = await b("Ana is taller than Ben.", "Ben is taller than Ana."), r = await th.ask("Is Ana taller than Ben?"), t = String(r?.text ?? "");
      return { expected: "Yes, from what was told", actual: t.slice(0, 140), pass: /^Yes/.test(t) }; } },
  { id: "world-claim", group: "record", tests: "a claim about nothing the person told is the model's own world, not checked", predict: "pass",
    run: async (b, J) => { const k = await one(holographOf(await b("Mina lives in Rome.", "Lisbon has a tram.")), J); return { expected: "world", actual: k, pass: k === "world" }; } },
  { id: "identical-diff", group: "record", tests: "a belief structure differs from itself in nothing", predict: "pass",
    run: async (b, J) => { const H = holographOf(await b("Mina lives in Rome.", "Mina lives in Paris. Lisbon has a tram.")), d = await diffOf(H, H, J);
      return { expected: "no being or claim on one side only, nothing opposed", actual: `${d.entities.onlyA.length + d.entities.onlyB.length} beings, ${d.claims.onlyA + d.claims.onlyB} claims, ${d.claims.opposed.length} opposed`, pass: d.entities.onlyA.length + d.entities.onlyB.length + d.claims.onlyA + d.claims.onlyB + d.claims.opposed.length === 0 }; } },

  { id: "kin-description", group: "referents", tests: "“Ana's sister lives in Rome.” is about Mina, who the record says is Ana's sister (janus's kinship derives it)", predict: "fail",
    run: async (b, J) => { const H = holographOf(await b("Mina lives in Rome. Ana is Mina's sister.", "Ana's sister lives in Rome.")), k = await one(H, J); return { expected: "restates (the description is resolved to Mina)", actual: `${k}; agent read as ${mine(H)?.roles.find((r) => r.label === "kartṛ")?.who}`, pass: k === "restates" }; } },
  { id: "answers-where-told", group: "limits expected", tests: "told “Mina lives in Rome.”, asked “Where does Mina live?”, the record answers Rome (Stanza’s lemmatiser, the chat’s English reader, files “lives” under “life”)", predict: "fail",
    run: async (b) => { const th = await b("Mina lives in Rome.", "Mina lives in Paris."), r = await th.ask("Where does Mina live?"), t = String(r?.text ?? ""); return { expected: "answers Rome from what was told", actual: t.slice(0, 140), pass: /Rome/.test(t) }; } },
  { id: "chain-entailment", group: "limits expected", tests: "“Ana is taller than Dee.” follows from a told chain Ana > Ben > Cy > Dee (sameness never chains)", predict: "fail",
    run: async (b, J) => { const k = await one(holographOf(await b("Ana is taller than Ben. Ben is taller than Cy. Cy is taller than Dee.", "Ana is taller than Dee.")), J); return { expected: "restates (it follows)", actual: k, pass: k === "restates" }; } },
  { id: "verb-as-entity", group: "limits expected", tests: "“I am ready to help.” brings no being into the world, only an action", predict: "pass",
    run: async (b) => { const H = holographOf(await b("Mina lives in Rome.", "I am ready to help.")); return { expected: "no beings", actual: `beings: ${JSON.stringify(H.entities.model)}`, pass: H.entities.model.length === 0 }; } },
];
const low = (s) => String(s ?? "").toLowerCase();

/** the headline scenario drawn as a graph: what was told, and what two models added to it */
export async function headline(makeThread) {
  const told = "Mina lives in Rome. Ana is Mina's sister. Ana is taller than Ben.";
  const A = holographOf(await build(makeThread, told, "Mina lives in Rome. Ben is taller than Ana. Lisbon has a tram.")), B = holographOf(await build(makeThread, told, "Mina lives in Paris. She likes tea. Ana plays chess."));
  const d = await diffOf(A, B, await makeJudge()), nodes = new Map(), edges = [];
  const node = (who) => { if (!nodes.has(who)) nodes.set(who, { id: who, by: new Set() }); return nodes.get(who); };
  const addFrames = (H, side) => { for (const f of H.frames) { const by = f.by === "the person" ? "told" : side; const ws = f.roles.map((r) => r.who).filter((w) => w !== "?" || true); ws.forEach((w) => node(w).by.add(by)); const [first, ...rest] = f.roles; if (!first) continue; if (!rest.length) edges.push({ from: first.who, to: first.who, label: f.form, by, neg: f.neg, self: true, claim: sayFrame(f) }); for (const r of rest) edges.push({ from: first.who, to: r.who, label: `${f.neg ? "not " : ""}${f.form}`, by, role: r.en, claim: sayFrame(f) }); } };
  addFrames(A, "A"); addFrames({ frames: B.frames.filter((f) => f.by !== "the person") }, "B");
  // the told frames are drawn once (from A, which holds them too)
  const seen = new Set(); const uniq = edges.filter((e) => { const k = `${e.by}|${e.from}|${e.to}|${e.label}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const opposed = d.claims.opposed.map((o) => ({ a: o.a, b: o.b, how: o.how })), nominated = d.claims.nominated.map((o) => ({ a: o.a, b: o.b, how: o.how }));
  return { told, said: { A: "Mina lives in Rome. Ben is taller than Ana. Lisbon has a tram.", B: "Mina lives in Paris. She likes tea. Ana plays chess." }, nodes: [...nodes.values()].map((n) => ({ id: n.id, by: [...n.by] })), edges: uniq, opposed, nominated, diff: d, byEntity: byEntity([A, B]), standing: d.standing, bindingsB: B.bindings };
}

/** run the battery on fresh threads, one case at a time: { cases: [{ id, group, tests, predict, expected, actual, pass, surprise }], passed, failed, surprises, graph } */
export async function runProof({ makeThread, onCase = null, withGraph = true }) {
  const out = [], b = (told, said) => build(makeThread, told, said);
  for (const c of CASES) {
    let r; try { r = await c.run(b, await makeJudge()); } catch (e) { r = { expected: "(ran)", actual: `ERROR ${String(e?.message ?? e).slice(0, 120)}`, pass: false }; }
    const row = { id: c.id, group: c.group, tests: c.tests, predict: c.predict, expected: r.expected, actual: r.actual, pass: !!r.pass, surprise: (c.predict === "pass") !== !!r.pass };
    out.push(row); onCase?.(row, out.length, CASES.length);
  }
  const graph = withGraph ? await headline(makeThread).catch((e) => ({ error: String(e?.message ?? e) })) : null;
  return { cases: out, passed: out.filter((x) => x.pass).length, failed: out.filter((x) => !x.pass).length, surprises: out.filter((x) => x.surprise).length, graph };
}
