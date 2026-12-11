const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { transformSync } = require('@babel/core');
const { buildAgentPagePath } = require('../utils/agentPagePolicy');
const { createTeamOverviewBootstrap, createTeamOverviewScope } = require('../utils/teamOverviewBootstrap');
const { isTeamOverviewResponse } = require('../components/Team/TeamEventList/helpers');
const { getFallbackRoute, isMissingResourceError } = require('../utils/missingResourceHelpers');
const { shouldShowCustomerServiceFloat } = require('./customerServiceFloatVisibility');
const { buildTeamMenuEnterpriseSettings } = require('./teamMenuEnterprise');

const source = fs.readFileSync(`${__dirname}/TeamLayout.js`, 'utf8');
const classSource = source.slice(
  source.indexOf('class TeamLayout extends'),
  source.indexOf('export default connect')
);
const { code } = transformSync(`${classSource}\nmodule.exports = TeamLayout;`, {
  babelrc: false,
  configFile: false,
  presets: [require('@umijs/deps/compiled/babel/preset-react').default]
});

function createUser() {
  return {
    user_id: 1,
    enterprise_id: 'eid-1',
    is_enterprise_admin: true,
    teams: [
      {
        team_name: 'team-a',
        team_alias: 'Team A',
        tenant_actions: [],
        region: [{ team_region_name: 'reg-1', team_region_alias: 'Cluster 1', region_status: '1' }]
      },
      {
        team_name: 'team-b',
        team_alias: 'Team B',
        tenant_actions: [],
        region: [{ team_region_name: 'reg-1', team_region_alias: 'Cluster 1', region_status: '1' }]
      },
      {
        team_name: 'team-c',
        team_alias: 'Team C',
        tenant_actions: [],
        region: [
          { team_region_name: 'reg-1', team_region_alias: 'Cluster 1', region_status: '1' },
          { team_region_name: 'reg-2', team_region_alias: 'Cluster 2', region_status: '1' }
        ]
      }
    ]
  };
}

test('TeamLayout keeps GlobalHeader mounted across team/agent transitions and consecutive A->B->C->A switches', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    url: 'http://localhost/#/team/team-a/region/reg-1/index',
    pretendToBeVisual: true
  });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    MessageChannel: undefined,
    requestAnimationFrame: cb => setTimeout(cb, 0),
    cancelAnimationFrame: clearTimeout
  };
  const previous = Object.fromEntries(
    Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(global, key)])
  );
  Object.entries(globals).forEach(([key, value]) =>
    Object.defineProperty(global, key, { configurable: true, writable: true, value })
  );

  let ReactDOM;
  try {
    const React = require('react');
    ReactDOM = require('react-dom');
    const { act } = require('react-dom/test-utils');

    const headerEvents = { mounts: 0, unmounts: 0, renders: [] };
    const agentEvents = { mounts: 0, unmounts: 0 };
    const routerPropsLog = [];
    const teamHeaderLog = [];
    const pendingFetchCurrent = [];

    class SpyGlobalHeader extends React.PureComponent {
      componentDidMount() {
        headerEvents.mounts += 1;
      }
      componentWillUnmount() {
        headerEvents.unmounts += 1;
      }
      render() {
        headerEvents.renders.push({
          teamName: this.props.teamName,
          regionName: this.props.regionName,
          pathname: this.props.pathname
        });
        return React.createElement(
          'header',
          { 'data-team': this.props.teamName },
          this.props.customHeader ? this.props.customHeader() : null
        );
      }
    }

    class SpyAgentChild extends React.Component {
      componentDidMount() {
        agentEvents.mounts += 1;
      }
      componentWillUnmount() {
        agentEvents.unmounts += 1;
      }
      render() {
        return React.createElement('div', { id: 'agent-child' }, this.props.teamName);
      }
    }

    const box = ({ children }) => React.createElement('div', null, children);
    const LayoutComp = Object.assign(box, { Content: box });
    const cookies = {};
    const currentUser = createUser();

    const sandbox = {
      module: { exports: {} },
      React,
      Fragment: React.Fragment,
      PureComponent: React.PureComponent,
      PropTypes: { object: {}, string: {} },
      URLSearchParams,
      window: dom.window,
      document: dom.window.document,
      setTimeout,
      clearTimeout,
      classNames: (...args) => args.filter(Boolean).join(' '),
      query: {},
      isMobile: false,
      enquireScreen: () => {},
      logo: 'logo.png',
      Layout: LayoutComp,
      Content: box,
      Icon: box,
      Alert: box,
      Tooltip: box,
      Modal: { defaultProps: {} },
      notification: { warning() {} },
      Redirect: () => null,
      routerRedux: { push: path => ({ type: 'push', path }), replace: path => ({ type: 'replace', path }) },
      formatMessage: ({ defaultMessage, id }) => defaultMessage || id,
      DocumentTitle: ({ children }) => children,
      ContainerQuery: ({ children }) => children({}),
      TransitionGroup: box,
      CSSTransition: box,
      Context: React.createContext({}),
      Authorized: ({ children }) => children,
      GlobalHeader: SpyGlobalHeader,
      GlobalRouter: props => {
        routerPropsLog.push({ showMenu: props.showMenu, pathname: props.pathname });
        return React.createElement('aside', { 'data-show-menu': String(props.showMenu) });
      },
      TeamHeader: props => {
        teamHeaderLog.push({
          teamName: props.teamName,
          currentTeamName: props.currentTeam && props.currentTeam.team_name,
          currentRegionName: props.currentRegion && props.currentRegion.team_region_name,
          getTeamLink: props.getTeamLink
        });
        return React.createElement('div', { 'data-team-header': props.teamName });
      },
      AppHeader: box,
      CustomFooter: () => React.createElement('footer', null, 'footer'),
      PageLoading: () => React.createElement('div', { id: 'page-loading' }, 'loading'),
      Exception: () => React.createElement('div', null, '403'),
      Overdue: () => React.createElement('div', null, 'overdue'),
      AuthCompany: () => null,
      MemoryTip: () => null,
      ServiceOrder: () => null,
      CustomerServiceFloat: () => null,
      cookie: {
        get: key => cookies[key] || '',
        set: (key, value) => { cookies[key] = value; }
      },
      globalUtil: {
        getAppID: pathname => {
          const m = String(pathname || '').match(/\/apps\/([^/]+)/);
          return m ? m[1] : '';
        },
        getComponentID: () => '',
        getCurrTeamName: () => cookies.team_name || '',
        getCurrRegionName: () => cookies.region_name || '',
        getPublicColor: () => '#f5f5f5'
      },
      rainbondUtil: {
        isEnableBillingFunction: () => false,
        fetchLogo: () => 'logo.png',
        fetchSiteTitle: () => 'Rainbond'
      },
      roleUtil: {
        queryPermissionsInfo: () => ({ isAccess: false })
      },
      userUtil: {
        getTeamByTeamName: (user, name) =>
          ((user && user.teams) || []).find(t => t.team_name === name) || null,
        hasTeamAndRegion: (user, teamName, regionName) => {
          const team = ((user && user.teams) || []).find(t => t.team_name === teamName);
          return ((team && team.region) || []).find(r => r.team_region_name === regionName) || null;
        },
        isCompanyAdmin: () => true
      },
      PluginUtil: { isInstallPlugin: () => false },
      getMenuData: () => [],
      getAppMenuData: () => [],
      handleAPIError: () => {},
      notifyAPIWarning: () => {},
      buildAgentPagePath,
      createTeamOverviewBootstrap,
      createTeamOverviewScope,
      isTeamOverviewResponse,
      getFallbackRoute,
      isMissingResourceError,
      shouldShowCustomerServiceFloat,
      buildTeamMenuEnterpriseSettings
    };

    vm.runInNewContext(code, sandbox);
    const TeamLayout = sandbox.module.exports;

    const dispatch = action => {
      if (action.type === 'region/getEnterpriseLicense' && action.callback) {
        action.callback({ status_code: 200, bean: { valid: true } });
      } else if (action.type === 'global/fetchEnterpriseList' && action.callback) {
        action.callback({ status_code: 200, list: [{ enterprise_id: 'eid-1' }] });
      } else if (action.type === 'user/fetchCurrent' && action.callback) {
        pendingFetchCurrent.push(action);
      } else if (action.type === 'global/getTeamOverview' && action.callback) {
        action.callback({ status_code: 200, bean: { eid: 'eid-1', team_id: 'tid-1' } });
      }
    };

    const renderRoute = (teamName, regionName, suffix, search = '') => {
      const pathname = `/team/${teamName}/region/${regionName}/${suffix}`;
      dom.window.location.hash = `#${pathname}${search}`;
      const child =
        suffix === 'agent'
          ? React.createElement(SpyAgentChild, { teamName, regionName })
          : React.createElement('div', { id: 'team-page' }, suffix);
      act(() => {
        ReactDOM.render(
          React.createElement(
            TeamLayout,
            {
              dispatch,
              currentUser,
              enterprise: { enterprise_id: 'eid-1' },
              rainbondInfo: { is_saas: false },
              currentTeamPermissionsInfo: { team: {} },
              collapsed: false,
              groupDetail: {},
              match: { params: { teamName, regionName } },
              location: { pathname, search }
            },
            child
          ),
          dom.window.document.getElementById('root')
        );
      });
    };

    // 1. Mount on team overview
    renderRoute('team-a', 'reg-1', 'index');
    assert.equal(headerEvents.mounts, 1);
    assert.equal(headerEvents.unmounts, 0);

    // 2. Enter Agent page inside TeamLayout -> GlobalHeader must NOT unmount
    renderRoute('team-a', 'reg-1', 'agent', '?returnTo=%2Fteam%2Fteam-a%2Fregion%2Freg-1%2Findex');
    assert.equal(headerEvents.mounts, 1);
    assert.equal(headerEvents.unmounts, 0);
    assert.equal(agentEvents.mounts, 1);
    assert.equal(agentEvents.unmounts, 0);
    assert.equal(routerPropsLog.at(-1).showMenu, false);
    const agentTeamLink = teamHeaderLog.at(-1).getTeamLink({
      teamName: 'team-b',
      regionName: 'reg-1'
    });
    assert.equal(
      agentTeamLink,
      '/team/team-b/region/reg-1/agent?returnTo=%2Fteam%2Fteam-a%2Fregion%2Freg-1%2Findex'
    );

    // 3. Consecutive team switches A -> B -> C -> A on Agent page (same cluster)
    const firstFetchCount = pendingFetchCurrent.length;
    renderRoute('team-b', 'reg-1', 'agent');
    assert.equal(headerEvents.renders.at(-1).teamName, 'team-b');
    assert.equal(teamHeaderLog.at(-1).currentTeamName, 'team-b');
    renderRoute('team-c', 'reg-1', 'agent');
    assert.equal(headerEvents.renders.at(-1).teamName, 'team-c');
    assert.equal(teamHeaderLog.at(-1).currentTeamName, 'team-c');
    renderRoute('team-a', 'reg-1', 'agent');
    assert.equal(headerEvents.renders.at(-1).teamName, 'team-a');
    assert.equal(teamHeaderLog.at(-1).currentTeamName, 'team-a');

    // GlobalHeader never unmounts across all transitions
    assert.equal(headerEvents.mounts, 1);
    assert.equal(headerEvents.unmounts, 0);

    // AgentPage child stays mounted inside same cluster across A -> B -> C -> A
    assert.equal(agentEvents.mounts, 1);
    assert.equal(agentEvents.unmounts, 0);

    // Stale fetchCurrent response from earlier team-b switch must be discarded
    const staleTeamBAction = pendingFetchCurrent
      .slice(firstFetchCount)
      .find(a => a.payload && a.payload.team_name === 'team-b');
    assert.ok(staleTeamBAction, 'expected pending fetchCurrent for team-b');
    act(() => {
      staleTeamBAction.callback({ status_code: 200, bean: currentUser });
    });
    assert.equal(teamHeaderLog.at(-1).currentTeamName, 'team-a');

    // 4. Cross-cluster switch to reg-2 remounts AgentPage child, still keeps GlobalHeader mounted
    renderRoute('team-c', 'reg-2', 'agent');
    assert.equal(headerEvents.mounts, 1);
    assert.equal(headerEvents.unmounts, 0);
    assert.equal(agentEvents.mounts, 2);
    assert.equal(agentEvents.unmounts, 1);
    assert.equal(teamHeaderLog.at(-1).currentTeamName, 'team-c');
    assert.equal(teamHeaderLog.at(-1).currentRegionName, 'reg-2');

    // 5. Exit Agent back to team index -> GlobalHeader still never unmounts
    renderRoute('team-c', 'reg-2', 'index');
    assert.equal(headerEvents.mounts, 1);
    assert.equal(headerEvents.unmounts, 0);
    assert.equal(routerPropsLog.at(-1).showMenu, true);
  } finally {
    if (ReactDOM) ReactDOM.unmountComponentAtNode(dom.window.document.getElementById('root'));
    dom.window.close();
    Object.keys(globals).forEach(key => {
      if (previous[key]) Object.defineProperty(global, key, previous[key]);
      else delete global[key];
    });
  }
});
