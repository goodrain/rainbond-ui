import React, { Component } from 'react'
import { Button, Dropdown, Input, Spin, Pagination, Tooltip, Icon, Menu, Select, Modal, notification } from 'antd';
import { connect } from 'dva';
import { formatMessage } from '@/utils/intl';
import VisterBtn from '../../../components/visitBtnForAlllink';
import CreateComponentModal from '../../../components/CreateComponentModal';
import AppDeteleResource from '../../../components/AppDeteleResource';
import FirstDeployGuide, {
  featuredMarketApps as featuredMarketAppConfigs,
  getFeaturedMarketSearchName,
  resolveFeaturedMarketApp
} from '../../../components/FirstDeployGuide';
import RenameAppModal from './RenameAppModal';
import {
  CodeIcon,
  StoreIcon,
  ContainerIcon,
  PackageIcon,
  FileTextIcon,
} from '../../../components/CreateComponentModal/icons';
import newRole from '@/utils/newRole';
import globalUtil from '../../../utils/global';
import handleAPIError from '../../../utils/error';
import { routerRedux } from 'dva/router';
import cookie from '../../../utils/cookie'
import moment from 'moment';
import { normalizeAppListQuery, shouldLoadFirstDeployMarket, shouldShowFirstDeployGuide } from './appListState';
import { getCreateComponentState } from './createComponentState';
import { createFirstDeployGuideViewTracker } from '../../../components/FirstDeployGuide/viewState';
import styles from './index.less';
const { Search } = Input;
const { Option } = Select;
const CARD_COLUMNS = 4;
const CARD_GAP = 16;
const COMPACT_CARD_MIN_WIDTH = 320;
const MINI_CARD_MIN_WIDTH = 240;
const CARD_LAYOUT_MODE = {
  DEFAULT: 'default',
  COMPACT: 'compact',
  MINI: 'mini',
};

@connect(({ user, loading, global, teamControl, enterprise }) => ({
  currentUser: user.currentUser,
  enterprise: global.enterprise,
  rainbondInfo: global.rainbondInfo,
  currentTeam: teamControl.currentTeam,
  currentRegionName: teamControl.currentRegionName,
  currentEnterprise: enterprise.currentEnterprise,
  loading,
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
}))
export default class index extends Component {
  constructor(props) {
    super(props);

    this.state = {
      page: 1,
      page_size: 11,
      query: '',
      sortValue: 1,
      appListLoading: true,
      appListLoaded: false,
      appListQuery: '',
      teamHotAppList: [],
      appListTotal: 0,
      cardLayoutMode: CARD_LAYOUT_MODE.DEFAULT,
      teamAppCreatePermission: newRole.queryPermissionsInfo(this.props.currentTeamPermissionsInfo?.team, 'team_app_create'),
      language: cookie.get('language') === 'zh-CN',
      createComponentVisible: false,
      currentView: null,
      promptModal: false,
      operateApp: null,
      operateCode: '',
      toDelete: false,
      toDeleteResource: false,
      deleteResourceList: {},
      marketAvailable: false,
      marketResolved: false,
      featuredMarketApps: [],
      featuredMarketApp: null,
      renameApp: null,
      renameLoading: false,
    };
    // 标记组件是否已挂载
    this._isMounted = false;
    this.appListRequestId = 0;
    this.marketLoadRequested = false;
    this.markFirstDeployGuideViewed = createFirstDeployGuideViewTracker();
    this.cardListNode = null;
    this.cardListResizeObserver = null;
  }
  componentDidMount() {
    this._isMounted = true;
    this.loadHotApp();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', this.handleCardListWindowResize);
    }
    if (this.cardListNode) {
      this.updateCardLayoutMode(this.cardListNode.getBoundingClientRect().width);
    }

    // 解析 URL 参数（只在首次加载时处理）
    if (!this.hasProcessedUrlParams) {
      const urlParams = new URLSearchParams(window.location.hash.split('?')[1]);
      const showAddModal = urlParams.get('showAddModal');
      const currentView = urlParams.get('currentView');

      // 如果 URL 中有 showAddModal=true，则显示创建组件弹窗
      if (showAddModal === 'true') {
        this.setState({
          createComponentVisible: true,
          currentView: currentView || null
        });
        this.hasProcessedUrlParams = true;
      }
    }
  }

  componentWillUnmount() {
    this._isMounted = false;
    this.appListRequestId += 1;
    if (typeof ResizeObserver === 'undefined') {
      window.removeEventListener('resize', this.handleCardListWindowResize);
    }
    if (this.cardListResizeObserver) {
      this.cardListResizeObserver.disconnect();
      this.cardListResizeObserver = null;
    }
    this.cardListNode = null;
  }

  setCardListNode = node => {
    if (this.cardListNode === node) {
      return;
    }

    if (this.cardListResizeObserver && this.cardListNode) {
      this.cardListResizeObserver.unobserve(this.cardListNode);
    }

    this.cardListNode = node;

    if (!node) {
      return;
    }

    this.updateCardLayoutMode(node.getBoundingClientRect().width);

    if (typeof ResizeObserver !== 'undefined') {
      if (!this.cardListResizeObserver) {
        this.cardListResizeObserver = new ResizeObserver(entries => {
          const entry = entries && entries[0];
          if (entry) {
            this.updateCardLayoutMode(entry.contentRect.width);
          }
        });
      }

      this.cardListResizeObserver.observe(node);
    }
  };

  loadMarketAvailability = () => {
    if (this.marketLoadRequested) {
      return;
    }
    this.marketLoadRequested = true;
    this.setState({ marketResolved: false, marketAvailable: false, featuredMarketApps: [] });
    let archResolved = false;
    const loadStores = architecture => {
      if (archResolved) {
        return;
      }
      archResolved = true;
      this.loadMarketStores(architecture);
    };
    const dispatchResult = this.props.dispatch({
      type: 'index/fetchArchOverview',
      payload: {
        region_name: globalUtil.getCurrRegionName(),
        team_name: globalUtil.getCurrTeamName()
      },
      callback: res => {
        const architectures = (res && res.list) || [];
        loadStores(architectures.length === 1 ? architectures[0] : '');
      },
      handleError: () => loadStores('')
    });
    if (dispatchResult && dispatchResult.then) {
      dispatchResult.then(() => loadStores(''), () => loadStores(''));
    }
  };

  finishMarketLoading = (marketAvailable, featuredMarketApps = []) => {
    if (this._isMounted) {
      this.setState({ marketAvailable, featuredMarketApps, marketResolved: true });
    }
  };

  loadMarketStores = architecture => {
    if (!architecture) {
      this.finishMarketLoading(false);
      return;
    }
    const enterpriseId = this.props.currentEnterprise && this.props.currentEnterprise.enterprise_id;
    if (!enterpriseId) {
      this.finishMarketLoading(false);
      return;
    }
    let storesHandled = false;
    const finishStores = () => {
      if (!storesHandled) {
        storesHandled = true;
        this.finishMarketLoading(false);
      }
    };
    const dispatchResult = this.props.dispatch({
      type: 'market/fetchMarketsTab',
      payload: { enterprise_id: enterpriseId, silent: true },
      callback: res => {
        storesHandled = true;
        const activeStores = res && res.status_code === 200 ? (res.list || []).filter(item => item.status === 1) : [];
        if (activeStores.length === 0) {
          this.finishMarketLoading(false);
          return;
        }
        let pendingRequests = 0;
        let hasMarketApps = false;
        const resolvedFeaturedApps = [];
        const finishRequest = () => {
          pendingRequests -= 1;
          if (pendingRequests === 0) {
            this.finishMarketLoading(hasMarketApps, resolvedFeaturedApps);
          }
        };
        const requestMarketApps = (store, searchName, onSuccess) => {
          pendingRequests += 1;
          this.props.dispatch({
            type: 'market/fetchMarkets',
            payload: {
              enterprise_id: enterpriseId,
              name: store.name,
              page: 1,
              pageSize: 10,
              query: searchName,
              arch: architecture,
              silent: true
            },
            callback: marketRes => {
              onSuccess((marketRes && marketRes.status_code === 200 && marketRes.list) || []);
              finishRequest();
            },
            onError: finishRequest
          });
        };
        activeStores.forEach(store => {
          requestMarketApps(store, '', marketApps => {
            hasMarketApps = hasMarketApps || marketApps.length > 0;
          });
          featuredMarketAppConfigs.forEach(config => {
            const modelKey = config.modelKeys[architecture] || config.modelKeys.default;
            const searchName = getFeaturedMarketSearchName(config, architecture);
            if (!modelKey || !searchName) {
              return;
            }
            requestMarketApps(store, searchName, marketApps => {
              const featuredMarketApp = resolveFeaturedMarketApp(config, marketApps, architecture);
              if (featuredMarketApp && !resolvedFeaturedApps.some(item => item.key === config.key)) {
                hasMarketApps = true;
                resolvedFeaturedApps.push({ ...featuredMarketApp, marketStore: store });
              }
            });
          });
        });
      },
      handleError: finishStores
    });
    if (dispatchResult && dispatchResult.then) {
      dispatchResult.then(() => finishStores(), () => finishStores());
    }
  };

  handleCardListWindowResize = () => {
    if (this.cardListNode) {
      this.updateCardLayoutMode(this.cardListNode.getBoundingClientRect().width);
    }
  };

  getCardLayoutMode = width => {
    if (!width || width <= 0) {
      return CARD_LAYOUT_MODE.DEFAULT;
    }

    const totalGap = CARD_GAP * (CARD_COLUMNS - 1);
    const cardWidth = (width - totalGap) / CARD_COLUMNS;
    if (cardWidth <= 0) {
      return CARD_LAYOUT_MODE.DEFAULT;
    }
    if (cardWidth < MINI_CARD_MIN_WIDTH) {
      return CARD_LAYOUT_MODE.MINI;
    }
    if (cardWidth < COMPACT_CARD_MIN_WIDTH) {
      return CARD_LAYOUT_MODE.COMPACT;
    }
    return CARD_LAYOUT_MODE.DEFAULT;
  };

  updateCardLayoutMode = width => {
    if (!this._isMounted) {
      return;
    }

    const nextCardLayoutMode = this.getCardLayoutMode(width);
    if (this.state.cardLayoutMode !== nextCardLayoutMode) {
      this.setState({ cardLayoutMode: nextCardLayoutMode });
    }
  };

  // 加载热门应用数据源
  loadHotApp = () => {
    const { page, page_size, query, sortValue } = this.state;
    const requestQuery = normalizeAppListQuery(query);
    const requestId = ++this.appListRequestId;
    let requestHandled = false;
    const dispatchResult = this.props.dispatch({
      type: 'global/getTeamAppList',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        region: globalUtil.getCurrRegionName(),
        query: requestQuery,
        page,
        page_size,
        sort: sortValue
      },
      callback: res => {
        requestHandled = true;
        if (!this._isMounted || requestId !== this.appListRequestId) return;
        if (res && res.status_code === 200) {
          const appListTotal = res.bean?.total || 0;
          this.setState({
            teamHotAppList: res.list || [],
            appListTotal,
            appListLoading: false,
            appListLoaded: true,
            appListQuery: requestQuery,
          }, () => {
            if (shouldLoadFirstDeployMarket(appListTotal, query)) {
              if (this.state.teamAppCreatePermission.isAccess) {
                this.loadMarketAvailability();
              } else {
                this.finishMarketLoading(false);
              }
            }
          });
        } else {
          this.setState({ appListLoading: false, appListLoaded: false });
        }
      },
      handleError: err => {
        requestHandled = true;
        if (!this._isMounted || requestId !== this.appListRequestId) return;
        handleAPIError(err);
        const errorData = err && (err.data || (err.response && err.response.data));
        if (errorData && errorData.code === 10401) {
          this.setState(
            {
              page: 1
            },
            () => {
              this.loadHotApp();
            }
          );
        } else {
          this.setState({ appListLoading: false, appListLoaded: false });
        }
      }
    });
    const handleRequestSettled = () => {
      if (
        !requestHandled &&
        this._isMounted &&
        requestId === this.appListRequestId
      ) {
        this.setState({ appListLoading: false, appListLoaded: false });
      }
    };
    dispatchResult.then(handleRequestSettled, handleRequestSettled);
  };

  // pageNum变化的回调
  handleChangePage = (page, page_size) => {
    this.setState(
      {
        page,
        page_size,
        appListLoading: true,
        appListLoaded: false,
      },
      () => {
        this.loadHotApp();
      }
    );
  };
  // 搜索应用
  onSearch = value => {
    this.setState(
      {
        query: value,
        appListLoading: true,
        appListLoaded: false,
        page: 1,
      },
      () => {
        this.loadHotApp();
      }
    );
  };

  handleSearchChange = e => {
    const query = e.target.value;
    if (query === '' && this.state.query !== '') {
      this.onSearch('');
      return;
    }
    this.setState({ query });
  };

  // 下拉框选择排序方式
  handleSortChange = (value) => {
    this.setState({
      appListLoading: true,
      appListLoaded: false,
      sortValue: value,
      page: 1,
    }, () => {
      this.loadHotApp();
    })
  }

  // 跳转到向导页
  onJumpToWizard = () => {
    this.setState(getCreateComponentState(true));
  }

  // 关闭创建组件弹窗
  handleCloseCreateComponent = () => {
    this.setState(getCreateComponentState(false));
  }

  handleFirstDeployEntry = (entry, properties = {}) => {
    const currentViewMap = {
      example_image: 'example-image',
      market_featured: 'marketInstall'
    };
    this.setState({
      createComponentVisible: true,
      currentView: currentViewMap[entry] || null,
      featuredMarketApp: properties.market_app || null
    });
  };

  jumpToAppOverview = (groupId, e) => {
    if (e) {
      e.stopPropagation();
    }
    const { dispatch } = this.props;
    dispatch(routerRedux.push(
      `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${groupId}/overview`
    ));
  };

  stopAppActionEvent = e => {
    const event = e && (e.domEvent || e);
    if (event && event.stopPropagation) {
      event.stopPropagation();
    }
  };

  handleAppRuntimeButtonClick = (item, e) => {
    this.stopAppActionEvent(e);

    this.setState({
      promptModal: true,
      operateApp: item,
      operateCode: item.status === 'RUNNING' ? 'stop' : 'start',
    });
  };

  handlePromptModalClose = () => {
    this.setState({
      promptModal: false,
      operateApp: null,
      operateCode: '',
    });
  };

  handlePromptModalOpen = () => {
    const { dispatch } = this.props;
    const { operateApp, operateCode } = this.state;

    if (!operateApp || !operateCode) {
      return;
    }

    dispatch({
      type: 'global/buildShape',
      payload: {
        tenantName: globalUtil.getCurrTeamName(),
        group_id: operateApp.group_id,
        action: operateCode,
      },
      callback: res => {
        if (res && res.status_code === 200) {
          notification.success({
            message: res.msg_show || formatMessage({ id: 'notification.success.build_success' }),
            duration: 3,
          });
          this.handlePromptModalClose();
          this.loadHotApp();
        }
      },
      handleError: err => {
        notification.error({
          message: err && err.data && err.data.msg_show,
        });
        this.handlePromptModalClose();
      },
    });
  };

  handleDeleteAppClick = (item, e) => {
    this.stopAppActionEvent(e);

    this.props.dispatch({
      type: 'application/fetchGroupAllResource',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        group_id: item.group_id,
      },
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            operateApp: item,
            deleteResourceList: res.bean || {},
            toDelete: true,
            toDeleteResource: false,
          });
        }
      },
      handleError: handleAPIError,
    });
  };

  handleDelete = () => {
    this.setState({ toDeleteResource: true });
  };

  cancelDelete = () => {
    this.setState({
      toDelete: false,
      toDeleteResource: false,
      operateApp: null,
      deleteResourceList: {},
    });
  };

  cancelDeleteResource = () => {
    this.setState({ toDeleteResource: false });
  };

  handleDeleteSuccess = () => {
    this.cancelDelete();
    this.loadHotApp();
  };

  handleRenameAppClick = (item, e) => {
    this.stopAppActionEvent(e);
    this.setState({ renameApp: item });
  };

  cancelRenameApp = () => {
    if (!this.state.renameLoading) {
      this.setState({ renameApp: null });
    }
  };

  handleRenameApp = async groupName => {
    const { renameApp, renameLoading } = this.state;
    if (!renameApp || renameLoading) return;
    if (groupName === renameApp.group_name) {
      this.cancelRenameApp();
      return;
    }

    const { dispatch } = this.props;
    const payload = {
      team_name: globalUtil.getCurrTeamName(),
      group_id: renameApp.group_id,
    };
    this.setState({ renameLoading: true });
    try {
      // The update API also writes metadata, so preserve the latest values.
      let detail;
      await dispatch({
        type: 'application/fetchGroupDetail',
        payload,
        skipDetailDedup: true,
        shouldApply: () => this._isMounted,
        callback: res => {
          if (res && res.status_code === 200) detail = res.bean;
        },
      });
      if (!detail || !this._isMounted) return;

      await dispatch({
        type: 'application/editGroup',
        payload: {
          ...payload,
          group_name: groupName,
          note: detail.note,
          logo: detail.logo,
          k8s_app: detail.k8s_app,
        },
        callback: res => {
          if (res && res.status_code === 200 && this._isMounted) {
            notification.success({ message: formatMessage({ id: 'notification.success.change' }) });
            this.setState({ renameApp: null });
            this.loadHotApp();
            dispatch({
              type: 'global/fetchGroups',
              payload: { team_name: payload.team_name },
            });
          }
        },
      });
    } catch (err) {
      if (this._isMounted) handleAPIError(err);
    } finally {
      if (this._isMounted) this.setState({ renameLoading: false });
    }
  };

  renderAppVisitButton = item => {
    return (
      <VisterBtn
        linkList={item.accesses}
        type="primary"
        color="inherit"
        className={styles.appVisitAction}
      >
        <Icon type="export" />
        <span>访问</span>
      </VisterBtn>
    );
  };

  renderAppRuntimeButton = item => {
    const isRunning = item.status === 'RUNNING';

    return (
      <Button className={styles.appActionButton} onClick={(e) => this.handleAppRuntimeButtonClick(item, e)}>
        <Icon type={isRunning ? 'pause-circle' : 'play-circle'} />
        <span>{isRunning ? '关闭' : '启动'}</span>
      </Button>
    );
  };

  renderAppMoreMenu = (item, hideRuntimeAction = false) => {
    const isRunning = item.status === 'RUNNING';
    const canRename = newRole.queryPermissionsInfo(
      this.props.currentTeamPermissionsInfo?.team,
      'app_overview',
      `app_${item.group_id}`
    ).isEdit;

    return (
      <Menu>
        {canRename && (
          <Menu.Item key="rename" onClick={(e) => this.handleRenameAppClick(item, e)}>
            <Icon type="edit" />
            <span>{formatMessage({ id: 'teamOverview.renameApp' })}</span>
          </Menu.Item>
        )}
        {!hideRuntimeAction && (
          <Menu.Item key={isRunning ? 'stop' : 'start'} onClick={(e) => this.handleAppRuntimeButtonClick(item, e)}>
            <Icon type={isRunning ? 'pause-circle' : 'play-circle'} />
            <span>{isRunning ? '关闭' : '启动'}</span>
          </Menu.Item>
        )}
        <Menu.Item key="delete" onClick={(e) => this.handleDeleteAppClick(item, e)}>
          <Icon type="delete" />
          <span>删除</span>
        </Menu.Item>
      </Menu>
    );
  };

  getAppNameInitial = name => {
    const appName = `${name || ''}`.trim();
    const [initial = '-'] = Array.from(appName);
    return initial.toUpperCase();
  };

  renderCreateAppCard = () => {
    const { cardLayoutMode } = this.state;
    const isCompactCards = cardLayoutMode !== CARD_LAYOUT_MODE.DEFAULT;

    return (
      <div style={{ marginLeft: '0px' }}>
        <div
          data-testid="rbd-app-create-btn"
          className={`${styles.teamHotAppItem} ${styles.addNewAppCard}`}
          onClick={() => {
            this.onJumpToWizard();
          }}
        >
          <div className={styles.addNewAppContent}>
            <div className={styles.addNewAppHeader}>
              <div className={styles.addNewAppIcon}>
                <Icon type="plus" />
              </div>
              <div className={styles.addNewAppTitleWrapper}>
                <div className={styles.addNewAppTitle}>
                  {formatMessage({ id: 'versionUpdata_6_1.createApp' })}
                </div>
                <div className={styles.addNewAppSubtitle}>
                  {formatMessage({ id: 'teamOverview.selectMethodTip' })}
                </div>
              </div>
            </div>

            <div className={styles.addNewAppIcons}>
              <Tooltip title="应用商店">
                <div className={styles.iconItem} style={{ background: 'rgba(24, 144, 255, 0.1)', color: '#1890ff' }}>
                  <StoreIcon />
                </div>
              </Tooltip>
              <Tooltip title="镜像构建">
                <div className={styles.iconItem} style={{ background: 'rgba(250, 140, 22, 0.1)', color: '#fa8c16' }}>
                  <ContainerIcon />
                </div>
              </Tooltip>
              <Tooltip title="源码构建">
                <div className={styles.iconItem} style={{ background: 'rgba(82, 196, 26, 0.1)', color: '#52c41a' }}>
                  <CodeIcon />
                </div>
              </Tooltip>
              <Tooltip title="软件包">
                <div className={styles.iconItem} style={{ background: 'rgba(235, 47, 150, 0.1)', color: '#eb2f96' }}>
                  <PackageIcon />
                </div>
              </Tooltip>
              <Tooltip title="Yaml/Helm">
                <div className={styles.iconItem} style={{ background: 'rgba(114, 46, 209, 0.1)', color: '#722ed1' }}>
                  <FileTextIcon />
                </div>
              </Tooltip>
            </div>

            <div className={styles.addNewAppFooterWrapper}>
              <div className={styles.addNewAppFooter}>
                {formatMessage({ id: 'teamOverview.supportMethods' })}
              </div>
              <div className={`${styles.startCreateText} ${isCompactCards ? styles.startCreateTextCompact : ''}`}>
                {formatMessage({ id: 'teamOverview.startCreate' })}
                <Icon type="right" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // 添加卡片视图渲染函数
  renderCardView = showStarterCards => {
    const {
      teamHotAppList,
      teamAppCreatePermission,
      cardLayoutMode,
      marketAvailable,
      marketResolved,
      featuredMarketApps,
      appListLoaded,
      appListQuery,
      appListTotal
    } = this.state;
    const isCompactCards = cardLayoutMode !== CARD_LAYOUT_MODE.DEFAULT;
    const isMiniCards = cardLayoutMode === CARD_LAYOUT_MODE.MINI;
    const isAppCreate = teamAppCreatePermission?.isAccess;
    const showSearchEmpty = appListLoaded && appListQuery && appListTotal === 0;
    const teamHotAppListClassName = [
      styles.teamHotAppList,
      isCompactCards ? styles.teamHotAppListCompact : '',
      isMiniCards ? styles.teamHotAppListMini : '',
    ].filter(Boolean).join(' ');

    if (teamHotAppList.length > 0) {
      return (
          <div className={teamHotAppListClassName} ref={this.setCardListNode}>
            {/* 新增应用卡片 */}
            {isAppCreate && (
              this.renderCreateAppCard()
            )}
            {teamHotAppList.map((item) => {
              const updatedTimeText = item.update_time && moment(item.update_time).fromNow();
              const memoryValue = (item.used_mem || 0) >= 1024
                ? ((item.used_mem || 0) / 1024).toFixed(2)
                : (item.used_mem || 0);
              const memoryUnit = (item.used_mem || 0) >= 1024 ? 'GB' : 'MB';
              const cpuValue = (item.used_cpu || 0) >= 1000
                ? ((item.used_cpu || 0) / 1000).toFixed(2)
                : (item.used_cpu || 0);
              const cpuUnit = (item.used_cpu || 0) >= 1000 ? 'Core' : 'm';
              const hasVisitAccess =
                item.status === 'RUNNING' &&
                item.accesses.length > 0 &&
                item.accesses.some(a => a.access_info && a.access_info.length > 0 && a.access_info[0].access_urls && a.access_info[0].access_urls.length > 0);

              return (
                <div key={item.group_id}>
                  <div
                    data-testid="rbd-app-card"
                    data-name={item.group_name}
                    className={styles.teamHotAppItem}
                    onClick={() => this.jumpToAppOverview(item.group_id)}
                  >
                    <div className={styles.appStatusBar} style={{ background: globalUtil.appStatusColor(item.status) }}></div>
                    <div className={styles.appCardContent}>
                      {/* 第一行：图标 + 应用名 + 运行状态 */}
                      <div className={styles.appCardHeader}>
                        <div className={styles.appCardHeaderLeft}>
                          <span
                            className={styles.appIcon}
                            style={{
                              background: globalUtil.appStatusColor(item.status, 0.1),
                              color: globalUtil.appStatusColor(item.status),
                            }}
                          >
                            <span className={styles.appIconText}>
                              {this.getAppNameInitial(item.group_name)}
                            </span>
                          </span>
                          <div className={styles.appNameWrapper}>
                            <Tooltip placement="topLeft" title={item.group_name}>
                              <span className={styles.appName}>{item.group_name}</span>
                            </Tooltip>
                            <span className={styles.appComponentSummary}>{item.services_num} 个组件</span>
                          </div>
                        </div>
                        <div className={styles.appCardHeaderRight}>
                          <div
                            className={styles.appCardStatus}
                            style={{
                              background: globalUtil.appStatusColor(item.status, 0.12),
                            }}
                          >
                            <span className={styles.statusDot} style={{ background: globalUtil.appStatusColor(item.status) }}></span>
                            <span className={styles.statusText} style={{ color: globalUtil.appStatusColor(item.status) }}>
                              {globalUtil.appStatusText(item.status)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className={styles.appMetaRow}>
                        <span className={styles.appMetaItem}>内存 {memoryValue} {memoryUnit}</span>
                        <span className={styles.appMetaDivider}>·</span>
                        <span className={styles.appMetaItem}>CPU {cpuValue} {cpuUnit}</span>
                        <span className={styles.appMetaDivider}>·</span>
                        <span className={styles.appMetaItem}>更新 {updatedTimeText}</span>
                      </div>
                      <div className={styles.appCardActions} onClick={(e) => e.stopPropagation()}>
                        {hasVisitAccess ? this.renderAppVisitButton(item) : this.renderAppRuntimeButton(item)}
                        <Button
                          className={styles.appActionButton}
                          onClick={(e) => this.jumpToAppOverview(item.group_id, e)}
                        >
                          <Icon type="appstore" />
                          <span>管理</span>
                        </Button>
                        <Dropdown overlay={this.renderAppMoreMenu(item, !hasVisitAccess)} trigger={['click']} placement="bottomRight">
                          <Button className={`${styles.appActionButton} ${styles.moreActionButton}`}>
                            <Icon type="ellipsis" className={styles.moreActionIcon} />
                          </Button>
                        </Dropdown>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {/* 补全占位div - 当应用数量不足11个时 */}
            {teamHotAppList.length < 11 && Array.from({ length: 11 - teamHotAppList.length }).map((_, index) => {
              // 计算这个占位div的实际位置（新建卡片占位置0，应用列表占后续位置）
              const actualPosition = (isAppCreate ? 1 : 0) + teamHotAppList.length + index;
              // 根据位置计算所在行（每行4个）
              const row = Math.floor(actualPosition / 4);
              // 根据行数添加渐变类
              let fadeClass = '';
              if (row === 1) {
                fadeClass = styles.fadeRow2;
              } else if (row >= 2) {
                fadeClass = styles.fadeRow3;
              }
              return (
                <div key={`placeholder-${index}`}>
                  <div className={`${styles.teamHotAppItemEmpty} ${fadeClass}`}></div>
                </div>
              );
            })}
          </div>
      );
    } else {
      const starterCardCount = showStarterCards && isAppCreate ? 1 + featuredMarketApps.length : 0;
      return (
        <div className={teamHotAppListClassName} ref={this.setCardListNode}>
          {/* 居中提示文字：已有起步卡片时不再重复提示 */}
              {starterCardCount === 0 && (
                <div className={styles.emptyTip}>
                  <div>
                    {formatMessage({
                      id: showSearchEmpty
                        ? 'teamOverview.noSearchResult'
                        : showStarterCards && !isAppCreate
                          ? 'firstDeployGuide.noCreatePermission'
                          : 'teamOverview.noAppTip'
                    })}
                  </div>
                  {showSearchEmpty && (
                    <Button data-testid="rbd-app-search-clear" type="link" onClick={() => this.onSearch('')}>
                      {formatMessage({ id: 'teamOverview.clearSearch' })}
                    </Button>
                  )}
                </div>
              )}
          {/* 新增应用卡片 */}
          {isAppCreate && (
            this.renderCreateAppCard()
          )}
          {/* 空团队起步卡片：紧跟「新建应用」卡片，占用原本的占位格 */}
          {showStarterCards && (
            <FirstDeployGuide
              guideLocation="team_empty"
              marketAvailable={marketAvailable}
              marketResolved={marketResolved}
              featuredApps={featuredMarketApps}
              canCreate={isAppCreate}
              viewed={false}
              onViewed={this.markFirstDeployGuideViewed}
              cardStyles={styles}
              onEntry={this.handleFirstDeployEntry}
            />
          )}
          {/* 白色占位方块：起步卡片占了几格就少补几格 */}
          {Array.from({ length: 11 - starterCardCount }).map((_, index) => {
            // 根据位置添加渐变蒙版类
            // 0-2：原色，3-6：变浅，7-10：融入背景
            const slot = index + starterCardCount;
            let fadeClass = '';
            if (slot >= 3 && slot <= 6) {
              fadeClass = styles.fadeRow2;
            } else if (slot >= 7) {
              fadeClass = styles.fadeRow3;
            }
            return (
              <div key={`placeholder-${index}`}>
                <div className={`${styles.teamHotAppItemEmpty} ${fadeClass}`}></div>
              </div>
            );
          })}
        </div>
      )
    }

  };
  render() {
    const {
      teamHotAppList,
      page,
      page_size,
      query,
      appListLoading,
      appListLoaded,
      appListQuery,
      appListTotal,
      teamAppCreatePermission: {
        isAccess: isAppCreate
      },
      sortValue
    } = this.state;
    const { loading } = this.props;
    const {
      promptModal,
      operateApp,
      operateCode,
      toDelete,
      toDeleteResource,
      deleteResourceList,
      renameApp,
      renameLoading,
    } = this.state;
    const loadingEffects = (loading && loading.effects) || {};
    const codeObj = {
      start: formatMessage({ id: 'appOverview.btn.start' }),
      stop: formatMessage({ id: 'appOverview.btn.stop' }),
    };
    const buildShapeLoading = loadingEffects['global/buildShape'];
    const deleteLoading = loadingEffects['application/deleteGroupAllResource'];
    // 应用列表权限
    const isAppList = newRole.queryPermissionsInfo(this.props.currentTeamPermissionsInfo?.team, 'team_overview')?.isAppList;
    const showEmptyTeamGuide = shouldShowFirstDeployGuide({
      appListLoading,
      appListLoaded,
      isAppList,
      appListQuery,
      appListTotal
    });

    return (
      <>
        <div>
          <div className={styles.appListHeaderTop}>
            <div className={styles.appListToolbar}>
              <Search
                data-testid="rbd-app-search"
                placeholder={formatMessage({ id: 'teamOverview.searchTips' })}
                onSearch={this.onSearch}
                value={query}
                allowClear
                onChange={this.handleSearchChange}
                style={{ width: 180, marginRight: 10 }}
              />
              <Select
                data-testid="rbd-app-sort"
                style={{ width: this.state.language ? '140px' : '170px' }}
                placeholder={formatMessage({ id: 'teamOverview.sortTips' })}
                value={sortValue}
                onChange={this.handleSortChange}
              >
                <Option title={formatMessage({ id: 'teamOverview.runStatusSort' })} value={1}>
                  {formatMessage({ id: 'teamOverview.runStatusSort' })}
                </Option>
                <Option title={formatMessage({ id: 'teamOverview.updateTimeSort' })} value={2}>
                  {formatMessage({ id: 'teamOverview.updateTimeSort' })}
                </Option>
              </Select>
            </div>
          </div>
          {!appListLoading && isAppList && (
            <div>
              {this.renderCardView(showEmptyTeamGuide)}
              {appListTotal > page_size && (
                <div className={styles.paginationContainer}>
                  <Pagination
                    current={page}
                    pageSize={page_size}
                    total={appListTotal}
                    onChange={this.handleChangePage}
                    showQuickJumper
                    showTotal={(total) => `共 ${total} 条`}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        {this.state.createComponentVisible && (
          <CreateComponentModal
            visible={this.state.createComponentVisible}
            onCancel={this.handleCloseCreateComponent}
            dispatch={this.props.dispatch}
            currentEnterprise={this.props.currentEnterprise}
            rainbondInfo={this.props.rainbondInfo}
            currentUser={this.props.currentUser}
            currentView={this.state.currentView}
            initialMarketApp={this.state.featuredMarketApp}
          />
        )}
        {promptModal && (
          <Modal
            title={formatMessage({ id: 'confirmModal.friendly_reminder.title' })}
            confirmLoading={buildShapeLoading}
            visible={promptModal}
            onOk={this.handlePromptModalOpen}
            onCancel={this.handlePromptModalClose}
          >
            <p>{formatMessage({ id: 'confirmModal.friendly_reminder.pages.desc' }, { codeObj: codeObj[operateCode] })}</p>
          </Modal>
        )}
        {renameApp && (
          <RenameAppModal
            groupName={renameApp.group_name}
            loading={renameLoading}
            onOk={this.handleRenameApp}
            onCancel={this.cancelRenameApp}
          />
        )}
        {toDelete && operateApp && (
          <AppDeteleResource
            onDelete={this.handleDelete}
            onCancel={this.cancelDelete}
            goBack={this.cancelDeleteResource}
            infoList={deleteResourceList}
            team_name={globalUtil.getCurrTeamName()}
            group_id={operateApp.group_id}
            regionName={globalUtil.getCurrRegionName()}
            loading={deleteLoading}
            isflag={toDeleteResource}
            desc={formatMessage({ id: 'confirmModal.app.delete.desc' })}
            subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
            onSuccess={this.handleDeleteSuccess}
            skipRedirect
          />
        )}
      </>
    );
  }
}
