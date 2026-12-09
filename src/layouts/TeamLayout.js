/* eslint-disable no-underscore-dangle */
/* eslint-disable array-callback-return */
/* eslint-disable class-methods-use-this */
/* eslint-disable react/react-in-jsx-scope */
/* eslint-disable react/sort-comp */
/* eslint-disable no-nested-ternary */
import { Alert, Icon, Layout, notification, Tooltip, Modal } from 'antd';
import classNames from 'classnames';
import { connect } from 'dva';
import { Redirect, routerRedux } from 'dva/router';
import CustomFooter from "./CustomFooter"
import { enquireScreen } from 'enquire-js';
import PropTypes from 'prop-types';
import { Fragment, PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import { TransitionGroup, CSSTransition } from 'react-transition-group';
import { ContainerQuery } from 'react-container-query';
import DocumentTitle from 'react-document-title';
import logo from '../../public/logo-icon.png';
import { getAppMenuData } from '../common/appMenu';
import { getHelmMenuData } from '../common/helmMenu';
import {
  getMenuData,
  getSettingsMenuData,
  hasTeamSettingsPermission
} from '../common/teamMenu';
import AuthCompany from '../components/AuthCompany';
import GlobalHeader from '../components/GlobalHeader';
import GlobalRouter from '../components/GlobalRouter';
import PageLoading from '../components/PageLoading';
import ServiceOrder from '../components/ServiceOrder';
import Authorized from '../utils/Authorized';
import Exception from '../pages/Exception/403';
import cookie from '../utils/cookie';
import globalUtil from '../utils/global';
import rainbondUtil from '../utils/rainbond';
import roleUtil from '../utils/newRole';
import userUtil from '../utils/user';
import AppHeader from './components/AppHeader';
import AppSubTabs from './components/AppSubTabs';
import TeamHeader from './components/TeamHeader';
import CustomerServiceFloat from '../components/CustomerServiceFloat';
import MemoryTip from './MemoryTip';
import Context from './MenuContext';
import Overdue from '../pages/Overdue';
import styles from './EnterpriseLayout.less'
import PluginUtil from '../utils/pulginUtils';
import handleAPIError, { notifyAPIWarning } from '../utils/error';
import * as customerServiceFloatVisibility from './customerServiceFloatVisibility';
import * as teamMenuEnterprise from './teamMenuEnterprise';

const {
  getFallbackRoute,
  isMissingResourceError,
} = require('../utils/missingResourceHelpers');
const { createTeamOverviewBootstrap, createTeamOverviewScope } = require('../utils/teamOverviewBootstrap');
const { isTeamOverviewResponse } = require('../components/Team/TeamEventList/helpers');

const {
  shouldShowCustomerServiceFloat,
} = customerServiceFloatVisibility;
const { Content } = Layout;
const { buildTeamMenuEnterpriseSettings } = teamMenuEnterprise;
Modal.defaultProps.width = 480;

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

class TeamLayout extends PureComponent {
  static childContextTypes = {
    location: PropTypes.object,
    breadcrumbNameMap: PropTypes.object,
    currRegion: PropTypes.string,
    currTeam: PropTypes.string
  };

  constructor(props) {
    super(props);
    this.lastPluginUrlKey = '';
    this.lastInitializedTeamOverviewKey = '';
    this._isUnmounted = false;
    this.teamOverviewScope = createTeamOverviewScope();
    this.teamOverviewBootstrap = createTeamOverviewBootstrap(
      this.requestSharedTeamOverview,
      identity => !this._isUnmounted && identity === this.getTeamOverviewIdentity()
    );
    this.loadSharedTeamOverview.isCurrent = response => this.teamOverviewBootstrap.isCurrentResponse(response);
    this.activeInitialAppDetailIdentity = '';
    this.initialDetailBootstrap = createTeamOverviewBootstrap(
      this.requestInitialAppDetail,
      identity => !this._isUnmounted && identity === this.getInitialAppDetailIdentity()
    );
    this.loadInitialAppDetail.isCurrent = response => this.initialDetailBootstrap.isCurrentResponse(response);
    this.activeInitialTeamGroupsIdentity = '';
    this.initialGroupsBootstrap = createTeamOverviewBootstrap(
      this.requestInitialTeamGroups,
      identity => !this._isUnmounted && identity === this.getInitialTeamGroupsIdentity()
    );
    this.loadInitialTeamGroups.isCurrent = response => this.initialGroupsBootstrap.isCurrentResponse(response);
    this.loadInitialTeamGroups.invalidate = () => this.initialGroupsBootstrap.invalidate();
    this.loadSharedTeamOverview.beginVisit = () => {
      const identity = this.getTeamOverviewIdentity();
      if (this.teamOverviewVisitIdentity !== identity) {
        this.teamOverviewVisitIdentity = identity;
        this.teamOverviewVisits = 0;
      }
      this.teamOverviewVisits += 1;
      return this.teamOverviewVisits > 1;
    };
    this.missingResourceRedirected = false;
    this.state = {
      isMobile,
      enterpriseList: [],
      ready: false,
      currentTeam: false,
      currentApp: false,
      currentEnterprise: false,
      currentComponent: null,
      eid: '',
      appID: globalUtil.getAppID(),
      teamView: true,
      showMenu: true,
      GroupShow: true,
      marginShow: true,
      vm_url: "",
      teamOverviewPermission: roleUtil.queryPermissionsInfo(this.props.currentTeamPermissionsInfo && this.props.currentTeamPermissionsInfo.team, 'team_overview'),
      teamAppCreatePermission: roleUtil.queryPermissionsInfo(this.props.currentTeamPermissionsInfo && this.props.currentTeamPermissionsInfo.team, 'team_app_create'),
      isAuthorizationLoading: true,
      licenseInfo: null,
      isLicense: false,
      isMemory: false,
      isNode: false,
      isTime: false,
      isNeedAuthz: false,
      showFooter: true,
      showHeader: true,
      permissionsRefreshing: false
    };
  }

  componentWillMount() {    
    this.fetchLicenses();
    this.getEnterpriseList();
    this.getNewbieGuideConfig();
    this.getUserNewbieGuideConfig();
    this.fetchUserInfo();
    // 使用 localStorage 中保存的折叠状态
    const savedCollapsed = window.localStorage.getItem('collapsed');
    if (savedCollapsed !== null) {
      this.handleMenuCollapse(savedCollapsed === 'true');
    }
    const { teamAppCreatePermission: { isAccess } } = this.state
    // 避免 SaaS 下重复调用 getUserNewbieGuideConfig
    if (isAccess) {
      this.getAppNames();
    }
  }

  componentDidMount() {
    this._isUnmounted = false;
    // 首次挂载时，根据当前路由参数触发一次初始化加载
    const { teamName, regionName } = this.props.match.params || {};
    if (teamName && regionName) {
      cookie.set('team_name', teamName);
      cookie.set('region_name', regionName);
      this.load();
      const appID = globalUtil.getAppID(this.props.location && this.props.location.pathname);
      if (appID) {
        this.fetchAppDetail(appID);
      }
    }
  }
  componentWillUpdate() {
    const updata = JSON.parse(window.sessionStorage.getItem('updata'))
    if (updata) {
      window.location.reload()
      window.sessionStorage.removeItem('updata')
    }
    // 将 URL 驱动的展示状态更新挪到 componentDidUpdate 中按需更新，避免循环 setState
  }
  componentWillReceiveProps(nextProps) {
    // 1) team/region 变化时，集中触发一次 load
    const prevParams = this.props.match && this.props.match.params;
    const nextParams = nextProps.match && nextProps.match.params;
    if (
      prevParams && nextParams &&
      (prevParams.teamName !== nextParams.teamName || prevParams.regionName !== nextParams.regionName)
    ) {
      // 设置 cookie 仅在参数变化时
      cookie.set('team_name', nextParams.teamName);
      cookie.set('region_name', nextParams.regionName);
      // Loading is deferred to componentDidUpdate, where this.props already
      // belongs to the new route (the old owner must never start its request).
    }

    // 2) appID 变化时，触发 fetchAppDetail（避免在 render 中触发）
    const previousAppID = globalUtil.getAppID(this.props.location && this.props.location.pathname);
    const newAppID = globalUtil.getAppID(nextProps.location && nextProps.location.pathname);
    if (newAppID !== previousAppID) {
      if (!newAppID) {
        this.setState({
          appID: '',
          currentApp: false,
          currentComponent: null,
          permissionsRefreshing: false
        });
        return;
      }
      this.setState(
        { appID: newAppID, currentApp: false, permissionsRefreshing: true },
        () => {
          this.fetchGroup(() => {
            if (globalUtil.getAppID() === newAppID) {
              this.setState({ permissionsRefreshing: false });
            }
          });
        }
      );
    }

    // 3) componentID 变化时，触发组件详情加载（避免在 render 中触发）
    const prevComponentID = globalUtil.getComponentID(this.props && this.props.location);
    const nextComponentID = globalUtil.getComponentID(nextProps && nextProps.location);
    if (nextComponentID && nextComponentID !== prevComponentID) {
      this.queryComponentDeatil();
    }
  }

  componentDidUpdate(prevProps) {
    const previousParams = prevProps.match && prevProps.match.params || {};
    const currentParams = this.props.match && this.props.match.params || {};
    const routeChanged = previousParams.teamName !== currentParams.teamName ||
      previousParams.regionName !== currentParams.regionName;
    const identity = this.getTeamOverviewIdentity();
    if (routeChanged) this.load();
    if (identity && (this.activeTeamOverviewIdentity !== identity || routeChanged)) {
      this.getTeamOverview();
    }
    const previousAppID = globalUtil.getAppID(prevProps.location && prevProps.location.pathname);
    const currentAppID = globalUtil.getAppID(this.props.location && this.props.location.pathname);
    const nextDetailIdentity = this.getInitialAppDetailIdentity();
    const detailScopeChanged = this.activeInitialAppDetailIdentity !== nextDetailIdentity;
    if (detailScopeChanged) {
      this.activeInitialAppDetailIdentity = nextDetailIdentity;
      this.initialDetailBootstrap.invalidate();
    }
    if (currentAppID && (previousAppID !== currentAppID || (detailScopeChanged && nextDetailIdentity))) {
      this.fetchAppDetail(currentAppID);
    }
    this.syncInitialTeamGroupsScope();
    // 仅当路由变化时，根据 URL 统一计算展示状态，避免每次更新都 setState
    const prevPath = prevProps.location && prevProps.location.pathname;
    const currPath = this.props.location && this.props.location.pathname;
    if (prevPath !== currPath) {
      const href = window.location && window.location.href ? window.location.href : '';
      const webconsole = href.includes('/webconsole');
      const overview = href.includes('/overview');
      const helminstall = href.includes('/helminstall');
      const isCreate = href.includes('/create/code') || href.includes('/create/image') || href.includes('/create/yaml') || href.includes('/create/outer');
      const isPipeline = href.includes('Pipeline');

      const nextState = {
        showHeader: !webconsole,
        showFooter: !(webconsole || overview || helminstall),
        showMenu: !helminstall,
        GroupShow: !isCreate,
        marginShow: !isPipeline,
        overflow: overview ? 'hidden' : 'auto'
      };

      // 检查是否需要清空 currentComponent
      const componentID = globalUtil.getComponentID(this.props.location);
      if (!componentID && this.state.currentComponent) {
        nextState.currentComponent = null;
      }

      // 仅在状态有变化时才更新，避免无意义 setState
      const needUpdate = Object.keys(nextState).some(k => this.state[k] !== nextState[k]);
      if (needUpdate) {
        this.setState(nextState);
      }
    }
  }

  componentWillUnmount() {
    this._isUnmounted = true;
    this.teamOverviewBootstrap.dispose();
    this.initialDetailBootstrap.dispose();
    this.initialGroupsBootstrap.dispose();
  }

  fetchLicenses = () => {
    const { dispatch, currentUser } = this.props;
    if (dispatch) {
      dispatch({
        type: 'region/getEnterpriseLicense',
        payload: {
          enterprise_id: currentUser && currentUser.enterprise_id
        },
        callback: res => {
          if (res && res.status_code === 200) {
            const info = res.bean;
            const isValid = info.valid !== false;
            const reason = (info.reason || '').toLowerCase();

            // expire_at 现在是 unix 时间戳（秒），需要转为毫秒比较
            const end = info.expire_at ? info.expire_at * 1000 : null;
            const current = Date.now();
            const isTime = (end ? end < current : false) || (!isValid && reason.includes('expired'));

            // actual_* 字段已移除，通过 valid + reason 判断具体超限类型
            const isLicense = !isValid && reason.includes('cluster');
            const isMemory = !isValid && reason.includes('memory');
            const isNode = !isValid && reason.includes('node');

            this.setState({
              isAuthorizationLoading: false,
              licenseInfo: res.bean,
              isLicense,
              isMemory,
              isNode,
              isTime,
            });
          } else {
            // 非 200 响应也需要结束 loading 状态
            this.setState({
              licenseInfo: null,
              isAuthorizationLoading: false,
            });
          }
        },
        handleError: (error) => {
          // 无论什么错误都要结束 loading 状态，避免页面一直转圈
          this.setState({
            licenseInfo: null,
            isAuthorizationLoading: false,
          });
        }
      });
    }
  };
  fetchGroup = callback => {
    const { dispatch } = this.props;
    dispatch({
      type: 'user/fetchCurrent',
      payload: {
        team_name: globalUtil.getCurrTeamName()
      },
      callback: res => {
        if (res && res.bean) {
          const team = userUtil.getTeamByTeamName(res.bean, globalUtil.getCurrTeamName());
          if (!team) {
            this.redirectMissingResource('team');
            if (callback) {
              callback(null);
            }
            return;
          }
          dispatch({
            type: 'teamControl/fetchCurrentTeamPermissions',
            payload: team && team.tenant_actions
          });
          const region = userUtil.hasTeamAndRegion(res.bean, globalUtil.getCurrTeamName(), globalUtil.getCurrRegionName());
          dispatch({ type: 'teamControl/fetchCurrentTeam', payload: team });
          this.setState({
            currentTeam: team,
            currentRegion: region
          }, () => {
            if (callback) {
              callback(team);
            }
          });

        }
      },
      handleError: () => {
        this.setState({ permissionsRefreshing: false });
        if (callback) {
          callback(null);
        }
      }
    });
  };
  // 获取当前团队下的所有应用名称
  getAppNames = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'teamControl/fetchAppNames',
      payload: {
        team_name: globalUtil.getCurrTeamName()
      }
    });
  }
  GroupShow = () => {
    this.setState({
      GroupShow: true
    })
  }
  fetchPipePipeline = (eid) => {
    const { dispatch } = this.props;
    // 兜底获取 enterprise_id，避免传入 undefined
    const enterpriseId = eid
      || this.state.eid
      || (this.state.currentEnterprise && this.state.currentEnterprise.enterprise_id)
      || (this.props.enterprise && this.props.enterprise.enterprise_id)
      || (this.props.currentUser && this.props.currentUser.enterprise_id);
    if (!enterpriseId) {
      return; // 无有效 enterpriseId 时不发起请求，避免 404/undefined
    }
    const regionName = globalUtil.getCurrRegionName();
    const pluginUrlKey = `${enterpriseId}:${regionName}`;
    if (this.lastPluginUrlKey === pluginUrlKey) {
      return;
    }
    this.lastPluginUrlKey = pluginUrlKey;
    dispatch({
      type: 'teamControl/fetchPluginUrl',
      payload: {
        enterprise_id: enterpriseId,
        region_name: regionName
      },
      callback: res => {
        if (res && res.list) {
          res.list.map(item => {
            if (item.name == "rainbond-vm") {
              this.setState({
                vm_url: item.urls[0]
              })
            }
          })
        }
        dispatch({
          type: 'rbdPlugin/fetchPluginList',
          payload: res.list
        })
        if (res && res.bean && res.bean.need_authz) {
          this.setState({
            isNeedAuthz: res.bean.need_authz
          })
        }
        // 仅当列表确实发生变化时才更新，避免触发下游重复计算
        if (JSON.stringify(this.state.showPipeline || []) !== JSON.stringify(res.list || [])) {
          this.setState({
            showPipeline: res.list
          })
        }
      },
      handleError: () => {
        this.lastPluginUrlKey = '';
      }
    })
  }
  getNewbieGuideConfig = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchNewbieGuideConfig'
    });
  };
  getUserNewbieGuideConfig = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchUserNewbieGuideConfig'
    });
  };
  // get enterprise list
  getEnterpriseList = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchEnterpriseList',
      callback: res => {
        if (res && res.status_code === 200) {
          const firstEnterprise = res.list && res.list[0];
          
          // 立即设置当前企业到 redux store，确保其他组件能获取 enterprise_id
          if (firstEnterprise) {
            dispatch({ type: 'enterprise/fetchCurrentEnterprise', payload: firstEnterprise });
          }
          
          this.setState({
            enterpriseList: res.list,
            // 确保 currentEnterprise 及时就绪，避免页面因为空而一直 Loading
            currentEnterprise: (this.state.currentEnterprise || firstEnterprise) || null
          });
        }
      }
    });
  };
  upData = () => {
    this.fetchUserInfo();
  };

  fetchUserInfo = () => {
    const { dispatch } = this.props;
    const { teamName, regionName } = this.props.match.params;
    if (teamName && regionName) {
      dispatch({
        type: 'user/fetchCurrent',
        payload: {
          team_name: teamName,
        },
        callback: res => {
          if (res && res.status_code === 200) {
            this.getTeamOverview();
          }
        },
        handleError: () => {
          this.setState({
            teamView: false
          });
        }
      });
    }
    return null;
  };

  getTeamOverviewIdentity = () => {
    const { currentUser, currentTeam, currentTeamPermissionsInfo } = this.props;
    const params = this.props.match && this.props.match.params || {};
    // SecurityLayout normally guarantees this. Do not start an unknown
    // principal's request when a partially hydrated tree is mounted directly.
    const identity = this.teamOverviewScope({
      ...params,
      userId: currentUser && currentUser.user_id,
      enterpriseId: currentUser && currentUser.enterprise_id,
      isEnterpriseAdmin: currentUser && currentUser.is_enterprise_admin,
      userRoles: currentUser && currentUser.roles,
      permissions: (!currentTeam || currentTeam.team_name === params.teamName) &&
        currentTeamPermissionsInfo ? currentTeamPermissionsInfo.team : null
    });
    return currentUser && currentUser.user_id !== undefined && currentUser.user_id !== null &&
      currentUser.user_id !== '' ? identity : '';
  };

  loadSharedTeamOverview = (payload, { force = false } = {}) => {
    const params = this.props.match && this.props.match.params || {};
    if (!payload || payload.team_name !== params.teamName || payload.region_name !== params.regionName) {
      const error = new Error('Team overview bootstrap is stale');
      error.code = 'TEAM_OVERVIEW_STALE';
      return Promise.reject(error);
    }
    const identity = this.getTeamOverviewIdentity();
    this.activeTeamOverviewIdentity = identity;
    return this.teamOverviewBootstrap.load(identity, payload, { force });
  };

  getTeamOverview = () => {
    const params = this.props.match && this.props.match.params || {};
    if (!params.teamName || !params.regionName) return Promise.resolve();
    // The owner reports failures once. Late page consumers share the settled
    // rejection rather than restarting a failing initialization.
    return this.loadSharedTeamOverview({
      team_name: params.teamName,
      region_name: params.regionName
    }).catch(() => undefined);
  };

  requestSharedTeamOverview = (payload, succeed, reject, isCurrent) => {
    const { dispatch, currentUser, rainbondInfo } = this.props;
    const isSaas = rainbondInfo && rainbondInfo.is_saas || false;
    const identity = this.getTeamOverviewIdentity();
    cookie.set('team_name', payload.team_name);
    cookie.set('region_name', payload.region_name);
    if (isSaas && this.saasTeamOverviewIdentity !== identity) {
      this.saasTeamOverviewIdentity = identity;
      this.fetchTeamDetails();
    }
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error || new Error('Team overview unavailable'));
      if (!isCurrent()) return;
      const code = error && ((error.data && error.data.code) ||
        (error.response && error.response.data && error.response.data.code));
      if (!code) return;
      const errtext = code === 10411 ? '当前集群不可用' : code === 10412 ? '当前集群不存在' : false;
      if (errtext && this.state.enterpriseList.length > 0) {
        notification.warning({ message: errtext });
        dispatch(routerRedux.push(this.getLoginRole(currentUser)));
      } else {
        notification.warning({ message: formatMessage({ id: 'notification.warn.error' }) });
      }
    };
    const dispatchResult = dispatch({
      type: 'global/getTeamOverview',
      payload,
      skipOverviewDedup: true,
      shouldSave: response => isCurrent() && isTeamOverviewResponse(response),
      callback: res => {
        if (settled) return;
        if (!isTeamOverviewResponse(res)) {
          fail({ data: { code: res && (res.business_code || res._condition || res.status_code) } });
          return;
        }
        settled = true;
        succeed(res);
        if (!isCurrent()) return;
        if (res.bean.team_id) window.sessionStorage.setItem('team_id', res.bean.team_id);
        if (this.lastInitializedTeamOverviewKey === identity) return;
        this.lastInitializedTeamOverviewKey = identity;
        if (res.bean.eid) {
          this.setState({ eid: res.bean.eid }, () => {
            if (!isCurrent()) return;
            this.fetchPipePipeline(res.bean.eid);
            this.fetchEnterpriseInfo(res.bean.eid);
          });
        }
      },
      handleError: fail
    });
    if (dispatchResult && typeof dispatchResult.then === 'function') {
      dispatchResult.then(() => { if (!settled) fail(); }, fail);
    }
  };
  getLoginRole = (currUser) => {
    const { dispatch } = this.props;
    const { teams } = currUser
    if (teams && teams.length > 0) {
      const { team_name, region } = teams[0]
      const { team_region_name } = region[0]
      if (team_name && team_region_name) {
        return `/team/${globalUtil.getCurrTeamName() || team_name}/region/${globalUtil.getCurrRegionName() || team_region_name}/index`
      }
    } else {
      if (currUser?.is_enterprise_admin) {
        return `/enterprise/${currUser?.enterprise_id}/index`
      }
    }
  }

  redirectMissingResource = (resourceType, fallbackPath) => {
    if (this.missingResourceRedirected) {
      return;
    }
    this.missingResourceRedirected = true;
    const isApp = resourceType === 'app';
    notifyAPIWarning(formatMessage({
      id: isApp ? 'notification.warn.app.notExist' : 'notification.warn.team.notExist',
      defaultMessage: isApp ? '应用不存在' : '团队不存在'
    }));
    const { currentUser, dispatch } = this.props;
    const currentTeamName = this.props.match && this.props.match.params && this.props.match.params.teamName;
    dispatch(routerRedux.replace(
      fallbackPath || getFallbackRoute(currentUser, resourceType === 'team' ? currentTeamName : '')
    ));
  };

  // 获取团队详情
  fetchTeamDetails = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchTeamDetails',
      callback: (res) => {
        if(res && res.bean){
          dispatch({
            type: 'global/syncData',
            payload: res.bean,
          })
        }
      }
    })
  }

  load = () => {
    // 组件详情按参数变化单独触发，避免 load 内部重复拉取
    const { enterpriseList, eid, teamOverviewPermission: { isAccess } } = this.state;
    const { currentUser, dispatch, enterprise } = this.props;
    const { teamName, regionName } = this.props.match.params;
    const team = userUtil.getTeamByTeamName(currentUser, teamName);
    if (currentUser && !team) {
      this.redirectMissingResource('team');
      return;
    }
    this.missingResourceRedirected = false;
    
    // 优先从 props.enterprise 获取，如果没有则从 state.enterpriseList 或 currentUser 获取
    let currentEnterprise = enterprise;
    if (!currentEnterprise && enterpriseList && enterpriseList.length > 0) {
      currentEnterprise = enterpriseList[0];
    }
    if (!currentEnterprise && currentUser && currentUser.enterprise_id) {
      // 如果还没有 enterprise 对象，至少构造一个包含 enterprise_id 的对象
      currentEnterprise = { enterprise_id: currentUser.enterprise_id };
    }
    
    // 确保设置当前企业到 redux store
    if (currentEnterprise) {
      dispatch({ type: 'enterprise/fetchCurrentEnterprise', payload: currentEnterprise });
    }
    dispatch({
      type: 'teamControl/fetchFeatures',
      payload: { team_name: teamName, region_name: regionName }
    });
    dispatch({ type: 'teamControl/fetchCurrentTeam', payload: team });
    dispatch({
      type: 'teamControl/fetchCurrentTeamPermissions',
      payload: team && team.tenant_actions
    });
    dispatch({
      type: 'teamControl/fetchCurrentRegionName',
      payload: { currentRegionName: regionName }
    });
    dispatch({
      type: 'region/fetchProtocols',
      payload: { team_name: teamName, region_name: regionName }
    });
    this.fetchTeamApps();
    this.fetchGroup()
    this.setState({
      currentEnterprise: this.state.currentEnterprise || currentEnterprise || (enterpriseList && enterpriseList[0]) || null,
      currentTeam: team,
      ready: true,
      GroupShow: true
    });
    this.fetchEnterpriseInfo(eid);
    enquireScreen(mobile => {
      this.setState({ isMobile: mobile });
    });
    // 连接云应用市场
    this.handleUpDataHeader();
  };

  handleUpDataHeader = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/IsUpDataHeader',
      payload: { isUpData: false }
    });
  };

  queryComponentDeatil = () => {
    const { teamName } = this.props.match.params;
    const componentID = globalUtil.getComponentID();
    if (componentID) {
      // 避免重复请求同一组件详情
      if (this.state.currentComponent && this.state.currentComponent.service_alias === componentID) {
        return;
      }
      this.props.dispatch({
        type: 'appControl/fetchDetail',
        payload: {
          team_name: teamName,
          app_alias: componentID,
          vm_url: this.state.vm_url
        },
        callback: appDetail => {
          this.setState({ currentComponent: appDetail.service, GroupShow: false });
        },
        handleError: data => {
          if (data.status) {
            if (data.status === 404) {
              this.props.dispatch(
                routerRedux.push(
                  `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/exception/404`
                )
              );
            }
          }
        }
      });
    }
  };

  fetchTeamApps = () => {
    const { teamName, regionName } = this.props.match.params;
    if (this.isAppOverviewPath(this.props.location && this.props.location.pathname)) {
      if (!this.getInitialTeamGroupsIdentity()) return Promise.resolve();
      return this.loadInitialTeamGroups({ team_name: teamName, region_name: regionName,
        query: '' }).catch(() => undefined);
    }
    this.props.dispatch({
      type: 'global/fetchGroups',
      payload: {
        team_name: teamName,
        region_name: regionName
      }
    });
  };

  fetchEnterpriseInfo = eid => {
    if (!eid) {
      return null;
    }
    // this.fetchEnterpriseService(eid);
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchEnterpriseInfo',
      payload: {
        enterprise_id: eid
      }
    });
    dispatch({
      type: 'global/fetchPlatformSettings',
      payload: { eid }
    });
  };

  fetchEnterpriseService = eid => {
    const { dispatch } = this.props;
    dispatch({
      type: 'order/fetchEnterpriseService',
      payload: {
        enterprise_id: eid
      }
    });
  };

  getChildContext = () => {
    const { location } = this.props;
    return { location, breadcrumbNameMap: this.breadcrumbNameMap };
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
      breadcrumbNameMap: this.breadcrumbNameMap,
      teamOverviewLoader: this.loadSharedTeamOverview,
      initialDetailLoader: this.loadInitialAppDetail,
      initialDetailScope: this.getInitialAppDetailIdentity(),
      initialGroupsLoader: this.isAppOverviewPath(this.props.location && this.props.location.pathname)
        ? this.loadInitialTeamGroups : undefined,
      initialGroupsScope: this.getInitialTeamGroupsScope()
    };
  }
  getMode(appID) {
    if (appID) {
      return 'app';
    }
    return 'team';
  }
  isAppOverviewPath = (pathname = '') => /\/apps\/[^/]+\/overview\/?$/.test(pathname);

  getInitialTeamGroupsScope = () => {
    const teamIdentity = this.getTeamOverviewIdentity();
    const location = this.props.location || {};
    const match = (location.search || '').match(/(?:^|[?&])refresh=([^&]+)/);
    return teamIdentity
      ? JSON.stringify([teamIdentity, location.pathname || '', match ? match[1] : '']) : '';
  };

  getInitialTeamGroupsIdentity = () => this.isAppOverviewPath(
    this.props.location && this.props.location.pathname) ? this.getInitialTeamGroupsScope() : '';

  loadInitialTeamGroups = (payload, { force = false } = {}) => {
    const params = this.props.match && this.props.match.params || {};
    const query = payload && payload.query != null ? String(payload.query) : '';
    if (!payload || payload.team_name !== params.teamName || payload.region_name !== params.regionName || query !== '') {
      const error = new Error('Initial application list is stale');
      error.code = 'TEAM_OVERVIEW_STALE';
      return Promise.reject(error);
    }
    const identity = this.getInitialTeamGroupsIdentity();
    this.activeInitialTeamGroupsIdentity = identity;
    return this.initialGroupsBootstrap.load(identity, { ...payload, query: '' }, { force });
  };

  requestInitialTeamGroups = (payload, succeed, reject, isCurrent) => {
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error || new Error('Application list unavailable'));
      if (isCurrent() && error) handleAPIError(error);
    };
    const pending = this.props.dispatch({
      type: 'global/fetchGroups', payload,
      shouldApply: () => isCurrent(),
      onResponse: response => {
        if (settled) return;
        if (!response || response.status_code !== 200 || !Array.isArray(response.list)) { fail(); return; }
        settled = true;
        succeed(response);
      },
      handleError: fail
    });
    if (pending && typeof pending.then === 'function') {
      pending.then(() => { if (!settled) fail(); }, fail);
    }
  };

  syncInitialTeamGroupsScope = () => {
    const identity = this.getInitialTeamGroupsIdentity();
    if (this.activeInitialTeamGroupsIdentity === identity) return;
    this.activeInitialTeamGroupsIdentity = identity;
    this.initialGroupsBootstrap.invalidate();
    if (identity) this.fetchTeamApps();
  };

  getInitialAppDetailIdentity = () => {
    const location = this.props.location || {};
    if (!this.isAppOverviewPath(location.pathname)) return '';
    const teamIdentity = this.getTeamOverviewIdentity();
    const id = globalUtil.getAppID(location.pathname);
    const match = (location.search || '').match(/(?:^|[?&])refresh=([^&]+)/);
    return teamIdentity && id
      ? JSON.stringify([teamIdentity, location.pathname, String(id), match ? match[1] : '']) : '';
  };

  loadInitialAppDetail = (payload, { force = false } = {}) => {
    const params = this.props.match && this.props.match.params || {};
    const id = globalUtil.getAppID(this.props.location && this.props.location.pathname);
    if (!payload || payload.team_name !== params.teamName || payload.region_name !== params.regionName ||
        String(payload.group_id) !== String(id)) {
      const error = new Error('Application initial read is stale');
      error.code = 'TEAM_OVERVIEW_STALE';
      return Promise.reject(error);
    }
    const identity = this.getInitialAppDetailIdentity();
    this.activeInitialAppDetailIdentity = identity;
    return this.initialDetailBootstrap.load(identity, payload, { force });
  };

  requestInitialAppDetail = (payload, succeed, reject, isCurrent) => {
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error || new Error('Application detail unavailable'));
      if (!isCurrent()) return;
      this.setState({ currentApp: false });
      if (isMissingResourceError(error)) {
        this.redirectMissingResource('app', `/team/${payload.team_name}/region/${payload.region_name}/index`);
      }
    };
    const pending = this.props.dispatch({
      type: 'application/fetchGroupDetail',
      payload,
      skipDetailDedup: true,
      shouldApply: () => isCurrent(),
      callback: response => {
        if (settled) return;
        if (!response || response.status_code !== 200 || !response.bean) {
          fail();
          return;
        }
        settled = true;
        succeed(response);
        if (isCurrent()) this.applyAppDetail(response.bean);
      },
      handleError: fail
    });
    if (pending && typeof pending.then === 'function') {
      pending.then(() => { if (!settled) fail(); }, fail);
    }
  };

  applyAppDetail = detail => {
    this.missingResourceRedirected = false;
    const { pathname, search = '', hash = '' } = this.props.location;
    const appID = globalUtil.getAppID(pathname);
    if (appID && appID === detail.region_app_id && detail.group_id && String(detail.group_id) !== appID) {
      const canonical = pathname.replace(`/apps/${appID}`, `/apps/${detail.group_id}`);
      this.props.dispatch(routerRedux.replace(canonical + search + hash));
      return;
    }
    this.setState({ currentApp: detail, GroupShow: true });
  };

  fetchAppDetail = appID => {
    const { dispatch } = this.props;
    const { teamName, regionName } = this.props.match.params;
    if (!appID) {
      return false;
    }
    if (this.isAppOverviewPath(this.props.location && this.props.location.pathname)) {
      return this.loadInitialAppDetail({ team_name: teamName, region_name: regionName,
        group_id: appID }).catch(() => undefined);
    }
    // 避免重复请求：当 appID 与当前相同且已有 currentApp 时跳过
    if (this.state.currentApp && this.state.currentApp.group_id === appID) {
      return false;
    }
    const isCurrent = () => !this._isUnmounted && this.props.match.params.teamName === teamName &&
      this.props.match.params.regionName === regionName &&
      globalUtil.getAppID(this.props.location.pathname) === appID;
    dispatch({
      type: 'application/fetchGroupDetail',
      payload: {
        team_name: teamName,
        region_name: regionName,
        group_id: appID
      },
      shouldApply: isCurrent,
      callback: res => {
        if (res && res.status_code === 200 && res.bean && isCurrent()) this.applyAppDetail(res.bean);
      },
      handleError: res => {
        if (!isCurrent()) return;
        this.setState({
          currentApp: false
        });
        if (isMissingResourceError(res)) {
          this.redirectMissingResource(
            'app',
            `/team/${teamName}/region/${regionName}/index`
          );
        }
      }
    });
  };
  onJumpPersonal = () => {
    const { eid } = this.state
    const { dispatch, currentUser } = this.props
    const link = this.getLoginRole(currentUser)
    dispatch(routerRedux.replace(link))
  }

  canAccessResourceCenter = () => {
    const { currentUser, rainbondInfo } = this.props;
    const isSaas = !!(rainbondInfo && rainbondInfo.is_saas);
    return !isSaas || !!(currentUser && currentUser.is_enterprise_admin);
  };

  canAccessAppBackup = () => {
    const { currentUser, rainbondInfo } = this.props;
    const isSaas = !!(rainbondInfo && rainbondInfo.is_saas);
    return !isSaas || !!(currentUser && currentUser.is_enterprise_admin);
  };

  isResourceCenterRoute = (pathname = '') => {
    return typeof pathname === 'string' && pathname.indexOf('/k8s-center') > -1;
  };

  isAppAssetRoute = (pathname = '') => {
    return typeof pathname === 'string' && /\/apps\/[^/]+\/asset(\/|$)/.test(pathname);
  };

  isAppBackupRoute = (pathname = '') => {
    return typeof pathname === 'string' && /\/apps\/[^/]+\/backup(\/|$)/.test(pathname);
  };

  filterResourceCenterMenus = (menuGroups = [], canAccessResourceCenter) => {
    if (canAccessResourceCenter) {
      return menuGroups;
    }

    const removeResourceCenterItem = item => {
      const itemPath = item && item.path ? item.path : '';
      return itemPath.indexOf('/k8s-center') === -1;
    };

    if ((menuGroups || []).some(group => Array.isArray(group.items))) {
      return (menuGroups || [])
        .map(group => ({
          ...group,
          items: (group.items || []).filter(removeResourceCenterItem)
        }))
        .filter(group => group.items && group.items.length > 0);
    }

    return (menuGroups || []).filter(removeResourceCenterItem);
  };

  render() {
    const {
      memoryTip,
      currentUser,
      // enterpriseServiceInfo,
      collapsed,
      children,
      location,
      location: { pathname },
      nouse,
      rainbondInfo,
      enterprise,
      orders,
      upDataHeader,
      showAuthCompany,
      currentTeamPermissionsInfo,
      groupDetail
    } = this.props;

    const {
      eid,
      enterpriseList,
      ready,
      currentEnterprise,
      currentTeam,
      currentRegion,
      currentComponent,
      teamView,
      currentApp,
      showMenu,
      showPipeline,
      marginShow,
      isAuthorizationLoading,
      licenseInfo,
      isLicense,
      isMemory,
      isNode,
      isTime,
      isNeedAuthz,
      showFooter,
      showHeader,
      overflow,
      permissionsRefreshing
    } = this.state;  
    const { teamName, regionName } = this.props.match.params;
    const autoWidth = collapsed ? 'calc(100% - 416px)' : 'calc(100% - 116px)';
    const isSaas = rainbondInfo?.is_saas || false;
    const canAccessResourceCenter = this.canAccessResourceCenter();
    const canAccessAppBackup = this.canAccessAppBackup();
    if (!isAuthorizationLoading) {
      // 需要授权但未获取到授权信息
      if (isNeedAuthz && !licenseInfo) {
        return <Overdue currentUser={currentUser} title={'授权码无效'} desc={'联系企业管理员，更新授权码'} />;
      }

      // 授权过期或超限检查，不依赖 isNeedAuthz，确保过期时能拦截页面
      let overdueTitle = '';
      const overdueDesc = '联系企业管理员，更新授权码';

      if (isLicense) {
        overdueTitle = '集群超出授权限制';
      } else if (isNode) {
        overdueTitle = '节点超出授权限制';
      } else if (isTime) {
        overdueTitle = '授权时间已过期';
      } else if (isMemory) {
        overdueTitle = '内存超出授权限制';
      }

      if (overdueTitle) {
        return <Overdue currentUser={currentUser} title={overdueTitle} desc={overdueDesc} />;
      }
    }
    // Parameters of the abnormal
    if (!teamName || !regionName) {
      return <Redirect to="/" />;
    }
    // The necessary data is loaded
    if (!teamView) {
      return <Exception />;
    }
    if (
      !ready ||
      isAuthorizationLoading ||
      !currentEnterprise ||
      !currentTeam ||
      !currentTeamPermissionsInfo ||
      permissionsRefreshing
    ) {
      return <PageLoading />;
    }

    if ((this.isResourceCenterRoute(pathname) || this.isAppAssetRoute(pathname)) && !canAccessResourceCenter) {
      return <Exception />;
    }
    if (this.isAppBackupRoute(pathname) && !canAccessAppBackup) {
      return <Exception />;
    }

    // 避免在 render 中触发副作用；迁移到生命周期里处理
    // if (
    //   teamName !== currentTeam?.team_name ||
    //   regionName !== (currentRegion && currentRegion?.team_region_name)
    // ) {
    //   this.load();
    // }
    if (upDataHeader) {
      this.upData();
    }
    let appID = globalUtil.getAppID();
    cookie.set('team_name', teamName);
    cookie.set('region_name', regionName);
    const componentID = globalUtil.getComponentID();
    const BillingFunction = rainbondUtil.isEnableBillingFunction();
    // 避免在 render 中调用 setState，这些逻辑已在生命周期中处理
    if (appID && (!currentApp || !groupDetail.ID)) {
      // this.fetchAppDetail 和状态更新已在 componentWillReceiveProps 中处理
      // return <PageLoading />;
    } else if (
      currentComponent &&
      currentComponent.service_alias == componentID
    ) {
      appID = currentComponent.group_id;
      // Refresh the component information
    } else if (componentID) {
      // 避免在 render 中发起请求；改由生命周期在参数变化时触发
      // return <GlobalHeader />;
    }
    // else 分支的 setState 也移除，避免在 render 中更新状态

    const mode =
      groupDetail && groupDetail.app_type === 'helm'
        ? 'helm'
        : this.getMode(appID || componentID);
    const isTeamSettingsRoute = /\/team\/[^/]+\/region\/[^/]+\/team(\/|$)/.test(pathname || '');
    const isEnterpriseAdmin = userUtil.isCompanyAdmin(currentUser);
    const canOpenTeamSettings = hasTeamSettingsPermission(currentTeam && currentTeam.tenant_actions);
    const isSettingsNavMode = mode === 'team' && isTeamSettingsRoute && isEnterpriseAdmin;

    const customHeader = () => {
      if (mode == 'team') {
        return (
          <TeamHeader
            hideLeadingSlash
            showRegion
            showTeamSettingsLink={canOpenTeamSettings && !isTeamSettingsRoute}
            nobleIcon={BillingFunction && nobleIcon}
            teamName={teamName}
            currentEnterprise={currentEnterprise}
            currentTeam={currentTeam}
            currentRegion={currentRegion}
            regionName={regionName}
            upDataHeader={upDataHeader}
            changeTeam={() => { setTimeout(() => { this.fetchPipePipeline(eid) }, 10); this.fetchGroup() }}
          />
        );
      }
      if(showHeader){
        return (
          <AppHeader
            hideLeadingSlash={!componentID}
            handleClick={this.GroupShow}
            initialGroupsLoader={this.isAppOverviewPath(this.props.location && this.props.location.pathname)
              ? this.loadInitialTeamGroups : undefined}
            initialGroupsScope={this.getInitialTeamGroupsScope()}
            teamName={teamName}
            currentEnterprise={currentEnterprise}
            currentTeam={currentTeam}
            currentRegion={currentRegion}
            regionName={regionName}
            appID={appID}
            nobleIcon={BillingFunction && nobleIcon}
            currentComponent={currentComponent}
            componentID={componentID}
            upDataHeader={upDataHeader}
            changeTeam={() => { setTimeout(() => { this.fetchPipePipeline(eid) }, 10); this.fetchGroup() }}
          />
        );
      }
    }
    const safeEnterpriseForMenu = buildTeamMenuEnterpriseSettings(enterprise, currentEnterprise);
    const resolvedEnterpriseId =
      (currentEnterprise && currentEnterprise.enterprise_id) ||
      (enterprise && enterprise.enterprise_id) ||
      (currentUser && currentUser.enterprise_id) ||
      eid;
    const menuOptions = {
      eid: resolvedEnterpriseId,
      currentUser,
      rainbondInfo
    };
    // 核心原则：左侧主侧边栏始终保持一致，不因进入团队设置而切走
    let menuData = getMenuData(
      teamName,
      regionName,
      currentTeam.tenant_actions,
      showPipeline,
      safeEnterpriseForMenu,
      menuOptions
    );
    menuData = this.filterResourceCenterMenus(menuData, canAccessResourceCenter);

    let appSubTabMenuData = [];
    if (mode === 'app') {
      appSubTabMenuData = getAppMenuData(
        teamName,
        regionName,
        appID,
        currentTeam.tenant_actions,
        showPipeline,
        currentUser,
        rainbondInfo
      );
    } else if (mode === 'helm') {
      appSubTabMenuData = getAppMenuData(
        teamName,
        regionName,
        appID,
        currentTeam.tenant_actions,
        showPipeline,
        currentUser,
        rainbondInfo
      );
    }
    appSubTabMenuData = this.filterResourceCenterMenus(appSubTabMenuData, canAccessResourceCenter);
    const safeEnterprise = buildTeamMenuEnterpriseSettings(enterprise, currentEnterprise);
    const fetchLogo = rainbondUtil.fetchLogo(rainbondInfo, safeEnterprise) || logo;
    const SiteTitle = rainbondUtil.fetchSiteTitle(rainbondInfo);
    const customerServiceQrcode = rainbondInfo && rainbondInfo.customer_service_qrcode && rainbondInfo.customer_service_qrcode.value || '';
    const showEnterprisebase = PluginUtil.isInstallPlugin(showPipeline, 'rainbond-enterprise-base');
    const pluginsLoaded = Array.isArray(showPipeline);
    const { agentVisible } = this.props;
    const showCustomerServiceFloat = shouldShowCustomerServiceFloat({
      pluginsLoaded,
      showEnterprisebase,
      isSaas,
      agentVisible
    });
    const layout = () => {
      const team = userUtil.getTeamByTeamName(currentUser, teamName);
      const hasRegion = team && team.region && team.region.length && currentRegion;
      let isRegionMaintain = false;
      if (hasRegion) {
        isRegionMaintain =
          currentRegion.region_status === '3' &&
          !userUtil.isCompanyAdmin(currentUser);
      } else {
        // return <Redirect to="/" />;
      }
      const renderContent = () => {
        // 集群维护中
        if (isRegionMaintain || nouse) {
          return (
            <div style={{ textAlign: 'center', padding: '200px 0' }}>
              <Icon
                style={{ fontSize: 40, marginBottom: 32, color: 'red' }}
                type="warning"
              />
              <h1
                style={{
                  fontSize: 40,
                  color: 'rgba(0, 0, 0, 0.65)',
                  marginBottom: 20
                }}
              >
                {nouse ? '当前授权已过期' : '集群维护中'}
              </h1>
              <p
                style={{
                  fontSize: 20
                }}
              >
                {nouse
                  ? '请联系 010-64666786 获取更多商业服务。'
                  : '请稍后访问当前集群'}
              </p>
            </div>
          );
        }

        return (
          <div style={{ height: '100%' }}>
            <Authorized
              logined
              authority={['admin', 'user']}
              noMatch={<Redirect to="/user/login" />}
            >
              {children}
            </Authorized>
          </div>
        );
      };      
      const isApp = showMenu ? (mode == 'team' ? true : !componentID) : false;
      const isComponentDetail = Boolean(componentID);
      const isTopologyMode = !isComponentDetail && (mode === 'app' || mode === 'helm');

      // 组件详情页保持原样经典布局不变
      if (isComponentDetail) {
        return (
          <Layout key={overflow}>
            <GlobalHeader
              variant="classic"
              eid={currentEnterprise?.enterprise_id}
              logo={fetchLogo}
              isPubCloud={
                rainbondInfo &&
                rainbondInfo.is_public &&
                rainbondInfo.is_public.enable
              }
              currentUser={currentUser}
              collapsed={collapsed}
              onCollapse={this.handleMenuCollapse}
              isMobile={this.state.isMobile}
              customHeader={teamView && customHeader}
            />

            <Layout
              style={{
                flexDirection: 'column',
                height: 'calc(100vh - var(--rbd-header-height, 52px))',
                width: '100%',
                overflow: 'hidden',
                background: 'var(--rbd-canvas-bg, #f7f8fa)'
              }}
            >
              <Content
                style={{
                  flex: 1,
                  minHeight: 0,
                  background: 'var(--rbd-canvas-bg, #f7f8fa)',
                  overflow: 'auto',
                  width: '100%'
                }}
              >
                <div style={{ minHeight: '100%' }}>
                  {renderContent()}
                  {showFooter && <CustomFooter />}
                </div>
              </Content>
            </Layout>
          </Layout>
        );
      }

      // 独立通顶左侧主侧栏 + 右侧顶栏（应用面包屑与搜索/AI助手平级）+ 内容画布
      const appTopBreadcrumb = () => (
        <AppHeader
          appOnly
          inTopHeader
          handleClick={this.GroupShow}
          initialGroupsLoader={this.isAppOverviewPath(this.props.location && this.props.location.pathname)
            ? this.loadInitialTeamGroups : undefined}
          initialGroupsScope={this.getInitialTeamGroupsScope()}
          teamName={teamName}
          currentEnterprise={currentEnterprise}
          currentTeam={currentTeam}
          currentRegion={currentRegion}
          regionName={regionName}
          appID={appID}
          nobleIcon={BillingFunction && nobleIcon}
          currentComponent={currentComponent}
          componentID={componentID}
          upDataHeader={upDataHeader}
          changeTeam={() => { setTimeout(() => { this.fetchPipePipeline(eid) }, 10); this.fetchGroup() }}
        />
      );

      return (
        <Layout
          key={overflow}
          style={{
            flexDirection: 'row',
            height: '100vh',
            width: '100%',
            overflow: 'hidden',
            background: 'var(--rbd-shell-bg, #ffffff)'
          }}
        >
          {teamView && (
            <GlobalRouter
              navMode="workspace"
              logo={fetchLogo}
              currentEnterprise={currentEnterprise}
              enterpriseList={enterpriseList}
              title={
                rainbondInfo &&
                rainbondInfo.title &&
                rainbondInfo.title.enable &&
                rainbondInfo.title.value
              }
              currentUser={currentUser}
              Authorized={Authorized}
              collapsed={collapsed}
              location={location}
              isMobile={this.state.isMobile}
              onCollapse={this.handleMenuCollapse}
              menuData={menuData}
              pathname={pathname}
              showMenu={isApp}
            />
          )}

          <Layout
            style={{
              flexDirection: 'column',
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              height: '100vh',
              overflow: 'hidden',
              background: 'var(--rbd-shell-bg, #ffffff)'
            }}
          >
            <GlobalHeader
              variant="railway"
              hideLogo
              showBreadcrumb={Boolean(teamView && isTopologyMode)}
              eid={currentEnterprise?.enterprise_id}
              logo={fetchLogo}
              isPubCloud={
                rainbondInfo &&
                rainbondInfo.is_public &&
                rainbondInfo.is_public.enable
              }
              currentUser={currentUser}
              collapsed={collapsed}
              onCollapse={this.handleMenuCollapse}
              isMobile={this.state.isMobile}
              customHeader={teamView && isTopologyMode ? appTopBreadcrumb : undefined}
            />

            {isTopologyMode ? (
              <Content
                className="rbd-inset-canvas"
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  overflow: 'hidden',
                  '--rbd-app-tabs-height': '0px'
                }}
              >
                <AppSubTabs
                  appMenuData={appSubTabMenuData}
                  pathname={pathname}
                  onNavigate={targetPath => this.props.dispatch(routerRedux.push(targetPath))}
                />
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: '100%',
                    overflow: this.isAppOverviewPath(pathname) ? 'hidden' : 'auto',
                    padding: this.isAppOverviewPath(pathname) || (pathname && pathname.includes('/helminstall')) ? '0' : '16px 24px 0'
                  }}
                >
                  {renderContent()}
                  {showFooter && <CustomFooter />}
                </div>
              </Content>
            ) : (
              <Content
                className="rbd-inset-canvas"
                style={{
                  overflow: this.state.GroupShow ? (overflow || 'auto') : 'auto'
                }}
              >
                <div
                  key={this.props.location.pathname}
                  className="rbd-page-fade-in"
                  style={{
                    minHeight: '100%',
                    padding: !this.state.GroupShow && isApp ? '16px 24px 0' : '0'
                  }}
                >
                  {renderContent()}
                  {showFooter && <CustomFooter />}
                </div>
              </Content>
            )}
          </Layout>
        </Layout>
      );
    };

    return (
      <Fragment>
        <DocumentTitle title={SiteTitle}>
          <ContainerQuery key={teamName + regionName} query={query}>
            {params => (
              <Context.Provider value={this.getContext()}>
                <div className={classNames(params)}>{layout()}</div>
              </Context.Provider>
            )}
          </ContainerQuery>
        </DocumentTitle>
        {/* 企业尚未认证 */}
        {showAuthCompany && !isSaas && (
          <AuthCompany
            eid={this.state.eid}
            marketName={showAuthCompany}
            currStep={0}
          />
        )}
        {memoryTip && <MemoryTip memoryTip={memoryTip} />}

        {orders && BillingFunction && (
            <ServiceOrder
              // enterpriseServiceInfo={enterpriseServiceInfo}
              eid={currentEnterprise ? currentEnterprise.enterprise_id : undefined}
              orders={orders}
            />
        )}
        {showCustomerServiceFloat ? (
          <CustomerServiceFloat customerServiceQrcode={customerServiceQrcode} isSaas={isSaas} />
        ) : null}
      </Fragment>
    );
  }
}

export default connect(
  ({ user, global, index, loading, teamControl, application, agent }) => ({
    currentUser: user.currentUser,
    agentVisible: !!(agent && agent.visible),
    notifyCount: user.notifyCount,
    collapsed: global.collapsed,
    groups: global.groups,
    fetchingNotices: loading.effects['global/fetchNotices'],
    notices: global.notices,
    rainbondInfo: global.rainbondInfo,
    payTip: global.payTip,
    memoryTip: global.memoryTip,
    noMoneyTip: global.noMoneyTip,
    showAuthCompany: global.showAuthCompany,
    overviewInfo: index.overviewInfo,
    nouse: global.nouse,
    enterprise: global.enterprise,
    orders: global.orders,
    groupDetail: application.groupDetail,
    // enterpriseServiceInfo: order.enterpriseServiceInfo,
    upDataHeader: global.upDataHeader,
    currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
    currentTeam: teamControl.currentTeam
  })
)(TeamLayout);
