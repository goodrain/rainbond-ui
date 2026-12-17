import { createAgentChatBridge } from '../../services/agentChatBridge';
import { createAgentWorkbenchBridge } from '../../services/agentWorkbenchBridge';
import React, { Component } from 'react';
import { Button, Icon, Layout } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import { formatMessage } from '@/utils/intl';
import GlobalHeader from '../../components/GlobalHeader';
import TeamHeader from '../../layouts/components/TeamHeader';
import defaultLogo from '../../../public/logo-icon.png';
import { SystemJS } from '../../utils/importPlugins';
import { createAgentAppLoader } from '../../utils/agentAppLoader';
import {
  buildAgentPagePath,
  selectAgentPlugin,
  isEnabledAgentPlugin,
  publicAgentUser,
  safeAgentReturnPath
} from '../../utils/agentPagePolicy';
import { isRainbondInfoAgentEnabled } from '../../utils/agentVisibility';
import {
  getAgentPageAccess,
  getInstalledAgentPagePlugins,
  createAgentUserReader
} from '../../services/agentPage';
import { fetchMyTeams } from '../../services/api';
import globalUtil from '../../utils/global';
import rainbondUtil from '../../utils/rainbond';
import cookie from '../../utils/cookie';
import styles from './index.less';

const loadAgentApp = createAgentAppLoader(SystemJS);
const text = (key) => formatMessage({ id: `agentPage.${key}` });

@connect(({ user, global, agent }) => ({
  currentUser: user.currentUser,
  rainbondInfo: global.rainbondInfo,
  enterprise: global.enterprise,
  initialDraft: agent && agent.draft,
  entryGate: agent && agent.entryGate
}))
export default class AgentPage extends Component {
  state = { status: 'loading', plugin: null, userTeams: [] };

  componentDidMount() {
    this.active = true;
    this.initialDraft = this.props.initialDraft || '';
    this.lastContextUpdateKey = '';
    this.props.dispatch({ type: 'agent/hide' });
    this.syncWorkspaceCookies(this.teamName(), this.regionName());
    this.load();
  }

  componentDidUpdate(prevProps) {
    if (
      this.scopeKey(prevProps) !== this.scopeKey(this.props) ||
      this.isEmbeddedInTeamLayout(prevProps) !== this.isEmbeddedInTeamLayout(this.props)
    ) {
      if (
        (prevProps.currentUser || {}).user_id !==
        (this.props.currentUser || {}).user_id
      ) {
        this.initialDraft = '';
      }
      this.resolvedDefaultTeam = null;
      this.lastContextUpdateKey = '';
      this.load();
    } else {
      const activeTeamName = this.teamName();
      if (activeTeamName) {
        this.resolvedDefaultTeam = null;
        this.syncWorkspaceCookies(activeTeamName, this.regionName());
      }
      if (this.instance) {
        const nextContextKey = this.contextUpdateKey(this.props);
        if (nextContextKey !== this.lastContextUpdateKey) {
          this.lastContextUpdateKey = nextContextKey;
          try {
            this.instance.update(this.options());
          } catch (error) {
            this.disposeInstance();
            this.setState({ status: 'failed' });
          }
        }
      }
    }
  }

  componentWillUnmount() {
    this.active = false;
    this.generation += 1;
    this.disposeInstance();
  }

  query = (props = this.props) =>
    new URLSearchParams((props.location && props.location.search) || '');

  enterpriseId = (props = this.props) =>
    (props.enterprise && props.enterprise.enterprise_id) ||
    (props.currentUser && props.currentUser.enterprise_id) ||
    '';

  regionName = (props = this.props) => {
    const user = props.currentUser || {};
    return (
      (props.match && props.match.params && props.match.params.regionName) ||
      cookie.get('region_name') ||
      (user.teams &&
        user.teams[0] &&
        user.teams[0].region &&
        user.teams[0].region[0] &&
        user.teams[0].region[0].team_region_name) ||
      ''
    );
  };

  regionAlias = (props = this.props) => {
    const region = this.regionName(props);
    if (!region) return '';
    const teamName = this.teamName(props);
    const teams =
      props === this.props
        ? this.getAvailableTeams()
        : (props.currentUser && Array.isArray(props.currentUser.teams)
            ? props.currentUser.teams
            : this.state.userTeams || []);
    const orderedTeams = teamName
      ? [
          ...teams.filter((item) => (item.team_name || item.tenant_name) === teamName),
          ...teams.filter((item) => (item.team_name || item.tenant_name) !== teamName)
        ]
      : teams;
    for (const team of orderedTeams) {
      const regions = team && (team.region_list || team.region);
      if (!Array.isArray(regions)) continue;
      const matched = regions.find(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item.team_region_name || item.region_name) === region
      );
      if (matched && (matched.team_region_alias || matched.region_alias)) {
        return matched.team_region_alias || matched.region_alias;
      }
    }
    return region;
  };

  isEmbeddedInTeamLayout = (props = this.props) =>
    !!(props.match && props.match.params && props.match.params.teamName);

  teamName = (props = this.props) => {
    const paramTeam =
      (props.match && props.match.params && props.match.params.teamName) || '';
    if (paramTeam) {
      return paramTeam;
    }
    const queryTeam = this.query(props).get('teamName') || '';
    if (queryTeam) {
      return queryTeam;
    }
    const region = this.regionName(props);
    return (
      (this.resolvedDefaultTeam &&
        this.resolvedDefaultTeam.regionName === region &&
        this.resolvedDefaultTeam.teamName) ||
      ''
    );
  };

  getAvailableTeams = () => {
    const { currentUser } = this.props;
    if (
      currentUser &&
      Array.isArray(currentUser.teams) &&
      currentUser.teams.length > 0
    ) {
      return currentUser.teams;
    }
    return this.state.userTeams || [];
  };

  teamHasRegion = (team, regionName) => {
    if (!team || !regionName) {
      return false;
    }
    const regions = team.region_list || team.region || [];
    return (Array.isArray(regions) ? regions : [regions]).some(
      (region) =>
        (typeof region === 'string'
          ? region
          : region && (region.team_region_name || region.region_name)) ===
        regionName
    );
  };

  syncWorkspaceCookies = (teamName, regionName) => {
    if (teamName && regionName) {
      cookie.set('team_name', teamName);
      cookie.set('region_name', regionName);
    }
  };

  handleHeaderTeamChange = (item) => {
    if (item && item.teamName && item.regionName) {
      this.syncWorkspaceCookies(item.teamName, item.regionName);
    }
  };

  renderTeamHeader = () => {
    const { enterprise } = this.props;
    const regionName = this.regionName();
    const teamName = this.teamName();
    const enterpriseId = this.enterpriseId();
    const teams = this.getAvailableTeams();
    const matchedTeam = teamName
      ? teams.find((item) => (item.team_name || item.tenant_name) === teamName)
      : null;
    const matchedRegions =
      matchedTeam && (matchedTeam.region_list || matchedTeam.region);
    const matchedRegion =
      regionName && Array.isArray(matchedRegions)
        ? matchedRegions.find(
            (item) =>
              (typeof item === 'string'
                ? item
                : item && (item.team_region_name || item.region_name)) ===
              regionName
          )
        : null;

    const currentEnterprise =
      enterprise && enterprise.enterprise_id
        ? enterprise
        : enterpriseId
        ? { enterprise_id: enterpriseId }
        : {};
    const currentTeam = teamName
      ? {
          ...(matchedTeam || {}),
          team_name: teamName,
          team_alias:
            (matchedTeam &&
              (matchedTeam.team_alias || matchedTeam.tenant_alias)) ||
            teamName
        }
      : null;
    const currentRegion = regionName
      ? {
          ...(matchedRegion && typeof matchedRegion === 'object'
            ? matchedRegion
            : {}),
          team_region_name: regionName,
          team_region_alias:
            (matchedRegion &&
              typeof matchedRegion === 'object' &&
              (matchedRegion.team_region_alias || matchedRegion.region_alias)) ||
            regionName
        }
      : null;

    return (
      <TeamHeader
        teamName={teamName}
        currentEnterprise={currentEnterprise}
        currentTeam={currentTeam}
        currentRegion={currentRegion}
        changeTeam={this.handleHeaderTeamChange}
        getTeamLink={(item) =>
          buildAgentPagePath({
            regionName: item.regionName,
            teamName: item.teamName,
            returnTo: this.query().get('returnTo')
          })
        }
      />
    );
  };

  scopeKey = (props) =>
    JSON.stringify([
      props.currentUser && props.currentUser.user_id,
      this.enterpriseId(props),
      this.regionName(props),
      isRainbondInfoAgentEnabled(props.rainbondInfo)
    ]);

  contextUpdateKey = (props = this.props) => {
    const query = this.query(props);
    const user = publicAgentUser(props.currentUser);
    return JSON.stringify([
      this.enterpriseId(props) || user.enterprise_id,
      this.regionName(props),
      this.regionAlias(props),
      this.teamName(props),
      query.get('appId') || '',
      query.get('componentId') || '',
      query.get('componentName') || '',
      query.get('entryScope') || '',
      cookie.get('language') || 'zh-CN',
      globalUtil.getPublicColor('primary-color') || ''
    ]);
  };

  buildContext = () => {
    const user = publicAgentUser(this.props.currentUser);
    const query = this.query();
    const entryScope =
      query.get('entryScope') ||
      (!this.isEmbeddedInTeamLayout() &&
      !query.get('teamName') &&
      !query.get('appId') &&
      user.is_enterprise_admin
        ? 'cluster'
        : '');
    return {
      user,
      enterpriseId: this.enterpriseId() || user.enterprise_id,
      regionName: this.regionName(),
      regionAlias: this.regionAlias(),
      teamName: this.teamName(),
      appId: query.get('appId') || '',
      componentId: query.get('componentId') || '',
      componentName: query.get('componentName') || '',
      ...(entryScope ? { entryScope } : {}),
      locale: cookie.get('language') || 'zh-CN',
      theme: { primaryColor: globalUtil.getPublicColor('primary-color') },
      initialDraft: this.initialDraft || ''
    };
  };

  options = () => {
    const scope = this.scopeKey(this.props);
    const generation = this.generation;
    if (!this.chatBridge || this.chatBridgeGeneration !== generation) {
      this.chatBridgeGeneration = generation;
      const plugin = this.agentInstallation || this.state.plugin;
      this.workbenchBridge =
        plugin &&
        createAgentWorkbenchBridge({
          regionName: this.regionName(),
          pluginName: plugin.name,
          readUser: () => this.props.currentUser,
          isActive: () =>
            this.active &&
            this.generation === generation &&
            scope === this.scopeKey(this.props)
        });
      this.chatBridge =
        plugin &&
        createAgentChatBridge({
          regionName: this.regionName(),
          pluginName: plugin.name,
          readUser: () => this.props.currentUser,
          isActive: () =>
            this.active &&
            this.generation === generation &&
            scope === this.scopeKey(this.props),
          onSelect: (value = {}) => {
            const currentTeamName = this.teamName();
            const regionName = this.regionName();
            if (
              value.teamName &&
              currentTeamName &&
              value.teamName !== currentTeamName
            ) {
              return;
            }
            const targetTeamName = value.teamName || currentTeamName;
            const query = this.query();
            const currentAppId = query.get('appId') || '';
            const nextAppId = value.appId || '';
            const embedded = this.isEmbeddedInTeamLayout();
            if (embedded) {
              query.delete('teamName');
            } else if (targetTeamName) {
              query.set('teamName', targetTeamName);
            } else {
              query.delete('teamName');
            }
            ['appId', 'componentId', 'componentName'].forEach((key) => {
              if (value[key]) query.set(key, value[key]);
              else query.delete(key);
            });
            if (nextAppId !== currentAppId && !value.componentId) {
              query.delete('componentId');
              query.delete('componentName');
            }
            query.delete('sessionId');
            query.delete('entryScope');
            if (targetTeamName && regionName) {
              this.syncWorkspaceCookies(targetTeamName, regionName);
            }
            const nextSearch = query.toString();
            const nextPathname =
              embedded && targetTeamName && regionName
                ? `/team/${encodeURIComponent(
                    targetTeamName
                  )}/region/${encodeURIComponent(regionName)}/agent`
                : `/agent/${encodeURIComponent(regionName)}`;
            const nextPath = `${nextPathname}${nextSearch ? `?${nextSearch}` : ''}`;
            const currentPathname =
              (this.props.location && this.props.location.pathname) || '';
            const currentSearch =
              (this.props.location && this.props.location.search) || '';
            if (nextPath === `${currentPathname}${currentSearch}`) {
              return;
            }
            this.props.dispatch(routerRedux.replace(nextPath));
          }
        });
    }
    return {
      page: 'other',
      context: this.buildContext(),
      bridge: {
        actions: {
          back: this.back,
          openWebTerminal: this.openWebTerminal,
          openNativePage: this.openNativePage,
          ...(this.props.currentUser &&
          this.props.currentUser.is_enterprise_admin &&
          this.state.plugin &&
          this.state.plugin.name
            ? { openSettings: this.openSettings }
            : {})
        },
        capabilities: { agentChat: 2, workbench: 1 },
        api: {
          ...(this.chatBridge || {}),
          ...(this.workbenchBridge ? { workbench: this.workbenchBridge } : {}),
          getCurrentUser: createAgentUserReader(
            () => this.props.currentUser,
            () =>
              this.active &&
              this.generation === generation &&
              scope === this.scopeKey(this.props)
          )
        }
      }
    };
  };

  navigate = (path) => this.props.dispatch(routerRedux.push(path));
  back = () => this.navigate(safeAgentReturnPath(this.query().get('returnTo')));
  openWebTerminal = ({ teamName, regionName, serviceAlias } = {}) => {
    const team = teamName || this.teamName();
    const region = regionName || this.regionName();
    if (!team || !region || !serviceAlias) return;
    const url = `/#/team/${encodeURIComponent(team)}/region/${encodeURIComponent(
      region
    )}/components/${encodeURIComponent(serviceAlias)}/webconsole`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  openNativePage = ({ kind, teamName, regionName, appId, componentId, tab } = {}) => {
    const team = teamName || this.teamName();
    const region = regionName || this.regionName();
    const targetApp = appId || this.query().get('appId') || '';
    if (!team || !region || !targetApp) return;
    const appBase = `/team/${encodeURIComponent(team)}/region/${encodeURIComponent(
      region
    )}/apps/${encodeURIComponent(targetApp)}`;
    if (kind === 'component' && componentId) {
      const componentTabMap = {
        overview: { tab: 'overview' },
        logs: { tab: 'log' },
        network: { tab: 'advancedSettings', subTab: 'port' },
        config: { tab: 'advancedSettings', subTab: 'environmentConfiguration' },
        build_scale: { tab: 'advancedSettings', subTab: 'expansion' }
      };
      const mapped = componentTabMap[tab] || { tab: 'overview' };
      const qs = new URLSearchParams({
        type: 'components',
        componentID: componentId,
        tab: mapped.tab
      });
      if (mapped.subTab) qs.set('subTab', mapped.subTab);
      this.navigate(`${appBase}/overview?${qs.toString()}`);
      return;
    }
    if (kind === 'gateway' || (kind === 'app' && tab === 'gateway')) {
      this.navigate(`${appBase}/gateway`);
      return;
    }
    if (kind === 'app' && tab === 'versions') {
      this.navigate(`${appBase}/version`);
      return;
    }
    if (kind === 'app' && tab === 'upgrade') {
      this.navigate(`${appBase}/upgrade`);
      return;
    }
    this.navigate(`${appBase}/overview`);
  };
  openExtension = () =>
    this.navigate(
      `/enterprise/${encodeURIComponent(
        this.buildContext().enterpriseId
      )}/extension`
    );
  openSettings = () => {
    if (
      !this.props.currentUser ||
      !this.props.currentUser.is_enterprise_admin ||
      !this.state.plugin
    )
      return;
    const { enterpriseId, regionName } = this.buildContext();
    this.navigate(
      `/enterprise/${encodeURIComponent(
        enterpriseId
      )}/plugins/${encodeURIComponent(regionName)}/${encodeURIComponent(
        this.state.plugin.name
      )}?regionName=${encodeURIComponent(regionName)}`
    );
  };

  disposeInstance = () => {
    const instance = this.instance;
    this.instance = null;
    try {
      if (instance) instance.unmount();
    } catch (error) {
      // A broken plugin cleanup must not prevent navigation or a fresh load.
    } finally {
      if (this.slot) this.slot.textContent = '';
    }
  };

  load = async (reload = false) => {
    const generation = (this.generation || 0) + 1;
    this.generation = generation;
    const scope = this.scopeKey(this.props);
    const isCurrent = () =>
      this.active &&
      this.generation === generation &&
      scope === this.scopeKey(this.props);
    this.resolvedDefaultTeam = null;
    this.disposeInstance();
    this.setState({ status: 'loading', plugin: null });
    try {
      const { enterpriseId, regionName } = this.buildContext();
      if (!isRainbondInfoAgentEnabled(this.props.rainbondInfo)) {
        this.setState({ status: 'hidden' });
        return;
      }
      if (!enterpriseId || !regionName) {
        this.setState({ status: 'noRegion' });
        return;
      }
      const embedded = this.isEmbeddedInTeamLayout();
      let activeTeamName = this.teamName();
      if (!activeTeamName) {
        const userTeams =
          this.props.currentUser && this.props.currentUser.teams;
        let teams =
          Array.isArray(userTeams) && userTeams.length > 0 ? userTeams : null;
        if (!teams && typeof fetchMyTeams === 'function') {
          try {
            const teamRes = await fetchMyTeams({
              enterprise_id: enterpriseId,
              page: 1,
              page_size: 100
            });
            if (!isCurrent()) return;
            teams = Array.isArray(teamRes && teamRes.list) ? teamRes.list : [];
            this.setState({ userTeams: teams });
          } catch (error) {
            if (!isCurrent()) return;
            teams = [];
          }
        }
        const matchedTeam = (teams || []).find((team) =>
          this.teamHasRegion(team, regionName)
        );
        activeTeamName =
          (matchedTeam && (matchedTeam.team_name || matchedTeam.tenant_name)) ||
          '';
        if (!activeTeamName) {
          this.setState({ status: 'noTeam' });
          return;
        }
        this.resolvedDefaultTeam = { regionName, teamName: activeTeamName };
      }
      this.syncWorkspaceCookies(activeTeamName, regionName);
      if (!embedded) {
        const query = this.query();
        const isClusterAdminEntry =
          Boolean(
            this.props.currentUser && this.props.currentUser.is_enterprise_admin
          ) &&
          !query.get('teamName') &&
          !query.get('appId');
        const targetPath = buildAgentPagePath({
          regionName,
          teamName: activeTeamName,
          appId: query.get('appId') || '',
          componentId: query.get('componentId') || '',
          componentName: query.get('componentName') || '',
          returnTo: query.get('returnTo') || ''
        });
        const nextPath = isClusterAdminEntry
          ? `${targetPath}${targetPath.includes('?') ? '&' : '?'}entryScope=cluster`
          : targetPath;
        this.props.dispatch(routerRedux.replace(nextPath));
        return;
      }
      const currentUser = this.props.currentUser;
      const entryGate = this.props.entryGate;
      const accessCacheKey = currentUser
        ? `${currentUser.user_id || ''}:${currentUser.enterprise_id || ''}`
        : '';
      const cachedAccess =
        !reload &&
        entryGate &&
        entryGate.accessLoaded &&
        entryGate.access &&
        typeof entryGate.access.can_open_agent === 'boolean' &&
        (!accessCacheKey || entryGate.accessCacheKey === accessCacheKey)
          ? entryGate.access
          : null;
      const [access, plugins] = await Promise.all([
        cachedAccess ? Promise.resolve(cachedAccess) : getAgentPageAccess(),
        getInstalledAgentPagePlugins(enterpriseId, regionName)
      ]);
      if (!isCurrent()) return;
      if (!access.can_open_agent) {
        this.setState({ status: 'denied' });
        return;
      }
      const plugin = selectAgentPlugin(plugins);
      if (!plugin) {
        this.setState({ status: 'missing' });
        return;
      }
      this.agentInstallation = plugin;
      this.setState({ plugin });
      if (!isEnabledAgentPlugin(plugin)) {
        this.setState({ status: 'disabled' });
        return;
      }
      if (plugin.plugin_type !== 'JSInject') {
        this.setState({ status: 'upgrade' });
        return;
      }
      const app = await loadAgentApp(plugin, regionName, {
        reload: reload ? Date.now() : undefined
      });
      if (!isCurrent()) return;
      const container = document.createElement('div');
      container.style.height = '100%';
      this.slot.appendChild(container);
      const instance = await app.mount(container, this.options());
      if (
        !instance ||
        typeof instance.update !== 'function' ||
        typeof instance.unmount !== 'function'
      ) {
        if (instance && typeof instance.unmount === 'function')
          instance.unmount();
        const error = new Error('Invalid application lifecycle');
        error.code = 'AGENT_APP_UPGRADE_REQUIRED';
        throw error;
      }
      if (!isCurrent()) {
        instance.unmount();
        container.remove();
        return;
      }
      this.instance = instance;
      this.lastContextUpdateKey = this.contextUpdateKey(this.props);
      this.setState({ status: 'ready' });
      this.props.dispatch({ type: 'agent/saveDraft', payload: '' });
    } catch (error) {
      if (!isCurrent()) return;
      this.disposeInstance();
      this.setState({
        status:
          error && error.code === 'AGENT_APP_UPGRADE_REQUIRED'
            ? 'upgrade'
            : 'failed'
      });
    }
  };

  render() {
    const { status } = this.state;
    const { currentUser, rainbondInfo, enterprise, location } = this.props;
    const embedded = this.isEmbeddedInTeamLayout();
    const enterpriseId = this.enterpriseId();
    const fetchLogo =
      rainbondUtil.fetchLogo(rainbondInfo, enterprise) || defaultLogo;
    const admin = currentUser && currentUser.is_enterprise_admin;
    const installationState = ['missing', 'disabled', 'upgrade'].includes(
      status
    );
    const content = (
      <main
        className={
          embedded && styles.embeddedPage
            ? `${styles.page} ${styles.embeddedPage}`
            : styles.page
        }
        style={embedded ? { height: '100%' } : undefined}
        aria-label={text('title')}
      >
        <div
          className={styles.slot}
          ref={(node) => {
            this.slot = node;
          }}
          aria-hidden={status !== 'ready'}
        />
        {status === 'loading' && (
          <section className={styles.skeletonShell} role="status" aria-live="polite" aria-label={text('loading.title')}>
            <aside className={styles.skeletonSidebar}>
              <div className={styles.skeletonBar} style={{ width: '68%', height: 28 }} />
              <div className={styles.skeletonBar} style={{ width: '92%', height: 34 }} />
              <div className={styles.skeletonBar} style={{ width: '84%', height: 34 }} />
              <div className={styles.skeletonBar} style={{ width: '76%', height: 34 }} />
            </aside>
            <div className={styles.skeletonMain}>
              <div className={styles.skeletonBar} style={{ width: '34%', height: 22 }} />
              <div className={styles.skeletonBar} style={{ width: '74%', height: 18 }} />
              <div className={styles.skeletonBar} style={{ width: '58%', height: 18 }} />
            </div>
          </section>
        )}
        {status !== 'ready' && status !== 'loading' && (
          <section className={styles.status} role="status" aria-live="polite">
            <Icon
              className={styles.statusIcon}
              type={installationState ? 'appstore' : 'info-circle'}
            />
            <h1>{text(`${status}.title`)}</h1>
            <p>{text(`${status}.description`)}</p>
            {installationState && !admin && <p>{text('contactAdmin')}</p>}
            <div className={styles.actions}>
              <Button onClick={this.back}>{text('back')}</Button>
              {installationState && admin && (
                <Button type="primary" onClick={this.openExtension}>
                  {text('extension')}
                </Button>
              )}
              {['failed', 'upgrade', 'missing', 'disabled'].includes(
                status
              ) && (
                <Button onClick={() => this.load(true)}>
                  {text('retry')}
                </Button>
              )}
            </div>
          </section>
        )}
      </main>
    );

    if (embedded) {
      return content;
    }

    return (
      <Layout className={styles.layout}>
        <GlobalHeader
          eid={enterpriseId}
          logo={fetchLogo}
          currentUser={currentUser}
          collapsed={false}
          isMobile={false}
          teamName={this.teamName()}
          regionName={this.regionName()}
          pathname={(location && location.pathname) || ''}
          activeRouteKey={`${(location && location.pathname) || ''}${
            (location && location.search) || ''
          }`}
          customHeader={this.renderTeamHeader}
        />
        {content}
      </Layout>
    );
  }
}
