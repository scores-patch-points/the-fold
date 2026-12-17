// node eval/langid/short-die.mjs — how the shipped detector reads short-die.json (see the file's own note).
import fs from "node:fs";
import { detectLang } from "../../fold-chat-lang.js";
const set = JSON.parse(fs.readFileSync(new URL("./short-die.json", import.meta.url), "utf8"));
let en = 0, unk = 0, wrong = 0;
for (const t of set.english) { const d = detectLang(t); const got = d.confident ? d.lang : "unknown"; if (got === "en") en++; else if (got === "unknown") unk++; else { wrong++; console.log(`  WRONG  ${got}  ${t}`); } }
console.log(`English (${set.english.length}): ${en} en, ${unk} unknown, ${wrong} another language`);
let right = 0, cu = 0, bad = 0;
for (const [l, t] of set.controls) { const d = detectLang(t); const got = d.confident ? d.lang : "unknown"; if (got === l) right++; else if (got === "unknown") cu++; else { bad++; console.log(`  control ${l} read as ${got}  ${t}`); } }
console.log(`controls (${set.controls.length}): ${right} right, ${cu} unknown, ${bad} another language`);
