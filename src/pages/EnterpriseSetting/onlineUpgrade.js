import React, { PureComponent } from 'react';
import { Alert, Button, Card, Descriptions, Icon, Modal, Progress, Select, Spin, Steps, Table, Tag, message } from 'antd';
import { connect } from 'dva';
import ReactMarkdown from 'react-markdown';
import { formatMessage } from '@/utils/intl';
import globalUtil from '../../utils/global';
import { validUpgradeTargets, validateUpgradePlan, normalizeUpgradeSubmission, normalizeUpgradeStatus, isUpgradeComplete } from '../../utils/upgradeProtocol';
import styles from './onlineUpgrade.less';
import { expectedUpgradeRegions, matchesExpectedUpgradeRegions, sameUpgradeTargets, sameUpgradePlans, acceptedLegacyUpgrade, projectUpgradeReceipt } from './onlineUpgradeRegions';

const t = (key, values) => formatMessage({ id: `onlineUpgrade.${key}` }, values);
const messageOf = error => error?.response?.data?.msg_show || error?.message || t('unavailable');
const validTargets = validUpgradeTargets;
const parseSemver = value => {
  const match = String(value || '').match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
};
const compareSemver = (left, right) => {
  const a = parseSemver(left);
  const b = parseSemver(right);
  if (!a || !b) return null;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
};
const isNewerVersion = (candidate, installed) => {
  const diff = compareSemver(candidate, installed);
  return diff !== null && diff > 0;
};
const isVersionAtLeast = (installed, target) => {
  const diff = compareSemver(installed, target);
  return diff !== null && diff >= 0;
};
const nonRetryableError = text => {
  const error = new Error(text);
  error.nonRetryable = true;
  return error;
};
const hasSavedProof = candidate => Boolean(
  candidate && (
    (candidate.plan != null && candidate.submissionReceipt != null) ||
    (!Object.prototype.hasOwnProperty.call(candidate, 'plan')
      && !Object.prototype.hasOwnProperty.call(candidate, 'submissionReceipt')
      && candidate.submissionFailed === false
      && Array.isArray(candidate.regions))
  )
);
const isEmptyObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0);
const serverRecordToCandidate = record => {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  if (!['submitting', 'upgrading', 'partial_failed', 'unconfirmed', 'rolling_back', 'rolled_back'].includes(record.status)) return null;
  const targets = record.original_targets;
  const expectedRegionNames = record.expected_regions;
  if (!validTargets(targets) || !Array.isArray(expectedRegionNames) || !expectedRegionNames.length) return null;
  const version = typeof record.version === 'string' && record.version ? record.version : 'platform-upgrade';
  return {
    recordId: typeof record.record_id === 'string' ? record.record_id : '',
    version,
    targets,
    expectedRegionNames,
    plan: record.plan || null,
    submissionReceipt: record.submission_receipt || null,
    recoveryPolicy: record.recovery_policy || null,
    rollbackState: record.rollback_state || null,
    rollbackHistory: Array.isArray(record.rollback_history) ? record.rollback_history : [],
    startedAt: record.created_at ? Date.parse(record.created_at) || Date.now() : Date.now(),
    mode: record.status === 'rolling_back' ? 'rollback' : 'upgrade',
    fromServerRecord: true,
    serverStatus: record.status,
    reconciledMessage: record.submission?.message || record.rollback_state?.message || ''
  };
};
const MAX_SUBMITTING_RECHECKS = 12;
const localizeStatus = status => {
  if (status === 'Completed') return t('statusCompleted');
  if (status === 'Upgrading') return t('statusUpgrading');
  if (status === 'Failed') return t('statusFailed');
  if (status === 'Accepted') return t('statusAccepted');
  return status;
};
const TERMINAL_ROLLOUT_PHASES = new Set(['completed', 'rolled_back', 'aborted', 'failed', 'stale']);

const stripTechnicalNoise = text => {
  if (!text) return '';
  return String(text)
    // Hide raw internal service URLs (e.g. http://rbd-app-ui.rbd-system.svc:7070/...)
    .replace(/https?:\/\/[^\s)）;；,，]+/gi, '')
    // Hide long container registry image references (keep them in collapsed tech details)
    .replace(/\b(?:[a-z0-9.-]+(?::\d+)?\/){1,}[a-z0-9._/-]+(?:[:@][A-Za-z0-9._:-]+)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[:：]\s*$/g, '')
    .trim();
};

const localizeMessage = text => {
  if (!text) return '';
  if (text === 'Target image rollout completed') return t('rolloutCompletedMsg');
  const raw = String(text);
  const lower = raw.toLowerCase();
  if (lower.includes('does not match the requested upgrade target') || lower.includes('desired image does not match')) {
    return t('reasonImageMismatch');
  }
  if (lower.includes('imagepullbackoff') || lower.includes('errimagepull')) return t('reasonImagePull');
  if (lower.includes('crashloopbackoff')) return t('reasonCrashLoop');
  if (lower.includes('oomkilled')) return t('reasonOOM');
  if (lower.includes('diskpressure')) return t('reasonDiskPressure');
  if (lower.includes('progressdeadlineexceeded')) return t('reasonTimeout');
  if (lower.includes('unschedulable') || lower.includes('insufficient')) return t('reasonUnschedulable');
  if (lower.includes('response body exceeded')) return t('reasonBodyTooLarge');
  if (lower.includes('read response body failed')) return t('reasonBodyReadFailed');
  if (lower.includes('invalid json payload')) {
    if (lower.includes('core api')) return `${t('reasonCoreApiCheckFailed')}（${t('reasonInvalidJson')}）`;
    if (lower.includes('config')) return `${t('reasonConfigCheckFailed')}（${t('reasonInvalidJson')}）`;
    if (lower.includes('auth') || lower.includes('login')) return `${t('reasonAuthCheckFailed')}（${t('reasonInvalidJson')}）`;
    return t('reasonInvalidJson');
  }
  if (lower.includes('version mismatch')) return t('reasonVersionMismatch');
  if (lower.includes('core api endpoint failed') || lower.includes('core api response invalid')) {
    return t('reasonCoreApiCheckFailed');
  }
  if (lower.includes('console config endpoint failed')) return t('reasonConfigCheckFailed');
  if (lower.includes('console auth verification failed') || lower.includes('console login endpoint failed')) {
    return t('reasonAuthCheckFailed');
  }
  if (lower.includes('rbd-api health check failed')) return t('reasonApiHealthFailed');
  if (lower.includes('candidate verification job')) return t('reasonCandidateFailed');
  if (lower.includes('connection refused') || lower.includes('no such host') || lower.includes('dial tcp')) {
    return t('reasonNetworkUnreachable');
  }
  if (lower.includes('timed out') || lower.includes('context deadline exceeded')) return t('reasonTimeout');
  const cleaned = stripTechnicalNoise(raw);
  if (!cleaned) return t('reasonGenericFailure');
  return cleaned;
};

const summarizeChineseReason = text => {
  const localized = localizeMessage(text);
  const cleaned = stripTechnicalNoise(localized);
  if (!cleaned) return t('reasonGenericFailure');
  return cleaned;
};
const formatElapsed = seconds => {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
};
const checkLabelMap = {
  node_health: '节点健康与磁盘空间',
  database_writable: '数据库可写性与空间',
  registry_coordination: '镜像仓库协调状态',
  operator_capability: 'Operator 运行与保护能力',
  target_images: '目标组件镜像检查',
  mq_guard: 'rbd-mq 保护检查',
  core_preflight: '集群端预检能力'
};
const localizeCheckName = name => checkLabelMap[name] || name;
const hasRegionPreviousTargets = region => Boolean(
  region && (
    (region.previous_targets && typeof region.previous_targets === 'object' && Object.keys(region.previous_targets).length > 0) ||
    (Array.isArray(region.components) && region.components.some(c => c && typeof c.previous_image === 'string' && c.previous_image))
  )
);
const isRegionFailed = region => Boolean(
  region && (
    region.success === false ||
    (Array.isArray(region.components) && region.components.some(c => c && c.status === 'Failed'))
  )
);
const ACTIVE_SUPERVISOR_PHASES = new Set(['CandidateVerifying', 'RollingOut', 'Observing', 'AutoRollingBack']);

const isDesiredImageMismatchMessage = text => {
  const lower = String(text || '').toLowerCase();
  return lower.includes('does not match the requested upgrade target') || lower.includes('desired image does not match');
};

const isStaleBrowserCacheCandidate = (rollout, regions) => {
  if (!rollout || !rollout.fromRestore || rollout.fromServerRecord) return false;
  if (!Array.isArray(regions) || !regions.length) return false;
  let hasMismatch = false;
  for (let i = 0; i < regions.length; i += 1) {
    const components = Array.isArray(regions[i]?.components) ? regions[i].components : [];
    if (!components.length) return false;
    for (let j = 0; j < components.length; j += 1) {
      const comp = components[j];
      if (!comp) return false;
      if (comp.status === 'Completed') continue;
      if (comp.status === 'Failed' && isDesiredImageMismatchMessage(comp.message)) {
        hasMismatch = true;
        continue;
      }
      return false;
    }
  }
  return hasMismatch;
};

const matchesServerUpgradeRecord = (localRollout, serverCandidate) => {
  if (!localRollout || !serverCandidate) return false;
  if (localRollout.recordId && serverCandidate.recordId) {
    return localRollout.recordId === serverCandidate.recordId;
  }
  if (localRollout.version && serverCandidate.version && localRollout.version === serverCandidate.version) {
    return true;
  }
  return Boolean(validTargets(localRollout.targets) && validTargets(serverCandidate.targets)
    && sameUpgradeTargets(localRollout.targets, serverCandidate.targets));
};

const resolveRegionSupervisor = (region, rolloutVersion) => {
  const expectedId = typeof region?.upgrade_id === 'string' && region.upgrade_id.trim() ? region.upgrade_id.trim() : '';
  const isSupervised = Boolean(expectedId || region?.watchdog_status === 'launched');
  const raw = region?.supervisor_state && typeof region.supervisor_state === 'object' ? region.supervisor_state : null;
  if (!raw) {
    return isSupervised
      ? { known: false, stale: false, missing: true, unrelated: false, isSupervised, phase: 'Unknown', state: null }
      : { known: false, stale: false, missing: false, unrelated: false, isSupervised: false, phase: '', state: null };
  }
  const actualId = typeof raw.upgrade_id === 'string' ? raw.upgrade_id.trim() : '';
  if (expectedId && actualId !== expectedId) {
    // Supervised task expects its own upgrade_id; wait until ConfigMap catches up (never trust an earlier run!).
    return { known: false, stale: true, missing: false, unrelated: false, isSupervised: true, phase: 'Stale', state: raw };
  }
  if (!isSupervised) {
    // Legacy/unsupervised receipt (no upgrade_id): if the cluster ConfigMap belongs to an unrelated
    // later watchdog run (carries a specific upgrade_id or a different target_version), IGNORE it
    // instead of trapping the legacy receipt in waitingSupervisor forever!
    if (actualId) {
      return { known: false, stale: false, missing: false, unrelated: true, isSupervised: false, phase: '', state: null };
    }
    if (raw.target_version && parseSemver(rolloutVersion)) {
      const diff = compareSemver(raw.target_version, rolloutVersion);
      if (diff === null || diff !== 0) {
        return { known: false, stale: false, missing: false, unrelated: true, isSupervised: false, phase: '', state: null };
      }
    }
  }
  const phase = typeof raw.phase === 'string' && raw.phase ? raw.phase : 'Unknown';
  return { known: true, stale: false, missing: false, unrelated: false, isSupervised: true, phase, state: raw };
};

const evaluateClusterSupervisorConsensus = (regions, rolloutVersion) => {
  const activeRegions = [];
  const autoRollingBackRegions = [];
  const candidateVerifyingRegions = [];
  const rollingOutRegions = [];
  const observingRegions = [];
  const staleOrMissingRegions = [];
  const rollbackFailedRegions = [];
  const abortedRegions = [];
  const rolledBackRegions = [];
  const completedRegions = [];
  const nonRolledBackRegions = [];

  regions.forEach(region => {
    const info = resolveRegionSupervisor(region, rolloutVersion);
    const name = region.region_name;
    if (info.missing || info.stale) {
      activeRegions.push(name);
      staleOrMissingRegions.push(name);
      return;
    }
    if (!info.known) {
      // Unsupervised / legacy region: check snapshot readiness only for cross-cluster rollback checks.
      if (region?.snapshot?.success === true && region?.snapshot?.completed === true) {
        completedRegions.push(name);
      } else {
        nonRolledBackRegions.push(name);
      }
      return;
    }
    if (ACTIVE_SUPERVISOR_PHASES.has(info.phase)) {
      activeRegions.push(name);
      if (info.phase === 'AutoRollingBack') autoRollingBackRegions.push(name);
      else if (info.phase === 'CandidateVerifying') candidateVerifyingRegions.push(name);
      else if (info.phase === 'RollingOut') rollingOutRegions.push(name);
      else observingRegions.push(name);
      return;
    }
    if (info.phase === 'RollbackFailed') {
      rollbackFailedRegions.push({ region_name: name, state: info.state });
      return;
    }
    if (info.phase === 'AbortedBeforeCutover') {
      abortedRegions.push({ region_name: name, state: info.state });
      return;
    }
    if (info.phase === 'RolledBack') {
      rolledBackRegions.push({ region_name: name, state: info.state });
      return;
    }
    if (info.phase === 'Completed') {
      completedRegions.push(name);
      return;
    }
    // Any unknown non-terminal supervisor phase MUST block terminal decisions!
    activeRegions.push(name);
    staleOrMissingRegions.push(name);
  });

  // Rule 1: ANY cluster still verifying, rolling out, observing, auto-rolling-back, or stale/unknown -> KEEP POLLING!
  if (activeRegions.length > 0) {
    return {
      decision: 'continue_polling',
      activeRegions,
      autoRollingBackRegions,
      candidateVerifyingRegions,
      rollingOutRegions,
      observingRegions,
      staleOrMissingRegions
    };
  }
  // Rule 2: ANY cluster RollbackFailed or AbortedBeforeCutover -> FAILED / ABORTED (name exact clusters!)
  if (rollbackFailedRegions.length > 0 || abortedRegions.length > 0) {
    return {
      decision: 'supervisor_failed',
      rollbackFailedRegions,
      abortedRegions,
      rolledBackRegions,
      completedRegions
    };
  }
  // Rule 3: ANY cluster RolledBack -> check whether ALL clusters rolled back vs version mismatch vs still pending!
  if (rolledBackRegions.length > 0) {
    if (nonRolledBackRegions.length > 0) {
      return {
        decision: 'continue_polling',
        activeRegions: nonRolledBackRegions,
        autoRollingBackRegions: [],
        candidateVerifyingRegions: [],
        rollingOutRegions: nonRolledBackRegions,
        observingRegions: [],
        staleOrMissingRegions: []
      };
    }
    if (completedRegions.length > 0) {
      return {
        decision: 'version_mismatch',
        rolledBackRegions,
        completedRegions
      };
    }
    return {
      decision: 'all_rolled_back',
      rolledBackRegions
    };
  }
  return { decision: 'normal', completedRegions };
};

const extractEnvelopeError = (response, fallback) => {
  const envelope = response?.response_data && typeof response.response_data === 'object' ? response.response_data : response;
  const payload = envelope?.data && typeof envelope.data === 'object' ? envelope.data : envelope;
  const regionErrors = Array.isArray(payload?.regions)
    ? payload.regions.filter(r => r && r.error).map(r => `${r.region_name}: ${localizeMessage(r.error)}`)
    : [];
  if (typeof envelope?.msg_show === 'string' && envelope.msg_show.trim()) {
    return regionErrors.length ? `${envelope.msg_show}（${regionErrors.join('；')}）` : envelope.msg_show;
  }
  if (regionErrors.length) return regionErrors.join('；');
  if (typeof response?.error === 'string' && response.error.trim()) return response.error;
  return fallback;
};

const buildFailureGuidance = rollout => {
  const regions = Array.isArray(rollout?.regions) ? rollout.regions : [];
  const failedRegions = regions.filter(isRegionFailed);
  const verifiedCompletedRegions = regions.filter(
    r => !isRegionFailed(r) && r?.snapshot?.success === true && r?.snapshot?.completed === true
  );
  const unverifiedRegions = regions.filter(
    r => !isRegionFailed(r) && !(r?.snapshot?.success === true && r?.snapshot?.completed === true)
  );
  const failedItems = [];
  if (rollout?.supervisorDiagnosticSummary) {
    failedItems.push(summarizeChineseReason(rollout.supervisorDiagnosticSummary));
  } else if (rollout?.abortedBeforeCutover && rollout?.supervisorFailureReason) {
    failedItems.push(summarizeChineseReason(rollout.supervisorFailureReason));
  }
  // When cutover was aborted before touching live components, do NOT list the 4 untouched
  // components' expected "desired image does not match" messages as component failures!
  if (!rollout?.abortedBeforeCutover) {
    failedRegions.forEach(region => {
      const badComps = (Array.isArray(region.components) ? region.components : []).filter(c => c && c.status === 'Failed');
      if (badComps.length) {
        badComps.forEach(c => {
          failedItems.push(`${region.region_name} 的 ${c.name}：${summarizeChineseReason(c.message)}`);
        });
      } else if (region.error) {
        failedItems.push(`${region.region_name}：${summarizeChineseReason(region.error)}`);
      } else {
        failedItems.push(`${region.region_name} 存在未完成或异常组件`);
      }
    });
  }
  const where = failedItems.length ? failedItems.join('；') : summarizeChineseReason(rollout?.submissionError || t('failed'));

  const oldVersionVerified = Boolean(
    rollout?.oldVersionAvailable === true ||
    rollout?.abortedBeforeCutover === true ||
    regions.some(r => r?.supervisor_state?.old_version_available === true)
  );
  let impact;
  if (rollout?.unverified) {
    impact = '升级提交结果尚未确认，平台不会盲目重复提交；各集群实际状态与旧版入口待核实。';
  } else {
    const impactParts = [];
    if (verifiedCompletedRegions.length > 0) {
      impactParts.push(`集群 ${verifiedCompletedRegions.map(r => r.region_name).join('、')} 目标组件已核实就绪`);
    }
    if (unverifiedRegions.length > 0) {
      impactParts.push(`集群 ${unverifiedRegions.map(r => r.region_name).join('、')} 状态待核实`);
    }
    if (failedRegions.length > 0) {
      impactParts.push(`集群 ${failedRegions.map(r => r.region_name).join('、')} 存在失败组件`);
    }
    if (oldVersionVerified) {
      impactParts.push('已核实旧版本保持可用，未影响存量服务');
    } else {
      impactParts.push('旧版本入口与存量业务状态待核实，请点击“立即核实状态”确认');
    }
    impact = `${impactParts.join('；')}。`;
  }
  const supervisorMsg = regions.find(r => r?.supervisor_state?.message)?.supervisor_state?.message;
  const platformAction = supervisorMsg
    || rollout?.recoveryPolicy?.reason
    || '平台已保留本次升级记录与升级前原镜像快照，不会重复提交或盲目覆盖数据库。';
  const canRetryFailed = Boolean(
    rollout && !rollout.unverified && !rollout.legacy && !rollout.abortedBeforeCutover && failedRegions.length > 0
  );
  const canSafeRollback = Boolean(
    rollout && !rollout.unverified && !rollout.legacy && !rollout.abortedBeforeCutover && (
      rollout.recoveryPolicy?.image_only_rollback_safe === true ||
      (rollout.recoveryPolicy?.requires_operator_db_check !== true && regions.some(hasRegionPreviousTargets))
    )
  );
  const nextParts = [];
  if (canRetryFailed) nextParts.push(`点击“仅重试失败集群”修复 ${failedRegions.map(r => r.region_name).join('、')}`);
  if (canSafeRollback) nextParts.push('或点击“安全回退至升级前版本”恢复旧镜像');
  nextParts.push('也可先点击“立即核实状态”确认最新进展');
  return {
    where,
    impact,
    platformAction,
    nextSteps: nextParts.join('，') + '。',
    failedRegions: failedRegions.map(r => r.region_name),
    verifiedCompletedRegions: verifiedCompletedRegions.map(r => r.region_name),
    unverifiedRegions: unverifiedRegions.map(r => r.region_name),
    canRetryFailed,
    canSafeRollback
  };
};

@connect()
export default class OnlineUpgrade extends PureComponent {
  state = {
    versions: [],
    version: '',
    detail: {},
    loading: true,
    detailLoading: false,
    preflightLoading: false,
    preflightPreview: null,
    feedStatus: 'loading',
    restoring: false,
    restoreError: '',
    error: '',
    rollout: null,
    reconnecting: false,
    verifyingPlatformVersion: false,
    verifiedPlatformVersion: '',
    elapsedSec: 0,
    showRolloutDetails: false,
    showRolloutNotes: false,
    completedBannerVersion: ''
  };
  disposed = false;
  generation = 0;
  pollInFlight = false;
  pollStartedAt = 0;

  componentDidMount() {
    this.restore();
    this.loadVersions();
    this.startElapsedTicker();
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  componentWillUnmount() {
    this.disposed = true;
    this.generation += 1;
    clearTimeout(this.timer);
    this.timer = null;
    if (this.elapsedInterval && typeof clearInterval === 'function') {
      clearInterval(this.elapsedInterval);
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  handleVisibilityChange = () => {
    if (this.disposed || typeof document === 'undefined' || document.visibilityState !== 'visible') return;
    const { rollout } = this.state;
    if (!rollout || TERMINAL_ROLLOUT_PHASES.has(rollout.phase)) return;
    if (this.pollInFlight && Date.now() - (this.pollStartedAt || 0) < 15000) return;
    if (rollout.phase === 'rolling_back' && rollout.mode === 'rollback') this.pollRollback();
    else if (rollout.phase === 'pending' || rollout.phase === 'rolling_back') this.poll();
  };

  schedulePoll = (fn, delayMs = 2500) => {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      fn();
    }, delayMs);
  };

  startElapsedTicker = () => {
    if (typeof setInterval !== 'function') return;
    if (this.elapsedInterval && typeof clearInterval === 'function') clearInterval(this.elapsedInterval);
    this.elapsedInterval = setInterval(() => {
      const { rollout } = this.state;
      if (this.disposed || !rollout?.startedAt) return;
      if (TERMINAL_ROLLOUT_PHASES.has(rollout.phase)) return;
      const elapsedSec = Math.max(0, Math.floor((Date.now() - rollout.startedAt) / 1000));
      if (elapsedSec !== this.state.elapsedSec) {
        this.setState({ elapsedSec });
      }
      // Self-heal auto-polling if a previous timer/effect wedged during Console Pod switchover.
      if ((rollout.phase === 'pending' || rollout.phase === 'rolling_back') && !this.timer) {
        const stuckMs = this.pollInFlight ? (Date.now() - (this.pollStartedAt || 0)) : 25000;
        if (!this.pollInFlight || stuckMs > 25000) {
          if (rollout.phase === 'rolling_back' && rollout.mode === 'rollback') this.pollRollback();
          else this.poll();
        }
      }
    }, 1000);
  };

  storageKey = () => `rainbond.online-upgrade:${globalUtil.getCurrEnterpriseId()}`;
  saved = () => {
    try {
      const value = JSON.parse(window.localStorage.getItem(this.storageKey()) || 'null');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch (_) { return null; }
  };
  persist = rollout => {
    if (rollout.legacy) return;
    const {
      recordId, version, targets, expectedRegionNames, plan, submissionReceipt,
      hadSubmissionError, submissionError, recoveryPolicy, rollbackHistory, startedAt, mode
    } = rollout;
    try {
      window.localStorage.setItem(this.storageKey(), JSON.stringify({
        ...(recordId ? { recordId } : {}),
        version, targets, expectedRegionNames,
        plan: plan || null, submissionReceipt: submissionReceipt || null,
        ...(startedAt ? { startedAt } : {}),
        ...(mode ? { mode } : {}),
        ...(recoveryPolicy ? { recoveryPolicy } : {}),
        ...(Array.isArray(rollbackHistory) && rollbackHistory.length ? { rollbackHistory } : {}),
        ...(hadSubmissionError ? { hadSubmissionError: true, submissionError: submissionError || '' } : {})
      }));
    } catch (_) { /* Optional recovery. */ }
  };
  clearSaved = () => {
    try {
      if (window.localStorage && typeof window.localStorage.removeItem === 'function') {
        window.localStorage.removeItem(this.storageKey());
      }
    } catch (_) { /* Optional cleanup. */ }
  };
  fetchServerRecordState = async () => {
    try {
      const response = await this.request({ operation: 'record' });
      if (!response || typeof response !== 'object' || response.__onlineUpgradeRequestFailure) {
        return { ok: false, record: null };
      }
      const envelope = response?.response_data && typeof response.response_data === 'object' ? response.response_data : response;
      const code = Number(envelope?.code ?? response?._code ?? response?.status_code ?? 0);
      if (code && (code < 200 || code >= 300)) {
        return { ok: false, record: null };
      }
      const data = envelope?.data && typeof envelope.data === 'object' ? envelope.data : envelope;
      const hasRecordEnvelope = Boolean(
        data && typeof data === 'object' && (
          Object.prototype.hasOwnProperty.call(data, 'record') ||
          Object.prototype.hasOwnProperty.call(data, 'bean')
        )
      );
      if (!hasRecordEnvelope) {
        return { ok: false, record: null };
      }
      const record = data.record || data.bean || null;
      return { ok: true, record: serverRecordToCandidate(record) };
    } catch (_) {
      return { ok: false, record: null };
    }
  };
  fetchServerRecord = async () => {
    const state = await this.fetchServerRecordState();
    return state.record;
  };
  syncServerRecord = (action, recordId = '') => {
    if (!recordId) return;
    Promise.resolve(this.request({ operation: 'recordUpdate', action, recordId })).catch(() => {});
  };
  fetchClusters = () => new Promise((resolve, reject) => {
    let settled = false;
    let guardTimer = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (guardTimer) clearTimeout(guardTimer);
      fn(value);
    };
    try {
      this.props.dispatch({
        type: 'region/fetchEnterpriseClusters',
        payload: { enterprise_id: globalUtil.getCurrEnterpriseId() },
        callback: response => (
          expectedUpgradeRegions(response?.list).length
            ? finish(resolve, response.list)
            : finish(reject, new Error(t('noRegions')))
        ),
        handleError: err => finish(reject, err || new Error(t('unavailable')))
      });
      if (!settled && typeof setTimeout === 'function') {
        guardTimer = setTimeout(() => finish(reject, new Error(t('unavailable'))), 10000);
      }
    } catch (err) {
      finish(reject, err);
    }
  });
  fetchFreshPlatformVersion = () => new Promise(resolve => {
    if (typeof this.props.dispatch !== 'function') {
      resolve(null);
      return;
    }
    let settled = false;
    let guardTimer = null;
    const finish = value => {
      if (settled) return;
      settled = true;
      if (guardTimer) clearTimeout(guardTimer);
      resolve(value);
    };
    try {
      this.props.dispatch({
        type: 'global/fetchRainbondInfo',
        callback: bean => finish((bean && bean.version && bean.version.value) || null),
        handleError: () => finish(null)
      });
      // Bound wait so a dropped dva effect during Console Pod switchover NEVER freezes poll() forever!
      if (!settled && typeof setTimeout === 'function') {
        guardTimer = setTimeout(() => finish(null), 8000);
      }
    } catch (_) {
      finish(null);
    }
  });
  refreshPlatformInfo = () => {
    if (typeof this.props.dispatch !== 'function') return;
    const generation = this.generation;
    try {
      this.props.dispatch({
        type: 'global/fetchRainbondInfo',
        callback: bean => {
          if (!this.current(generation)) return;
          const nextVersion = bean && bean.version && bean.version.value;
          this.loadVersions(nextVersion);
        },
        handleError: () => {
          if (this.current(generation)) this.loadVersions();
        }
      });
    } catch (_) { /* Optional refresh when running outside full store. */ }
  };

  restore = async () => {
    clearTimeout(this.timer);
    let candidate = this.saved();
    const generation = this.generation;
    const sequence = this.restoreSequence = (this.restoreSequence || 0) + 1;
    if (!candidate || !hasSavedProof(candidate)) {
      const serverCandidate = await this.fetchServerRecord();
      if (!this.current(generation) || sequence !== this.restoreSequence) return;
      if (serverCandidate) {
        candidate = serverCandidate;
      }
    }
    if (!candidate) return;
    const names = expectedUpgradeRegions(Array.isArray(candidate.expectedRegionNames)
      ? candidate.expectedRegionNames.map(region_name => ({ region_name })) : []);
    const unconfirmed = {
      recordId: candidate.recordId || '',
      version: candidate.version, targets: candidate.targets, expectedRegionNames: names,
      regions: names.map(region_name => ({ region_name, components: [] })),
      phase: 'unconfirmed', unverified: true, fromRestore: true
    };
    const retryable = hasSavedProof(candidate) || candidate.serverStatus === 'submitting';
    const initialRollout = retryable
      ? { ...unconfirmed, phase: 'pending', unverified: false }
      : unconfirmed;
    this.setState({ rollout: initialRollout, restoring: true, restoreError: '', completedBannerVersion: '' });
    try {
      if (typeof candidate.version !== 'string' || !candidate.version || !validTargets(candidate.targets) || !names.length) {
        throw nonRetryableError(t('restoreInvalid'));
      }
      if (candidate.serverStatus === 'submitting' && !hasSavedProof(candidate)) {
        const attempts = (this.submittingRechecks || 0) + 1;
        this.submittingRechecks = attempts;
        if (attempts > MAX_SUBMITTING_RECHECKS) {
          this.submittingRechecks = 0;
          throw nonRetryableError(t('unconfirmed'));
        }
        this.setState({ rollout: initialRollout, restoring: true, reconnecting: true, restoreError: '' });
        this.timer = setTimeout(this.restore, 2500);
        return;
      }
      this.submittingRechecks = 0;
      if (candidate.serverStatus === 'unconfirmed' && !hasSavedProof(candidate)) {
        throw nonRetryableError(candidate.reconciledMessage || t('unconfirmed'));
      }
      if (!retryable) {
        throw nonRetryableError(t('restoreInvalid'));
      }
      const [images, clusters] = await Promise.all([
        this.request({ operation: 'images', version: candidate.version }), this.fetchClusters()
      ]);
      if (!this.current(generation) || sequence !== this.restoreSequence) return;
      const feedImages = images && images.response_data;
      const feedUnavailable = isEmptyObject(feedImages);
      // When the external version feed is temporarily offline/empty, rely on the
      // saved proved target map instead of discarding recovery into unconfirmed.
      const referenceTargets = feedUnavailable ? candidate.targets : feedImages;
      if (!validTargets(referenceTargets) || !sameUpgradeTargets(candidate.targets, referenceTargets)
        || !matchesExpectedUpgradeRegions(names, clusters)) {
        throw nonRetryableError(t('restoreMismatch'));
      }
      let plan;
      let submission;
      let legacy = false;
      if (acceptedLegacyUpgrade(candidate, referenceTargets, names)) {
        legacy = true;
      } else {
        const validated = validateUpgradePlan(candidate.plan, referenceTargets, names);
        submission = normalizeUpgradeSubmission(candidate.submissionReceipt, referenceTargets, names);
        if (!validated.success || !submission.plan || !sameUpgradePlans(validated.plan, submission.plan)) {
          throw nonRetryableError(t('restoreInvalid'));
        }
        plan = validated.plan;
      }
      const isServerRollback = candidate.serverStatus === 'rolling_back' || candidate.mode === 'rollback';
      const rbTargetsMap = candidate.rollbackState?.targets_by_region || null;
      const receiptRegions = Array.isArray(candidate.submissionReceipt?.response_data?.data?.regions)
        ? candidate.submissionReceipt.response_data.data.regions
        : [];
      const regions = (legacy ? names.map(region_name => ({ region_name, targets: { ...candidate.targets }, omitted_components: [] }))
        : plan.regions).map(region => {
        const recReg = receiptRegions.find(item => item && item.region_name === region.region_name) || {};
        return {
          ...region,
          ...(recReg.upgrade_id ? { upgrade_id: recReg.upgrade_id } : {}),
          ...(recReg.watchdog_status ? { watchdog_status: recReg.watchdog_status } : {}),
          ...(recReg.watchdog_job ? { watchdog_job: recReg.watchdog_job } : {}),
          targets: isServerRollback && rbTargetsMap && rbTargetsMap[region.region_name]
            ? { ...rbTargetsMap[region.region_name] }
            : region.targets,
          components: [],
          error: ''
        };
      });
      const failed = !legacy && !isServerRollback && !submission.success;
      const rollout = {
        recordId: candidate.recordId || '',
        version: candidate.version, targets: { ...candidate.targets }, expectedRegionNames: [...names],
        plan: isServerRollback && plan && rbTargetsMap ? {
          ...plan,
          regions: plan.regions.map(r => rbTargetsMap[r.region_name] ? { ...r, targets: { ...rbTargetsMap[r.region_name] } } : r)
        } : plan,
        submissionReceipt: candidate.submissionReceipt, legacy, regions,
        recoveryPolicy: candidate.recoveryPolicy || null,
        rollbackState: candidate.rollbackState || null,
        rollbackHistory: Array.isArray(candidate.rollbackHistory) ? candidate.rollbackHistory : [],
        startedAt: candidate.startedAt || Date.now(),
        mode: isServerRollback ? 'rollback' : (candidate.mode || 'upgrade'),
        submissionFailed: failed,
        hadSubmissionError: Boolean(failed || candidate.hadSubmissionError),
        submissionError: failed ? (submission.errors.join('; ') || t('partialFailure')) : (candidate.submissionError || ''),
        fromRestore: true,
        fromServerRecord: Boolean(candidate.fromServerRecord),
        phase: candidate.serverStatus === 'rolled_back'
          ? 'rolled_back'
          : isServerRollback
            ? 'rolling_back'
            : failed ? 'failed' : 'pending'
      };
      this.persist(rollout);
      this.setState({
        rollout, restoring: false, reconnecting: false, restoreError: '',
        error: failed ? t('partialFailure') : ''
      }, () => {
        if (rollout.phase === 'rolling_back') this.pollRollback();
        else if (!failed && rollout.phase !== 'rolled_back') this.poll();
      });
    } catch (error) {
      if (!this.current(generation) || sequence !== this.restoreSequence) return;
      if (retryable && !error?.nonRetryable) {
        this.setState({
          rollout: initialRollout, restoring: true, reconnecting: true, restoreError: ''
        });
        this.timer = setTimeout(this.restore, 2500);
        return;
      }
      this.setState({
        rollout: unconfirmed, restoring: false, reconnecting: false,
        restoreError: messageOf(error) || t('restoreInvalid')
      });
    }
  };
  current = generation => !this.disposed && generation === this.generation;
  request = payload => new Promise((resolve, reject) => this.props.dispatch({
    type: 'onlineUpgrade/request', payload,
    callback: response => {
      if (response?.__onlineUpgradeRequestFailure && !['start', 'status', 'plan', 'retryFailed', 'rollback', 'recordUpdate'].includes(payload.operation)) {
        reject(new Error(t('unavailable')));
      } else {
        resolve(response);
      }
    },
    onError: reject
  }));

  loadVersions = async (installedOverride, notifyUpToDate = false) => {
    const generation = this.generation;
    const sequence = this.versionsSequence = (this.versionsSequence || 0) + 1;
    this.setState({ loading: true, error: '' });
    try {
      const response = await this.request({ operation: 'versions' });
      if (!this.current(generation) || sequence !== this.versionsSequence) return;
      const installed = typeof installedOverride === 'string' && installedOverride
        ? installedOverride
        : this.props.rainbondInfo?.version?.value;
      const rawVersions = Array.isArray(response.response_data)
        ? response.response_data.filter(item => typeof item === 'string')
        : [];
      const versions = rawVersions.filter(item => isNewerVersion(item, installed));
      const feedStatus = rawVersions.length === 0
        ? 'unavailable'
        : versions.length === 0
          ? 'up_to_date'
          : 'available';
      this.setState({
        versions,
        feedStatus,
        loading: false,
        ...(versions.length ? {} : { version: '', detail: {} })
      });
      if (versions.length) {
        const nextSelected = versions.includes(this.state.version) ? this.state.version : versions[0];
        this.selectVersion(nextSelected);
      } else if (notifyUpToDate && feedStatus === 'up_to_date' && message && typeof message.success === 'function') {
        message.success(t('upToDateToast'));
      }
    } catch (error) {
      if (this.current(generation) && sequence === this.versionsSequence) {
        this.setState({ loading: false, feedStatus: 'unavailable', versions: [], version: '', detail: {}, error: messageOf(error) });
      }
    }
  };

  selectVersion = async version => {
    const generation = this.generation;
    const sequence = this.detailSequence = (this.detailSequence || 0) + 1;
    this.setState({ version, detail: {}, detailLoading: true, preflightPreview: null, error: '' });
    try {
      const response = await this.request({ operation: 'details', version });
      if (this.current(generation) && sequence === this.detailSequence) {
        this.setState({ detail: response.response_data || {}, detailLoading: false });
        this.runPreflightPreview(version);
      }
    } catch (error) {
      if (this.current(generation) && sequence === this.detailSequence) {
        this.setState({ detailLoading: false, error: messageOf(error) });
      }
    }
  };

  runPreflightPreview = async version => {
    if (!version || this.disposed) return;
    const generation = this.generation;
    const sequence = this.preflightSequence = (this.preflightSequence || 0) + 1;
    // Immediately clear stale preflight results so Upgrade stays disabled until THIS version is verified.
    this.setState({ preflightLoading: true, preflightPreview: null });
    try {
      const images = await this.request({ operation: 'images', version });
      if (!this.current(generation) || sequence !== this.preflightSequence) return;
      const targets = images?.response_data;
      if (!validTargets(targets)) {
        this.setState({
          preflightLoading: false,
          preflightPreview: { version, status: 'blocked', canUpgrade: false, regions: [], error: t('invalidTargets') }
        });
        return;
      }
      let clusters = this.props.cluster_info;
      if (!Array.isArray(clusters) || !clusters.length) {
        clusters = await this.fetchClusters();
      }
      if (!this.current(generation) || sequence !== this.preflightSequence) return;
      const expectedRegionNames = expectedUpgradeRegions(clusters);
      if (!expectedRegionNames.length) {
        this.setState({
          preflightLoading: false,
          preflightPreview: { version, status: 'blocked', canUpgrade: false, regions: [], error: t('noRegions') }
        });
        return;
      }
      const response = await this.request({ operation: 'plan', version, targets, expectedRegionNames });
      if (!this.current(generation) || sequence !== this.preflightSequence) return;
      const envelope = response?.response_data || response || {};
      const payload = envelope.data || response || {};
      const regions = Array.isArray(payload.regions) ? payload.regions : [];
      const blocked = Boolean(
        response?.__onlineUpgradeRequestFailure ||
        payload.success === false ||
        !regions.length ||
        regions.some(r => r && r.success === false)
      );
      const hasUnknown = regions.some(r =>
        r && (r.preflight_status === 'legacy_core_no_preflight' || r.preflight?.status === 'unknown' ||
          (Array.isArray(r.preflight?.checks) && r.preflight.checks.some(c => c && c.status === 'unknown')))
      );
      this.setState({
        preflightLoading: false,
        preflightPreview: {
          version,
          targets,
          expectedRegionNames,
          regions,
          canUpgrade: !blocked && regions.length > 0,
          status: blocked ? 'blocked' : hasUnknown ? 'unknown' : 'ready',
          error: blocked ? extractEnvelopeError(response, t('preflightBlocked')) : ''
        }
      });
    } catch (err) {
      if (this.current(generation) && sequence === this.preflightSequence) {
        this.setState({
          preflightLoading: false,
          preflightPreview: {
            version,
            targets: null,
            expectedRegionNames: [],
            regions: [],
            canUpgrade: false,
            status: 'blocked',
            error: messageOf(err) || t('preflightBlocked')
          }
        });
      }
    }
  };

  toggleRolloutNotes = () => {
    const { showRolloutNotes, rollout, detail } = this.state;
    const nextVisible = !showRolloutNotes;
    this.setState({ showRolloutNotes: nextVisible });
    if (nextVisible && rollout?.version && detail?.tag_name !== rollout.version) {
      this.selectVersion(rollout.version);
    }
  };

  confirm = () => {
    const version = this.state.version;
    Modal.confirm({
      title: version ? t('confirmUpgradeTitle', { version }) : t('confirm'),
      content: t('confirmHint'),
      okText: version ? t('upgradeToVersion', { version }) : t('submit'),
      cancelText: t('cancel'),
      onOk: () => !this.disposed && version === this.state.version && this.start(version)
    });
  };

  dismissCompleted = () => {
    const recordId = this.state.rollout?.recordId || '';
    this.clearSaved();
    this.syncServerRecord('complete', recordId);
    this.setState({
      rollout: null,
      showRolloutDetails: false,
      showRolloutNotes: false,
      completedBannerVersion: '',
      error: '',
      restoreError: '',
      reconnecting: false
    });
    this.loadVersions();
  };

  archiveStaleRecord = () => {
    const verifiedVersion = this.state.rollout?.verifiedInstalledVersion || this.state.verifiedPlatformVersion || '';
    clearTimeout(this.timer);
    this.timer = null;
    // Clear ONLY browser localStorage for the confirmed stale cache — never claim success or mutate server/cluster.
    this.clearSaved();
    this.setState({
      rollout: null,
      restoring: false,
      restoreError: '',
      error: '',
      reconnecting: false,
      completedBannerVersion: '',
      showRolloutDetails: false,
      showRolloutNotes: false
    });
    this.loadVersions(verifiedVersion || undefined);
  };

  archiveAbortedRecord = () => {
    const recordId = this.state.rollout?.recordId || '';
    const verifiedVersion = this.state.verifiedPlatformVersion || '';
    clearTimeout(this.timer);
    this.timer = null;
    this.clearSaved();
    if (recordId) this.syncServerRecord('abort', recordId);
    this.setState({
      rollout: null,
      restoring: false,
      restoreError: '',
      error: '',
      reconnecting: false,
      completedBannerVersion: '',
      showRolloutDetails: false,
      showRolloutNotes: false
    });
    this.loadVersions(verifiedVersion || undefined);
  };

  tryReconcileStaleBrowserRecord = async (rollout, regions, generation, sequence) => {
    if (!isStaleBrowserCacheCandidate(rollout, regions)) return false;
    const [serverState, freshVersion] = await Promise.all([
      this.fetchServerRecordState(),
      this.fetchFreshPlatformVersion()
    ]);
    if (!this.current(generation) || sequence !== this.pollSequence) return true;
    const installedVersion = freshVersion || this.props.rainbondInfo?.version?.value || '';
    const platformStrictlyNewer = Boolean(
      installedVersion && parseSemver(rollout.version) && isNewerVersion(installedVersion, rollout.version)
    );
    if (serverState.ok && serverState.record && !matchesServerUpgradeRecord(rollout, serverState.record)) {
      // Authoritative server has a DIFFERENT active upgrade task; recover it instead of the stale cache.
      this.clearSaved();
      this.restore();
      return true;
    }
    if (serverState.ok && !matchesServerUpgradeRecord(rollout, serverState.record) && platformStrictlyNewer) {
      const staleNext = {
        ...rollout,
        regions,
        phase: 'stale',
        finishedAt: rollout.finishedAt || Date.now(),
        verifiedInstalledVersion: installedVersion,
        candidateVerifying: false,
        rollingOutSupervisor: false,
        autoRollingBack: false,
        observingSupervisor: false,
        waitingSupervisor: false
      };
      this.setState({
        rollout: staleNext,
        verifiedPlatformVersion: installedVersion,
        verifyingPlatformVersion: false,
        loading: false,
        reconnecting: false,
        error: ''
      });
      return true;
    }
    return false;
  };

  confirmDismissRecord = () => {
    Modal.confirm({
      title: t('dismissConfirmTitle'),
      content: t('dismissConfirmHint'),
      okText: t('dismissConfirmOk'),
      okType: 'danger',
      cancelText: t('cancel'),
      onOk: () => {
        if (this.disposed) return;
        const recordId = this.state.rollout?.recordId || '';
        clearTimeout(this.timer);
        this.clearSaved();
        this.syncServerRecord('dismiss', recordId);
        this.setState({
          rollout: null,
          restoring: false,
          restoreError: '',
          error: '',
          reconnecting: false,
          showRolloutDetails: false,
          showRolloutNotes: false
        });
        this.loadVersions();
      }
    });
  };

  start = async version => {
    const generation = ++this.generation;
    clearTimeout(this.timer);
    this.setState({
      loading: true, restoring: false, restoreError: '', error: '', reconnecting: false,
      showRolloutDetails: false, showRolloutNotes: false, completedBannerVersion: ''
    });
    let rollout;
    try {
      const images = await this.request({ operation: 'images', version });
      if (!this.current(generation)) return;
      const targets = images.response_data;
      if (!validTargets(targets)) throw new Error(t('invalidTargets'));
      let clusters = this.props.cluster_info;
      if (!Array.isArray(clusters) || !clusters.length) {
        clusters = await this.fetchClusters();
      }
      if (!this.current(generation)) return;
      const expectedRegionNames = expectedUpgradeRegions(clusters);
      if (!expectedRegionNames.length) throw new Error(t('noRegions'));
      rollout = {
        version, targets, expectedRegionNames,
        regions: expectedRegionNames.map(region_name => ({ region_name, targets: { ...targets }, components: [] })),
        phase: 'unconfirmed', unverified: true, plan: null, submissionReceipt: null, fromRestore: false
      };
      this.persist(rollout);
      this.setState({ rollout });
      const response = await this.request({ operation: 'start', version, targets, expectedRegionNames });
      const responseData = response?.response_data?.data || response?.data || response || {};
      const activeDupRecord = (response?.status_code === 409 || response?._code === 409)
        && responseData?.preflight_code === 'UPGRADE_ALREADY_IN_PROGRESS'
        && serverRecordToCandidate(responseData.upgrade_record || responseData?.bean?.upgrade_record);
      if (activeDupRecord) {
        this.persist(activeDupRecord);
        if (!this.current(generation)) return;
        this.restore();
        return;
      }
      const result = normalizeUpgradeSubmission(response, targets, expectedRegionNames);
      const completeRegionSet = matchesExpectedUpgradeRegions(expectedRegionNames, result.regions);
      const plan = result.plan;
      const regions = rollout.regions.map(region => {
        const planned = plan?.regions.find(item => item.region_name === region.region_name);
        const receipt = result.regions.find(item => item.region_name === region.region_name);
        return {
          ...region, ...(receipt || {}), ...(planned || {}), region_name: region.region_name,
          targets: planned ? planned.targets : region.targets, omitted_components: planned ? planned.omitted_components : []
        };
      });
      const accepted = result.success && completeRegionSet && !!plan;
      const submissionReceipt = projectUpgradeReceipt(response);
      const recordId = responseData?.upgrade_record?.record_id || '';
      const recoveryPolicy = responseData?.upgrade_record?.recovery_policy || null;
      const rollbackHistory = Array.isArray(responseData?.upgrade_record?.rollback_history) ? responseData.upgrade_record.rollback_history : [];
      rollout = {
        ...rollout, recordId, plan, submissionReceipt, regions,
        recoveryPolicy, rollbackHistory,
        startedAt: rollout.startedAt || Date.now(),
        mode: 'upgrade',
        phase: accepted ? 'pending' : plan ? 'failed' : 'unconfirmed',
        submissionFailed: !accepted,
        hadSubmissionError: !accepted,
        submissionError: accepted ? '' : (result.errors.join('; ') || t(plan ? 'partialFailure' : 'unconfirmed')),
        unverified: !plan, fromRestore: false
      };
      // Always persist the received receipt even if the user switched pages while POST was in flight.
      this.persist(rollout);
      if (!this.current(generation)) return;
      this.setState({
        rollout, loading: false, verifyingPlatformVersion: false,
        error: accepted ? '' : t(plan ? 'partialFailure' : 'unconfirmed')
      }, () => { if (accepted) this.poll(); });
    } catch (error) {
      // Preserve exact targets when the response is lost during API replacement.
      // The administrator can explicitly refresh status without resubmitting.
      if (rollout) {
        rollout = { ...rollout, plan: null, submissionReceipt: null, unverified: true, phase: 'unconfirmed' };
        this.persist(rollout);
      }
      if (!this.current(generation)) return;
      this.setState({
        loading: false, error: rollout ? t('unconfirmed') : messageOf(error),
        ...(rollout ? { rollout, reconnecting: false } : {})
      });
    }
  };

  confirmRetryFailed = () => {
    const { rollout } = this.state;
    if (!rollout) return;
    const guidance = buildFailureGuidance(rollout);
    if (!guidance.failedRegions.length) return;
    Modal.confirm({
      title: t('retryFailedConfirmTitle'),
      content: t('retryFailedConfirmHint', { regions: guidance.failedRegions.join('、') }),
      okText: t('retryFailedRegions'),
      cancelText: t('cancel'),
      onOk: () => !this.disposed && this.retryFailed()
    });
  };

  retryFailed = async () => {
    const { rollout } = this.state;
    if (this.disposed || !rollout || !validTargets(rollout.targets)) return;
    const generation = ++this.generation;
    clearTimeout(this.timer);
    this.setState({ loading: true, error: '', restoreError: '' });
    try {
      const response = await this.request({
        operation: 'retryFailed',
        version: rollout.version,
        targets: rollout.targets,
        expectedRegionNames: rollout.expectedRegionNames
      });
      if (response?.__onlineUpgradeRequestFailure && (response.status_code === 409 || response._code === 409)) {
        if (!this.current(generation)) return;
        this.setState({ loading: false, error: extractEnvelopeError(response, t('partialFailure')) });
        return;
      }
      const result = normalizeUpgradeSubmission(response, rollout.targets, rollout.expectedRegionNames);
      const completeRegionSet = matchesExpectedUpgradeRegions(rollout.expectedRegionNames, result.regions);
      const plan = result.plan || rollout.plan;
      const regions = rollout.regions.map(region => {
        const planned = plan?.regions?.find(item => item.region_name === region.region_name);
        const receipt = result.regions.find(item => item.region_name === region.region_name);
        return {
          ...region, ...(receipt || {}), ...(planned || {}), region_name: region.region_name,
          targets: planned ? planned.targets : region.targets,
          omitted_components: planned ? planned.omitted_components : (region.omitted_components || [])
        };
      });
      const accepted = result.success && completeRegionSet && !!plan;
      const responseData = response?.response_data?.data || response?.data || response || {};
      const next = {
        ...rollout,
        plan,
        submissionReceipt: projectUpgradeReceipt(response),
        recoveryPolicy: responseData?.upgrade_record?.recovery_policy || rollout.recoveryPolicy,
        regions,
        phase: accepted ? 'pending' : 'failed',
        submissionFailed: !accepted,
        hadSubmissionError: true,
        submissionError: accepted ? '' : (result.errors.join('; ') || t('partialFailure')),
        unverified: false
      };
      this.persist(next);
      if (!this.current(generation)) return;
      this.setState({ rollout: next, loading: false, error: accepted ? '' : t('partialFailure') }, () => {
        if (accepted) this.poll();
      });
    } catch (error) {
      if (!this.current(generation)) return;
      this.setState({ loading: false, error: messageOf(error) });
    }
  };

  confirmSafeRollback = () => {
    const { rollout } = this.state;
    if (!rollout) return;
    Modal.confirm({
      title: t('rollbackConfirmTitle'),
      content: t('rollbackConfirmHint'),
      okText: t('safeRollback'),
      okType: 'danger',
      cancelText: t('cancel'),
      onOk: () => !this.disposed && this.executeRollback()
    });
  };

  executeRollback = async () => {
    const { rollout } = this.state;
    if (this.disposed || !rollout) return;
    const generation = ++this.generation;
    clearTimeout(this.timer);
    const guidance = buildFailureGuidance(rollout);
    const targetRegions = guidance.failedRegions.length ? guidance.failedRegions : rollout.expectedRegionNames;
    this.setState({ loading: true, error: '', restoreError: '' });
    try {
      const response = await this.request({
        operation: 'rollback',
        regions: targetRegions,
        recordId: rollout.recordId || ''
      });
      if (!this.current(generation)) return;
      const envelope = response?.response_data || response || {};
      const payload = envelope.data || response || {};
      const ok = !response?.__onlineUpgradeRequestFailure && payload.success === true;
      if (!ok) {
        this.setState({ loading: false, error: extractEnvelopeError(response, t('unavailable')) });
        return;
      }
      const rbRegions = Array.isArray(payload.regions) ? payload.regions : [];
      const mergedRegions = rollout.regions.map(region => {
        const rb = rbRegions.find(item => item && item.region_name === region.region_name);
        if (!rb) return region;
        return {
          ...region,
          targets: rb.targets || region.targets,
          components: Array.isArray(rb.components) ? rb.components : [],
          error: rb.error || '',
          success: rb.success
        };
      });
      const updatedRecord = payload.upgrade_record || null;
      const next = {
        ...rollout,
        mode: 'rollback',
        phase: 'rolling_back',
        submissionFailed: false,
        regions: mergedRegions,
        rollbackHistory: Array.isArray(updatedRecord?.rollback_history) ? updatedRecord.rollback_history : (rollout.rollbackHistory || []),
        plan: rollout.plan ? {
          ...rollout.plan,
          regions: rollout.plan.regions.map(r => {
            const rb = rbRegions.find(item => item && item.region_name === r.region_name);
            return rb && rb.targets ? { ...r, targets: rb.targets } : r;
          })
        } : rollout.plan
      };
      this.persist(next);
      this.setState({ rollout: next, loading: false, error: '' }, () => this.pollRollback());
    } catch (error) {
      if (!this.current(generation)) return;
      this.setState({ loading: false, error: messageOf(error) });
    }
  };

  pollRollback = async () => {
    clearTimeout(this.timer);
    this.timer = null;
    const { rollout } = this.state;
    if (this.disposed || !rollout || rollout.mode !== 'rollback') return;
    const generation = this.generation;
    const sequence = this.pollSequence = (this.pollSequence || 0) + 1;
    this.pollInFlight = true;
    this.pollStartedAt = Date.now();
    try {
      const regions = await Promise.all(rollout.regions.map(async region => {
        const regionPlan = rollout.plan?.regions?.find(r => r.region_name === region.region_name);
        let response;
        try {
          response = await this.request({
            operation: 'status',
            region: region.region_name,
            targets: region.targets,
            regionPlan
          });
        } catch (_) { /* transient retry */ }
        const snapshot = normalizeUpgradeStatus(response, region.targets, regionPlan);
        return { ...region, snapshot, components: snapshot.components, error: snapshot.error };
      }));
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      const allCompleted = regions.every(r => r.snapshot && r.snapshot.completed === true);
      const anyFailed = regions.some(r => r.components.some(c => c.status === 'Failed'));
      const nextPhase = allCompleted ? 'rolled_back' : anyFailed ? 'failed' : 'rolling_back';
      const next = {
        ...rollout,
        regions,
        phase: nextPhase,
        ...(TERMINAL_ROLLOUT_PHASES.has(nextPhase) ? { finishedAt: rollout.finishedAt || Date.now() } : {})
      };
      if (allCompleted) {
        if (rollout.recordId) {
          const confirmed = await this.request({
            operation: 'recordUpdate',
            action: 'rollback_complete',
            recordId: rollout.recordId
          });
          if (!this.current(generation) || sequence !== this.pollSequence) return;
          const cEnvelope = confirmed?.response_data || confirmed || {};
          const cPayload = cEnvelope.data || confirmed || {};
          if (confirmed?.__onlineUpgradeRequestFailure || cPayload.success === false) {
            const waitingRb = { ...rollout, regions, phase: 'rolling_back' };
            this.persist(waitingRb);
            this.setState({ rollout: waitingRb, loading: false, reconnecting: false });
            this.schedulePoll(this.pollRollback, 2500);
            return;
          }
        }
        const freshVer = await this.fetchFreshPlatformVersion();
        if (!this.current(generation) || sequence !== this.pollSequence) return;
        this.clearSaved();
        this.setState({
          rollout: { ...next, oldVersionAvailable: true },
          verifiedPlatformVersion: freshVer || '',
          loading: false,
          reconnecting: false,
          error: ''
        });
        this.loadVersions(freshVer || undefined);
        return;
      }
      this.persist(next);
      this.setState({ rollout: next, loading: false, reconnecting: regions.some(r => !r.snapshot?.success) });
      if (!anyFailed) this.schedulePoll(this.pollRollback, 2500);
    } catch (_) {
      if (this.current(generation) && sequence === this.pollSequence) {
        this.setState({ reconnecting: true });
        this.schedulePoll(this.pollRollback, 2500);
      }
    } finally {
      if (sequence === this.pollSequence) {
        this.pollInFlight = false;
      }
    }
  };

  rejectPoll = (rollout, messageText) => {
    const failed = {
      ...rollout, phase: 'failed', submissionFailed: true,
      regions: rollout.regions.map(region => ({ ...region, components: [], snapshot: undefined, omitted_components: [] }))
    };
    this.setState({ rollout: failed, loading: false, error: messageText });
  };

  poll = async () => {
    clearTimeout(this.timer);
    this.timer = null;
    const { rollout } = this.state;
    if (this.disposed || !rollout) return;
    if (rollout.unverified) { this.restore(); return; }
    if (!matchesExpectedUpgradeRegions(rollout.expectedRegionNames, rollout.regions)) {
      this.rejectPoll(rollout, t('regionMismatch'));
      return;
    }
    let plannedRegions;
    if (rollout.legacy) {
      if (!rollout.regions.every(region => sameUpgradeTargets(region.targets, rollout.targets))) {
        this.rejectPoll(rollout, t('restoreInvalid'));
        return;
      }
      plannedRegions = rollout.expectedRegionNames.map(region_name => ({ region_name, targets: { ...rollout.targets }, omitted_components: [] }));
    } else {
      const validated = validateUpgradePlan(rollout.plan, rollout.targets, rollout.expectedRegionNames);
      if (!validated.success) {
        this.rejectPoll(rollout, t('restoreInvalid'));
        return;
      }
      plannedRegions = validated.plan.regions;
    }
    const generation = this.generation;
    const sequence = this.pollSequence = (this.pollSequence || 0) + 1;
    this.pollInFlight = true;
    this.pollStartedAt = Date.now();
    try {
      const regions = await Promise.all(plannedRegions.map(async regionPlan => {
        const region = { ...rollout.regions.find(item => item.region_name === regionPlan.region_name), ...regionPlan };
        let response;
        try {
          response = await this.request({
            operation: 'status',
            region: region.region_name,
            targets: regionPlan.targets,
            regionPlan: rollout.legacy ? undefined : regionPlan
          });
        } catch (_) { /* A failed read must replace that region's previous evidence. */ }
        const snapshot = normalizeUpgradeStatus(response, regionPlan.targets, rollout.legacy ? undefined : regionPlan);
        const respData = response?.response_data?.data || response?.data || {};
        const supervisorState = respData && typeof respData.supervisor_state === 'object' ? respData.supervisor_state : null;
        return { ...region, snapshot, supervisor_state: supervisorState, components: snapshot.components, error: snapshot.error };
      }));
      if (!this.current(generation) || sequence !== this.pollSequence) return;

      // Strict multi-cluster supervisor consensus bound to each region's upgrade_id:
      // NEVER declare completed or rolled_back while ANY cluster is still verifying, rolling out,
      // observing, auto-rolling-back, or reporting stale/unknown state; NEVER clear records on
      // RollbackFailed or cross-cluster version mismatch!
      const consensus = evaluateClusterSupervisorConsensus(regions, rollout.version);
      if (consensus.decision === 'continue_polling') {
        const anyAutoRollingBack = consensus.autoRollingBackRegions.length > 0;
        const anyCandidateVerifying = consensus.candidateVerifyingRegions.length > 0;
        const anyRollingOut = consensus.rollingOutRegions.length > 0;
        const anyObserving = consensus.observingRegions.length > 0;
        const anyWaitingSupervisor = consensus.staleOrMissingRegions.length > 0;
        if (anyWaitingSupervisor && !anyAutoRollingBack && !anyCandidateVerifying && !anyRollingOut && !anyObserving) {
          const handled = await this.tryReconcileStaleBrowserRecord(rollout, regions, generation, sequence);
          if (handled || !this.current(generation) || sequence !== this.pollSequence) return;
        }
        const statusReconnecting = regions.some(
          r => !r.snapshot?.success && (!Array.isArray(r.components) || !r.components.length)
        );
        const watchNext = {
          ...rollout,
          regions,
          phase: anyAutoRollingBack ? 'rolling_back' : 'pending',
          candidateVerifying: anyCandidateVerifying,
          rollingOutSupervisor: anyRollingOut,
          autoRollingBack: anyAutoRollingBack,
          observingSupervisor: anyObserving,
          waitingSupervisor: anyWaitingSupervisor
        };
        this.persist(watchNext);
        this.setState({
          rollout: watchNext,
          loading: false,
          reconnecting: statusReconnecting,
          verifyingPlatformVersion: false,
          error: ''
        });
        this.schedulePoll(this.poll, 2500);
        return;
      }
      if (consensus.decision === 'supervisor_failed') {
        const finishedAt = rollout.finishedAt || Date.now();
        const parts = [];
        consensus.rollbackFailedRegions.forEach(({ region_name, state }) => {
          parts.push(`集群 ${region_name} 自动回退失败：${summarizeChineseReason(state?.failure_reason || state?.message || '旧版本未恢复就绪')}`);
        });
        consensus.abortedRegions.forEach(({ region_name, state }) => {
          parts.push(`集群 ${region_name} 切换前验证未通过已中止升级：${summarizeChineseReason(state?.failure_reason || state?.message || '')}`);
        });
        if (consensus.completedRegions.length > 0) {
          parts.push(`集群 ${consensus.completedRegions.join('、')} 已完成目标版本切换，存在多集群版本不一致`);
        }
        const summary = parts.join('；');
        const allAbortedOnly = consensus.rollbackFailedRegions.length === 0 && consensus.completedRegions.length === 0 && consensus.abortedRegions.length > 0;
        if (allAbortedOnly) {
          // Sync matching server upgrading record -> aborted (verified by record_id + upgrade_id on Console).
          this.syncServerRecord('abort', rollout.recordId || '');
          const abortedRollout = {
            ...rollout,
            regions,
            phase: 'aborted',
            finishedAt,
            abortedBeforeCutover: true,
            candidateVerifying: false,
            rollingOutSupervisor: false,
            autoRollingBack: false,
            observingSupervisor: false,
            waitingSupervisor: false,
            oldVersionAvailable: consensus.abortedRegions.every(item => item.state?.old_version_available === true),
            supervisorDiagnosticSummary: summary,
            supervisorFailureReason: summary,
            submissionError: summary
          };
          this.persist(abortedRollout);
          this.setState({
            rollout: abortedRollout,
            verifyingPlatformVersion: false,
            loading: false,
            reconnecting: false,
            error: ''
          });
          return;
        }
        const failedRollout = {
          ...rollout,
          regions,
          phase: 'failed',
          finishedAt,
          abortedBeforeCutover: false,
          candidateVerifying: false,
          rollingOutSupervisor: false,
          autoRollingBack: false,
          observingSupervisor: false,
          waitingSupervisor: false,
          rollbackFailedRegions: consensus.rollbackFailedRegions.map(item => item.region_name),
          oldVersionAvailable: false,
          supervisorDiagnosticSummary: summary,
          supervisorFailureReason: summary,
          submissionError: summary
        };
        // MUST preserve record so admin sees exact failing clusters and duplicate submits stay blocked!
        this.persist(failedRollout);
        this.setState({
          rollout: failedRollout,
          verifyingPlatformVersion: false,
          loading: false,
          reconnecting: false,
          error: consensus.rollbackFailedRegions.length > 0 ? t('rollbackFailedTitle') : t('abortedBeforeCutoverTitle')
        });
        return;
      }
      if (consensus.decision === 'version_mismatch') {
        const finishedAt = rollout.finishedAt || Date.now();
        const rolledNames = consensus.rolledBackRegions.map(item => item.region_name).join('、');
        const newNames = consensus.completedRegions.join('、');
        const summary = `多集群版本不一致：集群 ${newNames} 已切换至新版本，集群 ${rolledNames} 已自动回退至旧版本；已保留本次升级记录，请核实后再处理，切勿重复提交`;
        const mismatchRollout = {
          ...rollout,
          regions,
          phase: 'failed',
          finishedAt,
          versionMismatch: true,
          candidateVerifying: false,
          rollingOutSupervisor: false,
          autoRollingBack: false,
          observingSupervisor: false,
          waitingSupervisor: false,
          oldVersionAvailable: false,
          supervisorDiagnosticSummary: summary,
          supervisorFailureReason: summary,
          submissionError: summary
        };
        this.persist(mismatchRollout);
        this.setState({
          rollout: mismatchRollout,
          verifyingPlatformVersion: false,
          loading: false,
          reconnecting: false,
          error: t('versionMismatchTitle')
        });
        return;
      }
      if (consensus.decision === 'all_rolled_back') {
        const finishedAt = rollout.finishedAt || Date.now();
        const reasons = consensus.rolledBackRegions
          .map(({ region_name, state }) => `${region_name}：${summarizeChineseReason(state?.failure_reason || state?.message || '')}`)
          .filter(Boolean)
          .join('；');
        this.syncServerRecord('auto_rolled_back', rollout.recordId || '');
        const freshVer = await this.fetchFreshPlatformVersion();
        if (!this.current(generation) || sequence !== this.pollSequence) return;
        this.clearSaved();
        this.setState({
          rollout: {
            ...rollout,
            regions,
            phase: 'rolled_back',
            finishedAt,
            candidateVerifying: false,
            rollingOutSupervisor: false,
            autoRollingBack: false,
            observingSupervisor: false,
            waitingSupervisor: false,
            oldVersionAvailable: consensus.rolledBackRegions.every(item => item.state?.old_version_available === true),
            supervisorFailureReason: reasons
          },
          verifiedPlatformVersion: freshVer || '',
          verifyingPlatformVersion: false,
          loading: false,
          reconnecting: false,
          error: ''
        });
        this.loadVersions(freshVer || undefined);
        return;
      }

      const snapshots = regions.reduce((result, region) => ({ ...result, [region.region_name]: region.snapshot }), {});
      const complete = isUpgradeComplete(rollout.expectedRegionNames, snapshots, rollout.targets, rollout.legacy ? undefined : rollout.plan);
      const componentFailed = regions.some(region => region.components.some(component => component.status === 'Failed'));
      const hadSubmissionError = Boolean(rollout.hadSubmissionError || rollout.submissionFailed);
      // Fresh verified completion across every cluster overrides an earlier partial submission error
      // while preserving hadSubmissionError / submissionError for audit visibility.
      const failed = !complete && (rollout.submissionFailed || componentFailed);
      const reconnecting = !failed && !complete && regions.some(region => !region.snapshot.success);

      const nextPhase = complete && !componentFailed ? 'completed' : failed ? 'failed' : 'pending';
      const next = {
        ...rollout,
        regions,
        hadSubmissionError,
        submissionFailed: complete ? false : rollout.submissionFailed,
        candidateVerifying: false,
        rollingOutSupervisor: false,
        autoRollingBack: false,
        observingSupervisor: false,
        waitingSupervisor: false,
        phase: nextPhase,
        ...(TERMINAL_ROLLOUT_PHASES.has(nextPhase) ? { finishedAt: rollout.finishedAt || Date.now() } : {})
      };
      if (complete && !componentFailed) {
        // Never declare "upgraded to vX.Y.Z" while Console still reports an older running version
        // or while core authenticated APIs (enterprise clusters) are still failing!
        const upgradedEmbeddedUI = regions.some(r => r.targets && Object.prototype.hasOwnProperty.call(r.targets, 'rbd-app-ui'));
        const hadKnownInstalledVersion = Boolean(this.props.rainbondInfo?.version?.value);
        const freshVersion = await this.fetchFreshPlatformVersion();
        if (!this.current(generation) || sequence !== this.pollSequence) return;
        const verifiedVersion = freshVersion || this.props.rainbondInfo?.version?.value || '';
        if (upgradedEmbeddedUI && parseSemver(rollout.version) && (freshVersion || hadKnownInstalledVersion)) {
          let coreApiHealthy = false;
          if (verifiedVersion && isVersionAtLeast(verifiedVersion, rollout.version)) {
            try {
              await this.fetchClusters();
              coreApiHealthy = true;
            } catch (_) {
              coreApiHealthy = false;
            }
            if (!this.current(generation) || sequence !== this.pollSequence) return;
          }
          if (!verifiedVersion || !isVersionAtLeast(verifiedVersion, rollout.version) || !coreApiHealthy) {
            const waitingNext = {
              ...rollout,
              regions,
              phase: 'pending',
              hadSubmissionError,
              candidateVerifying: false,
              rollingOutSupervisor: false,
              observingSupervisor: false,
              waitingSupervisor: false
            };
            this.persist(waitingNext);
            this.setState({
              rollout: waitingNext,
              loading: false,
              reconnecting: !freshVersion,
              verifyingPlatformVersion: true,
              error: ''
            });
            this.schedulePoll(this.poll, 2500);
            return;
          }
        }
        this.clearSaved();
        this.syncServerRecord('complete', rollout.recordId || '');
        const alreadyOnTarget = rollout.fromRestore && isVersionAtLeast(verifiedVersion, rollout.version);
        if (alreadyOnTarget) {
          this.setState({
            rollout: null,
            completedBannerVersion: rollout.version,
            verifiedPlatformVersion: verifiedVersion,
            verifyingPlatformVersion: false,
            loading: false,
            restoring: false,
            restoreError: '',
            reconnecting: false,
            error: ''
          });
        } else {
          this.setState({
            rollout: next,
            verifiedPlatformVersion: verifiedVersion,
            verifyingPlatformVersion: false,
            showRolloutDetails: false,
            showRolloutNotes: false,
            loading: false,
            restoring: false,
            restoreError: '',
            reconnecting: false,
            error: ''
          });
        }
        this.loadVersions(verifiedVersion || undefined);
        return;
      }

      if (!complete && failed) {
        const handled = await this.tryReconcileStaleBrowserRecord(rollout, regions, generation, sequence);
        if (handled || !this.current(generation) || sequence !== this.pollSequence) return;
      }

      this.persist(next);
      this.setState({ rollout: next, loading: false, reconnecting, error: failed ? t('partialFailure') : '' });
      if (!complete && !failed) this.schedulePoll(this.poll, 2500);
    } catch (_) {
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      const regions = rollout.regions.map(region => ({
        ...region, components: [],
        snapshot: { success: false, completed: false, components: [] }, error: t('unavailable')
      }));
      const next = { ...rollout, regions, phase: rollout.submissionFailed ? 'failed' : 'pending' };
      this.persist(next);
      this.setState({ rollout: next, reconnecting: true, loading: false });
      this.schedulePoll(this.poll, 2500);
    } finally {
      if (sequence === this.pollSequence) {
        this.pollInFlight = false;
      }
    }
  };

  renderRegionTables(rollout, { showImages = true } = {}) {
    return rollout.regions.map(region => {
      const total = Array.isArray(region.components) ? region.components.length : 0;
      const done = total ? region.components.filter(item => item.status === 'Completed').length : 0;
      const columns = [
        { title: t('component'), dataIndex: 'name' },
        ...(showImages ? [{ title: t('target'), dataIndex: 'target_image', render: value => <span className={styles.wrap}>{value}</span> }] : []),
        {
          title: t('status'),
          dataIndex: 'status',
          render: value => (
            <Tag color={value === 'Completed' ? 'green' : value === 'Failed' ? 'red' : 'blue'}>
              {localizeStatus(value)}
            </Tag>
          )
        },
        { title: t('message'), dataIndex: 'message', render: value => (showImages ? localizeMessage(value) : summarizeChineseReason(value)) }
      ];
      return (
        <Card
          key={region.region_name}
          size="small"
          className={styles.regionCard}
          title={
            <div className={styles.regionHeader}>
              <div className={styles.regionTitleWrap}>
                <h3 className={styles.title}>{region.region_name}</h3>
                {region.omitted_components?.length > 0 && (
                  <Tag color="blue">{t('externalConsoleTag')}</Tag>
                )}
              </div>
              <span className={styles.muted}>
                {total ? t('regionReadyCount', { done, total }) : t('regionLoading')}
              </span>
            </div>
          }
        >
          {region.omitted_components?.length > 0 && (
            <Alert className={styles.notice} type="info" showIcon message={t('notManagedNotice')} />
          )}
          {region.error && (
            <Alert className={styles.notice} type="warning" showIcon message={showImages ? localizeMessage(region.error) : summarizeChineseReason(region.error)} />
          )}
          <Table
            rowKey="name"
            size="small"
            pagination={false}
            dataSource={region.components}
            columns={columns}
          />
          {showImages && region.supervisor_state && (
            <div className={styles.section}>
              <Alert
                type="info"
                message={`看门狗阶段：${region.supervisor_state.phase || 'Unknown'}${region.supervisor_state.upgrade_id ? ` · 任务 ${region.supervisor_state.upgrade_id}` : ''}`}
                description={region.supervisor_state.failure_reason || region.supervisor_state.message || ''}
              />
            </div>
          )}
        </Card>
      );
    });
  }

  renderRolloutView(currentVersion) {
    const {
      rollout, detail, detailLoading, restoring, restoreError, error, reconnecting,
      verifyingPlatformVersion, verifiedPlatformVersion, elapsedSec,
      showRolloutDetails, showRolloutNotes
    } = this.state;
    const Step = Steps && Steps.Step;
    const allComponents = rollout.regions.reduce(
      (list, region) => list.concat(Array.isArray(region.components) ? region.components : []),
      []
    );
    const totalComponents = allComponents.length;
    const doneComponents = allComponents.filter(item => item.status === 'Completed').length;
    const percent = totalComponents ? Math.round((doneComponents / totalComponents) * 100) : 10;
    const displayCurrentVersion = verifiedPlatformVersion || currentVersion;

    if (rollout.phase === 'stale') {
      const activeVersion = rollout.verifiedInstalledVersion || displayCurrentVersion;
      return (
        <section>
          <div className={styles.completedCard}>
            <Icon type="exclamation-circle" theme="filled" className={`${styles.statusIcon} ${styles.statusIconWarning}`} />
            <div className={styles.completedTitle}>
              {t('staleRecordTitle', { version: rollout.version })}
            </div>
            <div className={styles.completedDesc}>
              {t('staleRecordDesc', { current: activeVersion, version: rollout.version })}
            </div>
            <div className={styles.completedActions}>
              <Button type="primary" onClick={this.archiveStaleRecord}>
                {t('archiveStaleRecord')}
              </Button>
              <Button onClick={this.poll}>
                {t('refreshStatus')}
              </Button>
              <Button onClick={() => this.setState({ showRolloutDetails: !showRolloutDetails })}>
                {showRolloutDetails ? t('hideTechDetails') : t('showTechDetails')}
              </Button>
            </div>
          </div>
          {showRolloutDetails && (
            <div className={styles.section}>{this.renderRegionTables(rollout)}</div>
          )}
        </section>
      );
    }

    if (rollout.phase === 'aborted') {
      const frozenElapsed = rollout.startedAt
        ? t('elapsedLabel', { elapsed: formatElapsed(Math.max(0, Math.floor(((rollout.finishedAt || Date.now()) - rollout.startedAt) / 1000))) })
        : '';
      const primaryReason = summarizeChineseReason(rollout.supervisorFailureReason || rollout.submissionError || t('abortedBeforeCutoverTitle'));
      return (
        <section>
          <div className={styles.completedCard}>
            <Icon type="exclamation-circle" theme="filled" className={`${styles.statusIcon} ${styles.statusIconWarning}`} />
            <div className={styles.completedTitle}>
              {t('abortedCardTitle', { version: rollout.version })}
              {frozenElapsed && <Tag style={{ marginLeft: 8 }}>{frozenElapsed}</Tag>}
            </div>
            <div className={styles.completedDesc}>
              {`${primaryReason}。${t('abortedCardImpact')}`}
            </div>
            <div className={styles.completedActions}>
              <Button type="primary" onClick={this.archiveAbortedRecord}>
                {t('returnToVersionList')}
              </Button>
              <Button onClick={() => this.setState({ showRolloutDetails: !showRolloutDetails })}>
                {showRolloutDetails ? t('hideTechDetails') : t('showTechDetails')}
              </Button>
            </div>
          </div>
          {showRolloutDetails && (
            <div className={styles.section}>{this.renderRegionTables(rollout, { showImages: true })}</div>
          )}
        </section>
      );
    }

    if (rollout.phase === 'rolled_back') {
      return (
        <section>
          <div className={styles.completedCard}>
            <Icon type="check-circle" theme="filled" className={styles.completedIcon} />
            <div className={styles.completedTitle}>{t('rolledBackTitle')}</div>
            <div className={styles.completedDesc}>
              {rollout.supervisorFailureReason
                ? `${t('rolledBackDesc')}（原因：${summarizeChineseReason(rollout.supervisorFailureReason)}）`
                : t('rolledBackDesc')}
            </div>
            <div className={styles.completedActions}>
              <Button type="primary" onClick={this.dismissCompleted}>{t('finishReturn')}</Button>
              <Button onClick={() => this.setState({ showRolloutDetails: !showRolloutDetails })}>
                {showRolloutDetails ? t('hideTechDetails') : t('showTechDetails')}
              </Button>
            </div>
          </div>
          {showRolloutDetails && (
            <div className={styles.section}>{this.renderRegionTables(rollout, { showImages: true })}</div>
          )}
        </section>
      );
    }

    if (rollout.phase === 'completed') {
      return (
        <section>
          <div className={styles.completedCard}>
            <Icon type="check-circle" theme="filled" className={styles.completedIcon} />
            <div className={styles.completedTitle}>
              {t('completedTitle', { version: rollout.version || displayCurrentVersion })}
            </div>
            <div className={styles.completedDesc}>
              {t('completedDesc', {
                current: displayCurrentVersion,
                regions: rollout.regions.length,
                components: totalComponents
              })}
            </div>
            <div className={styles.completedActions}>
              <Button type="primary" onClick={this.dismissCompleted}>
                {t('finishReturn')}
              </Button>
              <Button onClick={() => this.setState({ showRolloutDetails: !showRolloutDetails })}>
                {showRolloutDetails ? t('hideDetails') : t('showDetails')}
              </Button>
            </div>
            <div className={styles.completedHint}>{t('completedHint')}</div>
            {rollout.hadSubmissionError && (
              <Alert
                className={styles.section}
                type="info"
                showIcon
                message={t('completedAfterSubmissionError')}
              />
            )}
          </div>
          {showRolloutDetails && (
            <div className={styles.section}>
              {rollout.legacy && <Alert className={styles.notice} type="warning" showIcon message={t('legacyScope')} />}
              {this.renderRegionTables(rollout)}
            </div>
          )}
        </section>
      );
    }

    const isPending = rollout.phase === 'pending' || rollout.phase === 'rolling_back';
    const isRollingBack = rollout.phase === 'rolling_back';
    const isFailed = rollout.phase === 'failed';
    const guidance = !isPending ? buildFailureGuidance(rollout) : null;
    const stepStatus = isFailed ? 'error' : isPending ? 'process' : 'error';
    const focusTitle = isRollingBack
      ? t('rollingBackTitle')
      : isPending
        ? t('upgradingTitle', { version: rollout.version })
        : isFailed
          ? t('failedTitle', { version: rollout.version })
          : t('unconfirmedTitle', { version: rollout.version });
    const elapsedSeconds = rollout.startedAt
      ? (rollout.finishedAt
        ? Math.max(0, Math.floor((rollout.finishedAt - rollout.startedAt) / 1000))
        : (elapsedSec || Math.floor((Date.now() - rollout.startedAt) / 1000)))
      : 0;
    const elapsedText = rollout.startedAt ? t('elapsedLabel', { elapsed: formatElapsed(elapsedSeconds) }) : '';

    return (
      <section>
        <div className={styles.focusCard}>
          <div className={styles.focusHeader}>
            <div className={styles.summaryMain}>
              <Icon
                type={isPending ? 'sync' : 'exclamation-circle'}
                spin={isPending}
                theme={isPending ? undefined : 'filled'}
                className={`${styles.statusIcon} ${isPending ? styles.statusIconPrimary : isFailed ? styles.statusIconError : styles.statusIconWarning}`}
              />
              <div className={styles.summaryText}>
                <div className={styles.summaryHeading}>
                  <span>{focusTitle}</span>
                  {elapsedText && <Tag>{elapsedText}</Tag>}
                </div>
                <div className={styles.versionRow}>
                  <span>{t('current')}:</span>
                  <span className={styles.versionCode}>{displayCurrentVersion}</span>
                </div>
              </div>
            </div>
            <div className={styles.actions}>
              {rollout.version && (
                <Button onClick={this.toggleRolloutNotes}>
                  {showRolloutNotes ? t('hideNotes') : t('showNotes')}
                </Button>
              )}
              <Button disabled={restoring && !reconnecting} onClick={() => (isRollingBack && rollout.mode === 'rollback' ? this.pollRollback() : (rollout.unverified || restoring ? this.restore() : this.poll()))}>
                {t('refreshStatus')}
              </Button>
              {guidance?.canRetryFailed && (
                <Button type="primary" onClick={this.confirmRetryFailed}>
                  {t('retryFailedRegions')}
                </Button>
              )}
              {guidance?.canSafeRollback && (
                <Button type="danger" ghost onClick={this.confirmSafeRollback}>
                  {t('safeRollback')}
                </Button>
              )}
              {isPending && (
                <Button onClick={() => this.setState({ showRolloutDetails: !showRolloutDetails })}>
                  {showRolloutDetails ? t('hideTechDetails') : t('showTechDetails')}
                </Button>
              )}
              {!isPending && (
                <Button onClick={() => this.setState({ showRolloutDetails: !showRolloutDetails })}>
                  {showRolloutDetails ? t('hideTechDetails') : t('showTechDetails')}
                </Button>
              )}
              {!isPending && (
                <Button type="danger" ghost onClick={this.confirmDismissRecord}>
                  {t('dismissRecord')}
                </Button>
              )}
            </div>
          </div>

          {Steps && Step && (
            <div className={styles.stepsWrap}>
              <Steps size="small" current={verifyingPlatformVersion ? 2 : 1} status={stepStatus}>
                <Step title={t('stepSubmit')} status={rollout.unverified ? 'error' : 'finish'} />
                <Step title={t('stepRollout')} status={verifyingPlatformVersion ? 'finish' : undefined} />
                <Step title={t('stepComplete')} />
              </Steps>
            </div>
          )}

          {isPending && (
            <div className={styles.progressWrap}>
              <div className={styles.progressMeta}>
                <span>
                  {reconnecting
                    ? (restoring ? t('reconnectingRestore') : t('reconnecting'))
                    : rollout.autoRollingBack
                      ? t('autoRollingBack')
                      : rollout.candidateVerifying
                        ? t('candidateVerifying')
                        : rollout.rollingOutSupervisor
                          ? t('rollingOutSupervisor')
                          : rollout.observingSupervisor
                            ? t('observingSupervisor')
                            : rollout.waitingSupervisor
                              ? t('waitingSupervisorState')
                              : verifyingPlatformVersion
                                ? t('verifyingPlatformVersion')
                                : restoring
                                  ? t('restoring')
                                  : t('pending')}
                </span>
                <span>
                  {totalComponents ? t('progressCount', { done: doneComponents, total: totalComponents }) : t('regionLoading')}
                </span>
              </div>
              <Progress percent={verifyingPlatformVersion ? 99 : percent} status="active" showInfo={false} />
            </div>
          )}

          {guidance && (
            <div className={styles.guidanceGrid}>
              <div className={styles.guidanceItem}>
                <div className={styles.guidanceLabel}>{t('failureWhere')}</div>
                <div className={styles.guidanceValue}>{guidance.where}</div>
              </div>
              <div className={styles.guidanceItem}>
                <div className={styles.guidanceLabel}>{t('failureImpact')}</div>
                <div className={styles.guidanceValue}>{guidance.impact}</div>
              </div>
              <div className={styles.guidanceItem}>
                <div className={styles.guidanceLabel}>{t('failurePlatformAction')}</div>
                <div className={styles.guidanceValue}>{guidance.platformAction}</div>
              </div>
              <div className={styles.guidanceItem}>
                <div className={styles.guidanceLabel}>{t('failureNextStep')}</div>
                <div className={styles.guidanceValue}>{guidance.nextSteps}</div>
              </div>
            </div>
          )}

          {rollout.legacy && <Alert className={styles.section} type="warning" showIcon message={t('legacyScope')} />}
          {restoreError && <Alert className={styles.section} type="warning" showIcon message={restoreError} />}
          {error && <Alert className={styles.section} type="error" showIcon message={error} />}
        </div>

        {showRolloutNotes && (
          <Card size="small" className={styles.notesCard} title={`${t('notes')} · ${rollout.version}`}>
            {detailLoading
              ? <Spin />
              : <div className={styles.markdown}><ReactMarkdown source={detail.body || t('emptyNotes')} /></div>}
          </Card>
        )}

        {(isPending || showRolloutDetails) && (
          <div className={styles.section}>
            {this.renderRegionTables(rollout, { showImages: showRolloutDetails })}
          </div>
        )}

        <div className={styles.footer}>
          <span className={styles.muted}>{t('targetHint')}</span>
        </div>
      </section>
    );
  }

  renderVersionView(currentVersion) {
    const {
      versions, version, detail, loading, detailLoading, preflightLoading, preflightPreview,
      feedStatus, error, completedBannerVersion
    } = this.state;
    const Option = Select && Select.Option;
    const preflightReady = Boolean(
      preflightPreview && preflightPreview.version === version && preflightPreview.canUpgrade
    );

    if (loading && !versions.length) {
      return (
        <div className={styles.loadingWrap}>
          <Spin />
        </div>
      );
    }

    if (feedStatus === 'up_to_date') {
      return (
        <div>
          {completedBannerVersion && (
            <Alert
              className={styles.notice}
              type="success"
              showIcon
              closable
              onClose={() => this.setState({ completedBannerVersion: '' })}
              message={t('completedBanner', { version: completedBannerVersion })}
            />
          )}
          <div className={styles.summaryCard}>
            <div className={styles.summaryMain}>
              <Icon type="check-circle" theme="filled" className={`${styles.statusIcon} ${styles.statusIconSuccess}`} />
              <div className={styles.summaryText}>
                <div className={styles.summaryHeading}>
                  <span>{t('upToDateTitle')}</span>
                  <Tag color="green">{t('upToDateBadge')}</Tag>
                </div>
                <div className={styles.versionRow}>
                  <span>{t('current')}:</span>
                  <span className={styles.versionCode}>{currentVersion}</span>
                </div>
                <div className={styles.summaryDesc}>{t('upToDateDesc')}</div>
              </div>
            </div>
            <div className={styles.actions}>
              <Button loading={loading} onClick={() => this.loadVersions(undefined, true)}>
                {t('checkUpdates')}
              </Button>
            </div>
          </div>
        </div>
      );
    }

    if (feedStatus === 'unavailable' || (!loading && !versions.length)) {
      return (
        <div>
          {completedBannerVersion && (
            <Alert
              className={styles.notice}
              type="success"
              showIcon
              closable
              onClose={() => this.setState({ completedBannerVersion: '' })}
              message={t('completedBanner', { version: completedBannerVersion })}
            />
          )}
          {error && <Alert className={styles.notice} type="error" showIcon message={error} />}
          <div className={styles.summaryCard}>
            <div className={styles.summaryMain}>
              <Icon type="exclamation-circle" theme="filled" className={`${styles.statusIcon} ${styles.statusIconWarning}`} />
              <div className={styles.summaryText}>
                <div className={styles.summaryHeading}>{t('feedUnavailableTitle')}</div>
                <div className={styles.versionRow}>
                  <span>{t('current')}:</span>
                  <span className={styles.versionCode}>{currentVersion}</span>
                </div>
                <div className={styles.summaryDesc}>{t('feedUnavailableDesc')}</div>
              </div>
            </div>
            <div className={styles.actions}>
              <Button loading={loading} onClick={() => this.loadVersions(undefined, true)}>
                {t('retryCheck')}
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div>
        {completedBannerVersion && (
          <Alert
            className={styles.notice}
            type="success"
            showIcon
            closable
            onClose={() => this.setState({ completedBannerVersion: '' })}
            message={t('completedBanner', { version: completedBannerVersion })}
          />
        )}
        {error && <Alert className={styles.notice} type="error" showIcon message={error} />}
        <div className={styles.summaryCard}>
          <div className={styles.summaryMain}>
            <div className={styles.summaryText}>
              <div className={styles.summaryHeading}>
                <span>{t('current')}</span>
                <span className={styles.versionCode}>{currentVersion}</span>
                <Tag color="blue">{t('newVersionsFound', { count: versions.length })}</Tag>
              </div>
              <div className={styles.summaryDesc}>{t('upgradableHint')}</div>
            </div>
          </div>
          <div className={styles.toolbar}>
            {Select && Option && (
              <Select
                className={styles.region}
                value={version || undefined}
                disabled={loading}
                onChange={this.selectVersion}
                placeholder={t('select')}
              >
                {versions.map(item => <Option key={item}>{item}</Option>)}
              </Select>
            )}
            <div className={styles.actions}>
              <Button loading={loading} onClick={() => this.loadVersions(undefined, true)}>
                {t('refreshVersions')}
              </Button>
              {version && (
                <Button loading={preflightLoading} onClick={() => this.runPreflightPreview(version)}>
                  {t('preflightRecheck')}
                </Button>
              )}
              <Button type="primary" disabled={loading || preflightLoading || !preflightReady || !version} onClick={this.confirm}>
                {version ? t('upgradeToVersion', { version }) : t('submit')}
              </Button>
            </div>
          </div>
        </div>

        {(preflightLoading || preflightPreview) && (
          <Card
            size="small"
            className={styles.preflightCard}
            title={
              <div className={styles.regionHeader}>
                <span>{t('preflightCardTitle')}</span>
                {preflightPreview && (
                  <Tag color={preflightPreview.status === 'ready' ? 'green' : preflightPreview.status === 'blocked' ? 'red' : 'orange'}>
                    {preflightPreview.status === 'ready'
                      ? t('preflightPassed')
                      : preflightPreview.status === 'blocked'
                        ? t('preflightBlocked')
                        : t('preflightPartialUnknown')}
                  </Tag>
                )}
              </div>
            }
          >
            {preflightLoading ? (
              <div className={styles.muted}>{t('preflightRunning')}</div>
            ) : (
              <div>
                {preflightPreview.error && (
                  <Alert className={styles.notice} type="error" showIcon message={preflightPreview.error} />
                )}
                {preflightPreview.regions?.length > 0 && (
                  <div className={styles.muted}>
                    {t('preflightImpact', {
                      regions: preflightPreview.regions.length,
                      components: Object.keys(preflightPreview.targets || {}).join('、')
                    })}
                  </div>
                )}
                <div className={styles.checkList}>
                  {(preflightPreview.regions || []).map(reg => (
                    <div key={reg.region_name} className={styles.checkRow}>
                      <div>
                        <strong>{reg.region_name}</strong>
                        {reg.error && <div>{localizeMessage(reg.error)}</div>}
                        {Array.isArray(reg.preflight?.checks) && reg.preflight.checks.map(chk => (
                          <div key={`${reg.region_name}-${chk.name}`} className={styles.muted}>
                            {localizeCheckName(chk.name)}：{chk.message}
                          </div>
                        ))}
                      </div>
                      <Tag color={!reg.success ? 'red' : reg.preflight?.status === 'unknown' ? 'orange' : 'green'}>
                        {!reg.success ? t('checkFail') : reg.preflight?.status === 'unknown' ? t('checkUnknown') : t('checkPass')}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}

        {detailLoading && (
          <div className={styles.loadingWrap}>
            <Spin />
          </div>
        )}
        {!detailLoading && detail.tag_name && (
          <Descriptions bordered column={1} className={styles.notesCard}>
            <Descriptions.Item label={t('version')}>{detail.tag_name}</Descriptions.Item>
            <Descriptions.Item label={t('notes')}>
              <div className={styles.markdown}>
                <ReactMarkdown source={detail.body || t('emptyNotes')} />
              </div>
            </Descriptions.Item>
          </Descriptions>
        )}
      </div>
    );
  }

  render() {
    const { rollout } = this.state;
    const currentVersion = this.props.rainbondInfo?.version?.value || '—';
    return (
      <div className={styles.container}>
        {rollout ? this.renderRolloutView(currentVersion) : this.renderVersionView(currentVersion)}
      </div>
    );
  }
}
