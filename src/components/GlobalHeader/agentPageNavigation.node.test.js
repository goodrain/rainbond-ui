const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('@babel/core');
const { buildAgentPagePath, isIndependentAgentPlugin } = require('../../utils/agentPagePolicy');
const { isPluginBaseId } = require('../../utils/pluginArchUtils');
const { resolveAgentLauncherAction } = require('./agentLauncherAction');

const agentContextSource = fs.readFileSync(require.resolve('../../utils/agentContext'), 'utf8');
const source = fs.readFileSync(`${__dirname}/index.js`, 'utf8');
const classSource = source.slice(source.indexOf('class GlobalHeader extends'), source.indexOf('export default connect'));
const { code } = transformSync(classSource + '\nmodule.exports = GlobalHeader;', {
  babelrc: false, configFile: false, presets: [require('@umijs/deps/compiled/babel/preset-react').default],
});

function loadAgentContext(globalUtil, windowObj) {
  const ctxCode = agentContextSource
    .replace("import globalUtil from './global';", '')
    .replace(/\bexport function /g, 'function ');
  const mod = { exports: {} };
  vm.runInNewContext(
    `${ctxCode}\nmodule.exports = { getAgentRouteSignature, isAgentRouteHidden, resolveComponentContext, resolveComponentRuntimeId };`,
    { module: mod, exports: mod.exports, globalUtil, window: windowObj }
  );
  return mod.exports;
}

function header({
  hash = '#/team/t/region/r/apps/42/overview?token=secret',
  pathname = '/',
  search = '',
  cookies = {},
  appDetail = null,
  currentUser = { is_enterprise_admin: true, enterprise_id: 'e', teams: [{ team_name: 'fallback-team', region: [{ team_region_name: 'fallback-region' }] }] },
  globalUtilOverrides = {},
  enterpriseClusters = []
} = {}) {
  const actions = [];
  const windowObj = { location: { hash, pathname, search } };
  const routeOnly = (hash || `${pathname}${search}`).replace(/^#/, '');
  const query = new URLSearchParams((routeOnly.split('?')[1]) || '');
  const globalUtil = {
    getCurrRegionName: () => {
      const m = routeOnly.match(/region\/([^/?#]+)/);
      return m ? m[1] : '';
    },
    getCurrTeamName: () => {
      const m = routeOnly.match(/team\/([^/?#]+)/);
      return m ? m[1] : '';
    },
    getAppID: (url) => {
      const target = url || routeOnly;
      const m = target.match(/apps\/([^/?#]+)/);
      return m ? m[1] : '';
    },
    getSlidePanelType: () => query.get('type') || '',
    getSlidePanelComponentID: () => query.get('componentID') || '',
    getComponentID: () => {
      const m = routeOnly.match(/components\/([^/?#]+)/);
      return m ? m[1] : '';
    },
    ...globalUtilOverrides
  };
  const agentCtx = loadAgentContext(globalUtil, windowObj);
  const sandbox = {
    module: { exports: {} }, React, PureComponent: React.PureComponent, buildAgentPagePath, resolveAgentLauncherAction,
    isIndependentAgentPlugin, isPluginBaseId, cacheCopilotPluginNameFromList() {}, shouldFetchUserBalanceForPlugins: () => false,
    ...agentCtx,
    window: windowObj,
    globalUtil,
    cookie: { get: key => cookies[key] || '' },
    routerRedux: { push: path => ({ type: 'navigate', path }) },
    formatMessage: ({ defaultMessage, id }) => defaultMessage || id,
    SVG_ICONS: new Proxy({}, { get: () => () => null }),
    styles: new Proxy({}, { get: (_t, prop) => String(prop) }),
    Icon: () => null,
    URLSearchParams,
    clearTimeout,
    setTimeout
  };
  vm.runInNewContext(code, sandbox);
  const instance = new sandbox.module.exports({
    dispatch: action => actions.push(action),
    currentUser,
    appDetail
  });
  instance.enterpriseClusters = enterpriseClusters;
  instance.state.agentPluginStatus = 'installed';
  instance.setState = update => Object.assign(instance.state, typeof update === 'function' ? update(instance.state) : update);
  instance.fetchAgentConfig = () => { throw new Error('A local demo must not require a model API key'); };
  return { instance, actions };
}

test('installed admin and enterprise-user entry navigates to team agent route without config or sidebar', () => {
  for (const method of ['continueAgentOpenForAdmin', 'continueAgentOpenForEnterpriseUser']) {
    const { instance, actions } = header();
    instance[method]();
    const navigation = actions.find(action => action.type === 'navigate');
    assert.match(navigation.path, /^\/team\/t\/region\/r\/agent\?/);
    assert.ok(!navigation.path.includes('teamName='));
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

test('cluster and platform routes pass regionName without leaking stale teamName, appId, or component params', () => {
  const staleCookies = { team_name: 'stale-team', region_name: 'cookie-region' };
  const cases = [
    {
      hash: '#/enterprise/e/clusters/ClustersMGT/1',
      enterpriseClusters: [{ region_id: 1, region_name: 'cluster-alpha' }],
      expectedRegion: 'cluster-alpha'
    },
    {
      hash: '#/enterprise/e/clusters/NodeMGT/node-region',
      expectedRegion: 'node-region'
    },
    {
      hash: '#/enterprise/e/clusters/dash-id/dashboard',
      enterpriseClusters: [{ region_id: 'dash-id', region_name: 'dash-region' }],
      expectedRegion: 'dash-region'
    },
    {
      hash: '#/enterprise/e/region/direct-region/platform-resources',
      expectedRegion: 'direct-region'
    },
    {
      hash: '#/enterprise/e/index?regionName=query-region',
      expectedRegion: 'query-region'
    },
    {
      hash: '#/enterprise/e/index',
      expectedRegion: 'cookie-region'
    }
  ];
  for (const item of cases) {
    const { instance, actions } = header({
      hash: item.hash,
      cookies: staleCookies,
      enterpriseClusters: item.enterpriseClusters || []
    });
    instance.navigateToAgentPage();
    const navigation = actions.find(action => action.type === 'navigate');
    const [path, qs] = navigation.path.split('?');
    const params = new URLSearchParams(qs);
    assert.equal(path, `/agent/${item.expectedRegion}`);
    assert.equal(params.get('teamName'), null);
    assert.equal(params.get('appId'), null);
    assert.equal(params.get('componentId'), null);
    assert.equal(params.get('componentName'), null);
  }
});

test('enterprise cluster entry jumps directly to first matching team in TeamLayout when cached', () => {
  const { instance, actions } = header({
    hash: '#/enterprise/e/clusters/ClustersMGT/1',
    enterpriseClusters: [{ region_id: 1, region_name: 'cluster-alpha' }],
    currentUser: {
      is_enterprise_admin: true,
      enterprise_id: 'e',
      teams: [
        { team_name: 'other-team', region: [{ team_region_name: 'cluster-beta' }] },
        { team_name: 'alpha-first', region: [{ team_region_name: 'cluster-alpha' }] },
        { team_name: 'alpha-second', region: [{ team_region_name: 'cluster-alpha' }] }
      ]
    }
  });
  instance.navigateToAgentPage();
  const navigation = actions.find(action => action.type === 'navigate');
  const [path, qs] = navigation.path.split('?');
  const params = new URLSearchParams(qs);
  assert.equal(path, '/team/alpha-first/region/cluster-alpha/agent');
  assert.equal(params.get('teamName'), null);
  assert.equal(params.get('appId'), null);
});

test('workspace, application, component, and explore entry routes pass exact context parameters', () => {
  // 1. Workspace home
  {
    const { instance, actions } = header({ hash: '#/team/team-a/region/reg-a/index' });
    instance.navigateToAgentPage();
    const [path, qs] = actions.find(a => a.type === 'navigate').path.split('?');
    const params = new URLSearchParams(qs);
    assert.equal(path, '/team/team-a/region/reg-a/agent');
    assert.equal(params.get('teamName'), null);
    assert.equal(params.get('appId'), null);
    assert.equal(params.get('componentId'), null);
    assert.equal(params.get('componentName'), null);
  }
  // 2. App overview (stale appDetail must not leak componentId/componentName)
  {
    const { instance, actions } = header({
      hash: '#/team/team-a/region/reg-a/apps/101/overview',
      appDetail: { service: { service_id: 'stale-svc', service_alias: 'stale', service_cname: '旧组件' } }
    });
    instance.navigateToAgentPage();
    const [path, qs] = actions.find(a => a.type === 'navigate').path.split('?');
    const params = new URLSearchParams(qs);
    assert.equal(path, '/team/team-a/region/reg-a/agent');
    assert.equal(params.get('teamName'), null);
    assert.equal(params.get('appId'), '101');
    assert.equal(params.get('componentId'), null);
    assert.equal(params.get('componentName'), null);
  }
  // 3. Component slide panel resolves service_id and service_cname
  {
    const { instance, actions } = header({
      hash: '#/team/team-a/region/reg-a/apps/101/overview?type=components&componentID=api-alias&tab=overview',
      appDetail: { service: { service_id: 'svc-runtime-id', service_alias: 'api-alias', service_cname: '订单服务' } }
    });
    instance.navigateToAgentPage();
    const [path, qs] = actions.find(a => a.type === 'navigate').path.split('?');
    const params = new URLSearchParams(qs);
    assert.equal(path, '/team/team-a/region/reg-a/agent');
    assert.equal(params.get('teamName'), null);
    assert.equal(params.get('appId'), '101');
    assert.equal(params.get('componentId'), 'svc-runtime-id');
    assert.equal(params.get('componentName'), '订单服务');
  }
  // 4. Component route without appDetail falls back to component alias and omits componentName
  {
    const { instance, actions } = header({
      hash: '#/team/team-a/region/reg-a/components/worker-alias/webconsole',
      appDetail: null
    });
    instance.navigateToAgentPage();
    const [path, qs] = actions.find(a => a.type === 'navigate').path.split('?');
    const params = new URLSearchParams(qs);
    assert.equal(path, '/team/team-a/region/reg-a/agent');
    assert.equal(params.get('teamName'), null);
    assert.equal(params.get('appId'), null);
    assert.equal(params.get('componentId'), 'worker-alias');
    assert.equal(params.get('componentName'), null);
  }
  // 5. Explore view passes only regionName when no team matches the region
  {
    const { instance, actions } = header({
      hash: '#/explore/e/index?teamName=ignored-team',
      cookies: { team_name: 'stale-team', region_name: 'reg-explore' }
    });
    instance.navigateToAgentPage();
    const [path, qs] = actions.find(a => a.type === 'navigate').path.split('?');
    const params = new URLSearchParams(qs);
    assert.equal(path, '/agent/reg-explore');
    assert.equal(params.get('teamName'), null);
    assert.equal(params.get('appId'), null);
  }
});

test('view switcher clears active highlight on both legacy /agent and TeamLayout /team/:t/region/:r/agent routes', async () => {
  for (const hash of [
    '#/agent/reg-1?teamName=team-2&returnTo=%2Fteam%2Fteam-2%2Fregion%2Freg-1%2Findex',
    '#/team/team-2/region/reg-1/agent?returnTo=%2Fteam%2Fteam-2%2Fregion%2Freg-1%2Findex'
  ]) {
    const { instance, actions } = header({
      hash,
      currentUser: {
        is_enterprise_admin: true,
        enterprise_id: 'e',
        teams: [
          { team_name: 'team-1', region: [{ team_region_name: 'reg-1' }] },
          { team_name: 'team-2', region: [{ team_region_name: 'reg-1' }] }
        ]
      }
    });
    assert.equal(instance.getActiveViewIndex(), -1);
    instance.state.sliderStyle = { left: 100, width: 80 };
    instance.updateSliderPosition();
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.equal(instance.state.sliderStyle.width, 0);

    const tree = instance.renderViewSwitcher();
    const inner = tree.props.children;
    const items = inner.props.children.slice(0, 3);
    for (const item of items) {
      assert.ok(!String(item.props.className).includes('active'));
    }

    instance.handleSwitchToWorkspace();
    instance.handleSwitchToExplore();
    instance.handleSwitchToPlatform();
    assert.deepEqual(
      actions.filter(a => a.type === 'navigate').map(a => a.path),
      [
        '/team/team-2/region/reg-1/index',
        '/explore/e/index?teamName=team-2',
        '/enterprise/e/index'
      ]
    );
  }
});
