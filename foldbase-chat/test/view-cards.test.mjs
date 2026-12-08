import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quoteCards } from '../view.mjs';

const h = { esc: (s) => String(s), md: (s) => '<p>' + s + '</p>' };
const m = { sources: [{ addr: 'file:a', title: 'report.pdf' }], account: { mode: 'tell', parts: [{ standing: 'gap', said: true, text: "I haven't been told that." }, { standing: 'excerpt', at: 'file:a', text: 'Rent rose in May.' }] } };

test('the reply stays on top and the file cards sit under it', () => {
  const html = quoteCards(m, h);
  assert.ok(html.indexOf("I haven't been told that.") < html.indexOf('qcards'));
  assert.match(html, /report\.pdf/); assert.match(html, /Rent rose in May\./);
});
