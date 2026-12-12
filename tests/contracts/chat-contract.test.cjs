const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const YAML = require('yaml');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

// Schema tests only, not HTTP, authorization or PostgreSQL integration tests.
const document = YAML.parse(fs.readFileSync(path.resolve(__dirname, '../../docs/contracts/chat.openapi.yaml'), 'utf8'));
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(document, 'chat-contract');
function validates(name, schema, value, expected = true) {
  test(`chat: ${name}`, () => {
    const validate = ajv.getSchema(`chat-contract#/components/schemas/${schema}`);
    assert.ok(validate, `Missing schema ${schema}`);
    assert.equal(validate(value), expected, JSON.stringify(validate.errors));
  });
}

const id = '11111111-1111-4111-8111-111111111111';
const otherId = '22222222-2222-4222-8222-222222222222';
const at = '2026-12-11T00:00:00.000Z';

validates('create conversation takes only a listing id', 'CreateConversationRequest', { listingId: id });
validates('create conversation rejects injected owner', 'CreateConversationRequest', { listingId: id, ownerId: otherId }, false);
validates('create conversation rejects injected initiator', 'CreateConversationRequest', { listingId: id, initiatorId: otherId }, false);
validates('create conversation requires uuid', 'CreateConversationRequest', { listingId: 'listing-1' }, false);
validates('send message takes text', 'SendChatMessageRequest', { text: 'Còn hàng không bạn?' });
validates('send message rejects injected sender', 'SendChatMessageRequest', { text: 'hi', senderId: otherId }, false);
validates('send message rejects injected owner', 'SendChatMessageRequest', { text: 'hi', ownerId: otherId }, false);
validates('send message rejects empty text', 'SendChatMessageRequest', { text: '' }, false);
validates('send message rejects text over 2000', 'SendChatMessageRequest', { text: 'x'.repeat(2001) }, false);
// Same boundary set as backend/tests/unit/chat-validation.test.ts so the pattern agrees with the server trim.
const acceptedText = [' ' + 'x'.repeat(2000) + ' ', '\u{1f600}'.repeat(2000), 'dòng 1\ndòng 2\n\n  dòng 3', '\t a \n'];
const rejectedText = ['', '   \n\t ', 'x'.repeat(2001), '\u{1f600}'.repeat(2001), '\u0000', 'a\u0000b', ' \u0000 '];
acceptedText.forEach((text, i) => validates(`send message accepts boundary text #${i}`, 'SendChatMessageRequest', { text }));
rejectedText.forEach((text, i) => validates(`send message rejects boundary text #${i}`, 'SendChatMessageRequest', { text }, false));
validates('send message does not use body as field name', 'SendChatMessageRequest', { body: 'hi' }, false);
validates('mark read takes seq', 'MarkConversationReadRequest', { seq: 3 });
validates('mark read rejects negative seq', 'MarkConversationReadRequest', { seq: -1 }, false);
validates('mark read rejects foreign account', 'MarkConversationReadRequest', { seq: 1, accountId: otherId }, false);

const conversation = {
  id,
  listing: { id: otherId, type: 'SELL', title: 'Synthetic listing', status: 'OPEN', thumbnailUrl: 'https://example.invalid/a.webp' },
  counterpart: { id: otherId, displayName: 'Synthetic owner', avatarUrl: null },
  myRole: 'INITIATOR',
  lastMessage: { seq: 3, senderId: otherId, text: 'Còn bạn', createdAt: at },
  unreadCount: 2,
  canSend: true,
  createdAt: at,
  updatedAt: at,
};
validates('conversation projection', 'ChatConversation', conversation);
validates('conversation without messages has null lastMessage', 'ChatConversation', { ...conversation, lastMessage: null, unreadCount: 0 });
validates('read-only conversation of a removed listing', 'ChatConversation', { ...conversation, listing: { ...conversation.listing, status: 'REMOVED', thumbnailUrl: null }, canSend: false });
validates('counterpart excludes email', 'ChatConversation', { ...conversation, counterpart: { ...conversation.counterpart, email: 'private@example.invalid' } }, false);
validates('conversation role is closed set', 'ChatConversation', { ...conversation, myRole: 'ADMIN' }, false);
validates('unread count cannot be negative', 'ChatConversation', { ...conversation, unreadCount: -1 }, false);
validates('conversation response wrapper', 'ChatConversationResponse', { conversation });
validates('inbox page always has cursor field', 'ChatConversationPage', { items: [conversation], nextCursor: null });
validates('inbox page requires nextCursor', 'ChatConversationPage', { items: [] }, false);
validates('inbox page cannot exceed 50', 'ChatConversationPage', { items: Array(51).fill(conversation), nextCursor: null }, false);

const message = { id, conversationId: otherId, seq: 1, senderId: otherId, text: 'Xin chào', createdAt: at, clientMessageId: id };
validates('own message carries clientMessageId', 'ChatMessage', message);
validates('other participant message has null clientMessageId', 'ChatMessage', { ...message, clientMessageId: null });
validates('message must expose clientMessageId field', 'ChatMessage', Object.fromEntries(Object.entries(message).filter(([k]) => k !== 'clientMessageId')), false);
validates('message seq starts at 1', 'ChatMessage', { ...message, seq: 0 }, false);
validates('message response wrapper', 'ChatMessageResponse', { message });
validates('message page cursor is a seq string', 'ChatMessagePage', { items: [message], nextCursor: '16' });
validates('message page cursor rejects opaque text', 'ChatMessagePage', { items: [message], nextCursor: 'abc' }, false);
validates('message page last page has null cursor', 'ChatMessagePage', { items: [], nextCursor: null });
validates('unread total', 'ChatUnreadCount', { total: 4 });
validates('unread per conversation', 'ChatConversationUnread', { unreadCount: 0 });
validates('error envelope accepts chat codes', 'ChatErrorEnvelope', { error: { code: 'CONVERSATION_READ_ONLY', message: 'Hội thoại chỉ còn xem được.', requestId: 'req-1' } });
validates('error envelope rejects unknown code', 'ChatErrorEnvelope', { error: { code: 'TEAPOT', message: 'x', requestId: 'req-1' } }, false);

test('chat: every route is private, no-store and documents 401', () => {
  for (const [route, item] of Object.entries(document.paths)) {
    assert.ok(route.startsWith('/conversations'), route);
    for (const [method, operation] of Object.entries(item)) {
      assert.equal(operation.security, undefined, `${method} ${route} must inherit bearer security`);
      assert.ok(operation.responses['401'], `${method} ${route} 401`);
      for (const [status, response] of Object.entries(operation.responses)) {
        assert.ok(response.headers?.['Cache-Control'], `${method} ${route} ${status} no-store`);
      }
    }
  }
  assert.deepEqual(document.security, [{ bearerSession: [] }]);
});

test('chat: send message requires a uuid Idempotency-Key and reports replay', () => {
  const send = document.paths['/conversations/{conversationId}/messages'].post;
  const key = send.parameters.find(p => p.name === 'Idempotency-Key');
  assert.equal(key.in, 'header');
  assert.equal(key.required, true);
  assert.equal(key.schema.format, 'uuid');
  assert.ok(send.responses['201'].headers['Idempotency-Replayed']);
  assert.ok(send.responses['409']);
  for (const part of ['conversationId', 'senderId', 'clientMessageId', 'Idempotency-Key']) assert.ok(send.description.includes(part), part);
});

test('chat: inbox and unread-count declare 403 for a restricted account', () => {
  for (const route of ['/conversations', '/conversations/unread-count']) {
    const forbidden = document.paths[route].get.responses['403'];
    assert.ok(forbidden, route);
    assert.equal(forbidden.content['application/json'].schema.$ref, '#/components/schemas/ChatErrorEnvelope');
    assert.ok(forbidden.headers['Cache-Control']);
    assert.match(forbidden.description, /FORBIDDEN/);
  }
});

test('chat: schemas are namespaced so Swagger merge keeps accounts and listings intact', () => {
  const existing = new Set();
  for (const file of ['accounts.openapi.yaml', 'listings.openapi.yaml']) {
    const other = YAML.parse(fs.readFileSync(path.resolve(__dirname, '../../docs/contracts', file), 'utf8'));
    for (const name of Object.keys(other.components.schemas)) existing.add(name);
  }
  assert.ok(existing.size > 50, 'expected the accounts and listings schema sets');
  for (const name of Object.keys(document.components.schemas)) assert.ok(!existing.has(name), name);
  assert.equal(document.components.parameters, undefined);
  assert.equal(document.components.responses, undefined);
});
