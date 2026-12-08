import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tellings, makeReaderAsk } from '../reader-client.mjs';

const view = { docs: [{ id: 'd1', paras: ['Dario did not give Pavel the lantern.', 'Who knows?', 'Harold'] }] };
const fake = (reply) => { const sent = []; return { sent, fetch: async (url, o) => { if (!o || o.method !== 'POST') return { ok: true, headers: { get: () => 'application/json' } }; const body = JSON.parse(o.body); sent.push([url, body.message]); return { ok: true, json: async () => (url.endsWith('/api/chat') && body.message.endsWith('?') ? reply : { text: 'Noted.' }) }; } }; };

test('each item is told as one text; a line that asks is left out', () => {
  assert.deepEqual(tellings(view), [{ addr: 'doc:d1', text: 'Dario did not give Pavel the lantern.\nHarold.' }]);
});
test('files, mail and tables keep their own address, and a long text is told in parts', () => {
  const out = tellings({ docs: [{ addr: 'mail:m1', paras: ['The invoice is due.'] }, { addr: 'file:h', paras: Array(5).fill('x'.repeat(20000)) }] });
  assert.equal(out[0].addr, 'mail:m1'); assert.ok(out.length > 3 && out.every((p) => p.text.length <= 30001));
});
test('a reply that rests on a sentence cites its note; the notes are told once until the space changes', async () => {
  const f = fake({ handled: true, text: 'Not Dario.', evidence: [{ text: 'Dario did not give Pavel the lantern.' }] });
  const R = makeReaderAsk({ fetch: f.fetch });
  assert.deepEqual(await R.ask('Who gave it?', view, 'a'), { answered: true, text: 'Not Dario.', cites: ['doc:d1'] });
  await R.ask('Who gave it?', view, 'a');
  assert.equal(f.sent.filter(([u]) => u.endsWith('/api/new')).length, 1);
  await R.ask('Who gave it?', view, 'b');
  assert.equal(f.sent.filter(([u]) => u.endsWith('/api/new')).length, 2);
});
test('a reply is given as the chat says it, and a gap stays a gap', async () => {
  const R = makeReaderAsk({ fetch: fake({ handled: false, text: "I haven't been told about blood. (Your privacy settings held back 4 lookups.)" }).fetch });
  assert.deepEqual(await R.ask('What is my blood type?', view, 'a'), { answered: false, text: "I haven't been told about blood. (Your privacy settings held back 4 lookups.)", cites: [] });
});

test('nothing is read twice, and a question may add passages to what was read', async () => {
  const f = fake({ handled: true, text: 'ok', evidence: [] }), R = makeReaderAsk({ fetch: f.fetch });
  await R.ask('A?', view, 'k'); await R.ask('B?', { docs: [...view.docs, { addr: 'file:h', paras: ['The roof leaks.'] }] }, 'k'); await R.ask('C?', view, 'k');
  assert.deepEqual(f.sent.filter(([u, m]) => u.endsWith('/api/chat') && !m.endsWith('?')).map(([, m]) => m), ['Dario did not give Pavel the lantern.\nHarold.', 'The roof leaks.']);
});
