// referent.test.mjs — what is possible and what is probable for a referent, by holon position: possibility is set from the holons below (a witnessed use, the union upward), probability from the holon above (the share of the noun's uses inside the whole).
// The stores are small fixtures written here: their counts are the test's own.
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openCollections } from "./ylir-collections.mjs";
import { referentOf } from "./referent.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "referent-"));
// the corpus by collection
const collFile = path.join(dir, "eng-by-collection.sqlite"), cdb = new DatabaseSync(collFile);
cdb.exec("CREATE TABLE pairs_coll(coll TEXT NOT NULL, head TEXT NOT NULL, dep TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(coll, head, dep)) WITHOUT ROWID; CREATE TABLE deps_coll(coll TEXT NOT NULL, dep TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(coll, dep)) WITHOUT ROWID; CREATE TABLE colls(coll TEXT PRIMARY KEY, docs INTEGER NOT NULL, uses INTEGER NOT NULL); CREATE TABLE meta(k TEXT PRIMARY KEY, v TEXT);");
const ip = cdb.prepare("INSERT INTO pairs_coll VALUES (?, ?, ?, ?)"), id = cdb.prepare("INSERT INTO deps_coll VALUES (?, ?, ?)");
for (const [c, h, d, n] of [["novels", "open", "door", 300], ["novels", "close", "door", 100], ["novels", "slam", "door", 40], ["novels", "live", "village", 700], ["novels", "open", "house", 80], ["trials", "unlock", "door", 450], ["trials", "bolt", "door", 100], ["trials", "open", "door", 100], ["trials", "live", "house", 60], ["trials", "unlock", "key", 80]]) ip.run(c, h, d, n);
for (const [c, d, n] of [["novels", "door", 500], ["trials", "door", 560], ["novels", "village", 900], ["novels", "house", 300], ["trials", "house", 200], ["trials", "key", 150]]) id.run(c, d, n);
cdb.prepare("INSERT INTO colls VALUES (?, ?, ?)").run("novels", 10, 50000); cdb.prepare("INSERT INTO colls VALUES (?, ?, ?)").run("trials", 8, 50000);
cdb.prepare("INSERT INTO meta VALUES ('built', ?)").run(JSON.stringify({ at: "test", collections: 2 })); cdb.close();
const C = openCollections({ file: collFile });

test("the high level: P(verb | noun) in a collection is the pair's uses over every use of the noun there, and the same noun has different probabilities in different wholes", () => {
  const n = C.probability("open", "door", "novels"), t = C.probability("open", "door", "trials");
  assert.deepEqual([n.n, n.uses], [300, 500]); assert.ok(Math.abs(n.p - 0.6) < 1e-12); assert.ok(Math.abs(t.p - 100 / 560) < 1e-12);
  assert.ok(C.probability("unlock", "door", "trials").p > 0.5 && C.probability("unlock", "door", "novels").p === 0, "a trial unlocks the door; a novel's door is not unlocked in this fixture");
  assert.equal(C.probability("open", "nothing", "novels"), null, "a noun the collection does not hold: nothing to say");
  assert.deepEqual(C.top("door", { coll: "novels", k: 2 }).map((x) => x.verb), ["open", "close"]); assert.deepEqual(C.top("door", { k: 1 }).map((x) => x.verb), ["unlock"], "corpus-wide the unlocking of the trials wins");
});

test("the whole is read off the thread's own pairs: a thread of unlocking and bolting sits in the trials, one of opening and slamming in the novels; the mixture follows", () => {
  const a = C.whole([{ verb: "unlock", dep: "door" }, { verb: "bolt", dep: "door" }, { verb: "unlock", dep: "key" }]), b = C.whole([{ verb: "open", dep: "door" }, { verb: "slam", dep: "door" }, { verb: "close", dep: "door" }]);
  assert.equal(a.posterior[0].coll, "trials"); assert.equal(b.posterior[0].coll, "novels"); assert.ok(a.posterior[0].p > 0.9 && b.posterior[0].p > 0.9);
  assert.ok(Math.abs(a.posterior.reduce((s, x) => s + x.p, 0) - 1) < 1e-9, "a distribution");
  assert.ok(C.mixture("unlock", "door", a) > C.mixture("unlock", "door", b), "the same possibility is more probable in the whole the thread sits in");
  assert.equal(C.whole([{ verb: "fly", dep: "door" }]).evidence, 0, "a pair the corpus holds nowhere says the same to every collection: it is not evidence");
  assert.ok(Math.abs(C.whole([]).posterior[0].p - 0.5) < 1e-12, "no evidence: the uniform prior");
});

test("possible is set from below and rises with position (a union); probable is set from above and differs at each level: they are different lists", () => {
  assert.deepEqual(C.possible("door", "novels").map((x) => x.verb), ["close", "open", "slam"]); assert.deepEqual(C.possible("door", "trials").map((x) => x.verb), ["bolt", "open", "unlock"]);
  const all = C.possible("door"); assert.deepEqual(all.map((x) => x.verb), ["bolt", "close", "open", "slam", "unlock"], "the corpus can do all that any of its collections can: the union, unranked (by name)");
  assert.equal(all.find((x) => x.verb === "open").collections, 2); assert.deepEqual(C.where("open", "door").map((x) => x.coll).sort(), ["novels", "trials"]); assert.deepEqual(C.where("unlock", "door").map((x) => x.coll), ["trials"]);
  const r = referentOf({ colls: C }, "door", { k: 3, coll: "trials", whole: C.whole([{ verb: "unlock", dep: "door" }, { verb: "bolt", dep: "door" }]) });
  assert.equal(r.possible.corpus, 5); assert.equal(r.possible.inOneCollectionOnly, 4, "close, slam, unlock and bolt are witnessed in one collection each"); assert.equal(r.possible.elsewhere, 2, "close and slam: possible one level up, not witnessed in the trials");
  assert.deepEqual(r.possible.byCollection.map((x) => [x.coll, x.possible]).sort(), [["novels", 3], ["trials", 3]]);
  assert.equal(r.probable.corpus[0].verb, "unlock"); assert.equal(r.probable.collection.top[0].verb, "unlock"); assert.equal(C.top("door", { coll: "novels", k: 1 })[0].verb, "open", "the same noun, a different whole, a different most-probable verb");
  assert.equal(r.probable.thread.posterior[0].coll, "trials"); assert.equal(r.probable.thread.top[0].verb, "unlock"); assert.equal(r.probable.uses, 1060);
  assert.equal(r.possible.corpus > 0 && r.probable.corpus.every((x) => all.some((y) => y.verb === x.verb)), true, "everything probable is possible: probability is a share of what the lower level witnessed");
  assert.equal(referentOf({ colls: null }, "door").gap, "no_collections");
});
