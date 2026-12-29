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
  if (!['submitting', 'upgrading', 'partial_failed'].includes(record.status)) return null;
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
    fromServerRecord: true,
    serverStatus: record.status
  };
};
const localizeStatus = status => {
  if (status === 'Completed') return t('statusCompleted');
  if (status === 'Upgrading') return t('statusUpgrading');
  if (status === 'Failed') return t('statusFailed');
  if (status === 'Accepted') return t('statusAccepted');
  return status;
};
const localizeMessage = text => {
  if (text === 'Target image rollout completed') return t('rolloutCompletedMsg');
  return text;
};

@connect()
export default class OnlineUpgrade extends PureComponent {
  state = {
    versions: [],
    version: '',
    detail: {},
    loading: true,
    detailLoading: false,
    feedStatus: 'loading',
    restoring: false,
    restoreError: '',
    error: '',
    rollout: null,
    reconnecting: false,
    showRolloutDetails: false,
    showRolloutNotes: false,
    completedBannerVersion: ''
  };
  disposed = false;
  generation = 0;

  componentDidMount() {
    this.restore();
    this.loadVersions();
  }

  componentWillUnmount() {
    this.disposed = true;
    this.generation += 1;
    clearTimeout(this.timer);
  }

  storageKey = () => `rainbond.online-upgrade:${globalUtil.getCurrEnterpriseId()}`;
  saved = () => {
    try {
      const value = JSON.parse(window.localStorage.getItem(this.storageKey()) || 'null');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch (_) { return null; }
  };
  persist = rollout => {
    if (rollout.legacy) return;
    const { recordId, version, targets, expectedRegionNames, plan, submissionReceipt, hadSubmissionError, submissionError } = rollout;
    try {
      window.localStorage.setItem(this.storageKey(), JSON.stringify({
        ...(recordId ? { recordId } : {}),
        version, targets, expectedRegionNames,
        plan: plan || null, submissionReceipt: submissionReceipt || null,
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
  fetchServerRecord = async () => {
    try {
      const response = await this.request({ operation: 'record' });
      if (response?.__onlineUpgradeRequestFailure) return null;
      const envelope = response?.response_data && typeof response.response_data === 'object' ? response.response_data : response;
      const data = envelope?.data && typeof envelope.data === 'object' ? envelope.data : envelope;
      const record = data?.record || data?.bean || null;
      return serverRecordToCandidate(record);
    } catch (_) {
      return null;
    }
  };
  syncServerRecord = (action, recordId = '') => {
    if (!recordId) return;
    Promise.resolve(this.request({ operation: 'recordUpdate', action, recordId })).catch(() => {});
  };
  fetchClusters = () => new Promise((resolve, reject) => this.props.dispatch({
    type: 'region/fetchEnterpriseClusters', payload: { enterprise_id: globalUtil.getCurrEnterpriseId() },
    callback: response => expectedUpgradeRegions(response?.list).length ? resolve(response.list) : reject(new Error(t('noRegions'))),
    handleError: reject
  }));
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
        this.setState({ rollout: initialRollout, restoring: true, reconnecting: true, restoreError: '' });
        this.timer = setTimeout(this.restore, 2500);
        return;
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
      const regions = (legacy ? names.map(region_name => ({ region_name, targets: { ...candidate.targets }, omitted_components: [] }))
        : plan.regions).map(region => ({ ...region, components: [], error: '' }));
      const failed = !legacy && !submission.success;
      const rollout = {
        recordId: candidate.recordId || '',
        version: candidate.version, targets: { ...candidate.targets }, expectedRegionNames: [...names],
        plan, submissionReceipt: candidate.submissionReceipt, legacy, regions,
        submissionFailed: failed,
        hadSubmissionError: Boolean(failed || candidate.hadSubmissionError),
        submissionError: failed ? (submission.errors.join('; ') || t('partialFailure')) : (candidate.submissionError || ''),
        fromRestore: true, phase: failed ? 'failed' : 'pending'
      };
      this.persist(rollout);
      this.setState({
        rollout, restoring: false, reconnecting: false, restoreError: '',
        error: failed ? t('partialFailure') : ''
      }, () => { if (!failed) this.poll(); });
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
      if (response?.__onlineUpgradeRequestFailure && !['start', 'status'].includes(payload.operation)) reject(new Error(t('unavailable')));
      else resolve(response);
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
    this.setState({ version, detail: {}, detailLoading: true, error: '' });
    try {
      const response = await this.request({ operation: 'details', version });
      if (this.current(generation) && sequence === this.detailSequence) {
        this.setState({ detail: response.response_data || {}, detailLoading: false });
      }
    } catch (error) {
      if (this.current(generation) && sequence === this.detailSequence) {
        this.setState({ detailLoading: false, error: messageOf(error) });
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
      rollout = {
        ...rollout, recordId, plan, submissionReceipt, regions,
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
        rollout, loading: false, error: accepted ? '' : t(plan ? 'partialFailure' : 'unconfirmed')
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

  rejectPoll = (rollout, messageText) => {
    const failed = {
      ...rollout, phase: 'failed', submissionFailed: true,
      regions: rollout.regions.map(region => ({ ...region, components: [], snapshot: undefined, omitted_components: [] }))
    };
    this.setState({ rollout: failed, loading: false, error: messageText });
  };

  poll = async () => {
    clearTimeout(this.timer);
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
        return { ...region, snapshot, components: snapshot.components, error: snapshot.error };
      }));
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      const snapshots = regions.reduce((result, region) => ({ ...result, [region.region_name]: region.snapshot }), {});
      const complete = isUpgradeComplete(rollout.expectedRegionNames, snapshots, rollout.targets, rollout.legacy ? undefined : rollout.plan);
      const componentFailed = regions.some(region => region.components.some(component => component.status === 'Failed'));
      const hadSubmissionError = Boolean(rollout.hadSubmissionError || rollout.submissionFailed);
      // Fresh verified completion across every cluster overrides an earlier partial submission error
      // while preserving hadSubmissionError / submissionError for audit visibility.
      const failed = !complete && (rollout.submissionFailed || componentFailed);
      const reconnecting = !failed && !complete && regions.some(region => !region.snapshot.success);

      const next = {
        ...rollout,
        regions,
        hadSubmissionError,
        submissionFailed: complete ? false : rollout.submissionFailed,
        phase: complete && !componentFailed ? 'completed' : failed ? 'failed' : 'pending'
      };
      if (complete && !componentFailed) {
        this.clearSaved();
        this.syncServerRecord('complete', rollout.recordId || '');
        const installedVersion = this.props.rainbondInfo?.version?.value;
        const alreadyOnTarget = rollout.fromRestore && isVersionAtLeast(installedVersion, rollout.version);
        if (alreadyOnTarget) {
          this.setState({
            rollout: null,
            completedBannerVersion: rollout.version,
            loading: false,
            restoring: false,
            restoreError: '',
            reconnecting: false,
            error: ''
          });
        } else {
          this.setState({
            rollout: next,
            showRolloutDetails: false,
            showRolloutNotes: false,
            loading: false,
            restoring: false,
            restoreError: '',
            reconnecting: false,
            error: ''
          });
        }
        this.refreshPlatformInfo();
        return;
      }

      this.persist(next);
      this.setState({ rollout: next, loading: false, reconnecting, error: failed ? t('partialFailure') : '' });
      if (!complete && !failed) this.timer = setTimeout(this.poll, 2500);
    } catch (_) {
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      const regions = rollout.regions.map(region => ({
        ...region, components: [],
        snapshot: { success: false, completed: false, components: [] }, error: t('unavailable')
      }));
      const next = { ...rollout, regions, phase: rollout.submissionFailed ? 'failed' : 'pending' };
      this.persist(next);
      this.setState({ rollout: next, reconnecting: true, loading: false });
      this.timer = setTimeout(this.poll, 2500);
    }
  };

  renderRegionTables(rollout) {
    return rollout.regions.map(region => {
      const total = Array.isArray(region.components) ? region.components.length : 0;
      const done = total ? region.components.filter(item => item.status === 'Completed').length : 0;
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
            <Alert className={styles.notice} type="warning" showIcon message={region.error} />
          )}
          <Table
            rowKey="name"
            size="small"
            pagination={false}
            dataSource={region.components}
            columns={[
              { title: t('component'), dataIndex: 'name' },
              { title: t('target'), dataIndex: 'target_image', render: value => <span className={styles.wrap}>{value}</span> },
              {
                title: t('status'),
                dataIndex: 'status',
                render: value => (
                  <Tag color={value === 'Completed' ? 'green' : value === 'Failed' ? 'red' : 'blue'}>
                    {localizeStatus(value)}
                  </Tag>
                )
              },
              { title: t('message'), dataIndex: 'message', render: value => localizeMessage(value) }
            ]}
          />
        </Card>
      );
    });
  }

  renderRolloutView(currentVersion) {
    const {
      rollout, detail, detailLoading, restoring, restoreError, error, reconnecting,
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

    if (rollout.phase === 'completed') {
      return (
        <section>
          <div className={styles.completedCard}>
            <Icon type="check-circle" theme="filled" className={styles.completedIcon} />
            <div className={styles.completedTitle}>
              {t('completedTitle', { version: rollout.version || currentVersion })}
            </div>
            <div className={styles.completedDesc}>
              {t('completedDesc', {
                current: currentVersion,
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

    const isPending = rollout.phase === 'pending';
    const isFailed = rollout.phase === 'failed';
    const stepStatus = isFailed ? 'error' : isPending ? 'process' : 'error';
    const focusTitle = isPending
      ? t('upgradingTitle', { version: rollout.version })
      : isFailed
        ? t('failedTitle', { version: rollout.version })
        : t('unconfirmedTitle', { version: rollout.version });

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
                <div className={styles.summaryHeading}>{focusTitle}</div>
                <div className={styles.versionRow}>
                  <span>{t('current')}:</span>
                  <span className={styles.versionCode}>{currentVersion}</span>
                </div>
              </div>
            </div>
            <div className={styles.actions}>
              {rollout.version && (
                <Button onClick={this.toggleRolloutNotes}>
                  {showRolloutNotes ? t('hideNotes') : t('showNotes')}
                </Button>
              )}
              <Button disabled={restoring && !reconnecting} onClick={() => (rollout.unverified || restoring ? this.restore() : this.poll())}>
                {t('refreshStatus')}
              </Button>
              {!isPending && (
                <Button type="danger" ghost onClick={this.confirmDismissRecord}>
                  {t('dismissRecord')}
                </Button>
              )}
            </div>
          </div>

          {Steps && Step && (
            <div className={styles.stepsWrap}>
              <Steps size="small" current={1} status={stepStatus}>
                <Step title={t('stepSubmit')} status={rollout.unverified ? 'error' : 'finish'} />
                <Step title={t('stepRollout')} />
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
                    : restoring
                      ? t('restoring')
                      : t('pending')}
                </span>
                <span>
                  {totalComponents ? t('progressCount', { done: doneComponents, total: totalComponents }) : t('regionLoading')}
                </span>
              </div>
              <Progress percent={percent} status="active" showInfo={false} />
            </div>
          )}

          {rollout.legacy && <Alert className={styles.section} type="warning" showIcon message={t('legacyScope')} />}
          {restoreError && <Alert className={styles.section} type="warning" showIcon message={restoreError} />}
          {error && <Alert className={styles.section} type="error" showIcon message={error} />}
          {!isPending && !error && !restoreError && (
            <Alert className={styles.section} type={isFailed ? 'error' : 'warning'} showIcon message={t(rollout.phase)} />
          )}
        </div>

        {showRolloutNotes && (
          <Card size="small" className={styles.notesCard} title={`${t('notes')} · ${rollout.version}`}>
            {detailLoading
              ? <Spin />
              : <div className={styles.markdown}><ReactMarkdown source={detail.body || t('emptyNotes')} /></div>}
          </Card>
        )}

        <div className={styles.section}>
          {this.renderRegionTables(rollout)}
        </div>

        <div className={styles.footer}>
          <span className={styles.muted}>{t('targetHint')}</span>
        </div>
      </section>
    );
  }

  renderVersionView(currentVersion) {
    const { versions, version, detail, loading, detailLoading, feedStatus, error, completedBannerVersion } = this.state;
    const Option = Select && Select.Option;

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
              <Button type="primary" disabled={loading || !version} onClick={this.confirm}>
                {version ? t('upgradeToVersion', { version }) : t('submit')}
              </Button>
            </div>
          </div>
        </div>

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
