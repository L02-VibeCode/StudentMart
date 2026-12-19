const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const YAML = require('yaml');

const contract = YAML.parse(readFileSync(resolve(__dirname, '../../docs/contracts/moderation.openapi.yaml'), 'utf8'));
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(contract, 'moderation');
function check(schema, name, value, expected = true) {
  test(`moderation: ${name}`, () => {
    const validate = ajv.getSchema(`moderation#/components/schemas/Moderation${schema}`);
    assert.equal(validate(value), expected, JSON.stringify(validate.errors));
  });
}

const id = '11111111-1111-4111-8111-111111111111';
const at = '2026-12-13T00:00:00.000Z';
const input = { targetType: 'ACCOUNT', targetId: id, reason: 'SPAM' };
const report = { ...input, id, status: 'PENDING', description: null, createdAt: at };
const block = { account: { id, displayName: 'Member', avatarUrl: null }, blockedAt: at };
const request = 'CreateReportRequest';
check(request, 'optional description', input);
check(request, 'listing with OTHER', { ...input, targetType: 'LISTING', reason: 'OTHER', description: ' detail ' });
check(request, 'trimmed Unicode boundary', { ...input, description: ' ' + '🙂'.repeat(1000) + ' ' });
check(request, 'empty normalizes to null', { ...input, description: '   ' });
check(request, 'unknown target', { ...input, targetType: 'MESSAGE' }, false);
check(request, 'invalid id', { ...input, targetId: 'x' }, false);
check(request, 'unknown reason', { ...input, reason: 'x' }, false);
check(request, 'NUL', { ...input, description: 'x\u0000' }, false);
check(request, 'over limit', { ...input, description: '🙂'.repeat(1001) }, false);
check(request, 'OTHER missing description', { ...input, reason: 'OTHER' }, false);
check(request, 'OTHER blank description', { ...input, reason: 'OTHER', description: '\t\n' }, false);
for (const key of ['reporterId', 'blockerId', 'status']) check(request, 'rejects ' + key, { ...input, [key]: id }, false);
check('ReportResponse', 'pending response', { report });
check('ReportResponse', 'no actor field', { report: { ...report, reporterId: id } }, false);
check('ReportResponse', 'only PENDING', { report: { ...report, status: 'RESOLVED' } }, false);
check('ReportResponse', 'OTHER needs stored detail', { report: { ...report, reason: 'OTHER' } }, false);
check('BlockResponse', 'public account projection', { block });
check('BlockResponse', 'no direction', { block: { ...block, blockerId: id } }, false);
for (const key of ['email', 'role', 'loginDisabledAt']) {
  check('BlockResponse', 'no ' + key, { block: { ...block, account: { ...block.account, [key]: 'private' } } }, false);
}
check('BlockPage', 'last page', { items: [block], nextCursor: null });
check('BlockPage', 'cursor required', { items: [] }, false);
check('BlockPage', 'max 50', { items: Array(51).fill(block), nextCursor: null }, false);
for (const code of ['REPORT_ALREADY_PENDING', 'CANNOT_TARGET_SELF', 'INVALID_CURSOR']) {
  check('ErrorEnvelope', code, { error: { code, requestId: 'req-1', message: 'Error' } });
}

test('moderation: every operation requires a session, documents errors and prevents caching', () => {
  assert.deepEqual(contract.security, [{ bearerSession: [] }]);
  for (const item of Object.values(contract.paths)) {
    for (const op of Object.values(item)) {
      assert.equal(op.security, undefined);
      for (const code of [400, 401, 403]) assert.ok(op.responses[code]);
      for (const [code, response] of Object.entries(op.responses)) {
        assert.deepEqual(response.headers['Cache-Control'].schema.enum, ['no-store']);
        if (!code.startsWith('2')) assert.equal(response.content['application/json'].schema.$ref, '#/components/schemas/ModerationErrorEnvelope');
      }
    }
  }
  const post = contract.paths['/reports'].post;
  assert.match(post.description, /không dùng Idempotency-Key/);
  assert.equal(post.parameters, undefined);
  for (const op of Object.values(contract.paths['/me/blocks/{accountId}'])) {
    assert.equal(op.requestBody, undefined);
    assert.deepEqual(op.parameters.map(p => p.name), ['accountId']);
  }
});
