const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const {
  validUpgradeTargets,
  validOnlineUpgradeTargets,
  validateUpgradePlan,
  normalizeUpgradeSubmission,
  normalizeUpgradeStatus,
  updateUpgradeRegionSnapshot,
  isUpgradeComplete
} = require('./upgradeProtocol');

const targets = { 'rbd-api': 'registry.local/api:v6.13.0', 'rbd-worker': 'registry.local/worker:v6.13.0', 'rbd-chaos': 'registry.local/chaos:v6.13.0' };
const expectedRegions = ['first', 'last'];
function accepted(name, actualTargets = targets) {
  return { name, target_image: actualTargets[name], status: 'Accepted', generation: 3, message: '' };
}
function completed(name, actualTargets = targets) {
  return {
    name, target_image: actualTargets[name], status: 'Completed', generation: 3, observed_generation: 3, progress: 100,
    pod_images: [{ pod_name: `${name}-new`, container_name: name, image: actualTargets[name], runtime_image: actualTargets[name], image_id: 'containerd://sha256:' + 'b'.repeat(64), ready: true }]
  };
}
function submission(originalTargets = targets) {
  return { code: 200, data: {
    plan_version: 1, expected_regions: [...expectedRegions], success: true,
    regions: expectedRegions.map(region_name => ({ region_name, namespace: 'rbd-system', phase: 'submit', success: true, targets: { ...originalTargets }, omitted_components: [],
      components: Object.keys(originalTargets).map(name => accepted(name, originalTargets)), error: '' }))
  } };
}
function preview(originalTargets = targets) {
  const response = submission(originalTargets);
  response.data.regions.forEach(region => { region.phase = 'planned'; region.components = []; });
  return response;
}
function status(actualTargets = targets) {
  return { code: 200, data: { success: true, list: Object.keys(actualTargets).map(name => completed(name, actualTargets)) } };
}

for (const invalid of [undefined, null, {}, [], { api: '' }, { '../api': 'repo:v1' }, { api: ' repo:v1' }, { api: 'https://registry.local/api:v1' }]) {
  test(`invalid upgrade target map fails closed: ${JSON.stringify(invalid)}`, () => {
    assert.equal(validUpgradeTargets(invalid), false);
    assert.equal(normalizeUpgradeSubmission(submission(), invalid, expectedRegions).success, false);
    assert.equal(normalizeUpgradeStatus(status(), invalid).completed, false);
  });
}

test('accepts the Console envelope and the shared request helper unwrapped result', () => {
  const envelope = submission();
  assert.equal(normalizeUpgradeSubmission(envelope, targets, expectedRegions).success, true);
  assert.equal(normalizeUpgradeSubmission({ ...envelope.data, _code: 200, response_data: envelope }, targets, expectedRegions).success, true);
});

test('a structured HTTP 502 retains failed region and component details', () => {
  const envelope = submission();
  envelope.code = 502;
  envelope.data.success = false;
  envelope.data.regions[1].success = false;
  envelope.data.regions[1].components[1].status = 'Failed';
  envelope.data.regions[1].components[1].message = 'patch denied';
  const result = normalizeUpgradeSubmission({ __onlineUpgradeRequestFailure: true, status_code: 502, response_data: envelope }, targets, expectedRegions);
  assert.equal(result.success, false);
  assert.equal(result.regions[1].components[1].message, 'patch denied');
  assert.ok(result.errors.some(error => error.includes('last') && error.includes('patch denied')));
});

for (const mutation of [
  response => { delete response.data.success; },
  response => { response.data.regions = []; },
  response => { response.data.regions[1] = response.data.regions[0]; },
  response => { response.data.regions[0].components = []; },
  response => { response.data.regions[0].components.push(null); },
  response => { response.data.regions[0].components[0].target_image = 'registry.local/api:v6.12.0'; },
  response => { response.data.regions[0].components[0].status = 'Completed'; },
  response => { response.data.regions[0].components[1] = response.data.regions[0].components[0]; }
]) {
  test(`malformed or incomplete acceptance cannot start success: ${mutation.toString()}`, () => {
    const response = submission();
    mutation(response);
    assert.equal(normalizeUpgradeSubmission(response, targets, expectedRegions).success, false);
  });
}

test('all requested target rows with generation and Pod evidence can complete', () => {
  const result = normalizeUpgradeStatus(status(), targets);
  assert.equal(result.success, true);
  assert.equal(result.completed, true);
  assert.equal(result.components.length, 3);
});

for (const mutation of [
  response => { response.data.list = []; },
  response => { response.data.list.pop(); },
  response => { response.data.list[1] = response.data.list[0]; },
  response => { response.data.list[0].target_image = 'registry.local/api:v6.12.0'; },
  response => { delete response.data.list[0].generation; },
  response => { response.data.list[0].progress = 99; },
  response => { response.data.list[0].observed_generation = 2; },
  response => { response.data.list[0].pod_images = []; },
  response => { response.data.list[0].pod_images[0].image_id = ''; },
  response => { response.data.list[0].pod_images[0].ready = false; },
  response => { response.data.list[0].pod_images[0].image = 'registry.local/api:v6.12.0'; },
  response => { response.data.list[0].pod_images[0].runtime_image = 'registry.local/api:v6.12.0'; },
  response => { response.data.list[0].status = 'Upgrading'; },
  response => { response.data.list[0].status = 'Failed'; response.data.list[0].message = 'image pull failed'; }
]) {
  test(`unverified or unfinished rollout never completes: ${mutation.toString()}`, () => {
    const response = status();
    mutation(response);
    const result = normalizeUpgradeStatus(response, targets);
    assert.equal(result.completed, false);
    assert.ok(result.error || result.components.some(component => component.message));
  });
}

test('a runtime digest that cannot be bound to the requested tag remains unverified', () => {
  const response = status();
  response.data.list[0].pod_images[0].runtime_image = 'registry.local/api@sha256:' + 'a'.repeat(64);
  assert.equal(normalizeUpgradeStatus(response, targets).completed, false);
});

test('Docker registry aliases and tag plus digest normalize to the same image identity', () => {
  for (const [target, image, runtimeImage] of [
    ['ubuntu', 'docker.io/library/ubuntu:latest', 'index.docker.io/library/ubuntu:latest'],
    ['rainbond/api:v6.13.0', 'docker.io/rainbond/api:v6.13.0', 'index.docker.io/rainbond/api:v6.13.0'],
    ['registry.local/api:v6.13.0@sha256:' + 'a'.repeat(64), 'registry.local/api@sha256:' + 'a'.repeat(64), 'registry.local/api:v6.13.0@sha256:' + 'a'.repeat(64)]
  ]) {
    const response = status();
    const requested = { ...targets, 'rbd-api': target };
    response.data.list[0].target_image = target;
    response.data.list[0].pod_images[0].image = image;
    response.data.list[0].pod_images[0].runtime_image = runtimeImage;
    assert.equal(normalizeUpgradeStatus(response, requested).completed, true);
  }
});

test('a failed poll invalidates a previously completed region without mutating prior snapshots', () => {
  let snapshots = updateUpgradeRegionSnapshot({}, 'first', status(), targets);
  snapshots = updateUpgradeRegionSnapshot(snapshots, 'last', status(), targets);
  assert.equal(isUpgradeComplete(['first', 'last'], snapshots, targets), true);
  const failed = updateUpgradeRegionSnapshot(snapshots, 'last', undefined, targets);
  assert.equal(isUpgradeComplete(['first', 'last'], failed, targets), false);
  assert.equal(failed.last.success, false);
  assert.equal(failed.last.components.length, 0);
  assert.equal(snapshots.last.completed, true);
});

test('empty, missing, duplicate regions and lost target map cannot complete', () => {
  const snapshots = updateUpgradeRegionSnapshot({}, 'first', status(), targets);
  for (const regions of [[], ['first', 'last'], ['first', 'first']]) {
    assert.equal(isUpgradeComplete(regions, snapshots, targets), false);
  }
  assert.equal(isUpgradeComplete(['first'], snapshots, undefined), false);
  assert.equal(isUpgradeComplete(['first'], snapshots, { 'rbd-api': 'registry.local/api:v6.14.0' }), false);
});

function serviceHarness(request) {
  const babel = require('@umijs/deps/compiled/babel/core');
  const filename = path.join(__dirname, '../services/onlineUpgrade.js');
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }]]
  });
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: name => {
      if (name === '../../config/api.config') return { default: { baseUrl: '' }, __esModule: true };
      if (name === '../utils/request') return { default: request, __esModule: true };
      if (name === '../utils/upgradeProtocol') return { validOnlineUpgradeTargets, validateUpgradePlan };
      throw new Error(`unexpected import: ${name}`);
    }
  }, { filename });
  return exports;
}

test('online service preserves 502 body even when the shared request helper returns undefined', async () => {
  const envelope = submission();
  envelope.code = 502;
  envelope.data.success = false;
  const service = serviceHarness(async (url, options) => {
    if (options.method === 'get') return preview();
    assert.equal(url, '/console/update');
    assert.equal(options.showLoading, false);
    assert.equal(options.showMessage, false);
    options.handleError({ response: { status: 502, data: envelope }, config: { Authorization: 'PRIVATE_SENTINEL' } });
    return undefined;
  });
  const response = await service.submitOnlineUpgrade(targets, expectedRegions);
  assert.equal(response.__onlineUpgradeRequestFailure, true);
  assert.equal(response.status_code, 502);
  assert.equal(response.response_data, envelope);
  assert.equal(JSON.stringify(response).includes('PRIVATE_SENTINEL'), false);
  assert.equal(normalizeUpgradeSubmission(response, targets, expectedRegions).success, false);
});

test('online service forwards target binding on status and dispatches known operations', async () => {
  const calls = [];
  const service = serviceHarness(async (url, options) => { calls.push({ url, options }); return { list: [], _code: 200 }; });
  await service.requestOnlineUpgrade({ operation: 'status', region: 'west', targets });
  assert.equal(calls[0].url, '/console/update/regions/west/status');
  assert.deepEqual(JSON.parse(calls[0].options.params.targets), targets);
  await service.requestOnlineUpgrade({ operation: 'images', version: 'v6.13.0-release' });
  assert.equal(calls[1].url, '/console/update/versions/v6.13.0-release/images');
  const result = await service.requestOnlineUpgrade({ operation: 'unknown' });
  assert.equal(result.__onlineUpgradeRequestFailure, true);
  assert.equal(calls.length, 2);
});

test('online service converts network/rejection/empty responses to explicit failures', async () => {
  for (const request of [async () => undefined, async () => { throw new Error('PRIVATE_SENTINEL'); }]) {
    const result = await serviceHarness(request).submitOnlineUpgrade(targets, expectedRegions);
    assert.equal(result.__onlineUpgradeRequestFailure, true);
    assert.equal(JSON.stringify(result).includes('PRIVATE_SENTINEL'), false);
  }
});

test('versioned upgrade plans require the trusted complete region set', () => {
  const original = { ...targets, 'rbd-chaos': 'registry.local/chaos:v6.13.0', 'rbd-app-ui': 'registry.local/ui:v6.13.0' };
  const plan = { plan_version: 1, expected_regions: ['first', 'last'], regions: ['first', 'last'].map(region_name => ({ region_name, namespace: 'rbd-system', targets: { ...original }, omitted_components: [] })) };
  const { validateUpgradePlan } = require('./upgradeProtocol');
  assert.equal(validateUpgradePlan(plan, original, ['first', 'last']).success, true);
  assert.equal(validateUpgradePlan(plan, original, ['first']).success, false);
});

const originalWithUI = { ...targets, 'rbd-app-ui': 'registry.local/ui:v6.13.0' };
const clone = value => JSON.parse(JSON.stringify(value));
function optionalUISubmission() {
  const response = submission(originalWithUI);
  const external = response.data.regions[1];
  delete external.targets['rbd-app-ui'];
  external.omitted_components = [{ name: 'rbd-app-ui', reason: 'not_managed_in_region' }];
  external.components = Object.keys(external.targets).map(name => accepted(name, external.targets));
  return response;
}
function optionalUIPreview() {
  const response = optionalUISubmission();
  response.data.regions.forEach(region => { region.phase = 'planned'; region.components = []; });
  return response;
}
function planningFor(region) {
  return { protocol_version: 1, namespace: region.namespace, components: ['rbd-api', 'rbd-worker', 'rbd-chaos', 'rbd-app-ui', ...(Object.hasOwn(region.targets, 'rbd-mq') ? ['rbd-mq'] : [])].map(name => ({
    name, cr_present: name !== 'rbd-app-ui' || !region.omitted_components.length,
    workload_present: name !== 'rbd-app-ui' || !region.omitted_components.length,
    ready: name !== 'rbd-app-ui' || !region.omitted_components.length
  })) };
}
function regionalStatus(region) {
  const response = status(region.targets);
  response.data.target_planning = planningFor(region);
  return response;
}

test('only the declared external UI is omitted, without a fabricated Accepted row', () => {
  const response = optionalUISubmission();
  const result = normalizeUpgradeSubmission(response, originalWithUI, expectedRegions);
  assert.equal(result.success, true);
  assert.equal(result.regions[0].components.length, 4);
  assert.equal(result.regions[1].components.length, 3);
  assert.equal(Object.hasOwn(result.regions[1].targets, 'rbd-app-ui'), false);
  assert.equal(result.regions[1].components.some(component => component.name === 'rbd-app-ui'), false);
  assert.deepEqual(result.plan, validateUpgradePlan(response.data, originalWithUI, expectedRegions).plan);
  assert.deepEqual(response, optionalUISubmission());
});

for (const mutation of [
  response => { delete response.data.plan_version; },
  response => { response.data.plan_version = '1'; },
  response => { response.data.plan_version = 2; },
  response => { delete response.data.expected_regions; },
  response => { response.data.expected_regions = ['first']; },
  response => { response.data.expected_regions.push('unknown'); },
  response => { response.data.expected_regions = ['first', 'first']; },
  response => { response.data.regions.pop(); },
  response => { response.data.regions.push({ ...response.data.regions[0], region_name: 'unknown' }); },
  response => { response.data.regions[1] = response.data.regions[0]; },
  response => { delete response.data.regions[0].targets; },
  response => { delete response.data.regions[0].omitted_components; },
  response => { delete response.data.regions[0].namespace; }
]) {
  test(`legacy or incomplete regional plan fails closed: ${mutation.toString()}`, () => {
    const response = optionalUISubmission();
    mutation(response);
    const result = normalizeUpgradeSubmission(response, originalWithUI, expectedRegions);
    assert.equal(result.success, false);
    assert.equal(result.plan, null);
    assert.ok(result.errors.length > 0);
  });
}

for (const expected of [undefined, [], ['first'], ['first', 'first'], ['first', 'last', 'unknown'], ['first', null]]) {
  test(`submission requires the trusted complete expected region list: ${JSON.stringify(expected)}`, () => {
    const result = normalizeUpgradeSubmission(optionalUISubmission(), originalWithUI, expected);
    assert.equal(result.success, false);
    assert.equal(result.plan, null);
  });
}

test('region order may differ while canonical membership remains exact', () => {
  const response = optionalUISubmission();
  response.data.expected_regions.reverse();
  response.data.regions.reverse();
  assert.equal(normalizeUpgradeSubmission(response, originalWithUI, expectedRegions).success, true);
});

for (const mutation of [
  region => { region.targets = {}; },
  region => { region.targets = []; },
  region => { region.targets['rbd-api'] = 'registry.local/api:v6.14.0'; },
  region => { delete region.targets['rbd-worker']; },
  region => { region.targets.extra = 'registry.local/extra:v1'; },
  region => { region.targets['rbd-app-ui'] = originalWithUI['rbd-app-ui']; },
  region => { region.omitted_components = null; },
  region => { region.omitted_components = []; },
  region => { region.omitted_components.push({ name: 'rbd-app-ui', reason: 'not_managed_in_region' }); },
  region => { region.omitted_components = [{ name: 'rbd-worker', reason: 'not_managed_in_region' }]; },
  region => { region.omitted_components = [{ name: 'unknown', reason: 'not_managed_in_region' }]; },
  region => { region.omitted_components = [{ name: 'rbd-app-ui', reason: 'not_found' }]; },
  region => { region.omitted_components = [{ name: 'rbd-app-ui', reason: 'not_managed_in_region', extra: true }]; },
  region => { region.omitted_components = [null]; },
  region => { region.namespace = '../other'; }
]) {
  test(`restored plan rejects changed images and unsupported omissions: ${mutation.toString()}`, () => {
    const response = optionalUISubmission();
    mutation(response.data.regions[1]);
    assert.equal(validateUpgradePlan(response.data, originalWithUI, expectedRegions).success, false);
    assert.equal(normalizeUpgradeSubmission(response, originalWithUI, expectedRegions).success, false);
  });
}

test('byte-exact images and requested-only components bind a plan', () => {
  const response = optionalUISubmission();
  response.data.regions[0].targets['rbd-api'] = 'docker.io/library/api:v6.13.0';
  assert.equal(validateUpgradePlan(response.data, originalWithUI, expectedRegions).success, false);
  const noOriginalUI = submission();
  noOriginalUI.data.regions[1].omitted_components = [{ name: 'rbd-app-ui', reason: 'not_managed_in_region' }];
  assert.equal(validateUpgradePlan(noOriginalUI.data, targets, expectedRegions).success, false);
  const unexpectedMQ = optionalUISubmission();
  unexpectedMQ.data.regions[1].targets['rbd-mq'] = 'registry.local/mq:v6.12.0';
  assert.equal(validateUpgradePlan(unexpectedMQ.data, originalWithUI, expectedRegions).success, false);
  for (const name of ['rbd-api', 'rbd-worker', 'rbd-chaos']) {
    const incomplete = { ...targets };
    delete incomplete[name];
    assert.equal(validUpgradeTargets(incomplete), true);
    assert.equal(validOnlineUpgradeTargets(incomplete), true);
    assert.equal(validateUpgradePlan(submission(incomplete).data, incomplete, expectedRegions).success, true);
    assert.equal(normalizeUpgradeStatus(status(incomplete), incomplete).completed, true);
  }
});

test('restoring a canonical semantic plan requires fresh regional polls before completion', () => {
  const receipt = optionalUISubmission();
  const validated = validateUpgradePlan(receipt.data, originalWithUI, expectedRegions);
  const plan = clone(validated.plan);
  assert.equal(validateUpgradePlan(plan, originalWithUI, expectedRegions).success, true);
  assert.equal(plan.regions.some(region => Object.hasOwn(region, 'components')), false);
  assert.equal(isUpgradeComplete(expectedRegions, {}, originalWithUI, plan), false);
  let snapshots = {};
  for (const region of plan.regions) {
    snapshots = updateUpgradeRegionSnapshot(snapshots, region.region_name, regionalStatus(region), region.targets, region);
  }
  assert.equal(isUpgradeComplete(expectedRegions, snapshots, originalWithUI, plan), true);
  assert.equal(isUpgradeComplete(expectedRegions, snapshots, originalWithUI), false, 'an omission cannot be inferred without the complete plan');
  const changed = clone(plan);
  changed.regions[1].namespace = 'other-system';
  assert.equal(isUpgradeComplete(expectedRegions, snapshots, originalWithUI, changed), false);
  const nextTargets = { ...originalWithUI, 'rbd-api': 'registry.local/api:v6.14.0' };
  assert.equal(isUpgradeComplete(expectedRegions, snapshots, nextTargets, plan), false);
  const failedPoll = updateUpgradeRegionSnapshot(snapshots, 'last', undefined, plan.regions[1].targets, plan.regions[1]);
  assert.equal(failedPoll.last.components.length, 0);
  assert.equal(isUpgradeComplete(expectedRegions, failedPoll, originalWithUI, plan), false);
  const unknownPoll = updateUpgradeRegionSnapshot(snapshots, 'unknown', regionalStatus(plan.regions[1]), plan.regions[1].targets, plan.regions[1]);
  assert.equal(unknownPoll.unknown.completed, false);
  assert.equal(isUpgradeComplete(expectedRegions, unknownPoll, originalWithUI, plan), false);
});

for (const mutate of [
  response => { delete response.data.target_planning; },
  response => { response.data.target_planning.protocol_version = 0; },
  response => { response.data.target_planning.namespace = 'other-system'; },
  response => { response.data.target_planning.components.pop(); },
  response => { response.data.target_planning.components[3] = response.data.target_planning.components[0]; },
  response => { response.data.target_planning.components[0].cr_present = false; },
  response => { response.data.target_planning.components[1].workload_present = false; },
  response => { response.data.target_planning.components[2].ready = 'true'; },
  response => { response.data.target_planning.components[3].cr_present = true; },
  response => { response.data.target_planning.components[3].workload_present = true; },
  response => { response.data.target_planning.components[3].ready = true; }
]) {
  test(`omitted UI completion requires fresh exact absence proof: ${mutate.toString()}`, () => {
    const region = validateUpgradePlan(optionalUISubmission().data, originalWithUI, expectedRegions).plan.regions[1];
    const response = regionalStatus(region);
    mutate(response);
    const result = normalizeUpgradeStatus(response, region.targets, region);
    assert.equal(result.success, false);
    assert.equal(result.completed, false);
    assert.equal(result.components.length, 0);
    assert.ok(result.error);
  });
}

test('fresh required readiness false keeps a rollout pending without fabricating Pod readiness', () => {
  const region = validateUpgradePlan(optionalUISubmission().data, originalWithUI, expectedRegions).plan.regions[1];
  const response = regionalStatus(region);
  response.data.target_planning.components[0].ready = false;
  const result = normalizeUpgradeStatus(response, region.targets, region);
  assert.equal(result.success, true);
  assert.equal(result.completed, false);
  assert.equal(result.components[0].status, 'Upgrading');
  assert.ok(result.components[0].progress < 100);
  assert.equal(result.target_planning.components[0].ready, false);
  const missingPod = regionalStatus(region);
  missingPod.data.list[0].pod_images = [];
  assert.equal(normalizeUpgradeStatus(missingPod, region.targets, region).completed, false);
  const fabricatedUI = regionalStatus(region);
  fabricatedUI.data.list.push(completed('rbd-app-ui', originalWithUI));
  assert.equal(normalizeUpgradeStatus(fabricatedUI, region.targets, region).completed, false);
});

test('managed UI still needs fresh presence/readiness and a mismatched actual map fails', () => {
  const region = validateUpgradePlan(optionalUISubmission().data, originalWithUI, expectedRegions).plan.regions[0];
  const response = regionalStatus(region);
  response.data.target_planning.components[3].ready = false;
  assert.equal(normalizeUpgradeStatus(response, region.targets, region).completed, false);
  response.data.target_planning.components[3].cr_present = false;
  assert.equal(normalizeUpgradeStatus(response, region.targets, region).success, false);
  assert.equal(normalizeUpgradeStatus(regionalStatus(region), targets, region).completed, false);
});

test('legacy full-map status ignores unknown topology extensions without allowing omitted targets', () => {
  const response = status();
  response.data.target_planning = { protocol_version: 100, future: 'unknown' };
  const result = normalizeUpgradeStatus(response, targets);
  assert.equal(result.completed, true);
  assert.equal(result.target_planning.future, 'unknown');
  const snapshots = { first: result, last: result };
  assert.equal(isUpgradeComplete(expectedRegions, snapshots, targets), true);
  assert.equal(isUpgradeComplete(expectedRegions, snapshots, originalWithUI), false);
});

test('per-region acceptance rejects a fabricated omitted UI or a missing required receipt', () => {
  const fabricated = optionalUISubmission();
  fabricated.data.regions[1].components.push(accepted('rbd-app-ui', originalWithUI));
  assert.equal(normalizeUpgradeSubmission(fabricated, originalWithUI, expectedRegions).success, false);
  const missing = optionalUISubmission();
  missing.data.regions[0].components.pop();
  assert.equal(normalizeUpgradeSubmission(missing, originalWithUI, expectedRegions).success, false);
  const partial = optionalUISubmission();
  partial.code = 502;
  partial.data.success = false;
  partial.data.regions[0].success = false;
  partial.data.regions[0].components[0].status = 'Failed';
  partial.data.regions[0].components[0].message = 'patch denied';
  const result = normalizeUpgradeSubmission(partial, originalWithUI, expectedRegions);
  assert.equal(result.success, false);
  assert.ok(result.plan, 'a real structured failure can retain independently valid target facts');
});

test('service previews before mutation and submits the unchanged original flat map', async () => {
  const calls = [];
  const service = serviceHarness(async (url, options) => {
    calls.push({ url, options });
    return options.method === 'get' && options.params.planning ? optionalUIPreview() : { _code: 200 };
  });
  await service.requestOnlineUpgrade({ operation: 'start', targets: originalWithUI, expectedRegionNames: expectedRegions });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.method, 'get');
  assert.equal(calls[0].options.params.planning, 'true');
  assert.equal(calls[1].options.method, 'post');
  assert.deepEqual(JSON.parse(calls[0].options.params.targets), originalWithUI);
  assert.deepEqual(JSON.parse(calls[1].options.data), originalWithUI);
  await service.requestOnlineUpgrade({ operation: 'status', region: 'first', targets: originalWithUI });
  await service.requestOnlineUpgrade({ operation: 'status', region: 'last', targets });
  assert.deepEqual(JSON.parse(calls[2].options.params.targets), originalWithUI);
  assert.deepEqual(JSON.parse(calls[3].options.params.targets), targets);
});

test('old, unavailable, incomplete or failed preview blocks POST without an automatic retry', async () => {
  for (const preview of [undefined, { _code: 404 }, { code: 200, data: { bean: {}, list: [] } },
    { ...optionalUISubmission(), code: 502 },
    { code: 200, data: { ...optionalUISubmission().data, plan_version: 0 } },
    { code: 200, data: { ...optionalUISubmission().data, expected_regions: ['first'] } },
    { code: 200, data: { ...optionalUISubmission().data, success: false } }]) {
    const calls = [];
    const service = serviceHarness(async (url, options) => { calls.push(options.method); return preview; });
    const result = await service.submitOnlineUpgrade(originalWithUI, expectedRegions);
    assert.equal(result.__onlineUpgradeRequestFailure, true);
    assert.deepEqual(calls, ['get']);
  }
  for (const [globalTargets, expected] of [[targets, undefined], [{ unknown: 'registry.local/unknown:v1' }, expectedRegions]]) {
    const calls = [];
    const result = await serviceHarness(async () => { calls.push('request'); }).submitOnlineUpgrade(globalTargets, expected);
    assert.equal(result.__onlineUpgradeRequestFailure, true);
    assert.equal(calls.length, 0);
  }
});

test('a valid preview followed by a lost POST receipt never invents acceptance or a committed plan', async () => {
  const calls = [];
  const service = serviceHarness(async (url, options) => {
    calls.push(options.method);
    return options.method === 'get' ? optionalUIPreview() : undefined;
  });
  const response = await service.submitOnlineUpgrade(originalWithUI, expectedRegions);
  const result = normalizeUpgradeSubmission(response, originalWithUI, expectedRegions);
  assert.deepEqual(calls, ['get', 'post']);
  assert.equal(response.__onlineUpgradeRequestFailure, true);
  assert.equal(result.success, false);
  assert.equal(result.plan, null);
  assert.equal(result.regions.length, 0);
});

const allRoleTargets = { ...originalWithUI, 'rbd-mq': 'registry.local/mq:v6.12.0' };
const supportedRoles = Object.keys(allRoleTargets);
for (let bits = 1; bits < 2 ** supportedRoles.length; bits += 1) {
  const requested = Object.fromEntries(supportedRoles.filter((_, index) => bits & (1 << index)).map(name => [name, allRoleTargets[name]]));
  test(`known role subset stays unchanged across preview, submit, poll and restore: ${Object.keys(requested).join(',')}`, async () => {
    assert.equal(validOnlineUpgradeTargets(requested), true);
    const receipt = submission(requested);
    const normalized = normalizeUpgradeSubmission(receipt, requested, expectedRegions);
    assert.equal(normalized.success, true);
    const plan = clone(normalized.plan);
    assert.equal(validateUpgradePlan(plan, requested, expectedRegions).success, true);
    let snapshots = {};
    for (const region of plan.regions) {
      assert.deepEqual(region.targets, requested);
      const response = regionalStatus(region);
      response.data.target_planning.components.forEach(component => {
        if (!Object.hasOwn(requested, component.name)) {
          component.cr_present = false;
          component.workload_present = false;
          component.ready = false;
        }
      });
      assert.equal(normalizeUpgradeStatus(response, requested, region).completed, true);
      snapshots = updateUpgradeRegionSnapshot(snapshots, region.region_name, response, requested, region);
    }
    assert.equal(isUpgradeComplete(expectedRegions, snapshots, requested, plan), true);
    const calls = [];
    const service = serviceHarness(async (url, options) => {
      calls.push({ url, options });
      return options.method === 'get' ? preview(requested) : receipt;
    });
    const response = await service.submitOnlineUpgrade(requested, expectedRegions);
    assert.equal(normalizeUpgradeSubmission(response, requested, expectedRegions).success, true);
    assert.deepEqual(calls.map(call => call.options.method), ['get', 'post']);
    assert.deepEqual(JSON.parse(calls[0].options.params.targets), requested);
    assert.deepEqual(JSON.parse(calls[1].options.data), requested);
    const requestedPlatformRole = ['rbd-api', 'rbd-worker', 'rbd-chaos', 'rbd-mq'].find(name => Object.hasOwn(requested, name));
    if (requestedPlatformRole) {
      const changed = clone(plan);
      delete changed.regions[0].targets[requestedPlatformRole];
      assert.equal(validateUpgradePlan(changed, requested, expectedRegions).success, false);
    }
  });
}

test('UI-only absent region has NO_APPLICABLE_TARGETS and never completes or posts', async () => {
  const requested = { 'rbd-app-ui': originalWithUI['rbd-app-ui'] };
  const receipt = submission(requested);
  const external = receipt.data.regions[1];
  external.targets = {};
  external.omitted_components = [{ name: 'rbd-app-ui', reason: 'not_managed_in_region' }];
  external.components = [];
  const validated = validateUpgradePlan(receipt.data, requested, expectedRegions);
  assert.equal(validated.success, false);
  assert.equal(validated.plan, null);
  assert.ok(validated.errors.some(error => error.includes('NO_APPLICABLE_TARGETS')));
  assert.equal(normalizeUpgradeSubmission(receipt, requested, expectedRegions).success, false);
  assert.equal(normalizeUpgradeStatus(regionalStatus(external), {}, external).completed, false);
  const calls = [];
  const service = serviceHarness(async (url, options) => { calls.push(options.method); return receipt; });
  const response = await service.submitOnlineUpgrade(requested, expectedRegions);
  assert.equal(response.__onlineUpgradeRequestFailure, true);
  assert.deepEqual(calls, ['get']);
});

test('API plus external UI projects only UI out and preserves fresh requested-role binding', async () => {
  const requested = { 'rbd-api': targets['rbd-api'], 'rbd-app-ui': originalWithUI['rbd-app-ui'] };
  const receipt = submission(requested);
  const external = receipt.data.regions[1];
  delete external.targets['rbd-app-ui'];
  external.omitted_components = [{ name: 'rbd-app-ui', reason: 'not_managed_in_region' }];
  external.components = [accepted('rbd-api', requested)];
  const normalized = normalizeUpgradeSubmission(receipt, requested, expectedRegions);
  assert.equal(normalized.success, true);
  const plan = clone(normalized.plan);
  let snapshots = {};
  for (const region of plan.regions) {
    const response = regionalStatus(region);
    response.data.target_planning.components.filter(component => ['rbd-worker', 'rbd-chaos'].includes(component.name)).forEach(component => {
      component.cr_present = false;
      component.workload_present = false;
      component.ready = false;
    });
    snapshots = updateUpgradeRegionSnapshot(snapshots, region.region_name, response, region.targets, region);
  }
  assert.equal(isUpgradeComplete(expectedRegions, snapshots, requested, plan), true);
  const previewReceipt = clone(receipt);
  previewReceipt.data.regions.forEach(region => { region.phase = 'planned'; region.components = []; });
  const calls = [];
  const service = serviceHarness(async (url, options) => { calls.push(options); return options.method === 'get' ? previewReceipt : receipt; });
  const response = await service.submitOnlineUpgrade(requested, expectedRegions);
  assert.equal(normalizeUpgradeSubmission(response, requested, expectedRegions).success, true);
  assert.deepEqual(JSON.parse(calls[1].data), requested);
});

test('requested MQ has exact explicit metadata while unknown or missing roles fail safely', () => {
  const plan = validateUpgradePlan(submission(allRoleTargets).data, allRoleTargets, expectedRegions).plan;
  const region = plan.regions[0];
  assert.equal(normalizeUpgradeStatus(regionalStatus(region), region.targets, region).completed, true);
  for (const mutate of [
    metadata => { metadata.components.pop(); },
    metadata => { metadata.components[4].name = 'unknown'; },
    metadata => { metadata.components[4] = metadata.components[0]; },
    metadata => { metadata.components[4].cr_present = false; },
    metadata => { metadata.components[4].ready = 'true'; },
    metadata => { metadata.components[0].unexpected = true; }
  ]) {
    const response = regionalStatus(region);
    mutate(response.data.target_planning);
    assert.equal(normalizeUpgradeStatus(response, region.targets, region).success, false);
  }
  const unrequested = submission().data.regions[0];
  const response = regionalStatus(unrequested);
  response.data.target_planning.components.push({ name: 'rbd-mq', cr_present: true, workload_present: true, ready: true });
  assert.equal(normalizeUpgradeStatus(response, unrequested.targets, unrequested).success, false);
  const unknown = { ...targets, unknown: 'registry.local/unknown:v1' };
  assert.equal(validUpgradeTargets(unknown), true);
  assert.equal(validOnlineUpgradeTargets(unknown), false);
  assert.equal(normalizeUpgradeStatus(status(unknown), unknown).completed, false);
});

test('preview requires strict successful observations and never yields a committed plan', async () => {
  for (const mutate of [
    response => { delete response.data.success; },
    response => { response.data.success = false; },
    response => { response.data.success = 'true'; },
    response => { response.data.success = 1; },
    response => { response.data.regions[0].success = false; },
    response => { response.data.regions[0].success = 'true'; },
    response => { response.data.regions[0].phase = 'submit'; },
    response => { response.data.regions[0].error = 'observation failed'; },
    response => { response.data.regions[0] = null; }
  ]) {
    const body = preview();
    mutate(body);
    const calls = [];
    const service = serviceHarness(async (url, options) => { calls.push(options.method); return body; });
    const response = await service.submitOnlineUpgrade(targets, expectedRegions);
    assert.equal(response.__onlineUpgradeRequestFailure, true);
    assert.equal(response.failure_phase, 'preview');
    assert.deepEqual(calls, ['get']);
    assert.equal(normalizeUpgradeSubmission(response, targets, expectedRegions).plan, null);
  }
  const body = preview();
  const service = serviceHarness(async () => ({ ...body.data, _code: 200, response_data: body }));
  const response = await service.getOnlineUpgradePlan(targets, expectedRegions);
  assert.equal(response.upgrade_request_phase, 'preview');
  assert.equal(validateUpgradePlan(response.response_data.data, targets, expectedRegions).success, true);
  const normalized = normalizeUpgradeSubmission(response, targets, expectedRegions);
  assert.equal(normalized.success, false);
  assert.equal(normalized.plan, null);
});

test('failed preview raw diagnostics cannot become a committed plan, actual POST failure can retain target facts', async () => {
  const previewBody = preview();
  previewBody.code = 502;
  previewBody.data.success = false;
  const calls = [];
  const service = serviceHarness(async (url, options) => {
    calls.push(options.method);
    options.handleError({ response: { status: 502, data: previewBody } });
    return undefined;
  });
  const response = await service.submitOnlineUpgrade(targets, expectedRegions);
  assert.deepEqual(calls, ['get']);
  assert.equal(response.response_data, previewBody);
  assert.equal(normalizeUpgradeSubmission(response, targets, expectedRegions).plan, null);
  const actual = submission();
  actual.code = 502;
  actual.data.success = false;
  actual.data.regions[0].success = false;
  actual.data.regions[0].components[0].status = 'Failed';
  const actualResponse = await serviceHarness(async (url, options) => {
    if (options.method === 'get') return preview();
    options.handleError({ response: { status: 502, data: actual } });
  }).submitOnlineUpgrade(targets, expectedRegions);
  assert.equal(actualResponse.response_data, actual);
  assert.ok(normalizeUpgradeSubmission(actualResponse, targets, expectedRegions).plan);
});

const criManifest = 'sha256:' + 'a'.repeat(64);
const criConfig = 'sha256:' + 'b'.repeat(64);
const criChild = 'sha256:' + 'c'.repeat(64);
function criStatus(role = 'rbd-api') {
  const image = `registry.local/${role}:v6.13.0@${criManifest}`;
  const requested = { [role]: image };
  const response = status(requested);
  const evidence = response.data.list[0].pod_images[0];
  evidence.runtime_image = criConfig;
  evidence.image_id = `registry.local/${role}@${criManifest}`;
  return { requested, response, evidence };
}

for (const role of ['rbd-api', 'rbd-worker', 'rbd-chaos', 'rbd-app-ui']) {
  test(`real CRI bare-config plus named manifest proof completes pinned ${role} without rewriting evidence`, () => {
    const { requested, response, evidence } = criStatus(role);
    const before = clone(response);
    const result = normalizeUpgradeStatus(response, requested);
    assert.equal(result.completed, true);
    assert.equal(result.components[0].pod_images[0].runtime_image, criConfig);
    assert.equal(result.components[0].pod_images[0].image_id, evidence.image_id);
    assert.deepEqual(response, before);
  });
}

for (const prefix of ['', 'docker-pullable://', 'docker://', 'containerd://', 'cri-o://', 'crio://']) {
  test(`known named-pull ID prefix proves a bare-runtime pinned target: ${prefix || 'none'}`, () => {
    const { requested, response, evidence } = criStatus();
    evidence.image_id = `${prefix}registry.local/rbd-api@${criManifest}`;
    assert.equal(normalizeUpgradeStatus(response, requested).completed, true);
  });
}

for (const mutate of [
  (fixture) => { fixture.evidence.runtime_image = 'registry.local/rbd-api:v6.12.0'; },
  (fixture) => { fixture.evidence.image = 'registry.local/rbd-api:v6.12.0'; },
  (fixture) => { fixture.evidence.image_id = `registry.local/other@${criManifest}`; },
  (fixture) => { fixture.evidence.image_id = `other.local/rbd-api@${criManifest}`; },
  (fixture) => { fixture.evidence.image_id = `registry.local/rbd-api@${criChild}`; },
  (fixture) => { fixture.evidence.image_id = criConfig; },
  (fixture) => { fixture.evidence.image_id = ''; },
  (fixture) => { fixture.evidence.image_id = `unknown://registry.local/rbd-api@${criManifest}`; },
  (fixture) => { fixture.evidence.runtime_image = 'sha256:short'; },
  (fixture) => { fixture.evidence.runtime_image = 'sha256:' + 'B'.repeat(64); },
  (fixture) => { fixture.evidence.runtime_image = 'md5:' + 'b'.repeat(32); },
  (fixture) => { fixture.evidence.ready = false; }
]) {
  test(`bare runtime completion rejects unsupported or contradictory evidence: ${mutate.toString()}`, () => {
    const fixture = criStatus();
    mutate(fixture);
    const result = normalizeUpgradeStatus(fixture.response, fixture.requested);
    assert.equal(result.completed, false);
    assert.equal(result.components[0].status, 'Upgrading');
  });
}

test('bare runtime cannot certify a tag-only target or infer an index-to-child digest mapping', () => {
  const tagged = { 'rbd-api': 'registry.local/rbd-api:v6.13.0' };
  const taggedResponse = status(tagged);
  taggedResponse.data.list[0].pod_images[0].runtime_image = criConfig;
  taggedResponse.data.list[0].pod_images[0].image_id = `registry.local/rbd-api@${criManifest}`;
  assert.equal(normalizeUpgradeStatus(taggedResponse, tagged).completed, false);
  const { requested, response, evidence } = criStatus();
  evidence.image_id = `registry.local/rbd-api@${criChild}`;
  assert.equal(normalizeUpgradeStatus(response, requested).completed, false);
});

for (const digest of [criConfig, 'sha384:' + 'd'.repeat(96), 'sha512:' + 'e'.repeat(128)]) {
  test(`known canonical digest lengths are valid runtime config identities: ${digest.split(':')[0]}`, () => {
    const { requested, response, evidence } = criStatus();
    evidence.runtime_image = digest;
    assert.equal(normalizeUpgradeStatus(response, requested).completed, true);
    evidence.runtime_image = response.data.list[0].target_image;
    evidence.image_id = digest;
    assert.equal(normalizeUpgradeStatus(response, requested).completed, true);
  });
}

for (const imageID of ['', 'unknown', 'containerd://sha256:short', 'sha256:' + 'B'.repeat(64),
  'md5:' + 'b'.repeat(32), `unknown://registry.local/rbd-api@${criManifest}`, 'registry.local/rbd-api:v6.13.0',
  `registry.local/other@${criManifest}`, `registry.local/rbd-api:bad!tag@${criManifest}`]) {
  test(`named runtime still rejects unknown or contradictory ImageID: ${imageID}`, () => {
    const { requested, response, evidence } = criStatus();
    evidence.runtime_image = response.data.list[0].target_image;
    evidence.image_id = imageID;
    assert.equal(normalizeUpgradeStatus(response, requested).completed, false);
  });
}

test('named matching runtime preserves legitimate manifest/config ID differences', () => {
  const { requested, response, evidence } = criStatus();
  evidence.runtime_image = response.data.list[0].target_image;
  for (const imageID of [criConfig, `containerd://${criConfig}`, `registry.local/rbd-api@${criChild}`]) {
    evidence.image_id = imageID;
    assert.equal(normalizeUpgradeStatus(response, requested).completed, true);
  }
});
