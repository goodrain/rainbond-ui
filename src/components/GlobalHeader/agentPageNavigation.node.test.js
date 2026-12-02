const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('@babel/core');
const { buildAgentPagePath, isIndependentAgentPlugin } = require('../../utils/agentPagePolicy');
const { isPluginBaseId } = require('../../utils/pluginArchUtils');
const { resolveAgentLauncherAction } = require('./agentLauncherAction');
const source = fs.readFileSync(`${__dirname}/index.js`, 'utf8');
const classSource = source.slice(source.indexOf('class GlobalHeader extends'), source.indexOf('export default connect'));
const { code } = transformSync(classSource + '\nmodule.exports = GlobalHeader;', {
  babelrc: false, configFile: false, presets: [require('@umijs/deps/compiled/babel/preset-react').default],
});

function header() {
  const actions = [];
  const sandbox = {
    module: { exports: {} }, React, PureComponent: React.PureComponent, buildAgentPagePath, resolveAgentLauncherAction,
    isIndependentAgentPlugin, isPluginBaseId, cacheCopilotPluginNameFromList() {}, shouldFetchUserBalanceForPlugins: () => false,
    window: { location: { hash: '#/team/t/region/r/apps/42/overview?token=secret', pathname: '/' } },
    globalUtil: { getCurrRegionName: () => 'r', getCurrTeamName: () => 't', getAppID: () => '42' },
    cookie: { get: () => '' }, routerRedux: { push: path => ({ type: 'navigate', path }) },
  };
  vm.runInNewContext(code, sandbox);
  const instance = new sandbox.module.exports({ dispatch: action => actions.push(action), currentUser: { is_enterprise_admin: true } });
  instance.state.agentPluginStatus = 'installed';
  instance.setState = update => Object.assign(instance.state, update);
  instance.fetchAgentConfig = () => { throw new Error('A local demo must not require a model API key'); };
  return { instance, actions };
}

test('installed admin and enterprise-user entry navigates to full page without config or sidebar', () => {
  for (const method of ['continueAgentOpenForAdmin', 'continueAgentOpenForEnterpriseUser']) {
    const { instance, actions } = header();
    instance[method]();
    const navigation = actions.find(action => action.type === 'navigate');
    assert.match(navigation.path, /^\/agent\/r\?/);
    assert.match(navigation.path, /teamName=t/);
    assert.match(navigation.path, /appId=42/);
    assert.ok(!navigation.path.includes('secret'));
    assert.ok(!actions.some(action => action.type === 'agent/show'));
    assert.ok(actions.some(action => action.type === 'agent/hide'));
  }
});

test('only rainbond-agent installations and architecture variants enable the standalone page', () => {
  for (const name of ['rainbond-agent', 'rainbond-agent-ARM64', 'rainbond-agent-AMD64']) {
    const { instance, actions } = header();
    instance.state.agentPluginStatus = 'missing';
    instance.getEnterpriseId = () => 'e';
    instance.scheduleAgentUpdate = () => {};
    instance.syncPluginStatusFromList([{ name, enable_status: 'true' }], true);
    assert.equal(instance.state.agentPluginStatus, 'installed');
    instance.continueAgentOpenForAdmin();
    assert.ok(actions.some(action => action.type === 'navigate'));
    assert.equal(instance.isInstalledPlugin({ name, installed: false }, 'rainbond-agent'), false);
  }
  const { instance } = header();
  for (const name of ['rainbond-copilot', 'rainbond-copilot-ARM64', 'rainbond-copilot-AMD64']) {
    assert.equal(instance.isInstalledPlugin({ name }, 'rainbond-agent'), false);
  }
});
