/* eslint-disable no-unused-expressions */
/* eslint-disable no-shadow */
/* eslint-disable prefer-destructuring */
/* eslint-disable react/sort-comp */
import { Layout } from 'antd';
import classNames from 'classnames';
import { connect } from 'dva';
import { Redirect, routerRedux } from 'dva/router';
import { enquireScreen } from 'enquire-js';
import deepEqual from 'lodash.isequal';
import memoizeOne from 'memoize-one';
import pathToRegexp from 'path-to-regexp';
import PropTypes from 'prop-types';
import { stringify } from 'querystring';
import React, { Fragment, PureComponent } from 'react';
import { TransitionGroup, CSSTransition } from 'react-transition-group';
import { ContainerQuery } from 'react-container-query';
import ReactDOM from "react-dom"
import DocumentTitle from 'react-document-title';
import logo from '../../public/logo-icon.png';
import {
  getMenuData,
  getPlatformSettingsMenuData,
  isSettingsSubTabRoute,
  isWorkspaceEnterpriseRoute
} from '../common/enterpriseMenu';
import {
  getMenuData as getTeamWorkspaceMenuData,
  getPlatformSettingsSubTabs
} from '../common/teamMenu';
import SettingsSubTabs from './components/SettingsSubTabs';
import AuthCompany from '../components/AuthCompany';
import GlobalHeader from '../components/GlobalHeader';
import GlobalRouter from '../components/GlobalRouter';
import PageLoading from '../components/PageLoading';
import ServiceOrder from '../components/ServiceOrder';
import Authorized from '../utils/Authorized';
import globalUtil from '../utils/global';
import rainbondUtil from '../utils/rainbond';
import userUtil from '../utils/user';
import MemoryTip from './MemoryTip';
import Context from './MenuContext';
import Shell from "../components/Shell"
import styles from './EnterpriseLayout.less'
import pluginUtile from '../utils/pulginUtils'
import CustomFooter from "./CustomFooter"
import { createPluginInitializationLoader, subscribeEnterprisePluginsChanged } from '../utils/pluginInitialization';
const { Content } = Layout;

const getBreadcrumbNameMap = memoizeOne(meun => {
  const routerMap = {};
  const mergeMeunAndRouter = meunData => {
    meunData.forEach(meunItem => {
      if (meunItem.children) {
        mergeMeunAndRouter(meunItem.children);
      }
      routerMap[meunItem.path] = meunItem;
    });
  };
  mergeMeunAndRouter(meun);
  return routerMap;
}, deepEqual);

const query = {
  'screen-xs': {
    maxWidth: 575
  },
  'screen-sm': {
    minWidth: 576,
    maxWidth: 767
  },
  'screen-md': {
    minWidth: 768,
    maxWidth: 991
  },
  'screen-lg': {
    minWidth: 992,
    maxWidth: 1199
  },
  'screen-xl': {
    minWidth: 1200
  }
};

let isMobile;
enquireScreen(b => {
  isMobile = b;
});

class EnterpriseLayout extends PureComponent {
  static childContextTypes = {
    location: PropTypes.object,
    breadcrumbNameMap: PropTypes.object,
    currRegion: PropTypes.string,
    currTeam: PropTypes.string
  };

  constructor(props) {
    super(props);
    this.breadcrumbNameMap = getBreadcrumbNameMap(
      getMenuData(this.props.groups)
    );
    this.state = {
      isMobile,
      enterpriseList: [],
      enterpriseInfo: false,
      ready: false,
      showMenu: true,
      pluginList: {},
      pluginInitializationVersion: 0,
      key: true,
      showEnterprisePlugin: false
    };
    this.pluginInitialization = createPluginInitializationLoader(
      (payload, callback, handleError, shouldApply) => this.props.dispatch({
        type: 'global/getPluginList', payload, callback, handleError, shouldApply
      }),
      (res, { regionName }) => this.applyPluginInitialization(res, regionName),
      () => !this.unmounted && this.pluginInitializationUser === this.props.currentUser &&
        this.pluginInitializationScope === this.getPluginInitializationScope()
    );
    this.syncPluginInitializationContext();
  }

  componentDidMount() {
    this.unmounted = false;
    this.mounted = true;
    this.unsubscribePluginChanges = subscribeEnterprisePluginsChanged(this.handleEnterprisePluginsChanged);
    this.getEnterpriseList();
    this.handleLoadEnterpriseClusters();
    if (window.location.href.includes('/shell')) {
      this.setState({ showMenu: false });
    }
  }

  componentDidUpdate(previousProps) {
    const contextChanged = this.getPluginInitializationScope(previousProps) !== this.getPluginInitializationScope();
    this.syncPluginInitializationContext();
    const previousEnterpriseId = this.getPluginEnterpriseId(previousProps);
    const enterpriseChanged = previousEnterpriseId !== this.getPluginEnterpriseId();
    const userChanged = previousProps.currentUser !== this.props.currentUser;
    const previousLocation = previousProps.location;
    const { location } = this.props;
    const leftOverview = previousLocation.pathname !== location.pathname &&
      this.isOverviewRoute(previousLocation) && !this.isOverviewRoute(location);
    if (contextChanged || enterpriseChanged || userChanged) {
      if (enterpriseChanged || userChanged) this.setState({ clusterList: [] });
      this.refreshPluginInitialization(false);
    }
    if (enterpriseChanged || userChanged || leftOverview) this.handleLoadEnterpriseClusters();
    const previousRegion = previousLocation.query && previousLocation.query.regionName;
    const regionName = location.query && location.query.regionName;
    if (this.isOverviewRoute(location) && previousRegion !== regionName && regionName) {
      this.loadOverviewPlugins(this.state.clusterList || []);
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
    this.mounted = false;
    this.clusterLoadGeneration = (this.clusterLoadGeneration || 0) + 1;
    if (this.unsubscribePluginChanges) this.unsubscribePluginChanges();
    this.pluginInitialization.dispose();
  }

  getPluginEnterpriseId = (props = this.props) =>
    (props.match && props.match.params && props.match.params.eid) ||
    (props.enterprise && props.enterprise.enterprise_id) || globalUtil.getCurrEnterpriseId();

  getPluginInitializationScope = (props = this.props) => JSON.stringify([
    this.getPluginEnterpriseId(props),
    (props.location.query && props.location.query.regionName) || props.currRegion || ''
  ]);

  syncPluginInitializationContext = () => {
    const { currentUser } = this.props;
    const scope = this.getPluginInitializationScope();
    if (this.pluginInitializationScope === scope && this.pluginInitializationUser === currentUser) return false;
    this.pluginInitializationScope = scope;
    this.pluginInitializationUser = currentUser;
    this.pluginInitialization.invalidate();
    return true;
  };

  applyPluginInitialization = (res, regionName) => {
    if (!this.mounted || this.state.pluginList[regionName] === res.list) return;
    this.props.dispatch({ type: 'rbdPlugin/fetchPluginList', payload: res.list });
    this.setState(prevState => {
      const pluginList = { ...prevState.pluginList, [regionName]: res.list };
      const showEnterprisePlugin = Object.keys(pluginList)
        .some(name => pluginUtile.isInstallEnterprisePlugin(pluginList[name]));
      return { pluginList, showEnterprisePlugin };
    }, () => window.localStorage.setItem('showEnterprisePlugin', this.state.showEnterprisePlugin || 'false'));
  };

  refreshPluginInitialization = (invalidate = true, regionName) => {
    if (!this.mounted) return;
    if (invalidate) this.pluginInitialization.invalidate(regionName);
    this.setState(prevState => {
      const pluginList = { ...prevState.pluginList };
      if (regionName) delete pluginList[regionName];
      return {
        pluginList: regionName ? pluginList : {},
        showEnterprisePlugin: Object.keys(regionName ? pluginList : {})
          .some(name => pluginUtile.isInstallEnterprisePlugin(pluginList[name])),
        pluginInitializationVersion: prevState.pluginInitializationVersion + 1
      };
    }, () => {
      if (!this.mounted) return;
      window.localStorage.setItem('showEnterprisePlugin', this.state.showEnterprisePlugin || 'false');
      if (this.isOverviewRoute()) {
        this.loadOverviewPlugins(this.state.clusterList || []);
      } else {
        (this.state.clusterList || []).forEach(item => this.handlePluginList(item.region_name).catch(() => {}));
      }
    });
  };

  handleEnterprisePluginsChanged = ({ enterpriseId, regionName }) => {
    if (enterpriseId !== this.getPluginEnterpriseId()) return;
    this.refreshPluginInitialization(true, regionName);
  };

  isOverviewRoute = (location = this.props.location) =>
    /^\/enterprise\/[^/]+\/index\/?$/.test(location.pathname);

  loadOverviewPlugins = clusters => {
    const { location, currRegion } = this.props;
    const queryRegion = location.query && location.query.regionName;
    const selected = clusters.find(item => item.region_name === queryRegion) ||
      clusters.find(item => item.region_name === currRegion) ||
      clusters.find(item => item.status === '1') || clusters[0];
    if (selected) {
      this.handlePluginList(selected.region_name).catch(() => {});
    }
  };

  handleLoadEnterpriseClusters = () => {
    const { dispatch } = this.props;
    const eid = this.getPluginEnterpriseId();
    const currentUser = this.props.currentUser;
    const generation = (this.clusterLoadGeneration || 0) + 1;
    this.clusterLoadGeneration = generation;
    const isCurrent = () => this.mounted && generation === this.clusterLoadGeneration &&
      eid === this.getPluginEnterpriseId() && currentUser === this.props.currentUser;
    const overview = this.isOverviewRoute();
    dispatch({
      type: 'region/fetchEnterpriseClusters',
      payload: {
        enterprise_id: eid,
        ...(overview ? { check_status: 'no' } : {})
      },
      shouldApply: isCurrent,
      callback: res => {
        if (!isCurrent()) return;
        if (res && res.status_code === 200 && Array.isArray(res.list)) {
          this.setState({ clusterList: res.list });
          if (overview) {
            this.setState({ key: false });
            this.loadOverviewPlugins(res.list);
            return;
          }
          const promises = res.list.map(item => this.handlePluginList(item.region_name));
          Promise.all(promises)
            .then(() => this.mounted && this.setState({ key: false }))
            .catch(() => this.mounted && this.setState({ key: false }));
        }
      }
    });
  };
  handlePluginList = (regionName, { enterpriseId = this.getPluginEnterpriseId(), force = false } = {}) => {
    this.syncPluginInitializationContext();
    if (enterpriseId !== this.getPluginEnterpriseId()) {
      return Promise.reject(new Error('Enterprise plugin scope changed'));
    }
    const scope = this.pluginInitializationScope;
    const currentUser = this.props.currentUser;
    return this.pluginInitialization.load({ enterpriseId, regionName, force }).then(res => {
      if (this.mounted && scope === this.getPluginInitializationScope() && currentUser === this.props.currentUser &&
          this.pluginInitialization.isCurrentResponse({ enterpriseId, regionName }, res)) {
        this.applyPluginInitialization(res, regionName);
      }
      return res;
    });
  };

  // 获取平台公共信息
  handleGetEnterpeiseMsg = (data, eid) => {
    const isNewbieGuide = rainbondUtil.isEnableNewbieGuide(data);
    if (isNewbieGuide) {
      this.getNewbieGuideConfig(eid);
    }
  };
  // get enterprise list
  getEnterpriseList = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchEnterpriseList',
      callback: res => {
        if (res && res.status_code === 200) {
          const ready = !!(res.list && res.list.length > 0);
          this.setState(
            {
              enterpriseList: res.list,
              ready
            },
            () => {
              if (ready) {
                this.redirectEnterpriseView();
                this.load();
              } else {
                this.handleJumpLogin();
              }
            }
          );
        } else {
          this.handleJumpLogin();
        }
      },
      handleError: () => {
        this.handleJumpLogin();
      }
    });
  };

  loadClusters = eid => {
    const { dispatch, currentUser } = this.props;
    dispatch({
      type: 'region/fetchEnterpriseClusters',
      payload: {
        enterprise_id: eid,
        check_status: 'no'
      },
      callback: res => {
        const adminer = userUtil.isCompanyAdmin(currentUser);
        if (res && res.list && res.list.length === 0 && adminer) {
          dispatch(
            routerRedux.push(`/enterprise/${eid}/shared/local?init=true`)
          );
        }
      }
    });
  };

  load = () => {
    enquireScreen(mobile => {
      this.setState({ isMobile: mobile });
    });
    // 连接云应用市场
  };

  getChildContext = () => {
    const { location } = this.props;
    return { location, breadcrumbNameMap: this.breadcrumbNameMap };
  };

  matchParamsPath = pathname => {
    const pathKey = Object.keys(this.breadcrumbNameMap).find(key => {
      return pathToRegexp(key).test(pathname);
    });
    return this.breadcrumbNameMap[pathKey];
  };

  handleMenuCollapse = collapsed => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/changeLayoutCollapsed',
      payload: collapsed
    });
  };

  getContext() {
    const { location } = this.props;
    return {
      location,
      breadcrumbNameMap: this.breadcrumbNameMap
    };
  }
  handleJumpLogin = () => {
    const { dispatch } = this.props;
    dispatch(routerRedux.push('/user/login'));
  };
  redirectEnterpriseView = () => {
    const {
      dispatch,
      currentUser,
      rainbondInfo,
      match: {
        params: { eid }
      }
    } = this.props;
    const { enterpriseList } = this.state;
    if ((!eid || eid === 'auto') && enterpriseList.length > 0) {
      const selectE = enterpriseList.find(item => item.enterprise_id === currentUser.enterprise_id) || enterpriseList[0];
      this.handlePutLog(rainbondInfo, selectE);
      this.fetchEnterpriseInfo(selectE.enterprise_id);
      this.setState({ enterpriseInfo: selectE });
      const link = this.getLoginRole(currentUser);
      dispatch(routerRedux.replace(link));
    } else {
      const matchedEnterprise = enterpriseList.find(item => item.enterprise_id === eid);
      if (matchedEnterprise) {
        this.fetchEnterpriseInfo(eid);
        this.handlePutLog(rainbondInfo, matchedEnterprise);
        this.setState({ enterpriseInfo: matchedEnterprise });
      }
    }
  };
  handlePutLog = (rainbondInfo, item) => {
    globalUtil.putLog({ ...rainbondInfo, ...item });
  };
  getNewbieGuideConfig = eid => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchNewbieGuideConfig',
      callback: res => {
        const isNext = rainbondUtil.handleNewbie(res && res.list, 'welcome');
        if (isNext) {
          this.loadClusters(eid);
        }
      }
    });
  };
  fetchEnterpriseInfo = eid => {
    if (!eid) {
      return null;
    }
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchEnterpriseInfo',
      payload: {
        enterprise_id: eid
      },
      callback: res => {
        if (res && res.bean) {
          // 获取平台信息
          this.handleGetEnterpeiseMsg(res.bean, eid);
        }
      }
    });
  };

  getLoginRole = (currUser) => {
    const { teams } = currUser;
    if (teams && teams.length > 0 && teams[0].region && teams[0].region.length > 0) {
      const { team_name, region } = teams[0];
      const { team_region_name } = region[0];
      if (team_name && team_region_name) {
        return `/team/${team_name}/region/${team_region_name}/index`;
      }
    } else if (currUser?.is_enterprise_admin) {
      return `/enterprise/${currUser?.enterprise_id}/clusters`;
    }
    return null;
  }
  render() {
    const {
      memoryTip,
      currentUser,
      collapsed,
      location,
      location: { pathname },
      match: {
        params: { eid }
      },
      orders,
      children,
      rainbondInfo,
      enterprise,
      showAuthCompany,
      terminalStatus
    } = this.props;
    const { enterpriseList, enterpriseInfo, ready, clusterList } = this.state;
    const pluginList = this.pluginInitializationScope === this.getPluginInitializationScope() &&
      this.pluginInitializationUser === currentUser ? this.state.pluginList : {};
    const BillingFunction = rainbondUtil.isEnableBillingFunction();
    const queryString = stringify({
      redirect: window.location.href
    });
    if (!ready || !enterpriseInfo) {
      return <PageLoading />;
    }
    if (!currentUser || !rainbondInfo || enterpriseList.length === 0) {
      return <Redirect to={`/user/login?${queryString}`} />;
    }
    const fetchLogo = rainbondUtil.fetchLogo(rainbondInfo, enterprise) || logo;
    const layout = () => {
      const { showMenu, key } = this.state;
      const currentHref = window.location.href;
      const showTransition = currentHref.includes('/addCluster') || currentHref.includes('/provider');
      const fallbackTeam = currentUser?.teams?.[0];
      const activeTeamName =
        globalUtil.getCurrTeamName() || (fallbackTeam && fallbackTeam.team_name) || '';
      const activeTeamObj =
        (activeTeamName && userUtil.getTeamByTeamName(currentUser, activeTeamName)) ||
        fallbackTeam;
      const activeRegionName =
        globalUtil.getCurrRegionName() ||
        (activeTeamObj && activeTeamObj.region && activeTeamObj.region[0] && activeTeamObj.region[0].team_region_name) ||
        '';
      const activeRegionPlugins =
        (activeRegionName && pluginList && pluginList[activeRegionName]) ||
        this.props.teamPluginsList ||
        [];
      const enterprisePluginRegion =
        Object.keys(pluginList || {}).find(regionKey =>
          pluginUtile.isInstallEnterprisePlugin(pluginList[regionKey])
        ) || '';
      const menuOptions = {
        eid,
        currentUser,
        platformPluginMap: pluginList,
        clusterList,
        rainbondInfo,
        showEnterprisePlugin: this.state.showEnterprisePlugin,
        enterprisePluginRegion
      };
      // 核心原则：左侧主侧边栏始终存在；进入「平台设置」相关页面时在内容区右侧展示统一的分组设置导航
      const sidebarMenuData = getTeamWorkspaceMenuData(
        activeTeamName,
        activeRegionName,
        activeTeamObj && activeTeamObj.tenant_actions,
        activeRegionPlugins,
        enterprise || enterpriseInfo,
        menuOptions
      );
      const showSettingsSubTabs = isSettingsSubTabRoute(pathname);
      const settingsSubTabs = showSettingsSubTabs
        ? getPlatformSettingsSubTabs(
            activeTeamName,
            activeRegionName,
            activeTeamObj && activeTeamObj.tenant_actions,
            activeRegionPlugins,
            enterprise || enterpriseInfo,
            menuOptions
          )
        : [];

      return (
        <Layout
          style={{
            flexDirection: 'row',
            height: '100%',
            minHeight: 'var(--rbd-viewport-min-h, 640px)',
            width: '100%',
            minWidth: 'var(--rbd-viewport-min-w, 960px)',
            overflow: 'hidden',
            background: 'var(--rbd-shell-bg, #f7f8fa)'
          }}
        >
          <GlobalRouter
            key={key}
            navMode="workspace"
            logo={fetchLogo}
            currentEnterprise={enterpriseInfo}
            enterpriseList={enterpriseList}
            title={
              rainbondInfo &&
              rainbondInfo.title &&
              rainbondInfo.title.enable &&
              rainbondInfo.title.value
            }
            currentUser={currentUser}
            Authorized={Authorized}
            menuData={sidebarMenuData}
            showMenu={showMenu}
            pathname={pathname}
            location={location}
            isMobile={this.state.isMobile}
            collapsed={collapsed}
            onCollapse={this.handleMenuCollapse}
          />
          <Layout
            style={{
              flexDirection: 'column',
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              height: '100%',
              overflow: 'hidden',
              background: 'var(--rbd-shell-bg, #f7f8fa)'
            }}
          >
            <GlobalHeader
              variant="railway"
              hideLogo
              showBreadcrumb={false}
              eid={eid}
              logo={fetchLogo}
              isPubCloud={
                rainbondInfo &&
                rainbondInfo.is_public &&
                rainbondInfo.is_public.enable
              }
              is_enterprise={true}
              currentUser={currentUser}
              collapsed={collapsed}
              onCollapse={this.handleMenuCollapse}
              isMobile={this.state.isMobile}
              loadEnterprisePlugins={this.handlePluginList}
              pluginInitializationVersion={this.state.pluginInitializationVersion}
              pluginInitializationScope={this.pluginInitializationScope}
            />
            {showSettingsSubTabs ? (
              <Content
                key={eid}
                className={`rbd-inset-canvas ${styles.bgc} ${styles.platformSettingsShell}`}
                style={{ scrollbarGutter: 'auto' }}
              >
                <div
                  className={styles.platformSettingsMain}
                  style={{ scrollbarGutter: 'stable' }}
                >
                  <div
                    key={showTransition ? '' : this.props.location.pathname}
                    className="rbd-page-fade-in"
                    style={{ minHeight: 'calc(100% - 58px)' }}
                  >
                    <Authorized
                      logined
                      authority={['admin', 'user']}
                      noMatch={<Redirect to="/user/login" />}
                    >
                      {children}
                      {showMenu && <CustomFooter />}
                    </Authorized>
                  </div>
                </div>
                <SettingsSubTabs
                  items={settingsSubTabs}
                  pathname={pathname}
                  location={location}
                  onNavigate={targetPath => this.props.dispatch(routerRedux.push(targetPath))}
                />
              </Content>
            ) : (
              <Content
                key={eid}
                className={`rbd-inset-canvas ${styles.bgc}`}
              >
                <div
                  key={showTransition ? '' : this.props.location.pathname}
                  className="rbd-page-fade-in"
                  style={{ minHeight: '100%' }}
                >
                  <Authorized
                    logined
                    authority={['admin', 'user']}
                    noMatch={<Redirect to="/user/login" />}
                  >
                    {children}
                    {showMenu && <CustomFooter />}
                  </Authorized>
                </div>
              </Content>
            )}
          </Layout>
        </Layout>
      );
    };
    const SiteTitle = rainbondUtil.fetchSiteTitle(rainbondInfo);

    return (
      <Fragment>
        <DocumentTitle title={SiteTitle}>
          <ContainerQuery query={query}>
            {params => (
              <Context.Provider value={this.getContext()}>
                <div className={classNames(params)}>{layout()}</div>
              </Context.Provider>
            )}
          </ContainerQuery>
        </DocumentTitle>


        {/* 企业尚未认证 */}
        {showAuthCompany && (
          <AuthCompany eid={eid} marketName={showAuthCompany} currStep={0} />
        )}
        {memoryTip && <MemoryTip memoryTip={memoryTip} />}

        {orders && BillingFunction && (
          <ServiceOrder
            // enterpriseServiceInfo={enterpriseServiceInfo}
            eid={eid}
            orders={orders}
          />
        )}
        {terminalStatus && ReactDOM.createPortal(<Shell />, document.getElementById("root"))}
      </Fragment>
    );
  }
}
export default connect(({ user, global, index, loading, region, teamControl }) => ({
  currentUser: user.currentUser,
  notifyCount: user.notifyCount,
  collapsed: global.collapsed,
  groups: global.groups,
  fetchingNotices: loading.effects['global/fetchNotices'],
  notices: global.notices,
  currTeam: globalUtil.getCurrTeamName(),
  currRegion: globalUtil.getCurrRegionName(),
  rainbondInfo: global.rainbondInfo,
  payTip: global.payTip,
  memoryTip: global.memoryTip,
  noMoneyTip: global.noMoneyTip,
  showAuthCompany: global.showAuthCompany,
  orders: global.orders,
  overviewInfo: index.overviewInfo,
  nouse: global.nouse,
  enterprise: global.enterprise,
  terminalStatus: region.terminal_status,
  teamPluginsList: teamControl && teamControl.pluginsList
}))(EnterpriseLayout);
