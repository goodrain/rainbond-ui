import {
  Badge,
  Button,
  Card,
  Dropdown,
  Empty,
  Icon,
  Menu,
  Modal,
  notification,
  Table,
  Tag,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import cookie from '@/utils/cookie';
import handleAPIError from '@/utils/error';
import { formatMessage } from '@/utils/intl';
import AddVolumes from '../../components/AddOrEditVolume';
import AddRelationMnt from '../../components/AddRelationMnt';
import AddStorage from '../../components/AddStorage';
import RelationConfigMnt from '../../components/AddStorage/relationMnt';
import ConfirmModal from '../../components/ConfirmModal';
import confirmStyles from '../../components/ConfirmModal/index.less';
import DirectoryPersistence from '../../components/DirectoryPersistence';
import RelyComponentModal from '../../components/RelyComponentModal';
import ScrollerX from '../../components/ScrollerX';
import { addMnt, getMnt, getVolumes } from '../../services/app';
import globalUtil from '../../utils/global';
import { getVolumeTypeShowName } from '../../utils/utils';

const {
  getVolumeSubmitNoticeKey,
  shouldShowRestartTipsAfterVolumeSubmit
} = require('./mntNoticeHelpers');
const {
  isCapacityExpansion,
  isExpansionInProgress,
  minimumExpansionCapacity,
  numericCapacity
} = require('../../utils/volumeExpansion');
const {
  buildUnifiedVolumeMountRows,
  countUnifiedVolumeMountCategories,
  filterUnifiedVolumeMountRows
} = require('./volumeMountHelpers');

const FILTER_BAR_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: 3,
  marginBottom: 14,
  borderRadius: 7,
  background: '#f5f7fa'
};

const FILTER_BUTTON_STYLE = {
  height: 26,
  padding: '0 10px',
  border: 0,
  borderRadius: 5,
  fontSize: 12,
  cursor: 'pointer',
  transition: 'all 0.14s ease'
};

const MONO_PATH_STYLE = {
  fontFamily: 'SFMono-Regular, Consolas, Liberation Mono, Menlo, monospace',
  fontSize: 13,
  color: '#111827',
  wordBreak: 'break-all'
};

const SUB_META_STYLE = {
  fontSize: 12,
  color: '#6b7280',
  marginTop: 2
};

@connect(
  ({ appControl }) => ({
    storageVolumes: appControl.volumes,
    appBaseInfo: appControl.baseInfo,
    appDetail: appControl.appDetail
  }),
  null,
  null,
  { withRef: true }
)
export default class UnifiedVolumeMounts extends PureComponent {
  constructor(props) {
    super(props);
    this.unmounted = false;
    this.volumeRequestGeneration = 0;
    this.volumeRequestKey = this.getVolumeRequestKey();
    this.state = {
      filter: 'all',
      volumeOpts: [],
      configVolumes: [],
      sharedStorageMounts: [],
      sharedConfigMounts: [],
      showStorageModal: null,
      editingStorage: null,
      showConfigModal: null,
      editingConfig: null,
      showSharedStorageModal: false,
      showSharedConfigModal: false,
      toDeleteStorage: null,
      toDeleteConfig: null,
      toDeleteConfigBlocked: null,
      configDeleteBlockers: [],
      showConfigDeleteBlockerModal: false,
      toDeleteMount: null,
      relyComponentModal: false,
      relyComponentList: [],
      showFileBrowser: false,
      fileBrowserTarget: null,
      language: cookie.get('language') === 'zh-CN'
    };
  }

  componentDidMount() {
    this.fetchBaseInfo();
    this.refreshAll();
  }

  componentDidUpdate() {
    const requestKey = this.getVolumeRequestKey();
    if (requestKey !== this.volumeRequestKey) {
      this.volumeRequestKey = requestKey;
      this.volumeRequestGeneration += 1;
      this.clearVolumeExpansionPolling();
      this.refreshAll();
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
    this.volumeRequestGeneration += 1;
    this.clearVolumeExpansionPolling();
  }

  getVolumeRequestKey = () =>
    JSON.stringify([
      globalUtil.getCurrTeamName(),
      globalUtil.getCurrRegionName(),
      this.props.appAlias,
      this.props.method
    ]);

  refreshAll = () => {
    const { canStorage, canEnv } = this.props;
    if (canStorage) {
      this.fetchVolumeOpts();
      this.fetchStorageVolumes();
      this.loadSharedStorageMounts();
    }
    if (canEnv) {
      this.fetchConfigVolumes();
      this.loadSharedConfigMounts();
    }
  };

  clearVolumeExpansionPolling = () => {
    if (this.volumeExpansionTimer) {
      clearTimeout(this.volumeExpansionTimer);
      this.volumeExpansionTimer = null;
    }
  };

  scheduleVolumeExpansionPolling = (volumes, shouldApply) => {
    if (this.unmounted || !shouldApply()) {
      return;
    }
    this.clearVolumeExpansionPolling();
    if ((volumes || []).some(volume => isExpansionInProgress(volume.expansion_status))) {
      this.volumeExpansionTimer = setTimeout(() => {
        this.volumeExpansionTimer = null;
        if (shouldApply()) {
          this.fetchStorageVolumes();
        }
      }, 5000);
    }
  };

  fetchBaseInfo = () => {
    const { dispatch, appAlias } = this.props;
    dispatch({
      type: 'appControl/fetchBaseInfo',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias
      },
      handleError: err => handleAPIError(err)
    });
  };

  fetchVolumeOpts = () => {
    const { dispatch, appAlias } = this.props;
    dispatch({
      type: 'appControl/fetchVolumeOpts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias
      },
      callback: data => {
        if (!this.unmounted && data) {
          this.setState({ volumeOpts: data.list || [] });
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  fetchStorageVolumes = () => {
    if (this.unmounted) return;
    this.clearVolumeExpansionPolling();
    const { dispatch, appAlias } = this.props;
    const requestKey = this.getVolumeRequestKey();
    this.volumeRequestKey = requestKey;
    this.volumeRequestGeneration += 1;
    const generation = this.volumeRequestGeneration;
    const shouldApply = () =>
      !this.unmounted &&
      generation === this.volumeRequestGeneration &&
      requestKey === this.getVolumeRequestKey();

    dispatch({
      type: 'appControl/fetchVolumes',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        is_config: false
      },
      shouldApply,
      callback: response => {
        if (shouldApply()) {
          this.scheduleVolumeExpansionPolling(response && response.list, shouldApply);
        }
      },
      handleError: err => {
        if (shouldApply()) {
          this.clearVolumeExpansionPolling();
          handleAPIError(err);
        }
      }
    });
  };

  fetchConfigVolumes = () => {
    getVolumes({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appAlias,
      is_config: true
    })
      .then(res => {
        if (!this.unmounted && res) {
          this.setState({ configVolumes: res.list || [] });
        }
      })
      .catch(err => {
        if (!this.unmounted) handleAPIError(err);
      });
  };

  loadSharedStorageMounts = () => {
    getMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appAlias,
      page: 1,
      page_size: 100,
      volume_type: ['share-file', 'memoryfs', 'local'],
      type: 'mnt'
    })
      .then(data => {
        if (!this.unmounted && data) {
          this.setState({ sharedStorageMounts: data.list || [] });
        }
      })
      .catch(err => {
        if (!this.unmounted) handleAPIError(err);
      });
  };

  loadSharedConfigMounts = () => {
    getMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appAlias,
      page: 1,
      page_size: 100,
      volume_type: ['config-file']
    })
      .then(data => {
        if (!this.unmounted && data) {
          this.setState({ sharedConfigMounts: data.list || [] });
        }
      })
      .catch(err => {
        if (!this.unmounted) handleAPIError(err);
      });
  };

  getVolumeTypeShowName = volumeType => {
    const { volumeOpts, language } = this.state;
    return getVolumeTypeShowName(volumeOpts, volumeType, language);
  };

  isComponentOperational = () => {
    const { status } = this.props;
    if (!status?.status) return false;
    const disabledStatuses = [
      'undeploy',
      'closed',
      'abnormal',
      'stopping',
      'starting',
      'restoring',
      'deploying',
      'upgrade'
    ];
    return !disabledStatuses.includes(status.status);
  };

  getDisabledTooltip = () => {
    const { status } = this.props;
    if (!status?.status) {
      return formatMessage({ id: 'componentOverview.body.mnt.component_status_unknown' });
    }
    const statusMap = {
      undeploy: 'componentOverview.body.mnt.component_not_deployed',
      closed: 'componentOverview.body.mnt.component_closed',
      abnormal: 'componentOverview.body.mnt.component_abnormal',
      stopping: 'componentOverview.body.mnt.component_stopping',
      starting: 'componentOverview.body.mnt.component_starting',
      restoring: 'componentOverview.body.mnt.component_restoring',
      deploying: 'componentOverview.body.mnt.component_deploying',
      upgrade: 'componentOverview.body.mnt.component_upgrading'
    };
    return formatMessage({
      id: statusMap[status.status] || 'componentOverview.body.mnt.component_not_running'
    });
  };

  // --- Storage volume handlers ---
  openAddStorage = () => this.setState({ showStorageModal: { new: true }, editingStorage: null });
  openEditStorage = data => this.setState({ showStorageModal: data, editingStorage: data });
  closeStorageModal = () => this.setState({ showStorageModal: null, editingStorage: null });

  handleSubmitStorage = vals => {
    const { editingStorage } = this.state;
    if (editingStorage && isCapacityExpansion(editingStorage, vals.volume_capacity)) {
      const currentCapacity = minimumExpansionCapacity(editingStorage);
      Modal.confirm({
        title: formatMessage({ id: 'componentOverview.body.mnt.expansion_confirm_title' }),
        content: formatMessage(
          { id: 'componentOverview.body.mnt.expansion_confirm_content' },
          { current: currentCapacity, target: Number(vals.volume_capacity) }
        ),
        okText: formatMessage({ id: 'componentOverview.body.mnt.expansion_confirm_ok' }),
        cancelText: formatMessage({ id: 'componentOverview.body.AddVolumes.cancel' }),
        onOk: () => this.submitStorageVolume(vals)
      });
      return;
    }
    this.submitStorageVolume(vals);
  };

  submitStorageVolume = vals => {
    this.fetchBaseInfo();
    const { editingStorage } = this.state;
    const { dispatch, appAlias, onshowRestartTips, appBaseInfo } = this.props;
    const shouldShowRestartTips = shouldShowRestartTipsAfterVolumeSubmit({
      method: this.props.method,
      status: this.props.status,
      editing: !!editingStorage
    });
    const submitNoticeKey = getVolumeSubmitNoticeKey({
      method: this.props.method,
      status: this.props.status,
      editing: !!editingStorage
    });

    const onSuccess = () => {
      this.fetchStorageVolumes();
      this.closeStorageModal();
      if (onshowRestartTips) onshowRestartTips(shouldShowRestartTips);
      if (submitNoticeKey !== 'notification.success.succeeded') {
        notification.success({ message: formatMessage({ id: submitNoticeKey }) });
        return;
      }
      if (appBaseInfo?.extend_method && globalUtil.isStateComponent(appBaseInfo.extend_method)) {
        notification.warning({
          message: (
            <div>
              {formatMessage({ id: 'notification.warn.state' })}
              <br />
              {formatMessage({ id: 'notification.warn.restart' })}
            </div>
          )
        });
      } else {
        notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
      }
    };

    if (editingStorage) {
      dispatch({
        type: 'appControl/editorVolume',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: appAlias,
          new_volume_path: vals.volume_path,
          new_file_content: vals.file_content,
          volume_capacity: vals.volume_capacity,
          ID: editingStorage.ID
        },
        callback: onSuccess,
        handleError: err => handleAPIError(err)
      });
    } else {
      dispatch({
        type: 'appControl/addVolume',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: appAlias,
          ...vals
        },
        callback: onSuccess,
        handleError: err => handleAPIError(err)
      });
    }
  };

  confirmDeleteStorage = () => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { toDeleteStorage } = this.state;
    if (!toDeleteStorage) return;
    dispatch({
      type: 'appControl/deleteVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        volume_id: toDeleteStorage.ID
      },
      callback: () => {
        this.setState({ toDeleteStorage: null });
        this.fetchStorageVolumes();
        notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  // --- Config file handlers ---
  openAddConfig = () => this.setState({ showConfigModal: { new: true }, editingConfig: null });
  openEditConfig = data => this.setState({ showConfigModal: data, editingConfig: data });
  closeConfigModal = () => this.setState({ showConfigModal: null, editingConfig: null });

  handleSubmitConfig = vals => {
    const { editingConfig } = this.state;
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    if (editingConfig) {
      dispatch({
        type: 'appControl/editorVolume',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: appAlias,
          new_volume_path: vals.volume_path,
          new_file_content: vals.file_content,
          volume_capacity: vals.volume_capacity,
          mode: vals.mode,
          ID: editingConfig.ID
        },
        callback: res => {
          if (res && res.status_code === 200) {
            this.fetchConfigVolumes();
            this.closeConfigModal();
            notification.success({ message: formatMessage({ id: 'notification.success.edit' }) });
            if (onshowRestartTips) onshowRestartTips(true);
          }
        },
        handleError: err => handleAPIError(err)
      });
    } else {
      dispatch({
        type: 'appControl/addVolume',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: appAlias,
          ...vals
        },
        callback: res => {
          if (res && res.status_code === 200) {
            this.fetchConfigVolumes();
            this.closeConfigModal();
            notification.success({ message: formatMessage({ id: 'notification.success.add' }) });
            if (onshowRestartTips) onshowRestartTips(true);
          }
        },
        handleError: err => handleAPIError(err)
      });
    }
  };

  requestDeleteConfig = data => {
    this.props.dispatch({
      type: 'appControl/deleteVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appAlias,
        volume_id: data.ID,
        force: 0
      },
      callback: res => {
        if (res && res.status_code === 202) {
          if (res.list?.length > 0) {
            this.setState({
              showConfigDeleteBlockerModal: true,
              toDeleteConfigBlocked: data,
              configDeleteBlockers: res.list
            });
          } else {
            this.setState({ toDeleteConfig: data });
          }
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  confirmDeleteConfig = (force = false) => {
    const target = force ? this.state.toDeleteConfigBlocked : this.state.toDeleteConfig;
    if (!target) return;
    const payload = {
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appAlias,
      volume_id: target.ID
    };
    if (force) {
      payload.force = 1;
    }
    this.props.dispatch({
      type: 'appControl/deleteVolume',
      payload,
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            toDeleteConfig: null,
            toDeleteConfigBlocked: null,
            showConfigDeleteBlockerModal: false,
            configDeleteBlockers: []
          });
          notification.success({ message: formatMessage({ id: 'notification.success.delete' }) });
          this.fetchConfigVolumes();
          if (this.props.onshowRestartTips) this.props.onshowRestartTips(true);
        }
      },
      handleError: err => {
        this.setState({ showConfigDeleteBlockerModal: false });
        handleAPIError(err);
      }
    });
  };

  // --- Shared mount handlers ---
  handleSubmitSharedMount = (mnts, isConfig) => {
    const { appAlias, onshowRestartTips } = this.props;
    addMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      body: mnts
    })
      .then(data => {
        if (data) {
          if (isConfig) {
            this.setState({ showSharedConfigModal: false });
            this.loadSharedConfigMounts();
          } else {
            this.setState({ showSharedStorageModal: false });
            this.loadSharedStorageMounts();
          }
          notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
          if (onshowRestartTips) onshowRestartTips(true);
        }
      })
      .catch(err => handleAPIError(err));
  };

  confirmDeleteMount = () => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { toDeleteMount } = this.state;
    if (!toDeleteMount) return;
    const isConfig = toDeleteMount.kind === 'shared_config';
    dispatch({
      type: 'appControl/deleteMnt',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        dep_vol_id: toDeleteMount.raw.dep_vol_id
      },
      callback: () => {
        this.setState({ toDeleteMount: null });
        if (isConfig) {
          this.loadSharedConfigMounts();
        } else {
          this.loadSharedStorageMounts();
        }
        notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  openFileBrowser = data => {
    this.setState({
      showFileBrowser: true,
      fileBrowserTarget: data
    });
  };

  closeFileBrowser = () => {
    this.setState({
      showFileBrowser: false,
      fileBrowserTarget: null
    });
  };

  navigateToComponent = serviceAlias => {
    const { dispatch } = this.props;
    dispatch(
      routerRedux.push(
        `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${serviceAlias}&tab=environmentConfiguration`
      )
    );
  };

  renderExpansionStatus = data => {
    const status = data.expansion_status;
    if (!status || status === 'ready' || status === 'unbound') {
      return null;
    }
    const colorByStatus = {
      pending: 'orange',
      resizing: 'blue',
      filesystem_resize_pending: 'orange',
      failed: 'red'
    };
    const tag = (
      <Tag color={colorByStatus[status]} style={{ marginLeft: 6 }}>
        {formatMessage({ id: `componentOverview.body.mnt.expansion_status.${status}` })}
      </Tag>
    );
    return data.expansion_message ? <Tooltip title={data.expansion_message}>{tag}</Tooltip> : tag;
  };

  renderStorageCapacity = data => {
    const configuredCapacity = numericCapacity(data.volume_capacity);
    const requestedCapacity = numericCapacity(data.requested_capacity);
    const actualCapacity = numericCapacity(data.actual_capacity);
    const targetCapacity = Math.max(configuredCapacity, requestedCapacity);
    let capacity;
    if (!configuredCapacity && !requestedCapacity && !actualCapacity) {
      capacity = formatMessage({ id: 'componentOverview.body.mnt.unlimited' });
    } else if (actualCapacity && targetCapacity > actualCapacity) {
      capacity = formatMessage(
        { id: 'componentOverview.body.mnt.expansion_capacity_progress' },
        { actual: actualCapacity, target: targetCapacity }
      );
    } else {
      capacity = `${actualCapacity || targetCapacity}GB`;
    }
    return (
      <span>
        {capacity}
        {this.renderExpansionStatus(data)}
      </span>
    );
  };

  renderRowNameAndType = row => {
    const { raw, kind, name, volumeType } = row;
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const appID = globalUtil.getAppID();

    if (kind === 'storage') {
      return (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 500, color: '#1f2937' }}>{name}</span>
            <Tag color="green" style={{ marginRight: 0 }}>
              {formatMessage({ id: 'componentOverview.body.mount.tag.storage' })}
            </Tag>
          </div>
          <div style={SUB_META_STYLE}>
            {this.getVolumeTypeShowName(volumeType)}
            {raw.dep_services?.length > 0 && (
              <a
                style={{ marginLeft: 8 }}
                onClick={() =>
                  this.setState({
                    relyComponentModal: true,
                    relyComponentList: raw.dep_services
                  })
                }
              >
                {formatMessage(
                  { id: 'componentOverview.body.mount.sharedByCount' },
                  { count: raw.dep_services.length }
                )}
              </a>
            )}
          </div>
        </div>
      );
    }

    if (kind === 'config') {
      return (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 500, color: '#1f2937' }}>{name}</span>
            <Tag color="blue" style={{ marginRight: 0 }}>
              {formatMessage({ id: 'componentOverview.body.mount.tag.config' })}
            </Tag>
          </div>
          {raw.mode ? (
            <div style={SUB_META_STYLE}>
              {formatMessage({ id: 'componentOverview.body.tab.env.setting.mode' })}: {raw.mode}
            </div>
          ) : null}
        </div>
      );
    }

    const isSharedConfig = kind === 'shared_config';
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 500, color: '#1f2937' }}>{name}</span>
          <Tag color={isSharedConfig ? 'purple' : 'orange'} style={{ marginRight: 0 }}>
            {formatMessage({
              id: isSharedConfig
                ? 'componentOverview.body.mount.tag.sharedConfig'
                : 'componentOverview.body.mount.tag.sharedStorage'
            })}
          </Tag>
        </div>
        <div style={SUB_META_STYLE}>
          {formatMessage({ id: 'componentOverview.body.mount.fromComponent' })}{' '}
          <Link
            to={`/team/${teamName}/region/${regionName}/apps/${appID}/overview?type=components&componentID=${raw.dep_app_alias}&tab=environmentConfiguration`}
          >
            {raw.dep_app_name}
          </Link>
          {raw.dep_app_group ? (
            <>
              {' · '}
              <Link to={`/team/${teamName}/region/${regionName}/apps/${raw.dep_group_id}/overview`}>
                {raw.dep_app_group}
              </Link>
            </>
          ) : null}
        </div>
      </div>
    );
  };

  renderRowStatus = row => {
    const { raw, kind } = row;
    if (kind === 'storage') {
      const bound = raw.status !== 'not_bound';
      return (
        <div>
          <div>{this.renderStorageCapacity(raw)}</div>
          <div style={SUB_META_STYLE}>
            <Badge
              status={bound ? 'success' : 'warning'}
              text={formatMessage({
                id: bound
                  ? 'componentOverview.body.mnt.mounted'
                  : 'componentOverview.body.mnt.unbound'
              })}
            />
          </div>
        </div>
      );
    }

    if (kind === 'config') {
      return (
        <span style={{ color: '#6b7280', fontSize: 12 }}>
          {formatMessage({ id: 'componentOverview.body.mount.configFileHint' })}
        </span>
      );
    }

    return (
      <Tooltip title={raw.dep_vol_path}>
        <span style={{ ...MONO_PATH_STYLE, fontSize: 12, color: '#6b7280' }}>
          {raw.dep_vol_path || '-'}
        </span>
      </Tooltip>
    );
  };

  renderRowActions = row => {
    const { raw, kind } = row;
    if (kind === 'storage') {
      const isOperational = this.isComponentOperational();
      const tooltipTitle = !isOperational ? this.getDisabledTooltip() : '';
      return (
        <div style={{ whiteSpace: 'nowrap' }}>
          <a onClick={() => this.openEditStorage(raw)} style={{ marginRight: 10 }}>
            {formatMessage({ id: 'componentOverview.body.mnt.edit' })}
          </a>
          {raw.status !== 'not_bound' && raw.volume_type !== 'nfs' && (
            <Tooltip title={tooltipTitle}>
              <a
                onClick={() => isOperational && this.openFileBrowser(raw)}
                style={{
                  marginRight: 10,
                  color: !isOperational ? '#999999' : undefined,
                  cursor: !isOperational ? 'not-allowed' : 'pointer',
                  opacity: !isOperational ? 0.6 : 1
                }}
              >
                {formatMessage({ id: 'componentOverview.body.DirectoryPersistence.file' })}
              </a>
            </Tooltip>
          )}
          <a onClick={() => this.setState({ toDeleteStorage: raw })}>
            {formatMessage({ id: 'componentOverview.body.mnt.deldete' })}
          </a>
        </div>
      );
    }

    if (kind === 'config') {
      return (
        <div style={{ whiteSpace: 'nowrap' }}>
          <a onClick={() => this.openEditConfig(raw)} style={{ marginRight: 10 }}>
            <FormattedMessage id="componentOverview.body.tab.env.setting.edit" />
          </a>
          <a onClick={() => this.requestDeleteConfig(raw)}>
            <FormattedMessage id="componentOverview.body.tab.env.setting.delete" />
          </a>
        </div>
      );
    }

    return (
      <a onClick={() => this.setState({ toDeleteMount: row })}>
        <FormattedMessage id="componentOverview.body.tab.env.file.cancel" />
      </a>
    );
  };

  render() {
    const {
      canStorage,
      canEnv,
      storageVolumes = [],
      appDetail,
      appBaseInfo,
      appAlias,
      method
    } = this.props;
    const {
      filter,
      configVolumes,
      sharedStorageMounts,
      sharedConfigMounts,
      volumeOpts,
      showStorageModal,
      editingStorage,
      showConfigModal,
      editingConfig,
      showSharedStorageModal,
      showSharedConfigModal,
      toDeleteStorage,
      toDeleteConfig,
      toDeleteMount,
      showConfigDeleteBlockerModal,
      configDeleteBlockers,
      relyComponentModal,
      relyComponentList,
      showFileBrowser,
      fileBrowserTarget
    } = this.state;

    const allRows = buildUnifiedVolumeMountRows({
      storageVolumes: canStorage ? storageVolumes : [],
      configVolumes: canEnv ? configVolumes : [],
      sharedStorageMounts: canStorage ? sharedStorageMounts : [],
      sharedConfigMounts: canEnv ? sharedConfigMounts : []
    });
    const counts = countUnifiedVolumeMountCategories(allRows);
    const visibleRows = filterUnifiedVolumeMountRows(allRows, filter);
    const isStateMultiple = appDetail?.service?.extend_method === 'state_multiple';

    const sharedMountMenu = (
      <Menu
        onClick={({ key }) => {
          if (key === 'shared_storage' && !isStateMultiple) {
            this.loadSharedStorageMounts();
            this.setState({ showSharedStorageModal: true });
          } else if (key === 'shared_config') {
            this.setState({ showSharedConfigModal: true });
          }
        }}
      >
        {canStorage && (
          <Menu.Item key="shared_storage" disabled={isStateMultiple}>
            <Tooltip title={isStateMultiple ? '有状态组件不允许挂载其他组件存储' : ''}>
              <span>{formatMessage({ id: 'componentOverview.body.mount.addSharedStorage' })}</span>
            </Tooltip>
          </Menu.Item>
        )}
        {canEnv && (
          <Menu.Item key="shared_config">
            {formatMessage({ id: 'componentOverview.body.mount.addSharedConfig' })}
          </Menu.Item>
        )}
      </Menu>
    );

    const filterOptions = [
      { key: 'all', label: formatMessage({ id: 'componentOverview.body.mount.filter.all' }), count: counts.all },
      ...(canStorage
        ? [{ key: 'storage', label: formatMessage({ id: 'componentOverview.body.mount.tag.storage' }), count: counts.storage }]
        : []),
      ...(canEnv
        ? [{ key: 'config', label: formatMessage({ id: 'componentOverview.body.mount.tag.config' }), count: counts.config }]
        : []),
      { key: 'shared', label: formatMessage({ id: 'componentOverview.body.mount.filter.shared' }), count: counts.shared }
    ];

    const columns = [
      {
        title: formatMessage({ id: 'componentOverview.body.mount.column.path' }),
        dataIndex: 'mountPath',
        width: '30%',
        render: text => (
          <Tooltip title={text}>
            <span style={MONO_PATH_STYLE}>{text}</span>
          </Tooltip>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mount.column.nameType' }),
        dataIndex: 'name',
        width: '32%',
        render: (_, row) => this.renderRowNameAndType(row)
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mount.column.specStatus' }),
        dataIndex: 'status',
        width: '22%',
        render: (_, row) => this.renderRowStatus(row)
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.action' }),
        dataIndex: 'action',
        width: '16%',
        render: (_, row) => this.renderRowActions(row)
      }
    ];

    return (
      <Fragment>
        <Card
          style={{ borderRadius: 5 }}
          title={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>{formatMessage({ id: 'componentOverview.body.mount.title' })}</span>
              <Tooltip title={formatMessage({ id: 'componentOverview.body.mount.tooltip' })}>
                <Icon type="question-circle" style={{ color: '#8c8c8c', fontSize: 13 }} />
              </Tooltip>
            </span>
          }
          extra={
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {canStorage && (
                <Button data-testid="rbd-volume-add-btn" onClick={this.openAddStorage}>
                  <Icon type="plus" />
                  {formatMessage({ id: 'componentOverview.body.mount.addStorage' })}
                </Button>
              )}
              {canEnv && (
                <Button onClick={this.openAddConfig}>
                  <Icon type="plus" />
                  {formatMessage({ id: 'componentOverview.body.mount.addConfig' })}
                </Button>
              )}
              {(canStorage || canEnv) && (
                <Dropdown overlay={sharedMountMenu} trigger={['click']}>
                  <Button>
                    {formatMessage({ id: 'componentOverview.body.mount.addShared' })}{' '}
                    <Icon type="down" />
                  </Button>
                </Dropdown>
              )}
            </div>
          }
        >
          {counts.all > 0 && (
            <div style={FILTER_BAR_STYLE}>
              {filterOptions.map(opt => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => this.setState({ filter: opt.key })}
                    style={{
                      ...FILTER_BUTTON_STYLE,
                      background: active ? '#ffffff' : 'transparent',
                      color: active ? '#0f172a' : '#4b5563',
                      fontWeight: active ? 600 : 400,
                      boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none'
                    }}
                  >
                    {opt.label} ({opt.count})
                  </button>
                );
              })}
            </div>
          )}

          {visibleRows.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={formatMessage({ id: 'componentOverview.body.mount.empty' })}
              style={{ margin: '24px 0' }}
            />
          ) : (
            <ScrollerX sm={650}>
              <Table
                rowKey="rowKey"
                columns={columns}
                dataSource={visibleRows}
                pagination={{
                  pageSize: 10,
                  hideOnSinglePage: visibleRows.length <= 10
                }}
              />
            </ScrollerX>
          )}
        </Card>

        {showStorageModal && (
          <AddVolumes
            onCancel={this.closeStorageModal}
            onSubmit={this.handleSubmitStorage}
            data={showStorageModal}
            volumeOpts={volumeOpts}
            editor={editingStorage}
            method={method}
          />
        )}

        {showConfigModal && (
          <AddStorage
            appBaseInfo={appBaseInfo}
            onCancel={this.closeConfigModal}
            onSubmit={this.handleSubmitConfig}
            data={showConfigModal}
            editor={editingConfig}
            {...this.props}
          />
        )}

        {showSharedStorageModal && (
          <AddRelationMnt
            appAlias={appAlias}
            onCancel={() => this.setState({ showSharedStorageModal: false })}
            onSubmit={mnts => this.handleSubmitSharedMount(mnts, false)}
            volume_type={['share-file', 'memoryfs', 'local']}
          />
        )}

        {showSharedConfigModal && (
          <RelationConfigMnt
            appBaseInfo={appBaseInfo}
            appAlias={appAlias}
            onCancel={() => this.setState({ showSharedConfigModal: false })}
            onSubmit={mnts => this.handleSubmitSharedMount(mnts, true)}
            volume_type={['config-file']}
          />
        )}

        {toDeleteStorage && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.deldete.storage.title" />}
            desc={<FormattedMessage id="confirmModal.deldete.storage.desc" />}
            onCancel={() => this.setState({ toDeleteStorage: null })}
            onOk={this.confirmDeleteStorage}
          />
        )}

        {toDeleteConfig && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.deldete.configurationFile.title" />}
            desc={<FormattedMessage id="confirmModal.deldete.configurationFile.desc" />}
            onCancel={() => this.setState({ toDeleteConfig: null })}
            onOk={() => this.confirmDeleteConfig(false)}
          />
        )}

        {toDeleteMount && (
          <ConfirmModal
            title={
              <FormattedMessage
                id={
                  toDeleteMount.kind === 'shared_config'
                    ? 'confirmModal.deldete.unmount.title'
                    : 'confirmModal.deldete.Unmount.title'
                }
              />
            }
            desc={
              <FormattedMessage
                id={
                  toDeleteMount.kind === 'shared_config'
                    ? 'confirmModal.deldete.unmount.desc'
                    : 'confirmModal.deldete.Unmount.desc'
                }
              />
            }
            onCancel={() => this.setState({ toDeleteMount: null })}
            onOk={this.confirmDeleteMount}
          />
        )}

        <Modal
          title={formatMessage({ id: 'confirmModal.deldete.configurationFile.title' })}
          visible={showConfigDeleteBlockerModal}
          onOk={() => this.confirmDeleteConfig(true)}
          onCancel={() => this.setState({ showConfigDeleteBlockerModal: false })}
        >
          <div className={confirmStyles.content}>
            <div className={confirmStyles.inner}>
              <span className={confirmStyles.icon}>
                <Icon type="exclamation-circle-o" />
              </span>
              <div className={confirmStyles.desc}>
                <p>{formatMessage({ id: 'componentOther.customEnvironmentVariables.title' })}</p>
              </div>
            </div>
          </div>
          <p style={{ fontWeight: 600 }}>
            {formatMessage({ id: 'componentOther.customEnvironmentVariables.name' })}
          </p>
          {(configDeleteBlockers || []).map((item, index) => (
            <p
              key={index}
              style={{ color: '#0071e3', cursor: 'pointer' }}
              onClick={() => this.navigateToComponent(item.service_alias)}
            >
              {item.service_cname}
            </p>
          ))}
        </Modal>

        {relyComponentModal && (
          <RelyComponentModal
            title={<FormattedMessage id="componentOverview.body.RelyComponentModal.title" />}
            relyComponentList={relyComponentList}
            onCancel={() => this.setState({ relyComponentModal: false, relyComponentList: [] })}
            onOk={() => this.setState({ relyComponentModal: false, relyComponentList: [] })}
          />
        )}

        {showFileBrowser && fileBrowserTarget && (
          <DirectoryPersistence
            isShow={this.closeFileBrowser}
            appAlias={appAlias}
            volumePath={fileBrowserTarget.volume_path}
            hostPath={fileBrowserTarget.host_path}
            isType
            volumeName={fileBrowserTarget.volume_name}
          />
        )}
      </Fragment>
    );
  }
}
