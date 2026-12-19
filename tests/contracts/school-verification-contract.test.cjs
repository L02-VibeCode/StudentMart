const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { randomUUID, randomInt } = require('node:crypto');
const { parse } = require('yaml');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const contract = name => parse(readFileSync(resolve(__dirname, '../../docs/contracts', name + '.openapi.yaml'), 'utf8'));
const doc = contract('school-verification');
const accounts = contract('accounts');
const ajv = new Ajv({ strict: false });
addFormats(ajv);
ajv.addSchema(doc, 'verification');
ajv.addSchema(accounts, 'accounts');
const validate = (name, input) => ajv.getSchema('verification#/components/schemas/SchoolVerification' + name)(input);
const id = randomUUID();
const code = randomInt(0, 100000).toString().padStart(6, '0');
const at = new Date().toISOString();
const challenge = { id, maskedEmail: 'a***@test.invalid', attemptsRemaining: 5, expiresAt: at, resendAvailableAt: at };
const verified = { status: 'VERIFIED', school: { id, name: 'School' }, verifiedAt: at };
const initial = { status: 'UNVERIFIED', school: null, verifiedAt: null };

test('verification: routes inherit bearer auth and return private responses', () => {
  assert.deepEqual(doc.security, [{ bearerSession: [] }]);
  assert.equal(doc.components.securitySchemes.bearerSession.scheme, 'bearer');
  const base = '/me/school-verification';
  for (const [path, method, statuses] of [
    [base, 'get', [200]],
    [base + '/challenges', 'post', [202, 400, 409, 410, 429, 503]],
    [base + '/verify', 'post', [200, 400, 404, 409, 410]],
  ]) {
    const operation = doc.paths[path][method];
    assert.equal(operation.security, undefined);
    for (const status of [...statuses, 401, 403]) assert.ok(operation.responses[status]);
    for (const response of Object.values(operation.responses)) {
      assert.deepEqual(response.headers['Cache-Control'].schema.enum, ['no-store']);
    }
  }
  assert.ok(doc.paths[base + '/challenges'].post.responses[429].headers['Retry-After'].required);
  assert.ok(Object.keys(doc.components.schemas).every(name => name.startsWith('SchoolVerification')));
  for (const [, name] of JSON.stringify(doc).matchAll(/"\$ref":"#\/components\/schemas\/([^"]+)"/g)) {
    assert.ok(doc.components.schemas[name]);
  }
});

test('verification: strict request bodies never take an actor or a school', () => {
  for (const [name, data] of [['ChallengeRequest', { email: 'a@test.invalid' }], ['VerifyRequest', { challengeId: id, code }]]) {
    assert.equal(validate(name, data), true);
    for (const field of ['accountId', 'schoolId', 'verifiedAt']) {
      assert.equal(validate(name, { ...data, [field]: id }), false);
    }
  }
  for (const invalid of [code.slice(1), code + '0', Number(code), code.slice(1) + 'a']) {
    assert.equal(validate('VerifyRequest', { challengeId: id, code: invalid }), false);
  }
  assert.equal(validate('ChallengeRequest', { email: 'invalid' }), false);
});

test('verification: status follows PrivateSchoolVerification including nullable school and timestamp', () => {
  const accountValid = ajv.getSchema('accounts#/components/schemas/PrivateSchoolVerification');
  for (const status of ['UNVERIFIED', 'VERIFIED', 'PENDING']) {
    for (const school of [null, verified.school, { id }, { ...verified.school, code: 'x' }]) {
      for (const verifiedAt of [null, at, 'invalid']) {
        const data = { status, school, verifiedAt };
        assert.equal(validate('Status', data), accountValid(data));
        assert.equal(validate('Response', { verification: { ...data, pendingChallenge: null } }), accountValid(data));
      }
    }
  }
  assert.equal(validate('Status', verified), true);
  assert.equal(validate('Status', initial), true);
});

test('verification: all success shapes exclude codes and unmasked addresses', () => {
  for (const [name, key, value] of [
    ['ChallengeResponse', 'challenge', challenge],
    ['VerifyResponse', 'schoolVerification', verified],
    ['Response', 'verification', { ...initial, pendingChallenge: challenge }],
  ]) {
    assert.equal(validate(name, { [key]: value }), true);
    assert.equal(validate(name, { [key]: value, code }), false);
    for (const extra of [{ code }, { email: 'a@test.invalid' }, { codeHash: 'x' }]) {
      assert.equal(validate(name, { [key]: { ...value, ...extra } }), false);
    }
  }
  for (const extra of [{ code }, { maskedEmail: 'abc@test.invalid' }, { attemptsRemaining: 0 }]) {
    assert.equal(validate('Response', { verification: { ...initial, pendingChallenge: { ...challenge, ...extra } } }), false);
  }
  assert.equal(validate('Challenge', { ...challenge, maskedEmail: '***@test.invalid' }), true);
});
