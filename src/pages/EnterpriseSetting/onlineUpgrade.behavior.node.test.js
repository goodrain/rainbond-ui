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
    if (name === 'antd') return {};
    if (name === 'dva') return { connect: () => Component => Component };
    if (name === 'react-markdown') return () => null;
    if (name === '@/utils/intl') return { formatMessage: ({ id }) => id };
    if (name === '../../utils/global') return { getCurrEnterpriseId: () => 'fixture-enterprise' };
    if (name === '../../utils/upgradeProtocol') return protocol;
    if (name === './onlineUpgradeRegions') return regions;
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
