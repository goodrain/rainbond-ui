import cookie from '../utils/cookie';
import { fetchMyTeams, getTeamAppList } from './api';
import { addGroup, getGroupDetail } from './application';
import { subscribeToRunEvents } from './agentStream';

function bridgeError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code || 'agent_request_failed';
  return error;
}

function serviceData(response) {
  if (
    !response ||
    response.code >= 400 ||
    response.business_code >= 400 ||
    response.status_code >= 400
  ) {
    throw bridgeError(
      (response && response.msg_show) || 'Could not load Rainbond resources'
    );
  }
  return response;
}

export function createAgentChatBridge({
  regionName,
  pluginName,
  readUser,
  isActive,
  onSelect,
  fetchImpl = fetch
}) {
  const base = `/console/regions/${encodeURIComponent(
    regionName
  )}/backend/plugins/${encodeURIComponent(pluginName)}/api/v1/copilot`;
  const owner = () => {
    const user = readUser() || {};
    return JSON.stringify([user.user_id, user.enterprise_id]);
  };
  const identity = owner();
  const valid = () => isActive() && owner() === identity;
  const check = () => {
    if (!valid())
      throw bridgeError(
        'The current Agent context has changed',
        401,
        'context_changed'
      );
  };
  const scoped = (value) => {
    check();
    const scope = (value && (value.scope || value)) || {};
    if (scope.region_name && scope.region_name !== regionName)
      throw bridgeError('Region mismatch', 409, 'scope_mismatch');
    return { teamName: scope.team_name || scope.teamName || '', regionName };
  };
  const headers = (value, stream = false) => {
    const scope = scoped(value);
    const token = cookie.get('token');
    return {
      Accept: stream ? 'text/event-stream' : 'application/json',
      'Content-Type': 'application/json',
      'X-Region-Name': regionName,
      ...(scope.teamName ? { 'X-Team-Name': scope.teamName } : {}),
      ...(token ? { Authorization: `GRJWT ${token}` } : {})
    };
  };
  const read = async (operation) => {
    check();
    let response;
    try {
      response = serviceData(await operation());
    } catch (error) {
      throw bridgeError(
        (error && error.msg_show) || 'Could not load Rainbond resources'
      );
    }
    check();
    return response;
  };
  const performRequest = async (method, path, value, body) => {
    check();
    let response;
    try {
      response = await fetchImpl(base + path, {
        method,
        credentials: 'include',
        headers: headers(value),
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
    } catch {
      throw bridgeError('Could not connect to the Agent', 0, 'network_error');
    }
    const result =
      response.status === 204 ? {} : await response.json().catch(() => ({}));
    check();
    if (!response.ok) {
      const detail = result.error || {};
      const error = bridgeError(
        response.status >= 500
          ? 'The Agent is temporarily unavailable'
          : detail.message || result.message || 'Agent request failed',
        response.status,
        detail.code || result.error
      );
      if (result.current_run) error.currentRun = result.current_run;
      throw error;
    }
    return result.data === undefined ? result : result.data;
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
  const request = (method, path, value, body) =>
    method === 'GET'
      ? dedup(JSON.stringify([path, value]), () =>
          performRequest(method, path, value, body)
        )
      : performRequest(method, path, value, body);
  const sessionPath = (value) =>
    `/sessions/${encodeURIComponent(value.sessionId)}`;
  const application = (item, team) => ({
    enterprise_id: String((readUser() || {}).enterprise_id || ''),
    team_id: String(item.tenant_id || item.team_id || team.team_id),
    team_name: team.team_name,
    region_name: regionName,
    app_id: String(item.app_id || item.group_id || item.ID),
    app_name:
      item.app_name ||
      item.group_name ||
      String(item.app_id || item.group_id || item.ID)
  });

  const capabilities = {
    getCapabilities: () => request('GET', '/capabilities'),
    getModelCatalog: value => request('GET', '/models', value),
    getModelPreference: value => request('GET', '/model-preference', value),
    setModelPreference: value => request('PUT', '/model-preference', value, value.patch),
    getModelSelection: value => request('GET', `${sessionPath(value)}/model-selection`, value),
    setModelSelection: value => request('PUT', `${sessionPath(value)}/model-selection`, value, value.patch),
    getApprovalMode: value => request('GET', `${sessionPath(value)}/approval-mode`, value),
    setApprovalMode: value => request('PUT', `${sessionPath(value)}/approval-mode`, value, value.patch),
    async listTeams({ query = '' } = {}) {
      const response = await read(() =>
        fetchMyTeams({
          enterprise_id: (readUser() || {}).enterprise_id,
          name: query,
          agent_should_apply: valid
        })
      );
      return (response.list || [])
        .filter((team) => {
          const regions = team.region_list || team.region || [];
          return (Array.isArray(regions) ? regions : [regions]).some(
            (region) =>
              (typeof region === 'string'
                ? region
                : region.region_name || region.team_region_name) === regionName
          );
        })
        .map((team) => ({
          team_id: String(team.team_id || team.tenant_id),
          team_name: team.team_name || team.tenant_name,
          team_alias: team.team_alias || team.tenant_alias || team.team_name
        }));
    },
    async listApplications({ team, query = '', page = 1, pageSize = 20 }) {
      const resourceScope = scoped({ teamName: team.team_name });
      const response = await read(() =>
        getTeamAppList({
          team_name: team.team_name,
          page,
          page_size: pageSize,
          query,
          agent_scope: resourceScope,
          agent_should_apply: valid
        })
      );
      return {
        items: (response.list || []).map((item) => application(item, team)),
        total: Number((response.bean || {}).total || 0)
      };
    },
    async listAllApplications({ team, query = '', pageSize = 100 } = {}) {
      if (!team || !team.team_name) return [];
      const size = Math.max(1, Number(pageSize) || 100);
      const resourceScope = scoped({ teamName: team.team_name });
      const seen = new Set();
      const all = [];
      let page = 1;
      let total = Infinity;
      const maxPages = 50;
      while (all.length < total && page <= maxPages) {
        const response = await read(() =>
          getTeamAppList({
            team_name: team.team_name,
            page,
            page_size: size,
            query,
            agent_scope: resourceScope,
            agent_should_apply: valid
          })
        );
        const list = Array.isArray(response.list) ? response.list : [];
        const reportedTotal = Number((response.bean || {}).total || 0);
        if (reportedTotal > 0) total = reportedTotal;
        for (const item of list) {
          const mapped = application(item, team);
          if (!seen.has(mapped.app_id)) {
            seen.add(mapped.app_id);
            all.push(mapped);
          }
        }
        if (list.length === 0 || list.length < size || all.length >= total) {
          break;
        }
        page += 1;
      }
      return all;
    },
    async getApplication({ scope }) {
      const response = await read(() =>
        getGroupDetail(
          {
            team_name: scope.team_name,
            region_name: regionName,
            group_id: scope.app_id,
            agent_scope: scoped(scope),
            agent_should_apply: valid
          },
          undefined,
          { skipDedup: true }
        )
      );
      return application(response.bean || {}, scope);
    },
    async createApplication({ team, name, englishName, note = '' }) {
      const response = await read(() =>
        addGroup({
          team_name: team.team_name,
          region_name: regionName,
          group_name: name,
          k8s_app: englishName,
          note,
          agent_should_apply: valid,
          agent_scope: scoped({ teamName: team.team_name })
        })
      );
      return application(response.bean || {}, team);
    },
    getSidebarSummary: (value) => request('GET', '/sidebar-summary', value),
    listPinnedApplications: (value) => request('GET', '/sidebar-apps', value),
    pinApplication: (value) =>
      request(
        'PUT',
        `/sidebar-apps/${encodeURIComponent(value.scope.app_id)}`,
        value,
        { resource_scope: value.scope }
      ),
    unpinApplication: (value) =>
      request(
        'DELETE',
        `/sidebar-apps/${encodeURIComponent(value.scope.app_id)}`,
        value
      ),
    listSessions: (value) =>
      request(
        'GET',
        `/sessions?kind=app&app_id=${encodeURIComponent(
          value.scope.app_id
        )}&archived=${!!value.archived}&limit=${value.limit || 30}&offset=${
          value.offset || 0
        }`,
        value
      ),
    listLegacySessions: () => request('GET', '/sessions'),
    createSession: (value) =>
      request('POST', '/sessions', value, {
        ...(value.scope ? { resource_scope: value.scope } : {}),
        ...(value.sessionKind || value.session_kind
          ? { session_kind: value.sessionKind || value.session_kind }
          : {}),
        ...(value.teamName || value.team_name
          ? { team_name: value.teamName || value.team_name }
          : {}),
        ...(value.teamId || value.team_id
          ? { team_id: value.teamId || value.team_id }
          : {}),
        client_request_id: value.requestId,
        initial_model_selection: value.modelSelection,
        initial_approval_mode: value.approvalMode
      }),
    getSession: (value) => request('GET', sessionPath(value), value),
    getMessageReceipt: value => request('GET', `${sessionPath(value)}/message-receipts/${encodeURIComponent(value.clientMessageId)}`, value),
    getMessages: (value) => {
      const query = new URLSearchParams({ include_execution_history: 'true' });
      if (value && value.limitTurns) {
        query.set('limit_turns', String(value.limitTurns));
      }
      if (value && value.beforeRunId) {
        query.set('before_run_id', String(value.beforeRunId));
      }
      return request(
        'GET',
        `${sessionPath(value)}/messages?${query.toString()}`,
        value
      );
    },
    updateSession: (value) =>
      request('PUT', sessionPath(value), value, value.patch),
    deleteSession: (value) => request('DELETE', sessionPath(value), value),
    submitMessage: (value) =>
      request('POST', `${sessionPath(value)}/messages`, value, {
        message: value.message,
        client_message_id: value.clientMessageId,
        model_selection: value.modelSelection,
        structured_questions_version: value.structuredQuestionsVersion,
        stream: true,
        context: value.context
      }),
    cancelRun: (value) =>
      request(
        'POST',
        `${sessionPath(value)}/runs/${encodeURIComponent(value.runId)}/abort`,
        value,
        {}
      ),
    forceCancelRun: (value) =>
      request(
        'POST',
        `${sessionPath(value)}/runs/${encodeURIComponent(
          value.runId
        )}/force-cancel`,
        value,
        {}
      ),
    cancelPending: (value) =>
      request('POST', `${sessionPath(value)}/cancel-pending`, value, {}),
    decideApproval: (value) =>
      request(
        'POST',
        `/approvals/${encodeURIComponent(value.approvalId)}/decisions`,
        value,
        {
          decision: value.decision,
          comment: value.comment
        }
      ),
    getPendingQuestions: value => request('GET', `${sessionPath(value)}/questions`, value),
    answerQuestion: value => request(
      'POST',
      `${sessionPath(value)}/questions/${encodeURIComponent(value.requestId)}/answers`,
      value,
      { run_id: value.runId, tool_call_id: value.toolCallId, answers: value.answers }
    ),
    getApplicationOperation: (value) =>
      request('GET', `${sessionPath(value)}/application-operation`, value),
    reconcileApplicationOperation: (value) =>
      request(
        'POST',
        `${sessionPath(value)}/application-operation/reconcile`,
        value,
        { acknowledge_unknown: value.acknowledgeUnknown === true }
      ),
    getViewPreferences: () => request('GET', '/view-preferences'),
    saveViewPreferences: (value) =>
      request('PUT', '/view-preferences', value, value.preferences),
    listImBots: () => request('GET', '/im/bots'),
    startImBotOnboarding: ({ provider, displayName } = {}) =>
      request('POST', '/im/bots/onboarding', undefined, {
        provider,
        ...(displayName ? { display_name: displayName } : {})
      }),
    pollImBotOnboarding: ({ attemptId }) =>
      request('GET', `/im/bots/onboarding/${encodeURIComponent(attemptId)}`),
    cancelImBotOnboarding: ({ attemptId }) =>
      request('DELETE', `/im/bots/onboarding/${encodeURIComponent(attemptId)}`),
    createImBotManual: ({ provider, displayName, credentials } = {}) =>
      request('POST', '/im/bots/manual', undefined, {
        provider,
        ...(displayName ? { display_name: displayName } : {}),
        credentials
      }),
    updateImBot: ({ botId, patch }) =>
      request('PUT', `/im/bots/${encodeURIComponent(botId)}`, undefined, patch),
    claimImBotOwner: ({ botId, claimId, externalUserId }) =>
      request(
        'POST',
        `/im/bots/${encodeURIComponent(botId)}/claim-owner`,
        undefined,
        {
          ...(claimId ? { claim_id: claimId } : {}),
          ...(externalUserId ? { external_user_id: externalUserId } : {})
        }
      ),
    testImBot: ({ botId }) =>
      request('POST', `/im/bots/${encodeURIComponent(botId)}/test`, undefined, {}),
    deleteImBot: ({ botId }) =>
      request('DELETE', `/im/bots/${encodeURIComponent(botId)}`),
    listImBotGroups: ({ botId }) =>
      request('GET', `/im/bots/${encodeURIComponent(botId)}/groups`),
    updateImBotGroup: ({ botId, groupId, patch }) =>
      request(
        'PUT',
        `/im/bots/${encodeURIComponent(botId)}/groups/${encodeURIComponent(
          groupId
        )}`,
        undefined,
        patch
      ),
    listImSessions: () => request('GET', '/im/sessions'),
    listSchedules: () => request('GET', '/schedules'),
    listScheduleNotifyTargets: () => request('GET', '/schedules/notify-targets'),
    createSchedule: ({ payload }) =>
      request('POST', '/schedules', undefined, payload),
    updateSchedule: ({ taskId, payload }) =>
      request(
        'PUT',
        `/schedules/${encodeURIComponent(taskId)}`,
        undefined,
        payload
      ),
    toggleSchedule: ({ taskId, enabled }) =>
      request(
        'POST',
        `/schedules/${encodeURIComponent(taskId)}/toggle`,
        undefined,
        { enabled }
      ),
    testSchedule: ({ taskId }) =>
      request(
        'POST',
        `/schedules/${encodeURIComponent(taskId)}/test`,
        undefined,
        {}
      ),
    deleteSchedule: ({ taskId }) =>
      request('DELETE', `/schedules/${encodeURIComponent(taskId)}`),
    listScheduleRuns: ({ taskId, limit = 30 }) =>
      request(
        'GET',
        `/schedules/${encodeURIComponent(taskId)}/runs?limit=${encodeURIComponent(
          limit
        )}`
      ),
    selectResource(value) {
      check();
      if (onSelect) onSelect(value);
    },
    subscribeRunEvents(value) {
      check();
      const abort = new AbortController();
      const scopeHeaders = headers(value, true);
      const run = async () => {
        let cursor = value.afterSequence || 0;
        for (
          let attempt = 0;
          attempt < 3 && !abort.signal.aborted;
          attempt += 1
        ) {
          let terminal = false;
          try {
            await subscribeToRunEvents({
              url: `${base}${sessionPath(value)}/runs/${encodeURIComponent(
                value.runId
              )}/events`,
              fetchImpl,
              headers: scopeHeaders,
              signal: abort.signal,
              afterSequence: cursor,
              onEvent(event) {
                if (!valid() || abort.signal.aborted) return;
                cursor = Math.max(cursor, event.sequence || 0);
                if (
                  event.type === 'run.status' &&
                  [
                    'done',
                    'completed',
                    'failed',
                    'error',
                    'cancelled',
                    'waiting_approval'
                  ].includes((event.data || {}).status)
                )
                  terminal = true;
                if (value.onEvent) value.onEvent(event);
              }
            });
            if (terminal) {
              if (value.onComplete) value.onComplete();
              return;
            }
          } catch (error) {
            if (abort.signal.aborted || !valid()) return;
            if (attempt === 2) throw error;
          }
        }
        if (!abort.signal.aborted)
          throw bridgeError(
            'Event stream disconnected; reconnect to resume',
            0,
            'stream_disconnected'
          );
      };
      run().catch(() => {
        if (valid() && !abort.signal.aborted && value.onError)
          value.onError(
            bridgeError(
              'Event stream disconnected; reconnect to resume',
              0,
              'stream_disconnected'
            )
          );
      });
      return {
        unsubscribe() {
          abort.abort();
        }
      };
    }
  };
  ['listTeams', 'listApplications', 'listAllApplications', 'getApplication'].forEach((name) => {
    const operation = capabilities[name];
    capabilities[name] = (value) =>
      dedup(JSON.stringify([name, value]), () => operation(value));
  });
  return capabilities;
}
