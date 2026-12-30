/* eslint-disable no-unused-vars */
/* eslint-disable no-unused-expressions */
import { fileManagerRequest } from '../services/fileManager';
import { prepareFileDownload, uploadFileTransfers } from '../services/fileTransfer';
import {
  addInnerEnvs,
  addInstanceList,
  addMavensettings,
  addOuterEnvs,
  addPort,
  addRunningProbe,
  addStartProbe,

  // addVariable,
  // putVariable,
  addTags,
  addVolume,
  batchDelete,
  batchMove,
  batchStart,
  batchStop,
  bindDomain,
  cancelAutoDeploy,
  changeApplicationState,
  changePortProtocal,
  closePortInner,
  closePortOuter,
  createService,
  delAppVersion,
  deleteApp,
  deleteEvns,
  deleteInstanceList,
  deleteMavensettings,
  deleteMember,
  deleteMnt,
  deletePort,
  deleteTag,
  deleteVariable,
  deleteVolume,
  deploy,
  editAppCreateInfo,
  editEvns,
  editMavensettings,
  editMemberAction,
  editName,
  editorHealthList,
  editorVolume,
  editPluginConfigs,
  editPortAlias,
  editRunningProbe,
  editRuntimeBuildInfo,
  editRuntimeInfo,
  editScalingRules,
  editStartProbe,
  editUpDatekey,
  fetchHelmInstanceDetails,
  fetchInstanceDetails,
  fetchLogContent,
  getComponentBuildDetail,
  getActionLogDetail,
  fetchOperationLog,
  getAnalyzePlugins,
  getAppBuidSource,
  getAppDisk,
  getAppMemory,
  getAppOnlineNumber,
  getAppOnlineNumberRange,
  getAppRequest,
  getAppRequestRange,
  getAppRequestTime,
  getAppRequestTimeRange,
  getAppResource,
  getAppVersionList,
  getAutoDeployStatus,
  getBaseInfo,
  getBuildInformation,
  getCodeBranch,
  getComponentState,
  getDetail,
  getExtendInfo,
  getHealthList,
  getInnerEnvs,
  getInstanceList,
  getLanguage,
  getMavensettings,
  getMembers,
  getMultipleModulesInfo,
  getOuterEnvs,
  getPerformanceAnalysis,
  getPermissions,
  getPhpConfig,
  getPluginConfigs,
  getPlugins,
  getPods,
  getPorts,
  getRunningProbe,
  getRuntimeBuildInfo,
  getRuntimeInfo,
  getScalingRules,
  getStartProbe,
  getSubDomain,
  getSubPort,
  getTagInformation,
  getTags,
  getVariable,
  getVariableList,
  getVisitInfo,
  getVolumeOpts,
  getVolumes,
  getVMDisks,
  installPlugin,
  managePods,
  modifyInstanceList,
  moveGroup,
  newaddScalingRules,
  openAutoDeploy,

  // onlyOpenPortOuter,
  openExternalPort,
  openPortInner,
  openPortOuter,
  putAppBuidSource,
  putAutoDeployCommand,
  putAutoDeploySecret,
  putLanguage,
  putMirrorCommand,
  putTransfer,
  queryScalingRecord,
  restart,
  setCodeBranch,
  setMemberAction,
  start,
  startPlugin,
  stop,
  stopPlugin,
  SubDomain,
  SubPort,
  TelescopicInfo,
  unbindDomain,
  unInstallPlugin,
  updateComponentDeployType,
  updatePluginMemory,
  updateRolling,
  updateServiceName,
  upgrade,
  vmPause,
  saveVMDiskLayout,
  getComponentNames,
  getReverseDependency,
  addReverseDependency,
  determineStorageType,
  getListFiles,
  getKubernetes,
  addKubernetes,
  editKubernetes,
  batchOperation,
  vertical,
  horizontal,
  newVertical,
  enableSourceCodeScan,
  getSourceCodeScanStatus,
  disableSourceCodeScan
} from '../services/app';
import { getGroupApps } from '../services/application';
import { captureTopologyOperation } from '../utils/topologyRefresh';
import { createAttemptId, createRequestTelemetryOptions, getDeployType } from '../utils/operationAttempt';
import { addCertificate, getCertificates } from '../services/team';
import {
  captureAppOperation,
  captureFirstAppDeploySuccess,
  captureMeaningfulActive
} from '../posthog';
import {
  clearComponentPortsState,
  prepareComponentPortsState,
  saveComponentPortsState
} from './appControlPortState';

const { observeComponentUpgrade } = require('../utils/componentUpgradeFeedback');

let portsRequestSequence = 0;

const REQUEST_TELEMETRY_OPTIONS = { returnErrorMetadata: true };

function buildAppControlProperties(payload = {}, overrides = {}) {
  return {
    team_name: payload.team_name,
    app_alias: payload.app_alias || payload.service_alias,
    app_id: payload.app_id || payload.group_id,
    component_id: payload.service_id,
    deploy_type: payload.service_source ? getDeployType(payload) : 'other',
    ...overrides
  };
}

function trackOperationSucceeded(actionType, payload, response) {
  captureAppOperation(actionType, 'succeeded', buildAppControlProperties(payload, {
    action_type: actionType,
    event_id: response && response.event_id,
    ...(payload.attempt_id ? { attempt_id: payload.attempt_id } : {})
  }));
}

function trackOperationFailed(actionType, payload, error) {
  const failure = (error && error.requestTelemetry) || error || {};
  captureAppOperation(actionType, 'failed', buildAppControlProperties(payload, {
    action_type: actionType,
    error_category: failure.error_category || 'request_failed',
    error_code: failure.error_code || failure.status || failure.code || 'request_failed',
    http_status: failure.http_status || 0,
    ...(payload.attempt_id ? { attempt_id: payload.attempt_id } : {})
  }));
}

function isRequestFailure(response) {
  return !!(response && response.__rainbondRequestFailure);
}

function isRunningStatus(status) {
  const normalized = String(status || '').toLowerCase();
  return ['running', 'active', 'ready', 'available', 'deployed', 'succeeded', 'completed'].indexOf(normalized) > -1;
}

function markFirstDeploySuccessOnce(properties = {}) {
  const key = `rainbond_first_app_deploy_success:${properties.team_name || ''}:${properties.app_alias || properties.app_id || ''}`;
  if (typeof window !== 'undefined' && window.localStorage) {
    if (window.localStorage.getItem(key)) {
      return;
    }
    window.localStorage.setItem(key, '1');
  }
  captureFirstAppDeploySuccess(properties);
}

export default {
  namespace: 'appControl',
  state: {
    // 标签信息
    tags: null,
    // 应用的扩展信息
    extendInfo: null,
    // 规则
    scalingRules: null,
    // 应用
    apps: [],
    // 应用详情
    appDetail: {},
    baseInfo: {},
    // 应用端口信息
    ports: [],
    portsOwner: '',
    portsRequestGeneration: 0,
    gatewayTrafficTabVisible: false,
    // 添加域名是所需要证书
    certificates: [],
    // 应用的环境变量
    innerEnvs: [],
    // 依赖里的环境变量
    outerEnvs: [],
    // 某个依赖的应用的对外环境变量
    relationOuterEnvs: [],
    // 启动时检测信息
    startProbe: {},
    // 运行时检测信息
    runningProbe: {},
    // 应用的代码分支
    branchs: [],
    // 应用的持久化路径
    volumes: [],
    vmDisks: [],
    vmDisksServiceAlias: '',
    // 应用当前时间在线人数
    onlineNumber: {},
    // 应用一段时间内在线人数
    onlineNumberRange: {},
    // 应用当前时间吞吐率
    appRequest: {},
    // 应用一段内时间吞吐率
    appRequestRange: {},
    // 应用当前时间响应时间
    requestTime: {},
    // 应用一段时间内的响应时间
    requestTimeRange: {},
    // 应用的分支
    codeBranch: [],
    // 应用磁盘使用量
    appDisk: {},
    // 应用内存使用量
    appMemory: {},
    // 应用实例
    pods: [],
    // 应用的访问信息
    visitInfo: null,
    // 设置了权限的团队成员
    members: [],
    build_upgrade: ''
  },
  effects: {
    *fetchOperationLog({ payload, callback, handleError }, { call }) {
      const response = yield call(fetchOperationLog, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *getSubDomain({ payload, callback }, { call }) {
      const response = yield call(getSubDomain, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getAppVersionList({ payload, callback }, { call }) {
      const response = yield call(getAppVersionList, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *SubDomain({ payload, callback }, { call }) {
      const response = yield call(SubDomain, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getSubPort({ payload, callback }, { call }) {
      const response = yield call(getSubPort, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *SubPort({ payload, callback }, { call }) {
      const response = yield call(SubPort, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *delAppVersion({ payload, callback }, { call }) {
      const response = yield call(delAppVersion, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getPhpConfig({ payload, callback }, { call }) {
      const response = yield call(getPhpConfig, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *openAutoDeploy({ payload, callback }, { call }) {
      const response = yield call(openAutoDeploy, payload);
      if (response && callback) {
        callback(response);
      }
    },

    *putBatchDelete({ payload, callback }, { call }) {
      const response = yield call(batchDelete, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *putDeploy({ payload, callback, handleError }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      const attemptId = createAttemptId();
      captureAppOperation('deploy', 'started', buildAppControlProperties(payload, { attempt_id: attemptId }));
      const operationPayload = { ...payload, attempt_id: attemptId };
      let response;
      try {
        response = yield call(deploy, payload, handleError, createRequestTelemetryOptions(attemptId));
      } catch (error) {
        trackOperationFailed('deploy', operationPayload, error);
        throw error;
      }
      refreshTopology(response);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('deploy', operationPayload, response);
      } else {
        trackOperationFailed('deploy', operationPayload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *putUpgrade({ payload, callback, handleError }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      captureAppOperation('upgrade', 'started', buildAppControlProperties(payload));
      const response = yield call(upgrade, payload, handleError, REQUEST_TELEMETRY_OPTIONS);
      refreshTopology(response);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('upgrade', payload, response);
      } else {
        trackOperationFailed('upgrade', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *watchUpgrade({ payload, callback, isCurrent }, { call }) {
      const result = yield call(observeComponentUpgrade, {
        eventID: payload.event_id,
        isCurrent,
        readEvents: () => fetchOperationLog({ ...payload, target: 'service', page: 1, page_size: 30 }, () => {}),
        readErrorLogs: () => getActionLogDetail({ ...payload, level: 'error' })
      });
      if (result && callback && isCurrent()) callback(result);
    },
    *putUpdateRolling({ payload, callback, handleError }, { call }) {
      captureAppOperation('rolling_update', 'started', buildAppControlProperties(payload));
      const response = yield call(updateRolling, payload, handleError, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('rolling_update', payload, response);
      } else {
        trackOperationFailed('rolling_update', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *putBatchStart({ payload, callback, handleError }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      const response = yield call(batchStart, payload, handleError);
      refreshTopology(response);
      if (response && callback) {
        callback(response);
      }
    },
    *putBbatchStop({ payload, callback, handleError }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      const response = yield call(batchStop, payload, handleError);
      refreshTopology(response);
      if (response && callback) {
        callback(response);
      }
    },
    *putBatchMove({ payload, callback, handleError }, { call }) {
      const response = yield call(batchMove, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *putReStart({ payload, callback }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      captureAppOperation('restart', 'started', buildAppControlProperties(payload));
      const response = yield call(restart, payload, REQUEST_TELEMETRY_OPTIONS);
      refreshTopology(response);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('restart', payload, response);
      } else {
        trackOperationFailed('restart', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *putStart({ payload, callback, handleError }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      captureAppOperation('start', 'started', buildAppControlProperties(payload));
      let response;
      try {
        response = yield call(start, payload, handleError, REQUEST_TELEMETRY_OPTIONS);
      } catch (error) {
        trackOperationFailed('start', payload, error);
        throw error;
      }
      refreshTopology(response);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('start', payload, response);
      } else {
        trackOperationFailed('start', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *putStop({ payload, callback }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      captureAppOperation('stop', 'started', buildAppControlProperties(payload));
      const response = yield call(stop, payload, REQUEST_TELEMETRY_OPTIONS);
      refreshTopology(response);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('stop', payload, response);
      } else {
        trackOperationFailed('stop', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *cancelAutoDeploy({ payload, callback }, { call }) {
      const response = yield call(cancelAutoDeploy, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getAutoDeployStatus({ payload, callback }, { call }) {
      const response = yield call(getAutoDeployStatus, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getAppResource({ payload, callback, handleError }, { call }) {
      const response = yield call(getAppResource, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *getAnalyzePlugins({ payload, callback }, { call }) {
      const response = yield call(getAnalyzePlugins, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getPluginConfigs({ payload, callback }, { call }) {
      const response = yield call(getPluginConfigs, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editPluginConfigs({ payload, callback }, { call }) {
      const response = yield call(editPluginConfigs, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *startPlugin({ payload, callback }, { call }) {
      const response = yield call(startPlugin, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *updatePluginMemory({ payload, callback }, { call }) {
      const response = yield call(updatePluginMemory, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *stopPlugin({ payload, callback }, { call }) {
      const response = yield call(stopPlugin, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *unInstallPlugin({ payload, callback }, { call }) {
      const response = yield call(unInstallPlugin, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *installPlugin({ payload, callback }, { call }) {
      const response = yield call(installPlugin, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getPlugins({ payload, callback }, { call }) {
      const response = yield call(getPlugins, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editAppCreateInfo({ payload, callback, handleError, complete }, { call }) {
      let response;
      try {
        response = yield call(editAppCreateInfo, payload, handleError);
        if (response && callback) {
          callback(response);
        }
      } finally {
        if (complete) {
          complete(response);
        }
      }
    },
    *getRuntimeInfo({ payload, callback }, { call }) {
      const response = yield call(getRuntimeInfo, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getRuntimeBuildInfo({ payload, callback, handleError, shouldApply }, { call }) {
      const response = yield call(getRuntimeBuildInfo, payload, handleError, shouldApply);
      if (response && callback && (!shouldApply || shouldApply())) {
        callback(response);
      }
    },
    *fetchMavensettings({ payload, callback }, { call }) {
      const response = yield call(getMavensettings, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *AddMavensettings({ payload, callback }, { call }) {
      const response = yield call(addMavensettings, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *EditMavensettings({ payload, callback }, { call }) {
      const response = yield call(editMavensettings, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *DeleteMavensettings({ payload, callback }, { call }) {
      const response = yield call(deleteMavensettings, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchInstanceDetails({ payload, callback }, { call, put }) {
      const response = yield call(fetchInstanceDetails, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchHelmInstanceDetails({ payload, callback }, { call, put }) {
      const response = yield call(fetchHelmInstanceDetails, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getVariable({ payload, callback }, { call }) {
      const response = yield call(getVariable, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editRuntimeInfo({ payload, callback }, { call }) {
      const response = yield call(editRuntimeInfo, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editRuntimeBuildInfo({ payload, callback, handleError, complete, shouldApply }, { call }) {
      let response;
      try {
        response = yield call(editRuntimeBuildInfo, payload, handleError, shouldApply);
        if (response && callback && (!shouldApply || shouldApply())) {
          callback(response);
        }
      } finally {
        if (complete) {
          complete(response);
        }
      }
    },
    *addTag({ payload, callback }, { call }) {
      const response = yield call(addTags, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *deleteTag({ payload, callback }, { call }) {
      const response = yield call(deleteTag, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchTags({ payload, callback }, { call, put }) {
      const response = yield call(getTags, payload);
      if (response) {
        yield put({ type: 'saveTags', payload: response.bean });
        if (callback) {
          callback(response.bean);
        }
      }
    },
    *managePod({ payload, callback }, { call }) {
      const response = yield call(managePods, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *telescopic({ payload, callback }, { call }) {
      const response = yield call(TelescopicInfo, payload);
      if (response && callback) {
        callback(response);
      }
    },

    *fetchVisitInfo({ payload, callback, handleError }, { call, put }) {
      const response = yield call(getVisitInfo, payload, handleError);
      if (response) {
        if (callback) {
          callback(response);
        }
        yield put({ type: 'saveVisitInfo', payload: response.bean });
      }
    },
    *fetchPods({ payload, callback, handleError, shouldApply }, { call, put }) {
      const response = yield call(getPods, payload, handleError);
      if (response && (!shouldApply || shouldApply())) {
        yield put({ type: 'savePods', payload: response.list });
        if (callback && (!shouldApply || shouldApply())) {
          callback(response);
        }
      }
    },
    *addScalingRules({ payload, callback }, { call }) {
      const response = yield call(newaddScalingRules, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getScalingRules({ payload, callback }, { call, put }) {
      const response = yield call(getScalingRules, payload);
      if (response) {
        yield put({ type: 'saveScalingRules', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
    },
    *changeScalingRules({ payload, callback }, { call }) {
      const response = yield call(editScalingRules, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getScalingRecord({ payload, callback }, { call }) {
      const response = yield call(queryScalingRecord, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchExtendInfo({ payload, handleError }, { call, put }) {
      const response = yield call(getExtendInfo, payload, handleError);
      if (response) {
        yield put({ type: 'saveExtendInfo', payload: response.bean });
      }
    },
    *editName({ payload, callback }, { call }) {
      const response = yield call(editName, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchLogContent({ payload, callback }, { call }) {
      const response = yield call(fetchLogContent, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchComponentBuildDetail({ payload, callback, handleError, shouldApply }, { call }) {
      const active = () => {
        if (shouldApply === undefined) return true;
        try {
          return typeof shouldApply === 'function' && Boolean(shouldApply());
        } catch (_) {
          return false;
        }
      };
      if (!active()) return;
      const readError =
        shouldApply !== undefined && typeof handleError === 'function'
          ? err => {
              if (active()) handleError(err);
            }
          : handleError;
      const response = yield call(getComponentBuildDetail, payload, readError);
      if (!active()) return;
      if (response && callback) {
        callback(response);
      }
    },
    *fetchDetail({ payload, callback, handleError, shouldApply }, { call, put }) {
      const active = () => {
        if (shouldApply === undefined) return true;
        try { return typeof shouldApply === 'function' && Boolean(shouldApply()); } catch (_) { return false; }
      };
      if (!active()) return;
      const readError = shouldApply !== undefined && typeof handleError === 'function'
        ? error => { if (active()) handleError(error); } : handleError;
      const response = yield call(getDetail, payload, readError);
      if (!active()) return;
      if (response) {
        captureMeaningfulActive('view_app', buildAppControlProperties(payload));
        const detail = response.bean || {};
        const statusInfo = detail.status || {};
        if (active() && isRunningStatus(statusInfo.status || detail.service_status || detail.cur_status)) {
          markFirstDeploySuccessOnce(buildAppControlProperties(payload, {
            app_alias: payload && (payload.app_alias || payload.service_alias || (detail.service && detail.service.service_alias)),
            action_type: 'first_app_deploy',
            stage: 'detail_running',
            deploy_type: getDeployType({ source_type: detail.service && detail.service.service_source })
          }));
        }
        if (!active()) return;
        yield put({ type: 'saveDetail', payload: response.bean });
        if (callback && active()) {
          callback(response.bean);
        }
      }
    },
    *fetchComponentState({ payload, callback, handleError }, { call }) {
      const response = yield call(getComponentState, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *createService({ payload, callback, handleError }, { call }) {
      const response = yield call(createService, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchApps({ payload }, { call, put }) {
      const response = yield call(getGroupApps, payload);
      if (response) {
        yield put({ type: 'saveApps', payload: response.list });
      }
    },
    *fetchPorts({ payload, callback }, { call, put }) {
      const appAlias = payload.app_alias || payload.service_alias || '';
      const requestGeneration = ++portsRequestSequence;
      yield put({
        type: 'preparePorts',
        payload: { appAlias, requestGeneration }
      });
      const response = yield call(getPorts, payload);
      if (response) {
        yield put({
          type: 'savePorts',
          payload: {
            appAlias,
            requestGeneration,
            ports: response.list || []
          }
        });
        callback && callback(response);
      }
    },
    *deletePort({ payload, callback }, { call }) {
      const response = yield call(deletePort, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *changeProtocol({ payload, callback }, { call }) {
      const response = yield call(changePortProtocal, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *openPortOuter({ payload, callback }, { call }) {
      const response = yield call(openPortOuter, payload);
      if (response && callback) {
        callback(response);
      }
    },
    // * onlyOpenPortOuter({ payload, callback }, { call }) {
    //   const response = yield call(onlyOpenPortOuter, payload);
    //   if (response) {
    //     callback && callback(response);
    //   }
    // },
    *openExternalPort({ payload, callback }, { call }) {
      const response = yield call(openExternalPort, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *closePortOuter({ payload, callback }, { call }) {
      const response = yield call(closePortOuter, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *openPortInner({ payload, callback }, { call }) {
      const response = yield call(openPortInner, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *closePortInner({ payload, callback }, { call }) {
      const response = yield call(closePortInner, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *bindDomain({ payload, callback }, { call }) {
      captureAppOperation('bind_domain', 'started', buildAppControlProperties(payload));
      const response = yield call(bindDomain, payload, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('bind_domain', payload, response);
      } else {
        trackOperationFailed('bind_domain', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *unbindDomain({ payload, callback }, { call }) {
      const response = yield call(unbindDomain, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editPortAlias({ payload, callback }, { call }) {
      const response = yield call(editPortAlias, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *addPort({ payload, callback }, { call }) {
      const response = yield call(addPort, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *moveGroup({ payload, callback }, { call }) {
      const response = yield call(moveGroup, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getBuildInformation({ payload, callback, handleError }, { call }) {
      const response = yield call(getBuildInformation, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *deleteVariable({ payload, callback }, { call }) {
      const response = yield call(deleteVariable, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchCertificates({ payload, callback }, { call, put }) {
      const response = yield call(getCertificates, payload);
      if (response) {
        yield put({ type: 'saveCertificates', payload: response.list });
        if (callback) {
          callback(response);
        }
      }
    },
    *addCertificate({ payload, callback }, { call }) {
      const response = yield call(addCertificate, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchInnerEnvs({ payload, callback }, { call, put }) {
      const response = yield call(getInnerEnvs, payload);
      if (response) {
        yield put({ type: 'saveInnerEnvs', payload: response.list });
        if (callback) {
          callback(response);
        }
      }
    },
    *addInnerEnvs({ payload, callback }, { call }) {
      captureAppOperation('env_change', 'started', buildAppControlProperties(payload, { stage: 'inner_env' }));
      const response = yield call(addInnerEnvs, payload, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('env_change', payload, response);
      } else {
        trackOperationFailed('env_change', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *fetchOuterEnvs({ payload, callback }, { call, put }) {
      const response = yield call(getOuterEnvs, payload);
      if (response) {
        if (callback) {
          callback(response);
        }
        yield put({ type: 'saveOuterEnvs', payload: response.list });
      }
    },
    *fetchRelationOuterEnvs({ payload, callback }, { call, put }) {
      const response = yield call(getOuterEnvs, payload);
      if (response) {
        if (callback) {
          callback(response);
        }
        yield put({ type: 'saveRelationOuterEnvs', payload: response.list });
      }
    },
    *addOuterEnvs({ payload, callback }, { call }) {
      captureAppOperation('env_change', 'started', buildAppControlProperties(payload, { stage: 'outer_env' }));
      const response = yield call(addOuterEnvs, payload, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('env_change', payload, response);
      } else {
        trackOperationFailed('env_change', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *deleteEnvs({ payload, callback }, { call }) {
      const response = yield call(deleteEvns, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *putTransfer({ payload, callback }, { call }) {
      const response = yield call(putTransfer, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getInstanceList({ payload, callback }, { call }) {
      const response = yield call(getInstanceList, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *deleteInstanceList({ payload, callback }, { call }) {
      const response = yield call(deleteInstanceList, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *modifyInstanceList({ payload, callback }, { call }) {
      const response = yield call(modifyInstanceList, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *addInstanceList({ payload, callback }, { call }) {
      const response = yield call(addInstanceList, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editUpDatekey({ payload, callback }, { call }) {
      const response = yield call(editUpDatekey, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getHealthList({ payload, callback }, { call }) {
      const response = yield call(getHealthList, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editorHealthList({ payload, callback }, { call }) {
      const response = yield call(editorHealthList, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editEvns({ payload, callback }, { call }) {
      captureAppOperation('env_change', 'started', buildAppControlProperties(payload, { stage: 'edit_env' }));
      const response = yield call(editEvns, payload, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('env_change', payload, response);
      } else {
        trackOperationFailed('env_change', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *fetchStartProve({ payload, callback }, { call }) {
      const response = yield call(editEvns, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchRunningProbe({ payload, callback }, { call, put }) {
      const response = yield call(getRunningProbe, payload);
      if (response) {
        if (callback) {
          callback(response);
        }
        yield put({ type: 'saveRunningProbe', payload: response.bean });
      }
    },
    *fetchStartProbe({ payload }, { call, put }) {
      const response = yield call(getStartProbe, payload);
      if (response) {
        yield put({ type: 'saveStartProbe', payload: response.bean });
      }
    },
    *addStartProbe({ payload, callback }, { call }) {
      const response = yield call(addStartProbe, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *addRunProbe({ payload, callback }, { call }) {
      const response = yield call(addRunningProbe, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editStartProbe({ payload, callback }, { call }) {
      const response = yield call(editStartProbe, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editRunProbe({ payload, callback }, { call }) {
      const response = yield call(editRunningProbe, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchBaseInfo({ payload }, { call, put }) {
      const response = yield call(getBaseInfo, payload);
      if (response) {
        captureMeaningfulActive('view_app', buildAppControlProperties(payload));
        yield put({ type: 'saveBaseInfo', payload: response.bean });
      }
    },
    *deleteMnt({ payload, callback }, { call }) {
      const response = yield call(deleteMnt, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchVolumes({ payload, callback, shouldApply }, { call, put }) {
      const response = yield call(getVolumes, payload);
      if (response && (!shouldApply || shouldApply())) {
        yield put({
          type: 'saveVolumes',
          payload: response.list || []
        });
        if (callback && (!shouldApply || shouldApply())) {
          callback(response);
        }
      }
    },
    *fetchVMDiskLayout({ payload, callback, shouldApply, handleError }, { call, put }) {
      const response = yield call(getVMDisks, payload, handleError);
      if (response && (!shouldApply || shouldApply())) {
        yield put({
          type: 'saveVMDiskLayout',
          payload: {
            list: response.list || [],
            serviceAlias: payload?.app_alias || ''
          }
        });
        if (callback && (!shouldApply || shouldApply())) {
          callback(response);
        }
      }
    },
    *updateVMDiskLayout({ payload, callback }, { call }) {
      const response = yield call(saveVMDiskLayout, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchVolumeOpts({ payload, callback }, { call }) {
      const response = yield call(getVolumeOpts, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *addVolume({ payload, callback }, { call }) {
      captureAppOperation('storage_mount', 'started', buildAppControlProperties(payload));
      const response = yield call(addVolume, payload, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('storage_mount', payload, response);
      } else {
        trackOperationFailed('storage_mount', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *editorVolume({ payload, callback }, { call }) {
      const response = yield call(editorVolume, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *deleteVolume({ payload, callback, handleError }, { call }) {
      const response = yield call(deleteVolume, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchPerformanceAnalysis({ payload, callback }, { call }) {
      const response = yield call(getPerformanceAnalysis, payload);
      if (callback) {
        callback(response);
      }
    },
    // 响应时间
    *fetchRequestTime({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppRequestTime, payload);
      if (response) {
        yield put({ type: 'saveRequestTime', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 响应时间
    *fetchRequestTimeRange({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppRequestTimeRange, payload);
      if (response) {
        yield put({ type: 'saveRequestTimeRange', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 吞吐率
    *fetchRequest({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppRequest, payload);
      if (response) {
        yield put({ type: 'saveRequest', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 吞吐率
    *fetchRequestRange({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppRequestRange, payload);

      if (response) {
        yield put({ type: 'saveRequestRange', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 磁盘使用量
    *fetchDisk({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppDisk, payload);
      if (response) {
        yield put({ type: 'saveAppDisk', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 内存使用量
    *fetchMemory({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppMemory, payload);
      if (response) {
        yield put({ type: 'saveAppMemory', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 在线人数
    *fetchOnlineNumber({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppOnlineNumber, payload);
      if (response) {
        yield put({ type: 'saveOnlineNumber', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 在线人数
    *fetchOnlineNumberRange({ payload, callback, complete }, { call, put }) {
      const response = yield call(getAppOnlineNumberRange, payload);
      if (response) {
        yield put({ type: 'saveOnlineNumberRange', payload: response.bean });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 获取分支
    *fetchBranch({ payload, callback, complete }, { call, put }) {
      const response = yield call(getCodeBranch, payload);
      if (response) {
        yield put({ type: 'saveBranch', payload: response.list });
        if (callback) {
          callback(response);
        }
      }
      if (complete) {
        complete();
      }
    },
    // 设置分支
    *setBranch({ payload, callback, complete }, { call }) {
      const response = yield call(setCodeBranch, payload);
      if (response && callback) {
        callback(response);
      }
      if (complete) {
        complete();
      }
    },
    // 设置用户权限
    *setMemberAction({ payload, callback }, { call }) {
      const response = yield call(setMemberAction, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *fetchMember({ payload }, { call, put }) {
      const response = yield call(getMembers, payload);
      if (response) {
        yield put({ type: 'saveMember', payload: response.list });
      }
    },
    *fetchpermsMember({ payload, callback }, { call }) {
      const response = yield call(getMembers, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getPermissions({ payload, callback }, { call }) {
      const response = yield call(getPermissions, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *deleteMember({ payload, callback }, { call }) {
      const response = yield call(deleteMember, payload);

      if (response && callback) {
        callback(response);
      }
    },
    *getVariableList({ payload, callback, handleError }, { call }) {
      const response = yield call(getVariableList, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *editMemberAction({ payload, callback }, { call }) {
      const response = yield call(editMemberAction, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *deleteApp({ payload, callback, handleError }, { call }) {
      const response = yield call(deleteApp, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *getMultipleModulesInfo({ payload, callback }, { call }) {
      const response = yield call(getMultipleModulesInfo, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *putAutoDeploySecret({ payload, callback }, { call }) {
      const response = yield call(putAutoDeploySecret, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *putAutoDeployCommand({ payload, callback }, { call }) {
      const response = yield call(putAutoDeployCommand, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *putMirrorCommand({ payload, callback }, { call }) {
      const response = yield call(putMirrorCommand, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getAppBuidSource({ payload, callback, handleError }, { call }) {
      const response = yield call(getAppBuidSource, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *getLanguage({ payload, callback }, { call }) {
      const response = yield call(getLanguage, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *putLanguage({ payload, callback }, { call }) {
      const response = yield call(putLanguage, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getTagInformation({ payload, callback }, { call }) {
      const response = yield call(getTagInformation, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *putAppBuidSource({ payload, callback }, { call }) {
      const response = yield call(putAppBuidSource, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *updateComponentDeployType({ payload, callback }, { call }) {
      const response = yield call(updateComponentDeployType, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *changeApplicationState({ payload, callback }, { call, put }) {
      const response = yield call(changeApplicationState, payload);
      yield put({
        type: 'saveBuild_upgrade',
        build_upgrade: response.bean.build_upgrade
      });
      if (response && callback) {
        callback(response);
      }
    },
    *updateServiceName({ payload, callback }, { call }) {
      const response = yield call(updateServiceName, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *vmPause({ payload, callback, handleError }, { call }) {
      try {
        const response = yield call(vmPause, payload);
        if (response && callback) {
          callback(response);
        }
      } catch (e) {
        if (handleError) {
          handleError(e);
        }
      }
    },
    *getComponentNames({ payload, callback }, { call }) {
      const response = yield call(getComponentNames, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *getReverseDependency({ payload, callback }, { call }) {
      const response = yield call(getReverseDependency, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *addReverseDependency({ payload, callback }, { call }) {
      const response = yield call(addReverseDependency, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *determineStorageType({ payload, callback, handleError }, { call }) {
      const response = yield call(determineStorageType, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *getListFiles({ payload, callback, handleError }, { call }) {
      const response = yield call(getListFiles, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    *fileTransfer({ payload, callback, onError }, { call }) {
      try {
        const response = yield call(payload.kind === 'upload' ? uploadFileTransfers : prepareFileDownload, payload);
        if (callback) callback(response);
      } catch (error) {
        if (onError) onError(error);
      }
    },
    *fileManager({ payload, callback, onError }, { call }) {
      try {
        const response = yield call(fileManagerRequest, payload);
        if (callback) callback(response);
      } catch (error) {
        if (onError) onError(error);
      }
    },
    *getKubernetes({ payload, callback }, { call }) {
      const response = yield call(getKubernetes, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *addKubernetes({ payload, callback }, { call }) {
      const response = yield call(addKubernetes, payload);
      if (response && callback) {
        callback(response);
      }
    },
    *editKubernetes({ payload, callback }, { call }) {
      const response = yield call(editKubernetes, payload);
      if (response && callback) {
        callback(response);
      }
    },
    // 组件批量操作
    *batchOperation({ payload, callback, handleError }, { call }) {
      const refreshTopology = captureTopologyOperation(payload);
      captureAppOperation(payload && payload.action ? payload.action : 'batch_operation', 'started', buildAppControlProperties(payload));
      const operation = payload && payload.action ? payload.action : 'batch_operation';
      let response;
      try {
        response = yield call(batchOperation, payload, handleError, REQUEST_TELEMETRY_OPTIONS);
      } catch (error) {
        trackOperationFailed(operation, payload, error);
        throw error;
      }
      refreshTopology(response);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded(operation, payload, response);
      } else {
        trackOperationFailed(operation, payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *horizontal({ payload, callback, handleError }, { call }) {
      captureAppOperation('scale_horizontal', 'started', buildAppControlProperties(payload));
      const response = yield call(horizontal, payload, handleError, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('scale_horizontal', payload, response);
      } else {
        trackOperationFailed('scale_horizontal', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *vertical({ payload, callback, handleError }, { call }) {
      captureAppOperation('scale_vertical', 'started', buildAppControlProperties(payload));
      const response = yield call(vertical, payload, handleError, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('scale_vertical', payload, response);
      } else {
        trackOperationFailed('scale_vertical', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    *newVertical({ payload, callback, handleError }, { call }) {
      captureAppOperation('scale_vertical', 'started', buildAppControlProperties(payload));
      const response = yield call(newVertical, payload, handleError, REQUEST_TELEMETRY_OPTIONS);
      if (response && !isRequestFailure(response)) {
        trackOperationSucceeded('scale_vertical', payload, response);
      } else {
        trackOperationFailed('scale_vertical', payload, response);
      }
      if (response && !isRequestFailure(response) && callback) {
        callback(response);
      }
    },
    // 源码扫描 - 开启代码扫描
    *enableSourceCodeScan({ payload, callback, handleError }, { call }) {
      const response = yield call(enableSourceCodeScan, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    // 源码扫描 - 获取扫描状态
    *getSourceCodeScanStatus({ payload, callback, handleError }, { call }) {
      const response = yield call(getSourceCodeScanStatus, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
    // 源码扫描 - 关闭代码扫描
    *disableSourceCodeScan({ payload, callback, handleError }, { call }) {
      const response = yield call(disableSourceCodeScan, payload, handleError);
      if (response && callback) {
        callback(response);
      }
    },
  },
  reducers: {
    clearMembers(state) {
      return {
        ...state,
        members: []
      };
    },
    saveMember(state, action) {
      return {
        ...state,
        members: action.payload
      };
    },
    saveVisitInfo(state, action) {
      return {
        ...state,
        visitInfo: action.payload
      };
    },
    clearVisitInfo(state) {
      return {
        ...state,
        visitInfo: null
      };
    },
    clearPods(state) {
      return {
        ...state,
        pods: {}
      };
    },
    savePods(state, action) {
      return {
        ...state,
        pods: action.payload
      };
    },
    clearExtendInfo(state) {
      return {
        ...state,
        extendInfo: null
      };
    },
    saveExtendInfo(state, action) {
      return {
        ...state,
        extendInfo: action.payload
      };
    },
    saveScalingRules(state, action) {
      return {
        ...state,
        scalingRules: action.payload
      };
    },
    saveBranch(state, action) {
      return {
        ...state,
        codeBranch: action.payload
      };
    },
    saveApps(state, action) {
      return {
        ...state,
        apps: action.payload
      };
    },
    clearPorts(state) {
      return clearComponentPortsState(state);
    },
    preparePorts(state, action) {
      return prepareComponentPortsState(
        state,
        action.payload.appAlias,
        action.payload.requestGeneration
      );
    },
    savePorts(state, action) {
      return saveComponentPortsState(state, action.payload);
    },
    clearInnerEnvs(state) {
      return {
        ...state,
        innerEnvs: []
      };
    },
    saveInnerEnvs(state, action) {
      return {
        ...state,
        innerEnvs: action.payload
      };
    },
    clearOuterEnvs(state) {
      return {
        ...state,
        outerEnvs: []
      };
    },
    saveOuterEnvs(state, action) {
      return {
        ...state,
        outerEnvs: action.payload
      };
    },
    clearRelationOuterEnvs(state) {
      return {
        ...state,
        relationOuterEnvs: []
      };
    },
    saveRelationOuterEnvs(state, action) {
      return {
        ...state,
        relationOuterEnvs: action.payload
      };
    },
    clearRunningProbe(state) {
      return {
        ...state,
        runningProbe: {}
      };
    },
    saveRunningProbe(state, action) {
      return {
        ...state,
        runningProbe: action.payload
      };
    },
    clearStartProbe(state) {
      return {
        ...state,
        startProbe: {}
      };
    },
    saveStartProbe(state, action) {
      return {
        ...state,
        startProbe: action.payload
      };
    },
    saveBaseInfo(state, action) {
      return {
        ...state,
        baseInfo: action.payload
      };
    },
    clearVolumes(state) {
      return {
        ...state,
        volumes: []
      };
    },
    clearVMDiskLayout(state) {
      return {
        ...state,
        vmDisks: [],
        vmDisksServiceAlias: ''
      };
    },
    saveVolumes(state, action) {
      return {
        ...state,
        volumes: action.payload
      };
    },
    saveVMDiskLayout(state, action) {
      const payload = action.payload;
      if (Array.isArray(payload)) {
        return {
          ...state,
          vmDisks: payload
        };
      }
      return {
        ...state,
        vmDisks: (payload && payload.list) || [],
        vmDisksServiceAlias: (payload && payload.serviceAlias) || ''
      };
    },
    saveCertificates(state, action) {
      return {
        ...state,
        certificates: action.payload
      };
    },
    clearRequesTime(state) {
      return {
        ...state,
        requestTime: {}
      };
    },
    saveRequestTime(state, action) {
      return {
        ...state,
        requestTime: action.payload
      };
    },
    clearRequesTimeRange(state) {
      return {
        ...state,
        requestTimeRange: {}
      };
    },
    saveRequestTimeRange(state, action) {
      return {
        ...state,
        requestTimeRange: action.payload
      };
    },
    clearAppDisk(state) {
      return {
        ...state,
        appDisk: {}
      };
    },
    saveAppDisk(state, action) {
      return {
        ...state,
        appDisk: action.payload
      };
    },
    clearAppMemory(state) {
      return {
        ...state,
        appMemory: {}
      };
    },
    saveAppMemory(state, action) {
      return {
        ...state,
        appMemory: action.payload
      };
    },
    clearRequest(state) {
      return {
        ...state,
        appRequest: {}
      };
    },
    saveRequest(state, action) {
      return {
        ...state,
        appRequest: action.payload
      };
    },
    clearRequestRange(state) {
      return {
        ...state,
        appRequestRange: {}
      };
    },
    saveRequestRange(state, action) {
      return {
        ...state,
        appRequestRange: action.payload
      };
    },
    clearOnlineNumber(state) {
      return {
        ...state,
        onlineNumber: {}
      };
    },
    saveOnlineNumber(state, action) {
      return {
        ...state,
        onlineNumber: action.payload
      };
    },
    clearOnlineNumberRange(state) {
      return {
        ...state,
        onlineNumberRange: {}
      };
    },
    saveOnlineNumberRange(state, action) {
      return {
        ...state,
        onlineNumberRange: action.payload
      };
    },
    clearDetail(state) {
      return {
        ...state,
        appDetail: {}
      };
    },
    saveTags(state, action) {
      return {
        ...state,
        tags: action.payload
      };
    },
    clearTags(state) {
      return {
        ...state,
        tags: null
      };
    },
    saveDetail(state, action) {
      return {
        ...state,
        appDetail: action.payload
      };
    },
    saveBuild_upgrade(state, action) {
      return {
        ...state,
        build_upgrade: action.build_upgrade
      };
    }
  }
};
