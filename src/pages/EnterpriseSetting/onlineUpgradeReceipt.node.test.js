const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { parse } = require('@babel/parser');
const { projectUpgradeReceipt } = require('./onlineUpgradeRegions');

// Run the actual shared wrapper without its unrelated HTTP/UI dependencies.
// This reproduces the data -> response_data -> data cycle created on success.
const requestSource = fs.readFileSync(path.join(__dirname, '../../utils/request.js'), 'utf8');
const handleDataNode = parse(requestSource, { sourceType: 'module', plugins: ['jsx'] }).program.body
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'handleData');
assert(handleDataNode, 'the real request wrapper must be available to this regression');
const handleData = vm.runInNewContext(`(${requestSource.slice(handleDataNode.start, handleDataNode.end)})`);

const targets = {
  'rbd-api': 'registry.invalid/api:v6.13.0',
  'rbd-worker': 'registry.invalid/worker:v6.13.0',
  'rbd-chaos': 'registry.invalid/chaos:v6.13.0',
  'rbd-app-ui': 'registry.invalid/ui:v6.13.0'
};

function submission() {
  return {
    success: true,
    plan_version: 1,
    expected_regions: ['central', 'edge'],
    regions: ['central', 'edge'].map(region_name => {
      const actual = { ...targets };
      if (region_name === 'edge') delete actual['rbd-app-ui'];
      return {
        region_name,
        namespace: region_name === 'central' ? 'central-system' : 'edge-system',
        phase: 'submit',
        success: true,
        error: '',
        targets: actual,
        omitted_components: region_name === 'edge'
          ? [{ name: 'rbd-app-ui', reason: 'not_managed_in_region' }] : [],
        components: Object.keys(actual).map(name => ({
          name, target_image: actual[name], status: 'Accepted', message: 'Request accepted', generation: 7
        }))
      };
    })
  };
}

const roundTrip = response => JSON.parse(JSON.stringify(projectUpgradeReceipt(response)));

function wrapped(payload, status = 200) {
  const envelope = { code: status, msg: 'fixture response', msg_show: 'fixture response', data: payload };
  return handleData({ status, data: envelope });
}

test('real cyclic request wrapper persists the actual regional receipt through a JSON round trip', () => {
  const originalTargets = { ...targets };
  const payload = submission();
  const expectedPayload = JSON.parse(JSON.stringify(payload));
  const response = wrapped(payload);
  assert.equal(response.response_data.data, response);
  assert.throws(() => JSON.stringify(response), { name: 'TypeError' });

  const stored = roundTrip(response);
  assert.equal(stored._code, 200);
  assert.equal(stored.status_code, 200);
  assert.equal(stored.response_data.code, 200);
  assert.deepEqual(stored.response_data.data, expectedPayload);
  assert.deepEqual(stored.response_data.data.regions[0].targets, targets);
  assert.equal(Object.keys(stored.response_data.data.regions[1].targets).length, 3);
  assert.deepEqual(stored.response_data.data.regions[1].omitted_components,
    [{ name: 'rbd-app-ui', reason: 'not_managed_in_region' }]);
  assert.deepEqual(targets, originalTargets);
  assert.equal(response.response_data.data, response, 'projection must not mutate the shared wrapper');
});

test('an actual HTTP 502 receipt retains transport failure and failed component facts', () => {
  const payload = submission();
  payload.success = false;
  payload.regions[1].success = false;
  payload.regions[1].error = 'The worker target could not be accepted';
  const worker = payload.regions[1].components.find(component => component.name === 'rbd-worker');
  worker.status = 'Failed';
  worker.message = 'The worker target could not be accepted';
  const response = {
    _code: 502, status_code: 502, __onlineUpgradeRequestFailure: true,
    error: 'The upgrade request failed',
    response_data: { code: 502, msg: 'partial failure', msg_show: 'partial failure', data: payload }
  };

  const stored = roundTrip(response);
  assert.equal(stored._code, 502);
  assert.equal(stored.status_code, 502);
  assert.equal(stored.__onlineUpgradeRequestFailure, true);
  assert.equal(stored.response_data.data.success, false);
  assert(stored.response_data.data.regions.every(region => region.phase === 'submit'));
  assert.deepEqual(stored.response_data.data.regions[1].components.find(component => component.name === 'rbd-worker'), worker);
  assert.equal(stored.response_data.data.regions[1].error, payload.regions[1].error);
});

test('preview provenance survives persistence even when the body resembles a complete submission', () => {
  const response = wrapped(submission());
  response.__onlineUpgradeRequestFailure = true;
  response.failure_phase = 'preview';
  response.upgrade_request_phase = 'preview';
  const stored = roundTrip(response);
  assert.equal(stored.__onlineUpgradeRequestFailure, true);
  assert.equal(stored.failure_phase, 'preview');
  assert.equal(stored.upgrade_request_phase, 'preview');
  assert.equal(stored.response_data.data.plan_version, 1);
  assert(stored.response_data.data.regions.every(region => region.phase === 'submit'));
});

test('unknown wrapper, region and component fields are not copied into the saved receipt', () => {
  const payload = submission();
  const privateFixture = { authorization: 'fixture-only-not-a-real-credential' };
  payload.private_context = privateFixture;
  payload.regions[0].private_context = privateFixture;
  payload.regions[0].components[0].private_context = privateFixture;
  payload.regions[0].components[0].opaque = payload;
  const response = wrapped(payload);
  response.private_context = privateFixture;
  response.response_data.private_context = privateFixture;

  const encoded = JSON.stringify(projectUpgradeReceipt(response));
  assert(!encoded.includes('private_context'));
  assert(!encoded.includes('authorization'));
  assert(!encoded.includes('fixture-only-not-a-real-credential'));
  assert(!encoded.includes('opaque'));
  assert.equal(JSON.parse(encoded).response_data.data.regions[0].components[0].status, 'Accepted');
});

test('malformed scalar fields stay invalid instead of becoming acceptance evidence', () => {
  const payload = submission();
  payload.success = 'true';
  payload.plan_version = '1';
  payload.expected_regions = [{ region_name: 'central' }];
  const region = payload.regions[0];
  region.namespace = { value: 'central-system' };
  region.phase = ['submit'];
  region.targets['rbd-api'] = { image: targets['rbd-api'] };
  region.components[0].status = false;
  region.components[0].generation = { value: 7 };
  region.omitted_components = [{ name: 'rbd-app-ui', reason: ['not_managed_in_region'] }];

  const stored = roundTrip(wrapped(payload)).response_data.data;
  assert.equal(stored.success, 'true');
  assert.equal(stored.plan_version, '1');
  assert.deepEqual(stored.expected_regions, [null]);
  assert.equal(stored.regions[0].namespace, null);
  assert.equal(stored.regions[0].phase, null);
  assert.equal(stored.regions[0].targets['rbd-api'], null);
  assert.equal(stored.regions[0].components[0].status, false);
  assert.equal(stored.regions[0].components[0].generation, null);
  assert.deepEqual(stored.regions[0].omitted_components, [{ name: 'rbd-app-ui', reason: null }]);
});

test('invalid omission shapes are not repaired into a supported optional UI reason', () => {
  const payload = submission();
  payload.regions[1].omitted_components = [
    { name: 'rbd-app-ui', reason: 'not_managed_in_region', extra: true },
    { name: 'rbd-app-ui', proof: true },
    null
  ];
  const omissions = roundTrip(wrapped(payload)).response_data.data.regions[1].omitted_components;
  assert.deepEqual(omissions, [null, { name: 'rbd-app-ui' }, null]);
});
