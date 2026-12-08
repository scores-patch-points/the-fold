import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goneAddrs, forget, FORGOTTEN } from '../forget.mjs';

const log = [
  { id: 'e1', op: 'doc+', body: { id: 'd1' } }, { id: 'e2', op: 'doc+', body: { id: 'd2' } },
  { id: 'e3', op: 'file+', body: { hash: 'h' } }, { id: 'e4', op: 'file+', body: { hash: 'h' } },
  { id: 'e5', op: 'tomb+', body: { of: 'e1' } }, { id: 'e6', op: 'tomb+', body: { of: 'e3' } },
];
const chats = [{ id: 'c', msgs: [
  { role: 'user', text: 'pet?', att: [{ kind: 'doc', id: 'd1', name: 'pet' }] },
  { role: 'sys', text: 'Harold [doc:d1]', cites: ['doc:d1'], sources: [{ addr: 'doc:d1', text: 'Harold' }], statements: [{ text: 'Harold' }] },
  { role: 'sys', text: 'May [doc:d2]', cites: ['doc:d2'] },
] }];

test('only what is tombstoned and has no surviving copy is gone', () => { assert.deepEqual([...goneAddrs(log)], ['doc:d1']); });
test('a reply that quoted it no longer holds its words; others are untouched', () => {
  const out = forget(chats, goneAddrs(log))[0].msgs;
  assert.ok(!JSON.stringify(out).includes('Harold'));
  assert.equal(out[1].text, FORGOTTEN); assert.deepEqual(out[0].att, []); assert.equal(out[2].text, 'May [doc:d2]');
  assert.equal(chats[0].msgs[1].text, 'Harold [doc:d1]', 'the folded input is not changed');
});
test('nothing deleted: the same chats come back', () => { assert.equal(forget(chats, new Set()), chats); });
