const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const React = require('react');
const { runSaga } = require('redux-saga');
const effects = require('redux-saga/effects');
const babel = require('@umijs/deps/compiled/babel/core');

const root = path.resolve(__dirname, '../..');
const compiled = new Map();
function load(relative, imports) {
  if (!compiled.has(relative)) {
    const filename = path.join(root, relative);
    compiled.set(relative, babel.transformSync(fs.readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false,
      presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
        require('@umijs/deps/compiled/babel/preset-react').default],
      plugins: [[require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
        [require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]]
    }).code);
  }
  const module = { exports: {} };
  new Function('module', 'exports', 'require', compiled.get(relative))(
    module, module.exports, name => imports[name] || {});
  return module.exports;
}

// Exercise the real component -> DVA effect -> service chain. Transport controls
// response ordering; requestScope.node.test.js verifies the shared HTTP guard.
function harness() {
  const scope = { team: 'team-a', region: 'region-a', app: '35', alias: 'ice-bi' };
  const requests = [], errors = [], notices = [], writes = [], tasks = [];
  const service = load('services/app.js', {
    '../../config/api.config': { baseUrl: '' },
    '../utils/request': (url, config) => new Promise(resolve => {
      const active = () => !config.shouldApply || config.shouldApply();
      requests.push({ url, config,
        complete: bean => resolve(active() ? { status_code: 200, bean } : undefined),
        fail: error => { if (active()) {
          if (config.handleError) config.handleError(error); else errors.push(error);
        } resolve(undefined); }
      });
    })
  });
  const model = load('models/appControl.js', { '../services/app': service }).default;
  const Component = load('pages/Component/resource.js', {
    react: React,
    antd: { Tabs: {}, Select: {}, Form: { create: () => value => value },
      notification: { success: value => notices.push(value) } },
    dva: { connect: () => value => value },
    '@/utils/intl': { formatMessage: ({ id }) => id },
    '../../utils/error': error => errors.push(error),
    '../../utils/global': {
      getCurrTeamName: () => scope.team, getCurrRegionName: () => scope.region,
      getAppID: () => scope.app, getComponentID: () => '', getSlidePanelComponentID: () => scope.alias
    }
  }).default;
  const panel = new Component({ appDetail: { service: { service_alias: scope.alias, service_id: 'service-a' } },
    dispatch: action => {
      const task = runSaga({ onError: error => errors.push(error) },
        model.effects[action.type.split('/')[1]], action, effects);
      tasks.push(task);
      return task.toPromise();
    }
  });
  panel.setState = update => { writes.push(update); panel.state = { ...panel.state, ...update }; };
  panel.unbindEvent = () => {};
  return { panel, scope, requests, errors, notices, writes,
    flush: async () => { await new Promise(resolve => setImmediate(resolve)); },
    dispose: () => tasks.forEach(task => task.cancel())
  };
}
const missing = { response: { status: 404, data: { code: 404, msg_show: '应用不存在' } } };

test('current build settings read and save use the captured region and refresh after success', async () => {
  const h = harness();
  try {
    h.panel.getRuntimeInfo();
    assert.equal(h.requests[0].url, '/console/teams/team-a/apps/ice-bi/build_envs');
    assert.equal(h.requests[0].config.params.region_name, 'region-a');
    assert.equal(typeof h.requests[0].config.handleError, 'function');
    h.requests[0].complete({ BUILD_MAVEN_CUSTOM_GOALS: 'clean package' }); await h.flush();
    assert.equal(h.panel.state.runtimeInfo.BUILD_MAVEN_CUSTOM_GOALS, 'clean package');
    h.panel.handleEditRuntime({ BUILD_MAVEN_CUSTOM_GOALS: 'clean install' });
    assert.equal(h.requests[1].config.method, 'put');
    assert.equal(h.requests[1].config.params.region_name, 'region-a');
    assert.equal(h.requests[1].config.data.build_env_dict.BUILD_MAVEN_CUSTOM_GOALS, 'clean install');
    h.requests[1].complete({}); await h.flush();
    assert.equal(h.notices.length, 1);
    assert.equal(h.requests.length, 3);
    h.requests[2].complete({ BUILD_MAVEN_CUSTOM_GOALS: 'clean install' }); await h.flush();
    assert.equal(h.panel.state.runtimeInfo.BUILD_MAVEN_CUSTOM_GOALS, 'clean install');
    assert.deepEqual(h.errors, []);
  } finally { h.dispose(); }
});

for (const change of ['team', 'region', 'app', 'alias', 'unmount']) {
  for (const save of [false, true]) {
    test(`old build-settings ${save ? 'save' : 'read'} cannot report errors after ${change} changes`, async () => {
      const h = harness();
      try {
        if (save) h.panel.handleEditRuntime({ BUILD_MAVEN_CUSTOM_GOALS: 'clean package' });
        else h.panel.getRuntimeInfo();
        if (change === 'unmount') h.panel.componentWillUnmount();
        else h.scope[change] = 'other';
        assert.equal(h.requests[0].config.shouldApply(), false);
        h.requests[0].fail(missing); await h.flush();
        assert.equal(h.writes.length, 0);
        assert.equal(h.notices.length, 0);
        assert.equal(h.requests.length, 1);
        assert.deepEqual(h.errors, []);
      } finally { h.dispose(); }
    });
  }
}

test('a successful old save cannot notify or refresh after the component drawer closes', async () => {
  const h = harness();
  try {
    h.panel.handleEditRuntime({ BUILD_MAVEN_CUSTOM_GOALS: 'clean package' });
    h.scope.alias = '';
    h.requests[0].complete({}); await h.flush();
    assert.equal(h.notices.length, 0);
    assert.equal(h.requests.length, 1);
    h.panel.getRuntimeInfo();
    assert.equal(h.requests.length, 1, 'an exiting component must not launch another read');
  } finally { h.dispose(); }
});

test('an earlier build-settings read cannot overwrite a newer read for the same component', async () => {
  const h = harness();
  try {
    h.panel.getRuntimeInfo(); h.panel.getRuntimeInfo();
    h.requests[1].complete({ BUILD_MAVEN_CUSTOM_GOALS: 'current' }); await h.flush();
    h.requests[0].complete({ BUILD_MAVEN_CUSTOM_GOALS: 'obsolete' }); await h.flush();
    assert.equal(h.panel.state.runtimeInfo.BUILD_MAVEN_CUSTOM_GOALS, 'current');
    assert.equal(h.writes.length, 1);
  } finally { h.dispose(); }
});

test('current build-settings failures still report the backend error', async () => {
  const h = harness();
  try {
    h.panel.getRuntimeInfo(); h.requests[0].fail(missing); await h.flush();
    assert.deepEqual(h.errors, [missing]);
  } finally { h.dispose(); }
});
