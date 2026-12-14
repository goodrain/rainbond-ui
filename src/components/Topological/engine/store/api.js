import { createTopologyPolling } from '../polling';
import { buildScopeNodes, diffScopeNodes, extractOperatorNodes } from '../transform';
import ActionTypes from './action-types';

/**
 * Starts per-instance topology snapshot polling (for both `application` and `access` modes),
 * plus optional monitor polling. All timers, requests, and listeners belong solely to `runtime`.
 */
export function startTopologyPolling(runtime, dispatch) {
  const { bridge } = runtime;

  if (bridge && bridge.weavescope && typeof bridge.weavescope.getNodes === 'function') {
    dispatch({ type: ActionTypes.RECEIVE_NODES_DELTA, delta: bridge.weavescope.getNodes() });
    dispatch({ type: ActionTypes.SET_RECEIVED_NODES_DELTA });
    return;
  }

  let currentUrl = '';
  const getScopeUrl = () => (bridge && bridge.getNodeUrl ? bridge.getNodeUrl() : '');

  const polling = createTopologyPolling({
    getScope: getScopeUrl,
    isVisible: () => (typeof document === 'undefined' ? true : !document.hidden),
    setTimeout: (fn, delay) => runtime.setTimeout(fn, delay),
    clearTimeout: id => runtime.clearTimeout(id),
    request: (url, onSuccess, onError) => {
      if (currentUrl !== url) {
        currentUrl = url;
        runtime.previousNodesById = null;
        runtime.accessAppInfo = [];
      }
      runtime.request({
        url,
        success: res => {
          if (res && Number(res.code) === 200) {
            onSuccess((res.data && res.data.bean) || {});
          } else {
            // Preserve business code errors (e.g., HTTP 200 with code 202 when app deleted/no permission)
            onError(res || new Error('Unexpected topology response'));
          }
        },
        error: err => {
          onError(err);
        }
      });
    },
    onSuccess: bean => {
      if (runtime.isDisposed()) return;
      const groupId = bridge && bridge.getGroupId ? bridge.getGroupId() : undefined;
      const transformed = buildScopeNodes(bean, {
        mode: runtime.mode,
        groupId,
        onNodesEmpty: bridge && bridge.onNodesEmpty
      });
      runtime.accessAppInfo = transformed.accessAppInfo;
      const { delta, nextById } = diffScopeNodes(runtime.previousNodesById, transformed.nodes);
      runtime.previousNodesById = nextById;

      if (delta.add || delta.update || delta.remove) {
        dispatch({ type: ActionTypes.RECEIVE_NODES_DELTA, delta });
      }
      dispatch({ type: ActionTypes.SET_RECEIVED_NODES_DELTA });

      const operators = extractOperatorNodes(bean);
      if (operators.length > 0) {
        dispatch({ type: ActionTypes.OPERATOR_INFO, data: operators });
      }
    },
    onError: () => {
      // Backoff is managed automatically inside createTopologyPolling
    }
  });

  const handleVisibilityChange = () => {
    polling.onVisibilityChange();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  runtime.pollingController = {
    refresh: () => polling.refresh(),
    stop: () => {
      polling.stop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    }
  };

  polling.start();
  startMonitorPolling(runtime, dispatch);
}

export function startMonitorPolling(runtime, dispatch) {
  const getMonitor = runtime.bridge && runtime.bridge.getMonitor;
  if (!getMonitor) return;

  const tick = () => {
    if (runtime.isDisposed()) return;
    if (typeof document !== 'undefined' && document.hidden) {
      runtime.setTimeout(tick, 10000);
      return;
    }
    getMonitor(
      data => {
        if (runtime.isDisposed()) return;
        dispatch({ type: ActionTypes.RECEIVE_NODE_MONITOR, monitor: (data && data.list) || [] });
        runtime.setTimeout(tick, 10000);
      },
      () => {
        if (runtime.isDisposed()) return;
        runtime.setTimeout(tick, 15000);
      }
    );
  };

  tick();
}

export function fetchNodeDetails(runtime, nodeMap, dispatch, serviceAlias) {
  const { bridge } = runtime;
  const obj = nodeMap && typeof nodeMap.last === 'function' ? nodeMap.last() : null;
  const tenantName = bridge && bridge.getTenantName && bridge.getTenantName();
  const region = bridge && bridge.getRegion && bridge.getRegion();
  const groupId = bridge && bridge.getGroupId && bridge.getGroupId();

  dispatch({ type: ActionTypes.TEAM_NAME, tenantName });

  if (!obj || !serviceAlias || !tenantName || !groupId) return;

  const url = obj.id === 'The Internet'
    ? `/console/teams/${tenantName}/${groupId}/outer-service?region=${region}&_=${Date.now()}`
    : `/console/teams/${tenantName}/topological/services/${serviceAlias}?region=${region}&_=${Date.now()}`;

  runtime.request({
    url,
    success: res => {
      if (runtime.isDisposed()) return;
      const bean = (res && res.data && res.data.bean) || {};
      bean.id = obj.id;
      if (obj.id === 'The Internet') {
        bean.cur_status = 'running';
      }
      dispatch({ type: ActionTypes.RECEIVE_NODE_DETAILS, details: bean });
    },
    error: err => {
      if (runtime.isDisposed()) return;
      const status = err && ((err.response && err.response.status) || err.status);
      if (status === 404) {
        dispatch({ type: ActionTypes.RECEIVE_NOT_FOUND, nodeId: obj.id });
      } else {
        dispatch({ type: ActionTypes.RECEIVE_ERROR, errorUrl: url });
      }
    }
  });
}

export function fetchDiskDetails(runtime, dispatch, serviceAlias) {
  const { bridge } = runtime;
  const tenantName = bridge && bridge.getTenantName && bridge.getTenantName();
  const region = bridge && bridge.getRegion && bridge.getRegion();
  if (!serviceAlias || !tenantName) return;

  runtime.request({
    url: `/console/teams/${tenantName}/apps/${serviceAlias}/resource?region=${region}&_=${Date.now()}`,
    success: res => {
      if (runtime.isDisposed()) return;
      dispatch({ type: ActionTypes.DISK_DETAIL, data: (res && res.data && res.data.bean) || {} });
    },
    error: () => {}
  });
}

export function fetchPods(runtime, dispatch, serviceAlias) {
  const { bridge } = runtime;
  const tenantName = bridge && bridge.getTenantName && bridge.getTenantName();
  const region = bridge && bridge.getRegion && bridge.getRegion();
  if (!serviceAlias || !tenantName) return;

  runtime.request({
    url: `/console/teams/${tenantName}/apps/${serviceAlias}/pods?region=${region}&_=${Date.now()}`,
    success: res => {
      if (runtime.isDisposed()) return;
      const pods = (res && res.data && res.data.list && res.data.list.new_pods) || [];
      dispatch({ type: ActionTypes.GET_PODS, data: pods });
      if (pods.length > 0 && pods[0] && pods[0].pod_name) {
        fetchPodContainers(runtime, dispatch, serviceAlias, pods[0].pod_name);
      }
    },
    error: () => {}
  });
}

function fetchPodContainers(runtime, dispatch, serviceAlias, podName) {
  const { bridge } = runtime;
  const tenantName = bridge && bridge.getTenantName && bridge.getTenantName();
  const region = bridge && bridge.getRegion && bridge.getRegion();
  if (!serviceAlias || !tenantName || !podName) return;

  runtime.request({
    url: `/console/teams/${tenantName}/apps/${serviceAlias}/pods/${podName}/detail?region=${region}&_=${Date.now()}`,
    success: res => {
      if (runtime.isDisposed()) return;
      const containers = (res && res.data && res.data.bean && res.data.bean.containers) || [];
      dispatch({ type: ActionTypes.POD_DETAILS, data: containers });
    },
    error: () => {}
  });
}

export function fetchVisitInfo(runtime, dispatch, serviceAlias) {
  const { bridge } = runtime;
  const tenantName = bridge && bridge.getTenantName && bridge.getTenantName();
  const region = bridge && bridge.getRegion && bridge.getRegion();
  if (!serviceAlias || !tenantName) return;

  runtime.request({
    url: `/console/teams/${tenantName}/apps/${serviceAlias}/visit?region=${region}&_=${Date.now()}`,
    success: res => {
      if (runtime.isDisposed()) return;
      const accessInfo = (res && res.data && res.data.bean && res.data.bean.access_info) || [];
      dispatch({ type: ActionTypes.VISIT_INFO, data: accessInfo[0] || {} });
    },
    error: () => {}
  });
}

export function fetchUserPermission(runtime, dispatch) {
  const { bridge } = runtime;
  const tenantName = bridge && bridge.getTenantName && bridge.getTenantName();
  if (!tenantName) return;

  runtime.request({
    url: '/console/users/details',
    success: res => {
      if (runtime.isDisposed()) return;
      dispatch({ type: ActionTypes.USER_PERMISSION, data: (res && res.data && res.data.bean && res.data.bean.teams) || {} });
    },
    error: () => {}
  });
}

export function fetchAccessAppDetails(runtime, nodesMap, dispatch, nodeId) {
  const { bridge } = runtime;
  const tenantName = bridge && bridge.getTenantName && bridge.getTenantName();
  const region = bridge && bridge.getRegion && bridge.getRegion();
  const groupId = bridge && bridge.getGroupId && bridge.getGroupId();
  const appId = nodesMap && typeof nodesMap.getIn === 'function' ? nodesMap.getIn([nodeId, 'app_id']) : undefined;

  // Deduplicated aggregated app component list from latest snapshot
  if (runtime.accessAppInfo && runtime.accessAppInfo.length > 0) {
    const byName = new Map();
    runtime.accessAppInfo.forEach(item => {
      if (item && item.service_cname && !byName.has(item.service_cname)) {
        byName.set(item.service_cname, item);
      }
    });
    const list = Array.from(byName.values());
    if (list.length > 0) {
      dispatch({ type: ActionTypes.NEW_APP_INFO, data: list });
    }
  }

  if (!tenantName || !appId) return;

  if (groupId) {
    runtime.request({
      url: `/console/teams/${tenantName}/groups/${appId}?region=${region}&_=${Date.now()}`,
      success: res => {
        if (runtime.isDisposed()) return;
        dispatch({ type: ActionTypes.APP_MODULE_INFO, data: (res && res.data && res.data.bean) || {} });
      },
      error: () => {}
    });
  }

  runtime.request({
    url: `/console/teams/${tenantName}/groups/${appId}/status?region=${region}&_=${Date.now()}`,
    success: res => {
      if (runtime.isDisposed()) return;
      dispatch({ type: ActionTypes.APP_INFO, data: (res && res.data && res.data.list) || [] });
    },
    error: () => {}
  });

  const visitBase = bridge && bridge.getNodeVisitUrl && bridge.getNodeVisitUrl();
  if (visitBase) {
    runtime.request({
      url: `${visitBase}?group_id=${appId}`,
      success: res => {
        if (runtime.isDisposed() || !res || Number(res.code) !== 200) return;
        const jsonData = (res.data && res.data.bean && res.data.bean.json_data) || {};
        const aliases = [];
        Object.keys(jsonData).forEach(key => {
          const item = jsonData[key];
          if (item && item.cur_status === 'running' && item.is_internet) {
            aliases.push(item.service_alias);
          }
        });
        const uniqueAliases = Array.from(new Set(aliases)).join('-');
        runtime.request({
          url: `/console/teams/${tenantName}/group/service/visit?service_alias=${uniqueAliases}`,
          success: visitRes => {
            if (runtime.isDisposed()) return;
            dispatch({ type: ActionTypes.APP_VISIT_INFO, data: (visitRes && visitRes.data && visitRes.data.list) || [] });
          },
          error: () => {}
        });
      },
      error: () => {}
    });
  }
}
