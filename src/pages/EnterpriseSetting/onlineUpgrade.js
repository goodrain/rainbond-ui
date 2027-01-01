import React, { PureComponent } from 'react';
import { Alert, Button, Card, Icon, Modal, Progress, Select, Spin, Table, Tag, message } from 'antd';
import { connect } from 'dva';
import ReactMarkdown from 'react-markdown';
import { formatMessage } from '@/utils/intl';
import globalUtil from '../../utils/global';
import { validUpgradeTargets, validateUpgradePlan, normalizeUpgradeSubmission, normalizeUpgradeStatus, isUpgradeComplete } from '../../utils/upgradeProtocol';
import styles from './onlineUpgrade.less';
import { checksOf, regionBlocked, regionUnknown, describePreview } from './onlineUpgradeChecks';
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
const extractSubmissionBatchId = record => {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return '';
  const sub = record.submission;
  if (!sub || typeof sub !== 'object' || Array.isArray(sub)) return '';
  if (typeof sub.batch_id === 'string' && sub.batch_id.trim()) return sub.batch_id.trim();
  if (typeof sub.submitted_at === 'string' && sub.submitted_at.trim()) return sub.submitted_at.trim();
  return '';
};
const serverRecordToCandidate = record => {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  if (!['submitting', 'upgrading', 'partial_failed', 'unconfirmed', 'rolling_back', 'rolled_back'].includes(record.status)) return null;
  const targets = record.original_targets;
  const expectedRegionNames = record.expected_regions;
  if (!validTargets(targets) || !Array.isArray(expectedRegionNames) || !expectedRegionNames.length) return null;
  const version = typeof record.version === 'string' && record.version ? record.version : 'platform-upgrade';
  return {
    recordId: typeof record.record_id === 'string' ? record.record_id : '',
    submissionBatchId: extractSubmissionBatchId(record),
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

const upgradePhaseLabels = {
  CandidateVerifying: 'phaseStartup',
  RollingOut: 'phaseUpdating',
  Observing: 'phaseVerifying',
  AbortedBeforeCutover: 'phaseAborted',
  AutoRollingBack: 'phaseRollingBack',
  RolledBack: 'rolledBackTitle',
  RollbackFailed: 'rollbackFailedShort',
  Completed: 'phaseCompleted'
};

const releaseBody = (detail, version) => {
  if (detail?.tag_name && detail.tag_name !== version) return '';
  const body = typeof detail?.body === 'string' ? detail.body.trim() : '';
  // Older feeds sometimes contain only a GitHub link in place of release notes.
  if (/^(?:For update details,\s*reference:\s*)?(?:https?:\/\/\S+|\[[^\]]*\]\(https?:\/\/\S+\))\.?$/i.test(body)) return '';
  return body;
};

const noteRenderers = {
  image: ({ alt }) => alt || null,
  imageReference: ({ alt }) => alt || null
};

const markdownNotes = body => <ReactMarkdown source={body || t('emptyNotes')} skipHtml renderers={noteRenderers} />;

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
  const raw = String(text).replace(/看门狗|\bwatchdog\b/gi, t('upgradeMonitor'));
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
const checkNames = ['node_health', 'database_writable', 'registry_coordination', 'operator_capability',
  'target_images', 'mq_guard', 'core_preflight'];
const localizeCheckName = name => checkNames.includes(name) ? t(`check.${name}`) : name;
const decisionText = summary => [
  t(summary.reason, { region: summary.region || t('thisCluster') }),
  summary.more ? t('otherChecks') : ''
].filter(Boolean).join(' ');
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

// Keep raw service messages out of the decision and retain them in the expandable report.
const conciseReason = value => {
  const localized = summarizeChineseReason(value);
  if (localized !== stripTechnicalNoise(value)) return localized;
  if (typeof value === 'string' && value.length < 100 && /[\u4e00-\u9fff]/.test(value) &&
    !/https?:|sha256:|[a-z]{8,}\s+[a-z]{5,}/i.test(value)) return localized;
  return t('reasonGenericFailure');
};

const regionProgress = (region, rollout) => {
  const items = region.components || [];
  const total = items.length;
  const done = items.filter(item => item.status === 'Completed').length;
  const info = resolveRegionSupervisor(region, rollout.version);
  const phase = info.known && rollout.mode !== 'rollback' ? info.phase : '';
  let label = 'statusUpgrading';
  let tone = 'pending';
  if (rollout.mode !== 'rollback' && (info.stale || info.missing)) label = 'checkPending';
  else if (phase === 'CandidateVerifying') label = 'regionPreparing';
  else if (phase === 'AutoRollingBack') label = 'regionRollingBack';
  else if (phase === 'Observing') label = 'regionVerifying';
  else if (phase === 'RolledBack') label = 'regionReverted';
  else if (phase === 'RollingOut') label = 'statusUpgrading';
  else if (phase === 'RollbackFailed' || phase === 'AbortedBeforeCutover' || isRegionFailed(region)) {
    label = phase === 'RollbackFailed' ? 'rollbackFailedShort' : 'statusFailed';
    tone = 'blocked';
  } else if (phase && phase !== 'Completed') label = 'checkPending';
  else if (region.snapshot?.success && region.snapshot.completed) {
    label = 'statusCompleted';
    tone = 'ready';
  } else if (!total || region.snapshot?.success === false) label = 'checkPending';
  else if (rollout.mode === 'rollback') label = 'regionRollingBack';
  return { name: region.region_name, total, done, label, tone };
};

const buildFailureGuidance = rollout => {
  const regions = rollout.regions || [];
  const failed = regions.filter(isRegionFailed);
  const failedRegions = failed.map(region => region.region_name);
  const rollbackFailure = rollout.mode === 'rollback' || rollout.rollbackFailedRegions?.length > 0;
  const confirmed = !rollout.unverified && !rollout.legacy && !rollout.abortedBeforeCutover;
  const canRetryFailed = Boolean(confirmed && !rollbackFailure && failed.length);
  const requiresDbCheck = rollout.recoveryPolicy?.requires_operator_db_check === true;
  const rollbackSafe = rollout.recoveryPolicy?.image_only_rollback_safe;
  const canSafeRollback = Boolean(confirmed && !requiresDbCheck &&
    (rollbackSafe === true || (rollbackSafe == null && regions.some(hasRegionPreviousTargets))));

  // The submission policy predates rollout. Only the current task can report why it stopped.
  const causes = failed.map(region => {
    const info = resolveRegionSupervisor(region, rollout.version);
    const component = region.components?.find(item => item.status === 'Failed' &&
      item.message && !isDesiredImageMismatchMessage(item.message));
    const reason = (rollout.mode !== 'rollback' && info.known && info.state.failure_reason) ||
      component?.message || region.error || rollout.supervisorFailureReason || rollout.submissionError;
    return t('failureAt', { region: region.region_name, reason: conciseReason(reason) });
  });
  const where = rollbackFailure ? t('rollbackFailedTitle') : rollout.versionMismatch ? t('versionMismatchTitle')
    : rollout.unverified ? t('unconfirmed') : causes[0] || conciseReason(rollout.supervisorFailureReason || rollout.submissionError);
  const hasCompleted = regions.some(region => !isRegionFailed(region) &&
    region.snapshot?.success && region.snapshot.completed);
  const status = rollbackFailure ? 'rollbackFailedShort' : rollout.unverified ? 'pendingConfirmation'
    : rollout.versionMismatch ? 'versionsDiffer' : hasCompleted && failed.length ? 'partiallyFailed' : 'upgradeFailed';
  const oldReady = failed.length && failed.every(region => {
    const info = resolveRegionSupervisor(region, rollout.version);
    return rollout.mode !== 'rollback' && info.known && info.state.old_version_available === true;
  });
  return { failedRegions, canRetryFailed, canSafeRollback, where,
    causes: !rollout.unverified && causes.length ? causes : [where],
    status: t(status),
    rollbackLimit: !confirmed || canSafeRollback ? '' : t(requiresDbCheck ? 'rollbackNeedsCheck' : 'rollbackUnavailable'),
    impact: oldReady ? t('oldStillAvailable') : t('oldUnknown'),
    next: canRetryFailed ? t('retryAdvice') : t('refreshAdvice')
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
    hideVersionNotes: false,
    showVersionChecks: false,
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
    notesDialog: null,
    completedBannerVersion: ''
  };
  notesSequence = 0;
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
      recordId, submissionBatchId, version, targets, expectedRegionNames, plan, submissionReceipt,
      hadSubmissionError, submissionError, recoveryPolicy, rollbackHistory, startedAt, mode
    } = rollout;
    try {
      window.localStorage.setItem(this.storageKey(), JSON.stringify({
        ...(recordId ? { recordId } : {}),
        ...(submissionBatchId ? { submissionBatchId } : {}),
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
      const completed = data.record === null && (!data.bean || isEmptyObject(data.bean))
        ? data.completed_record : null;
      return { ok: true, record: serverRecordToCandidate(record), completed };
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
      submissionBatchId: candidate.submissionBatchId || '',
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
      const checkCompletion = !candidate.fromServerRecord && candidate.mode !== 'rollback' &&
        typeof candidate.recordId === 'string' && candidate.recordId && hasSavedProof(candidate);
      const [images, clusters, server] = await Promise.all([
        this.request({ operation: 'images', version: candidate.version }), this.fetchClusters(),
        checkCompletion ? this.fetchServerRecordState() : null
      ]);
      if (!this.current(generation) || sequence !== this.restoreSequence) return;

      // A retry can finish in another browser. Do not compare an already finished
      // task against a subsequently republished image list or claim a new success.
      const completed = server?.completed;
      if (completed && completed.record_id === candidate.recordId && completed.version === candidate.version &&
          matchesExpectedUpgradeRegions(names, clusters) && matchesExpectedUpgradeRegions(completed.expected_regions, clusters)) {
        const installed = await this.fetchFreshPlatformVersion();
        if (!this.current(generation) || sequence !== this.restoreSequence) return;
        if (installed === candidate.version && this.saved()?.recordId === candidate.recordId) {
          this.clearSaved();
          this.setState({ rollout: null, restoring: false, restoreError: '', error: '', reconnecting: false,
            verifiedPlatformVersion: installed, completedBannerVersion: '' });
          this.loadVersions(installed);
          return;
        }
      }
      // When the server holds a fresher batch or mode for the same recordId (e.g., another admin
      // retried failed clusters or initiated rollback), adopt the server snapshot on refresh so
      // localStorage never stays stuck on an obsolete submission batch.
      const serverActive = server?.record;
      if (serverActive && candidate.recordId && serverActive.recordId === candidate.recordId
          && hasSavedProof(serverActive)
          && matchesExpectedUpgradeRegions(names, (serverActive.expectedRegionNames || []).map(region_name => ({ region_name })))) {
        const batchChanged = Boolean(
          serverActive.submissionBatchId && serverActive.submissionBatchId !== candidate.submissionBatchId
        );
        const serverModeChanged = serverActive.serverStatus === 'rolling_back' && candidate.mode !== 'rollback';
        if (batchChanged || serverModeChanged) {
          candidate = serverActive;
        }
      }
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
      const failed = !legacy && !isServerRollback && !submission.success;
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
          ...(failed && recReg.success === false ? { success: false } : {}),
          ...(failed && recReg.previous_targets ? { previous_targets: recReg.previous_targets } : {}),
          targets: isServerRollback && rbTargetsMap && rbTargetsMap[region.region_name]
            ? { ...rbTargetsMap[region.region_name] }
            : region.targets,
          components: [],
          error: failed && typeof recReg.error === 'string' ? recReg.error : ''
        };
      });
      const serverMatchedBatchId = server?.record && server.record.recordId === candidate.recordId
        ? (server.record.submissionBatchId || '')
        : '';
      const rollout = {
        recordId: candidate.recordId || '',
        submissionBatchId: serverMatchedBatchId || candidate.submissionBatchId || '',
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
    this.detailSequence = (this.detailSequence || 0) + 1;
    this.preflightSequence = (this.preflightSequence || 0) + 1;
    this.setState({ loading: true, error: '', detailLoading: false, preflightLoading: false, preflightPreview: null, showVersionChecks: false });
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
    this.preflightSequence = (this.preflightSequence || 0) + 1;
    this.setState({ version, detail: {}, detailLoading: true, preflightLoading: false, preflightPreview: null, hideVersionNotes: false, showVersionChecks: false, error: '' });
    try {
      const response = await this.request({ operation: 'details', version });
      if (this.current(generation) && sequence === this.detailSequence) {
        this.setState({ detail: this.versionNotes(version, response.response_data), detailLoading: false });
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
          preflightPreview: { version, status: 'blocked', canUpgrade: false, regions: [], reason: 'missingFiles', error: t('invalidTargets') }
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
          preflightPreview: { version, status: 'blocked', canUpgrade: false, regions: [], reason: 'noRegions', error: t('noRegions') }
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
        payload.success !== true ||
        !matchesExpectedUpgradeRegions(expectedRegionNames, regions) ||
        regions.some(regionBlocked)
      );
      const hasUnknown = regions.some(regionUnknown);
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

  // Cache descriptions only. Versions, images and upgrade eligibility always come from the server.
  versionNotes = (version, detail) => {
    const body = releaseBody(detail, version);
    try {
      const key = `${this.storageKey()}:notes`;
      const recent = JSON.parse(window.localStorage.getItem(key) || '[]');
      const entries = Array.isArray(recent) ? recent.filter(item =>
        typeof item?.version === 'string' && typeof item.body === 'string') : [];
      if (!body) {
        const saved = entries.find(item => item.version === version);
        if (saved) return { version, body: saved.body, cached: true };
      } else if (body.length <= 65536) {
        const updated = [{ version, body }, ...entries.filter(item => item.version !== version)];
        window.localStorage.setItem(key, JSON.stringify(updated.slice(0, 4)));
      }
    } catch (_) { /* Release notes are optional when browser storage is unavailable. */ }
    return { version, body, cached: false };
  };

  openNotes = async version => {
    if (!version || this.disposed) return;
    const requestId = ++this.notesSequence;
    const detail = this.state.detail;
    if (detail?.version === version && detail.body) {
      this.setState({ notesDialog: detail });
      return;
    }
    this.setState({ notesDialog: { version, loading: true } });
    let result;
    try {
      const response = await this.request({ operation: 'details', version });
      result = response?.response_data;
    } catch (_) { /* Allow previously read notes to remain available offline. */ }
    if (!this.disposed && requestId === this.notesSequence && this.state.notesDialog?.version === version) {
      this.setState({ notesDialog: this.versionNotes(version, result) });
    }
  };

  notesButton(version) {
    if (!String(version || '').trim()) return null;
    return (
      <button type="button" className={styles.notesLink} onClick={() => this.openNotes(version)}>
        {t('showNotes')}
      </button>
    );
  }

  renderNotes(notes) {
    if (notes.loading) return <Spin size="small" />;
    return (
      <div className={styles.markdown}>
        {notes.cached && <div className={styles.muted}>{t('cachedNotes')}</div>}
        {markdownNotes(notes.body)}
      </div>
    );
  }

  confirm = () => {
    const { version, preflightPreview: preview } = this.state;
    const stillReady = () => !this.disposed && !this.state.loading && !this.state.rollout &&
      !this.state.preflightLoading && !this.state.detailLoading && version && version === this.state.version &&
      preview === this.state.preflightPreview && preview?.version === version && preview.canUpgrade;
    if (!stillReady()) return;
    const summary = describePreview(preview);
    Modal.confirm({
      title: t('confirmUpgradeTitle', { version }),
      content: (
        <div>
          <p>{t('confirmScope', { count: preview.regions.length })}</p>
          {summary.tone === 'warning' && (
            <p><strong>{summary.reason === 'limitedProtection'
              ? t('protectionUnverified') : decisionText(summary)}</strong>
              {summary.reason === 'limitedProtection' && summary.more && <span> {t('otherChecks')}</span>}
            </p>
          )}
          <div>{t('confirmHint')}</div>
        </div>
      ),
      okText: t('upgradeToVersion', { version }),
      cancelText: t('cancel'),
      onOk: () => stillReady() && this.start(version)
    });
  };

  dismissCompleted = () => {
    const recordId = this.state.rollout?.recordId || '';
    this.clearSaved();
    this.syncServerRecord('complete', recordId);
    this.setState({
      rollout: null,
      showRolloutDetails: false,
      notesDialog: null,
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
      notesDialog: null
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
      notesDialog: null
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
          notesDialog: null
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
      showRolloutDetails: false, notesDialog: null, completedBannerVersion: ''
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
      const submissionBatchId = extractSubmissionBatchId(responseData?.upgrade_record);
      const recoveryPolicy = responseData?.upgrade_record?.recovery_policy || null;
      const rollbackHistory = Array.isArray(responseData?.upgrade_record?.rollback_history) ? responseData.upgrade_record.rollback_history : [];
      rollout = {
        ...rollout, recordId, submissionBatchId, plan, submissionReceipt, regions,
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
    if (!guidance.canRetryFailed) return;
    const confirmedRegions = [...guidance.failedRegions];
    const confirmedRecordId = rollout.recordId || '';
    const confirmedBatchId = rollout.submissionBatchId || '';
    Modal.confirm({
      title: t('retryFailedConfirmTitle'),
      content: t('retryFailedConfirmHint', { regions: confirmedRegions.join('、') }),
      okText: t('retryFailedRegions'),
      cancelText: t('cancel'),
      onOk: () => !this.disposed && rollout === this.state.rollout && !this.state.loading
        && this.retryFailed(confirmedRegions, confirmedRecordId, confirmedBatchId)
    });
  };

  retryFailed = async (confirmedRegions = null, confirmedRecordId = '', confirmedBatchId = '') => {
    const { rollout } = this.state;
    if (this.disposed || !rollout || !validTargets(rollout.targets)) return;
    const guidance = buildFailureGuidance(rollout);
    const retryRegions = Array.isArray(confirmedRegions) && confirmedRegions.length
      ? [...confirmedRegions]
      : [...guidance.failedRegions];
    const recordId = typeof confirmedRecordId === 'string' && confirmedRecordId
      ? confirmedRecordId
      : (rollout.recordId || '');
    const batchId = typeof confirmedBatchId === 'string' && confirmedBatchId
      ? confirmedBatchId
      : (rollout.submissionBatchId || '');
    const generation = ++this.generation;
    clearTimeout(this.timer);
    this.setState({ loading: true, error: '', restoreError: '' });
    try {
      const response = await this.request({
        operation: 'retryFailed',
        version: rollout.version,
        targets: rollout.targets,
        expectedRegionNames: rollout.expectedRegionNames,
        regions: retryRegions,
        recordId,
        batchId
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
        recordId: responseData?.upgrade_record?.record_id || rollout.recordId || '',
        submissionBatchId: extractSubmissionBatchId(responseData?.upgrade_record) || rollout.submissionBatchId || '',
        plan,
        submissionReceipt: projectUpgradeReceipt(response),
        recoveryPolicy: responseData?.upgrade_record?.recovery_policy || rollout.recoveryPolicy,
        rollbackHistory: Array.isArray(responseData?.upgrade_record?.rollback_history)
          ? responseData.upgrade_record.rollback_history
          : (rollout.rollbackHistory || []),
        regions,
        phase: accepted ? 'pending' : 'failed',
        finishedAt: accepted ? undefined : Date.now(),
        supervisorDiagnosticSummary: '', supervisorFailureReason: '', rollbackFailedRegions: [],
        versionMismatch: false, oldVersionAvailable: false,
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
    const guidance = buildFailureGuidance(rollout);
    if (!guidance.canSafeRollback) return;
    const scope = guidance.failedRegions.length ? guidance.failedRegions : rollout.expectedRegionNames;
    Modal.confirm({
      title: t('rollbackConfirmTitle'),
      content: t('rollbackConfirmHint', { regions: scope.join('、') }),
      okText: t('safeRollback'),
      okType: 'danger',
      cancelText: t('cancel'),
      onOk: () => !this.disposed && rollout === this.state.rollout && !this.state.loading && this.executeRollback()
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
        finishedAt: undefined,
        supervisorDiagnosticSummary: '', supervisorFailureReason: '',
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
            supervisorFailureReason: consensus.abortedRegions[0].state?.failure_reason || consensus.abortedRegions[0].state?.message || summary,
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
          error: ''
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
          error: ''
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
            notesDialog: null,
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
      const supervisor = resolveRegionSupervisor(region, rollout.version);
      const phaseKey = supervisor.known && Object.prototype.hasOwnProperty.call(upgradePhaseLabels, supervisor.phase)
        ? upgradePhaseLabels[supervisor.phase] : 'checkPending';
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
          {showImages && rollout.mode !== 'rollback' && supervisor.isSupervised && (
            <div className={styles.phaseInfo}>
              <span>{t('upgradePhase')}</span>
              <strong>{t(phaseKey)}</strong>
              {supervisor.known && supervisor.state.failure_reason && (
                <span>{localizeMessage(supervisor.state.failure_reason)}</span>
              )}
            </div>
          )}
        </Card>
      );
    });
  }

  renderRolloutView(currentVersion) {
    const {
      rollout, restoring, restoreError, error, reconnecting, loading,
      verifyingPlatformVersion, verifiedPlatformVersion, elapsedSec, showRolloutDetails
    } = this.state;
    const { phase, version, regions, startedAt, finishedAt } = rollout;
    const pending = phase === 'pending' || phase === 'rolling_back';
    const settled = ['completed', 'rolled_back', 'aborted', 'stale'].includes(phase);
    const success = phase === 'completed' || phase === 'rolled_back';
    const versionNow = rollout.verifiedInstalledVersion || verifiedPlatformVersion || currentVersion;
    const rows = regions.map(region => regionProgress(region, rollout));
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const done = rows.reduce((sum, row) => sum + row.done, 0);
    const elapsed = startedAt && formatElapsed(finishedAt ? (finishedAt - startedAt) / 1000
      : elapsedSec || (Date.now() - startedAt) / 1000);
    const guidance = pending || settled ? null : buildFailureGuidance(rollout);
    const titles = {
      completed: 'completedTitle', stale: 'staleRecordTitle', aborted: 'abortedCardTitle',
      rolled_back: 'rolledBackTitle', rolling_back: 'rollingBackTitle', pending: 'upgradingTitle',
      failed: rollout.mode === 'rollback' || rollout.rollbackFailedRegions?.length ? 'rollbackFailedShort' : 'failedTitle'
    };
    const refresh = () => {
      if (rollout.mode === 'rollback') return this.pollRollback();
      if (rollout.unverified || restoring) return this.restore();
      return this.poll();
    };
    const returnAction = phase === 'aborted' ? this.archiveAbortedRecord
      : phase === 'stale' ? this.archiveStaleRecord : this.dismissCompleted;
    const stage = () => {
      if (reconnecting) return restoring ? 'reconnectingRestore' : 'reconnecting';
      if (phase === 'rolling_back') return rollout.autoRollingBack ? 'autoRollingBack' : 'rollbackProgress';
      if (verifyingPlatformVersion) return 'verifyingPlatformVersion';
      if (rollout.candidateVerifying) return 'candidateVerifying';
      if (rollout.rollingOutSupervisor) return 'rollingOutSupervisor';
      if (rollout.observingSupervisor) return 'observingSupervisor';
      if (rollout.waitingSupervisor) return 'waitingSupervisorState';
      return restoring ? 'restoring' : 'pending';
    };
    const result = () => {
      if (phase === 'completed') return t('completedDesc', { current: versionNow, regions: regions.length, components: total });
      if (phase === 'stale') return t('staleRecordDesc', { current: versionNow, version });
      if (phase === 'aborted') return (
        <>
          <div>{conciseReason(rollout.supervisorFailureReason || rollout.submissionError)}</div>
          {t(rollout.oldVersionAvailable ? 'abortedCardImpact' : 'oldUnknown')}
        </>
      );
      if (phase === 'rolled_back') return (
        <>
          {t('rolledBackDesc')}
          {rollout.supervisorFailureReason && <div>{conciseReason(rollout.supervisorFailureReason)}</div>}
        </>
      );
      if (guidance) return (
        <>
          <div>{guidance.where}</div>
          <div>{guidance.impact} {guidance.next}</div>
        </>
      );
      return t(stage());
    };
    const tone = pending ? 'pending' : success ? 'ready' : settled ? 'warning' : 'blocked';
    const icons = { pending: 'loading', ready: 'check-circle', blocked: 'close-circle', warning: 'exclamation-circle' };
    const showRefresh = !success && phase !== 'aborted';
    const showCount = total > 0 && rows.every(row => row.total > 0) && !rollout.autoRollingBack;
    return (
      <section>
        <div className={`${styles.updatePanel} ${styles.rolloutPanel}`}>
          <div role="status" aria-live="polite" className={styles.rolloutStatus}>
            <Icon type={icons[tone]} className={styles[tone]} />
            <div>
              <strong className={styles.updateTitle}>{t(titles[phase] || 'unconfirmedTitle', { version })}</strong>
              <div className={styles.updateHint}>{result()}</div>
            </div>
          </div>
          {pending && (
            <div className={styles.progressWrap}>
              <div className={styles.progressMeta}>
                <span>{showCount ? t('progressCount', { done, total }) : t('regionLoading')}</span>
                {elapsed && <span>{t('elapsedLabel', { elapsed })}</span>}
              </div>
              {showCount && <Progress percent={Math.min(99, Math.round(done * 100 / total))} status="active" showInfo={false} />}
            </div>
          )}
          {!settled && rows.length > 0 && (
            <ul className={styles.clusterList}>
              {rows.map(row => (
                <li key={row.name}>
                  <span>{row.name}</span>
                  <span>
                    {showCount && <span className={styles.clusterCount}>{row.done} / {row.total}</span>}
                    <Icon className={styles[row.tone]} type={row.tone === 'pending' ? 'clock-circle' : icons[row.tone]} />
                    {t(row.label)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {rollout.legacy && !success && <Alert className={styles.notice} type="warning" showIcon message={t('legacyScope')} />}
          {restoreError && <Alert className={styles.notice} type="warning" showIcon message={conciseReason(restoreError)} />}
          {error && !settled && error !== guidance?.where && (
            <Alert className={styles.notice} type="error" showIcon message={conciseReason(error)} />
          )}
          <div className={styles.updateFooter}>
            <button className={styles.disclosure} type="button" aria-expanded={showRolloutDetails}
              onClick={() => this.setState({ showRolloutDetails: !showRolloutDetails })}>
              {showRolloutDetails ? t('hideTechDetails') : t('showTechDetails')}
              <Icon type={showRolloutDetails ? 'up' : 'down'} />
            </button>
            {this.notesButton(version)}
            <div className={styles.actions}>
              {showRefresh && <Button disabled={loading || (restoring && !reconnecting)} onClick={refresh}>{t('refreshStatus')}</Button>}
              {guidance?.canSafeRollback && (
                <Button disabled={loading} onClick={this.confirmSafeRollback}>{t('safeRollback')}</Button>
              )}
              {guidance?.canRetryFailed && (
                <Button disabled={loading} type="primary" onClick={this.confirmRetryFailed}>{t('retryFailedRegions')}</Button>
              )}
              {settled && (
                <Button type="primary" onClick={returnAction}>
                  {t(phase === 'stale' ? 'archiveStaleRecord' : phase === 'aborted' ? 'returnToVersionList' : 'finishReturn')}
                </Button>
              )}
            </div>
          </div>
        </div>
        {showRolloutDetails && (
          <div className={styles.section}>
            {rollout.hadSubmissionError && phase === 'completed' && <p>{t('completedAfterSubmissionError')}</p>}
            {guidance && (
              <div className={styles.diagnostic}>
                <dl>
                  <dt>{t('failureWhere')}</dt>
                  <dd>{guidance.causes.map((cause, i) => <div key={i}>{cause}</div>)}</dd>
                  <dt>{t('failureImpact')}</dt><dd>{guidance.impact}</dd>
                  <dt>{t('failurePlatformAction')}</dt><dd>{guidance.status}</dd>
                  <dt>{t('failureNextStep')}</dt><dd>{guidance.next}</dd>
                  {guidance.rollbackLimit && (
                    <><dt>{t('rollbackLimit')}</dt><dd>{guidance.rollbackLimit}</dd></>
                  )}
                </dl>
                <Button type="danger" ghost disabled={loading} onClick={this.confirmDismissRecord}>{t('dismissRecord')}</Button>
              </div>
            )}
            {this.renderRegionTables(rollout)}
          </div>
        )}
      </section>
    );
  }

  renderCheckDetails(preview) {
    const regions = (preview.regions || []).filter(Boolean);
    return (
      <div className={styles.checkDetails}>
        {preview.error && !regions.some(region => region.error) && <div>{preview.error}</div>}
        {regions.map(region => {
          const checks = checksOf(region);
          const skipped = region.preflight_code === 'UPGRADE_PLANNING_ABORTED';
          const names = Object.keys(region.targets || {});
          return (
            <section key={region.region_name}>
              <strong>{region.region_name}</strong>
              {names.length > 0 && <div className={styles.componentNames}>{t('componentsList', { names: names.join(', ') })}</div>}
              {skipped ? <div>{t('checkSkipped')}</div> : (
                <>
                  {region.error && <div>{localizeMessage(region.error)}</div>}
                  {!checks.length && !region.error && (
                    <div>{t(regionBlocked(region) ? 'checkFail' : regionUnknown(region) ? 'checkUnknown' : 'checkPass')}</div>
                  )}
                  {checks.map((check, index) => (
                    <div className={styles.checkLine} key={`${check.name}-${index}`}>
                      <span>{localizeCheckName(check.name)}</span>
                      <span>{t(check.status === 'pass' ? 'checkPass' : check.status === 'fail' ? 'checkFail'
                        : check.code === 'IMAGE_PULL_NOT_PREPULLED' ? 'checkLater' : 'checkUnknown')}</span>
                    </div>
                  ))}
                  {checks.some(check => check.message) && (
                    <details className={styles.rawChecks}>
                      <summary>{t('rawChecks')}</summary>
                      {checks.map((check, index) => check.message && (
                        <p key={`${check.name}-${index}`}>{localizeCheckName(check.name)} · {check.message}</p>
                      ))}
                    </details>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  renderVersionView(currentVersion) {
    const {
      versions, version, detail, loading, detailLoading, preflightLoading, preflightPreview,
      feedStatus, error, completedBannerVersion, hideVersionNotes, showVersionChecks
    } = this.state;
    if (loading && !versions.length) return <div className={styles.loadingWrap}><Spin /></div>;
    const latest = feedStatus === 'up_to_date';
    const unavailable = feedStatus === 'unavailable' || !versions.length;
    const busy = loading || detailLoading || preflightLoading;
    const preview = !busy && version && preflightPreview?.version === version ? preflightPreview : null;
    const summary = !busy && !preview
      ? { tone: 'blocked', title: 'checkUnavailableTitle', reason: 'checkUnavailable' }
      : describePreview(preview);
    const icons = { pending: 'loading', ready: 'check-circle', blocked: 'close-circle', warning: 'exclamation-circle' };
    const recheck = () => this.loadVersions(undefined, true);
    const scope = (preview?.regions || []).filter(Boolean);
    const hasNotes = !detailLoading && !loading && Boolean(detail.body);
    return (
      <div className={styles.updatePanel}>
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
        {latest || unavailable ? (
          <div className={styles.versionHeader}>
            <div>
              <strong className={styles.updateTitle}>{t(latest ? 'upToDateTitle' : 'feedUnavailableTitle')}</strong>
              <div className={styles.updateHint}>{t('current')} {currentVersion} {this.notesButton(currentVersion)}</div>
              {!latest && <div className={styles.updateHint}>{t('feedUnavailableDesc')}</div>}
            </div>
            <Button loading={loading} onClick={recheck}>{t(latest ? 'checkUpdates' : 'retryCheck')}</Button>
          </div>
        ) : (
          <>
            <div className={styles.upgradeSummary}>
              <div className={styles.versionPair}>
                <div>
                  <div className={styles.versionLabel}>{t('current')} {this.notesButton(currentVersion)}</div>
                  <div className={styles.versionValue}>{currentVersion}</div>
                </div>
                <Icon type="arrow-right" className={styles.versionArrow} />
                <div>
                  <div className={styles.versionLabel}>{t('newVersion')}</div>
                  {versions.length > 1 && Select?.Option ? (
                    <Select
                      aria-label={t('select')}
                      className={styles.versionSelect}
                      value={version || undefined}
                      disabled={loading}
                      onChange={this.selectVersion}
                      placeholder={t('select')}
                      dropdownMatchSelectWidth={false}
                    >
                      {versions.map(item => <Select.Option key={item} value={item}>{item}</Select.Option>)}
                    </Select>
                  ) : <div className={styles.versionValue}>{version}</div>}
                </div>
              </div>
              <div className={styles.decision} role="status" aria-live="polite">
                <Icon type={icons[summary.tone]} className={styles[summary.tone]} />
                <div>
                  <strong className={styles.updateTitle}>{t(summary.title)}</strong>
                  {summary.reason && <div className={styles.updateHint}>{decisionText(summary)}</div>}
                </div>
              </div>
              <div className={styles.actions}>
                <Button disabled={busy} onClick={recheck}>{t('preflightRecheck')}</Button>
                <Button type="primary" disabled={!preview?.canUpgrade} onClick={this.confirm}>
                  {t(summary.tone === 'warning' ? 'reviewUpgrade' : 'submit')}
                </Button>
              </div>
            </div>
            {error && preview && <Alert className={styles.notice} type="error" showIcon message={error} />}
            <div className={styles.upgradeInfo}>
              <section>
                <button
                  type="button" className={styles.notesToggle} disabled={!hasNotes}
                  aria-expanded={hasNotes && !hideVersionNotes}
                  onClick={() => this.setState({ hideVersionNotes: !hideVersionNotes })}
                >
                  {t('releaseChanges')} · {version} {hasNotes && <Icon type={hideVersionNotes ? 'down' : 'up'} />}
                </button>
                {!hideVersionNotes && (
                  <div className={styles.releaseChanges}>
                    {detailLoading || loading ? <Spin size="small" /> : this.renderNotes(detail)}
                  </div>
                )}
              </section>
              {preview && (scope.length > 0 || preview.error) && (
                <section>
                  <div className={styles.scopeHeader}>
                    <strong>{t('scope')}</strong>
                    <button
                      type="button" className={styles.disclosure} aria-expanded={showVersionChecks}
                      onClick={() => this.setState({ showVersionChecks: !showVersionChecks })}
                    >
                      {scope.length > 1 ? t('clusterChecks', { count: scope.length }) : t('checkDetails')}
                      <Icon type={showVersionChecks ? 'up' : 'down'} />
                    </button>
                  </div>
                  <ul className={styles.scopeList}>
                    {scope.map(region => {
                      const count = Object.keys(region.targets || {}).length;
                      const skipped = region.preflight_code === 'UPGRADE_PLANNING_ABORTED';
                      return (
                        <li key={region.region_name}>
                          <Icon type="cluster" />
                          <span>{region.region_name}</span>
                          <span className={styles.scopeCount}>
                            {skipped ? t('notStarted') : regionBlocked(region) ? t('checkFail')
                              : count ? t('componentCount', { count }) : t('checkUnknown')}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
            {showVersionChecks && preview && this.renderCheckDetails(preview)}
          </>
        )}
      </div>
    );
  }

  render() {
    const { rollout, notesDialog } = this.state;
    const currentVersion = this.props.rainbondInfo?.version?.value || '—';
    return (
      <div className={styles.container}>
        {rollout ? this.renderRolloutView(currentVersion) : this.renderVersionView(currentVersion)}
        {notesDialog && (
          <Modal
            visible
            width={680}
            footer={null}
            title={`${t('releaseChanges')} · ${notesDialog.version}`}
            onCancel={() => {
              this.notesSequence += 1;
              this.setState({ notesDialog: null });
            }}
          >
            {this.renderNotes(notesDialog)}
          </Modal>
        )}
      </div>
    );
  }
}
