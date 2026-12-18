const test = require('node:test');
const assert = require('node:assert/strict');
const { requireRole, requireWriteRole, requireManageRole } = require('../src/middleware/authMiddleware');

function invoke(handler, role) {
  let status = 200;
  let nextCalled = false;
  const req = { user: { role } };
  const res = {
    status(code) { status = code; return this; },
    json() { return this; },
  };
  handler(req, res, () => { nextCalled = true; });
  return { status, nextCalled };
}

test('viewer is read-only', () => {
  assert.equal(invoke(requireWriteRole, 'viewer').status, 403);
  assert.equal(invoke(requireWriteRole, 'member').nextCalled, true);
});

test('only owners and admins can manage organization resources', () => {
  assert.equal(invoke(requireManageRole, 'member').status, 403);
  assert.equal(invoke(requireManageRole, 'admin').nextCalled, true);
  assert.equal(invoke(requireManageRole, 'owner').nextCalled, true);
});

test('requireRole accepts the expanded role set', () => {
  const result = invoke(requireRole('owner', 'admin', 'member', 'viewer'), 'viewer');
  assert.equal(result.nextCalled, true);
});
