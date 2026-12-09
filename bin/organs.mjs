#!/usr/bin/env node
// What each organ knows, who gave it, as of when, and how to update it.
//   node bin/organs.mjs            read the cards: no network
//   node bin/organs.mjs --check    also ask the npm registry whether a newer version exists (names and versions only are sent)
import { execFileSync } from "node:child_process";
import "../chat/settings.mjs";
const { cards } = await import("../chat/organs.mjs");

const check = process.argv.includes("--check");
const view = (name, field) => { try { return execFileSync("npm", ["view", name, field, "--json"], { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
for (const c of cards()) {
  console.log(`\n${c.id}  ${c.on ? "on" : "OFF"}\n  giver    ${c.giver}  (${c.license})  ${c.url}\n  version  ${c.version ?? "none"}  (${c.dated})\n  update   ${c.update}`);
  if (!check || !c.package) continue;
  const latest = JSON.parse(view(c.package, "version") ?? "null"), times = JSON.parse(view(c.package, "time") ?? "null");
  console.log(`  newest   ${!latest ? "the registry did not answer" : latest === c.version ? "you have it" : `${latest}, published ${String(times?.[latest] ?? "").slice(0, 10)}`}`);
}
