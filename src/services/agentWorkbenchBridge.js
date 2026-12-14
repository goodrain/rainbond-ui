import cookie from '../utils/cookie';

function bridgeError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code || 'workbench_request_failed';
  return error;
}

function unwrapConsoleBean(res) {
  if (!res || typeof res !== 'object') return {};
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
    if (res.data.bean !== undefined) return res.data.bean || {};
    return res.data;
  }
  if (res.bean !== undefined) return res.bean || {};
  return res;
}

function unwrapConsoleList(res) {
  if (!res || typeof res !== 'object') return [];
  if (res.data && typeof res.data === 'object' && Array.isArray(res.data.list)) {
    return res.data.list;
  }
  if (Array.isArray(res.list)) return res.list;
  if (Array.isArray(res.data)) return res.data;
  return [];
}

function buildComponentMetricQuery(value) {
  if (value.query) return { query: value.query, disableAutoLabel: Boolean(value.disableAutoLabel) };
  const kind = value.kind || 'memory';
  const namespace = value.namespace || '';
  const k8sApp = value.k8sApp || value.k8s_app || '';
  const k8sComponent = value.k8sComponentName || value.k8s_component_name || '';
  const isKB = value.extendMethod === 'kubeblocks_component' || value.extend_method === 'kubeblocks_component';

  if (namespace && k8sComponent) {
    const podSelector = isKB
      ? `namespace="${namespace}",pod=~"^${k8sComponent}-.*",container!=""`
      : k8sApp
      ? `pod=~".*${k8sApp}-${k8sComponent}.*",container="${k8sComponent}",namespace="${namespace}"`
      : `pod=~".*${k8sComponent}.*",namespace="${namespace}",container!=""`;
    const netSelector = isKB
      ? `namespace="${namespace}",pod=~"^${k8sComponent}-.*"`
      : k8sApp
      ? `pod=~".*${k8sApp}-${k8sComponent}.*",namespace="${namespace}"`
      : `pod=~".*${k8sComponent}.*",namespace="${namespace}"`;
    if (kind === 'cpu') {
      return {
        query: `sum(irate(container_cpu_usage_seconds_total{${podSelector}}[5m])) * 1000`,
        disableAutoLabel: true
      };
    }
    if (kind === 'network') {
      return {
        query: `sum(rate(container_network_receive_bytes_total{${netSelector}}[1m])) / 1024`,
        disableAutoLabel: true
      };
    }
    return {
      query: `sum(container_memory_rss{${podSelector}}) / 1024 / 1024`,
      disableAutoLabel: true
    };
  }

  const serviceId = value.serviceId || value.service_id || '';
  if (kind === 'cpu') {
    return {
      query: `sum(irate(container_cpu_usage_seconds_total{service_id="${serviceId}"}[5m])) * 1000`,
      disableAutoLabel: false
    };
  }
  if (kind === 'network') {
    return {
      query: `sum(rate(container_network_receive_bytes_total{service_id="${serviceId}"}[1m])) / 1024`,
      disableAutoLabel: false
    };
  }
  return {
    query: `sum(container_memory_rss{service_id="${serviceId}"}) / 1024 / 1024`,
    disableAutoLabel: false
  };
}

export function createAgentWorkbenchBridge({
  regionName,
  pluginName,
  readUser,
  isActive,
  fetchImpl = fetch
}) {
  const agentBase = `/console/regions/${encodeURIComponent(
    regionName
  )}/backend/plugins/${encodeURIComponent(pluginName)}/api/v1/copilot`;

  const owner = () => {
    const user = readUser() || {};
    return JSON.stringify([user.user_id, user.enterprise_id]);
  };
  const identity = owner();
  const valid = () => isActive() && owner() === identity;
  const check = () => {
    if (!valid()) {
      throw bridgeError(
        'The current Agent context has changed',
        401,
        'context_changed'
      );
    }
  };
  const scoped = (value) => {
    check();
    const scope = (value && (value.scope || value)) || {};
    if (scope.region_name && scope.region_name !== regionName) {
      throw bridgeError('Region mismatch', 409, 'scope_mismatch');
    }
    const user = readUser() || {};
    return {
      enterpriseId: scope.enterprise_id || scope.enterpriseId || user.enterprise_id || '',
      teamId: scope.team_id || scope.teamId || '',
      teamName: scope.team_name || scope.teamName || '',
      regionName,
      appId: String(scope.app_id || scope.appId || '')
    };
  };
  const headers = (teamName) => {
    const token = cookie.get('token');
    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Region-Name': regionName,
      ...(teamName ? { 'X-Team-Name': teamName } : {}),
      ...(token ? { Authorization: `GRJWT ${token}` } : {})
    };
  };

  const pendingReads = new Map();
  const dedup = async (key, operation) => {
    check();
    if (pendingReads.has(key)) return pendingReads.get(key);
    const pending = Promise.resolve().then(operation);
    pendingReads.set(key, pending);
    pending
      .finally(() => {
        if (pendingReads.get(key) === pending) pendingReads.delete(key);
      })
      .catch(() => {});
    return pending;
  };

  const fetchJson = async (method, url, teamName, body) => {
    check();
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        credentials: 'include',
        headers: headers(teamName),
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
    } catch {
      throw bridgeError('Could not connect to Rainbond Console', 0, 'network_error');
    }
    const result =
      response.status === 204 ? {} : await response.json().catch(() => ({}));
    check();
    if (!response.ok || result.code >= 400 || result.status_code >= 400) {
      const detail = result.error || {};
      throw bridgeError(
        detail.message || result.msg_show || result.message || 'Workbench request failed',
        response.status,
        detail.code || result.error || 'workbench_request_failed'
      );
    }
    return result;
  };

  return {
    async getAppTopology(value) {
      const s = scoped(value);
      const url = `/console/teams/${encodeURIComponent(
        s.teamName
      )}/regions/${encodeURIComponent(s.regionName)}/topological?group_id=${encodeURIComponent(
        s.appId
      )}`;
      return dedup(`topo:${url}`, async () => {
        const res = await fetchJson('GET', url, s.teamName);
        return unwrapConsoleBean(res);
      });
    },

    async getAppMeta(value) {
      const s = scoped(value);
      const detailUrl = `/console/teams/${encodeURIComponent(
        s.teamName
      )}/groups/${encodeURIComponent(s.appId)}`;
      const storageUrl = `/console/storage_statistics?tenant_id=${encodeURIComponent(
        s.teamId
      )}&app_id=${encodeURIComponent(s.appId)}&region_name=${encodeURIComponent(
        s.regionName
      )}`;
      const upgradeUrl = `/console/teams/${encodeURIComponent(
        s.teamName
      )}/groups/${encodeURIComponent(s.appId)}/upgradable_num`;
      return dedup(`meta:${detailUrl}`, async () => {
        const [detailRes, storageRes, upgradeRes] = await Promise.all([
          fetchJson('GET', detailUrl, s.teamName).catch(() => ({})),
          fetchJson('GET', storageUrl, s.teamName).catch(() => ({})),
          fetchJson('GET', upgradeUrl, s.teamName).catch(() => ({}))
        ]);
        const detail = unwrapConsoleBean(detailRes);
        const storageBean = unwrapConsoleBean(storageRes);
        const usedStorage =
          storageBean && typeof storageBean.used_storage === 'object'
            ? storageBean.used_storage
            : storageBean && storageBean.value !== undefined
            ? storageBean
            : null;
        const upgradeBean = unwrapConsoleBean(upgradeRes);
        return {
          detail,
          storage: usedStorage,
          upgradableNum: Number(upgradeBean.upgradable_num || 0)
        };
      });
    },

    async getAppGateway(value) {
      const s = scoped(value);
      const httpUrl = `/console/enterprise/${encodeURIComponent(
        s.enterpriseId
      )}/team/${encodeURIComponent(s.teamName)}/app/${encodeURIComponent(
        s.appId
      )}/domain?page=1&page_size=100`;
      const tcpUrl = `/console/enterprise/${encodeURIComponent(
        s.enterpriseId
      )}/team/${encodeURIComponent(s.teamName)}/app/${encodeURIComponent(
        s.appId
      )}/tcpdomain?page=1&page_size=100`;
      const certUrl = `/console/teams/${encodeURIComponent(
        s.teamName
      )}/certificates?page_num=1&page_size=50`;
      return dedup(`gw:${httpUrl}`, async () => {
        const [http, tcp, certs] = await Promise.all([
          fetchJson('GET', httpUrl, s.teamName).catch(() => ({})),
          fetchJson('GET', tcpUrl, s.teamName).catch(() => ({})),
          fetchJson('GET', certUrl, s.teamName).catch(() => ({}))
        ]);
        return {
          http: unwrapConsoleList(http),
          tcp: unwrapConsoleList(tcp),
          certificates: unwrapConsoleList(certs)
        };
      });
    },

    async getComponentMetrics(value) {
      const s = scoped(value);
      const alias = value.serviceAlias || value.service_alias || '';
      if (!alias) return null;
      const end = Math.floor(Date.now() / 1000);
      const span = value.range === '1h' ? 3600 : 900;
      const start = end - span;
      const step = value.range === '1h' ? 120 : 60;
      const { query: rawQuery, disableAutoLabel } = buildComponentMetricQuery(value);
      const query = encodeURIComponent(rawQuery);
      const url = `/console/teams/${encodeURIComponent(
        s.teamName
      )}/apps/${encodeURIComponent(alias)}/monitor/query_range?query=${query}&start=${start}&end=${end}&step=${step}${
        disableAutoLabel ? '&disable_auto_label=true' : ''
      }`;
      return dedup(`metrics:${url}`, async () => {
        const res = await fetchJson('GET', url, s.teamName);
        return unwrapConsoleBean(res);
      });
    },

    async invokeWorkbenchTool(value) {
      const s = scoped(value);
      const url = value.sessionId
        ? `${agentBase}/sessions/${encodeURIComponent(value.sessionId)}/workbench/mcp`
        : `${agentBase}/workbench/mcp`;
      const payload = {
        tool: value.tool,
        args: value.args || {},
        ...(value.sessionId
          ? {}
          : {
              resource_scope: {
                enterprise_id: s.enterpriseId,
                team_id: s.teamId,
                team_name: s.teamName,
                region_name: s.regionName,
                app_id: s.appId
              }
            })
      };
      const res = await fetchJson('POST', url, s.teamName, payload);
      return res.data === undefined ? res : res.data;
    }
  };
}
