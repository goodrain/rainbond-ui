const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  formatRegistryDate,
  getImageLastPushValue,
  formatImageSize,
  formatImagePlatform,
  formatPullCount,
} = require('./formatters');

test('formatRegistryDate returns empty string for missing or invalid dates', () => {
  assert.equal(formatRegistryDate(''), '');
  assert.equal(formatRegistryDate('   '), '');
  assert.equal(formatRegistryDate(null), '');
  assert.equal(formatRegistryDate(undefined), '');
  assert.equal(formatRegistryDate('not-a-date'), '');
});

test('formatRegistryDate formats valid ISO dates without producing Invalid Date', () => {
  const dateOnly = formatRegistryDate('2026-12-31T08:30:00Z');
  assert.match(dateOnly, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!dateOnly.includes('Invalid'));

  const withTime = formatRegistryDate('2026-12-31T08:30:00Z', true);
  assert.match(withTime, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test('getImageLastPushValue prefers updated_at and falls back to created_at', () => {
  assert.equal(
    getImageLastPushValue({ updated_at: '2026-12-31T00:00:00Z', created_at: '2026-01-01T00:00:00Z' }),
    '2026-12-31T00:00:00Z'
  );
  assert.equal(
    getImageLastPushValue({ updated_at: '', created_at: '2026-01-01T00:00:00Z' }),
    '2026-01-01T00:00:00Z'
  );
  assert.equal(getImageLastPushValue({ updated_at: '', created_at: '' }), '');
  assert.equal(getImageLastPushValue(null), '');
});

test('formatImageSize handles empty, KB, MB, and GB sizes cleanly', () => {
  assert.equal(formatImageSize(0), '-');
  assert.equal(formatImageSize(null), '-');
  assert.equal(formatImageSize(undefined), '-');
  assert.equal(formatImageSize(-10), '-');
  assert.equal(formatImageSize(512 * 1024), '512.0 KB');
  assert.equal(formatImageSize(25 * 1024 * 1024), '25.0 MB');
  assert.equal(formatImageSize(1.5 * 1024 * 1024 * 1024), '1.50 GB');
});

test('formatImagePlatform avoids rendering -/- when platform fields are missing', () => {
  assert.equal(formatImagePlatform('', ''), '-');
  assert.equal(formatImagePlatform(null, undefined), '-');
  assert.equal(formatImagePlatform('linux', ''), 'linux');
  assert.equal(formatImagePlatform('linux', 'amd64'), 'linux/amd64');
});

test('formatPullCount hides zero and caps large counts at 99+', () => {
  assert.equal(formatPullCount(0), '');
  assert.equal(formatPullCount(null), '');
  assert.equal(formatPullCount(12), '12');
  assert.equal(formatPullCount(100), '99+');
});

test('ImgRepostory source prevents overflow, duplicate click bubbling, and raw Date formatting', () => {
  const indexSource = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
  const lessSource = fs.readFileSync(path.join(__dirname, 'index.less'), 'utf8');

  assert.doesNotMatch(indexSource, /new Date\(/);
  assert.match(indexSource, /e\.stopPropagation\(\)/);
  assert.match(indexSource, /fetchSvg\('dockerIcon',\s*null,\s*22\)/);
  assert.match(lessSource, /\.imageContent\s*\{[\s\S]*min-width:\s*0;/);
  assert.match(lessSource, /\.imageDate\s*\{[\s\S]*white-space:\s*nowrap;/);
});
