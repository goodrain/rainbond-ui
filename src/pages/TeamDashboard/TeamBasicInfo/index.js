import React, { Component } from 'react';
import { Button, Dropdown, Input, Pagination, Tooltip, Icon, Menu, Select, Modal, notification } from 'antd';
import { connect } from 'dva';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { routerRedux } from 'dva/router';
import moment from 'moment';
import CreateComponentModal from '../../../components/CreateComponentModal';
import AppDeteleResource from '../../../components/AppDeteleResource';
import ModernIcon from '../../../components/ModernIcon';
import newRole from '@/utils/newRole';
import globalUtil from '../../../utils/global';
import handleAPIError from '../../../utils/error';
import cookie from '../../../utils/cookie';
import styles from './index.less';

const { Option } = Select;

const VIEW_MODE_STORAGE_KEY = 'rbd_app_list_view_mode';
const VIEW_MODE = {
  GRID: 'grid',
  LIST: 'list',
};

const RUNNING_STATUSES = new Set([
  'RUNNING',
  'STARTING',
  'deployed',
  'pending-install',
  'pending-upgrade',
  'pending-rollback',
]);

const ABNORMAL_STATUSES = new Set([
  'ABNORMAL',
  'PARTIAL_ABNORMAL',
  'failed',
  'unknown',
]);

const WARNING_STATUSES = new Set([
  'STARTING',
  'WAITING',
  'waiting',
  'pending-install',
  'pending-upgrade',
  'pending-rollback',
]);

function getStoredViewMode() {
  try {
    const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return saved === VIEW_MODE.LIST ? VIEW_MODE.LIST : VIEW_MODE.GRID;
  } catch (e) {
    return VIEW_MODE.GRID;
  }
}

function getStatusTone(status) {
  if (ABNORMAL_STATUSES.has(status)) return 'error';
  if (WARNING_STATUSES.has(status)) return 'warning';
  if (RUNNING_STATUSES.has(status)) return 'running';
  return 'stopped';
}

function extractAccessLinks(item, includeAll = false) {
  const links = [];
  const seen = new Set();
  (Array.isArray(item?.accesses) ? item.accesses : []).forEach(access => {
    const ports = Array.isArray(access?.access_info) ? access.access_info : [];
    // The existing app menu has one entry per service. The address row lists every endpoint.
    (includeAll ? ports : ports.slice(0, 1)).forEach(port => {
      const urls = Array.isArray(port?.access_urls) ? port.access_urls : [];
      (includeAll ? urls : urls.slice(0, 1)).forEach(rawUrl => {
        if (typeof rawUrl !== 'string' || !rawUrl.trim()) return;
        try {
          const url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `http://${rawUrl}`);
          if (includeAll && seen.has(url.href)) return;
          seen.add(url.href);
          links.push({ rawUrl, fullUrl: url.href, displayHost: url.host, serviceName: port.service_cname || url.host });
        } catch (e) {
          // A malformed address must not prevent the other endpoints from rendering.
        }
      });
    });
  });
  return links;
}

function formatMetrics(item) {
  const rawMem = item.used_mem || 0;
  const rawCpu = item.used_cpu || 0;
  const memValue = rawMem >= 1024 ? (rawMem / 1024).toFixed(1) : `${rawMem}`;
  const memUnit = rawMem >= 1024 ? 'GB' : 'MB';
  const cpuValue = rawCpu >= 1000 ? (rawCpu / 1000).toFixed(1) : `${rawCpu}`;
  const cpuUnit = rawCpu >= 1000 ? 'Core' : 'm';
  return {
    memValue,
    memUnit,
    cpuValue,
    cpuUnit,
    memoryText: `${memValue} ${memUnit}`,
    cpuText: `${cpuValue}${cpuUnit === 'm' ? '' : ' '}${cpuUnit}`,
  };
}

const AVATAR_TONE_COUNT = 6;

// 按应用名稳定地映射到一种头像色调
function getAvatarTone(name) {
  const str = `${name || ''}`;
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % AVATAR_TONE_COUNT;
}

@connect(({ user, loading, global, teamControl, enterprise }) => ({
  currentUser: user.currentUser,
  teamOverview: global.teamOverview,
  enterprise: global.enterprise,
  rainbondInfo: global.rainbondInfo,
  currentTeam: teamControl.currentTeam,
  currentRegionName: teamControl.currentRegionName,
  currentEnterprise: enterprise.currentEnterprise,
  loading,
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
}))
export default class TeamBasicInfo extends Component {
  constructor(props) {
    super(props);

    this.state = {
      page: 1,
      page_size: 12,
      query: '',
      sortValue: 1,
      viewMode: getStoredViewMode(),
      appListLoading: true,
      teamHotAppList: [],
      appListTotal: 0,
      language: cookie.get('language') === 'zh-CN',
      createComponentVisible: false,
      currentView: null,
      promptModal: false,
      operateApp: null,
      operateCode: '',
      toDelete: false,
      toDeleteResource: false,
      deleteResourceList: {},
    };
    this._isMounted = false;
    this.appListRequestId = 0;
  }

  componentDidMount() {
    this._isMounted = true;
    this.loadHotApp();

    if (!this.hasProcessedUrlParams) {
      const urlParams = new URLSearchParams(window.location.hash.split('?')[1]);
      const showAddModal = urlParams.get('showAddModal');
      const currentView = urlParams.get('currentView');

      if (showAddModal === 'true') {
        this.setState({
          createComponentVisible: true,
          currentView: currentView || null,
        });
        this.hasProcessedUrlParams = true;
      }
    }
  }

  componentWillUnmount() {
    this._isMounted = false;
    this.appListRequestId += 1;
  }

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
        sort: sortValue,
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
          this.setState({ page: 1 }, () => {
            this.loadHotApp();
          });
        } else {
          this.setState({ appListLoading: false });
        }
      },
    });
    const handleRequestSettled = () => {
      if (!requestHandled && this._isMounted && requestId === this.appListRequestId) {
        this.setState({ appListLoading: false });
      }
    };
    if (dispatchResult && typeof dispatchResult.then === 'function') {
      dispatchResult.then(handleRequestSettled, handleRequestSettled);
    }
  };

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

  handleSortChange = value => {
    this.setState(
      {
        appListLoading: true,
        sortValue: value,
        page: 1,
      },
      () => {
        this.loadHotApp();
      }
    );
  };

  handleViewModeChange = viewMode => {
    this.setState({ viewMode });
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
    } catch (e) {
      // ignore storage errors
    }
  };

  onJumpToWizard = () => {
    this.setState({ createComponentVisible: true });
  };

  handleCloseCreateComponent = () => {
    this.setState({ createComponentVisible: false });
  };

  jumpToMarket = () => {
    const { dispatch, enterprise, currentEnterprise, currentUser } = this.props;
    const eid =
      (enterprise && enterprise.enterprise_id) ||
      (currentEnterprise && currentEnterprise.enterprise_id) ||
      (currentUser && currentUser.enterprise_id) ||
      globalUtil.getCurrEnterpriseId() ||
      '';
    const teamName = globalUtil.getCurrTeamName();
    if (eid) {
      dispatch(
        routerRedux.push(
          teamName ? `/explore/${eid}/index?teamName=${teamName}` : `/explore/${eid}/index`
        )
      );
    }
  };

  jumpToAppOverview = (groupId, e) => {
    if (e) {
      this.stopAppActionEvent(e);
    }
    const { dispatch } = this.props;
    dispatch(
      routerRedux.push(
        `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${groupId}/overview`
      )
    );
  };

  stopAppActionEvent = e => {
    const event = e && (e.domEvent || e);
    if (event && event.stopPropagation) {
      event.stopPropagation();
    }
  };

  handleOpenAccessUrl = (url, e) => {
    this.stopAppActionEvent(e);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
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

  getAppNameInitial = name => {
    const appName = `${name || ''}`.trim();
    const [initial = '-'] = Array.from(appName);
    return initial.toUpperCase();
  };

  renderAccessLinksMenu = links => (
    <Menu className={styles.contextMenu} onClick={e => this.stopAppActionEvent(e)}>
      {links.map((link, idx) => (
        <Menu.Item key={`${link.rawUrl}-${idx}`}>
          <a
            href={link.fullUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={e => e.stopPropagation()}
            className={styles.accessDropdownLink}
          >
            <span className={styles.accessDropdownService}>{link.serviceName}</span>
            <span className={styles.accessDropdownHost}>{link.displayHost}</span>
          </a>
        </Menu.Item>
      ))}
    </Menu>
  );

  renderAppMenu = item => {
    const isRunning = item.status === 'RUNNING';
    const links = isRunning ? extractAccessLinks(item) : [];

    return (
      <Menu className={styles.contextMenu} onClick={e => this.stopAppActionEvent(e)}>
        <Menu.Item key="open" onClick={e => this.jumpToAppOverview(item.group_id, e)}>
          <span className={styles.menuItemInner}>
            <ModernIcon name="overview" size={14} />
            <span>{formatMessage({ id: 'teamOverview.openApp' })}</span>
          </span>
        </Menu.Item>
        {links.length === 1 && (
          <Menu.Item key="visit" onClick={e => this.handleOpenAccessUrl(links[0].fullUrl, e)}>
            <span className={styles.menuItemInner}>
              <ModernIcon name="external" size={14} />
              <span>{formatMessage({ id: 'teamOverview.visitService' })}</span>
            </span>
          </Menu.Item>
        )}
        {links.length > 1 && (
          <Menu.SubMenu
            key="visit-sub"
            title={
              <span className={styles.menuItemInner}>
                <ModernIcon name="external" size={14} />
                <span>{formatMessage({ id: 'teamOverview.visitService' })} ({links.length})</span>
              </span>
            }
          >
            {links.map((link, idx) => (
              <Menu.Item
                key={`visit-${idx}`}
                onClick={e => this.handleOpenAccessUrl(link.fullUrl, e)}
              >
                {link.serviceName}
              </Menu.Item>
            ))}
          </Menu.SubMenu>
        )}
        <Menu.Divider />
        <Menu.Item
          key={isRunning ? 'stop' : 'start'}
          onClick={e => this.handleAppRuntimeButtonClick(item, e)}
        >
          <span className={styles.menuItemInner}>
            <Icon type={isRunning ? 'pause-circle' : 'play-circle'} />
            <span>{formatMessage({ id: isRunning ? 'teamOverview.stopApp' : 'teamOverview.startApp' })}</span>
          </span>
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item
          key="delete"
          className={styles.menuItemDanger}
          onClick={e => this.handleDeleteAppClick(item, e)}
        >
          <span className={styles.menuItemInner}>
            <ModernIcon name="trash" size={14} />
            <span>{formatMessage({ id: 'teamOverview.deleteApp' })}</span>
          </span>
        </Menu.Item>
      </Menu>
    );
  };

  getStatusClass = status => {
    const tone = getStatusTone(status);
    if (tone === 'running') return styles.statusRunning;
    if (tone === 'error') return styles.statusError;
    if (tone === 'warning') return styles.statusWarning;
    return styles.statusStopped;
  };

  renderStatusPill = status => (
    <span className={`${styles.statusPill} ${this.getStatusClass(status)}`}>
      <span className={styles.statusDot} />
      <span>{globalUtil.appStatusText(status)}</span>
    </span>
  );

  renderAvatar = (name, small = false) => (
    <span
      className={`${styles.appAvatar} ${small ? styles.appAvatarSm : ''} ${
        styles[`avatarTone${getAvatarTone(name)}`]
      }`}
    >
      {this.getAppNameInitial(name)}
    </span>
  );

  renderMoreButton = (item, className) => (
    <Dropdown overlay={this.renderAppMenu(item)} trigger={['click']} placement="bottomRight">
      <button type="button" className={className} aria-label={formatMessage({ id: 'teamOverview.moreActions' })}>
        <ModernIcon name="more" size={16} />
      </button>
    </Dropdown>
  );

  renderOverview = () => {
    const { currentTeam, teamOverview } = this.props;
    if (!currentTeam?.team_id || !teamOverview?.team_id ||
        currentTeam.team_name !== globalUtil.getCurrTeamName() ||
        String(currentTeam.team_id) !== String(teamOverview.team_id)) return null;

    const { cpuValue, cpuUnit, memValue, memUnit } = formatMetrics({
      used_cpu: teamOverview.cpu_usage,
      used_mem: teamOverview.memory_usage,
    });
    const metrics = [
      ['apps', 'teamOverview.totalApps', teamOverview.team_app_num],
      ['box', 'teamOverview.totalComponents', teamOverview.team_service_num],
      ['cpu', 'teamOverview.cpuUsage', teamOverview.cpu_usage == null ? null : cpuValue, cpuUnit],
      ['resources', 'teamOverview.memoryUsage', teamOverview.memory_usage == null ? null : memValue, memUnit],
    ];
    return (
      <div className={styles.overview}>
        {metrics.map(([icon, id, value, unit]) => (
          <div className={styles.summaryCard} key={id}>
            <span className={styles.summaryIcon}><ModernIcon name={icon} size={18} /></span>
            <div>
              <div className={styles.summaryLabel}>{formatMessage({ id })}</div>
              <strong>{value ?? '—'}</strong> {value != null && <small>{unit}</small>}
            </div>
          </div>
        ))}
      </div>
    );
  };

  renderAccessRow = (item, compact = false) => {
    if (!compact && getStatusTone(item.status) === 'error') {
      return (
        <button type="button" className={styles.errorNotice} onClick={e => this.jumpToAppOverview(item.group_id, e)}>
          <Icon type="exclamation-circle" /> {formatMessage({ id: 'teamOverview.componentError' })}
        </button>
      );
    }
    if (!compact && item.status === 'CLOSED') {
      return (
        <div className={styles.accessRow} onClick={this.stopAppActionEvent}>
          {formatMessage({ id: 'teamOverview.closedApp' })}
          <button type="button" onClick={e => this.handleAppRuntimeButtonClick(item, e)}>
            {formatMessage({ id: 'appOverview.btn.start' })}
          </button>
        </div>
      );
    }
    const links = extractAccessLinks(item, true);
    if (!links.length || item.status === 'CLOSED') {
      return <div className={styles.accessRow} onClick={this.stopAppActionEvent}>
        {compact ? '—' : formatMessage({ id: 'teamOverview.noPublicAccess' })}
      </div>;
    }
    const [first, ...others] = links;
    return (
      <div className={styles.accessRow} onClick={this.stopAppActionEvent}>
        <a href={first.fullUrl} target="_blank" rel="noopener noreferrer" title={first.fullUrl}>
          <ModernIcon name="globe" size={14} />
          <span>{first.displayHost}</span>
          <ModernIcon name="external" size={12} />
        </a>
        {others.length > 0 && (
          <Dropdown overlay={this.renderAccessLinksMenu(others)} trigger={['click']} placement="bottomRight">
            <button type="button" aria-label={formatMessage({ id: 'teamOverview.moreAddresses' })}>+{others.length}</button>
          </Dropdown>
        )}
      </div>
    );
  };

  renderSkeleton = () => {
    const { viewMode } = this.state;
    if (viewMode === VIEW_MODE.LIST) {
      return (
        <div className={styles.listTable}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={`skeleton-row-${idx}`} className={styles.skeletonRow}>
              <div className={styles.skeletonSquircleSm} />
              <div className={styles.skeletonBar} style={{ width: '24%' }} />
              <div className={styles.skeletonBar} style={{ width: '10%', marginLeft: 'auto' }} />
              <div className={styles.skeletonBar} style={{ width: '12%' }} />
              <div className={styles.skeletonBar} style={{ width: '12%' }} />
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className={styles.cardGrid}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={`skeleton-card-${idx}`} className={styles.skeletonCard}>
            <div className={styles.skeletonCover} />
            <div className={styles.cardBody}>
              <div className={styles.skeletonSquircle} />
              <div className={styles.skeletonBar} style={{ width: '55%' }} />
              <div className={styles.skeletonBarSm} style={{ width: '72%' }} />
              <div className={styles.skeletonBar} />
            </div>
          </div>
        ))}
      </div>
    );
  };

  renderEmptyState = hasSearch => {
    const isAppCreate = newRole.queryPermissionsInfo(
      this.props.currentTeamPermissionsInfo?.team,
      'team_app_create'
    )?.isAccess;

    if (hasSearch) {
      return (
        <div className={styles.emptyState}>
          <div className={styles.emptyTitle}>{formatMessage({ id: 'teamOverview.emptySearch' })}</div>
          <Button onClick={() => this.onSearch('')}>{formatMessage({ id: 'teamOverview.clearSearch' })}</Button>
        </div>
      );
    }

    return (
      <div className={styles.emptyState}>
        <div className={styles.emptyMark} aria-hidden="true">
          <i /><i /><i />
        </div>
        <div className={styles.emptyTitle}>
          {formatMessage({ id: 'teamOverview.noAppTip', defaultMessage: '暂无应用' })}
        </div>
        <div className={styles.emptyDesc}>{formatMessage({ id: 'teamOverview.emptyDesc' })}</div>
        <div className={styles.emptyActions}>
          {isAppCreate && (
            <Button type="primary" className={styles.createBtn} onClick={this.onJumpToWizard}>
              <span className={styles.btnInner}>
                <ModernIcon name="plus" size={14} />
                <span>{formatMessage({ id: 'versionUpdata_6_1.createApp', defaultMessage: '新建应用' })}</span>
              </span>
            </Button>
          )}
          <Button className={styles.secondaryBtn} onClick={this.jumpToMarket}>
            {formatMessage({ id: 'teamOverview.browseMarket' })}
          </Button>
        </div>
      </div>
    );
  };

  renderGridView = list => (
    <div className={styles.cardGrid}>
      {list.map(item => {
        const { cpuText, memoryText } = formatMetrics(item);
        const updatedTimeText = item.update_time ? moment(item.update_time).fromNow() : '—';

        return (
          <Dropdown
            key={item.group_id}
            overlay={this.renderAppMenu(item)}
            trigger={['contextMenu']}
          >
            <div
              data-testid="rbd-app-card"
              data-name={item.group_name}
              className={`${styles.appCard} ${styles[`avatarTone${getAvatarTone(item.group_name)}`]}`}
              data-tone={getStatusTone(item.status)}
              data-closed={item.status === 'CLOSED'}
              onClick={() => this.jumpToAppOverview(item.group_id)}
            >
              <div className={styles.cardCover} />
              <div className={styles.cardStatus}>{this.renderStatusPill(item.status)}</div>
              <div className={styles.cardBody}>
                {this.renderAvatar(item.group_name)}
                <div className={styles.cardTitle}>
                  <button type="button" className={styles.appName} title={item.group_name}
                    onClick={e => this.jumpToAppOverview(item.group_id, e)}>{item.group_name}</button>
                  <div onClick={this.stopAppActionEvent}>{this.renderMoreButton(item, styles.moreBtn)}</div>
                </div>
                <div className={styles.appMeta}>
                  {formatMessage({ id: 'teamOverview.componentsCount' }, { number: item.services_num || 0 })}
                  {' · '}
                  {formatMessage({ id: 'teamOverview.updatedAt' }, { time: updatedTimeText })}
                </div>
                {this.renderAccessRow(item)}
                <div className={styles.metricsPanel}>
                  <span>CPU <strong>{item.status === 'CLOSED' ? '—' : cpuText}</strong></span>
                  <span>{formatMessage({ id: 'teamOverview.memory' })} <strong>{item.status === 'CLOSED' ? '—' : memoryText}</strong></span>
                </div>
              </div>
            </div>
          </Dropdown>
        );
      })}
    </div>
  );

  renderListView = list => (
    <div className={styles.listTable}>
      <div className={styles.listHeader}>
        <span>{formatMessage({ id: 'teamOverview.appsTitle', defaultMessage: '应用' })}</span>
        <span>{formatMessage({ id: 'teamOverview.status', defaultMessage: '状态' })}</span>
        <span>{formatMessage({ id: 'teamOverview.accessAddress' })}</span>
        <span>CPU</span>
        <span>{formatMessage({ id: 'teamOverview.memory', defaultMessage: '内存' })}</span>
        <span>{formatMessage({ id: 'teamOverview.update', defaultMessage: '更新' })}</span>
        <span className={styles.listHeaderActions}>
          {formatMessage({ id: 'teamOverview.actions', defaultMessage: '操作' })}
        </span>
      </div>
      <div className={styles.listBody}>
        {list.map(item => {
          const { cpuText, memoryText } = formatMetrics(item);
          const updatedTimeText = item.update_time ? moment(item.update_time).fromNow() : '—';
          const isRunning = item.status === 'RUNNING';

          return (
            <Dropdown
              key={item.group_id}
              overlay={this.renderAppMenu(item)}
              trigger={['contextMenu']}
            >
              <div
                data-testid="rbd-app-card"
                data-name={item.group_name}
                className={styles.listRow}
                data-tone={getStatusTone(item.status)}
                data-closed={item.status === 'CLOSED'}
                onClick={() => this.jumpToAppOverview(item.group_id)}
              >
                <div className={styles.listCellName}>
                  {this.renderAvatar(item.group_name, true)}
                  <div className={styles.listNameBlock}>
                    <Tooltip placement="topLeft" title={item.group_name}>
                      <span className={styles.listAppName}>{item.group_name}</span>
                    </Tooltip>
                    <span className={styles.listAppMeta}>
                      {formatMessage(
                        { id: 'teamOverview.componentsCount', defaultMessage: '{number} 个组件' },
                        { number: item.services_num || 0 }
                      )}
                    </span>
                  </div>
                </div>
                <div className={styles.listCellStatus}>{this.renderStatusPill(item.status)}</div>
                {this.renderAccessRow(item, true)}
                <div className={styles.listCellMetric}>{item.status === 'CLOSED' ? '—' : cpuText}</div>
                <div className={styles.listCellMetric}>{item.status === 'CLOSED' ? '—' : memoryText}</div>
                <div className={styles.listCellMuted}>{updatedTimeText}</div>
                <div className={styles.listCellActions} onClick={e => e.stopPropagation()}>
                  <Tooltip title={formatMessage({ id: isRunning ? 'appOverview.btn.stop' : 'appOverview.btn.start' })}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={e => this.handleAppRuntimeButtonClick(item, e)}
                    >
                      <Icon type={isRunning ? 'pause-circle' : 'play-circle'} />
                    </button>
                  </Tooltip>
                  {this.renderMoreButton(item, styles.iconBtn)}
                </div>
              </div>
            </Dropdown>
          );
        })}
      </div>
    </div>
  );

  render() {
    const {
      teamHotAppList,
      page,
      page_size,
      query,
      appListLoading,
      appListTotal,
      viewMode,
      sortValue,
      promptModal,
      operateApp,
      operateCode,
      toDelete,
      toDeleteResource,
      deleteResourceList,
    } = this.state;
    const { loading } = this.props;
    const loadingEffects = (loading && loading.effects) || {};
    const codeObj = {
      start: formatMessage({ id: 'appOverview.btn.start' }),
      stop: formatMessage({ id: 'appOverview.btn.stop' }),
    };
    const buildShapeLoading = loadingEffects['global/buildShape'];
    const deleteLoading = loadingEffects['application/deleteGroupAllResource'];
    const isAppCreate = newRole.queryPermissionsInfo(
      this.props.currentTeamPermissionsInfo?.team,
      'team_app_create'
    )?.isAccess;
    const overviewPermissions = newRole.queryPermissionsInfo(
      this.props.currentTeamPermissionsInfo?.team,
      'team_overview'
    ) || {};
    const { isAppList } = overviewPermissions;

    return (
      <div className={styles.appWorkspace}>
        {/* 顶部标题 + 统一软填充材质工具栏 */}
        <div className={styles.headerRow}>
          <div className={styles.titleBlock}>
            <div className={styles.titleLine}>
              <h1 className={styles.pageTitle}>
                {formatMessage({ id: 'teamOverview.appsTitle', defaultMessage: '应用' })}
              </h1>
              {!appListLoading && (
                <span className={styles.countTag}>{appListTotal}</span>
              )}
            </div>
            <div className={styles.pageDesc}>
              {formatMessage({
                id: 'teamOverview.appListDesc',
                defaultMessage: '集中管理团队内的应用，快速查看运行状态与资源占用',
              })}
            </div>
          </div>

          <div className={styles.controlsRow}>
            <Input
              data-testid="rbd-app-search"
              className={styles.searchInput}
              prefix={<ModernIcon name="search" size={14} className={styles.searchPrefixIcon} />}
              placeholder={formatMessage({ id: 'teamOverview.searchTips' })}
              value={query}
              allowClear
              onChange={this.handleSearchChange}
              onPressEnter={e => this.onSearch(e.target.value)}
            />

            <Select
              className={styles.sortSelect}
              style={{ width: this.state.language ? 132 : 162 }}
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

            <div className={styles.viewSwitcher} role="group" aria-label={formatMessage({ id: 'teamOverview.viewMode' })}>
              <Tooltip title={formatMessage({ id: 'teamOverview.gridView' })}>
                <button
                  type="button"
                  className={`${styles.viewBtn} ${viewMode === VIEW_MODE.GRID ? styles.viewBtnActive : ''}`}
                  onClick={() => this.handleViewModeChange(VIEW_MODE.GRID)}
                  aria-label={formatMessage({ id: 'teamOverview.gridView' })}
                >
                  <ModernIcon name="apps" size={15} />
                </button>
              </Tooltip>
              <Tooltip title={formatMessage({ id: 'teamOverview.listView' })}>
                <button
                  type="button"
                  className={`${styles.viewBtn} ${viewMode === VIEW_MODE.LIST ? styles.viewBtnActive : ''}`}
                  onClick={() => this.handleViewModeChange(VIEW_MODE.LIST)}
                  aria-label={formatMessage({ id: 'teamOverview.listView' })}
                >
                  <ModernIcon name="list" size={15} />
                </button>
              </Tooltip>
            </div>

            {isAppCreate && (
              <Button
                type="primary"
                data-testid="rbd-app-create-btn"
                className={styles.createBtn}
                onClick={this.onJumpToWizard}
              >
                <span className={styles.btnInner}>
                  <ModernIcon name="plus" size={15} />
                  <span>
                    {formatMessage({ id: 'versionUpdata_6_1.createApp', defaultMessage: '新建应用' })}
                  </span>
                </span>
              </Button>
            )}
          </div>
        </div>

        {isAppList && overviewPermissions.isAccess && this.renderOverview()}
        {appListLoading ? (
          this.renderSkeleton()
        ) : (
          isAppList && (
            <div className={styles.listContent}>
              {teamHotAppList.length > 0
                ? viewMode === VIEW_MODE.LIST
                  ? this.renderListView(teamHotAppList)
                  : this.renderGridView(teamHotAppList)
                : this.renderEmptyState(Boolean(query))}

              {appListTotal > page_size && (
                <div className={styles.paginationContainer}>
                  <Pagination
                    current={page}
                    pageSize={page_size}
                    total={appListTotal}
                    onChange={this.handleChangePage}
                    showQuickJumper
                    showTotal={total => formatMessage({ id: 'teamOverview.totalItems' }, { total })}
                  />
                </div>
              )}
            </div>
          )
        )}

        {/* 创建组件弹窗 */}
        {this.state.createComponentVisible && (
          <CreateComponentModal
            visible={this.state.createComponentVisible}
            onCancel={this.handleCloseCreateComponent}
            dispatch={this.props.dispatch}
            currentEnterprise={this.props.currentEnterprise}
            rainbondInfo={this.props.rainbondInfo}
            currentUser={this.props.currentUser}
            currentView={this.state.currentView}
          />
        )}

        {/* 启停确认弹窗 */}
        {promptModal && (
          <Modal
            title={formatMessage({ id: 'confirmModal.friendly_reminder.title' })}
            confirmLoading={buildShapeLoading}
            visible={promptModal}
            onOk={this.handlePromptModalOpen}
            onCancel={this.handlePromptModalClose}
          >
            <p>
              {formatMessage(
                { id: 'confirmModal.friendly_reminder.pages.desc' },
                { codeObj: codeObj[operateCode] }
              )}
            </p>
          </Modal>
        )}

        {/* 删除应用弹窗 */}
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
      </div>
    );
  }
}
