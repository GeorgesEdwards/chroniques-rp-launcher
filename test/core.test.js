const test = require('node:test');
const assert = require('node:assert/strict');
const { compareVersions } = require('../src/core');

test('compare correctement les versions', () => {
  assert.equal(compareVersions('0.9.2', '0.9.1') > 0, true);
  assert.equal(compareVersions('2.0.0', '2.0.0'), 0);
  assert.equal(compareVersions('2.0', '2.0.1') < 0, true);
});
