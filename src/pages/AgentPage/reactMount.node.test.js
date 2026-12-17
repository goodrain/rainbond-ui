const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { transformSync } = require('@babel/core');
const policy = require('../../utils/agentPagePolicy');
const { isRainbondInfoAgentEnabled } = require('../../utils/agentVisibility');

test('real React 16 mount reaches ready while React owns the reserved context property', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/#/agent/r', pretendToBeVisual: true });
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    MessageChannel: undefined, requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(global, key)]));
  Object.entries(globals).forEach(([key, value]) => Object.defineProperty(global, key, { configurable: true, writable: true, value }));
  let ReactDOM;
  let disposed = 0;
  try {
    const React = require('react');
    ReactDOM = require('react-dom');
    const { act } = require('react-dom/test-utils');
    const source = fs.readFileSync(`${__dirname}/index.js`, 'utf8');
    const { code } = transformSync(source.slice(source.indexOf('export default class AgentPage'))
      .replace('export default class', 'class') + '\nmodule.exports = AgentPage;', {
      babelrc: false, configFile: false, presets: [require('@umijs/deps/compiled/babel/preset-react').default],
    });
    const box = ({ children }) => React.createElement('div', null, children);
    const sandbox = {
      module: { exports: {} }, React, Component: React.Component, URLSearchParams,
      document: dom.window.document, ...policy, isRainbondInfoAgentEnabled,
      cookie: { get: () => '', set: () => {} }, globalUtil: { getPublicColor: () => '#155aef' },
      rainbondUtil: { fetchLogo: () => 'logo.png' }, defaultLogo: 'default-logo.png',
      Layout: box, GlobalHeader: box, TeamHeader: box,
      fetchMyTeams: async () => ({ list: [{ team_name: 't', team_alias: 'T', region: [{ team_region_name: 'r', team_region_alias: 'R' }] }] }),
      text: key => key, styles: {}, Button: box, Icon: box, Spin: box,
      createAgentWorkbenchBridge: () => ({}),
      createAgentChatBridge: () => ({}),
      createAgentUserReader: read => async () => policy.publicAgentUser(read()),
      getAgentPageAccess: async () => ({ can_open_agent: true }),
      getInstalledAgentPagePlugins: async () => [{ name: 'rainbond-agent', plugin_type: 'JSInject', enable_status: 'true' }],
      loadAgentApp: async () => ({ mount(node, options) {
        node.textContent = `${options.page}:${options.context.regionName}`;
        return { update() {}, unmount() { node.textContent = ''; disposed++; } };
      } }),
      routerRedux: { push: path => path, replace: path => path },
    };
    vm.runInNewContext(code, sandbox);
    let instance;
    await act(async () => {
      ReactDOM.render(React.createElement(sandbox.module.exports, {
        currentUser: { user_id: 'u', enterprise_id: 'e' }, match: { params: { teamName: 't', regionName: 'r' } },
        location: { pathname: '/team/t/region/r/agent', search: '' }, dispatch() {}, ref: value => { instance = value; },
      }), dom.window.document.getElementById('root'));
      await new Promise(resolve => setImmediate(resolve));
    });
    assert.equal(instance.state.status, 'ready');
    assert.equal(typeof instance.context, 'object', 'React owns this.context during actual reconciliation');
    assert.equal(typeof instance.buildContext, 'function');
    assert.match(dom.window.document.body.textContent, /other:r/);
    act(() => { ReactDOM.unmountComponentAtNode(dom.window.document.getElementById('root')); });
    assert.equal(disposed, 1);
  } finally {
    if (ReactDOM) ReactDOM.unmountComponentAtNode(dom.window.document.getElementById('root'));
    dom.window.close();
    Object.keys(globals).forEach(key => {
      if (previous[key]) Object.defineProperty(global, key, previous[key]);
      else delete global[key];
    });
  }
});
