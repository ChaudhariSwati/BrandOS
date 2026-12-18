const test = require('node:test');
const assert = require('node:assert/strict');
const { z } = require('zod');
const { validateBody } = require('../src/middleware/validationMiddleware');
const { rejectCrossOriginMutation } = require('../src/middleware/originMiddleware');

test('Zod body validation rejects malformed invite data', () => {
  const schema = z.object({
    email: z.string().email().max(254),
    role: z.enum(['admin', 'member', 'viewer']),
  });
  const req = { body: { email: 'not-an-email', role: 'owner' } };
  let statusCode = 200;
  const res = {
    status(code) { statusCode = code; return this; },
    json() { return this; },
  };
  let nextCalled = false;
  validateBody(schema)(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 400);
});

test('origin guard rejects cross-origin cookie mutations', () => {
  process.env.CLIENT_URL = 'http://localhost:5173';
  const req = { method: 'POST', headers: { cookie: 'refreshToken=secret', origin: 'https://evil.example' } };
  let statusCode = 200;
  const res = {
    status(code) { statusCode = code; return this; },
    json() { return this; },
  };
  let nextCalled = false;
  rejectCrossOriginMutation(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 403);
});
