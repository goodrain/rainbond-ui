const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildRedactedCopySummary,
  buildStageItems,
  extractRealtimeBuildProgress,
  findEvidenceLineIndex,
  findEvidenceMatches,
  isEligibleManualBuildService,
  parseBuildPreflightResult,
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

test('resolveBuildWindowPresentation uses concise success wording across all states and roles', () => {
  const noAutoUpgrade = resolveBuildWindowPresentation({
    buildDetail: { state: 'succeeded', stage: 'push_image', build_version: '202612301001' },
    upgradeRequested: false,
    isHistorical: false
  });
  assert.equal(noAutoUpgrade.title, '构建成功（未自动部署）');
  assert.equal(noAutoUpgrade.shouldDefaultCollapseLogs, false);
  assert.equal(noAutoUpgrade.actions[0].key, 'versions');

  const autoUpgradeSet = resolveBuildWindowPresentation({
    buildDetail: { state: 'succeeded', stage: 'push_image', build_version: '202612301002' },
    upgradeRequested: true,
    isHistorical: false
  });
  assert.equal(autoUpgradeSet.title, '构建成功，已触发滚动更新');
  assert.ok(!autoUpgradeSet.title.includes('部署结果待确认'));

  const historicalSuccess = resolveBuildWindowPresentation({
    buildDetail: { state: 'succeeded', stage: 'push_image', build_version: '202612291000' },
    upgradeRequested: undefined,
    isHistorical: true
  });
  assert.equal(historicalSuccess.title, '构建成功');
  assert.ok(!historicalSuccess.description.includes('部署结果待确认'));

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

test('findEvidenceMatches jumps to first error in final attempt and supports cycling repeated errors', () => {
  const screenshotLogs = [
    { message: 'Build app version from source code start' },
    { message: 'Start clone source code from https://gitee.com/rainbond/sourcecode-exaples.git' },
    { message: '访问仓库失败。可能的原因：① 仓库地址错误或不存在' },
    { message: '访问仓库失败。可能的原因：① 仓库地址错误或不存在' },
    { message: '访问仓库失败。可能的原因：① 仓库地址错误或不存在' }
  ];
  const matches = findEvidenceMatches(screenshotLogs, [
    { message: 'Start clone source code from https://gitee.com/rainbond/sourcecode-exaples.git', count: 1, is_primary: false },
    { message: '访问仓库失败。可能的原因：① 仓库地址错误或不存在', count: 3, is_primary: true }
  ]);
  assert.deepEqual(matches, { indices: [2, 3, 4], firstIndex: 2, count: 3 });

  // Earlier retried attempt must not pollute match indices of the final failing attempt.
  const retriedLogs = [
    { message: 'Build app version from source code start' },
    { message: 'connection timed out' },
    { message: 'Build app version from source code start' },
    { message: 'Downloading from central' },
    { message: 'connection timed out' }
  ];
  const retriedMatches = findEvidenceMatches(retriedLogs, [
    { message: 'connection timed out', count: 1, is_primary: true }
  ]);
  assert.deepEqual(retriedMatches, { indices: [4], firstIndex: 4, count: 1 });

  assert.deepEqual(
    findEvidenceLineIndex(screenshotLogs, [
      { message: '访问仓库失败。可能的原因：① 仓库地址错误或不存在', count: 3, is_primary: true }
    ]),
    { matched: true, ambiguous: false, index: 2, count: 3, indices: [2, 3, 4] }
  );
});

test('buildStageItems never ticks unobserved preceding stages and honors Git clone_code aliases', () => {
  const screenshotLogs = [
    { message: 'Build app version from source code start' },
    { step: 'clone_code', message: 'Start clone source code from https://gitee.com/rainbond/sourcecode-exaples.git' },
    { message: '访问仓库失败。可能的原因：① 仓库地址错误或不存在' }
  ];
  const progress = extractRealtimeBuildProgress(screenshotLogs);
  assert.equal(progress.stage, 'fetch_source');
  assert.deepEqual(progress.observedStages, ['fetch_source']);

  // Must NOT auto-check unobserved "scheduling" before "fetch_source"!
  const stageItems = buildStageItems({
    stage: 'fetch_source',
    observedStages: progress.observedStages,
    state: 'failed',
    serviceSource: 'source_code'
  });
  assert.deepEqual(stageItems, [{ key: 'fetch_source', label: '拉取代码', status: 'error' }]);

  const presentation = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'fetch_source',
      observed_stages: ['fetch_source'],
      diagnosis: {
        kind: 'git_fetch_failed',
        summary: '拉取代码失败，无法访问 Git 仓库',
        first_responder: '请核对仓库地址、分支及访问权限。若配置正确，请联系运维人员检查构建环境的网络连通性。',
        handoff: '',
        evidence: [
          { message: '访问仓库失败。可能的原因：① 仓库地址错误或不存在', count: 3, is_primary: true }
        ],
        next_action: 'check_source'
      }
    },
    realtimeProgress: progress,
    isSlidePanel: true,
    permissions: { isSource: true },
    evidenceMatchCount: 3,
    evidenceMatchCursor: -1
  });
  assert.equal(presentation.title, '拉取代码失败，无法访问 Git 仓库');
  assert.ok(presentation.description.includes('核对仓库地址'));
  assert.equal(presentation.handoff, '');
  assert.equal(presentation.showSupportFooter, false);
  assert.equal(
    presentation.statusNote,
    '本次构建失败，未生成可部署的新版本。当前服务运行情况可在组件总览查看。'
  );
  assert.equal(presentation.actions[0].key, 'check_source');
  assert.equal(presentation.actions[1].label, '定位报错（3 处）');

  const cycled = resolveBuildWindowPresentation({
    buildDetail: {
      state: 'failed',
      stage: 'fetch_source',
      observed_stages: ['fetch_source'],
      diagnosis: {
        kind: 'git_fetch_failed',
        summary: '拉取代码失败，无法访问 Git 仓库',
        evidence: [{ message: '访问仓库失败', count: 3, is_primary: true }],
        next_action: 'check_source'
      }
    },
    permissions: { isSource: true },
    evidenceMatchCount: 3,
    evidenceMatchCursor: 0
  });
  assert.equal(cycled.actions[1].label, '定位报错（1/3）');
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

  // Settled successful builds must not linger as a permanent overview banner.
  assert.equal(
    resolveOverviewBuildSummary({
      submittedTask: null,
      latestBuild: { event_id: 'evt-ok', state: 'succeeded', build_version: '20261231143157' },
      isSupportedComponent: true
    }),
    null
  );
  assert.equal(
    resolveOverviewBuildSummary({
      submittedTask: { status: 'accepted', eventId: 'evt-ok', state: 'succeeded', upgradeRequested: true },
      latestBuild: { event_id: 'evt-ok', state: 'succeeded', build_version: '20261231143157' },
      isSupportedComponent: true
    }),
    null
  );

  // Upgrade dispatch failure still surfaces a dismissible warning banner.
  const dispatchWarn = resolveOverviewBuildSummary({
    submittedTask: { status: 'accepted', eventId: 'evt-warn', state: 'succeeded', upgradeDispatchFailed: true },
    latestBuild: { event_id: 'evt-warn', state: 'succeeded', build_version: '20261231143158' },
    isSupportedComponent: true
  });
  assert.equal(dispatchWarn.tone, 'warning');
  assert.equal(dispatchWarn.badge, '自动升级派发失败');
  assert.equal(dispatchWarn.dismissible, true);

  const stageItems = buildStageItems({ stage: 'unknown', state: 'submitted', serviceSource: 'source_code' });
  assert.deepEqual(stageItems, [{ key: 'submitted', label: '等待进展', status: 'active' }]);
});

test('extractRealtimeBuildProgress transitions npm retry to compile and parseBuildPreflightResult fails open safely', () => {
  const logs = [
    { message: 'npm ci' },
    { message: 'npm warn retry ETIMEDOUT registry.npmjs.org' },
    { message: 'added 420 packages in 28s' },
    { message: '> tsc && vite build' },
    { message: "src/App.tsx(12,5): error TS2322: Type 'string' is not assignable to type 'number'." }
  ];
  const progress = extractRealtimeBuildProgress(logs);
  assert.equal(progress.stage, 'compile');
  assert.deepEqual(progress.observedStages, ['dependencies', 'compile']);

  assert.deepEqual(parseBuildPreflightResult(null), { hasIssues: false, canProceed: true, items: [] });
  assert.deepEqual(
    parseBuildPreflightResult({
      bean: {
        eligible: true,
        can_proceed: true,
        items: [{ level: 'warning', code: 'mutable_image_tag', title: '未锁定版本' }]
      }
    }),
    {
      hasIssues: true,
      canProceed: true,
      items: [{ level: 'warning', code: 'mutable_image_tag', title: '未锁定版本' }]
    }
  );
  assert.deepEqual(
    parseBuildPreflightResult({
      bean: {
        eligible: true,
        can_proceed: false,
        items: [{ level: 'error', code: 'invalid_git_url', title: '仓库地址格式无效' }]
      }
    }),
    {
      hasIssues: true,
      canProceed: false,
      items: [{ level: 'error', code: 'invalid_git_url', title: '仓库地址格式无效' }]
    }
  );
});
