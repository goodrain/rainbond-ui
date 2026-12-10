const assert = require('node:assert/strict');
const test = require('node:test');
const { expectedUpgradeRegions, matchesExpectedUpgradeRegions } = require('./onlineUpgradeRegions');

const clusters = names => names.map(region_name => ({ region_name }));

test('capture the configured region set independently of later receipt order', () => {
  const configured = clusters(['one', 'two']);
  const expected = expectedUpgradeRegions(configured);
  configured.pop();
  assert.deepEqual(expected, ['one', 'two']);
  assert.equal(matchesExpectedUpgradeRegions(expected, clusters(['two', 'one'])), true);
});

for (const received of [[], ['one'], ['two'], ['one', 'two', 'unexpected'], ['one', 'one'], ['one', 'unexpected']]) {
  test(`two configured regions reject a missing, duplicate or unexpected receipt: ${JSON.stringify(received)}`, () => {
    assert.equal(matchesExpectedUpgradeRegions(['one', 'two'], clusters(received)), false);
  });
}

for (const configured of [undefined, null, [], [null], [{}], clusters(['']), clusters([' one']), clusters(['one', 'one'])]) {
  test(`unverified configured regions cannot be inferred from a success receipt: ${JSON.stringify(configured)}`, () => {
    const expected = expectedUpgradeRegions(configured);
    assert.deepEqual(expected, []);
    assert.equal(matchesExpectedUpgradeRegions(expected, clusters(['one'])), false);
  });
}

test('a verified single configured region accepts exactly that one region', () => {
  assert.equal(matchesExpectedUpgradeRegions(expectedUpgradeRegions(clusters(['one'])), clusters(['one'])), true);
});
