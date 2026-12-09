const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const {
  validUpgradeTargets,
  normalizeUpgradeSubmission,
  normalizeUpgradeStatus,
  updateUpgradeRegionSnapshot,
  isUpgradeComplete
} = require('./upgradeProtocol');

const targets = { 'rbd-api': 'registry.local/api:v6.13.0', 'rbd-worker': 'registry.local/worker:v6.13.0' };
function accepted(name) {
  return { name, target_image: targets[name], status: 'Accepted', generation: 3, message: '' };
}
function completed(name) {
  return {
    name, target_image: targets[name], status: 'Completed', generation: 3, observed_generation: 3, progress: 100,
    pod_images: [{ pod_name: `${name}-new`, container_name: name, image: targets[name], runtime_image: targets[name], image_id: 'containerd://sha256:actual', ready: true }]
  };
}
function submission() {
  return { code: 200, data: { success: true, regions: ['first', 'last'].map(region_name => ({ region_name, success: true, components: Object.keys(targets).map(accepted), error: '' })) } };
}
function status() {
  return { code: 200, data: { success: true, list: Object.keys(targets).map(completed) } };
}

for (const invalid of [undefined, null, {}, [], { api: '' }, { '../api': 'repo:v1' }, { api: ' repo:v1' }, { api: 'https://registry.local/api:v1' }]) {
  test(`invalid upgrade target map fails closed: ${JSON.stringify(invalid)}`, () => {
    assert.equal(validUpgradeTargets(invalid), false);
    assert.equal(normalizeUpgradeSubmission(submission(), invalid).success, false);
    assert.equal(normalizeUpgradeStatus(status(), invalid).completed, false);
  });
}

test('accepts the Console envelope and the shared request helper unwrapped result', () => {
  const envelope = submission();
  assert.equal(normalizeUpgradeSubmission(envelope, targets).success, true);
  assert.equal(normalizeUpgradeSubmission({ ...envelope.data, _code: 200, response_data: envelope }, targets).success, true);
});

test('a structured HTTP 502 retains failed region and component details', () => {
  const envelope = submission();
  envelope.code = 502;
  envelope.data.success = false;
  envelope.data.regions[1].success = false;
  envelope.data.regions[1].components[1].status = 'Failed';
  envelope.data.regions[1].components[1].message = 'patch denied';
  const result = normalizeUpgradeSubmission({ __onlineUpgradeRequestFailure: true, status_code: 502, response_data: envelope }, targets);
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
    assert.equal(normalizeUpgradeSubmission(response, targets).success, false);
  });
}

test('all requested target rows with generation and Pod evidence can complete', () => {
  const result = normalizeUpgradeStatus(status(), targets);
  assert.equal(result.success, true);
  assert.equal(result.completed, true);
  assert.equal(result.components.length, 2);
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
  response.data.list[0].pod_images[0].runtime_image = 'registry.local/api@sha256:abc123';
  assert.equal(normalizeUpgradeStatus(response, targets).completed, false);
});

test('Docker registry aliases and tag plus digest normalize to the same image identity', () => {
  for (const [target, image, runtimeImage] of [
    ['ubuntu', 'docker.io/library/ubuntu:latest', 'index.docker.io/library/ubuntu:latest'],
    ['rainbond/api:v6.13.0', 'docker.io/rainbond/api:v6.13.0', 'index.docker.io/rainbond/api:v6.13.0'],
    ['registry.local/api:v6.13.0@sha256:abc123', 'registry.local/api@sha256:abc123', 'registry.local/api:v6.13.0@sha256:abc123']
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
      if (name === '../utils/upgradeProtocol') return { validUpgradeTargets };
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
    assert.equal(url, '/console/update');
    assert.equal(options.showLoading, false);
    assert.equal(options.showMessage, false);
    options.handleError({ response: { status: 502, data: envelope }, config: { Authorization: 'PRIVATE_SENTINEL' } });
    return undefined;
  });
  const response = await service.submitOnlineUpgrade(targets);
  assert.equal(response.__onlineUpgradeRequestFailure, true);
  assert.equal(response.status_code, 502);
  assert.equal(response.response_data, envelope);
  assert.equal(JSON.stringify(response).includes('PRIVATE_SENTINEL'), false);
  assert.equal(normalizeUpgradeSubmission(response, targets).success, false);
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
    const result = await serviceHarness(request).submitOnlineUpgrade(targets);
    assert.equal(result.__onlineUpgradeRequestFailure, true);
    assert.equal(JSON.stringify(result).includes('PRIVATE_SENTINEL'), false);
  }
});
