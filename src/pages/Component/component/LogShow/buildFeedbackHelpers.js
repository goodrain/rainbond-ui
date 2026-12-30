/* eslint-disable no-useless-escape */
const SUPPORTED_MANUAL_BUILD_SOURCES = new Set([
  'source_code',
  'docker_image',
  'docker_run',
  'docker_compose'
]);

const EXCLUDED_MANUAL_BUILD_SOURCES = new Set([
  'market',
  'vm_run',
  'kubeblocks',
  'third_party',
  'package_build'
]);

const STAGE_LABELS = {
  scheduling: '等待调度',
  fetch_source: '拉取代码',
  pull_image: '拉取镜像',
  dependencies: '下载依赖',
  compile: '编译构建',
  push_image: '推送镜像',
  unknown: '阶段未确认'
};

const SOURCE_STAGE_ORDER = [
  'scheduling',
  'fetch_source',
  'dependencies',
  'compile',
  'push_image'
];

const IMAGE_STAGE_ORDER = ['scheduling', 'pull_image', 'push_image'];

const SILENCE_THRESHOLD_MS = 2 * 60 * 1000;
const ANSI_RE = /\x1b\[[0-?]*[ -/]*[@-~]/g;

function stripAnsi(text) {
  return String(text || '').replace(ANSI_RE, '');
}

function isEligibleManualBuildService(service) {
  if (!service) {
    return false;
  }
  const extendMethod = String(service.extend_method || '').trim().toLowerCase();
  if (extendMethod === 'vm' || extendMethod === 'kubeblocks_component') {
    return false;
  }
  const source = String(service.service_source || '').trim().toLowerCase();
  if (EXCLUDED_MANUAL_BUILD_SOURCES.has(source)) {
    return false;
  }
  return SUPPORTED_MANUAL_BUILD_SOURCES.has(source);
}

function isBuildOptType(optType) {
  const normalized = String(optType || '').trim().toLowerCase();
  return normalized === 'build-service' || normalized.indexOf('build') > -1;
}

function parseDeploySubmissionResult(response) {
  const bean = response && response.bean && typeof response.bean === 'object' ? response.bean : {};
  const rawEventId = typeof bean.event_id === 'string' ? bean.event_id.trim() : '';
  const upgradeRequested =
    typeof bean.upgrade_requested === 'boolean' ? bean.upgrade_requested : undefined;
  if (!rawEventId) {
    return {
      status: 'unconfirmed',
      eventId: '',
      upgradeRequested
    };
  }
  return {
    status: 'accepted',
    eventId: rawEventId,
    upgradeRequested,
    submittedAt: new Date().toISOString()
  };
}

function inferStageFromLogLine(line) {
  const clean = stripAnsi(line && line.message !== undefined ? line.message : line).trim();
  const lower = clean.toLowerCase();
  const step = String((line && line.step) || '').trim().toLowerCase();

  if (
    !lower ||
    lower.includes('compiling the source code failure') ||
    lower.includes('build failed, please check build logs')
  ) {
    return null;
  }
  if (
    step === 'pushimage' ||
    lower.includes('pushimage') ||
    lower.includes('push image') ||
    lower.includes('pushing layer') ||
    lower.includes('===> exporting') ||
    lower.includes('/blobs/uploads')
  ) {
    return 'push_image';
  }
  if (
    step === 'pullimage' ||
    lower.includes('pullimage') ||
    lower.includes('pull image') ||
    lower.includes('pulling ') ||
    lower.includes('pull access denied') ||
    lower.includes('拉取镜像')
  ) {
    return 'pull_image';
  }
  if (
    lower.includes('downloading from') ||
    lower.includes('npm ci') ||
    lower.includes('npm install') ||
    lower.includes('npm err!') ||
    lower.includes('pip install') ||
    lower.includes('go mod download') ||
    lower.includes('repo.maven.apache.org') ||
    lower.includes('registry.npmjs.org')
  ) {
    return 'dependencies';
  }
  if (
    step === 'clone-code' ||
    step === 'pull-code' ||
    step === 'code-version' ||
    lower.includes('pull or clone code') ||
    lower.includes('git clone')
  ) {
    return 'fetch_source';
  }
  if (
    lower.includes('waiting for scheduling') ||
    lower.includes('unschedulable') ||
    lower.includes('failedscheduling') ||
    lower.includes('insufficient memory') ||
    lower.includes('insufficient cpu')
  ) {
    return 'scheduling';
  }
  if (
    step === 'build-code' ||
    lower.includes('===> building') ||
    lower.includes('===> detecting') ||
    lower.includes('start compiling the source code') ||
    lower.includes('start parse dockerfile') ||
    lower.includes('starting cnb build') ||
    lower.includes('compiling ')
  ) {
    return 'compile';
  }
  return null;
}

function parseTimestampMs(raw) {
  if (!raw) {
    return null;
  }
  const ms = Date.parse(String(raw));
  return Number.isNaN(ms) ? null : ms;
}

function extractRealtimeBuildProgress(logs, options = {}) {
  const list = Array.isArray(logs) ? logs : [];
  const logConnection = options.logConnection || null;
  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();

  let stage = 'unknown';
  let lastOutputAt = null;
  let lastOutputMs = null;
  let silenceDetail = '';
  let schedulingDetail = '';
  let upgradeDispatchFailed = false;

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i];
    const clean = stripAnsi(entry && entry.message !== undefined ? entry.message : entry).trim();
    const lower = clean.toLowerCase();
    const isPlatformStatus = clean.startsWith('[BUILD STATUS]');

    if (!isPlatformStatus && clean) {
      silenceDetail = '';
      const ts = entry && entry.time ? String(entry.time) : null;
      const ms = parseTimestampMs(ts);
      if (ts) {
        lastOutputAt = ts;
      }
      if (ms !== null) {
        lastOutputMs = ms;
      }
    }

    if (isPlatformStatus) {
      if (lower.includes('no new build output for')) {
        silenceDetail = clean.replace(/^\[BUILD STATUS\]\s*/i, '');
      }
      if (
        lower.includes('unschedulable') ||
        lower.includes('insufficient') ||
        lower.includes('failedscheduling')
      ) {
        schedulingDetail = clean.replace(/^\[BUILD STATUS\]\s*/i, '');
      }
    }

    if (lower.includes('send upgrade action failed')) {
      upgradeDispatchFailed = true;
    }

    const inferred = inferStageFromLogLine(entry);
    if (inferred) {
      stage = inferred;
    }
  }

  // Disconnection must NEVER be counted as task silence or task failure.
  const isDisconnected = logConnection === 'disconnected' || logConnection === 'reconnecting';
  let silentMinutes = 0;
  let hasSilenceNotice = false;
  if (!isDisconnected) {
    if (silenceDetail) {
      hasSilenceNotice = true;
      const match = silenceDetail.match(/no new build output for\s+(\d+)m/i);
      silentMinutes = match ? Math.max(1, Number(match[1])) : 2;
    } else if (lastOutputMs !== null && nowMs - lastOutputMs >= SILENCE_THRESHOLD_MS) {
      hasSilenceNotice = true;
      silentMinutes = Math.floor((nowMs - lastOutputMs) / 60000);
    }
  }

  return {
    stage,
    lastOutputAt,
    schedulingDetail,
    hasSilenceNotice,
    silentMinutes,
    silenceDetail,
    isDisconnected,
    upgradeDispatchFailed
  };
}

function getStageLabel(stage) {
  return STAGE_LABELS[stage] || STAGE_LABELS.unknown;
}

function buildStageItems({ stage, state, serviceSource }) {
  const isImage =
    serviceSource === 'docker_image' ||
    serviceSource === 'docker_run' ||
    serviceSource === 'docker_compose' ||
    stage === 'pull_image';
  const order = isImage ? IMAGE_STAGE_ORDER : SOURCE_STAGE_ORDER;

  if (state === 'unconfirmed') {
    return [{ key: 'unknown', label: '提交结果待核对', status: 'uncertain' }];
  }
  if (state === 'submitted') {
    return [{ key: 'submitted', label: '等待进展', status: 'active' }];
  }
  if (stage === 'unknown' && state === 'failed') {
    return [{ key: 'unknown', label: '阶段未确认', status: 'error' }];
  }

  const idx = order.indexOf(stage);
  return order.map((key, i) => {
    let itemStatus = 'wait';
    if (state === 'succeeded') {
      itemStatus = 'done';
    } else if (idx >= 0) {
      if (i < idx) {
        itemStatus = 'done';
      } else if (i === idx) {
        itemStatus = state === 'failed' ? 'error' : 'active';
      }
    }
    return {
      key,
      label: getStageLabel(key),
      status: itemStatus
    };
  });
}

function normalizeForMatch(text) {
  return stripAnsi(text || '').replace(/\s+/g, ' ').trim();
}

function findEvidenceLineIndex(logs, evidenceList) {
  if (!Array.isArray(logs) || logs.length === 0 || !Array.isArray(evidenceList) || evidenceList.length === 0) {
    return { matched: false, ambiguous: false, index: -1 };
  }
  const normalizedLogs = logs.map(item => normalizeForMatch(item && item.message !== undefined ? item.message : item));
  const candidates = evidenceList
    .map(ev => normalizeForMatch(ev && ev.message !== undefined ? ev.message : ev))
    .filter(Boolean);

  if (candidates.length === 0) {
    return { matched: false, ambiguous: false, index: -1 };
  }

  // Prefer the last concrete evidence snippet, disambiguating with preceding context if repeated.
  const primary = candidates[candidates.length - 1];
  const prevContext = candidates.length >= 2 ? candidates[candidates.length - 2] : '';
  const hits = [];
  for (let i = 0; i < normalizedLogs.length; i += 1) {
    if (normalizedLogs[i] && (normalizedLogs[i].includes(primary) || primary.includes(normalizedLogs[i]))) {
      hits.push(i);
    }
  }

  if (hits.length === 1) {
    return { matched: true, ambiguous: false, index: hits[0] };
  }
  if (hits.length > 1 && prevContext) {
    const contextHits = hits.filter(idx => {
      const windowStart = Math.max(0, idx - 3);
      for (let j = windowStart; j < idx; j += 1) {
        if (normalizedLogs[j] && (normalizedLogs[j].includes(prevContext) || prevContext.includes(normalizedLogs[j]))) {
          return true;
        }
      }
      return false;
    });
    if (contextHits.length === 1) {
      return { matched: true, ambiguous: false, index: contextHits[0] };
    }
  }
  if (hits.length > 1) {
    return { matched: false, ambiguous: true, index: -1 };
  }
  return { matched: false, ambiguous: false, index: -1 };
}

function buildRedactedCopySummary({
  componentName,
  eventId,
  buildVersion,
  state,
  stage,
  startedAt,
  diagnosis
}) {
  const lines = [
    '=== Rainbond 构建脱敏摘要 ===',
    `组件: ${componentName || '-'}`,
    `事件 ID: ${eventId || '-'}`,
    `构建版本: ${buildVersion || '未生成'}`,
    `状态: ${state || 'unknown'} | 阶段: ${getStageLabel(stage)}`
  ];
  if (startedAt) {
    lines.push(`开始时间: ${startedAt}`);
  }
  if (diagnosis && diagnosis.summary) {
    lines.push(`结论: ${diagnosis.summary}`);
  }
  if (diagnosis && Array.isArray(diagnosis.evidence) && diagnosis.evidence.length > 0) {
    lines.push('关键脱敏证据:');
    diagnosis.evidence.forEach(item => {
      if (item && item.message) {
        lines.push(`- ${item.time ? `${item.time} ` : ''}${item.message}`);
      }
    });
  }
  return lines.join('\n');
}

function resolveBuildWindowPresentation({
  buildDetail,
  realtimeProgress,
  terminalState,
  upgradeRequested,
  isHistorical,
  isSlidePanel,
  permissions = {}
}) {
  const progress = realtimeProgress || {};
  const detailState = buildDetail && buildDetail.state ? buildDetail.state : null;
  let state = detailState;
  if (!state) {
    if (terminalState === 'success') {
      state = 'succeeded';
    } else if (terminalState === 'failure') {
      state = 'failed';
    } else {
      state = 'running';
    }
  }

  const stage =
    buildDetail && buildDetail.stage && buildDetail.stage !== 'unknown'
      ? buildDetail.stage
      : progress.stage || 'unknown';
  const diagnosis = (buildDetail && buildDetail.diagnosis) || null;
  const evidence = (diagnosis && Array.isArray(diagnosis.evidence) ? diagnosis.evidence : []).filter(
    item => item && item.message
  );
  const upgradeDispatchFailed = Boolean(
    (buildDetail && buildDetail.upgrade_dispatch_failed) || progress.upgradeDispatchFailed
  );
  const configEntryLabel = isSlidePanel ? '高级 → 构建源' : '构建源';

  let tone = 'info';
  let title = '正在构建';
  let description = '任务正在执行中，关闭窗口不影响后台构建。';
  let auxiliaryNotice = null;
  const actions = [];

  if (state === 'unconfirmed') {
    tone = 'warning';
    title = '提交结果待核对';
    description = '未能确认本次构建任务状态，系统不会自动重发，请在操作记录中核实。';
  } else if (state === 'submitted') {
    tone = 'info';
    title = '已提交，等待构建进展';
    description = '已受理本次手动构建，出现调度、拉取或编译证据后将自动更新阶段。关闭窗口不影响后台构建。';
  } else if (state === 'running') {
    tone = 'info';
    title = stage !== 'unknown' ? `正在构建 · ${getStageLabel(stage)}` : '正在构建';
    description =
      progress.schedulingDetail ||
      '任务正在执行中，关闭窗口后仍可在组件总览查看构建结果。';
    if (progress.isDisconnected) {
      auxiliaryNotice = {
        type: 'disconnected',
        title: '日志连接中断，正在重连',
        description: '连接中断不代表任务失败，断线时间不计入任务无输出时间，无需重复提交。'
      };
    } else if (progress.hasSilenceNotice) {
      auxiliaryNotice = {
        type: 'silent',
        title: `上次确认在${getStageLabel(stage)}，近 ${progress.silentMinutes || 2} 分钟没有新输出`,
        description: '无新输出只是当前观察到的现象，不代表任务失败，系统仍在监控构建进展。'
      };
    }
  } else if (state === 'succeeded') {
    if (upgradeDispatchFailed) {
      tone = 'warning';
      title = '产物已生成，但自动升级任务派发失败';
      description = '本次构建产物已生成，但自动升级任务派发失败。请先核对操作记录，再决定是否手动升级该版本。';
      actions.push({ key: 'versions', label: '查看版本记录', primary: true });
    } else if (!isHistorical && upgradeRequested === false) {
      tone = 'success';
      title = '已生成版本，本次未自动部署';
      description = '构建产物已生成，本次未请求自动升级。如需上线，请前往版本历史核对并按权限升级。';
      actions.push({ key: 'versions', label: '查看对应版本', primary: true });
    } else if (!isHistorical && upgradeRequested === true) {
      tone = 'success';
      title = '构建成功。本次已设置自动升级，部署结果待确认';
      description = '构建产物已生成，本次已设置自动升级；升级派发与实例启动结果请前往操作记录和运行实例确认。';
    } else {
      tone = 'success';
      title = '构建成功，部署结果待确认';
      description = isHistorical
        ? '未保留本次提交时的自动升级设置。此处仅反映历史构建结果，当前实例状态请在组件总览查看。'
        : '构建产物已生成，部署与启动结果请前往操作记录和运行实例确认。';
    }
  } else if (state === 'failed') {
    tone = 'error';
    title = (diagnosis && diagnosis.summary) || '构建失败，暂未能自动识别明确原因';
    description = isHistorical
      ? '历史记录仅反映当时的任务；当前组件配置可能已变更，请结合日志证据核实。'
      : '本次新版本未部署，原有运行实例状态保留不变。';

    const nextAction = diagnosis && diagnosis.next_action ? diagnosis.next_action : 'none';
    if (nextAction === 'check_source' && permissions.isSource !== false) {
      actions.push({
        key: 'check_source',
        label: `检查构建源（${configEntryLabel}）`,
        primary: true
      });
    } else if (nextAction === 'check_registry') {
      if (permissions.isEnterpriseAdmin) {
        actions.push({
          key: 'check_registry',
          label: '核对目标仓授权',
          primary: true
        });
      } else {
        actions.push({
          key: 'copy_summary',
          label: '复制脱敏摘要给管理员',
          primary: true
        });
      }
    } else if (nextAction === 'contact_admin') {
      actions.push({
        key: 'copy_summary',
        label: '复制脱敏摘要给管理员',
        primary: true
      });
    }

    if (evidence.length > 0) {
      actions.push({
        key: 'locate_evidence',
        label: '定位报错片段',
        primary: actions.length === 0
      });
    }
    if (!actions.some(a => a.key === 'copy_summary')) {
      actions.push({
        key: 'copy_summary',
        label: '复制脱敏摘要',
        primary: false
      });
    }
  }

  return {
    state,
    stage,
    tone,
    title,
    description,
    auxiliaryNotice,
    evidence,
    diagnosis,
    actions,
    upgradeDispatchFailed,
    shouldDefaultCollapseLogs: state === 'succeeded' && !upgradeDispatchFailed
  };
}

function resolveOverviewBuildSummary({
  submittedTask,
  latestBuild,
  latestBuildEvent,
  latestDiagnosis,
  isSupportedComponent
}) {
  if (!isSupportedComponent) {
    return null;
  }

  // 1. User's just-submitted unconfirmed request (missing event_id) takes precedence until dismissed/replaced.
  if (submittedTask && submittedTask.status === 'unconfirmed') {
    return {
      key: 'unconfirmed-submit',
      eventId: '',
      buildVersion: null,
      state: 'unconfirmed',
      tone: 'warning',
      badge: '提交结果待核对',
      summary: '未收到本次构建事件编号，系统未自动重发，请先在操作记录中核实。',
      createdAt: submittedTask.submittedAt || null,
      ctaLabel: '',
      dismissible: true,
      isSubmittedByCurrentUser: true
    };
  }

  // 2. User's just-submitted accepted task if not yet superseded by a strictly newer collaborator build.
  const supersededByNewerBuild =
    submittedTask &&
    submittedTask.status === 'accepted' &&
    submittedTask.eventId &&
    latestBuild &&
    latestBuild.event_id &&
    latestBuild.event_id !== submittedTask.eventId &&
    latestBuildEvent &&
    latestBuildEvent.event_id === latestBuild.event_id;

  if (
    submittedTask &&
    submittedTask.status === 'accepted' &&
    submittedTask.eventId &&
    !supersededByNewerBuild
  ) {
    const matchesLatest = latestBuild && latestBuild.event_id === submittedTask.eventId;
    const effectiveState = matchesLatest
      ? latestBuild.state
      : submittedTask.state || 'submitted';
    const buildVersion = matchesLatest
      ? latestBuild.build_version
      : submittedTask.buildVersion || null;
    const createdAt = (matchesLatest && latestBuild.created_at) || submittedTask.submittedAt || null;
    const matchedDiag =
      latestDiagnosis && latestDiagnosis.eventId === submittedTask.eventId
        ? latestDiagnosis
        : null;

    return formatSummaryRow({
      eventId: submittedTask.eventId,
      buildVersion,
      state: effectiveState,
      createdAt,
      upgradeRequested: submittedTask.upgradeRequested,
      upgradeDispatchFailed: Boolean(
        submittedTask.upgradeDispatchFailed ||
          (matchedDiag && matchedDiag.detail && matchedDiag.detail.upgrade_dispatch_failed)
      ),
      diagnosis: matchedDiag ? matchedDiag.diagnosis : null,
      operator: latestBuildEvent && latestBuildEvent.event_id === submittedTask.eventId
        ? latestBuildEvent.user_name
        : '',
      isHistorical: false
    });
  }

  // 3. Component's pre-pagination latest_build from GET /version (hidden if old Console omits field or null).
  if (!latestBuild || typeof latestBuild !== 'object') {
    return null;
  }

  const matchedEvent =
    latestBuildEvent && latestBuildEvent.event_id === latestBuild.event_id
      ? latestBuildEvent
      : null;

  return formatSummaryRow({
    eventId: latestBuild.event_id || '',
    buildVersion: latestBuild.build_version || null,
    state: latestBuild.state || 'unconfirmed',
    createdAt: latestBuild.created_at || null,
    upgradeRequested: undefined,
    upgradeDispatchFailed: Boolean(
      latestDiagnosis &&
        latestDiagnosis.eventId === latestBuild.event_id &&
        latestDiagnosis.detail &&
        latestDiagnosis.detail.upgrade_dispatch_failed
    ),
    diagnosis:
      latestDiagnosis && latestDiagnosis.eventId === latestBuild.event_id
        ? latestDiagnosis.diagnosis
        : null,
    operator: (matchedEvent && matchedEvent.user_name) || '',
    isHistorical: true
  });
}

function formatSummaryRow({
  eventId,
  buildVersion,
  state,
  createdAt,
  upgradeRequested,
  upgradeDispatchFailed,
  diagnosis,
  operator,
  isHistorical
}) {
  if (state === 'failed') {
    return {
      key: eventId || buildVersion || 'latest-failed',
      eventId,
      buildVersion,
      state,
      tone: 'error',
      badge: '最近构建失败',
      summary: (diagnosis && diagnosis.summary) || '构建失败，点击查看报错证据与处理建议',
      createdAt,
      operator,
      ctaLabel: '查看原因',
      dismissible: true,
      isHistorical
    };
  }
  if (state === 'submitted') {
    return {
      key: eventId || 'submitted',
      eventId,
      buildVersion,
      state,
      tone: 'info',
      badge: '构建已提交',
      summary: '已提交，等待构建进展',
      createdAt,
      operator,
      ctaLabel: '查看过程',
      dismissible: false,
      isHistorical
    };
  }
  if (state === 'running') {
    return {
      key: eventId || buildVersion || 'running',
      eventId,
      buildVersion,
      state,
      tone: 'info',
      badge: '构建中',
      summary: buildVersion ? `版本 ${buildVersion} 正在构建` : '构建任务正在进行中',
      createdAt,
      operator,
      ctaLabel: '查看过程',
      dismissible: false,
      isHistorical
    };
  }
  if (state === 'succeeded') {
    if (upgradeDispatchFailed) {
      return {
        key: eventId || buildVersion || 'succeeded-dispatch-failed',
        eventId,
        buildVersion,
        state,
        tone: 'warning',
        badge: '自动升级派发失败',
        summary: '构建产物已生成，但自动升级任务派发失败，请核对操作记录',
        createdAt,
        operator,
        ctaLabel: '查看过程',
        dismissible: false,
        isHistorical
      };
    }
    let summary = '构建成功，部署结果待确认';
    if (!isHistorical && upgradeRequested === false) {
      summary = buildVersion
        ? `已生成版本 ${buildVersion}，本次未自动部署`
        : '已生成版本，本次未自动部署';
    } else if (!isHistorical && upgradeRequested === true) {
      summary = buildVersion
        ? `版本 ${buildVersion} 构建成功。本次已设置自动升级，部署结果待确认`
        : '构建成功。本次已设置自动升级，部署结果待确认';
    } else if (buildVersion) {
      summary = `版本 ${buildVersion} 构建成功，部署结果待确认`;
    }
    return {
      key: eventId || buildVersion || 'succeeded',
      eventId,
      buildVersion,
      state,
      tone: 'success',
      badge: '构建成功',
      summary,
      createdAt,
      operator,
      ctaLabel: '查看过程',
      dismissible: false,
      isHistorical
    };
  }
  return {
    key: eventId || buildVersion || 'unconfirmed',
    eventId,
    buildVersion,
    state: 'unconfirmed',
    tone: 'warning',
    badge: '构建状态待核对',
    summary: '未能确认最近一次构建状态，请查看操作记录核实',
    createdAt,
    operator,
    ctaLabel: eventId ? '查看过程' : '',
    dismissible: false,
    isHistorical
  };
}

module.exports = {
  STAGE_LABELS,
  buildRedactedCopySummary,
  buildStageItems,
  extractRealtimeBuildProgress,
  findEvidenceLineIndex,
  getStageLabel,
  inferStageFromLogLine,
  isBuildOptType,
  isEligibleManualBuildService,
  parseDeploySubmissionResult,
  resolveBuildWindowPresentation,
  resolveOverviewBuildSummary,
  stripAnsi
};
