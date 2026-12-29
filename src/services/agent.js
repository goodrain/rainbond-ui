import cookie from '../utils/cookie';
import globalUtil from '../utils/global';
import {
  getCachedAgentHostRegion,
  resolveCopilotApiRegion
} from '../utils/agentHostRegion';
import agentPayload from './agentPayload';
import * as agentStream from './agentStream';

const { buildAgentSessionPayload } = agentPayload;
const { readSseEvents, subscribeToRunEvents, streamRunWithResume } = agentStream;

const AGENT_SESSION_KEY_PREFIX = 'rainbond_ui_agent_session_v1';

// copilot 插件 RBDPlugin CR 历史上同时存在过 rainbond-agent 和 rainbond-copilot 两个名字。
// 新发布统一使用 rainbond-agent，但老用户集群里仍可能只有 rainbond-copilot。
// 解析顺序：rainbond-agent 优先，没装就回退到 rainbond-copilot。
// 解析失败（接口异常 / 都没装）走 DEFAULT 兜底。
const COPILOT_PLUGIN_CANDIDATES = ['rainbond-agent', 'rainbond-copilot'];
const DEFAULT_COPILOT_PLUGIN_NAME = 'rainbond-agent';
const COPILOT_PLUGIN_CACHE_KEY = 'rainbond_ui_copilot_plugin_name_v1';
const COPILOT_API_PATH = '/api/v1/copilot';

let cachedCopilotPluginName = '';

// copilot 后端 API 经 console 的插件后端代理访问，路径形如：
//   /console/regions/{region}/backend/plugins/{plugin}/api/v1/copilot/...
// 这样无论控制台是域名还是 IP:端口访问都同源可达。region 取当前页面 region，
// 企业级页面 URL 不含 region 段时优先使用当前企业已发现的 AI 助手宿主集群，再回退到 region_name cookie。
function resolveCopilotRegion() {
  return resolveCopilotApiRegion({
    enterpriseId: globalUtil.getCurrEnterpriseId(),
    currentRegion: globalUtil.getCurrRegionName(),
    cookieRegion: cookie.get('region_name')
  });
}

function readCachedCopilotPluginName() {
  if (cachedCopilotPluginName) {
    return cachedCopilotPluginName;
  }
  if (!canUseSessionStorage()) {
    return '';
  }
  try {
    const stored = window.sessionStorage.getItem(COPILOT_PLUGIN_CACHE_KEY);
    if (stored && COPILOT_PLUGIN_CANDIDATES.indexOf(stored) >= 0) {
      cachedCopilotPluginName = stored;
      return stored;
    }
  } catch (_) {
    // ignore
  }
  return '';
}

function writeCachedCopilotPluginName(name) {
  cachedCopilotPluginName = name;
  if (!canUseSessionStorage()) {
    return;
  }
  try {
    window.sessionStorage.setItem(COPILOT_PLUGIN_CACHE_KEY, name);
  } catch (_) {
    // ignore
  }
}

export function cacheCopilotPluginNameFromList(list = []) {
  const installedNames = new Set(
    (Array.isArray(list) ? list : [])
      .map(item => item && item.name)
      .filter(Boolean)
  );
  const pluginName = COPILOT_PLUGIN_CANDIDATES.find(candidate =>
    installedNames.has(candidate)
  );
  if (pluginName) {
    writeCachedCopilotPluginName(pluginName);
  }
  return pluginName || '';
}

async function resolveCopilotPluginName() {
  const cached = readCachedCopilotPluginName();
  if (cached) {
    return cached;
  }

  const enterpriseId = globalUtil.getCurrEnterpriseId();
  const region = getCachedAgentHostRegion(enterpriseId) || resolveCopilotRegion();
  if (!enterpriseId || !region) {
    return DEFAULT_COPILOT_PLUGIN_NAME;
  }

  try {
    const response = await fetch(
      `/console/enterprise/${enterpriseId}/regions/${region}/plugins`,
      {
        method: 'GET',
        credentials: 'include',
        headers: buildRequestHeaders()
      }
    );
    if (response.ok) {
      const body = await response.json().catch(() => ({}));
      const list = (body && body.data && body.data.list) || [];
      const pluginName = cacheCopilotPluginNameFromList(list);
      if (pluginName) {
        return pluginName;
      }
    }
  } catch (_) {
    // network error — fall through to default
  }
  return DEFAULT_COPILOT_PLUGIN_NAME;
}

async function copilotApiBase() {
  const region = resolveCopilotRegion();
  if (region) {
    const pluginName = await resolveCopilotPluginName();
    return `/console/regions/${region}/backend/plugins/${pluginName}${COPILOT_API_PATH}`;
  }
  // 兜底：拿不到 region 时退回旧网关路径
  return COPILOT_API_PATH;
}

function canUseSessionStorage() {
  return typeof window !== 'undefined' && !!window.sessionStorage;
}

function getStorageKey(userId) {
  return `${AGENT_SESSION_KEY_PREFIX}_${userId || 'guest'}`;
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) {
    return [];
  }
  return messages
    .filter(item => item && item.id && item.role)
    .map(item => ({
      id: item.id,
      role: item.role,
      kind: item.kind || 'normal',
      content: item.content || '',
      createdAt: item.createdAt || Date.now(),
      contextSnapshot: item.contextSnapshot || {},
      trace: item.trace || null,
      approval: item.approval || null,
      streamMessageId: item.streamMessageId || '',
      streamRunId: item.streamRunId || '',
      runStatus: item.runStatus || '',
      runStartedAt: item.runStartedAt, runFinishedAt: item.runFinishedAt,
      modelTurn: item.modelTurn, modelStep: item.modelStep, streamAttemptId: item.streamAttemptId,
      historyIncomplete: !!item.historyIncomplete,
      isFinalAnswer: !!item.isFinalAnswer,
      suggestedActions: Array.isArray(item.suggestedActions) ? item.suggestedActions : [],
      suggestedActionSummary: item.suggestedActionSummary || '',
      reasoning: item.reasoning || '',
      reasoningStreaming: !!item.reasoningStreaming,
      streaming: !!item.streaming
    }));
}

function normalizeContext(context) {
  if (!context || typeof context !== 'object') {
    return {};
  }
  return {
    view: context.view || '',
    enterpriseId: context.enterpriseId || '',
    teamName: context.teamName || '',
    regionName: context.regionName || '',
    appId: context.appId || '',
    componentId: context.componentId || '',
    componentAlias: context.componentAlias || '',
    componentSource: context.componentSource || '',
    pathname: context.pathname || '',
    routeSignature: context.routeSignature || context.pathname || '',
    pageTitle: context.pageTitle || '',
    locale: context.locale || ''
  };
}

function normalizePendingApproval(pendingApproval) {
  if (!pendingApproval || typeof pendingApproval !== 'object') {
    return null;
  }

  return {
    approvalId: pendingApproval.approvalId || '',
    description: pendingApproval.description || '',
    risk: pendingApproval.risk || 'medium',
    scope: pendingApproval.scope || '',
    scopeLabel: pendingApproval.scopeLabel || '',
    levelLabel: pendingApproval.levelLabel || '',
    skillId: pendingApproval.skillId || '',
    targetRef: pendingApproval.targetRef || null,
    runId: pendingApproval.runId || '',
    sessionId: pendingApproval.sessionId || '',
    status: pendingApproval.status || 'pending',
    lastSequence: pendingApproval.lastSequence || 0
  };
}

function buildPersistedSnapshot(snapshot) {
  const nextSnapshot = snapshot || {};
  return {
    visible: !!nextSnapshot.visible,
    conversationId: nextSnapshot.conversationId || 'global-default',
    messages: normalizeMessages(nextSnapshot.messages),
    context: normalizeContext(nextSnapshot.context),
    pendingApproval: normalizePendingApproval(nextSnapshot.pendingApproval),
    activeRunId: nextSnapshot.activeRunId || '',
    lastEventSequence: nextSnapshot.lastEventSequence || 0,
    lastContextSignature: nextSnapshot.lastContextSignature || '',
    workflowState: nextSnapshot.workflowState || null,
    structuredResult: nextSnapshot.structuredResult || null,
    updatedAt: nextSnapshot.updatedAt || 0
  };
}

function buildRequestHeaders() {
  const headers = {
    Accept: 'application/json',
  };

  const token = cookie.get('token');
  if (token) {
    headers.Authorization = `GRJWT ${token}`;
  }

  const regionName = globalUtil.getCurrRegionName();
  const teamName = globalUtil.getCurrTeamName();

  if (regionName) {
    headers.X_REGION_NAME = regionName;
  }

  if (teamName) {
    headers.X_TEAM_NAME = teamName;
  }

  return headers;
}

async function requestJson(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'include',
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      (data &&
        data.error &&
        (data.error.message || data.error.msg_show || data.error.code)) ||
      response.statusText ||
      '请求失败';
    const error = new Error(typeof message === 'string' ? message : '请求失败');
    error.status = response.status;
    error.responseBody = data;
    throw error;
  }

  return data;
}

async function requestJsonAcceptStatuses(path, options = {}, acceptedStatuses = []) {
  const response = await fetch(path, {
    credentials: 'include',
    ...options
  });

  // Some terminal statuses (204) have no body; tolerate empty body.
  let data = {};
  try {
    data = await response.json();
  } catch (_) {
    data = {};
  }

  if (response.ok || acceptedStatuses.indexOf(response.status) > -1) {
    return { status: response.status, data };
  }

  const message =
    (data &&
      data.error &&
      (data.error.message || data.error.msg_show || data.error.code)) ||
    response.statusText ||
    '请求失败';
  const error = new Error(typeof message === 'string' ? message : '请求失败');
  error.status = response.status;
  error.responseBody = data;
  throw error;
}

export async function listAgentSessions({ limit = 20, offset = 0 } = {}) {
  return requestJson(`${await copilotApiBase()}/sessions?limit=${limit}&offset=${offset}`, {
    method: 'GET',
    headers: buildRequestHeaders(),
  });
}

export async function deleteAgentSession(sessionId) {
  if (!sessionId) {
    throw new Error('sessionId is required');
  }
  return requestJson(`${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: buildRequestHeaders(),
  });
}

export async function loadAgentSessionMessages(sessionId) {
  if (!sessionId) {
    throw new Error('sessionId is required');
  }
  return requestJson(
    `${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}/messages?include_execution_history=true`,
    {
      method: 'GET',
      headers: buildRequestHeaders(),
    }
  );
}

export async function listAgentApprovalPolicies(sessionId) {
  if (!sessionId || sessionId === 'global-default') {
    return { data: { items: [] } };
  }
  return requestJson(
    `${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}/approval-policies`,
    { method: 'GET', headers: buildRequestHeaders() }
  );
}

export async function deleteAgentApprovalPolicy(policyId) {
  if (!policyId) throw new Error('policyId is required');
  return requestJsonAcceptStatuses(
    `${await copilotApiBase()}/approval-policies/${encodeURIComponent(policyId)}`,
    { method: 'DELETE', headers: buildRequestHeaders() },
    [204]
  );
}

export async function abortAgentRun({ sessionId, runId } = {}) {
  if (!sessionId || !runId) {
    throw new Error('sessionId and runId are required');
  }
  const result = await requestJsonAcceptStatuses(
    `${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}/runs/${encodeURIComponent(runId)}/abort`,
    {
      method: 'POST',
      headers: buildRequestHeaders(),
    },
    [202, 404]
  );
  return result;
}

// Synchronously force-clear a wedged/active run so the session unlocks
// immediately. Unlike abortAgentRun (202 = accepted, run may still be
// running for a while — or forever if its executor crashed), a 200 here
// means the run is already terminal, so the next sendMessage will not 409.
export async function forceCancelAgentRun({ sessionId, runId } = {}) {
  if (!sessionId || !runId) {
    throw new Error('sessionId and runId are required');
  }
  const result = await requestJsonAcceptStatuses(
    `${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}/runs/${encodeURIComponent(runId)}/force-cancel`,
    {
      method: 'POST',
      headers: buildRequestHeaders(),
    },
    [200, 404]
  );
  return result;
}

export async function clearAgentSessionRemote(sessionId) {
  if (!sessionId) {
    throw new Error('sessionId is required');
  }
  const result = await requestJsonAcceptStatuses(
    `${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'DELETE',
      headers: buildRequestHeaders(),
    },
    [202, 204]
  );
  return result;
}

export async function cancelAgentSessionPending(sessionId) {
  if (!sessionId) {
    throw new Error('sessionId is required');
  }
  return requestJson(
    `${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}/cancel-pending`,
    {
      method: 'POST',
      headers: buildRequestHeaders(),
    }
  );
}

export function persistAgentSession(snapshot, userId) {
  if (!canUseSessionStorage() || !userId) {
    return;
  }
  const storageKey = getStorageKey(userId);
  const persistedSnapshot = buildPersistedSnapshot(snapshot);
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(persistedSnapshot));
  } catch (error) {
    // The server transcript remains recoverable if browser storage is full.
    if (typeof console !== 'undefined') console.warn('[RainAgent] 会话缓存保存失败');
  }
}

export function hydrateAgentSession(userId) {
  if (!canUseSessionStorage() || !userId) {
    return null;
  }
  const storageKey = getStorageKey(userId);
  const raw = window.sessionStorage.getItem(storageKey);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    return buildPersistedSnapshot(parsed);
  } catch (error) {
    window.sessionStorage.removeItem(storageKey);
    return null;
  }
}

export function clearAgentSession(userId) {
  if (!canUseSessionStorage() || !userId) {
    return;
  }
  window.sessionStorage.removeItem(getStorageKey(userId));
}

async function ensureSession({ conversationId, currentUser, context }) {
  if (conversationId && conversationId !== 'global-default') {
    return conversationId;
  }

  const payload = await requestJson(`${await copilotApiBase()}/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildRequestHeaders()
    },
    body: JSON.stringify(buildAgentSessionPayload(context))
  });

  return payload && payload.data && payload.data.session_id;
}

async function streamRun({
  sessionId,
  runId,
  afterSequence,
  onEvent,
  skipFirstWaitingApproval,
  automaticApprovalPending
}) {
  const query = afterSequence > 0 ? `?after_sequence=${afterSequence}` : '';
  const response = await fetch(
    `${await copilotApiBase()}/sessions/${sessionId}/runs/${runId}/events${query}`,
    {
      method: 'GET',
      credentials: 'include',
      headers: {
        ...buildRequestHeaders(),
        Accept: 'text/event-stream',
      }
    }
  );

  return readSseEvents(response, { onEvent, skipFirstWaitingApproval, automaticApprovalPending });
}

export async function sendAgentMessage(payload = {}) {
  const message = (payload.message || '').trim();
  const selectedActionId = (payload.selectedActionId || '').trim();
  const selectedActionKey = (payload.selectedActionKey || '').trim();
  const context = normalizeContext(payload.context);
  const currentUser = payload.currentUser || {};

  if (!message && !selectedActionId && !selectedActionKey) {
    return {
      sessionId: payload.conversation_id || 'global-default',
      runId: '',
      events: []
    };
  }

  const sessionId = await ensureSession({
    conversationId: payload.conversation_id,
    currentUser,
    context
  });

  let runPayload;
  try {
    runPayload = await requestJson(
      `${await copilotApiBase()}/sessions/${sessionId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          ...buildRequestHeaders()
        },
        body: JSON.stringify({
          message,
          selected_action_id: selectedActionId || undefined,
          selected_action_key: selectedActionKey || undefined,
          stream: true,
          context: buildAgentSessionPayload(context).context
        })
      }
    );
  } catch (error) {
    // Attach the sessionId so the 409 cross-tab observer can subscribe to
    // the foreign run without depending on backend response shape.
    if (error) {
      error.sessionId = sessionId;
    }
    throw error;
  }

  const runId = runPayload && runPayload.data && runPayload.data.run_id;
  // P0-3 step 5: emit onRunStarted *before* the SSE stream resolves so the
  // model layer can surface both sessionId and activeRunId immediately.
  // Without this, the stop button (canStopRun = sending && activeRunId) only
  // flips on after the run has already finished, and abortRun bails out
  // because conversationId is still its initial 'global-default' literal.
  if (payload.onRunStarted && runId) {
    payload.onRunStarted({ sessionId, runId });
  }
  // 保守断线续读：流在非终止态断开（连接被代理掐断 / TCP reset）时，自动用
  // after_sequence 从断点静默续读一次再放弃，避免单次抖动直接变成"消息发送失败"。
  const events = await streamRunWithResume({
    streamRunImpl: streamRun,
    sessionId,
    runId,
    onEvent: payload.onEvent
  });

  return {
    sessionId,
    runId,
    events
  };
}

// F5 — cross-tab observer. When a tab gets a 409 conflict (another tab is
// running a turn), it stashes the user draft and needs to know when the
// foreign run terminates so it can flush that draft. The local SSE stream
// in this tab never opens, so we subscribe to the active run's stream
// here and let callers dispatch events into the same model pipeline.
export async function subscribeToActiveRun(options = {}) {
  const { sessionId, runId, afterSequence = 0, onEvent, abortSignal } = options;
  if (!sessionId || !runId) {
    throw new Error('sessionId and runId are required');
  }
  return subscribeToRunEvents({
    url: `${await copilotApiBase()}/sessions/${encodeURIComponent(sessionId)}/runs/${encodeURIComponent(runId)}/events`,
    headers: buildRequestHeaders(),
    onEvent,
    afterSequence,
    signal: abortSignal,
  });
}

export async function decideAgentApproval(payload = {}) {
  const approvalId = payload.approvalId;
  const sessionId = payload.sessionId;
  const runId = payload.runId;
  const currentUser = payload.currentUser || {};
  const context = normalizeContext(payload.context);
  const afterSequence = Number(payload.afterSequence || 0);

  const result = await requestJson(`${await copilotApiBase()}/approvals/${approvalId}/decisions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildRequestHeaders()
    },
    body: JSON.stringify({
      decision: payload.decision,
      comment: payload.comment || '',
      ...(payload.rememberPolicy
        ? { remember_policy: payload.rememberPolicy }
        : {})
    })
  });

  // Apply the authoritative POST result before waiting for continuation SSE.
  if (payload.onDecision && result && result.data) payload.onDecision(result.data);

  const events = await streamRun({
    sessionId,
    runId,
    afterSequence,
    onEvent: payload.onEvent,
    skipFirstWaitingApproval: true
  });

  return {
    sessionId,
    runId,
    events
  };
}

// ==================== 用户级记忆（P0） ====================
// 记忆按登录用户隔离，接口挂在同一个 copilot base 下。

export async function listAgentMemories({ limit = 50, offset = 0, kind } = {}) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  if (kind) params.set('kind', kind);
  return requestJson(`${await copilotApiBase()}/memory?${params.toString()}`, {
    method: 'GET',
    headers: buildRequestHeaders(),
  });
}

export async function getAgentMemoryStatus() {
  return requestJson(`${await copilotApiBase()}/memory/config`, {
    method: 'GET',
    headers: buildRequestHeaders(),
  });
}

export async function createAgentMemory({ content, kind } = {}) {
  const headers = buildRequestHeaders();
  headers['Content-Type'] = 'application/json';
  return requestJson(`${await copilotApiBase()}/memory`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ content, kind }),
  });
}

export async function deleteAgentMemory(memoryId) {
  if (!memoryId) throw new Error('memoryId is required');
  return requestJsonAcceptStatuses(
    `${await copilotApiBase()}/memory/${encodeURIComponent(memoryId)}`,
    { method: 'DELETE', headers: buildRequestHeaders() },
    [204]
  );
}

/** 最近一次注入留痕（只读审计，弹窗底部一行）。 */
export async function getRecentMemoryInjections(limit = 1) {
  const safeLimit = Math.max(1, Math.min(5, Number(limit) || 1));
  return requestJson(
    `${await copilotApiBase()}/memory/injections?limit=${safeLimit}`,
    { method: 'GET', headers: buildRequestHeaders() }
  );
}

/** 单条记忆的反馈：useful / noise / wrong（wrong 会在后端立即软删）。 */
export async function submitAgentMemoryFeedback(memoryId, signal, note) {
  if (!memoryId) throw new Error('memoryId is required');
  if (!['useful', 'noise', 'wrong'].includes(signal)) {
    throw new Error('signal must be useful / noise / wrong');
  }
  const headers = buildRequestHeaders();
  headers['Content-Type'] = 'application/json';
  const body = { signal };
  if (note) body.note = note;
  return requestJson(
    `${await copilotApiBase()}/memory/${encodeURIComponent(memoryId)}/feedback`,
    { method: 'POST', headers, body: JSON.stringify(body) }
  );
}
