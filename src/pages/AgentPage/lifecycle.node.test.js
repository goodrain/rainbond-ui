const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('@babel/core');
const policy = require('../../utils/agentPagePolicy');
const { isRainbondInfoAgentEnabled } = require('../../utils/agentVisibility');
const source = fs.readFileSync(`${__dirname}/index.js`, 'utf8');
const { code } = transformSync(source.slice(source.indexOf('export default class AgentPage'))
  .replace('export default class', 'class') + '\nmodule.exports = AgentPage;', {
  babelrc: false, configFile: false, presets: [require('@umijs/deps/compiled/babel/preset-react').default],
});
const plugin = { name: 'rainbond-agent-ARM64', plugin_type: 'JSInject', enable_status: 'true' };
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness(overrides = {}) {
  const calls = { access: 0, plugins: 0, imports: 0, mounts: 0, disposals: 0, updates: [], dispatches: [] };
  const sandbox = {
    module: { exports: {} }, React, Component: React.Component, URLSearchParams, ...policy, isRainbondInfoAgentEnabled,
    document: { createElement: () => ({ style: {}, remove() { this.removed = true; } }) },
    cookie: { get: () => '' }, globalUtil: { getPublicColor: () => '#155aef' },
    createAgentChatBridge: () => ({}),
    createAgentUserReader: readUser => async () => policy.publicAgentUser(readUser()),
    getAgentPageAccess: async () => { calls.access++; return { can_open_agent: true }; },
    getInstalledAgentPagePlugins: async () => { calls.plugins++; return [plugin]; },
    loadAgentApp: async () => { calls.imports++; return {
      mount() { calls.mounts++; return {
        update(options) { calls.updates.push(options); }, unmount() { calls.disposals++; },
      }; },
    }; },
    routerRedux: { push: path => ({ type: 'navigate', path }) }, ...overrides,
  };
  vm.runInNewContext(code, sandbox);
  const props = { currentUser: { user_id: 1, enterprise_id: 'e', nick_name: 'User', token: 'secret' },
    match: { params: { regionName: 'a' } }, location: { search: '?teamName=t&returnTo=%2Fteam%2Ft%2Fregion%2Fa%2Findex' },
    dispatch: value => { calls.dispatches.push(value); },
  };
  const page = new sandbox.module.exports(props);
  page.active = true;
  page.initialDraft = 'draft';
  page.slot = { textContent: '', children: [], appendChild(node) { this.children.push(node); } };
  page.setState = change => { page.state = { ...page.state, ...change }; };
  return { page, calls };
}

test('access and installation gates do not import or mount unavailable plugins', async () => {
  for (const [overrides, status] of [
    [{ getAgentPageAccess: async () => ({ can_open_agent: false }) }, 'denied'],
    [{ getInstalledAgentPagePlugins: async () => [] }, 'missing'],
    [{ getInstalledAgentPagePlugins: async () => [{ ...plugin, enable_status: 'false' }] }, 'disabled'],
    [{ getInstalledAgentPagePlugins: async () => [{ ...plugin, plugin_type: 'iframe' }] }, 'upgrade'],
    [{ getAgentPageAccess: async () => { throw new Error('offline'); } }, 'failed'],
  ]) {
    const { page, calls } = harness(overrides);
    await page.load();
    assert.equal(page.state.status, status);
    assert.equal(calls.imports, 0);
    assert.equal(calls.mounts, 0);
  }
});

test('successful load passes safe context and callback capabilities and cleans up once on navigation', async () => {
  let options;
  let disposed = 0;
  const { page } = harness({ loadAgentApp: async () => ({ mount(_node, value) {
    options = value;
    return { update() {}, unmount() { disposed++; } };
  } }) });
  await page.load();
  assert.equal(page.state.status, 'ready');
  assert.equal(options.context.regionName, 'a');
  assert.equal(options.context.initialDraft, 'draft');
  assert.equal(options.context.user.token, undefined);
  assert.equal(options.bridge.actions.openSettings, undefined, 'Non-admins have no inert settings capability');
  assert.equal((await options.bridge.api.getCurrentUser()).token, undefined);
  page.componentWillUnmount();
  page.disposeInstance();
  assert.equal(disposed, 1);
  assert.equal(page.slot.textContent, '');
});

test('late import from an old region cannot replace the new region application', async () => {
  const old = deferred();
  let staleMounts = 0;
  const { page, calls } = harness({ loadAgentApp: (_meta, region) => region === 'a' ? old.promise : Promise.resolve({
    mount() { calls.mounts++; return { update() {}, unmount() {} }; },
  }) });
  const pending = page.load();
  await tick();
  page.props = { ...page.props, match: { params: { regionName: 'b' } } };
  await page.load();
  old.resolve({ mount() { staleMounts++; } });
  await pending;
  assert.equal(page.state.status, 'ready');
  assert.equal(calls.mounts, 1);
  assert.equal(staleMounts, 0);
});

test('a mount that finishes after page disposal is unmounted without publishing ready state', async () => {
  const pendingMount = deferred();
  let disposed = 0;
  const { page } = harness({ loadAgentApp: async () => ({ mount: () => pendingMount.promise }) });
  const pending = page.load();
  await tick();
  page.componentWillUnmount();
  pendingMount.resolve({ update() {}, unmount() { disposed++; } });
  await pending;
  assert.equal(disposed, 1);
  assert.equal(page.state.status, 'loading');
  assert.equal(page.instance, null);
});

test('invalid mount cleans its container and a retry can load an upgraded module', async () => {
  let first = true;
  let reload;
  const { page } = harness({ loadAgentApp: async (_meta, _region, options) => {
    reload = options.reload;
    return { mount() { return first ? null : { update() {}, unmount() {} }; } };
  } });
  await page.load();
  assert.equal(page.state.status, 'upgrade');
  assert.equal(page.slot.textContent, '');
  first = false;
  await page.load(true);
  assert.equal(page.state.status, 'ready');
  assert.ok(reload > 0);
});

test('context refresh stays inside the existing root and logout does not leak user data or draft', async () => {
  const { page, calls } = harness();
  await page.load();
  const previous = page.props;
  page.props = { ...page.props, location: { search: '?teamName=other' } };
  page.componentDidUpdate(previous);
  assert.equal(calls.updates[0].context.teamName, 'other');
  const beforeLogout = page.props;
  page.props = { ...page.props, currentUser: null };
  page.componentDidUpdate(beforeLogout);
  await tick();
  assert.equal(page.initialDraft, '');
  assert.equal(page.state.status, 'noRegion');
  assert.equal(calls.disposals, 1);
  assert.equal(page.buildContext().user.token, undefined);
});
