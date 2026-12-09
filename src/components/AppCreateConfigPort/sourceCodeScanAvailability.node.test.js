const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const React = require('react');
const babel = require('@umijs/deps/compiled/babel/core');

const compiled = new Map();
function load(relative, requireModule, globals = {}) {
  const filename = path.resolve(__dirname, relative);
  if (!compiled.has(filename)) {
    compiled.set(filename, babel.transformSync(fs.readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false,
      presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
        require('@umijs/deps/compiled/babel/preset-react').default],
      plugins: [[require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
        [require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]]
    }).code);
  }
  const exported = {};
  vm.runInNewContext(compiled.get(filename), { exports: exported, require: requireModule, ...globals }, { filename });
  return exported;
}

function harness({ installed = true, source = 'source_code' } = {}) {
  const actions = [], requests = [], warnings = [];
  const notification = Object.fromEntries(['warning', 'error', 'success'].map(kind =>
    [kind, value => warnings.push({ kind, value })]));
  const globalUtil = { getCurrTeamName: () => 'team-a', getCurrRegionName: () => 'region-a',
    getPublicColor: () => '' };
  let outcome = 'success';
  const axios = options => {
    requests.push(options);
    if (outcome === 'network') return Promise.reject(new Error('connection refused'));
    const response = { status: outcome === 'success' ? 200 : 502,
      data: outcome === 'success' ? { code: 200, data: { enabled: true } }
        : { code: 502, msg: 'plugin backend unavailable' }, config: options };
    if (outcome === 'http') return Promise.reject(Object.assign(new Error('bad gateway'), { response }));
    return Promise.resolve(response);
  };
  axios.defaults = {};
  axios.isCancel = () => false;
  const errorHandler = error => warnings.push({ kind: 'api-error', error });
  const request = load('../../utils/request.js', name => {
    if (name === 'axios') return axios;
    if (name === 'antd') return { notification, Modal: {} };
    if (name.endsWith('/global')) return globalUtil;
    if (name.endsWith('/cookie')) return { get: () => '' };
    if (name.endsWith('/error')) return errorHandler;
    if (name.endsWith('/token')) return { updateRenewedTokenFromResponse: () => {} };
    if (name === '@/utils/intl') return { formatMessage: value => value.id };
    if (name === 'umi') return { history: {}, getDvaApp: () => ({ _store: { dispatch: () => {} } }) };
    if (name.endsWith('/sentry')) return { captureRequestError: () => {}, startSlowRequestTracking: () => {},
      finishSlowRequestTracking: () => {} };
    if (name.endsWith('/posthog')) return { captureErrorViewed: () => {} };
    if (name.endsWith('/requestSlowTelemetry')) return require('../../utils/requestSlowTelemetry');
    if (name.endsWith('/marketInstallPreflight')) return { renderPreflightContent: () => null };
    throw new Error(`Unexpected request dependency ${name}`);
  }).default;
  const services = load('../../services/app.js', name => {
    if (name.endsWith('/api.config')) return { baseUrl: '/backend' };
    if (name.endsWith('/request')) return request;
    if (name.endsWith('/operationAttempt')) return { buildAttemptHeaders: () => ({}), getServiceAttempt: () => null };
    if (name.endsWith('/topologyRefresh')) return { captureTopologyOperation: () => {} };
    throw new Error(`Unexpected service dependency ${name}`);
  });
  const Component = load('./index.js', name => {
    if (name === 'react') return React;
    if (name === 'dva') return { connect: () => value => value };
    if (name === 'antd') return new Proxy({ notification, Form: { create: () => value => value },
      Collapse: { Panel: 'panel' }, Switch: 'scan-switch' }, { get: (target, key) => target[key] || key });
    if (name === '@/utils/intl') return { formatMessage: value => value.id };
    if (name.endsWith('/global')) return globalUtil;
    if (name.endsWith('/cookie')) return { get: () => 'zh-CN' };
    if (name.endsWith('/error')) return errorHandler;
    if (name.endsWith('.less')) return {};
    if (name === 'umi') return { FormattedMessage: () => null };
    return () => null;
  }, { window: { sessionStorage: { getItem: () => String(installed) } } }).default;
  const component = new Component({ dispatch: action => actions.push(action), appDetail: { service: {
    service_source: source, service_alias: 'source-a', service_cname: 'source component'
  } } });
  component.setState = next => { component.state = { ...component.state, ...next }; };
  component.componentDidMount();
  return { component, actions, requests, warnings, services,
    probe: () => actions.find(action => action.type === 'appControl/getSourceCodeScanStatus'),
    outcome: value => { outcome = value; } };
}

function scanSwitches(element) {
  if (!element || typeof element !== 'object') return [];
  return (element.type === 'scan-switch' ? [element] : [])
    .concat(React.Children.toArray(element.props?.children).flatMap(scanSwitches));
}

for (const outcome of ['http', 'network', 'resolved-http']) {
  test(`an optional scan ${outcome} failure hides the entry without a global warning`, async () => {
    const h = harness();
    assert.ok(h.probe());
    h.component.state.sourceCodeDetection = true;
    assert.equal(scanSwitches(h.component.render()).length, 1);
    h.outcome(outcome);
    const response = await h.services.getSourceCodeScanStatus(h.probe().payload, h.probe().handleError);
    assert.equal(response, undefined, 'failed reads must not become successful status results');
    assert.equal(h.requests[0].url,
      '/backend/console/regions/region-a/backend/plugins/rainbond-sourcescan/api/v1/components/source-a/status');
    assert.equal(h.requests[0].showMessage, false);
    assert.equal(h.component.state.showCodeScanPlugin, false);
    assert.equal(h.component.state.sourceCodeDetection, false);
    assert.equal(scanSwitches(h.component.render()).length, 0);
    assert.equal(h.warnings.length, 0);
    assert.ok(h.actions.some(action => action.type === 'appControl/fetchPorts'));
    assert.ok(h.actions.some(action => action.type === 'appControl/fetchInnerEnvs'));
  });
}

test('successful enabled and disabled scan results both retain the normal switch', () => {
  for (const enabled of [true, false]) {
    const h = harness();
    h.probe().callback({ enabled });
    assert.equal(h.component.state.showCodeScanPlugin, true);
    const switches = scanSwitches(h.component.render());
    assert.equal(switches.length, 1);
    assert.equal(switches[0].props.checked, enabled);
    assert.equal(h.warnings.length, 0);
  }
});

test('missing or invalid status payloads cannot advertise a working scan entry', () => {
  for (const data of [undefined, {}, { __rainbondRequestFailure: true }, { enabled: 'false' }]) {
    const h = harness();
    h.probe().callback(data);
    assert.equal(scanSwitches(h.component.render()).length, 0);
    assert.equal(h.component.state.sourceCodeDetection, false);
    assert.equal(h.warnings.length, 0);
  }
});

test('uninstalled and non-source components do not probe the optional backend', () => {
  for (const options of [{ installed: false }, { source: 'docker_run' }, { source: 'vm_run' }]) {
    const h = harness(options);
    assert.equal(h.probe(), undefined);
    assert.equal(scanSwitches(h.component.render()).length, 0);
    assert.ok(h.actions.some(action => action.type === 'appControl/fetchPorts'));
    assert.equal(h.warnings.length, 0);
  }
});

test('one failed component probe does not hide scanning on another component', () => {
  const unavailable = harness();
  unavailable.probe().handleError(new Error('backend unavailable'));
  assert.equal(scanSwitches(unavailable.component.render()).length, 0);
  const next = harness();
  next.probe().callback({ enabled: false });
  assert.equal(scanSwitches(next.component.render()).length, 1);
});

test('explicit scan toggle failures remain visible and do not report success', async () => {
  for (const checked of [true, false]) {
    const h = harness();
    h.component.state.sourceCodeDetection = !checked;
    h.component.handleSourceCodeDetectionChange(checked);
    const action = h.actions.at(-1);
    assert.equal(action.type, checked ? 'appControl/enableSourceCodeScan' : 'appControl/disableSourceCodeScan');
    h.outcome('http');
    const service = checked ? h.services.enableSourceCodeScan : h.services.disableSourceCodeScan;
    const response = await service(action.payload, action.handleError);
    assert.equal(response, undefined);
    assert.equal(h.component.state.sourceCodeDetection, !checked);
    assert.equal(h.component.state.showCodeScanPlugin, true);
    assert.ok(h.warnings.some(item => item.kind === 'api-error'));
    assert.ok(h.warnings.every(item => item.kind !== 'success'));
    assert.notEqual(h.requests[0].showMessage, false);
  }
});
