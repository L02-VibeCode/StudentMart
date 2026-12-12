const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parse } = require('yaml');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const contract = parse(readFileSync(resolve(__dirname, '../../docs/contracts/notifications.openapi.yaml'), 'utf8'));
const ajv = new Ajv({ strict: false });
addFormats(ajv);
ajv.addSchema(contract, 'notifications');

function check(name, value, expected = true) {
  const validate = ajv.getSchema(`notifications#/components/schemas/Notification${name}`);
  assert.equal(validate(value), expected, JSON.stringify(validate.errors));
}

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const item = {
  id, type: 'NEW_MESSAGE', category: 'MESSAGE', read: false, readAt: null,
  createdAt: '2026-12-13T00:00:00.000Z', conversation: { id }, message: { id, seq: 1 },
  actor: { id, displayName: 'Member', avatarUrl: null },
  listing: { id, title: 'Book', thumbnailUrl: null },
};

test('notifications: item excludes message content and private account fields', () => {
  check('Item', item);
  check('Item', { ...item, message: { ...item.message, text: '' } }, false);
  check('Item', { ...item, text: '' }, false);
  check('Item', { ...item, actor: { ...item.actor, email: '' } }, false);
  check('Item', { ...item, category: 'ACCOUNT' }, false);
  check('Item', { ...item, message: { id, seq: 0 } }, false);
  check('Response', { notification: { ...item, read: true, readAt: item.createdAt } });
});

test('notifications: pages require a cursor field and at most 50 items', () => {
  check('Page', { items: [item], nextCursor: null });
  check('Page', { items: [] }, false);
  check('Page', { items: Array(51).fill(item), nextCursor: null }, false);
});

test('notifications: counts include all categories and cannot be negative', () => {
  check('UnreadCount', { total: 1, byCategory: { MESSAGE: 1, LISTING: 0, ACCOUNT: 0 } });
  check('UnreadCount', { total: 1, byCategory: { MESSAGE: 1 } }, false);
  check('ReadAllResponse', { updated: 0 });
  check('ReadAllResponse', { updated: -1 }, false);
});

test('notifications: read-all accepts only an optional category', () => {
  check('ReadAllRequest', {});
  for (const category of ['MESSAGE', 'LISTING', 'ACCOUNT']) check('ReadAllRequest', { category });
  check('ReadAllRequest', { category: 'ALL' }, false);
  check('ReadAllRequest', { recipientId: id }, false);
});

test('notifications: all operations are private and declare no-store errors', () => {
  assert.deepEqual(contract.security, [{ bearerSession: [] }]);
  assert.equal(contract.components.securitySchemes.bearerSession.scheme, 'bearer');
  check('ErrorEnvelope', { error: { code: 'INVALID_CURSOR', message: 'Invalid', requestId: 'req-1' } });
  for (const route of Object.values(contract.paths)) {
    for (const op of Object.values(route)) {
      assert.equal(op.security, undefined);
      assert.ok(!(op.parameters ?? []).some(p => p.name === 'recipientId'));
      for (const code of [400, 401, 403]) assert.ok(op.responses[code]);
      for (const [code, response] of Object.entries(op.responses)) {
        assert.deepEqual(response.headers['Cache-Control'].schema.enum, ['no-store']);
        if (code !== '200') assert.equal(response.content['application/json'].schema.$ref, '#/components/schemas/NotificationErrorEnvelope');
      }
    }
  }
});
