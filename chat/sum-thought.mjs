// sum-thought.mjs — A SUM SAID IN WORDS ("3 apples at 40 cents each") is not something the arithmetic reader takes. The small model proposes the expression
// (a thought that steers), the numbers in it are checked against the numbers in the question (none dropped, none invented), and the CALCULATOR works it out.
// The reply shows the expression, so a wrong reading is seen: the model never states a result.
import { chat, modelName } from "./models.mjs";

/** the numbers a question holds, from the reader's rows */
export const numbersOf = (rows) => rows.filter((r) => r.upos === "NUM").map((r) => Number(String(r.form).split(",").join(""))).filter(Number.isFinite);
const isNumeral = (c) => (c >= "0" && c <= "9") || c === ".";
/** the numbers written in an expression */
export function written(expr) {
  const out = []; let cur = "";
  for (const c of String(expr)) { if (isNumeral(c)) cur += c; else { if (cur) out.push(Number(cur)); cur = ""; } }
  if (cur) out.push(Number(cur));
  return out;
}
const near = (a, b) => Math.abs(a - b) < 1e-9;
/** only digits, operators and brackets; every question number used (as itself or as a percent of one), no other number but 1 and 100 */
export function sound(expr, asked) {
  if (!expr || ![...String(expr)].every((c) => isNumeral(c) || " +-*/()".includes(c))) return false;
  const used = written(expr), forms = (n) => [n, n / 100, 1 + n / 100, 1 - n / 100];
  if (!used.every((u) => near(u, 1) || near(u, 100) || asked.some((n) => forms(n).some((f) => near(f, u))))) return false;
  return asked.every((n) => used.some((u) => forms(n).some((f) => near(f, u))));
}

/** sumThought(question, rows) -> an expression for it, checked, or null */
export async function sumThought(question, rows, { generate = chat } = {}) {
  const asked = numbersOf(rows);
  if (!modelName() || asked.length < 2) return null;
  try {
    const out = await generate([{ role: "user", content: `Write the arithmetic that answers this as one expression, using only digits and + - * / ( ). A percent p is p/100. If it is not an arithmetic question, give an empty expression.\n\n${question}` }],
      { temperature: 0, maxTokens: 60, seed: 1, timeout: 20_000, format: { type: "object", properties: { expression: { type: "string" } }, required: ["expression"] } });
    const expr = String(JSON.parse(out).expression ?? "").trim();
    return sound(expr, asked) ? expr : null;
  } catch { return null; }
}
