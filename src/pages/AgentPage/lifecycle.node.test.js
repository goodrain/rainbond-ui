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
  const calls = { access: 0, plugins: 0, imports: 0, mounts: 0, disposals: 0, updates: [], dispatches: [], cookies: {} };
  const box = ({ children }) => React.createElement('div', null, children);
  const { props: propOverrides, ...sandboxOverrides } = overrides;
  const sandbox = {
    module: { exports: {} }, React, Component: React.Component, URLSearchParams, ...policy, isRainbondInfoAgentEnabled,
    document: { createElement: () => ({ style: {}, remove() { this.removed = true; } }) },
    cookie: {
      get: key => calls.cookies[key] || '',
      set: (key, value) => { calls.cookies[key] = value; }
    },
    globalUtil: { getPublicColor: () => '#155aef' },
    rainbondUtil: { fetchLogo: () => 'logo.png' },
    defaultLogo: 'default-logo.png',
    Layout: box,
    GlobalHeader: box,
    TeamHeader: box,
    Button: box,
    Icon: box,
    Spin: box,
    styles: {},
    text: key => key,
    fetchMyTeams: async () => ({ list: [] }),
    createAgentWorkbenchBridge: () => ({}),
    createAgentChatBridge: ({ onSelect } = {}) => {
      calls.onSelect = onSelect;
      return {};
    },
    createAgentUserReader: readUser => async () => policy.publicAgentUser(readUser()),
    getAgentPageAccess: async () => { calls.access++; return { can_open_agent: true }; },
    getInstalledAgentPagePlugins: async () => { calls.plugins++; return [plugin]; },
    loadAgentApp: async () => { calls.imports++; return {
      mount() { calls.mounts++; return {
        update(options) { calls.updates.push(options); }, unmount() { calls.disposals++; },
      }; },
    }; },
    routerRedux: {
      push: path => ({ type: 'navigate', path }),
      replace: path => ({ type: 'replace', path })
    },
    ...sandboxOverrides,
  };
  vm.runInNewContext(code, sandbox);
  const props = { currentUser: { user_id: 1, enterprise_id: 'e', nick_name: 'User', token: 'secret' },
    match: { params: { teamName: 't', regionName: 'a' } },
    location: { pathname: '/team/t/region/a/agent', search: '?returnTo=%2Fteam%2Ft%2Fregion%2Fa%2Findex' },
    dispatch: value => { calls.dispatches.push(value); },
    ...propOverrides,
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
  page.props = { ...page.props, match: { params: { teamName: 't', regionName: 'b' } } };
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

test('context refresh stays inside the existing root, skips redundant updates, and logout does not leak user data or draft', async () => {
  const { page, calls } = harness();
  await page.load();
  // Embedded mode renders <main> directly without GlobalHeader
  const tree = page.render();
  assert.equal(tree.type, 'main');
  assert.equal(tree.props.style.height, '100%');

  // Unrelated Redux prop change must not trigger instance.update
  const unchangedPrev = page.props;
  page.props = { ...page.props, enterprise: { enterprise_id: 'e', name: 'Renamed' } };
  page.componentDidUpdate(unchangedPrev);
  assert.equal(calls.updates.length, 0);

  // Switching teamName inside same region updates plugin in-place without remounting
  const previous = page.props;
  page.props = {
    ...page.props,
    match: { params: { teamName: 'other', regionName: 'a' } },
    location: { pathname: '/team/other/region/a/agent', search: '' }
  };
  page.componentDidUpdate(previous);
  assert.equal(calls.updates.length, 1);
  assert.equal(calls.updates[0].context.teamName, 'other');
  assert.equal(calls.cookies.team_name, 'other');
  assert.equal(calls.cookies.region_name, 'a');
  assert.equal(calls.mounts, 1);
  const beforeLogout = page.props;
  page.props = { ...page.props, currentUser: null, enterprise: null };
  page.componentDidUpdate(beforeLogout);
  await tick();
  assert.equal(page.initialDraft, '');
  assert.equal(page.state.status, 'noRegion');
  assert.equal(calls.disposals, 1);
  assert.equal(page.buildContext().user.token, undefined);
});

test('legacy /agent/:regionName redirects into TeamLayout and handles empty cluster teams', async () => {
  // 1. Resolves from currentUser.teams when present and redirects into TeamLayout
  const fromUserTeams = harness({
    props: {
      currentUser: {
        user_id: 1,
        enterprise_id: 'e',
        teams: [
          { team_name: 'other-cluster-team', region: [{ team_region_name: 'b' }] },
          { team_name: 'target-team', team_alias: 'Target Team', region: [{ team_region_name: 'a', team_region_alias: 'Cluster A' }] }
        ]
      },
      match: { params: { regionName: 'a' } },
      location: { pathname: '/agent/a', search: '?returnTo=%2Fenterprise%2Fe%2Fclusters' }
    }
  });
  await fromUserTeams.page.load();
  assert.equal(fromUserTeams.calls.mounts, 0);
  assert.equal(fromUserTeams.calls.cookies.team_name, 'target-team');
  assert.equal(fromUserTeams.calls.cookies.region_name, 'a');
  const replaceAction = fromUserTeams.calls.dispatches.find(d => d.type === 'replace');
  assert.equal(replaceAction.path, '/team/target-team/region/a/agent?returnTo=%2Fenterprise%2Fe%2Fclusters');

  // 2. Falls back to fetchMyTeams when currentUser.teams is empty and redirects into TeamLayout
  const fromApi = harness({
    props: {
      currentUser: { user_id: 1, enterprise_id: 'e', teams: [] },
      match: { params: { regionName: 'a' } },
      location: { pathname: '/agent/a', search: '' }
    },
    fetchMyTeams: async () => ({
      list: [{ team_name: 'api-team', region_list: ['a'] }]
    })
  });
  await fromApi.page.load();
  assert.equal(fromApi.calls.mounts, 0);
  assert.equal(fromApi.calls.cookies.team_name, 'api-team');
  assert.ok(fromApi.calls.dispatches.some(d => d.type === 'replace' && d.path === '/team/api-team/region/a/agent'));

  // 3. Shows noTeam state when cluster has zero workspaces for user
  const emptyCluster = harness({
    props: {
      currentUser: {
        user_id: 1,
        enterprise_id: 'e',
        teams: [{ team_name: 'other-team', region: [{ team_region_name: 'b' }] }]
      },
      match: { params: { regionName: 'a' } },
      location: { pathname: '/agent/a', search: '' }
    }
  });
  await emptyCluster.page.load();
  assert.equal(emptyCluster.page.state.status, 'noTeam');
  assert.equal(emptyCluster.calls.mounts, 0);
  const teamHeader = emptyCluster.page.renderTeamHeader();
  assert.equal(
    teamHeader.props.getTeamLink({ teamName: 'other-team', regionName: 'b' }),
    '/team/other-team/region/b/agent'
  );
});

test('buildContext and onSelect preserve TeamLayout route, ignore stale team callbacks, and skip no-op replace', async () => {
  const { page, calls } = harness({
    props: {
      match: { params: { teamName: 't', regionName: 'a' } },
      location: {
        pathname: '/team/t/region/a/agent',
        search: '?appId=8&componentId=svc-1&componentName=API%E6%9C%8D%E5%8A%A1&sessionId=legacy&returnTo=%2Fteam%2Ft%2Fregion%2Fa%2Fapps%2F8%2Foverview'
      }
    }
  });
  const ctx = page.buildContext();
  assert.equal(ctx.teamName, 't');
  assert.equal(ctx.appId, '8');
  assert.equal(ctx.componentId, 'svc-1');
  assert.equal(ctx.componentName, 'API服务');
  assert.equal('sessionId' in ctx, false);

  await page.load();
  // Switch app without componentId: stays on TeamLayout route, deletes componentId/componentName/sessionId/teamName query
  calls.onSelect({ teamName: 't', appId: '9', sessionId: 's-new' });
  const appSwitch = calls.dispatches.filter(d => d.type === 'replace').at(-1);
  assert.equal(appSwitch.path.split('?')[0], '/team/t/region/a/agent');
  const appParams = new URLSearchParams(appSwitch.path.split('?')[1]);
  assert.equal(appParams.get('teamName'), null);
  assert.equal(appParams.get('appId'), '9');
  assert.equal(appParams.get('componentId'), null);
  assert.equal(appParams.get('componentName'), null);
  assert.equal(appParams.get('sessionId'), null);

  // Stale async callback from a different team must be ignored (never rolls back current route team)
  const countBeforeStale = calls.dispatches.filter(d => d.type === 'replace').length;
  calls.onSelect({ teamName: 'stale-old-team', appId: '9', componentId: 'svc-2', componentName: 'Worker' });
  assert.equal(calls.dispatches.filter(d => d.type === 'replace').length, countBeforeStale);
  assert.equal(calls.cookies.team_name, 't');

  // Same-team component selection updates query cleanly
  calls.onSelect({ teamName: 't', appId: '9', componentId: 'svc-2', componentName: 'Worker' });
  const compSwitch = calls.dispatches.filter(d => d.type === 'replace').at(-1);
  assert.equal(compSwitch.path.split('?')[0], '/team/t/region/a/agent');
  const compParams = new URLSearchParams(compSwitch.path.split('?')[1]);
  assert.equal(compParams.get('componentId'), 'svc-2');
  assert.equal(compParams.get('componentName'), 'Worker');

  // No-op replace when target pathname+search already matches current location
  page.props = {
    ...page.props,
    location: {
      pathname: '/team/t/region/a/agent',
      search: `?${compSwitch.path.split('?')[1]}`
    }
  };
  const countBeforeNoop = calls.dispatches.filter(d => d.type === 'replace').length;
  calls.onSelect({ teamName: 't', appId: '9', componentId: 'svc-2', componentName: 'Worker' });
  assert.equal(calls.dispatches.filter(d => d.type === 'replace').length, countBeforeNoop);
});

test('AgentPage passes regionAlias, marks enterprise admin cluster entry, and clears appId on non-app selection', async () => {
  const adminEntry = harness({
    props: {
      currentUser: {
        user_id: 1,
        enterprise_id: 'e',
        is_enterprise_admin: true,
        teams: [
          {
            team_name: 'target-team',
            team_alias: 'Target Team',
            region: [{ team_region_name: 'a', team_region_alias: '华东集群 A' }]
          }
        ]
      },
      match: { params: { regionName: 'a' } },
      location: { pathname: '/agent/a', search: '' }
    }
  });
  assert.equal(adminEntry.page.buildContext().regionAlias, '华东集群 A');
  assert.equal(adminEntry.page.buildContext().entryScope, 'cluster');
  await adminEntry.page.load();
  const redirect = adminEntry.calls.dispatches.find((d) => d.type === 'replace');
  assert.equal(redirect.path, '/team/target-team/region/a/agent?entryScope=cluster');

  // Selecting non-app session (cluster / new draft) clears appId, componentId, and entryScope from URL
  const embedded = harness({
    props: {
      currentUser: {
        user_id: 1,
        enterprise_id: 'e',
        is_enterprise_admin: true,
        teams: [
          {
            team_name: 't',
            team_alias: 'Team T',
            region: [{ team_region_name: 'a', team_region_alias: '华东集群 A' }]
          }
        ]
      },
      match: { params: { teamName: 't', regionName: 'a' } },
      location: { pathname: '/team/t/region/a/agent', search: '?appId=9&componentId=svc-1&entryScope=cluster' }
    }
  });
  await embedded.page.load();
  assert.equal(embedded.page.buildContext().regionAlias, '华东集群 A');
  assert.equal(embedded.page.buildContext().entryScope, 'cluster');
  embedded.calls.onSelect({ teamName: 't' });
  const cleared = embedded.calls.dispatches.filter((d) => d.type === 'replace').at(-1);
  assert.equal(cleared.path, '/team/t/region/a/agent');
});
