import { Alert, Button, Card, Col, Icon, Modal, notification, Row, Table, Tag, Tooltip } from 'antd';
import { connect } from 'dva';
import { Link } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import AddVolumes from '../../components/AddOrEditVolume';
import AddOrEditVMVolume from '../../components/AddOrEditVMVolume';
import AddRelationMnt from '../../components/AddRelationMnt';
import ConfirmModal from '../../components/ConfirmModal';
import DirectoryPersistence from '../../components/DirectoryPersistence';
import NoPermTip from '../../components/NoPermTip';
import RelyComponentModal from '../../components/RelyComponentModal';
import ScrollerX from '../../components/ScrollerX';
import { addMnt, getMnt } from '../../services/app';
import cookie from '@/utils/cookie';
import handleAPIError from '@/utils/error';
import globalUtil from '../../utils/global';
import { formatMessage } from '@/utils/intl';
import { getVolumeTypeShowName } from '../../utils/utils';
import styles from './mnt.less';

const {
  getVMStorageAlertKey,
  getVolumeSubmitNoticeKey,
  isVMStoppedStatus,
  shouldShowRestartTipsAfterVolumeSubmit
} = require('./mntNoticeHelpers');
const {
  appendContainerDiskDraft,
  normalizeVMDiskDraft,
  removeContainerDiskDraft,
  serializeVMDiskLayout
} = require('./vmDiskDraftHelpers');
const {
  isCapacityExpansion,
  isExpansionInProgress,
  minimumExpansionCapacity,
  numericCapacity
} = require('../../utils/volumeExpansion');

@connect(
  ({ appControl }) => ({
    volumes: appControl.volumes,
    vmDisks: appControl.vmDisks,
    appBaseInfo: appControl.baseInfo,
    appDetail: appControl.appDetail
  }),
  null,
  null,
  { withRef: true }
)
export default class Index extends PureComponent {
  constructor(props) {
    super(props);
    this.unmounted = false;
    this.volumeRequestGeneration = 0;
    this.volumeRequestKey = this.getVolumeRequestKey();
    this.state = {
      showAddVar: null,
      showAddRelation: false,
      mntList: [],
      toDeleteMnt: null,
      toDeleteVolume: null,
      editor: null,
      volumeOpts: [],
      volumeOptsLoaded: false,
      relyComponent: false,
      relyComponentList: [],
      page: 1,
      pageSize: 5,
      mntPage: 1,
      mntPageSize: 5,
      mntTotal: 0,
      vmDiskDraft: [],
      vmDiskChanged: false,
      vmDiskSaving: false,
      vmDisksLoading: props.method === 'vm',
      DirectoryPersistenceShow: false,
      language: cookie.get('language') === 'zh-CN'
    };
  }

  componentDidMount() {
    this.fetchVolumeOpts();
    this.fetchBaseInfo();
    if (this.props.method === 'vm') {
      this.fetchVMDiskLayout();
    } else {
      this.loadMntList();
      this.fetchVolumes();
    }
  }

  componentDidUpdate() {
    const requestKey = this.getVolumeRequestKey();
    if (requestKey !== this.volumeRequestKey) {
      this.volumeRequestKey = requestKey;
      this.volumeRequestGeneration += 1;
      this.clearVolumeExpansionPolling();
      this.fetchVolumeOpts();
      if (this.props.method === 'vm') this.fetchVMDiskLayout();
      else this.fetchVolumes();
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
    this.volumeRequestGeneration += 1;
    this.clearVolumeExpansionPolling();
  }

  getVolumeTypeShowName = volume_type => {
    const { volumeOpts, language } = this.state;
    return getVolumeTypeShowName(volumeOpts, volume_type, language);
  };

  onDeleteMnt = mnt => this.setState({ toDeleteMnt: mnt });

  onDeleteVolume = data => {
    if (data.source_kind === 'installer_media') {
      this.removeInstallerDisk(data.disk_key);
      return;
    }
    if (data.source_kind === 'container_disk') {
      this.removeContainerDisk(data.disk_key);
      return;
    }
    if (data.disk_key === 'disk' || data.disk_role === 'root') {
      notification.warning({ message: formatMessage({ id: 'notification.warn.vm_system_disk_cannot_delete' }) });
      return;
    }
    this.setState({ toDeleteVolume: data });
  };

  onEditVolume = data => this.setState({ showAddVar: data, editor: data });

  onCancelDeleteVolume = () => this.setState({ toDeleteVolume: null });

  handleOpenRelyComponent = relyComponentList => {
    this.setState({ relyComponent: true, relyComponentList });
  };

  handleCloseRelyComponent = () => {
    this.setState({ relyComponent: false, relyComponentList: [] });
  };

  getVolumeRequestKey = () => JSON.stringify([
    globalUtil.getCurrTeamName(),
    globalUtil.getCurrRegionName(),
    this.props.appAlias,
    this.props.method
  ]);

  fetchVolumes = () => {
    if (this.unmounted || this.props.method === 'vm') {
      return;
    }
    this.clearVolumeExpansionPolling();
    const { dispatch, appAlias } = this.props;
    const teamName = globalUtil.getCurrTeamName();
    const requestKey = this.getVolumeRequestKey();
    this.volumeRequestKey = requestKey;
    this.volumeRequestGeneration += 1;
    const generation = this.volumeRequestGeneration;
    const shouldApply = () => !this.unmounted &&
      generation === this.volumeRequestGeneration &&
      requestKey === this.getVolumeRequestKey();
    dispatch({
      type: 'appControl/fetchVolumes',
      payload: {
        team_name: teamName,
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
    if ((volumes || []).some(volume => isExpansionInProgress(volume.expansion_status) ||
      (this.props.method === 'vm' && volume.expansion_status === 'pending'))) {
      this.volumeExpansionTimer = setTimeout(() => {
        this.volumeExpansionTimer = null;
        if (shouldApply()) {
          if (this.props.method === 'vm') this.fetchVMDiskLayout();
          else this.fetchVolumes();
        }
      }, 5000);
    }
  };

  fetchVMDiskLayout = () => {
    if (this.unmounted || this.props.method !== 'vm') return;
    this.clearVolumeExpansionPolling();
    const { dispatch, appAlias } = this.props;
    const requestKey = this.getVolumeRequestKey();
    this.volumeRequestKey = requestKey;
    const generation = ++this.volumeRequestGeneration;
    const shouldApply = () => !this.unmounted && generation === this.volumeRequestGeneration && requestKey === this.getVolumeRequestKey();
    this.setState({ vmDisksLoading: true });
    dispatch({
      type: 'appControl/fetchVMDiskLayout',
      payload: { team_name: globalUtil.getCurrTeamName(), app_alias: appAlias },
      shouldApply,
      callback: response => {
        if (!shouldApply()) return;
        const disks = (response && response.list) || [];
        this.setState(current => {
          const refresh = disk => {
            const observed = disks.find(item => item.disk_key === disk.disk_key && item.source_kind === disk.source_kind);
            if (!observed) return disk;
            const updated = { ...disk };
            ['allow_expansion', 'actual_capacity', 'requested_capacity', 'expansion_status', 'expansion_message', 'pvc_count', 'volume_capacity'].forEach(field => {
              if (Object.prototype.hasOwnProperty.call(observed, field)) updated[field] = observed[field];
            });
            return updated;
          };
          return {
            vmDisksLoading: false,
            vmDiskDraft: current.vmDiskChanged ? current.vmDiskDraft.map(refresh) : disks,
            ...(current.editor ? { editor: refresh(current.editor), showAddVar: refresh(current.showAddVar) } : {})
          };
        });
        this.scheduleVolumeExpansionPolling(disks, shouldApply);
      },
      handleError: err => {
        if (shouldApply()) {
          this.setState({ vmDisksLoading: false });
          handleAPIError(err);
        }
      }
    });
  };

  fetchVolumeOpts = () => {
    const { dispatch, appAlias } = this.props;
    const requestKey = this.getVolumeRequestKey();
    this.setState({ volumeOptsLoaded: false });
    dispatch({
      type: 'appControl/fetchVolumeOpts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias
      },
      callback: data => {
        if (data && !this.unmounted && requestKey === this.getVolumeRequestKey()) {
          this.setState({ volumeOpts: data.list || [], volumeOptsLoaded: true });
        }
      },
      handleError: err => {
        if (!this.unmounted && requestKey === this.getVolumeRequestKey()) {
          this.setState({ volumeOptsLoaded: true });
        }
        handleAPIError(err);
      }
    });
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

  loadMntList = () => {
    const { mntPage, mntPageSize } = this.state;
    const { appAlias } = this.props;
    getMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      page: mntPage,
      page_size: mntPageSize,
      volume_type: ['share-file', 'memoryfs', 'local'],
      type: 'mnt'
    }).then(data => {
      if (data) {
        this.setState({
          mntList: data.list || [],
          mntTotal: data.total || 0
        });
      }
    }).catch(handleAPIError);
  };
  handleAddVar = () => {
    this.setState({ showAddVar: { new: true } });
  };

  handleCancelAddVar = () => {
    this.setState({ showAddVar: null, editor: null });
  };

  handleSubmitAddVar = vals => {
    const { editor } = this.state;
    if (editor && isCapacityExpansion(editor, vals.volume_capacity)) {
      const currentCapacity = minimumExpansionCapacity(editor);
      Modal.confirm({
        title: formatMessage({ id: 'componentOverview.body.mnt.expansion_confirm_title' }),
        content: formatMessage(
          { id: this.props.method === 'vm' ? 'componentOverview.body.mnt.vmExpansionConfirm' : 'componentOverview.body.mnt.expansion_confirm_content' },
          { current: currentCapacity, target: Number(vals.volume_capacity) }
        ),
        okText: formatMessage({ id: 'componentOverview.body.mnt.expansion_confirm_ok' }),
        cancelText: formatMessage({ id: 'componentOverview.body.AddVolumes.cancel' }),
        onOk: () => this.submitVolume(vals)
      });
      return;
    }
    this.submitVolume(vals);
  };

  submitVolume = vals => {
    this.fetchBaseInfo();
    const { editor } = this.state;
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const shouldShowRestartTips = shouldShowRestartTipsAfterVolumeSubmit({
      method: this.props.method,
      status: this.props.status,
      editing: !!editor
    });
    const submitNoticeKey = getVolumeSubmitNoticeKey({
      method: this.props.method,
      status: this.props.status,
      editing: !!editor
    });

    const vmExpansion = this.props.method === 'vm' && editor && isCapacityExpansion(editor, vals.volume_capacity);
    const handleSuccess = () => {
      if (this.props.method === 'vm') {
        this.fetchVMDiskLayout();
      } else {
        this.fetchVolumes();
      }
      this.handleCancelAddVar();
      onshowRestartTips(vmExpansion ? false : shouldShowRestartTips);
      if (vmExpansion) {
        notification.info({ message: formatMessage({ id: 'componentOverview.body.mnt.vmExpansionSubmitted' }) });
        return;
      }
      if (submitNoticeKey !== 'notification.success.succeeded') {
        notification.success({
          message: formatMessage({ id: submitNoticeKey })
        });
        return;
      }
      this.remindInfo();
    };

    if (this.props.method === 'vm' && vals.source_kind === 'container_disk') {
      this.updateVmDiskDraft(current => appendContainerDiskDraft(current, vals));
      this.handleCancelAddVar();
      return;
    }

    if (editor) {
      dispatch({
        type: 'appControl/editorVolume',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: appAlias,
          new_volume_path: vals.volume_path,
          new_file_content: vals.file_content,
          volume_capacity: vals.volume_capacity,
          ID: editor.ID
        },
        callback: handleSuccess,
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
        callback: handleSuccess,
        handleError: err => handleAPIError(err)
      });
    }
  };

  renderExpansionStatus = data => {
    const status = data.expansion_status;
    if (this.props.method === 'vm' && status === 'ready') {
      return <Tooltip title={formatMessage({ id: 'componentOverview.body.mnt.vmExpansionGuestCheck' })}>
        <Tag color="green">{formatMessage({ id: 'componentOverview.body.mnt.vmExpansionStatus.ready' })}</Tag>
      </Tooltip>;
    }
    if (!status || status === 'ready' || status === 'unbound') return null;
    const colorByStatus = {
      pending: 'orange',
      resizing: 'blue',
      filesystem_resize_pending: 'orange',
      failed: 'red'
    };
    const tag = (
      <Tag color={colorByStatus[status]}>
        {formatMessage({ id: `componentOverview.body.mnt.expansion_status.${status}` })}
      </Tag>
    );
    return data.expansion_message ? <Tooltip title={data.expansion_message}>{tag}</Tooltip> : tag;
  };

  renderVolumeCapacity = (text, data) => {
    const configuredCapacity = numericCapacity(text);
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
      <span className={styles.volumeCapacity}>
        <span>{capacity}</span>
        {this.renderExpansionStatus(data)}
      </span>
    );
  };

  remindInfo = () => {
    const { appBaseInfo } = this.props;
    if (this.props.method === 'vm' && this.isVMStopped()) {
      notification.info({
        message: formatMessage({ id: 'componentOverview.body.mnt.vmHotplugStoppedTip' })
      });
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

  showAddRelation = () => {
    this.loadMntList();
    this.setState({ showAddRelation: true });
  };

  handleCancelAddRelation = () => {
    this.loadMntList();
    this.setState({ showAddRelation: false });
  };

  handleSubmitAddMnt = mnts => {
    const { appAlias, onshowRestartTips } = this.props;
    addMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      body: mnts
    }).then(data => {
      if (data) {
        this.handleCancelAddRelation();
        notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
        onshowRestartTips(true);
      }
    }).catch(handleAPIError);
  };

  handleDeleteVolume = () => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { toDeleteVolume } = this.state;
    dispatch({
      type: 'appControl/deleteVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        volume_id: toDeleteVolume.ID
      },
      callback: () => {
        this.onCancelDeleteVolume();
        if (this.props.method === 'vm') {
          this.fetchVMDiskLayout();
        } else {
          this.fetchVolumes();
        }
        notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleDeleteMnt = () => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { toDeleteMnt } = this.state;
    dispatch({
      type: 'appControl/deleteMnt',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        dep_vol_id: toDeleteMnt.dep_vol_id
      },
      callback: () => {
        this.cancelDeleteMnt();
        this.loadMntList();
        notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  cancelDeleteMnt = () => this.setState({ toDeleteMnt: null });

  canView = () => {
    const { componentPermissions: { isStorage } } = this.props;
    return isStorage;
  };

  isComponentOperational = () => {
    const { status } = this.props;
    if (!status?.status) return false;
    const disabledStatuses = ['undeploy', 'closed', 'abnormal', 'stopping', 'starting', 'restoring', 'deploying', 'upgrade'];
    return !disabledStatuses.includes(status.status);
  };

  isVMStopped = () => {
    return isVMStoppedStatus(this.props.status);
  };

  getDisabledTooltip = () => {
    const { status } = this.props;
    if (!status?.status) {
      return formatMessage({ id: 'componentOverview.body.mnt.status.unknown' });
    }
    const statusMessageKeys = {
      undeploy: 'componentOverview.body.mnt.status.undeploy',
      closed: 'componentOverview.body.mnt.status.closed',
      abnormal: 'componentOverview.body.mnt.status.abnormal',
      stopping: 'componentOverview.body.mnt.status.stopping',
      starting: 'componentOverview.body.mnt.status.starting',
      restoring: 'componentOverview.body.mnt.status.restoring',
      deploying: 'componentOverview.body.mnt.status.deploying',
      upgrade: 'componentOverview.body.mnt.status.upgrade'
    };
    const messageKey = statusMessageKeys[status.status] || 'componentOverview.body.mnt.status.default';
    return formatMessage({ id: messageKey });
  };

  handleMountFormat = key => {
    const formatMap = {
      '/lun': 'LUN',
      '/disk': '磁盘',
      '/cdrom': '光盘',
      '/filesystems': '文件系统'
    };
    return formatMap[key] || '-';
  };
  getVmDiskDevicePath = record => {
    if (record && record.device_path) {
      return record.device_path;
    }
    if (record && record.device_type) {
      return `/${record.device_type}`;
    }
    return record && record.volume_path;
  };

  handleVmDiskSource = sourceKind => {
    const sourceMap = {
      volume: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource.volume' }),
      installer_media: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource.installer' }),
      container_disk: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource.containerDisk' })
    };
    return sourceMap[sourceKind] || '-';
  };

  getVmDiskDraft = () => {
    const { vmDiskDraft = [] } = this.state;
    return normalizeVMDiskDraft(vmDiskDraft);
  };

  updateVmDiskDraft = updater => {
    const current = this.getVmDiskDraft();
    const next = normalizeVMDiskDraft(updater(current));
    this.setState({
      vmDiskDraft: next,
      vmDiskChanged: true
    });
  };

  moveVmDisk = (index, offset) => {
    this.updateVmDiskDraft(current => {
      const targetIndex = index + offset;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }
      const next = [...current];
      const currentItem = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = currentItem;
      return next;
    });
  };

  removeInstallerDisk = diskKey => {
    this.updateVmDiskDraft(current =>
      current.filter(item => !(item.disk_key === diskKey && item.source_kind === 'installer_media'))
    );
  };

  removeContainerDisk = diskKey => {
    this.updateVmDiskDraft(current => removeContainerDiskDraft(current, diskKey));
  };

  handleSaveVmDiskLayout = () => {
    const { dispatch, appAlias } = this.props;
    const disks = serializeVMDiskLayout(this.getVmDiskDraft());
    this.setState({ vmDiskSaving: true });
    dispatch({
      type: 'appControl/updateVMDiskLayout',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        disks
      },
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'componentOverview.body.tab.overview.vmRuntimeSaveSuccess' })
        });
        this.setState({
          vmDiskSaving: false,
          vmDiskChanged: false
        });
        this.fetchVMDiskLayout();
      },
      handleError: err => {
        this.setState({ vmDiskSaving: false });
        handleAPIError(err);
      }
    });
  };

  onPageChange = (page, pageSize) => {
    this.setState({ page, pageSize });
  };

  onMntPageChange = (page, pageSize) => {
    this.setState({ mntPage: page, mntPageSize: pageSize });
  };

  DirectoryPersistenceShow = val => {
    const { DirectoryPersistenceShow: isShow, volumesArr } = this.state;
    let newHostPath = val.volume_path;
    let newVolumeName = val.volume_name;

    if (volumesArr) {
      volumesArr.forEach(item => {
        if (item.volume_name === val.volume_name) {
          newHostPath = item.volume_path;
          newVolumeName = item.volume_name;
        }
      });
    }

    this.setState({
      DirectoryPersistenceShow: !isShow,
      volume_path: val.volume_path,
      hostPath: newHostPath,
      isType: val.volume_type === 'alicloud-disk-efficiency',
      volumeName: newVolumeName
    });
  };
  getVmColumns = () => [
    {
      title: formatMessage({ id: 'Vm.createVm.Storagename' }),
      dataIndex: 'disk_name',
      width: 150,
      render: (text, record) => (
        <span>
          {text}
          {record.boot ? (
            <span style={{ color: '#1890ff', marginLeft: 8 }}>
              ({formatMessage({ id: 'componentOverview.body.mnt.vmDiskBoot' })})
            </span>
          ) : null}
        </span>
      )
    },
    {
      title: formatMessage({ id: 'Vm.createVm.Storagetype' }),
      dataIndex: 'volume_path',
      width: 80,
      render: (_, data) => <span>{this.handleMountFormat(this.getVmDiskDevicePath(data))}</span>
    },
    {
      title: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource' }),
      dataIndex: 'source_kind',
      width: 110,
      render: text => <span>{this.handleVmDiskSource(text)}</span>
    },
    {
      title: formatMessage({ id: 'componentOverview.body.AddVolumes.image' }),
      dataIndex: 'image',
      width: 240,
      render: text => text ? (
        <Tooltip title={text}>
          <span className={styles.vmDiskImage}>{text}</span>
        </Tooltip>
      ) : <span>-</span>
    },
    {
      title: formatMessage({ id: 'componentOverview.body.mnt.vmDiskOrder' }),
      dataIndex: 'order_index',
      width: 72,
      render: (_, __, index) => <span>{index + 1}</span>
    },
    {
      title: formatMessage({ id: 'Vm.createVm.capacity' }),
      dataIndex: 'volume_capacity',
      width: 110,
      render: (text, record) => {
        if (record.source_kind === 'container_disk' || record.source_kind === 'installer_media') {
          return <span>-</span>;
        }
        return this.renderVolumeCapacity(text, record);
      }
    },
    {
      title: formatMessage({ id: 'Vm.createVm.handle' }),
      dataIndex: 'action',
      width: 150,
      render: (_, data, index) => {
        const rows = this.getVmDiskDraft().length > 0 ? this.getVmDiskDraft() : (this.props.vmDisks || []);
        const isFirst = index === 0;
        const isLast = index >= rows.length - 1;
        return (
          <div className={styles.vmDiskActions}>
            <Button
              type="link"
              size="small"
              disabled={isFirst}
              onClick={() => !isFirst && this.moveVmDisk(index, -1)}
              style={{ padding: 0, marginRight: 8 }}
            >
              ↑
            </Button>
            <Button
              type="link"
              size="small"
              disabled={isLast}
              onClick={() => !isLast && this.moveVmDisk(index, 1)}
              style={{ padding: 0, marginRight: 8 }}
            >
              ↓
            </Button>
            {data.source_kind === 'volume' && data.disk_role !== 'root' && data.disk_key !== 'disk' && (data.volume_id || data.ID) ? (
              <a onClick={() => this.onEditVolume({ ...data, ID: data.volume_id || data.ID })} href="javascript:;" style={{ marginRight: 8 }}>
                {formatMessage({ id: 'componentOverview.body.mnt.edit' })}
              </a>
            ) : null}
            {data.source_kind === 'installer_media' ? (
              <a onClick={() => this.removeInstallerDisk(data.disk_key)} href="javascript:;">
                {formatMessage({ id: 'componentOverview.body.mnt.deldete' })}
              </a>
            ) : (
              <Fragment>
                {data.deletable ? (
                  <a onClick={() => this.onDeleteVolume({ ...data, ID: data.volume_id || data.ID })} href="javascript:;">
                    {formatMessage({ id: 'componentOverview.body.mnt.deldete' })}
                  </a>
                ) : null}
              </Fragment>
            )}
          </div>
        );
      }
    }
  ];

  getMntColumns = () => {
    const wordBreakStyle = { wordBreak: 'break-all', wordWrap: 'break-word' };
    return [
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.local_vol_path' }),
        dataIndex: 'local_vol_path',
        key: '1',
        width: 240,
        fixed: 'left',
        render: data => (
          <Tooltip title={data}>
            <span style={wordBreakStyle}>{data}</span>
          </Tooltip>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.dep_vol_name' }),
        dataIndex: 'dep_vol_name',
        key: '2',
        width: 180,
        render: data => (
          <Tooltip title={data}>
            <span style={wordBreakStyle}>{data}</span>
          </Tooltip>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.dep_vol_path' }),
        dataIndex: 'dep_vol_path',
        key: '3',
        width: 220,
        render: data => (
          <Tooltip title={data}>
            <span style={wordBreakStyle}>{data}</span>
          </Tooltip>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.dep_vol_type' }),
        dataIndex: 'dep_vol_type',
        key: '4',
        width: 140,
        render: text => <span>{this.getVolumeTypeShowName(text)}</span>
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.dep_app_name' }),
        dataIndex: 'dep_app_name',
        key: '5',
        width: 180,
        render: (v, data) => (
          <Link
            to={`/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${data.dep_group_id}/overview?type=components&componentID=${data.dep_app_alias}&tab=overview`}
          >
            {v}
          </Link>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.dep_app_group' }),
        dataIndex: 'dep_app_group',
        key: '6',
        render: (v, data) => (
          <Link
            to={`/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${data.dep_group_id}/overview`}
          >
            {v}
          </Link>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.action' }),
        dataIndex: 'action',
        key: '7',
        width: 140,
        fixed: 'right',
        render: (_, data) => (
          <a onClick={() => this.onDeleteMnt(data)} href="javascript:;">
            {formatMessage({ id: 'componentOverview.body.mnt.unmount' })}
          </a>
        )
      }
    ];
  };

  render() {
    const {
      mntList, relyComponent, relyComponentList, DirectoryPersistenceShow,
      volume_path, hostPath, isType, volumeName, page, pageSize, mntPage, mntPageSize, mntTotal,
      vmDiskChanged, vmDiskSaving, vmDisksLoading, volumeOptsLoaded
    } = this.state;
    const { volumes, vmDisks, method, appDetail, appAlias } = this.props;
    const vmAddVolumeOpts = this.state.volumeOpts;
    const vmFormVolumeOpts = this.state.volumeOpts;

    if (!this.canView()) return <NoPermTip />;
    const volumeColumns = [
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.volume_name' }),
        dataIndex: 'volume_name',
        render: (text, item) => (
          <span
            style={{ cursor: 'pointer', color: item.dep_services && '#1890ff' }}
            onClick={() => item.dep_services && this.handleOpenRelyComponent(item.dep_services)}
          >
            {text}
          </span>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.volume_path' }),
        dataIndex: 'volume_path'
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.volume_type' }),
        dataIndex: 'volume_type',
        render: text => <span>{this.getVolumeTypeShowName(text)}</span>
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.volume_capacity' }),
        dataIndex: 'volume_capacity',
        render: this.renderVolumeCapacity
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.status' }),
        dataIndex: 'status',
        render: text => (
          text === 'not_bound'
            ? <span style={{ color: 'red' }}>{formatMessage({ id: 'componentOverview.body.mnt.unmounted' })}</span>
            : <span style={{ color: 'green' }}>{formatMessage({ id: 'componentOverview.body.mnt.mounted' })}</span>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.action' }),
        dataIndex: 'action',
        render: (_, data) => {
          const isOperational = this.isComponentOperational();
          const tooltipTitle = !isOperational ? this.getDisabledTooltip() : '';
          return (
            <div>
              <a onClick={() => this.onDeleteVolume(data)} href="javascript:;">
                {formatMessage({ id: 'componentOverview.body.mnt.deldete' })}
              </a>
              <a
                onClick={() => this.onEditVolume(data)}
                href="javascript:;"
                style={{ marginLeft: 8 }}
              >
                {formatMessage({ id: 'componentOverview.body.mnt.edit' })}
              </a>
              {data.status !== 'not_bound' && data.volume_type !== 'nfs' && (
                <Tooltip title={tooltipTitle}>
                  <a
                    onClick={() => isOperational && this.DirectoryPersistenceShow(data)}
                    href="javascript:;"
                    style={{
                      color: !isOperational ? '#999999' : '',
                      cursor: !isOperational ? 'not-allowed' : 'pointer',
                      marginLeft: 8,
                      opacity: !isOperational ? 0.6 : 1
                    }}
                  >
                    {formatMessage({ id: 'componentOverview.body.DirectoryPersistence.file' })}
                  </a>
                </Tooltip>
              )}
            </div>
          );
        }
      }
    ];

    const paginationConfig = {
      current: page,
      pageSize,
      total: volumes?.length || 0,
      onChange: this.onPageChange,
      onShowSizeChange: this.onPageChange,
      showQuickJumper: true,
      showSizeChanger: true,
      showTotal: total => `共 ${total} 条`,
      pageSizeOptions: ['5', '10', '20', '30'],
      hideOnSinglePage: (volumes?.length || 0) <= 5
    };

    const mntPaginationConfig = {
      current: mntPage,
      pageSize: mntPageSize,
      total: mntTotal,
      onChange: this.onMntPageChange,
      onShowSizeChange: this.onMntPageChange,
      showQuickJumper: true,
      showSizeChanger: true,
      showTotal: total => `共 ${total} 条`,
      pageSizeOptions: ['5', '10', '20', '30'],
      hideOnSinglePage: mntTotal <= 5
    };

    const vmDiskAlertKey = getVMStorageAlertKey(this.props.status);

    return (
      <Fragment>
        <Row>
          <Col span={12}>
            <Alert
              showIcon
              message={formatMessage({ id: 'componentOverview.body.mnt.Alert.message' })}
              type="info"
              style={{ marginBottom: 24 }}
            />
          </Col>
        </Row>
        {method !== 'vm' ? (
          <Card
            style={{ marginBottom: 24 }}
            title={<span>{formatMessage({ id: 'componentOverview.body.mnt.save_setting' })}</span>}
            extra={
              <Button data-testid="rbd-volume-add-btn" onClick={this.handleAddVar}>
                <Icon type="plus" />
                {formatMessage({ id: 'componentOverview.body.mnt.add_storage' })}
              </Button>
            }
          >
            <ScrollerX sm={650}>
              <Table
                pagination={paginationConfig}
                rowKey={(_, index) => index}
                columns={volumeColumns}
                dataSource={volumes}
              />
            </ScrollerX>
          </Card>
        ) : (
          <Card
            style={{ marginBottom: 24 }}
            title={<span>{formatMessage({ id: 'componentOverview.body.mnt.save_setting' })}</span>}
            extra={
              <div>
                <Button
                  type="primary"
                  onClick={this.handleSaveVmDiskLayout}
                  loading={vmDiskSaving}
                  disabled={!vmDiskChanged}
                  style={{ marginRight: 8 }}
                >
                  {formatMessage({ id: 'button.save' })}
                </Button>
                <Button data-testid="rbd-volume-add-btn" onClick={this.handleAddVar}>
                  <Icon type="plus" />
                  {formatMessage({ id: 'componentOverview.body.mnt.add_storage' })}
                </Button>
              </div>
            }
          >
            {this.state.volumeOptsLoaded && vmAddVolumeOpts.length === 0 ? (
              <Alert
                showIcon
                message={formatMessage({ id: 'Vm.createVm.noLiveMigrationStorage' })}
                description={formatMessage({ id: 'Vm.createVm.noLiveMigrationStorageHint' })}
                type="warning"
                style={{ marginBottom: 16 }}
              />
            ) : null}
            <Alert
              showIcon
              message={formatMessage({ id: vmDiskAlertKey })}
              type="info"
              style={{ marginBottom: 16 }}
            />
            <ScrollerX sm={920}>
              <Table
                className={styles.vmDiskTable}
                rowKey={(_, index) => index}
                pagination={false}
                loading={vmDisksLoading || !volumeOptsLoaded}
                dataSource={this.getVmDiskDraft().length > 0 ? this.getVmDiskDraft() : vmDisks}
                columns={this.getVmColumns()}
              />
            </ScrollerX>
          </Card>
        )}
        {method !== 'vm' && (
          <Card
            title={<span>{formatMessage({ id: 'componentOverview.body.mnt.share' })}</span>}
            extra={
              <Tooltip title={appDetail?.service?.extend_method === 'state_multiple' ? '有状态组件不允许挂载其他组件存储' : ''}>
                <Button
                  onClick={this.showAddRelation}
                  disabled={appDetail?.service?.extend_method === 'state_multiple'}
                >
                  <Icon type="plus" />
                  {formatMessage({ id: 'componentOverview.body.mnt.mount' })}
                </Button>
              </Tooltip>
            }
          >
            <Table
              pagination={mntPaginationConfig}
              rowKey={(_, index) => index}
              columns={this.getMntColumns()}
              dataSource={mntList}
              scroll={{ x: 1320, y: 360 }}
            />
          </Card>
        )}
        {this.state.showAddVar && (
          method === 'vm' ? (
            <AddOrEditVMVolume
              onCancel={this.handleCancelAddVar}
              onSubmit={this.handleSubmitAddVar}
              data={this.state.showAddVar}
              volumeOpts={vmFormVolumeOpts}
              editor={this.state.editor}
            />
          ) : (
            <AddVolumes
              onCancel={this.handleCancelAddVar}
              onSubmit={this.handleSubmitAddVar}
              data={this.state.showAddVar}
              volumeOpts={this.state.volumeOpts}
              editor={this.state.editor}
              method={method}
            />
          )
        )}
        {this.state.showAddRelation && (
          <AddRelationMnt
            appAlias={appAlias}
            onCancel={this.handleCancelAddRelation}
            onSubmit={this.handleSubmitAddMnt}
            volume_type={['share-file', 'memoryfs', 'local']}
          />
        )}
        {this.state.toDeleteMnt && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.deldete.Unmount.title" />}
            desc={<FormattedMessage id="confirmModal.deldete.Unmount.desc" />}
            onCancel={this.cancelDeleteMnt}
            onOk={this.handleDeleteMnt}
          />
        )}
        {this.state.toDeleteVolume && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.deldete.storage.title" />}
            desc={<FormattedMessage id="confirmModal.deldete.storage.desc" />}
            onCancel={this.onCancelDeleteVolume}
            onOk={this.handleDeleteVolume}
          />
        )}
        {relyComponent && (
          <RelyComponentModal
            title={<FormattedMessage id="componentOverview.body.RelyComponentModal.title" />}
            relyComponentList={relyComponentList}
            onCancel={this.handleCloseRelyComponent}
            onOk={this.handleCloseRelyComponent}
          />
        )}
        {DirectoryPersistenceShow && (
          <DirectoryPersistence
            isShow={this.DirectoryPersistenceShow}
            appAlias={appAlias}
            volumePath={volume_path}
            hostPath={hostPath}
            isType
            volumeName={volumeName}
          />
        )}
      </Fragment>
    );
  }
}
