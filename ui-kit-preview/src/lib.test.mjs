import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterApplications,
  parseEnvironment,
  validateDeployment,
  statusMeta
} from './lib.mjs';

test('filters combine normalized query, status and deterministic name sorting', () => {
  const apps = [
    {
      group_name: 'Beta',
      note: 'api',
      status: 'CLOSED',
      update_time: '2026-12-01'
    },
    {
      group_name: 'alpha',
      note: 'API',
      status: 'RUNNING',
      update_time: '2026-12-02'
    }
  ];
  assert.deepEqual(
    filterApplications(apps, {
      query: ' API ',
      status: 'RUNNING',
      sort: 'name'
    }).map((a) => a.group_name),
    ['alpha']
  );
  assert.equal(filterApplications(apps, { query: 'missing' }).length, 0);
  assert.equal(apps[0].group_name, 'Beta');
});
test('environment parser retains equals and empty values and rejects malformed or duplicate keys', () => {
  assert.deepEqual(
    parseEnvironment('# comment\nURL=https://example.com/?a=b\nEMPTY='),
    [
      { name: 'URL', value: 'https://example.com/?a=b' },
      { name: 'EMPTY', value: '' }
    ]
  );
  assert.throws(() => parseEnvironment('BAD LINE'), /第 1 行/);
  assert.throws(() => parseEnvironment('A=1\nA=2'), /重复/);
});
test('deployment validates names, missing images and port boundaries', () => {
  const base = {
    service_cname: 'my-app',
    image: 'nginx:alpine',
    container_port: '8080'
  };
  assert.deepEqual(validateDeployment(base), {});
  for (const port of ['0', '65536', '1.5', 'bad'])
    assert.ok(
      validateDeployment({ ...base, container_port: port }).container_port
    );
  assert.ok(
    validateDeployment({ ...base, service_cname: 'Upper Case' }).service_cname
  );
  assert.ok(validateDeployment({ ...base, image: ' ' }).image);
  assert.equal(statusMeta('UNRECOGNIZED').label, '未知');
});

test('nested tabs skip disabled entries and wrap in both directions', async () => {
  const { nextEnabledTab } = await import('./tab-navigation.mjs');
  const items = [
    { value: 'overview' },
    { value: 'blocked', disabled: true },
    { value: 'config' }
  ];
  assert.equal(nextEnabledTab(items, 'overview', 'ArrowRight').value, 'config');
  assert.equal(nextEnabledTab(items, 'config', 'ArrowRight').value, 'overview');
  assert.equal(nextEnabledTab(items, 'overview', 'ArrowLeft').value, 'config');
  assert.equal(nextEnabledTab(items, 'config', 'Home').value, 'overview');
  assert.equal(nextEnabledTab(items, 'overview', 'End').value, 'config');
});
test('tab navigation handles missing current values and no selectable entries', async () => {
  const { nextEnabledTab } = await import('./tab-navigation.mjs');
  assert.equal(nextEnabledTab([], 'none', 'End'), null);
  assert.equal(
    nextEnabledTab(
      [{ value: 'blocked', disabled: true }],
      'none',
      'ArrowRight'
    ),
    null
  );
  assert.equal(
    nextEnabledTab([{ value: 'first' }], 'missing', 'ArrowRight').value,
    'first'
  );
});
