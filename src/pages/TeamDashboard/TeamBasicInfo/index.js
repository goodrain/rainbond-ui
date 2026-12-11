import React, { Component } from 'react'
import { Button, Dropdown, Input, Spin, Pagination, Tooltip, Icon, Menu, Select, Modal, Table, notification } from 'antd';
import { connect } from 'dva';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import VisterBtn from '../../../components/visitBtnForAlllink';
import { legacyStudioQuery } from '../../Create/CreateStudio/navigation';
import AppDeteleResource from '../../../components/AppDeteleResource';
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
      page_size: 12,
      query: '',
      sortValue: 1,
      appListLoading: true,
      teamHotAppList: [],
      appListTotal: 0,
      viewMode: 'list',
      cardLayoutMode: CARD_LAYOUT_MODE.DEFAULT,
      teamAppCreatePermission: newRole.queryPermissionsInfo(this.props.currentTeamPermissionsInfo?.team, 'team_app_create'),
      language: cookie.get('language') === 'zh-CN',
      promptModal: false,
      operateApp: null,
      operateCode: '',
      toDelete: false,
      toDeleteResource: false,
      deleteResourceList: {},
    };
    // 标记组件是否已挂载
    this._isMounted = false;
    this.appListRequestId = 0;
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

    const params = new URLSearchParams(window.location.hash.split('?')[1] || window.location.search);
    if (params.get('showAddModal') === 'true') {
      this.props.dispatch(routerRedux.replace(this.wizardPath() + legacyStudioQuery(params.get('currentView'))));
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
    const requestId = ++this.appListRequestId;
    let requestHandled = false;
    const dispatchResult = this.props.dispatch({
      type: 'global/getTeamAppList',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        region: globalUtil.getCurrRegionName(),
        query,
        page,
        page_size,
        sort: sortValue
      },
      callback: res => {
        requestHandled = true;
        if (!this._isMounted || requestId !== this.appListRequestId) return;
        if (res && res.status_code === 200) {
          this.setState({
            teamHotAppList: res.list || [],
            appListTotal: res.bean?.total || 0,
            appListLoading: false,
          });
        } else {
          this.setState({ appListLoading: false });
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
          this.setState({ appListLoading: false });
        }
      }
    });
    const handleRequestSettled = () => {
      if (
        !requestHandled &&
        this._isMounted &&
        requestId === this.appListRequestId
      ) {
        this.setState({ appListLoading: false });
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
      sortValue: value,
      page: 1,
    }, () => {
      this.loadHotApp();
    })
  }

  wizardPath = () => `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/create/wizard`;

  onJumpToWizard = () => {
    this.props.dispatch(routerRedux.push(this.wizardPath()));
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

    return (
      <Menu>
        <Menu.Item key="manage" onClick={(e) => { this.stopAppActionEvent(e); this.jumpToAppOverview(item.group_id); }}>
          <Icon type="appstore" />
          <span>管理</span>
        </Menu.Item>
        {!hideRuntimeAction && (
          <Menu.Item key={isRunning ? 'stop' : 'start'} onClick={(e) => this.handleAppRuntimeButtonClick(item, e)}>
            <Icon type={isRunning ? 'pause-circle' : 'play-circle'} />
            <span>{isRunning ? '关闭' : '启动'}</span>
          </Menu.Item>
        )}
        <Menu.Divider />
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
                <div className={styles.iconItem} style={{ background: 'rgba(24, 144, 255, 0.1)', color: '#0071e3' }}>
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

  formatAppResourceSummary = (item) => {
    const compText = `${item.services_num || 0} 个组件`;
    const usedCpu = item.used_cpu || 0;
    const usedMem = item.used_mem || 0;
    if (usedCpu <= 0 && usedMem <= 0) {
      return compText;
    }
    const cpuValue = usedCpu >= 1000 ? `${(usedCpu / 1000).toFixed(2)} Core` : `${usedCpu}m`;
    const memoryValue = usedMem >= 1024 ? `${(usedMem / 1024).toFixed(2)} GB` : `${usedMem} MB`;
    return `${compText} · ${cpuValue} · ${memoryValue}`;
  };

  renderListView = () => {
    const { teamHotAppList } = this.state;

    return (
      <div className={styles.appCleanListIsland} role="list">
        {teamHotAppList.map((item) => {
          const isRunning = item.status === 'RUNNING';
          const statusColor = globalUtil.appStatusColor(item.status);
          const updatedText = item.update_time ? moment(item.update_time).fromNow() : '';
          const hasVisitAccess =
            isRunning &&
            item.accesses.length > 0 &&
            item.accesses.some(
              a =>
                a.access_info &&
                a.access_info.length > 0 &&
                a.access_info[0].access_urls &&
                a.access_info[0].access_urls.length > 0
            );

          return (
            <div
              key={item.group_id}
              role="listitem"
              className={`${styles.cleanListRow} ${isRunning ? styles.cleanListRowRunning : ''}`}
              onClick={() => this.jumpToAppOverview(item.group_id)}
            >
              <div className={styles.cleanRowIdentity}>
                <span className={`${styles.cleanRowAvatar} ${isRunning ? styles.cleanRowAvatarRunning : ''}`}>
                  {this.getAppNameInitial(item.group_name)}
                </span>
                <div className={styles.cleanRowText}>
                  <Tooltip placement="topLeft" title={item.group_name}>
                    <span className={styles.cleanRowTitle}>{item.group_name}</span>
                  </Tooltip>
                  <span className={styles.cleanRowMeta}>
                    {this.formatAppResourceSummary(item)}
                  </span>
                </div>
              </div>

              <div className={styles.cleanRowStatus}>
                <span
                  className={styles.cleanStatusDot}
                  style={{ background: isRunning ? statusColor : '#cbd5e1' }}
                />
                <span
                  className={styles.cleanStatusLabel}
                  style={{ color: isRunning ? statusColor : undefined }}
                >
                  {globalUtil.appStatusText(item.status)}
                </span>
              </div>

              <div className={styles.cleanRowTime}>
                {updatedText}
              </div>

              <div className={styles.listRowActions} onClick={(e) => e.stopPropagation()}>
                {hasVisitAccess ? this.renderAppVisitButton(item) : this.renderAppRuntimeButton(item)}
                <Dropdown
                  overlay={this.renderAppMoreMenu(item, !hasVisitAccess)}
                  trigger={['click']}
                  placement="bottomRight"
                >
                  <button type="button" className={styles.listIconAction} aria-label="更多操作">
                    <Icon type="ellipsis" />
                  </button>
                </Dropdown>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // 极简桌面卡片视图（去内部分隔线、去空横杠、轻盈留白）
  renderCardView = () => {
    const { teamHotAppList, teamAppCreatePermission, query } = this.state;
    const isAppCreate = teamAppCreatePermission?.isAccess;

    if (teamHotAppList.length > 0) {
      return (
        <div className={styles.teamHotAppList} ref={this.setCardListNode}>
          {teamHotAppList.map((item) => {
            const isRunning = item.status === 'RUNNING';
            const statusColor = globalUtil.appStatusColor(item.status);
            const updatedTimeText = item.update_time ? moment(item.update_time).fromNow() : '刚刚更新';
            const hasVisitAccess =
              isRunning &&
              item.accesses.length > 0 &&
              item.accesses.some(
                a =>
                  a.access_info &&
                  a.access_info.length > 0 &&
                  a.access_info[0].access_urls &&
                  a.access_info[0].access_urls.length > 0
              );

            return (
              <div key={item.group_id} className={styles.appCardSlot}>
                <div
                  data-testid="rbd-app-card"
                  data-name={item.group_name}
                  className={`${styles.teamHotAppItem} ${isRunning ? styles.teamHotAppItemRunning : ''}`}
                  onClick={() => this.jumpToAppOverview(item.group_id)}
                >
                  <div className={styles.appCardContent}>
                    <div className={styles.appCardTopMeta}>
                      <span
                        className={`${styles.appIcon} ${isRunning ? styles.appIconRunning : ''}`}
                      >
                        <span className={styles.appIconText}>
                          {this.getAppNameInitial(item.group_name)}
                        </span>
                      </span>
                      <div className={styles.appCardHeaderRight} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.appCardStatus}>
                          <span
                            className={styles.statusDot}
                            style={{ background: isRunning ? statusColor : '#cbd5e1' }}
                          />
                          <span
                            className={styles.statusText}
                            style={{ color: isRunning ? statusColor : undefined }}
                          >
                            {globalUtil.appStatusText(item.status)}
                          </span>
                        </div>
                        <Dropdown overlay={this.renderAppMoreMenu(item, !hasVisitAccess)} trigger={['click']} placement="bottomRight">
                          <button type="button" className={styles.cardMoreBtn} aria-label="更多操作">
                            <Icon type="ellipsis" />
                          </button>
                        </Dropdown>
                      </div>
                    </div>

                    <div className={styles.appNameWrapper}>
                      <Tooltip placement="topLeft" title={item.group_name}>
                        <span className={styles.appName}>{item.group_name}</span>
                      </Tooltip>
                      <span className={styles.appCardSubtitle}>
                        {this.formatAppResourceSummary(item)}
                      </span>
                    </div>

                    <div className={styles.appCardFooter} onClick={(e) => e.stopPropagation()}>
                      <span className={styles.appCardTime}>{updatedTimeText}</span>
                      <div className={styles.appCardActions}>
                        {hasVisitAccess ? this.renderAppVisitButton(item) : this.renderAppRuntimeButton(item)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    return (
      <div className={styles.emptyCardIsland}>
        <div className={styles.emptyCardIcon}>
          <Icon type={query ? 'search' : 'appstore'} />
        </div>
        <h3>{query ? '没有匹配的应用' : '当前工作空间还没有应用'}</h3>
        <p>
          {query
            ? `未找到包含「${query}」的应用，请尝试其他关键词或清除筛选条件。`
            : formatMessage({ id: 'teamOverview.noAppTip' })}
        </p>
        <div className={styles.emptyCardActions}>
          {query ? (
            <Button onClick={() => this.setState({ query: '', page: 1 }, this.loadHotApp)}>
              清除搜索
            </Button>
          ) : (
            isAppCreate && (
              <Button
                type="primary"
                icon="plus"
                data-testid="rbd-app-create-btn"
                onClick={() => this.onJumpToWizard()}
              >
                {formatMessage({ id: 'versionUpdata_6_1.createApp' })}
              </Button>
            )
          )}
        </div>
      </div>
    );
  };
  render() {
    const {
      teamHotAppList,
      page,
      page_size,
      query,
      appListLoading,
      appListTotal,
      teamAppCreatePermission: {
        isAccess: isAppCreate
      },
      sortValue,
      viewMode
    } = this.state;
    const { loading } = this.props;
    const {
      promptModal,
      operateApp,
      operateCode,
      toDelete,
      toDeleteResource,
      deleteResourceList,
    } = this.state;
    const loadingEffects = (loading && loading.effects) || {};
    const codeObj = {
      start: formatMessage({ id: 'appOverview.btn.start' }),
      stop: formatMessage({ id: 'appOverview.btn.stop' }),
    };
    const buildShapeLoading = loadingEffects['global/buildShape'];
    const deleteLoading = loadingEffects['application/deleteGroupAllResource'];
    const isAppList = newRole.queryPermissionsInfo(this.props.currentTeamPermissionsInfo?.team, 'team_overview')?.isAppList;
    const runningInPage = teamHotAppList.filter(item => item.status === 'RUNNING').length;
    const isListMode = viewMode === 'list' && teamHotAppList.length > 0;

    return (
      <>
        <div className={styles.appWorkspace}>
          <div className={styles.appHeroRow}>
            <div className={styles.appHeaderTitleGroup}>
              <h2>应用管理</h2>
              <p>
                共 <strong>{appListTotal || 0}</strong> 个云原生应用
                {runningInPage > 0 && (
                  <>
                    <span className={styles.heroSummaryDot}>·</span>
                    <span className={styles.heroRunningSummary}>当前页 {runningInPage} 个运行中</span>
                  </>
                )}
              </p>
            </div>
            {isAppCreate && (
              <Button
                type="primary"
                icon="plus"
                className={styles.primaryCreateBtn}
                data-testid="rbd-app-create-btn"
                onClick={() => this.onJumpToWizard()}
              >
                {formatMessage({ id: 'versionUpdata_6_1.createApp' })}
              </Button>
            )}
          </div>

          <div className={styles.appGridShell}>
            <div className={styles.appToolbarRow}>
              <div className={styles.appToolbarFilters}>
                <Search
                  data-testid="rbd-app-search"
                  placeholder={formatMessage({ id: 'teamOverview.searchTips' })}
                  onSearch={this.onSearch}
                  value={query}
                  allowClear
                  onChange={this.handleSearchChange}
                  className={styles.toolbarSearch}
                />
                <Select
                  className={styles.toolbarSelect}
                  placeholder={formatMessage({ id: 'teamOverview.sortTips' })}
                  value={sortValue}
                  onChange={this.handleSortChange}
                >
                  <Option title={formatMessage({ id: 'teamOverview.runStatusSort' })} value={1}>
                    <FormattedMessage id="teamOverview.runStatusSort" />
                  </Option>
                  <Option title={formatMessage({ id: 'teamOverview.updateTimeSort' })} value={2}>
                    <FormattedMessage id="teamOverview.updateTimeSort" />
                  </Option>
                </Select>
              </div>
              <div className={styles.viewModeSwitch} role="group" aria-label="视图切换">
                <button
                  type="button"
                  className={viewMode === 'list' ? styles.viewModeActive : ''}
                  onClick={() => this.setState({ viewMode: 'list' })}
                  title="列表视图"
                >
                  <Icon type="bars" />
                  <span>列表</span>
                </button>
                <button
                  type="button"
                  className={viewMode === 'grid' ? styles.viewModeActive : ''}
                  onClick={() => this.setState({ viewMode: 'grid' })}
                  title="卡片视图"
                >
                  <Icon type="appstore" />
                  <span>卡片</span>
                </button>
              </div>
            </div>

            {appListLoading && (
              <div className={styles.appListLoadingWrapper}>
                <Spin />
              </div>
            )}

            {!appListLoading && isAppList && (
              <div>
                {isListMode ? this.renderListView() : this.renderCardView()}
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
        </div>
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
