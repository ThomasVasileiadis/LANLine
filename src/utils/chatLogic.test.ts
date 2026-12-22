import assert from 'node:assert/strict';
import test from 'node:test';
import type { ChatMessage, OutboxItem, Room, UserProfile } from '../types';
import {
  buildTimeline,
  filterMessagesByQuery,
  filterRooms,
  formatFileSize,
  getInitials,
  getSafeExternalUrl,
  parseMessageTokens,
  reconcileWithOutbox,
  sanitizeChannelSlug,
  upsertMessage,
} from './chatLogic';

const baseProfile: UserProfile = {
  clientId: 'peer-12345678',
  clientToken: 'token-1234567890abcdef',
  name: 'Alex Morgan',
  color: '#2563EB',
  deviceLabel: 'Mac',
};

function makeMsg(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: overrides.id || 'msg-1',
    clientMsgId: overrides.clientMsgId || 'cmsg-1',
    roomId: overrides.roomId || 'general',
    authorId: overrides.authorId || 'peer-1',
    authorName: overrides.authorName || 'Alex',
    authorColor: overrides.authorColor || '#2563EB',
    text: overrides.text ?? 'Hello LAN',
    attachments: overrides.attachments || [],
    reactions: overrides.reactions || {},
    pinned: overrides.pinned ?? false,
    createdAt: overrides.createdAt ?? 1_700_000_000_000,
    ...overrides,
  };
}

test('upsertMessage reconciles optimistic local message with server confirmation without duplicating', () => {
  const optimistic = makeMsg({ id: 'local-abc', clientMsgId: 'abc', text: 'Hi', status: 'queued' });
  const confirmed = makeMsg({ id: 'msg-server-99', clientMsgId: 'abc', text: 'Hi', status: 'synced' });

  const afterAdd = upsertMessage([], optimistic);
  assert.equal(afterAdd.length, 1);

  const afterAck = upsertMessage(afterAdd, confirmed);
  assert.equal(afterAck.length, 1);
  assert.equal(afterAck[0].id, 'msg-server-99');
  assert.equal(afterAck[0].status, 'synced');

  // Re-receiving same broadcast is idempotent
  const afterDup = upsertMessage(afterAck, confirmed);
  assert.equal(afterDup.length, 1);
});

test('reconcileWithOutbox preserves unsynced offline items and drops already-synced items', () => {
  const synced = makeMsg({ id: 'msg-1', clientMsgId: 'c1', text: 'Already synced', createdAt: 1000 });
  const outbox: OutboxItem[] = [
    { clientMsgId: 'c1', roomId: 'general', text: 'Already synced', attachments: [], createdAt: 1000 },
    { clientMsgId: 'c2', roomId: 'general', text: 'Still offline', attachments: [], createdAt: 2000 },
  ];

  const merged = reconcileWithOutbox([synced], outbox, baseProfile);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'msg-1');
  assert.equal(merged[1].status, 'queued');
  assert.equal(merged[1].text, 'Still offline');
});

test('buildTimeline groups consecutive same-sender messages within 5 minutes and splits on day boundaries', () => {
  const day1 = new Date('2026-05-10T10:00:00').getTime();
  const messages = [
    makeMsg({ id: '1', clientMsgId: '1', authorId: 'a', createdAt: day1 }),
    makeMsg({ id: '2', clientMsgId: '2', authorId: 'a', createdAt: day1 + 60_000 }),
    makeMsg({ id: '3', clientMsgId: '3', authorId: 'a', createdAt: day1 + 10 * 60_000 }),
    makeMsg({ id: '4', clientMsgId: '4', authorId: 'a', createdAt: day1 + 24 * 60 * 60_000 }),
  ];

  const timeline = buildTimeline(messages, day1 + 24 * 60 * 60_000);
  const dateSeparators = timeline.filter((t) => t.kind === 'date');
  assert.equal(dateSeparators.length, 2);

  const msgEntries = timeline.filter((t) => t.kind === 'message');
  assert.equal(msgEntries[0].groupedWithPrev, false);
  assert.equal(msgEntries[0].isLastInGroup, false);
  assert.equal(msgEntries[1].groupedWithPrev, true);
  assert.equal(msgEntries[1].isLastInGroup, true);
  assert.equal(msgEntries[2].groupedWithPrev, false);
  assert.equal(msgEntries[3].groupedWithPrev, false);
});

test('sanitizeChannelSlug normalizes names cleanly', () => {
  assert.equal(sanitizeChannelSlug('  Field Ops & Team!! '), 'field-ops-team');
  assert.equal(sanitizeChannelSlug('Design___Review  2026'), 'designreview-2026');
  assert.equal(sanitizeChannelSlug('---hello---'), 'hello');
});

test('parseMessageTokens handles formatting and safe links while rejecting unsafe URLs', () => {
  const tokens = parseMessageTokens('Check **docs** and `ls -la` at https://example.com/a.');
  assert.equal(tokens.some((t) => t.type === 'bold' && t.content === 'docs'), true);
  assert.equal(tokens.some((t) => t.type === 'code' && t.content === 'ls -la'), true);
  assert.equal(tokens.some((t) => t.type === 'link' && t.href === 'https://example.com/a'), true);

  const blockTokens = parseMessageTokens('Run:\n```const x = 1;```\nDone.');
  assert.deepEqual(blockTokens, [
    { type: 'text', content: 'Run:' },
    { type: 'codeblock', content: 'const x = 1;' },
    { type: 'text', content: 'Done.' },
  ]);

  assert.equal(getSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(getSafeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(getSafeExternalUrl('http://192.168.1.24:3000'), 'http://192.168.1.24:3000/');
});

test('filterRooms and filterMessagesByQuery return accurate matches', () => {
  const rooms: Room[] = [
    { id: 'general', name: 'general', topic: 'Everyday chat', createdAt: 1, createdBy: 'host' },
    { id: 'design', name: 'design', topic: 'Mockups and UI', createdAt: 2, createdBy: 'host' },
  ];
  assert.equal(filterRooms(rooms, 'mock').length, 1);
  assert.equal(filterRooms(rooms, 'mock')[0].id, 'design');

  const msgs = [
    makeMsg({ id: 'm1', clientMsgId: 'm1', authorName: 'Sam', text: 'Uploading blueprint' }),
    makeMsg({ id: 'm2', clientMsgId: 'm2', authorName: 'Maya', text: 'Looks great' }),
  ];
  assert.equal(filterMessagesByQuery(msgs, 'blue').length, 1);
  assert.equal(filterMessagesByQuery(msgs, 'maya').length, 1);
});

test('formatting helpers return readable initials and sizes', () => {
  assert.equal(getInitials('Swift Fox'), 'SF');
  assert.equal(getInitials('North Comet 55'), 'NC');
  assert.equal(getInitials('Calm Wave 30'), 'CW');
  assert.equal(getInitials('Maya'), 'MA');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 MB');
});
