const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');
const { fromJS } = require('immutable');

const repoRoot = path.resolve(__dirname, '../../../..');

function loadTranspiledModule(relativePath, mocks = {}) {
  const absolutePath = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = babel.transformSync(source, {
    filename: absolutePath,
    babelrc: false,
    configFile: false,
    presets: [
      [require.resolve('@umijs/deps/compiled/babel/preset-env'), { modules: 'commonjs', targets: { node: 'current' } }],
      require.resolve('@umijs/deps/compiled/babel/preset-typescript')
    ]
  }).code;
  const mod = { exports: {} };
  const customRequire = request => {
    if (Object.prototype.hasOwnProperty.call(mocks, request)) {
      return mocks[request];
    }
    if (request.startsWith('.')) {
      const base = path.resolve(path.dirname(absolutePath), request);
      const candidates = [base, `${base}.ts`, `${base}.js`, path.join(base, 'index.js')];
      const found = candidates.find(f => fs.existsSync(f) && fs.statSync(f).isFile());
      if (found) {
        return loadTranspiledModule(path.relative(__dirname, found), mocks);
      }
    }
    return require(require.resolve(request, { paths: [repoRoot] }));
  };
  new Function('module', 'exports', 'require', compiled)(mod, mod.exports, customRequire);
  return mod.exports;
}

const transform = loadTranspiledModule('./transform.ts');
const polling = loadTranspiledModule('./polling.ts');
const layout = loadTranspiledModule('./layout/nodes-layout.js');
const topologyUtils = loadTranspiledModule('./utils/topology-utils.js');

function makeSnapshot(count, overrides = {}) {
  const json_data = {};
  const json_svg = {};
  for (let i = 0; i < count; i += 1) {
    const id = `svc-${i}`;
    json_data[id] = {
      service_id: id,
      service_alias: `alias-${i}`,
      service_cname: `Component ${i}`,
      cur_status: i % 2 === 0 ? 'running' : 'closed',
      is_internet: i === 0,
      app_id: '10',
      ...(overrides[id] || {})
    };
    json_svg[id] = i + 1 < count ? [`svc-${i + 1}`] : [];
  }
  return { json_data, json_svg };
}

test('incremental diff emits zero updates for identical 500-node snapshots', () => {
  const first = transform.buildScopeNodes(makeSnapshot(500), { mode: 'application' });
  const initial = transform.diffScopeNodes(null, first.nodes);
  assert.equal(initial.delta.add.length, 501); // 500 components + Internet gateway
  assert.equal(initial.delta.update, null);
  assert.equal(initial.delta.remove, null);

  // Second snapshot is a brand new object graph with identical content
  const second = transform.buildScopeNodes(makeSnapshot(500), { mode: 'application' });
  const unchanged = transform.diffScopeNodes(initial.nextById, second.nodes);
  assert.equal(unchanged.delta.add, null);
  assert.equal(unchanged.delta.update, null);
  assert.equal(unchanged.delta.remove, null);
});

test('incremental diff reports exact single-node update and complete non-gateway removal', () => {
  const snap1 = makeSnapshot(5);
  const res1 = transform.buildScopeNodes(snap1, { mode: 'application' });
  const diff1 = transform.diffScopeNodes(null, res1.nodes);

  // Change status of svc-3 only
  const snap2 = makeSnapshot(5, { 'svc-3': { cur_status: 'running' } });
  const res2 = transform.buildScopeNodes(snap2, { mode: 'application' });
  const diff2 = transform.diffScopeNodes(diff1.nextById, res2.nodes);
  assert.equal(diff2.delta.add, null);
  assert.equal(diff2.delta.remove, null);
  assert.deepEqual(diff2.delta.update.map(n => n.id), ['svc-3']);

  // Remove non-gateway-adjacent svc-4 (and its incoming edge from svc-3)
  const snap3 = makeSnapshot(4, { 'svc-3': { cur_status: 'running' } });
  const res3 = transform.buildScopeNodes(snap3, { mode: 'application' });
  const diff3 = transform.diffScopeNodes(diff2.nextById, res3.nodes);
  assert.deepEqual(diff3.delta.remove, ['svc-4']);
  assert.deepEqual(diff3.delta.update.map(n => n.id), ['svc-3']);
});

test('access mode aggregates cross-app components while keeping helm/third_party/operator semantics', () => {
  const snapshot = {
    json_data: {
      'local-1': { service_id: 'local-1', service_alias: 'l1', service_cname: 'Local', cur_status: 'running', app_id: '10', is_internet: true },
      'other-1': { service_id: 'other-1', service_alias: 'o1', service_cname: 'Other A', cur_status: 'running', app_id: '20', app_name: 'Remote App', app_status: 'RUNNING' },
      'other-2': { service_id: 'other-2', service_alias: 'o2', service_cname: 'Other B', cur_status: 'closed', app_id: '20', app_name: 'Remote App', app_status: 'RUNNING' },
      'helm-1': { service_id: 'helm-1', service_alias: 'h1', service_cname: 'Helm Svc', cur_status: 'running', app_id: '30', app_name: 'My Helm', app_type: 'helm' },
      'tp-1': { service_id: 'tp-1', service_alias: 't1', service_cname: 'Third Party', cur_status: 'third_party', app_id: '20' }
    },
    json_svg: { 'local-1': ['other-1', 'helm-1', 'tp-1'] }
  };

  const result = transform.buildScopeNodes(snapshot, { mode: 'access', groupId: '10' });
  const ids = result.nodes.map(n => n.id);
  assert.ok(ids.includes('The Internet'));
  assert.ok(ids.includes('local-1'));
  assert.ok(ids.includes('other-1'));
  assert.ok(!ids.includes('other-2'), 'second node in same remote app should be aggregated');
  assert.equal(result.accessAppInfo.length, 2);
  const helmNode = result.nodes.find(n => n.id === 'helm-1');
  assert.equal(helmNode.cur_status, 'helm');
  assert.equal(helmNode.stackNum, 3);
  assert.equal(helmNode.is_flag, true);
});

test('status change reuses cached dagre coordinates without relayout while preserving new status', () => {
  const cacheStore = {};
  const nodesV1 = fromJS({
    a: { id: 'a', label: 'A', rank: 'running', cur_status: 'running', adjacency: ['b'] },
    b: { id: 'b', label: 'B', rank: 'closed', cur_status: 'closed', adjacency: [] }
  });
  const edgesV1 = topologyUtils.initEdgesFromNodes(nodesV1);
  const res1 = layout.doLayout(nodesV1, edgesV1, { topologyId: 'services', cacheStore });
  assert.equal(cacheStore.services.dagreRuns, 1);
  const ax1 = res1.nodes.getIn(['a', 'x']);
  const ay1 = res1.nodes.getIn(['a', 'y']);
  assert.equal(typeof ax1, 'number');

  // Status-only change on node b: dagreRuns MUST remain 1, coordinates preserved, new status kept
  const nodesV2 = nodesV1.setIn(['b', 'cur_status'], 'running').setIn(['b', 'rank'], 'running');
  const edgesV2 = topologyUtils.initEdgesFromNodes(nodesV2);
  const res2 = layout.doLayout(nodesV2, edgesV2, { topologyId: 'services', cacheStore });
  assert.equal(cacheStore.services.dagreRuns, 1, 'status-only change must not trigger dagre relayout');
  assert.equal(res2.nodes.getIn(['a', 'x']), ax1);
  assert.equal(res2.nodes.getIn(['a', 'y']), ay1);
  assert.equal(res2.nodes.getIn(['b', 'cur_status']), 'running');
  assert.equal(res2.nodes.getIn(['b', 'rank']), 'running');

  // Structural edge change: dagreRuns MUST increment to 2
  const nodesV3 = nodesV2.setIn(['b', 'adjacency'], fromJS(['a']));
  const edgesV3 = topologyUtils.initEdgesFromNodes(nodesV3);
  layout.doLayout(nodesV3, edgesV3, { topologyId: 'services', cacheStore });
  assert.equal(cacheStore.services.dagreRuns, 2, 'edge structure change must trigger dagre relayout');
});

test('per-instance layout cache stores do not interfere across instances', () => {
  const storeA = {};
  const storeB = {};
  const nodes = fromJS({ a: { id: 'a', label: 'A', rank: 'running', adjacency: [] } });
  const edges = topologyUtils.initEdgesFromNodes(nodes);
  layout.doLayout(nodes, edges, { topologyId: 'services', cacheStore: storeA });
  assert.equal(storeA.services.dagreRuns, 1);
  assert.equal(storeB.services, undefined);
});

test('requestTopology invokes error on HTTP failure and stays silent on abort', async () => {
  let rejectAxios;
  let capturedConfig;
  const fakeCancelToken = {
    source() {
      let reason = null;
      return {
        token: { get cancelled() { return reason !== null; } },
        cancel(msg) { reason = { __CANCEL__: true, message: msg }; }
      };
    }
  };
  const fakeAxios = Object.assign(
    config => {
      capturedConfig = config;
      return new Promise((_, reject) => { rejectAxios = reject; });
    },
    { CancelToken: fakeCancelToken, isCancel: err => Boolean(err && err.__CANCEL__) }
  );

  const svc = loadTranspiledModule('../../../services/topology.ts', {
    axios: fakeAxios,
    '../utils/cookie': { get: key => (key === 'token' ? 'tok-123' : '') },
    '../utils/global': { getCurrRegionName: () => 'r1', getCurrTeamName: () => 't1' },
    '../utils/token': { updateRenewedTokenFromResponse: () => {} }
  });

  // 1) HTTP 500 must call options.error, NEVER options.success
  let okCalled = 0;
  let errCalled = 0;
  const req1 = svc.requestTopology({
    url: '/console/teams/t1/regions/r1/topological?group_id=1',
    success: () => { okCalled += 1; },
    error: () => { errCalled += 1; }
  });
  assert.equal(capturedConfig.headers.Authorization, 'GRJWT tok-123');
  assert.equal(capturedConfig.headers.X_REGION_NAME, 'r1');
  assert.equal(capturedConfig.headers.X_TEAM_NAME, 't1');
  rejectAxios({ response: { status: 500 } });
  await req1;
  assert.equal(okCalled, 0);
  assert.equal(errCalled, 1);

  // 2) abort() must invoke neither success nor error
  let abortOk = 0;
  let abortErr = 0;
  const req2 = svc.requestTopology({
    url: '/console/teams/t1/regions/r1/topological?group_id=1',
    success: () => { abortOk += 1; },
    error: () => { abortErr += 1; }
  });
  req2.abort();
  rejectAxios({ __CANCEL__: true, message: 'Topology request cancelled' });
  await req2;
  assert.equal(abortOk, 0);
  assert.equal(abortErr, 0);
});

test('polling schedules 15s when stable, 5s when transitional, and backs off on error', () => {
  let scheduled = [];
  let visible = true;
  let scope = '/api/topo?group_id=1';
  let requests = [];
  const p = polling.createTopologyPolling({
    getScope: () => scope,
    isVisible: () => visible,
    setTimeout: (fn, delay) => {
      const id = scheduled.length + 1;
      scheduled.push({ id, fn, delay, cleared: false });
      return id;
    },
    clearTimeout: id => {
      const item = scheduled.find(x => x.id === id);
      if (item) item.cleared = true;
    },
    request: (url, ok, err) => { requests.push({ url, ok, err }); }
  });

  p.start();
  assert.equal(requests.length, 1);
  requests[0].ok({ json_data: { a: { cur_status: 'running' } } });
  assert.equal(scheduled.at(-1).delay, 15000);

  scheduled.at(-1).fn();
  requests[1].ok({ json_data: { a: { cur_status: 'starting' } } });
  assert.equal(scheduled.at(-1).delay, 5000);

  scheduled.at(-1).fn();
  requests[2].err(new Error('500'));
  assert.equal(scheduled.at(-1).delay, 5000);
  scheduled.at(-1).fn();
  requests[3].err(new Error('500'));
  assert.equal(scheduled.at(-1).delay, 10000);

  p.stop();
});
