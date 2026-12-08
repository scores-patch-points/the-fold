#!/usr/bin/env node
// The chat runs the GitHub copy (the owner, 2026-12-08: "all tied to gh copy"). This clones the repositories the chat stands on beside this one, and
// fast-forwards those that are there, this one included.
//   node bin/sync.mjs            clone what is missing, fast-forward what is clean and on its default branch
//   node bin/sync.mjs --check    change nothing; say what each one is at and whether GitHub is ahead
// Nothing is ever overwritten: a copy with changes of its own, or on another branch, is left as it is and named.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), HOME = path.resolve(ROOT, "..");
const REPOS = ["the-fold", "Zenodotus", "Panini", "janus", "penelope", "pharos", "khora"];
const CHECK = process.argv.includes("--check");
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

let left = 0;
for (const name of REPOS) {
  const dir = name === "the-fold" ? ROOT : path.join(HOME, name), say = (t) => console.log(`${name.padEnd(10)} ${t}`);
  try {
    if (!fs.existsSync(dir)) {
      if (CHECK) { say("missing"); left++; continue; }
      execFileSync("git", ["clone", "--quiet", `https://github.com/scores-patch-points/${name}.git`, dir], { stdio: "inherit" });
      say(`cloned at ${git(dir, "log", "-1", "--format=%h")}`); continue;
    }
    git(dir, "fetch", "--quiet", "origin");
    const main = git(dir, "rev-parse", "--abbrev-ref", "origin/HEAD").slice("origin/".length), branch = git(dir, "rev-parse", "--abbrev-ref", "HEAD");
    const behind = Number(git(dir, "rev-list", "--count", `HEAD..origin/${main}`)), changed = git(dir, "status", "--porcelain", "--untracked-files=no");
    if (!behind) { say(`at ${git(dir, "log", "-1", "--format=%h")}, nothing newer on GitHub${branch === main ? "" : ` (on ${branch})`}`); continue; }
    if (branch !== main || changed) { say(`left as it is: ${branch !== main ? `on ${branch}, not ${main}` : "it has changes of its own"}; GitHub is ${behind} commits ahead`); left++; continue; }
    if (CHECK) { say(`GitHub is ${behind} commits ahead`); left++; continue; }
    git(dir, "merge", "--quiet", "--ff-only", `origin/${main}`); say(`brought to ${git(dir, "log", "-1", "--format=%h")} (${behind} commits)`);
  } catch (e) { say(`not synced: ${String(e?.stderr ?? e?.message ?? e).split("\n")[0].slice(0, 160)}`); left++; }
}
if (!fs.existsSync(path.join(HOME, "khora", "node_modules", "mathjs"))) console.log("khora      arithmetic beyond the four operations needs its packages: npm ci (in khora)");
if (left) { console.log(`${left} not at the GitHub copy`); process.exitCode = 1; }
