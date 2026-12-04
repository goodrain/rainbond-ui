const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('@babel/core');
const { isIndependentAgentPlugin, publicAgentUser } = require('../../utils/agentPagePolicy');
const { createAgentAppLoader } = require('../../utils/agentAppLoader');

function component(relative, name, scope) {
  const source = fs.readFileSync(require.resolve(relative), 'utf8');
  const body = source.slice(source.indexOf(`export default class ${name}`)).replace('export default class', 'class');
  const { code } = transformSync(`${body}\nmodule.exports = ${name}`, {
    babelrc: false, configFile: false, presets: [require('@umijs/deps/compiled/babel/preset-react').default],
  });
  const context = { module: { exports: {} }, React, Component: React.Component, ...scope };
  vm.runInNewContext(code, context);
  return context.module.exports;
}

test('central importer bypasses legacy plugin.init for Agent, preserves generic plugin protocol', async () => {
  let initialized = 0;
  const legacyPlugin = { init() { initialized++; } };
  const agentApp = { protocolVersion: 1, pages: ['root', 'other'], mount() {} };
  const system = { registry: { set() {}, delete() {} }, newModule: value => value,
    config() {}, registerDynamic() {}, resolve: async path => path,
    import: async () => ({ plugin: legacyPlugin, agentApp }),
  };
  const source = fs.readFileSync(require.resolve('../../utils/importPlugins'), 'utf8');
  const body = source.replace(/^import .+;?\r?\n/gm, '').replace(/export /g, '');
  const context = { module: { exports: {} }, System: system, isIndependentAgentPlugin, createAgentAppLoader,
    _: {}, moment: {}, react: {}, ReactDom: {}, RbdData: {},
    RainbondRootPagePlugin: class {}, RainbondEnterprisePagePlugin: class {},
  };
  vm.runInNewContext(body + '\nmodule.exports = { importAppPagePlugin };', context);
  const load = context.module.exports.importAppPagePlugin;
  assert.equal(await load({ name: 'rainbond-agent-ARM64' }, 'r'), agentApp);
  assert.equal(initialized, 0);
  assert.equal(await load({ name: 'other-plugin' }, 'r'), legacyPlugin);
  assert.equal(initialized, 1);
});

test('management plugin selects DOM mount wrapper with root or other; generic plugins keep React component path', () => {
  function AgentPluginMount() {}
  function GenericPage() {}
  const globals = new Proxy({}, { get: () => () => '' });
  let legacyKey = 'root';
  const Container = component('../RBDPluginsCom/index', 'index', {
    AgentPluginMount, isIndependentAgentPlugin,
    formatMessage: () => '', cookie: { get: () => '' }, Global: globals,
    window: { location: { href: 'http://console/#/enterprise/e/plugins/r/rainbond-agent' } },
    PluginsUtiles: { getPluginRenderComponent: () => GenericPage, getCurrentViewPosition: () => 'Platform',
      isCurrentPluginMultiView: () => legacyKey },
  });
  const props = { app: { mount() {} }, plugins: { name: 'rainbond-agent', plugin_views: ['Platform'] },
    currentUser: { user_id: 'u' }, regionName: 'r', dispatch() {} };
  const agent = new Container(props).rbdPluginsRender();
  assert.equal(agent.type, AgentPluginMount);
  assert.equal(agent.props.page, 'root');
  assert.equal(agent.props.pluginName, 'rainbond-agent');
  assert.equal(agent.props.legacyProps.baseInfo.region_name, 'r');
  assert.equal(agent.props.legacyProps.dispatch, props.dispatch);
  legacyKey = 'OtherPages';
  assert.equal(new Container(props).rbdPluginsRender().props.page, 'other');
  assert.equal(new Container({ ...props, plugins: { name: 'other-plugin' } }).rbdPluginsRender().type, GenericPage);
});

test('management mount forwards legacy props, updates and disposes the independent root', async () => {
  let received, updated, disposed = 0;
  const legacyProps = { dispatch() {}, baseInfo: { currentUser: { user_id: 'u' }, region_name: 'r' } };
  const Mount = component('./index', 'AgentPluginMount', {
    publicAgentUser, document: { createElement: () => ({ style: {}, remove() {} }) },
    createAgentChatBridge: () => ({}),
    createAgentUserReader: readUser => async () => publicAgentUser(readUser()),
  });
  const instance = new Mount({ page: 'root', legacyProps, app: { protocolVersion: 1,
    mount(_node, options) { received = options; return { update(options) { updated = options; }, unmount() { disposed++; } }; },
  } });
  instance.active = true;
  instance.slot = { appendChild() {}, textContent: '' };
  instance.setState = update => { instance.state = { ...instance.state, ...update }; };
  await instance.mount();
  assert.equal(received.page, 'root');
  assert.equal(received.legacyProps, legacyProps);
  assert.equal(received.bridge.actions.openSettings, undefined);
  assert.equal(received.bridge.actions.back, undefined);
  instance.componentDidUpdate(instance.props);
  assert.equal(updated.legacyProps, legacyProps);
  instance.componentWillUnmount();
  assert.equal(disposed, 1);
});

test('generic Agent chat exposes a real settings action only with admin access and complete host context', () => {
  const Mount = component('./index', 'AgentPluginMount', {
    publicAgentUser, createAgentUserReader: readUser => async () => publicAgentUser(readUser()),
  });
  const paths = [];
  const props = { page: 'other', pluginName: 'rainbond-agent-ARM64', legacyProps: {
    jumpRouter: path => paths.push(path),
    baseInfo: { currentUser: { user_id: 'u', enterprise_id: 'e', is_enterprise_admin: true }, region_name: 'r' },
  } };
  const instance = new Mount(props);
  const options = instance.options();
  assert.equal(options.context.pluginName, 'rainbond-agent-ARM64');
  assert.equal(options.context.regionName, 'r');
  options.bridge.actions.openSettings();
  assert.equal(paths[0], '/enterprise/e/plugins/r/rainbond-agent-ARM64?regionName=r');
  for (const overrides of [
    { page: 'root' }, { pluginName: '' },
    { legacyProps: { ...props.legacyProps, jumpRouter: undefined } },
    { legacyProps: { ...props.legacyProps, baseInfo: { ...props.legacyProps.baseInfo, region_name: '' } } },
    { legacyProps: { ...props.legacyProps, baseInfo: { ...props.legacyProps.baseInfo, currentUser: { user_id: 'u', enterprise_id: 'e' } } } },
  ]) {
    instance.props = { ...props, ...overrides };
    assert.equal(instance.options().bridge.actions.openSettings, undefined);
  }
});
