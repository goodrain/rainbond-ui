const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildRedactedCopySummary,
  buildStageItems,
  extractRealtimeBuildProgress,
  findEvidenceLineIndex,
  isEligibleManualBuildService,
  parseDeploySubmissionResult,
  resolveBuildWindowPresentation,
  resolveOverviewBuildSummary
} = require('./buildFeedbackHelpers');

test('isEligibleManualBuildService only allows ordinary source and image components', () => {
  assert.equal(isEligibleManualBuildService({ service_source: 'source_code' }), true);
  assert.equal(isEligibleManualBuildService({ service_source: 'docker_image' }), true);
  assert.equal(isEligibleManualBuildService({ service_source: 'docker_run' }), true);
  assert.equal(isEligibleManualBuildService({ service_source: 'docker_compose' }), true);
  assert.equal(isEligibleManualBuildService({ service_source: 'market' }), false);
  assert.equal(isEligibleManualBuildService({ service_source: 'package_build' }), false);
  assert.equal(isEligibleManualBuildService({ service_source: 'third_party' }), false);
  assert.equal(isEligibleManualBuildService({ service_source: 'vm_run', extend_method: 'vm' }), false);
  assert.equal(
    isEligibleManualBuildService({ service_source: 'docker_image', extend_method: 'kubeblocks_component' }),
    false
  );
});

test('parseDeploySubmissionResult distinguishes accepted event_id from unconfirmed missing event_id', () => {
  const accepted = parseDeploySubmissionResult({
    status_code: 200,
    bean: { event_id: 'evt-123', upgrade_requested: false }
  });
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.eventId, 'evt-123');
  assert.equal(accepted.upgradeRequested, false);

  const unconfirmed = parseDeploySubmissionResult({
    status_code: 200,
    bean: { upgrade_requested: true }
  });
  assert.equal(unconfirmed.status, 'unconfirmed');
  assert.equal(unconfirmed.eventId, '');
  assert.equal(unconfirmed.upgradeRequested, true);
});

test('extractRealtimeBuildProgress detects stage, silence, scheduling, upgrade dispatch failure and never counts disconnect as silence', () => {
  const baseTs = Date.parse('2026-12-30T10:00:00Z');
  const logs = [
    { message: 'Pull or clone code from git', time: '2026-12-30T09:59:00Z' },
    { message: 'Downloading from central: https://repo.maven.apache.org/maven2/a.pom', time: '2026-12-30T10:00:00Z' },
    { message: '[BUILD STATUS] no new build output for 3m', time: '2026-12-30T10:03:00Z' }
  ];

  const silent = extractRealtimeBuildProgress(logs, {
    logConnection: 'connected',
    nowMs: baseTs + 3 * 60 * 1000
  });
  assert.equal(silent.stage, 'dependencies');
  assert.equal(silent.hasSilenceNotice, true);
  assert.equal(silent.silentMinutes, 3);
  assert.equal(silent.isDisconnected, false);

  const disconnected = extractRealtimeBuildProgress(logs, {
    logConnection: 'disconnected',
    nowMs: baseTs + 10 * 60 * 1000
  });
  assert.equal(disconnected.isDisconnected, true);
  assert.equal(disconnected.hasSilenceNotice, false);

  const dispatchFail = extractRealtimeBuildProgress([
    { message: 'Send upgrade action failed: timeout', time: '2026-12-30T10:05:00Z' }
  ]);
  assert.equal(dispatchFail.upgradeDispatchFailed, true);
});

test('resolveBuildWindowPresentation enforces exact Batch 1 wording across all states and roles', () => {
  const noAutoUpgrade = resolveBuildWindowPresentation({
    buildDetail: { state: 'succeeded', stage: 'push_image', build_version: '202612301001' },
    upgradeRequested: false,
    isHistorical: false
  });
  assert.equal(noAutoUpgrade.title, '已生成版本，本次未自动部署');
  assert.equal(noAutoUpgrade.shouldDefaultCollapseLogs, false);
  assert.equal(noAutoUpgrade.actions[0].key, 'versions');

  const autoUpgradeSet = resolveBuildWindowPresentation({
    buildDetail: { state: 'succeeded', stage: 'push_image', build_version: '202612301002' },
    upgradeRequested: true,
    isHistorical: false
  });
  assert.equal(autoUpgradeSet.title, '构建成功。本次已设置自动升级，部署结果待确认');
  assert.ok(!autoUpgradeSet.title.includes('已发起自动升级'));
  assert.ok(!autoUpgradeSet.title.includes('已上线'));

  const historicalSuccess = resolveBuildWindowPresentation({
    buildDetail: { state: 'succeeded', stage: 'push_image', build_version: '202612291000' },
    upgradeRequested: undefined,
    isHistorical: true
  });
  assert.equal(historicalSuccess.title, '构建成功，部署结果待确认');

  const dispatchFailed = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'succeeded',
      stage: 'push_image',
      build_version: '202612301003',
      upgrade_dispatch_failed: true
    },
    upgradeRequested: true,
    isHistorical: false
  });
  assert.equal(dispatchFailed.tone, 'warning');
  assert.equal(dispatchFailed.shouldDefaultCollapseLogs, false);
  assert.ok(dispatchFailed.title.includes('派发失败'));

  // Failed with check_registry: enterprise admin sees check_registry; non-admin sees copy_summary
  const registryAdmin = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'push_image',
      diagnosis: {
        category: 'target_push_denied',
        summary: '推送目标镜像仓库被拒绝',
        evidence: [{ time: '10:01:02', message: 'denied: requested access to the resource is denied' }],
        next_action: 'check_registry'
      }
    },
    permissions: { isSource: true, isEnterpriseAdmin: true },
    isHistorical: false
  });
  assert.equal(registryAdmin.actions[0].key, 'check_registry');
  assert.ok(registryAdmin.actions.some(a => a.key === 'locate_evidence'));

  const registryDev = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'push_image',
      diagnosis: {
        category: 'target_push_denied',
        summary: '推送目标镜像仓库被拒绝',
        evidence: [{ time: '10:01:02', message: 'denied: requested access to the resource is denied' }],
        next_action: 'contact_admin'
      }
    },
    permissions: { isSource: true, isEnterpriseAdmin: false },
    isHistorical: false
  });
  assert.equal(registryDev.actions[0].key, 'copy_summary');
  assert.ok(!registryDev.actions.some(a => a.key === 'check_registry'));

  // Empty evidence must hide locate_evidence button
  const emptyEvidence = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'unknown',
      diagnosis: {
        category: 'unknown',
        summary: '暂未能自动识别明确原因',
        evidence: [],
        next_action: 'none'
      }
    },
    permissions: { isSource: true, isEnterpriseAdmin: false }
  });
  assert.ok(!emptyEvidence.actions.some(a => a.key === 'locate_evidence'));

  // SlidePanel vs Standalone build source label
  const slidePanelSource = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'dependencies',
      diagnosis: {
        category: 'dependency_timeout',
        summary: '依赖下载超时',
        evidence: [{ message: 'Connect to repo.maven.apache.org timed out' }],
        next_action: 'check_source'
      }
    },
    isSlidePanel: true,
    permissions: { isSource: true }
  });
  assert.ok(slidePanelSource.actions[0].label.includes('高级 → 构建源'));

  const standaloneSource = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'dependencies',
      diagnosis: {
        category: 'dependency_timeout',
        summary: '依赖下载超时',
        evidence: [{ message: 'Connect to repo.maven.apache.org timed out' }],
        next_action: 'check_source'
      }
    },
    isSlidePanel: false,
    permissions: { isSource: true }
  });
  assert.ok(standaloneSource.actions[0].label.includes('构建源'));
  assert.ok(!standaloneSource.actions[0].label.includes('高级'));

  // No isSource permission hides check_source
  const noSourcePerm = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'dependencies',
      diagnosis: {
        category: 'dependency_timeout',
        summary: '依赖下载超时',
        evidence: [{ message: 'Connect timed out' }],
        next_action: 'check_source'
      }
    },
    permissions: { isSource: false }
  });
  assert.ok(!noSourcePerm.actions.some(a => a.key === 'check_source'));
});

test('findEvidenceLineIndex matches unique line, disambiguates with context, and refuses ambiguous duplicates', () => {
  const uniqueLogs = [
    { message: 'step 1' },
    { message: 'denied: requested access to the resource is denied' },
    { message: 'step 3' }
  ];
  assert.deepEqual(
    findEvidenceLineIndex(uniqueLogs, [{ message: 'denied: requested access to the resource is denied' }]),
    { matched: true, ambiguous: false, index: 1 }
  );

  const disambiguatedLogs = [
    { message: 'attempt 1' },
    { message: 'connection timed out' },
    { message: 'Downloading from central' },
    { message: 'connection timed out' }
  ];
  assert.deepEqual(
    findEvidenceLineIndex(disambiguatedLogs, [
      { message: 'Downloading from central' },
      { message: 'connection timed out' }
    ]),
    { matched: true, ambiguous: false, index: 3 }
  );

  const ambiguousLogs = [
    { message: 'connection timed out' },
    { message: 'other line' },
    { message: 'connection timed out' }
  ];
  assert.deepEqual(
    findEvidenceLineIndex(ambiguousLogs, [{ message: 'connection timed out' }]),
    { matched: false, ambiguous: true, index: -1 }
  );
});

test('buildRedactedCopySummary only includes whitelisted metadata and redacted evidence', () => {
  const text = buildRedactedCopySummary({
    componentName: 'order-service',
    eventId: 'evt-999',
    buildVersion: '202612301010',
    state: 'failed',
    stage: 'push_image',
    startedAt: '2026-12-30T10:10:00Z',
    diagnosis: {
      summary: '推送目标镜像仓库被拒绝',
      evidence: [{ time: '10:10:05', message: 'https://***@registry.example.com denied' }]
    }
  });
  assert.ok(text.includes('order-service'));
  assert.ok(text.includes('evt-999'));
  assert.ok(text.includes('推送镜像'));
  assert.ok(text.includes('https://***@registry.example.com denied'));
});

test('resolveOverviewBuildSummary separates unconfirmed submit, accepted submit, collaborator supersede, and hidden old-console null', () => {
  assert.equal(
    resolveOverviewBuildSummary({
      submittedTask: null,
      latestBuild: null,
      isSupportedComponent: true
    }),
    null
  );

  const unconfirmed = resolveOverviewBuildSummary({
    submittedTask: { status: 'unconfirmed', eventId: '' },
    latestBuild: { event_id: 'old-ok', state: 'succeeded', build_version: '20261229' },
    isSupportedComponent: true
  });
  assert.equal(unconfirmed.state, 'unconfirmed');
  assert.equal(unconfirmed.badge, '提交结果待核对');

  const accepted = resolveOverviewBuildSummary({
    submittedTask: { status: 'accepted', eventId: 'evt-new', upgradeRequested: false },
    latestBuild: { event_id: 'evt-old', state: 'succeeded', build_version: '20261229' },
    latestBuildEvent: { event_id: 'evt-new', user_name: 'alice' },
    isSupportedComponent: true
  });
  assert.equal(accepted.eventId, 'evt-new');
  assert.equal(accepted.state, 'submitted');

  const superseded = resolveOverviewBuildSummary({
    submittedTask: { status: 'accepted', eventId: 'evt-mine', state: 'succeeded', upgradeRequested: false },
    latestBuild: { event_id: 'evt-bob', state: 'failed', build_version: '202612301100' },
    latestBuildEvent: { event_id: 'evt-bob', user_name: 'bob' },
    latestDiagnosis: { eventId: 'evt-bob', diagnosis: { summary: '拉取源镜像失败' } },
    isSupportedComponent: true
  });
  assert.equal(superseded.eventId, 'evt-bob');
  assert.equal(superseded.state, 'failed');
  assert.equal(superseded.summary, '拉取源镜像失败');
  assert.equal(superseded.operator, 'bob');

  const stageItems = buildStageItems({ stage: 'unknown', state: 'submitted', serviceSource: 'source_code' });
  assert.deepEqual(stageItems, [{ key: 'submitted', label: '等待进展', status: 'active' }]);
});
