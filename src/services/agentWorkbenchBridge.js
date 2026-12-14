import cookie from '../utils/cookie';

function bridgeError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code || 'workbench_request_failed';
  return error;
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
        return res.data || res.bean || res;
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
        const [detail, storage, upgrade] = await Promise.all([
          fetchJson('GET', detailUrl, s.teamName).catch(() => ({})),
          fetchJson('GET', storageUrl, s.teamName).catch(() => ({})),
          fetchJson('GET', upgradeUrl, s.teamName).catch(() => ({}))
        ]);
        return {
          detail: detail.bean || detail.data || detail,
          storage: storage.bean || storage.data || null,
          upgradableNum: Number((upgrade.bean || {}).upgradable_num || 0)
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
          fetchJson('GET', httpUrl, s.teamName).catch(() => ({ list: [] })),
          fetchJson('GET', tcpUrl, s.teamName).catch(() => ({ list: [] })),
          fetchJson('GET', certUrl, s.teamName).catch(() => ({ list: [] }))
        ]);
        return {
          http: http.list || [],
          tcp: tcp.list || [],
          certificates: certs.list || []
        };
      });
    },

    async getComponentMetrics(value) {
      const s = scoped(value);
      const alias = value.serviceAlias || value.service_alias || '';
      const end = Math.floor(Date.now() / 1000);
      const span = value.range === '1h' ? 3600 : 900;
      const start = end - span;
      const step = value.range === '1h' ? 120 : 60;
      const query = encodeURIComponent(
        value.query || `sum(container_memory_working_set_bytes{service_id="${value.serviceId || ''}"})`
      );
      const url = `/console/teams/${encodeURIComponent(
        s.teamName
      )}/apps/${encodeURIComponent(alias)}/monitor/query_range?query=${query}&start=${start}&end=${end}&step=${step}`;
      return dedup(`metrics:${url}`, async () => {
        const res = await fetchJson('GET', url, s.teamName);
        return res.bean || res.data || res;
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
