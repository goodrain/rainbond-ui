const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const babel = require('@umijs/deps/compiled/babel/core');
const React = require('react');
const protocol = require('../../utils/upgradeProtocol');
const regions = require('./onlineUpgradeRegions');

// Exercise production page methods. Browser storage, timer scheduling and final
// replies are fixtures; protocol validation is the actual shared implementation.
const source = babel.transformSync(fs.readFileSync(path.join(__dirname, 'onlineUpgrade.js'), 'utf8'), {
  filename: path.join(__dirname, 'onlineUpgrade.js'), babelrc: false, configFile: false,
  presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
    require('@umijs/deps/compiled/babel/preset-react').default],
  plugins: [[require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
    [require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]]
}).code;
const clone = value => JSON.parse(JSON.stringify(value));
const plain = value => clone(value);
const names = ['one', 'two'];
const targets = { 'rbd-api': 'registry.invalid/api:v6.13.0', 'rbd-worker': 'registry.invalid/worker:v6.13.0',
  'rbd-chaos': 'registry.invalid/chaos:v6.13.0', 'rbd-app-ui': 'registry.invalid/ui:v6.13.0' };
const rows = (map, status) => Object.entries(map).map(([name, target_image]) => ({ name, target_image, status,
  progress: status === 'Completed' ? 100 : 50, generation: 3, observed_generation: 3,
  pod_images: [{ pod_name: `${name}-pod`, container_name: name, image: target_image, runtime_image: target_image,
    image_id: 'containerd://sha256:ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', ready: true }] }));
function plan(original = targets) {
  const external = { ...original }; delete external['rbd-app-ui'];
  return { plan_version: 1, expected_regions: [...names], regions: names.map((region_name, index) => ({
    region_name, namespace: `rbd-${region_name}`, targets: { ...(index ? external : original) },
    omitted_components: index && original['rbd-app-ui'] ? [{ name: 'rbd-app-ui', reason: 'not_managed_in_region' }] : []
  })) };
}
function receipt(value = plan(), mutate = () => {}) {
  const data = { ...clone(value), success: true, regions: value.regions.map(region => ({ ...clone(region),
    phase: 'submit', success: true, components: rows(region.targets, 'Accepted'), error: '' })) };
  mutate(data);
  const envelope = { code: data.success ? 200 : 502, msg: 'fixture', data };
  // Equivalent to real request.js handleData: res === response.data.data, then
  // res.response_data = response.data. This cycle previously broke persistence.
  data.response_data = envelope; data._code = envelope.code; data.status_code = envelope.code;
  return data;
}
function status(regionPlan, state = 'Completed', mutate = () => {}) {
  const omitted = regionPlan.omitted_components.length > 0;
  const data = { list: rows(regionPlan.targets, state), target_planning: { protocol_version: 1,
    namespace: regionPlan.namespace, components: Object.keys(targets).map(name => ({ name,
      cr_present: name !== 'rbd-app-ui' || !omitted, workload_present: name !== 'rbd-app-ui' || !omitted,
      ready: name !== 'rbd-app-ui' || !omitted })) } };
  mutate(data);
  return { _code: 200, response_data: { code: 200, data } };
}
function pageFixture(options = {}) {
  const values = options.values || new Map(), calls = [], timers = [], module = { exports: {} };
  const fakeRequire = name => {
    if (name === 'react') return React;
    if (name === 'antd') return {
      Alert: 'alert', Button: 'button', Icon: 'i', Card: 'section', Progress: 'progress',
      Table: 'table', Tag: 'span', Spin: 'span', Modal: 'dialog', ...options.antd
    };
    if (name === 'dva') return { connect: () => Component => Component };
    if (name === 'react-markdown') return () => null;
    if (name === '@/utils/intl') return { formatMessage: options.formatMessage || (({ id }) => id) };
    if (name === '../../utils/global') return { getCurrEnterpriseId: () => 'fixture-enterprise' };
    if (name === '../../utils/upgradeProtocol') return protocol;
    if (name === './onlineUpgradeRegions') return regions;
    if (name === './onlineUpgradeChecks') return require(name);
    if (name.endsWith('.less')) return {};
    throw new Error(`Unexpected page dependency: ${name}`);
  };
  const window = {
    localStorage: {
      getItem: key => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key)
    }
  };
  vm.runInNewContext(source, { module, exports: module.exports, require: fakeRequire, window,
    setTimeout: callback => { timers.push(callback); return timers.length; }, clearTimeout: () => {} });
  const clusters = options.clusters || names.map(region_name => ({ region_name }));
  const page = new module.exports.default({
    cluster_info: clusters,
    rainbondInfo: options.rainbondInfo,
    dispatch: action => {
      if (action.type === 'global/fetchRainbondInfo') {
        calls.push({ operation: 'rainbondInfo' });
        if (action.callback) action.callback(options.refreshedRainbondInfo || options.rainbondInfo || {});
        return;
      }
      calls.push({ operation: 'clusters', enterprise: action.payload.enterprise_id });
      if (options.clustersError && options.clustersError()) {
        action.handleError(new Error('clusters unavailable'));
        return;
      }
      action.callback({ list: options.freshClusters || clusters });
    }
  });
  page.setState = (patch, callback) => { page.state = { ...page.state, ...patch }; if (callback) callback(); };
  page.request = async payload => {
    calls.push(payload);
    if (payload.operation === 'versions') return options.versionsReply ? options.versionsReply(payload) : { response_data: [] };
    if (payload.operation === 'images') return options.imagesReply ? options.imagesReply(payload) : { response_data: options.images || targets };
    return options.reply ? options.reply(payload) : Promise.reject(new Error('fixture disconnected'));
  };
  return { page, calls, timers, values };
}
const settle = async () => { for (let index = 0; index < 4; index += 1) await new Promise(resolve => setImmediate(resolve)); };
async function submitted(options = {}) {
  const fixture = pageFixture({ reply: payload => payload.operation === 'start' ? receipt() : status(payload.regionPlan, 'Upgrading'), ...options });
  await fixture.page.start('v6.13.0'); await settle(); return fixture;
}
function legacyRecord() {
  return { version: 'v6.13.0', targets: { ...targets }, expectedRegionNames: [...names], phase: 'completed', submissionFailed: false,
    regions: names.map(region_name => ({ region_name, targets: { ...targets }, success: true, error: '',
      components: rows(targets, 'Completed'), snapshot: { success: true, completed: true } })) };
}

test('cyclic real-handleData receipt persists canonical A4/B3 and reload polls exact maps without POST', async () => {
  const cyclic = receipt(); assert.equal(cyclic.response_data.data.response_data, cyclic.response_data);
  const first = await submitted({ reply: payload => payload.operation === 'start' ? cyclic : status(payload.regionPlan, 'Upgrading') });
  const cached = JSON.parse(first.values.get(first.page.storageKey()));
  assert.equal(cached.plan.plan_version, 1); assert.equal(cached.plan.regions[0].targets['rbd-app-ui'], targets['rbd-app-ui']);
  assert.equal(cached.plan.regions[1].targets['rbd-app-ui'], undefined);
  assert.deepEqual(cached.targets, targets); assert.equal(cached.phase, undefined); assert.equal(cached.snapshot, undefined);
  assert.equal(cached.submissionReceipt.response_data.data.response_data, undefined);
  assert.deepEqual(plain(first.calls.find(call => call.operation === 'start').expectedRegionNames), names);
  const resumed = pageFixture({ values: first.values, reply: payload => status(payload.regionPlan) });
  await resumed.page.restore(); await settle();
  assert.equal(resumed.page.state.rollout.phase, 'completed');
  assert.equal(resumed.calls.filter(call => call.operation === 'start').length, 0);
  const polls = resumed.calls.filter(call => call.operation === 'status');
  assert.deepEqual(polls.map(call => Object.keys(call.targets).length), [4, 3]);
  assert(polls.every(call => call.regionPlan.namespace === `rbd-${call.region}`));
  assert.equal(resumed.page.state.rollout.regions[1].components.some(component => component.name === 'rbd-app-ui'), false);
  assert.equal(resumed.page.state.rollout.regions[1].omitted_components[0].reason, 'not_managed_in_region');
});

for (const mutation of [
  saved => { saved.plan.regions[1].targets = {}; }, saved => { saved.plan.regions[1].targets = null; },
  ...['rbd-api', 'rbd-worker', 'rbd-chaos'].map(name => saved => { delete saved.plan.regions[1].targets[name]; }),
  saved => { saved.plan.regions[1].targets['rbd-api'] = 'registry.invalid/api:other'; },
  saved => { saved.plan.regions[1].targets['rbd-mq'] = 'registry.invalid/mq:v6.13.0'; },
  saved => { saved.plan.regions[1].omitted_components = []; },
  saved => { saved.plan.regions[1].omitted_components[0].reason = 'missing'; },
  saved => { saved.plan.regions[1].omitted_components.push({ name: 'rbd-worker', reason: 'not_managed_in_region' }); },
  saved => { saved.plan.regions.pop(); }, saved => { saved.plan.regions[1] = clone(saved.plan.regions[0]); },
  saved => { saved.plan.regions.push({ ...clone(saved.plan.regions[0]), region_name: 'other' }); },
  saved => { saved.expectedRegionNames.pop(); saved.plan.expected_regions.pop(); saved.plan.regions.pop(); },
  saved => { saved.targets['rbd-api'] = 'registry.invalid/api:other'; },
  saved => { saved.plan.regions[1].namespace = 'other'; }
]) {
  test(`restore rejects tampering before a status poll: ${mutation.toString()}`, async () => {
    const first = await submitted(); const saved = JSON.parse(first.values.get(first.page.storageKey())); mutation(saved);
    first.values.set(first.page.storageKey(), JSON.stringify(saved));
    const resumed = pageFixture({ values: first.values, reply: payload => status(payload.regionPlan) });
    await resumed.page.restore(); await settle();
    assert.equal(resumed.page.state.rollout.phase, 'unconfirmed');
    assert.equal(resumed.calls.filter(call => call.operation === 'status' || call.operation === 'start').length, 0);
  });
}

test('coherently forged namespace cannot restore cached completion without fresh namespace proof', async () => {
  const first = await submitted(); const saved = JSON.parse(first.values.get(first.page.storageKey()));
  saved.phase = 'completed'; saved.plan.regions[1].namespace = 'other'; saved.submissionReceipt.response_data.data.regions[1].namespace = 'other';
  first.values.set(first.page.storageKey(), JSON.stringify(saved));
  const resumed = pageFixture({ values: first.values, reply: payload => status(payload.regionPlan, 'Completed', data => { data.target_planning.namespace = `rbd-${payload.region}`; }) });
  await resumed.page.restore(); await settle();
  assert.equal(resumed.page.state.rollout.phase, 'pending');
  assert.equal(resumed.page.state.rollout.regions[1].snapshot.completed, false);
});

test('failed poll clears prior Completed for that region while retaining only fresh evidence', async () => {
  const first = await submitted();
  first.page.state.rollout.regions.forEach(region => { region.components = rows(region.targets, 'Completed'); region.snapshot = { success: true, completed: true }; });
  first.page.request = async payload => { if (payload.region === 'one') throw new Error('offline'); return status(payload.regionPlan, 'Upgrading'); };
  await first.page.poll();
  assert.equal(first.page.state.rollout.phase, 'pending');
  assert.equal(first.page.state.rollout.regions[0].components.length, 0);
  assert.equal(first.page.state.rollout.regions[0].snapshot.completed, false);
});

test('actual 502 keeps submitted facts and failure details without polling or completion', async () => {
  const fixture = await submitted({ reply: payload => {
    assert.equal(payload.operation, 'start');
    return receipt(plan(), data => { data.success = false; data.regions[1].success = false; data.regions[1].components[0].status = 'Failed'; data.regions[1].components[0].message = 'denied'; });
  } });
  assert.equal(fixture.page.state.rollout.phase, 'failed');
  assert.equal(fixture.calls.filter(call => call.operation === 'status').length, 0);
  assert.equal(fixture.page.state.rollout.regions[1].components[0].message, 'denied');
});

for (const failure of ['reject', 'unknown', 'preview']) {
  test(`unconfirmed ${failure} never promotes preview to a submitted plan or resubmits`, async () => {
    const fixture = await submitted({ reply: () => {
      if (failure === 'reject') throw new Error('POST response lost');
      if (failure === 'unknown') return { __onlineUpgradeRequestFailure: true, response_data: {} };
      const result = receipt(); result.failure_phase = 'preview'; result.upgrade_request_phase = 'preview'; return result;
    } });
    assert.equal(fixture.page.state.rollout.phase, 'unconfirmed'); assert.equal(fixture.page.state.rollout.unverified, true);
    assert.equal(fixture.page.state.rollout.plan == null, true);
    assert.equal(fixture.calls.filter(call => call.operation === 'status').length, 0);
    const saved = JSON.parse(fixture.values.get(fixture.page.storageKey()));
    assert.equal(saved.plan, null);
    if (failure === 'preview') assert.equal(saved.submissionReceipt.failure_phase, 'preview');
    const resumed = pageFixture({ values: fixture.values }); await resumed.page.restore(); await settle();
    assert.equal(resumed.page.state.rollout.phase, 'unconfirmed');
    assert.equal(resumed.calls.filter(call => call.operation === 'status' || call.operation === 'start').length, 0);
  });
}

test('the real frozen legacy shape polls the complete global map and never trusts cached Completed', async () => {
  const fixture = pageFixture(); fixture.values.set(fixture.page.storageKey(), JSON.stringify(legacyRecord()));
  await fixture.page.restore(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'pending'); assert.equal(fixture.page.state.rollout.legacy, true);
  assert.equal(fixture.calls.filter(call => call.operation === 'status').length, 2);
  assert(fixture.calls.filter(call => call.operation === 'status').every(call => Object.keys(call.targets).length === 4 && call.regionPlan === undefined));
  assert(fixture.page.state.rollout.regions.every(region => !region.snapshot.completed && region.components.length === 0 && !region.omitted_components.length));
});

for (const mutation of [saved => { delete saved.regions[1].targets['rbd-app-ui']; }, saved => { delete saved.regions[1].success; },
  saved => { saved.submissionFailed = true; }, saved => { saved.regions[1].components = []; delete saved.regions[1].success; }]) {
  test(`unproved legacy record remains unconfirmed: ${mutation.toString()}`, async () => {
    const fixture = pageFixture(), saved = legacyRecord(); mutation(saved); fixture.values.set(fixture.page.storageKey(), JSON.stringify(saved));
    await fixture.page.restore(); await settle();
    assert.equal(fixture.page.state.rollout.phase, 'unconfirmed');
    assert.equal(fixture.calls.filter(call => call.operation === 'status' || call.operation === 'start').length, 0);
  });
}


test('a legitimate nonempty original subset remains a subset through submission, storage and polling', async () => {
  const original = { 'rbd-worker': targets['rbd-worker'], 'rbd-app-ui': targets['rbd-app-ui'] };
  let phaseState = 'Upgrading';
  const fixture = await submitted({ images: original, reply: payload => payload.operation === 'start'
    ? receipt(plan(original)) : status(payload.regionPlan, phaseState) });
  assert.equal(fixture.page.state.rollout.phase, 'pending');
  assert.deepEqual(JSON.parse(fixture.values.get(fixture.page.storageKey())).targets, original);
  phaseState = 'Completed';
  await fixture.page.poll(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'completed');
  const polls = fixture.calls.filter(call => call.operation === 'status');
  assert.deepEqual(polls.slice(-2).map(call => Object.keys(call.targets).length), [2, 1]);
  assert(polls.every(call => call.targets['rbd-api'] === undefined && call.targets['rbd-chaos'] === undefined));
  assert.equal(fixture.values.get(fixture.page.storageKey()), undefined);
  assert.equal(fixture.calls.filter(call => call.operation === 'rainbondInfo').length, 1);
});

test('verified completion clears localStorage and refreshes platform version; post-upgrade reload returns directly to current version view', async () => {
  const first = await submitted();
  assert.notEqual(first.values.get(first.page.storageKey()), undefined);

  const resumed = pageFixture({
    values: first.values,
    rainbondInfo: { version: { value: 'v6.13.0-release-abc1234-2026-12-29-14' } },
    versionsReply: () => ({ response_data: ['v6.13.0-release'] }),
    reply: payload => status(payload.regionPlan, 'Completed')
  });
  await resumed.page.restore(); await settle();
  assert.equal(resumed.calls.filter(call => call.operation === 'status').length, 2);
  assert.equal(resumed.values.get(resumed.page.storageKey()), undefined);
  assert.equal(resumed.page.state.rollout, null);
  assert.equal(resumed.page.state.completedBannerVersion, 'v6.13.0');
  assert.equal(resumed.page.state.feedStatus, 'up_to_date');
  assert.equal(resumed.calls.filter(call => call.operation === 'rainbondInfo').length, 1);
});

test('restore auto-retries on transient Console restart errors for proved records, then resumes live polling', async () => {
  const first = await submitted();
  let offline = true;
  const resumed = pageFixture({
    values: first.values,
    imagesReply: () => {
      if (offline) return Promise.reject(new Error('502 Bad Gateway'));
      return { response_data: targets };
    },
    reply: payload => status(payload.regionPlan, 'Upgrading')
  });
  await resumed.page.restore(); await settle();
  assert.equal(resumed.page.state.restoring, true);
  assert.equal(resumed.page.state.reconnecting, true);
  assert.equal(resumed.page.state.rollout.phase, 'pending');
  assert.equal(resumed.timers.length, 1);
  assert.equal(resumed.calls.filter(call => call.operation === 'status').length, 0);

  offline = false;
  await resumed.timers[0](); await settle();
  assert.equal(resumed.page.state.restoring, false);
  assert.equal(resumed.page.state.reconnecting, false);
  assert.equal(resumed.page.state.rollout.phase, 'pending');
  assert.equal(resumed.calls.filter(call => call.operation === 'status').length, 2);
});

test('loadVersions distinguishes up_to_date from unavailable feed', async () => {
  const upToDate = pageFixture({
    rainbondInfo: { version: { value: 'v6.13.1-release-4313116-2026-12-15-05' } },
    versionsReply: () => ({ response_data: ['v6.13.1-release', 'v6.13.0-release'] })
  });
  await upToDate.page.loadVersions(); await settle();
  assert.equal(upToDate.page.state.feedStatus, 'up_to_date');
  assert.deepEqual(upToDate.page.state.versions, []);

  const offline = pageFixture({
    rainbondInfo: { version: { value: 'v6.13.1-release-4313116-2026-12-15-05' } },
    versionsReply: () => ({ response_data: [] })
  });
  await offline.page.loadVersions(); await settle();
  assert.equal(offline.page.state.feedStatus, 'unavailable');
  assert.deepEqual(offline.page.state.versions, []);
});

test('failed rollout retains localStorage record across reload so admin never misses failures', async () => {
  const first = await submitted({
    reply: payload => payload.operation === 'start' ? receipt() : status(payload.regionPlan, 'Failed')
  });
  assert.equal(first.page.state.rollout.phase, 'failed');
  assert.notEqual(first.values.get(first.page.storageKey()), undefined);
});

test('every original extra role must be preserved instead of silently dropping it from regional targets', async () => {
  const original = { ...targets, 'rbd-mq': 'registry.invalid/mq:retained' };
  const received = plan(original); delete received.regions[1].targets['rbd-mq'];
  const fixture = await submitted({ images: original, reply: () => receipt(received) });
  assert.equal(fixture.page.state.rollout.phase, 'unconfirmed');
  assert.equal(fixture.calls.filter(call => call.operation === 'status').length, 0);
  assert.deepEqual(plain(fixture.page.state.rollout.targets), original);
});

test('navigating away while start POST is in flight still persists receipt and resumes polling on re-entry', async () => {
  let resolveStart;
  const startPromise = new Promise(resolve => { resolveStart = resolve; });
  const first = pageFixture({
    reply: payload => payload.operation === 'start' ? startPromise : status(payload.regionPlan, 'Upgrading')
  });
  const pendingStart = first.page.start('v6.13.0');
  await settle();
  // User immediately navigates away before POST response returns.
  first.page.componentWillUnmount();
  // POST resolves with valid receipt after unmount.
  resolveStart(receipt());
  await pendingStart;
  await settle();

  // Re-entering page must recover full proved receipt and poll cluster progress (NOT unconfirmed).
  const resumed = pageFixture({
    values: first.values,
    reply: payload => status(payload.regionPlan, 'Upgrading')
  });
  await resumed.page.restore(); await settle();
  assert.equal(resumed.page.state.rollout.phase, 'pending');
  assert.equal(resumed.calls.filter(call => call.operation === 'status').length, 2);
});

test('restore recovers active server-side upgrade record on a fresh browser without localStorage', async () => {
  const savedReceipt = regions.projectUpgradeReceipt(receipt());
  const serverRecord = {
    record_id: 'rec-server-1',
    version: 'v6.13.0',
    status: 'upgrading',
    plan_version: 1,
    expected_regions: [...names],
    original_targets: clone(targets),
    plan: plan(),
    submission_receipt: savedReceipt
  };
  const freshBrowser = pageFixture({
    reply: payload => {
      if (payload.operation === 'record') return { _code: 200, response_data: { code: 200, data: { record: serverRecord } } };
      return status(payload.regionPlan, 'Upgrading');
    }
  });
  await freshBrowser.page.restore(); await settle();
  assert.equal(freshBrowser.calls.filter(call => call.operation === 'record').length, 1);
  assert.equal(freshBrowser.calls.filter(call => call.operation === 'start').length, 0);
  assert.equal(freshBrowser.calls.filter(call => call.operation === 'status').length, 2);
  assert.equal(freshBrowser.page.state.rollout.phase, 'pending');
  assert.equal(freshBrowser.page.state.rollout.recordId, 'rec-server-1');
});

test('restore keeps polling proved receipt even when external version feed returns empty images', async () => {
  const first = await submitted();
  const resumed = pageFixture({
    values: first.values,
    imagesReply: () => ({ response_data: {} }),
    reply: payload => status(payload.regionPlan, 'Upgrading')
  });
  await resumed.page.restore(); await settle();
  assert.equal(resumed.page.state.rollout.phase, 'pending');
  assert.equal(resumed.page.state.restoreError, '');
  assert.equal(resumed.calls.filter(call => call.operation === 'status').length, 2);
});

test('manual status verification promotes partial submission failure to completed when all clusters verify Completed', async () => {
  const fixture = await submitted({
    reply: payload => {
      if (payload.operation === 'start') {
        return receipt(plan(), data => {
          data.success = false;
          data.regions[1].success = false;
          data.regions[1].components[0].status = 'Failed';
          data.regions[1].components[0].message = 'transient patch error';
        });
      }
      return status(payload.regionPlan, 'Completed');
    }
  });
  assert.equal(fixture.page.state.rollout.phase, 'failed');
  assert.equal(fixture.page.state.rollout.submissionFailed, true);

  // Admin manually refreshes status and both clusters return verified Completed evidence.
  await fixture.page.poll(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'completed');
  assert.equal(fixture.page.state.rollout.hadSubmissionError, true);
  assert.equal(fixture.values.get(fixture.page.storageKey()), undefined);
  assert.equal(fixture.calls.filter(call => call.operation === 'rainbondInfo').length, 1);
});

test('projectUpgradeReceipt preserves previous_targets and component previous_image on partial failure', () => {
  const partial = receipt(plan(), data => {
    data.success = false;
    data.regions[0].previous_targets = { 'rbd-api': 'registry.invalid/api:v6.12.0' };
    data.regions[0].components[0].previous_image = 'registry.invalid/api:v6.12.0';
    data.regions[1].success = false;
    data.regions[1].previous_targets = { 'rbd-api': 'registry.invalid/api:v6.12.0' };
    data.regions[1].components[0].previous_image = 'registry.invalid/api:v6.12.0';
    data.regions[1].components[0].status = 'Failed';
  });
  const projected = regions.projectUpgradeReceipt(partial);
  assert.equal(projected.response_data.data.regions[0].previous_targets['rbd-api'], 'registry.invalid/api:v6.12.0');
  assert.equal(projected.response_data.data.regions[0].components[0].previous_image, 'registry.invalid/api:v6.12.0');
  assert.equal(projected.response_data.data.regions[1].previous_targets['rbd-api'], 'registry.invalid/api:v6.12.0');
  assert.equal(projected.response_data.data.regions[1].components[0].previous_image, 'registry.invalid/api:v6.12.0');
});

function collectText(node) {
  if (node == null || typeof node === 'boolean') return [];
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (typeof node === 'object') {
    const out = [];
    if (node.props) {
      if (typeof node.props.message === 'string') out.push(node.props.message);
      if (typeof node.props.title === 'string') out.push(node.props.title);
      if (node.props.title && typeof node.props.title === 'object') out.push(...collectText(node.props.title));
      out.push(...collectText(node.props.children));
    }
    return out;
  }
  return [];
}

function renderFixtureWithStubComponents(fixture) {
  // Stub antd components inside a localized fixture to inspect actual rendered element tree.
  const zhText = fs.readFileSync(path.join(__dirname, '../../locales/zh-CN/onlineUpgrade.js'), 'utf8');
  return { zhText, tree: fixture.page.render() };
}

test('Chinese confirmation copy never tells normal users to manually backup or run server commands', () => {
  const zhText = fs.readFileSync(path.join(__dirname, '../../locales/zh-CN/onlineUpgrade.js'), 'utf8');
  assert.equal(zhText.includes('请先完成备份'), false);
  assert.equal(zhText.includes('kubectl'), false);
  assert.equal(zhText.includes('自动执行升级前检查'), true);
});

test('runPreflightPreview surfaces blocked, partial-unknown, and ready states before upgrade', async () => {
  const blocked = pageFixture({
    reply: payload => {
      if (payload.operation === 'plan') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            msg_show: '集群 two 磁盘不足',
            data: {
              success: false,
              regions: [
                { region_name: 'one', success: true, preflight: { ready: true, status: 'pass', checks: [] } },
                { region_name: 'two', success: false, error: 'DiskPressure', preflight: { ready: false, status: 'fail', checks: [] } }
              ]
            }
          }
        };
      }
      return {};
    }
  });
  await blocked.page.runPreflightPreview('v6.13.2'); await settle();
  assert.equal(blocked.page.state.preflightPreview.status, 'blocked');
  assert.equal(blocked.page.state.preflightPreview.canUpgrade, false);

  const legacyUnknown = pageFixture({
    reply: payload => {
      if (payload.operation === 'plan') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              success: true,
              regions: [
                { region_name: 'one', success: true, preflight_status: 'legacy_core_no_preflight', preflight: { ready: true, status: 'unknown', checks: [] } },
                { region_name: 'two', success: true, preflight: { ready: true, status: 'pass', checks: [] } }
              ]
            }
          }
        };
      }
      return {};
    }
  });
  await legacyUnknown.page.runPreflightPreview('v6.13.2'); await settle();
  assert.equal(legacyUnknown.page.state.preflightPreview.status, 'unknown');
  assert.equal(legacyUnknown.page.state.preflightPreview.canUpgrade, true);
});

test('the upgrade page and confirmation both surface a risk without exposing raw check output', () => {
  let dialog;
  const { page } = pageFixture({ antd: {
    Modal: { confirm: options => { dialog = options; } }, Button: 'button', Icon: 'i'
  } });
  const version = '6.13.3';
  const checks = [
    { name: 'operator_capability', status: 'unknown', code: 'LEGACY_OPERATOR_LIMITED_PROTECTION', message: 'long internal message' },
    { name: 'target_images', status: 'unknown', code: 'IMAGE_PULL_NOT_PREPULLED' }
  ];
  const preview = { version, canUpgrade: true, regions: [{ region_name: 'one', success: true, preflight: { status: 'unknown', checks } }] };
  page.setState({ loading: false, versions: [version], version, preflightPreview: preview });
  const text = () => collectText(page.renderVersionView('6.13.2')).join(' ');
  assert.match(text(), /onlineUpgrade.limitedProtection/);
  assert.doesNotMatch(text(), /long internal message|onlineUpgrade.preflightPassed/);
  page.setState({ showVersionChecks: true });
  assert.match(text(), /long internal message/);
  page.confirm();
  assert.match(collectText(dialog.content).join(' '), /onlineUpgrade.protectionUnverified/);
  let submitted = false;
  page.start = () => { submitted = true; };
  page.setState({ preflightPreview: { ...preview, canUpgrade: false } });
  dialog.onOk();
  assert.equal(submitted, false);
});

test('release notes and upgrade scope remain readable without opening diagnostic output', () => {
  const { page } = pageFixture();
  const version = '6.13.3';
  const preview = {
    version, canUpgrade: true, regions: [{
      region_name: 'one', targets, success: true,
      preflight: { status: 'pass', checks: [{ name: 'node_health', status: 'pass', message: 'internal check' }] }
    }]
  };
  page.setState({ loading: false, versions: [version], version, detail: { body: 'Changes' }, preflightPreview: preview });
  const view = () => page.renderVersionView('6.13.2');
  const notes = () => findElements(view(), el => el.props?.source === 'Changes');
  const toggle = label => findElements(view(), el => el.type === 'button' &&
    collectText(el).includes('onlineUpgrade.' + label))[0].props.onClick();
  const text = () => collectText(view()).join(' ');
  assert.equal(notes().length, 1);
  assert.match(text(), /one onlineUpgrade.componentCount/);
  assert.doesNotMatch(text(), /internal check|rbd-api/);
  toggle('checkDetails');
  assert.match(text(), /internal check/);
  assert.equal(notes().length, 1);
  toggle('releaseChanges');
  assert.equal(notes().length, 0);
  assert.match(text(), /internal check/);
  toggle('checkDetails');
  assert.doesNotMatch(text(), /internal check/);
});

test('release notes are version-specific and can be read without rechecking or submitting an upgrade', async () => {
  const version = 'v6.13.1-release';
  const note = '## 更新内容\n- 控制台访问验证';
  const fixture = pageFixture({ reply: ({version: tag}) => ({ response_data: { tag_name: tag, body: note } }) });
  const { page, calls, values } = fixture;
  page.setState({ version: 'v6.14.0-release', detail: { version: 'v6.14.0-release', body: 'different' },
    loading: false, feedStatus: 'up_to_date' });
  assert.match(collectText(page.renderVersionView(version)).join(' '), /onlineUpgrade.showNotes/);
  await page.openNotes(version);
  assert.equal(page.state.notesDialog.body, note);
  assert.equal(page.state.version, 'v6.14.0-release');
  assert.deepEqual(calls.map(item => item.operation), ['details']);
  const offline = pageFixture({ values });
  await offline.page.openNotes(version);
  assert.equal(offline.page.state.notesDialog.body, note);
  assert.equal(offline.page.state.notesDialog.cached, true);
  await offline.page.openNotes('v6.12.0-release');
  assert.equal(offline.page.state.notesDialog.body, '');
  assert.equal(offline.page.state.preflightPreview, null);
});

test('release notes button remains available on non-semver development versions', async () => {
  const devVersion = 'dev-main-20270101-abc1234';
  const fixture = pageFixture({ reply: () => ({ response_data: {} }) });
  const { page } = fixture;
  page.setState({ loading: false, versions: [], version: '', feedStatus: 'up_to_date' });
  assert.match(collectText(page.renderVersionView(devVersion)).join(' '), /onlineUpgrade.showNotes/);
  await page.openNotes(devVersion);
  assert.equal(page.state.notesDialog.version, devVersion);
  assert.equal(page.state.notesDialog.body, '');
});

test('link-only feeds never replace actual notes and a late response cannot overwrite another version', async () => {
  let finish;
  const { page } = pageFixture({ reply: ({ version }) => version === '6.13.2'
    ? new Promise(resolve => { finish = resolve; }) : { response_data: { tag_name: version, body: 'updated' } } });
  assert.equal(page.versionNotes('6.13.2', { body: 'For update details, reference: https://github.com/example/repo/releases/tag/6.13.2.' }).body, '');
  assert.equal(page.versionNotes('6.13.2', { tag_name: '6.13.1', body: 'different' }).body, '');
  const pending = page.openNotes('6.13.2');
  await page.openNotes('6.13.3');
  finish({ response_data: { tag_name: '6.13.2', body: 'old' } });
  await pending;
  assert.equal(page.state.notesDialog.version, '6.13.3');
  assert.equal(page.state.notesDialog.body, 'updated');
});

test('cluster details show only the current task phase in the selected language', () => {
  const { page } = pageFixture();
  const detail = (phase, id = 'current') => collectText(page.renderRegionTables({
    version: '6.13.3', regions: [{ region_name: 'one', upgrade_id: 'current',
      supervisor_state: { phase, upgrade_id: id, message: 'watchdog output' } }]
  })).join(' ');
  const expected = {
    CandidateVerifying: 'phaseStartup', RollingOut: 'phaseUpdating', Observing: 'phaseVerifying',
    AbortedBeforeCutover: 'phaseAborted', Completed: 'phaseCompleted', AutoRollingBack: 'phaseRollingBack',
    RolledBack: 'rolledBackTitle', RollbackFailed: 'rollbackFailedShort', Unknown: 'checkPending'
  };
  for (const [phase, key] of Object.entries(expected)) {
    const rendered = detail(phase);
    assert.ok(rendered.includes('onlineUpgrade.' + key));
    assert.doesNotMatch(rendered, /看门狗|watchdog|CandidateVerifying|AbortedBeforeCutover/);
  }
  assert.match(detail('Completed', 'unrelated'), /onlineUpgrade.checkPending/);
  assert.doesNotMatch(detail('Completed', 'unrelated'), /onlineUpgrade.phaseCompleted/);
});

test('only the known deferred download check is safe to explain as a later check', () => {
  const { describePreview } = require('./onlineUpgradeChecks');
  const summary = code => describePreview({
    canUpgrade: true, regions: [{ success: true, preflight: {
      status: 'unknown', checks: [{ status: 'unknown', code, name: 'target_images' }]
    } }]
  });
  assert.equal(summary('IMAGE_PULL_NOT_PREPULLED').reason, 'deferredCheck');
  assert.equal(summary('TARGET_IMAGES_UNSPECIFIED').tone, 'warning');
  assert.equal(summary('UNRECOGNIZED').tone, 'warning');
});

test('a blocked upgrade names the cluster with low space instead of the skipped one', () => {
  const { describePreview } = require('./onlineUpgradeChecks');
  const result = describePreview({ canUpgrade: false, regions: [
    { region_name: 'one', success: false, preflight_code: 'UPGRADE_PLANNING_ABORTED' },
    { region_name: 'two', success: false, preflight_code: 'NODE_DISK_PRESSURE' }
  ] });
  assert.equal(result.region, 'two');
  assert.equal(result.reason, 'diskFull');
});

test('an old check cannot enable an upgrade while the newly selected version is being loaded', async () => {
  let finish;
  const { page } = pageFixture({ reply: payload => payload.operation === 'plan'
    ? new Promise(resolve => { finish = resolve; }) : Promise.reject(new Error('details unavailable')) });
  const first = page.runPreflightPreview('6.13.3');
  await settle();
  await page.selectVersion('6.13.4');
  finish({ response_data: { data: { success: true, regions: names.map(region_name => ({ region_name, success: true })) } } });
  await first;
  assert.equal(page.state.preflightPreview, null);
  assert.equal(page.state.preflightLoading, false);
});

test('only a verified matching completion retires a browser receipt after the feed changes', async () => {
  const version = 'v6.13.0';
  const submittedTask = await submitted({ reply: payload => payload.operation === 'start'
    ? receipt(plan(), data => { data.upgrade_record = { record_id: 'finished' }; })
    : status(payload.regionPlan, 'Upgrading') });
  const completed = { record_id: 'finished', version, expected_regions: names };
  const initial = new Map(submittedTask.values);
  for (const [record, installed, active, matches] of [
    [completed, version, null, true],
    [null, version, null, false],
    [{ ...completed, record_id: 'other' }, version, null, false],
    [{ ...completed, expected_regions: ['one'] }, version, null, false],
    [{ ...completed, version: 'v6.14.0' }, version, null, false],
    [completed, 'v6.12.0', null, false],
    [completed, version, { status: 'upgrading' }, false]
  ]) {
    const fixture = pageFixture({
      values: new Map(initial), rainbondInfo: { version: { value: installed } },
      images: { ...targets, 'rbd-app-ui': 'registry.invalid/republished:v6.13.0' },
      versionsReply: () => ({ response_data: [installed] }),
      reply: payload => payload.operation === 'record'
        ? { response_data: { code: 200, data: { record: active, bean: active || {}, completed_record: record } } }
        : {}
    });
    await fixture.page.restore();
    await settle();
    assert.equal(fixture.values.has(fixture.page.storageKey()), !matches);
    assert.equal(fixture.page.state.rollout?.phase, matches ? undefined : 'unconfirmed');
    assert.equal(fixture.page.state.completedBannerVersion, '');
    assert.ok(!fixture.calls.some(c => ['start', 'recordUpdate', 'retryFailed', 'rollback'].includes(c.operation)));
  }
});

test('partial failures show the same current cause in the summary and details after restoring a receipt', async () => {
  const locale = fs.readFileSync(path.join(__dirname, '../../locales/zh-CN/onlineUpgrade.js'), 'utf8');
  const labels = vm.runInNewContext(locale.replace('export default ', 'result = '), {});
  const options = {
    formatMessage: ({ id }, params = {}) => (labels[id] || id).replace(/\{(\w+)\}/g, (_, key) => params[key]),
    reply: ({ operation, region, regionPlan }) => {
      if (operation === 'start') return receipt(plan(), data => {
        data.upgrade_record = { record_id: 'partial', recovery_policy: {
          reason: '集群已接受升级请求，系统自动轮询并在控制台重启期间自动重连核实。',
          image_only_rollback_safe: false, requires_operator_db_check: true
        } };
        data.regions.forEach(item => { item.upgrade_id = 'run-' + item.region_name; });
      });
      if (operation !== 'status') return {};
      const failed = region === 'two';
      return status(regionPlan, failed ? 'Failed' : 'Completed', data => {
        data.supervisor_state = {
          upgrade_id: 'run-' + region, phase: failed ? 'AbortedBeforeCutover' : 'Completed',
          failure_reason: failed ? '新版本下载失败' : '', old_version_available: failed
        };
        if (failed) data.list.forEach(item => { item.message = '原版本未切换'; });
      });
    }
  };
  const original = await submitted(options);
  const reloaded = pageFixture({ ...options, values: original.values });
  await reloaded.page.restore();
  await settle();
  for (const { page } of [original, reloaded]) {
    assert.equal(page.state.rollout.phase, 'failed');
    page.setState({ showRolloutDetails: true });
    const text = collectText(page.render()).join('\n');
    assert.equal(text.split('two · 新版本下载失败').length - 1, 2);
    assert.match(text, /处理状态\n部分集群升级失败/);
    assert.match(text, /回退限制\n.*数据库兼容性/);
    assert.match(text, /仅重试失败集群/);
    assert.match(text, /清除升级记录/);
    assert.doesNotMatch(text, /启动验证失败|自动轮询|重连核实|没有升好|看门狗|清除这次记录/);
    assert.doesNotMatch(text, /回退至原版本/);
  }
});

test('a denied rollback policy takes precedence over locally saved image references', () => {
  const { page } = pageFixture();
  const rollout = { ...legacyRecord(), phase: 'failed', recoveryPolicy: {
    image_only_rollback_safe: false, requires_operator_db_check: false, reason: 'obsolete status'
  } };
  rollout.regions[0].previous_targets = targets;
  rollout.regions[0].success = false;
  page.setState({ rollout, loading: false, showRolloutDetails: true });
  const text = collectText(page.render()).join('\n');
  assert.match(text, /onlineUpgrade.rollbackUnavailable/);
  assert.doesNotMatch(text, /onlineUpgrade.safeRollback|obsolete status/);
});

test('cluster A Completed and cluster B ImagePullBackOff shows 4-part guidance, exposes retry B without restarting A, and supports safe rollback', async () => {
  const fixture = await submitted({
    reply: payload => {
      if (payload.operation === 'start') {
        return receipt(plan(), data => {
          data.upgrade_record = {
            record_id: 'rec-ab-1',
            recovery_policy: {
              image_only_rollback_safe: true,
              requires_operator_db_check: false,
              reason: '仅集群 two 镜像拉取失败，集群 one 与现有业务不受影响。'
            }
          };
          data.regions[1].previous_targets = { 'rbd-api': 'registry.invalid/api:v6.12.0' };
        });
      }
      if (payload.operation === 'status') {
        if (payload.region === 'two') {
          return status(payload.regionPlan, 'Failed', data => {
            data.list[0].status = 'Failed';
            data.list[0].message = 'ImagePullBackOff: back-off pulling image';
          });
        }
        return status(payload.regionPlan, 'Completed');
      }
      if (payload.operation === 'retryFailed') {
        return receipt(plan());
      }
      if (payload.operation === 'rollback') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              success: true,
              regions: [{
                region_name: 'two',
                success: true,
                targets: { 'rbd-api': 'registry.invalid/api:v6.12.0', 'rbd-worker': 'registry.invalid/worker:v6.12.0', 'rbd-chaos': 'registry.invalid/chaos:v6.12.0' },
                components: rows({ 'rbd-api': 'registry.invalid/api:v6.12.0' }, 'Accepted')
              }],
              upgrade_record: {
                record_id: 'rec-ab-1',
                rollback_history: [{ at: '2026-12-29T10:00:00Z', regions: ['two'] }]
              }
            }
          }
        };
      }
      return {};
    }
  });
  await fixture.page.poll(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'failed');

  const rendered = fixture.page.render();
  const texts = collectText(rendered).join('\n');
  assert.match(texts, /onlineUpgrade.failureAt/);
  assert.match(texts, /onlineUpgrade.retryAdvice/);
  assert.match(texts, /onlineUpgrade.statusCompleted/);
  assert.match(texts, /onlineUpgrade.statusFailed/);
  assert.doesNotMatch(texts, /registry.invalid|ImagePullBackOff|onlineUpgrade.dismissRecord/);
  fixture.page.state.showRolloutDetails = true;
  const details = collectText(fixture.page.render()).join('\n');
  for (const key of ['failureWhere', 'failureImpact', 'failurePlatformAction', 'failureNextStep', 'dismissRecord']) {
    assert.ok(details.includes('onlineUpgrade.' + key));
  }
  fixture.page.state.showRolloutDetails = false;
  assert.equal(texts.includes('onlineUpgrade.retryFailedRegions'), true);
  assert.equal(texts.includes('onlineUpgrade.safeRollback'), true);
  assert.equal(texts.includes('onlineUpgrade.showTechDetails'), true);
  assert.equal(fixture.page.state.showRolloutDetails, false);

  // Trigger retryFailed — dispatches retryFailed operation (NOT a full start POST).
  await fixture.page.retryFailed(); await settle();
  assert.equal(fixture.calls.filter(c => c.operation === 'retryFailed').length, 1);
  assert.equal(fixture.calls.filter(c => c.operation === 'start').length, 1);

  // Trigger safe rollback from the page and verify it tracks rollback status.
  await fixture.page.executeRollback(); await settle();
  assert.equal(fixture.calls.filter(c => c.operation === 'rollback').length, 1);
  assert.equal(fixture.page.state.rollout.mode, 'rollback');
  assert.equal(fixture.page.state.rollout.rollbackHistory.length, 1);
});

test('never declares upgraded while Console still reports old version or while core cluster API fails', async () => {
  let reportedVersion = 'v6.12.0-release-old';
  let clustersHealthy = false;
  const fixture = pageFixture({
    rainbondInfo: { version: { value: 'v6.12.0-release-old' } },
    refreshedRainbondInfo: { version: { get value() { return reportedVersion; } } },
    clustersError: () => !clustersHealthy,
    versionsReply: () => ({ response_data: ['v6.13.0-release'] }),
    reply: payload => payload.operation === 'start' ? receipt() : status(payload.regionPlan, 'Completed')
  });

  // Start needs healthy clusters once during initial submission.
  clustersHealthy = true;
  await fixture.page.start('v6.13.0'); await settle();

  // Pods already report Completed, but Console still responds with old version v6.12.0!
  assert.equal(fixture.page.state.rollout.phase, 'pending');
  assert.equal(fixture.page.state.verifyingPlatformVersion, true);
  assert.equal(fixture.page.state.completedBannerVersion, '');

  // Now Console reports v6.13.0, BUT core authenticated clusters API is failing (e.g. 500)!
  reportedVersion = 'v6.13.0-release-new';
  clustersHealthy = false;
  await fixture.page.poll(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'pending');
  assert.equal(fixture.page.state.verifyingPlatformVersion, true);

  // Once BOTH version >= target AND core clusters API succeed, page declares completion!
  clustersHealthy = true;
  await fixture.page.poll(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'completed');
  assert.equal(fixture.page.state.verifyingPlatformVersion, false);
  assert.equal(fixture.page.state.verifiedPlatformVersion, 'v6.13.0-release-new');
  assert.equal(fixture.values.get(fixture.page.storageKey()), undefined);
});

test('submitting server record caps retries at MAX_SUBMITTING_RECHECKS and never polls indefinitely', async () => {
  const submittingRecord = {
    record_id: 'rec-stuck-sub',
    version: 'v6.13.0',
    status: 'submitting',
    expected_regions: [...names],
    original_targets: clone(targets),
    plan: null,
    submission_receipt: null
  };
  const fixture = pageFixture({
    reply: payload => {
      if (payload.operation === 'record') {
        return { _code: 200, response_data: { code: 200, data: { record: submittingRecord } } };
      }
      return {};
    }
  });
  for (let i = 0; i < 13; i += 1) {
    await fixture.page.restore(); await settle();
  }
  assert.equal(fixture.page.state.restoring, false);
  assert.equal(fixture.page.state.reconnecting, false);
  assert.equal(fixture.page.state.rollout.phase, 'unconfirmed');
});

function findElements(node, predicate, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    node.forEach(item => findElements(item, predicate, out));
    return out;
  }
  if (predicate(node)) out.push(node);
  if (node.props && node.props.children) findElements(node.props.children, predicate, out);
  return out;
}

test('real unpatched page.request preserves structured 409 previewFailure, disables Upgrade button, and keeps 409 errors on retryFailed/rollback', async () => {
  // Build page WITHOUT overriding page.request so we exercise the EXACT production dispatch -> callback path!
  const values = new Map(), timers = [], module = { exports: {} };
  const fakeAntd = {
    Alert: () => null, Button: () => null, Card: () => null, Descriptions: Object.assign(() => null, { Item: () => null }),
    Icon: () => null, Modal: { confirm: () => {} }, Progress: () => null,
    Select: Object.assign(() => null, { Option: () => null }), Spin: () => null,
    Steps: Object.assign(() => null, { Step: () => null }), Table: () => null, Tag: () => null, message: { success: () => {} }
  };
  const fakeRequire = name => {
    if (name === 'react') return React;
    if (name === 'antd') return fakeAntd;
    if (name === 'dva') return { connect: () => Component => Component };
    if (name === 'react-markdown') return () => null;
    if (name === '@/utils/intl') return { formatMessage: ({ id }) => id };
    if (name === '../../utils/global') return { getCurrEnterpriseId: () => 'fixture-enterprise' };
    if (name === '../../utils/upgradeProtocol') return protocol;
    if (name === './onlineUpgradeRegions') return regions;
    if (name === './onlineUpgradeChecks') return require(name);
    if (name.endsWith('.less')) return {};
    throw new Error(`Unexpected dep: ${name}`);
  };
  const window = { localStorage: { getItem: k => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) } };
  vm.runInNewContext(source, { module, exports: module.exports, require: fakeRequire, window,
    setTimeout: cb => { timers.push(cb); return timers.length; }, clearTimeout: () => {} });

  const clusters = names.map(region_name => ({ region_name }));
  let planMode = 'disk_409';
  const page = new module.exports.default({
    cluster_info: clusters,
    rainbondInfo: { version: { value: 'v6.13.1-release' } },
    dispatch: action => {
      if (action.type === 'onlineUpgrade/request') {
        const op = action.payload.operation;
        if (op === 'images') { action.callback({ response_data: targets }); return; }
        if (op === 'plan') {
          if (planMode === 'disk_409') {
            // Exact real previewFailure shape produced by src/services/onlineUpgrade.js on HTTP 409!
            action.callback({
              __onlineUpgradeRequestFailure: true,
              failure_phase: 'preview',
              _code: 409,
              status_code: 409,
              response_data: {
                code: 409,
                msg_show: '升级预检失败，未提交任何集群升级',
                data: {
                  success: false,
                  regions: [
                    { region_name: 'one', success: false, error: '其他集群升级预检失败' },
                    { region_name: 'two', success: false, error: 'NODE_DISK_PRESSURE: DiskPressure on node-b' }
                  ]
                }
              },
              error: 'preview failed'
            });
            return;
          }
          if (planMode === 'reject') {
            action.onError(new Error('network reset'));
            return;
          }
        }
        if (op === 'retryFailed') {
          action.callback({
            __onlineUpgradeRequestFailure: true,
            _code: 409,
            status_code: 409,
            response_data: { code: 409, msg_show: '未找到匹配的活跃升级记录，已拦截以避免重复更新全部集群', data: { success: false } }
          });
          return;
        }
        if (op === 'rollback') {
          action.callback({
            __onlineUpgradeRequestFailure: true,
            _code: 409,
            status_code: 409,
            response_data: { code: 409, msg_show: '控制台镜像可能已发生数据库变更，不可自动仅回退镜像', data: { success: false } }
          });
          return;
        }
      }
      if (action.type === 'region/fetchEnterpriseClusters') action.callback({ list: clusters });
      if (action.type === 'global/fetchRainbondInfo') action.callback({ version: { value: 'v6.13.1-release' } });
    }
  });
  page.setState = (patch, cb) => { page.state = { ...page.state, ...patch }; if (cb) cb(); };
  page.state.versions = ['v6.13.2'];
  page.state.version = 'v6.13.2';
  page.state.feedStatus = 'available';
  page.state.loading = false;

  // 1. Real 409 previewFailure sets blocked status, surfaces cluster two DiskPressure, and DISABLES Upgrade button!
  await page.runPreflightPreview('v6.13.2'); await settle();
  assert.equal(page.state.preflightPreview.status, 'blocked');
  assert.equal(page.state.preflightPreview.canUpgrade, false);
  assert.equal(page.state.preflightPreview.error.includes('升级预检失败'), true);
  assert.equal(page.state.preflightPreview.regions.length, 2);

  const tree1 = page.render();
  const upgradeButtons = findElements(tree1, el => el.type === fakeAntd.Button && el.props?.type === 'primary');
  assert.equal(upgradeButtons.length, 1);
  assert.equal(upgradeButtons[0].props.disabled, true);
  const treeTexts = collectText(tree1).join('\n');
  assert.equal(treeTexts.includes('onlineUpgrade.preflightRecheck'), true);

  // 2. Network rejection during preview ALSO clears stale preflight, displays error, and keeps Upgrade disabled!
  planMode = 'reject';
  await page.runPreflightPreview('v6.13.2'); await settle();
  assert.equal(page.state.preflightPreview.status, 'blocked');
  assert.equal(page.state.preflightPreview.canUpgrade, false);
  assert.equal(page.state.preflightPreview.error.includes('network reset'), true);

  // 3. Structured 409 on retryFailed and rollback preserve exact msg_show (never replaced with generic unavailable!)
  page.state.rollout = {
    recordId: 'rec-409', version: 'v6.13.2', targets, expectedRegionNames: names,
    plan: plan(), regions: plan().regions.map(r => ({ ...r, components: [], success: false })), phase: 'failed'
  };
  await page.retryFailed(); await settle();
  assert.equal(page.state.error.includes('未找到匹配的活跃升级记录'), true);

  await page.executeRollback(); await settle();
  assert.equal(page.state.error.includes('控制台镜像可能已发生数据库变更'), true);
});

test('failure guidance reports factual observed cluster state and never fabricates healthy business or old entry when unverified', async () => {
  const fixture = await submitted({
    reply: payload => {
      if (payload.operation === 'start') return receipt(plan());
      if (payload.operation === 'status') {
        if (payload.region === 'two') {
          return status(payload.regionPlan, 'Failed', data => {
            data.list[0].status = 'Failed';
            data.list[0].message = 'ImagePullBackOff';
          });
        }
        // Cluster one is STILL Upgrading (not verified Completed)!
        return status(payload.regionPlan, 'Upgrading');
      }
      return {};
    }
  });
  await fixture.page.poll(); await settle();
  const texts = collectText(fixture.page.render()).join('\n');
  assert.equal(texts.includes('现有业务正常'), false);
  assert.equal(texts.includes('旧版入口仍可继续操作'), false);
  assert.match(texts, /one[\s\S]*onlineUpgrade.statusUpgrading/);
  assert.match(texts, /onlineUpgrade.oldUnknown/);
  assert.doesNotMatch(texts, /onlineUpgrade.oldStillAvailable|onlineUpgrade.statusCompleted/);
});

test('restore recovers in-progress server rolling_back across refresh and confirms rollback_complete before marking rolled_back', async () => {
  const savedReceipt = regions.projectUpgradeReceipt(receipt());
  const prevMap = { 'rbd-api': 'registry.invalid/api:v6.12.0', 'rbd-worker': 'registry.invalid/worker:v6.12.0', 'rbd-chaos': 'registry.invalid/chaos:v6.12.0' };
  const serverRollingBack = {
    record_id: 'rec-rb-live',
    version: 'v6.13.0',
    status: 'rolling_back',
    plan_version: 1,
    expected_regions: [...names],
    original_targets: clone(targets),
    plan: plan(),
    submission_receipt: savedReceipt,
    rollback_state: {
      regions: ['two'],
      targets_by_region: { two: prevMap }
    }
  };
  let allowConfirm = false;
  const resumed = pageFixture({
    rainbondInfo: { version: { value: 'v6.12.0-release' } },
    reply: payload => {
      if (payload.operation === 'record') return { _code: 200, response_data: { code: 200, data: { record: serverRollingBack } } };
      if (payload.operation === 'status') return status(payload.regionPlan, 'Completed');
      if (payload.operation === 'recordUpdate' && payload.action === 'rollback_complete') {
        if (!allowConfirm) {
          return { __onlineUpgradeRequestFailure: true, _code: 409, status_code: 409, response_data: { code: 409, data: { success: false } } };
        }
        return { _code: 200, response_data: { code: 200, data: { success: true } } };
      }
      return {};
    }
  });
  await resumed.page.restore(); await settle();
  // Server rejected premature rollback_complete -> stays rolling_back!
  assert.equal(resumed.page.state.rollout.mode, 'rollback');
  assert.equal(resumed.page.state.rollout.phase, 'rolling_back');

  allowConfirm = true;
  await resumed.page.pollRollback(); await settle();
  assert.equal(resumed.page.state.rollout.phase, 'rolled_back');
  assert.equal(resumed.calls.filter(c => c.operation === 'recordUpdate' && c.action === 'rollback_complete').length, 2);
});

test('supervisor_state CandidateVerifying never false-alarms Failed and RolledBack immediately stops polling new targets', async () => {
  let supPhase = 'CandidateVerifying';
  const fixture = await submitted({
    rainbondInfo: { version: { value: 'v6.12.0-release' } },
    reply: payload => {
      if (payload.operation === 'start') return receipt(plan());
      if (payload.operation === 'status') {
        return status(payload.regionPlan, 'Upgrading', data => {
          data.supervisor_state = {
            phase: supPhase,
            old_version_available: true,
            failure_reason: supPhase === 'RolledBack' ? 'login endpoint HTTP 500' : '',
            message: supPhase === 'CandidateVerifying' ? '候选版本隔离验证中' : '已自动回退至升级前版本'
          };
        });
      }
      return {};
    }
  });
  await fixture.page.poll(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'pending');
  assert.equal(fixture.page.state.rollout.candidateVerifying, true);

  // Watchdog completes auto-rollback -> page MUST switch to rolled_back and STOP scheduling new-target poll!
  const timersBefore = fixture.timers.length;
  supPhase = 'RolledBack';
  await fixture.page.poll(); await settle();
  assert.equal(fixture.page.state.rollout.phase, 'rolled_back');
  assert.equal(fixture.page.state.rollout.oldVersionAvailable, true);
  assert.equal(fixture.timers.length, timersBefore);
  assert.equal(fixture.values.get(fixture.page.storageKey()), undefined);
});

test('multi-cluster supervisor consensus handles Observing, RollbackFailed, partial AutoRollingBack, version mismatch, and stale upgrade_id', async () => {
  const mkSupervisedReceipt = () => receipt(plan(), data => {
    data.regions[0].upgrade_id = 'upg-one-run2';
    data.regions[0].watchdog_status = 'launched';
    data.regions[1].upgrade_id = 'upg-two-run2';
    data.regions[1].watchdog_status = 'launched';
  });

  // Case 1: A=Completed, B=Observing (even when pods report Completed and Console version matches!)
  // -> MUST NOT declare completed or clear storage; MUST keep polling!
  let phaseMap = {
    one: { upgrade_id: 'upg-one-run2', phase: 'Completed', old_version_available: false },
    two: { upgrade_id: 'upg-two-run2', phase: 'Observing', old_version_available: false }
  };
  const f1 = await submitted({
    rainbondInfo: { version: { value: 'v6.13.0-release-new' } },
    reply: payload => {
      if (payload.operation === 'start') return mkSupervisedReceipt();
      if (payload.operation === 'status') {
        return status(payload.regionPlan, 'Completed', data => {
          data.supervisor_state = phaseMap[payload.region];
        });
      }
      return {};
    }
  });
  await f1.page.poll(); await settle();
  assert.equal(f1.page.state.rollout.phase, 'pending');
  assert.equal(f1.page.state.rollout.observingSupervisor, true);
  assert.notEqual(f1.values.get(f1.page.storageKey()), undefined);

  // Case 2: A=Completed, B=RollbackFailed -> MUST transition to failed, name cluster two, and PRESERVE storage!
  phaseMap = {
    one: { upgrade_id: 'upg-one-run2', phase: 'Completed', old_version_available: false },
    two: { upgrade_id: 'upg-two-run2', phase: 'RollbackFailed', old_version_available: false, failure_reason: 'old pod CrashLoopBackOff' }
  };
  const timersBefore2 = f1.timers.length;
  await f1.page.poll(); await settle();
  assert.equal(f1.page.state.rollout.phase, 'failed');
  assert.equal(f1.page.state.rollout.supervisorDiagnosticSummary.includes('two'), true);
  assert.equal(f1.page.state.rollout.supervisorDiagnosticSummary.includes('自动回退失败'), true);
  assert.notEqual(f1.values.get(f1.page.storageKey()), undefined);
  assert.equal(f1.timers.length, timersBefore2);

  // Case 3: A=AutoRollingBack, B=RolledBack -> MUST NOT report all rolled back or stop polling!
  phaseMap = {
    one: { upgrade_id: 'upg-one-run2', phase: 'AutoRollingBack', old_version_available: false },
    two: { upgrade_id: 'upg-two-run2', phase: 'RolledBack', old_version_available: true, failure_reason: 'login 500' }
  };
  const timersBefore3 = f1.timers.length;
  await f1.page.poll(); await settle();
  assert.equal(f1.page.state.rollout.phase, 'rolling_back');
  assert.equal(f1.page.state.rollout.autoRollingBack, true);
  assert.notEqual(f1.values.get(f1.page.storageKey()), undefined);
  assert.equal(f1.timers.length, timersBefore3 + 1);

  // Case 4: A=Completed, B=RolledBack (cross-cluster version mismatch!)
  // -> MUST NOT declare completed or all rolled_back; MUST name both clusters and KEEP storage!
  phaseMap = {
    one: { upgrade_id: 'upg-one-run2', phase: 'Completed', old_version_available: false },
    two: { upgrade_id: 'upg-two-run2', phase: 'RolledBack', old_version_available: true }
  };
  await f1.page.poll(); await settle();
  assert.equal(f1.page.state.rollout.phase, 'failed');
  assert.equal(f1.page.state.rollout.versionMismatch, true);
  assert.equal(f1.page.state.rollout.supervisorDiagnosticSummary.includes('one'), true);
  assert.equal(f1.page.state.rollout.supervisorDiagnosticSummary.includes('two'), true);
  assert.notEqual(f1.values.get(f1.page.storageKey()), undefined);

  // Case 5: Stale upgrade_id from a PREVIOUS task ('upg-one-OLD' != 'upg-one-run2')
  // -> MUST NEVER trust stale Completed state; MUST keep waiting/polling!
  phaseMap = {
    one: { upgrade_id: 'upg-one-OLD', phase: 'Completed', old_version_available: false },
    two: { upgrade_id: 'upg-two-run2', phase: 'Completed', old_version_available: false }
  };
  await f1.page.poll(); await settle();
  assert.equal(f1.page.state.rollout.phase, 'pending');
  assert.equal(f1.page.state.rollout.waitingSupervisor, true);
  assert.notEqual(f1.values.get(f1.page.storageKey()), undefined);

  // Case 6: Both clusters match current upgrade_id AND report Completed -> NOW completes cleanly!
  phaseMap = {
    one: { upgrade_id: 'upg-one-run2', phase: 'Completed', old_version_available: false },
    two: { upgrade_id: 'upg-two-run2', phase: 'Completed', old_version_available: false }
  };
  await f1.page.poll(); await settle();
  assert.equal(f1.page.state.rollout.phase, 'completed');
  assert.equal(f1.values.get(f1.page.storageKey()), undefined);
});

test('stale legacy v6.13.1 localStorage cache with unrelated watchdog record transitions to archivable stale view when platform is already on v6.13.2', async () => {
  const oldTargets = {
    'rbd-api': 'registry.invalid/api:v6.13.1-release',
    'rbd-worker': 'registry.invalid/worker:v6.13.1-release',
    'rbd-chaos': 'registry.invalid/chaos:v6.13.1-release',
    'rbd-app-ui': 'registry.invalid/ui:v6.13.1-release'
  };
  const oldPlan = {
    plan_version: 1,
    expected_regions: ['one'],
    regions: [{ region_name: 'one', namespace: 'rbd-system', targets: { ...oldTargets }, omitted_components: [] }]
  };
  const oldReceipt = regions.projectUpgradeReceipt(receipt(oldPlan));
  const values = new Map();
  values.set('rainbond.online-upgrade:fixture-enterprise', JSON.stringify({
    version: 'v6.13.1-release',
    targets: oldTargets,
    expectedRegionNames: ['one'],
    plan: oldPlan,
    submissionReceipt: oldReceipt
  }));

  const mismatchStatus = {
    _code: 200,
    response_data: {
      code: 200,
      data: {
        list: Object.entries(oldTargets).map(([name, target_image]) => ({
          name,
          target_image,
          status: 'Failed',
          progress: 0,
          message: 'Component desired image does not match the requested upgrade target',
          pod_images: []
        })),
        target_planning: {
          protocol_version: 1,
          namespace: 'rbd-system',
          components: Object.keys(oldTargets).map(name => ({ name, cr_present: true, workload_present: true, ready: true }))
        },
        // Unrelated watchdog ConfigMap from a later Worker-only test run with a new upgrade_id!
        supervisor_state: {
          upgrade_id: 'upg-1798554754-abcd1234',
          target_version: 'v6.13.2-check147',
          phase: 'RolledBack',
          old_version_available: true
        }
      }
    }
  };

  const resumed = pageFixture({
    values,
    clusters: [{ region_name: 'one' }],
    images: oldTargets,
    rainbondInfo: { version: { value: 'v6.13.2-check147' } },
    versionsReply: () => ({ response_data: ['v6.13.3-release', 'v6.13.2-release'] }),
    reply: payload => {
      if (payload.operation === 'status') return mismatchStatus;
      if (payload.operation === 'record') return { _code: 200, response_data: { code: 200, data: { record: null, bean: null } } };
      return {};
    }
  });
  await resumed.page.restore(); await settle();

  // MUST NOT get trapped in waitingSupervisor/pending, MUST NOT falsely declare completed!
  assert.equal(resumed.page.state.rollout.phase, 'stale');
  assert.equal(resumed.page.state.rollout.waitingSupervisor, false);
  assert.equal(resumed.page.state.completedBannerVersion, '');
  assert.equal(resumed.timers.length, 0);

  // Rendered stale card shows archive button and zero raw English desired image does not match!
  resumed.page.state.showRolloutDetails = true;
  const renderedTexts = collectText(resumed.page.render()).join('\n');
  assert.equal(renderedTexts.includes('onlineUpgrade.staleRecordTitle'), true);
  assert.equal(renderedTexts.includes('onlineUpgrade.archiveStaleRecord'), true);
  assert.equal(renderedTexts.includes('desired image does not match'), false);

  // Archiving clears ONLY local cache, returns to version list, and never fakes completion banner!
  resumed.page.archiveStaleRecord(); await settle();
  assert.equal(resumed.page.state.rollout, null);
  assert.equal(resumed.page.state.completedBannerVersion, '');
  assert.equal(values.get('rainbond.online-upgrade:fixture-enterprise'), undefined);
  assert.deepEqual(resumed.page.state.versions, ['v6.13.3-release']);
});

test('stale record guard never drops matching active server tasks, offline server checks, or same-version failures, and switches to newer active server tasks', async () => {
  const oldTargets = {
    'rbd-api': 'registry.invalid/api:v6.13.1-release',
    'rbd-worker': 'registry.invalid/worker:v6.13.1-release',
    'rbd-chaos': 'registry.invalid/chaos:v6.13.1-release',
    'rbd-app-ui': 'registry.invalid/ui:v6.13.1-release'
  };
  const oldPlan = {
    plan_version: 1,
    expected_regions: ['one'],
    regions: [{ region_name: 'one', namespace: 'rbd-system', targets: { ...oldTargets }, omitted_components: [] }]
  };
  const makeValues = () => {
    const m = new Map();
    m.set('rainbond.online-upgrade:fixture-enterprise', JSON.stringify({
      version: 'v6.13.1-release',
      targets: oldTargets,
      expectedRegionNames: ['one'],
      plan: oldPlan,
      submissionReceipt: regions.projectUpgradeReceipt(receipt(oldPlan))
    }));
    return m;
  };
  const mismatchStatus = {
    _code: 200,
    response_data: {
      code: 200,
      data: {
        list: Object.entries(oldTargets).map(([name, target_image]) => ({
          name, target_image, status: 'Failed', progress: 0,
          message: 'Component desired image does not match the requested upgrade target', pod_images: []
        })),
        target_planning: {
          protocol_version: 1, namespace: 'rbd-system',
          components: Object.keys(oldTargets).map(name => ({ name, cr_present: true, workload_present: true, ready: true }))
        }
      }
    }
  };

  // Case A: Server still has a MATCHING active record -> MUST NOT enter stale!
  const withMatchingServer = pageFixture({
    values: makeValues(),
    clusters: [{ region_name: 'one' }],
    images: oldTargets,
    rainbondInfo: { version: { value: 'v6.13.2-check147' } },
    reply: payload => {
      if (payload.operation === 'status') return mismatchStatus;
      if (payload.operation === 'record') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              record: {
                record_id: 'rec-matching', version: 'v6.13.1-release', status: 'partial_failed',
                expected_regions: ['one'], original_targets: oldTargets, plan: oldPlan,
                submission_receipt: regions.projectUpgradeReceipt(receipt(oldPlan))
              }
            }
          }
        };
      }
      return {};
    }
  });
  await withMatchingServer.page.restore(); await settle();
  assert.equal(withMatchingServer.page.state.rollout.phase, 'failed');

  // Case B: Server /console/update/record returns 502 error -> MUST NOT assume absent or enter stale!
  const withServerError = pageFixture({
    values: makeValues(),
    clusters: [{ region_name: 'one' }],
    images: oldTargets,
    rainbondInfo: { version: { value: 'v6.13.2-check147' } },
    reply: payload => {
      if (payload.operation === 'status') return mismatchStatus;
      if (payload.operation === 'record') return { __onlineUpgradeRequestFailure: true, _code: 502, status_code: 502 };
      return {};
    }
  });
  await withServerError.page.restore(); await settle();
  assert.equal(withServerError.page.state.rollout.phase, 'failed');

  // Case C: Platform is still on v6.13.1-release (not newer) -> MUST stay failed, not stale!
  const sameVersion = pageFixture({
    values: makeValues(),
    clusters: [{ region_name: 'one' }],
    images: oldTargets,
    rainbondInfo: { version: { value: 'v6.13.1-release' } },
    reply: payload => {
      if (payload.operation === 'status') return mismatchStatus;
      if (payload.operation === 'record') return { _code: 200, response_data: { code: 200, data: { record: null } } };
      return {};
    }
  });
  await sameVersion.page.restore(); await settle();
  assert.equal(sameVersion.page.state.rollout.phase, 'failed');

  // Case D: Server actually has a DIFFERENT active upgrade (v6.13.3-release) -> seamlessly switches to it!
  const v3Targets = {
    'rbd-api': 'registry.invalid/api:v6.13.3-release',
    'rbd-worker': 'registry.invalid/worker:v6.13.3-release',
    'rbd-chaos': 'registry.invalid/chaos:v6.13.3-release',
    'rbd-app-ui': 'registry.invalid/ui:v6.13.3-release'
  };
  const v3Plan = {
    plan_version: 1,
    expected_regions: ['one'],
    regions: [{ region_name: 'one', namespace: 'rbd-system', targets: { ...v3Targets }, omitted_components: [] }]
  };
  const v3Receipt = regions.projectUpgradeReceipt(receipt(v3Plan));
  const withNewerActive = pageFixture({
    values: makeValues(),
    clusters: [{ region_name: 'one' }],
    imagesReply: ({ version }) => ({ response_data: version === 'v6.13.3-release' ? v3Targets : oldTargets }),
    rainbondInfo: { version: { value: 'v6.13.2-check147' } },
    reply: payload => {
      if (payload.operation === 'status') {
        if (payload.targets['rbd-api'] === v3Targets['rbd-api']) {
          return status(payload.regionPlan, 'Upgrading');
        }
        return mismatchStatus;
      }
      if (payload.operation === 'record') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              record: {
                record_id: 'rec-v3-live', version: 'v6.13.3-release', status: 'upgrading',
                expected_regions: ['one'], original_targets: v3Targets, plan: v3Plan,
                submission_receipt: v3Receipt
              }
            }
          }
        };
      }
      return {};
    }
  });
  await withNewerActive.page.restore(); await settle();
  assert.equal(withNewerActive.page.state.rollout.version, 'v6.13.3-release');
  assert.equal(withNewerActive.page.state.rollout.phase, 'pending');
  assert.equal(withNewerActive.page.state.rollout.recordId, 'rec-v3-live');

  // Case E: Stale SUPERVISED browser receipt (has old upgrade_id) vs newer unrelated watchdog ConfigMap
  // while platform is already on v6.13.2-check147 and server confirms no matching active task -> enters stale!
  const supervisedValues = new Map();
  const supervisedRec = receipt(oldPlan);
  supervisedRec.response_data.data.regions[0].upgrade_id = 'upg-old-6131';
  supervisedRec.response_data.data.regions[0].watchdog_status = 'launched';
  supervisedValues.set('rainbond.online-upgrade:fixture-enterprise', JSON.stringify({
    version: 'v6.13.1-release',
    targets: oldTargets,
    expectedRegionNames: ['one'],
    plan: oldPlan,
    submissionReceipt: regions.projectUpgradeReceipt(supervisedRec)
  }));
  const staleSupervised = pageFixture({
    values: supervisedValues,
    clusters: [{ region_name: 'one' }],
    images: oldTargets,
    rainbondInfo: { version: { value: 'v6.13.2-check147' } },
    reply: payload => {
      if (payload.operation === 'status') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              ...mismatchStatus.response_data.data,
              supervisor_state: {
                upgrade_id: 'upg-new-worker-test',
                target_version: 'v6.13.2-check147',
                phase: 'RolledBack',
                old_version_available: true
              }
            }
          }
        };
      }
      if (payload.operation === 'record') {
        return { _code: 200, response_data: { code: 200, data: { bean: {}, list: [], record: null } } };
      }
      return {};
    }
  });
  await staleSupervised.page.restore(); await settle();
  assert.equal(staleSupervised.page.state.rollout.phase, 'stale');
  assert.equal(staleSupervised.page.state.rollout.waitingSupervisor, false);
  assert.equal(staleSupervised.timers.length, 0);

  // Case F: Real in-progress supervised upgrade right after reload (cluster still on v6.13.1-release,
  // target v6.13.2-release, watchdog hasn't overwritten prior ConfigMap yet) -> MUST keep waitingSupervisor!
  const v2Targets = {
    'rbd-api': 'registry.invalid/api:v6.13.2-release',
    'rbd-worker': 'registry.invalid/worker:v6.13.2-release',
    'rbd-chaos': 'registry.invalid/chaos:v6.13.2-release',
    'rbd-app-ui': 'registry.invalid/ui:v6.13.2-release'
  };
  const v2Plan = {
    plan_version: 1,
    expected_regions: ['one'],
    regions: [{ region_name: 'one', namespace: 'rbd-system', targets: { ...v2Targets }, omitted_components: [] }]
  };
  const v2Rec = receipt(v2Plan);
  v2Rec.response_data.data.regions[0].upgrade_id = 'upg-live-6132';
  v2Rec.response_data.data.regions[0].watchdog_status = 'launched';
  const liveValues = new Map();
  liveValues.set('rainbond.online-upgrade:fixture-enterprise', JSON.stringify({
    recordId: 'rec-live-6132',
    version: 'v6.13.2-release',
    targets: v2Targets,
    expectedRegionNames: ['one'],
    plan: v2Plan,
    submissionReceipt: regions.projectUpgradeReceipt(v2Rec)
  }));
  const liveReload = pageFixture({
    values: liveValues,
    clusters: [{ region_name: 'one' }],
    images: v2Targets,
    rainbondInfo: { version: { value: 'v6.13.1-release' } },
    reply: payload => {
      if (payload.operation === 'status') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              list: Object.entries(v2Targets).map(([name, target_image]) => ({
                name, target_image, status: 'Failed', progress: 0,
                message: 'Component desired image does not match the requested upgrade target', pod_images: []
              })),
              supervisor_state: {
                upgrade_id: 'upg-previous-run',
                target_version: 'v6.13.1-release',
                phase: 'Completed'
              },
              target_planning: mismatchStatus.response_data.data.target_planning
            }
          }
        };
      }
      if (payload.operation === 'record') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              record: {
                record_id: 'rec-live-6132', version: 'v6.13.2-release', status: 'upgrading',
                expected_regions: ['one'], original_targets: v2Targets, plan: v2Plan,
                submission_receipt: regions.projectUpgradeReceipt(v2Rec)
              }
            }
          }
        };
      }
      return {};
    }
  });
  await liveReload.page.restore(); await settle();
  assert.equal(liveReload.page.state.rollout.phase, 'pending');
  assert.equal(liveReload.page.state.rollout.waitingSupervisor, true);
  assert.equal(liveReload.timers.length > 0, true);

  // Case G: Stale cache where 1 component stayed on old image (Completed) and 3 moved to newer version (mismatch) -> still stale!
  const completedRows = rows(oldTargets, 'Completed');
  const partialMismatch = pageFixture({
    values: makeValues(),
    clusters: [{ region_name: 'one' }],
    images: oldTargets,
    rainbondInfo: { version: { value: 'v6.13.2-check147' } },
    reply: payload => {
      if (payload.operation === 'status') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              list: completedRows.map((row, idx) => (
                idx === 0
                  ? row
                  : { name: row.name, target_image: row.target_image, status: 'Failed', progress: 0, message: 'Component desired image does not match the requested upgrade target', pod_images: [] }
              )),
              target_planning: mismatchStatus.response_data.data.target_planning
            }
          }
        };
      }
      if (payload.operation === 'record') {
        return { _code: 200, response_data: { code: 200, data: { bean: {}, list: [], record: null } } };
      }
      return {};
    }
  });
  await partialMismatch.page.restore(); await settle();
  assert.equal(partialMismatch.page.state.rollout.phase, 'stale');
});

test('RollingOut vs Observing status banner is distinct at 0/4 and hides long image strings until tech details expand', async () => {
  let supPhase = 'RollingOut';
  let compStatus = 'Upgrading';
  const mkRec = () => receipt(undefined, data => {
    data.regions[0].upgrade_id = 'upg-ro-1';
    data.regions[0].watchdog_status = 'launched';
    data.regions[1].upgrade_id = 'upg-ro-2';
    data.regions[1].watchdog_status = 'launched';
  });
  const f = await submitted({
    reply: payload => {
      if (payload.operation === 'start') return mkRec();
      if (payload.operation === 'status') {
        return status(payload.regionPlan, compStatus, data => {
          data.supervisor_state = {
            upgrade_id: payload.region === 'one' ? 'upg-ro-1' : 'upg-ro-2',
            phase: supPhase
          };
        });
      }
      return {};
    }
  });
  await f.page.poll(); await settle();
  assert.equal(f.page.state.rollout.phase, 'pending');
  assert.equal(f.page.state.rollout.rollingOutSupervisor, true);
  assert.equal(f.page.state.rollout.observingSupervisor, false);
  const findTables = (node, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach(item => findTables(item, out)); return out; }
    if (node.props && Array.isArray(node.props.columns) && Array.isArray(node.props.dataSource)) out.push(node);
    if (node.props && node.props.children) findTables(node.props.children, out);
    return out;
  };
  const topTree = f.page.render();
  const topRollingText = collectText(topTree).join('\n');
  assert.equal(topRollingText.includes('onlineUpgrade.rollingOutSupervisor'), true);
  assert.equal(topRollingText.includes('onlineUpgrade.observingSupervisor'), false);
  // Long image URL column is hidden on top layer until technical details are expanded!
  const topTables = findTables(topTree);
  assert.equal(topTables.length, 0);
  assert.match(topRollingText, /one[\s\S]*onlineUpgrade.statusUpgrading/);
  assert.doesNotMatch(topRollingText, /registry.invalid|onlineUpgrade.statusCompleted/);

  f.page.state.showRolloutDetails = true;
  const expandedTree = f.page.render();
  const expandedTables = findTables(expandedTree);
  assert.equal(expandedTables.some(tbl => tbl.props.columns.some(col => col.dataIndex === 'target_image')), true);
  assert.equal(expandedTables.some(tbl => tbl.props.dataSource.some(row => row.target_image === 'registry.invalid/api:v6.13.0')), true);

  // Transition to Observing with 4/4 Completed -> now shows observingSupervisor!
  f.page.state.showRolloutDetails = false;
  supPhase = 'Observing';
  compStatus = 'Completed';
  await f.page.poll(); await settle();
  assert.equal(f.page.state.rollout.rollingOutSupervisor, false);
  assert.equal(f.page.state.rollout.observingSupervisor, true);
  const obsText = collectText(f.page.render()).join('\n');
  assert.equal(obsText.includes('onlineUpgrade.observingSupervisor'), true);
});

test('AbortedBeforeCutover freezes timer, syncs server abort, shows Chinese top-layer reason without raw URLs or 4x mismatch noise, and returns cleanly', async () => {
  const mkRec = () => receipt(undefined, data => {
    data.upgrade_record = { record_id: 'rec-abort-1' };
    data.regions[0].upgrade_id = 'upg-ab-1';
    data.regions[0].watchdog_status = 'launched';
    data.regions[1].upgrade_id = 'upg-ab-2';
    data.regions[1].watchdog_status = 'launched';
  });
  const f = await submitted({
    versionsReply: () => ({ response_data: ['v6.13.0', 'v6.13.1'] }),
    reply: payload => {
      if (payload.operation === 'start') return mkRec();
      if (payload.operation === 'status') {
        return {
          _code: 200,
          response_data: {
            code: 200,
            data: {
              list: Object.entries(payload.regionPlan.targets).map(([name, target_image]) => ({
                name,
                target_image,
                status: 'Failed',
                progress: 0,
                message: 'Component desired image does not match the requested upgrade target',
                pod_images: []
              })),
              target_planning: status(payload.regionPlan, 'Upgrading').response_data.data.target_planning,
              supervisor_state: {
                upgrade_id: payload.region === 'one' ? 'upg-ab-1' : 'upg-ab-2',
                phase: 'AbortedBeforeCutover',
                old_version_available: true,
                failure_reason: '切换前基线健康检查未通过: core API endpoint failed: core API response invalid: invalid JSON payload (http://rbd-app-ui.rbd-system.svc:7070/console/users/details)'
              }
            }
          }
        };
      }
      if (payload.operation === 'recordUpdate') {
        return { _code: 200, response_data: { code: 200, data: { success: true } } };
      }
      return {};
    }
  });

  const timersBefore = f.timers.length;
  await f.page.poll(); await settle();
  assert.equal(f.page.state.rollout.phase, 'aborted');
  assert.equal(f.page.state.rollout.abortedBeforeCutover, true);
  assert.equal(typeof f.page.state.rollout.finishedAt, 'number');
  assert.equal(f.timers.length, timersBefore);

  // Synced abort with matching record_id to server
  const abortSync = f.calls.find(c => c.operation === 'recordUpdate' && c.action === 'abort');
  assert.ok(abortSync);
  assert.equal(abortSync.recordId, 'rec-abort-1');

  // Top layer: Chinese reason only, ZERO raw English service URLs, ZERO long image strings, ZERO 4x mismatch noise!
  const topText = collectText(f.page.render()).join('\n');
  assert.equal(topText.includes('onlineUpgrade.abortedCardTitle'), true);
  assert.equal(topText.includes('onlineUpgrade.abortedCardImpact'), true);
  assert.equal(topText.includes('onlineUpgrade.returnToVersionList'), true);
  assert.equal(topText.includes('onlineUpgrade.reasonCoreApiCheckFailed'), true);
  assert.equal(topText.includes('http://rbd-app-ui.rbd-system.svc:7070'), false);
  assert.equal(topText.includes('invalid JSON payload'), false);
  assert.equal(topText.includes('desired image does not match'), false);
  assert.equal(topText.includes('registry.invalid/api:v6.13.0'), false);

  // Tech details collapsed by default; expanding shows full image column & watchdog diagnostic
  f.page.state.showRolloutDetails = true;
  const detailTree = f.page.render();
  const detailText = collectText(detailTree).join('\n');
  assert.match(detailText, /onlineUpgrade.phaseAborted/);
  assert.doesNotMatch(detailText, /AbortedBeforeCutover|看门狗阶段/);
  const findTables2 = (node, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach(item => findTables2(item, out)); return out; }
    if (node.props && Array.isArray(node.props.columns) && Array.isArray(node.props.dataSource)) out.push(node);
    if (node.props && node.props.children) findTables2(node.props.children, out);
    return out;
  };
  const detailTables = findTables2(detailTree);
  assert.equal(detailTables.some(tbl => tbl.props.columns.some(col => col.dataIndex === 'target_image')), true);

  // Return to version list clears local cache and never fakes completion
  f.page.archiveAbortedRecord(); await settle();
  assert.equal(f.page.state.rollout, null);
  assert.equal(f.page.state.completedBannerVersion, '');
  assert.equal(f.values.get(f.page.storageKey()), undefined);
});

test('auto-polling recovers from transient 502 Console restart and stalled fetchRainbondInfo without manual click', async () => {
  let step = 0;
  let dropRainbondInfo = false;
  let liveVer = 'v6.12.0';
  const mkRec = () => receipt(undefined, data => {
    data.regions[0].upgrade_id = 'upg-rec-1';
    data.regions[0].watchdog_status = 'launched';
    data.regions[1].upgrade_id = 'upg-rec-2';
    data.regions[1].watchdog_status = 'launched';
  });

  const f = pageFixture({
    rainbondInfo: { version: { value: 'v6.12.0' } },
    reply: payload => {
      if (payload.operation === 'start') return mkRec();
      if (payload.operation === 'status') {
        if (step === 1) {
          return { __onlineUpgradeRequestFailure: true, _code: 502, status_code: 502 };
        }
        return status(payload.regionPlan, 'Completed', data => {
          data.supervisor_state = {
            upgrade_id: payload.region === 'one' ? 'upg-rec-1' : 'upg-rec-2',
            phase: 'Completed',
            old_version_available: false
          };
        });
      }
      if (payload.operation === 'recordUpdate') {
        return { _code: 200, response_data: { code: 200, data: { success: true } } };
      }
      return {};
    }
  });
  const origDispatch = f.page.props.dispatch;
  f.page.props.dispatch = action => {
    if (action.type === 'global/fetchRainbondInfo') {
      if (dropRainbondInfo) {
        // Simulate a dropped dva effect that never calls callback or handleError!
        return;
      }
      if (action.callback) action.callback({ version: { value: liveVer } });
      return;
    }
    return origDispatch(action);
  };

  await f.page.start('v6.13.0'); await settle();

  // Step 1: Console restarts and status returns HTTP 502 -> reconnecting=true AND schedules auto-retry!
  step = 1;
  const timersBefore502 = f.timers.length;
  await f.page.poll(); await settle();
  assert.equal(f.page.state.rollout.phase, 'pending');
  assert.equal(f.page.state.reconnecting, true);
  assert.equal(f.timers.length, timersBefore502 + 1);

  // Step 2: Console comes back with Completed, but fetchRainbondInfo silently drops ->
  // guard timer fires (no infinite hang!), enters verifyingPlatformVersion & auto-schedules retry!
  step = 2;
  dropRainbondInfo = true;
  const pollPromise = f.timers[f.timers.length - 1]();
  await settle();
  // Fire the bounded 8s guard timer queued inside fetchFreshPlatformVersion
  assert.equal(f.timers.length > timersBefore502 + 1, true);
  f.timers[f.timers.length - 1]();
  await pollPromise; await settle();
  assert.equal(f.page.state.rollout.phase, 'pending');
  assert.equal(f.page.state.verifyingPlatformVersion, true);
  assert.equal(f.page.state.reconnecting, true);

  // Step 3: Next scheduled auto-poll sees new version v6.13.0 -> automatically completes WITHOUT manual click!
  dropRainbondInfo = false;
  liveVer = 'v6.13.0';
  await f.timers[f.timers.length - 1](); await settle();
  assert.equal(f.page.state.rollout.phase, 'completed');
  assert.equal(f.page.state.verifiedPlatformVersion, 'v6.13.0');
  assert.equal(f.values.get(f.page.storageKey()), undefined);
});

test('confirmRetryFailed pins modal-confirmed regions, recordId and batchId (including server restore) and forwards headers via service', async () => {
  let dialog = null;
  const fixture = pageFixture({
    formatMessage: ({ id }, params = {}) => (params && params.regions ? `${id}:${params.regions}` : id),
    antd: { Modal: { confirm: options => { dialog = options; } } },
    reply: payload => {
      if (payload.operation === 'retryFailed') {
        return {
          __onlineUpgradeRequestFailure: true,
          _code: 409,
          status_code: 409,
          response_data: {
            code: 409,
            msg_show: '当前升级任务的执行批次已变化，请刷新页面核实最新结果后重新确认'
          }
        };
      }
      return {};
    }
  });
  const basePlan = plan();
  const initialRollout = {
    recordId: 'rec-confirm-1',
    submissionBatchId: 'batch-round-1',
    version: 'v6.13.3',
    targets,
    expectedRegionNames: ['one', 'two'],
    plan: basePlan,
    regions: [
      {
        ...basePlan.regions[0],
        success: true,
        components: Object.entries(basePlan.regions[0].targets).map(([name, target_image]) => ({ name, target_image, status: 'Completed' }))
      },
      {
        ...basePlan.regions[1],
        success: false,
        error: 'ImagePullBackOff',
        components: Object.entries(basePlan.regions[1].targets).map(([name, target_image]) => ({ name, target_image, status: 'Failed' }))
      }
    ],
    phase: 'failed',
    rollbackHistory: [{ status: 'failed', message: 'initial rollback' }]
  };
  fixture.page.setState({ rollout: initialRollout, loading: false });

  // 1. Open confirmation modal when only cluster 'two' failed -> confirm sends regions=['two'], recordId='rec-confirm-1', batchId='batch-round-1'.
  fixture.page.confirmRetryFailed();
  assert.ok(dialog, 'expected Modal.confirm to open');
  assert.ok(String(dialog.content).includes('two'));
  assert.ok(!String(dialog.content).includes('one'));

  await dialog.onOk();
  await settle();
  const retryCalls = fixture.calls.filter(c => c.operation === 'retryFailed');
  assert.equal(retryCalls.length, 1);
  assert.deepEqual(Array.from(retryCalls[0].regions), ['two']);
  assert.equal(retryCalls[0].recordId, 'rec-confirm-1');
  assert.equal(retryCalls[0].batchId, 'batch-round-1');
  assert.ok(fixture.page.state.error.includes('执行批次已变化'));

  // 2. If rollout changes while the modal is open, confirming stale dialog sends ZERO requests.
  dialog = null;
  fixture.page.confirmRetryFailed();
  assert.ok(dialog);
  fixture.page.setState({
    rollout: {
      ...initialRollout,
      submissionBatchId: 'batch-round-2',
      regions: initialRollout.regions.map(r => ({ ...r, success: false }))
    }
  });
  await dialog.onOk();
  await settle();
  assert.equal(fixture.calls.filter(c => c.operation === 'retryFailed').length, 1);

  // 3. Restoring a partial_failed record from GET /console/update/record preserves submission.batch_id into retry dialog.
  let restoreDialog = null;
  const restoredPlan = plan();
  const partialReceipt = receipt(restoredPlan, data => {
    data.success = false;
    data.regions[1].success = false;
    data.regions[1].error = 'B failed';
  });
  const restoreFixture = pageFixture({
    formatMessage: ({ id }, params = {}) => (params && params.regions ? `${id}:${params.regions}` : id),
    antd: { Modal: { confirm: options => { restoreDialog = options; } } },
    reply: payload => {
      if (payload.operation === 'record') {
        const rec = {
          record_id: 'rec-restored-1',
          version: 'v6.13.3',
          status: 'partial_failed',
          original_targets: targets,
          expected_regions: ['one', 'two'],
          plan: restoredPlan,
          submission: { batch_id: 'batch-from-server-1', success: false, regions: partialReceipt.response_data.data.regions },
          submission_receipt: partialReceipt,
          recovery_policy: { can_retry_failed_regions: true, failed_regions: ['two'] }
        };
        return { response_data: { code: 200, data: { record: rec, bean: rec } } };
      }
      if (payload.operation === 'images') return { response_data: targets };
      if (payload.operation === 'retryFailed') {
        return {
          __onlineUpgradeRequestFailure: true,
          _code: 409,
          status_code: 409,
          response_data: { code: 409, msg_show: 'batch mismatch' }
        };
      }
      return {};
    }
  });
  restoreFixture.page.setState({ loading: false });
  await restoreFixture.page.restore();
  await settle();
  assert.equal(restoreFixture.page.state.rollout.recordId, 'rec-restored-1');
  assert.equal(restoreFixture.page.state.rollout.submissionBatchId, 'batch-from-server-1');
  restoreFixture.page.confirmRetryFailed();
  assert.ok(restoreDialog, 'expected restored partial_failed rollout to open retry dialog');
  await restoreDialog.onOk();
  await settle();
  const restoredRetry = restoreFixture.calls.filter(c => c.operation === 'retryFailed');
  assert.equal(restoredRetry.length, 1);
  assert.equal(restoredRetry[0].recordId, 'rec-restored-1');
  assert.equal(restoredRetry[0].batchId, 'batch-from-server-1');
  assert.deepEqual(Array.from(restoredRetry[0].regions), ['two']);

  // 3b. Refreshing a browser whose localStorage holds an older batch syncs to the server's newer batch_id.
  let refreshedDialog = null;
  const refreshedFixture = pageFixture({
    values: restoreFixture.values,
    formatMessage: ({ id }, params = {}) => (params && params.regions ? `${id}:${params.regions}` : id),
    antd: { Modal: { confirm: options => { refreshedDialog = options; } } },
    reply: payload => {
      if (payload.operation === 'record') {
        const rec = {
          record_id: 'rec-restored-1',
          version: 'v6.13.3',
          status: 'partial_failed',
          original_targets: targets,
          expected_regions: ['one', 'two'],
          plan: restoredPlan,
          submission: { batch_id: 'batch-from-server-2', success: false, regions: partialReceipt.response_data.data.regions },
          submission_receipt: partialReceipt,
          recovery_policy: { can_retry_failed_regions: true, failed_regions: ['two'] }
        };
        return { response_data: { code: 200, data: { record: rec, bean: rec } } };
      }
      if (payload.operation === 'images') return { response_data: targets };
      if (payload.operation === 'retryFailed') {
        return receipt(restoredPlan, data => {
          data.upgrade_record = { record_id: 'rec-restored-1', submission: { batch_id: 'batch-from-server-3' } };
        });
      }
      return {};
    }
  });
  refreshedFixture.page.setState({ loading: false });
  await refreshedFixture.page.restore();
  await settle();
  assert.equal(refreshedFixture.page.state.rollout.submissionBatchId, 'batch-from-server-2');
  refreshedFixture.page.confirmRetryFailed();
  assert.ok(refreshedDialog, 'expected refreshed partial_failed rollout to open retry dialog');
  await refreshedDialog.onOk();
  await settle();
  const refreshedRetry = refreshedFixture.calls.filter(c => c.operation === 'retryFailed');
  assert.equal(refreshedRetry.length, 1);
  assert.equal(refreshedRetry[0].recordId, 'rec-restored-1');
  assert.equal(refreshedRetry[0].batchId, 'batch-from-server-2');
  assert.deepEqual(Array.from(refreshedRetry[0].regions), ['two']);

  // 4. Verify src/services/onlineUpgrade.js forwards X-Upgrade-Record-Id, X-Upgrade-Batch-Id, and X-Upgrade-Retry-Regions.
  const serviceSrc = fs.readFileSync(path.join(__dirname, '../../services/onlineUpgrade.js'), 'utf8');
  const transpiled = babel.transformSync(serviceSrc, {
    filename: 'onlineUpgrade.service.js',
    babelrc: false,
    configFile: false,
    presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' }, modules: 'commonjs' }]]
  }).code;
  const httpCalls = [];
  const svcExports = {};
  const svcModule = { exports: svcExports };
  vm.runInNewContext(transpiled, {
    module: svcModule,
    exports: svcExports,
    require: id => {
      if (id === '../../config/api.config') return { __esModule: true, default: { baseUrl: 'https://console.example.invalid' } };
      if (id === '../utils/request') {
        return {
          __esModule: true,
          default: async (url, opts) => {
            httpCalls.push({ url, opts });
            return { code: 200, data: { success: true } };
          }
        };
      }
      if (id === '../utils/upgradeProtocol') return require('../../utils/upgradeProtocol');
      return require(id);
    }
  });
  await svcModule.exports.requestOnlineUpgrade({
    operation: 'retryFailed',
    version: 'v6.13.3',
    targets,
    regions: ['two'],
    recordId: 'rec-confirm-1',
    batchId: 'batch-round-1'
  });
  assert.equal(httpCalls.length, 1);
  assert.equal(httpCalls[0].url, 'https://console.example.invalid/console/update?retry_failed_only=true');
  assert.equal(httpCalls[0].opts.headers['X-Upgrade-Retry-Failed'], 'true');
  assert.equal(httpCalls[0].opts.headers['X-Upgrade-Version'], 'v6.13.3');
  assert.equal(httpCalls[0].opts.headers['X-Upgrade-Record-Id'], 'rec-confirm-1');
  assert.equal(httpCalls[0].opts.headers['X-Upgrade-Batch-Id'], 'batch-round-1');
  assert.equal(httpCalls[0].opts.headers['X-Upgrade-Retry-Regions'], 'two');
  assert.deepEqual(JSON.parse(httpCalls[0].opts.data), targets);
});
