const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const parser = require('@babel/parser');
const options = { sourceType: 'module', plugins: ['jsx', 'decorators-legacy', 'classProperties'] };
const source = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const component = parser.parse(source, options).program.body.find(n => n.type === 'ExportDefaultDeclaration').declaration;
const names = ['componentDidMount', 'fetchAppVersionOverview', 'fetchSnapshotVersions', 'getAppId',
  'openSnapshotDetail', 'closeSnapshotDetail', 'getTemplateComponentNames', 'getCurrentBaselineSnapshot', 'getPersonalTimeline'];
const methods = component.body.body.filter(n => n.key && names.includes(n.key.name));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject }; };
const page = (n = 1) => ({ bean: { total: 30, page: n, page_size: 10 },
  list: Array.from({ length: 10 }, (_, i) => ({ version_id: 30 - (n - 1) * 10 - i,
    version: `${30 - (n - 1) * 10 - i}`, component_names: ['Web'] })) });
function harness(overrides = {}) {
  const calls = { lists: [], details: [] };
  const api = {
    getAppVersionOverview: async () => ({ bean: { snapshot_count: 30, current_version_id: 30 } }),
    getAppVersionSnapshots: async body => { calls.lists.push(body); return page(body.page); },
    getAppVersionSnapshotDetail: async body => { calls.details.push(body); return { bean: { version_id: body.version_id,
      template: { apps: [{ service_cname: 'Web' }] } } }; }, ...overrides
  };
  const Target = vm.runInNewContext(`class Target {${methods.map(n => source.slice(n.start, n.end)).join('\n')}};Target`, api);
  const target = new Target();
  target.props = { match: { params: { teamName: 'team', regionName: 'region', appID: '11' } } };
  target.state = { overview: {}, appDetail: {}, snapshotVersions: [], snapshotPage: 1, snapshotPageSize: 10,
    snapshotTotal: 0, snapshotVersionsLoading: false };
  target.setState = update => Object.assign(target.state, update);
  target.snapshotListTicket = target.snapshotOverviewTicket = target.snapshotDetailTicket = 0;
  target.getPublishRecordsScopeKey = () => 'current-scope';
  target.fetchAppDetail = target.fetchApps = target.syncRoutePanel = () => {};
  return { target, calls };
}
test('mount loads one page, never loads details and reuses the same pending page request', async () => {
  const { target, calls } = harness();
  target.componentDidMount();
  const pending = target.fetchSnapshotVersions();
  assert.equal(pending, target.fetchSnapshotVersions());
  await pending;
  assert.equal(calls.lists.length, 1); assert.equal(calls.details.length, 0);
  assert.equal(calls.lists[0].page_size, 10); assert.equal(target.state.snapshotVersions.length, 10);
  assert.equal(target.state.snapshotVersions[0].includedComponentNames[0], 'Web');
});
test('out-of-order page responses cannot replace the current page; a failed refresh retains saved records', async () => {
  const first = deferred(), second = deferred();
  const { target } = harness({ getAppVersionSnapshots: body => body.page === 2 ? first.promise : second.promise });
  const old = target.fetchSnapshotVersions(2), current = target.fetchSnapshotVersions(3);
  second.resolve(page(3)); await current;
  first.resolve(page(2)); await old;
  assert.equal(target.state.snapshotPage, 3); assert.equal(target.state.snapshotVersions[0].version_id, 10);
  const existing = target.state.snapshotVersions;
  const fail = harness({ getAppVersionSnapshots: async () => { throw Error('network lost'); } }).target;
  fail.state.snapshotVersions = existing; await fail.fetchSnapshotVersions();
  assert.equal(fail.state.snapshotVersions, existing); assert.equal(fail.state.snapshotVersionsFailed, true);
  assert.equal(fail.state.snapshotVersionsLoading, false);
});
test('details load only when opened, and closing invalidates the late response', async () => {
  const pending = deferred();
  const { target, calls } = harness({ getAppVersionSnapshotDetail: async body => { calls.details.push(body); return pending.promise; } });
  await target.fetchSnapshotVersions();
  const loading = target.openSnapshotDetail(target.state.snapshotVersions[0]);
  assert.equal(calls.details.length, 1); assert.equal(target.state.detailLoading, true);
  target.closeSnapshotDetail(); pending.resolve({ bean: { template: { apps: [] } } }); await loading;
  assert.equal(target.state.detailVisible, false); assert.equal(target.state.detailRecord, null);
  assert.equal(calls.details[0].shouldApply(), false);
});
test('a baseline on another page never marks the first visible history entry as current', () => {
  const { target } = harness();
  target.state.snapshotPage = 2;
  target.state.overview = { current_version_id: 29, current_version: '29', latest_snapshot_version_id: 30 };
  target.state.snapshotVersions = page(2).list;
  assert.equal(target.getCurrentBaselineSnapshot().version_id, 29);
  const entries = target.getPersonalTimeline();
  assert.equal(entries.some(item => item.isCurrent || item.isLatestCreated), false);
});

test('snapshot read transport errors reject locally without a generic server error notice', async () => {
  const fixture = path.resolve(__dirname, '../../utils/requestScope.node.test.js');
  const text = fs.readFileSync(fixture, 'utf8'), moduleValue = { exports: {} };
  vm.runInNewContext(text.slice(0, text.indexOf("\ntest('")) + '\nmodule.exports={client};', {
    module: moduleValue, exports: moduleValue.exports, require: createRequire(fixture),
    __dirname: path.dirname(fixture), __filename: fixture
  });
  const { client } = moduleValue.exports;
  const apiSource = fs.readFileSync(path.resolve(__dirname, '../../services/api.js'), 'utf8');
  const functions = parser.parse(apiSource, options).program.body.map(n => n.declaration).filter(n =>
    n && n.type === 'FunctionDeclaration' && ['getAppVersionSnapshots', 'getAppVersionSnapshotDetail', 'getAppVersionOverview'].includes(n.id.name));
  for (const fn of functions) {
    const c = client(() => Promise.reject(Error('network lost')));
    const api = vm.runInNewContext(`(${apiSource.slice(fn.start, fn.end)})`, { request: c.request, apiconfig: { baseUrl: '' } });
    await assert.rejects(api({ team_name: 'team', group_id: 11, version_id: 30 }), /network lost/);
    assert.equal(c.events.notices.length, 0);
  }
});
