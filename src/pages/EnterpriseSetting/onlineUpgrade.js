import React, { PureComponent } from 'react';
import { Alert, Button, Descriptions, Empty, Modal, Select, Spin, Table, Tag } from 'antd';
import { connect } from 'dva';
import ReactMarkdown from 'react-markdown';
import { formatMessage } from '@/utils/intl';
import globalUtil from '../../utils/global';
import { validUpgradeTargets, validateUpgradePlan, normalizeUpgradeSubmission, normalizeUpgradeStatus, isUpgradeComplete } from '../../utils/upgradeProtocol';
import styles from './offlineUpgrade.less';
import { expectedUpgradeRegions, matchesExpectedUpgradeRegions, sameUpgradeTargets, sameUpgradePlans, acceptedLegacyUpgrade, projectUpgradeReceipt } from './onlineUpgradeRegions';

const t = (key, values) => formatMessage({ id: `offlineUpgrade.online.${key}` }, values);
const messageOf = error => error?.response?.data?.msg_show || error?.message || t('unavailable');
const validTargets = validUpgradeTargets;
const isNewerVersion = (candidate, installed) => {
  const parse = value => String(value || '').match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  const next = parse(candidate);
  const previous = parse(installed);
  if (!next || !previous) return false;
  for (let index = 1; index <= 3; index += 1) {
    if (Number(next[index]) !== Number(previous[index])) return Number(next[index]) > Number(previous[index]);
  }
  return false;
};

@connect()
export default class OnlineUpgrade extends PureComponent {
  state = { versions: [], version: '', detail: {}, loading: true, restoring: false, restoreError: '', error: '', rollout: null, reconnecting: false };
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
    const { version, targets, expectedRegionNames, plan, submissionReceipt } = rollout;
    try { window.localStorage.setItem(this.storageKey(), JSON.stringify({ version, targets, expectedRegionNames,
      plan: plan || null, submissionReceipt: submissionReceipt || null })); } catch (_) { /* Optional recovery. */ }
  };
  fetchClusters = () => new Promise((resolve, reject) => this.props.dispatch({
    type: 'region/fetchEnterpriseClusters', payload: { enterprise_id: globalUtil.getCurrEnterpriseId() },
    callback: response => expectedUpgradeRegions(response?.list).length ? resolve(response.list) : reject(new Error(t('noRegions'))),
    handleError: reject
  }));

  restore = async () => {
    const candidate = this.saved();
    if (!candidate) return;
    const generation = this.generation;
    const sequence = this.restoreSequence = (this.restoreSequence || 0) + 1;
    const names = expectedUpgradeRegions(Array.isArray(candidate.expectedRegionNames)
      ? candidate.expectedRegionNames.map(region_name => ({ region_name })) : []);
    const unconfirmed = { version: candidate.version, targets: candidate.targets, expectedRegionNames: names,
      regions: names.map(region_name => ({ region_name, components: [] })), phase: 'unconfirmed', unverified: true };
    this.setState({ rollout: unconfirmed, restoring: true, restoreError: '' });
    try {
      if (typeof candidate.version !== 'string' || !candidate.version || !validTargets(candidate.targets) || !names.length) throw new Error(t('restoreInvalid'));
      const [images, clusters] = await Promise.all([
        this.request({ operation: 'images', version: candidate.version }), this.fetchClusters()
      ]);
      if (!this.current(generation) || sequence !== this.restoreSequence) return;
      if (!validTargets(images.response_data) || !sameUpgradeTargets(candidate.targets, images.response_data)
        || !matchesExpectedUpgradeRegions(names, clusters)) throw new Error(t('restoreMismatch'));
      let plan, submission, legacy = false;
      if (acceptedLegacyUpgrade(candidate, images.response_data, names)) legacy = true;
      else {
        const validated = validateUpgradePlan(candidate.plan, images.response_data, names);
        submission = normalizeUpgradeSubmission(candidate.submissionReceipt, images.response_data, names);
        if (!validated.success || !submission.plan || !sameUpgradePlans(validated.plan, submission.plan)) throw new Error(t('restoreInvalid'));
        plan = validated.plan;
      }
      const regions = (legacy ? names.map(region_name => ({ region_name, targets: { ...candidate.targets }, omitted_components: [] }))
        : plan.regions).map(region => ({ ...region, components: [], error: '' }));
      const failed = !legacy && !submission.success;
      const rollout = { version: candidate.version, targets: { ...candidate.targets }, expectedRegionNames: [...names],
        plan, submissionReceipt: candidate.submissionReceipt, legacy, regions, submissionFailed: failed,
        phase: failed ? 'failed' : 'pending' };
      this.persist(rollout);
      this.setState({ rollout, restoring: false, restoreError: '', error: failed ? t('partialFailure') : '' }, () => { if (!failed) this.poll(); });
    } catch (error) {
      if (!this.current(generation) || sequence !== this.restoreSequence) return;
      this.setState({ rollout: unconfirmed, restoring: false, restoreError: messageOf(error) || t('restoreInvalid') });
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

  loadVersions = async () => {
    const generation = this.generation;
    this.setState({ loading: true, error: '' });
    try {
      const response = await this.request({ operation: 'versions' });
      if (!this.current(generation)) return;
      const installed = this.props.rainbondInfo?.version?.value;
      const versions = Array.isArray(response.response_data)
        ? response.response_data.filter(item => typeof item === 'string' && isNewerVersion(item, installed)) : [];
      this.setState({ versions, loading: false });
      if (versions.length) this.selectVersion(versions[0]);
    } catch (error) {
      if (this.current(generation)) this.setState({ loading: false, error: messageOf(error) });
    }
  };

  selectVersion = async version => {
    const generation = this.generation;
    const sequence = this.detailSequence = (this.detailSequence || 0) + 1;
    this.setState({ version, detail: {}, loading: true, error: '' });
    try {
      const response = await this.request({ operation: 'details', version });
      if (this.current(generation) && sequence === this.detailSequence) this.setState({ detail: response.response_data || {}, loading: false });
    } catch (error) {
      if (this.current(generation) && sequence === this.detailSequence) this.setState({ loading: false, error: messageOf(error) });
    }
  };

  confirm = () => {
    const version = this.state.version;
    Modal.confirm({ title: t('confirm'), content: t('confirmHint'), okText: t('submit'), cancelText: t('cancel'),
      onOk: () => !this.disposed && version === this.state.version && this.start(version) });
  };

  start = async version => {
    const generation = ++this.generation;
    clearTimeout(this.timer);
    this.setState({ loading: true, restoring: false, restoreError: '', error: '', reconnecting: false });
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
      rollout = { version, targets, expectedRegionNames,
        regions: expectedRegionNames.map(region_name => ({ region_name, targets: { ...targets }, components: [] })),
        phase: 'unconfirmed', unverified: true, plan: null, submissionReceipt: null };
      this.persist(rollout);
      this.setState({ rollout });
      const response = await this.request({ operation: 'start', targets, expectedRegionNames });
      if (!this.current(generation)) return;
      const result = normalizeUpgradeSubmission(response, targets, expectedRegionNames);
      const completeRegionSet = matchesExpectedUpgradeRegions(expectedRegionNames, result.regions);
      const plan = result.plan;
      const regions = rollout.regions.map(region => {
        const planned = plan?.regions.find(item => item.region_name === region.region_name);
        const receipt = result.regions.find(item => item.region_name === region.region_name);
        return { ...region, ...(receipt || {}), ...(planned || {}), region_name: region.region_name,
          targets: planned ? planned.targets : region.targets, omitted_components: planned ? planned.omitted_components : [] };
      });
      const accepted = result.success && completeRegionSet && !!plan;
      const submissionReceipt = projectUpgradeReceipt(response);
      rollout = { ...rollout, plan, submissionReceipt, regions, phase: accepted ? 'pending' : plan ? 'failed' : 'unconfirmed',
        submissionFailed: !accepted, unverified: !plan };
      this.persist(rollout);
      this.setState({ rollout, loading: false, error: accepted ? '' : t(plan ? 'partialFailure' : 'unconfirmed') }, () => { if (accepted) this.poll(); });
    } catch (error) {
      if (!this.current(generation)) return;
      // Preserve exact targets when the response is lost during API replacement.
      // The administrator can explicitly refresh status without resubmitting.
      if (rollout) {
        rollout = { ...rollout, plan: null, submissionReceipt: null, unverified: true, phase: 'unconfirmed' };
        this.persist(rollout);
      }
      this.setState({ loading: false, error: rollout ? t('unconfirmed') : messageOf(error),
        ...(rollout ? { rollout, reconnecting: false } : {}) });
    }
  };

  rejectPoll = (rollout, message) => {
    const failed = { ...rollout, phase: 'failed', submissionFailed: true,
      regions: rollout.regions.map(region => ({ ...region, components: [], snapshot: undefined, omitted_components: [] })) };
    this.setState({ rollout: failed, loading: false, error: message });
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
          response = await this.request({ operation: 'status', region: region.region_name, targets: regionPlan.targets, regionPlan: rollout.legacy ? undefined : regionPlan });
        } catch (_) { /* A failed read must replace that region's previous evidence. */ }
        const snapshot = normalizeUpgradeStatus(response, regionPlan.targets, rollout.legacy ? undefined : regionPlan);
        return { ...region, snapshot, components: snapshot.components, error: snapshot.error };
      }));
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      const snapshots = regions.reduce((result, region) => ({ ...result, [region.region_name]: region.snapshot }), {});
      const complete = isUpgradeComplete(rollout.expectedRegionNames, snapshots, rollout.targets, rollout.legacy ? undefined : rollout.plan);
      const failed = rollout.submissionFailed || regions.some(region => region.components.some(component => component.status === 'Failed'));
      const reconnecting = !failed && regions.some(region => !region.snapshot.success);

      const next = { ...rollout, regions, phase: failed ? 'failed' : complete ? 'completed' : 'pending' };
      this.persist(next);
      this.setState({ rollout: next, loading: false, reconnecting, error: failed ? t('partialFailure') : '' });
      if (!complete && !failed) this.timer = setTimeout(this.poll, 2500);
    } catch (_) {
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      const regions = rollout.regions.map(region => ({ ...region, components: [],
        snapshot: { success: false, completed: false, components: [] }, error: t('unavailable') }));
      const next = { ...rollout, regions, phase: rollout.submissionFailed ? 'failed' : 'pending' };
      this.persist(next);
      this.setState({ rollout: next, reconnecting: true, loading: false });
      this.timer = setTimeout(this.poll, 2500);
    }
  };

  render() {
    const { versions, version, detail, loading, restoring, restoreError, error, rollout, reconnecting } = this.state;
    const active = rollout?.phase === 'pending';
    const currentVersion = this.props.rainbondInfo?.version?.value || '—';
    return <div className={styles.container}>
      <Alert className={styles.notice} type="info" showIcon message={`${t('current')}: ${currentVersion}`} />
      {restoring && <Alert className={styles.notice} type="info" showIcon message={t('restoring')} />}
      {restoreError && <Alert className={styles.notice} type="warning" showIcon message={restoreError} />}
      {error && <Alert className={styles.notice} type="error" showIcon message={error} />}
      {reconnecting && <Alert className={styles.notice} type="info" showIcon message={t('reconnecting')} />}
      <div className={styles.toolbar}>
        <Select className={styles.region} value={version || undefined} disabled={loading || restoring || active} onChange={this.selectVersion} placeholder={t('select')}>
          {versions.map(item => <Select.Option key={item}>{item}</Select.Option>)}
        </Select>
        <div className={styles.actions}><Button loading={loading} onClick={this.loadVersions} disabled={restoring || active}>{t('refreshVersions')}</Button>
          <Button type="primary" disabled={loading || restoring || active || !version} onClick={this.confirm}>{t('submit')}</Button></div>
      </div>
      {loading && <Spin />}
      {!loading && !versions.length && <Empty description={t('noVersions')} />}
      {detail.tag_name && <Descriptions bordered column={1}>
        <Descriptions.Item label={t('version')}>{detail.tag_name}</Descriptions.Item>
        <Descriptions.Item label={t('notes')}><ReactMarkdown source={detail.body || ''} /></Descriptions.Item>
      </Descriptions>}
      {rollout && <section className={styles.section}>
        {rollout.legacy && <Alert className={styles.notice} type="warning" showIcon message={t('legacyScope')} />}
        <Alert className={styles.notice} showIcon type={rollout.phase === 'completed' ? 'success' : rollout.phase === 'failed' ? 'error' : 'info'}
          message={t(rollout.phase)} />
        {rollout.regions.map(region => <div className={styles.section} key={region.region_name}>
          <h3 className={styles.title}>{region.region_name}</h3>
          {region.omitted_components?.length > 0 && <Alert className={styles.notice} type="info" showIcon message={t('notManagedNotice')} />}
          {region.error && <Alert type="error" message={region.error} />}
          <Table rowKey="name" size="small" pagination={false} dataSource={region.components} columns={[
            { title: t('component'), dataIndex: 'name' },
            { title: t('target'), dataIndex: 'target_image', render: value => <span className={styles.wrap}>{value}</span> },
            { title: t('status'), dataIndex: 'status', render: value => <Tag color={value === 'Completed' ? 'green' : value === 'Failed' ? 'red' : 'blue'}>{value}</Tag> },
            { title: t('message'), dataIndex: 'message' }
          ]} />
        </div>)}
        <div className={styles.footer}><span className={styles.muted}>{t('targetHint')}</span><Button disabled={restoring} onClick={() => rollout.unverified ? this.restore() : this.poll()}>{t('refreshStatus')}</Button></div>
      </section>}
    </div>;
  }
}
