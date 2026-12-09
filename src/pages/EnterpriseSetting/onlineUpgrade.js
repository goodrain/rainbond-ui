import React, { PureComponent } from 'react';
import { Alert, Button, Descriptions, Empty, Modal, Select, Spin, Table, Tag } from 'antd';
import { connect } from 'dva';
import ReactMarkdown from 'react-markdown';
import { formatMessage } from '@/utils/intl';
import globalUtil from '../../utils/global';
import { validUpgradeTargets, normalizeUpgradeSubmission, normalizeUpgradeStatus, isUpgradeComplete } from '../../utils/upgradeProtocol';
import styles from './offlineUpgrade.less';
import { expectedUpgradeRegions, matchesExpectedUpgradeRegions } from './onlineUpgradeRegions';

const t = key => formatMessage({ id: `offlineUpgrade.online.${key}` });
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
  state = { versions: [], version: '', detail: {}, loading: true, error: '', rollout: null, reconnecting: false };
  disposed = false;
  generation = 0;

  componentDidMount() {
    const rollout = this.saved();
    if (rollout) this.setState({ rollout }, () => { if (rollout.phase === 'pending') this.poll(); });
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
      return validTargets(value?.targets) && matchesExpectedUpgradeRegions(value?.expectedRegionNames, value?.regions)
        ? value : null;
    } catch (_) { return null; }
  };
  persist = rollout => {
    try { window.localStorage.setItem(this.storageKey(), JSON.stringify(rollout)); } catch (_) { /* Optional recovery. */ }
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
    this.setState({ loading: true, error: '', reconnecting: false });
    let rollout;
    try {
      const images = await this.request({ operation: 'images', version });
      if (!this.current(generation)) return;
      const targets = images.response_data;
      if (!validTargets(targets)) throw new Error(t('invalidTargets'));
      let clusters = this.props.cluster_info;
      if (!Array.isArray(clusters) || !clusters.length) {
        clusters = await new Promise((resolve, reject) => this.props.dispatch({
          type: 'region/fetchEnterpriseClusters', payload: { enterprise_id: globalUtil.getCurrEnterpriseId() },
          callback: response => Array.isArray(response?.list) && response.list.length ? resolve(response.list) : reject(new Error(t('noRegions'))),
          handleError: reject
        }));
      }
      if (!this.current(generation)) return;
      const expectedRegionNames = expectedUpgradeRegions(clusters);
      if (!expectedRegionNames.length) throw new Error(t('noRegions'));
      rollout = { version, targets, expectedRegionNames,
        regions: expectedRegionNames.map(region_name => ({ region_name, targets: { ...targets }, components: [] })), phase: 'unconfirmed' };
      this.persist(rollout);
      this.setState({ rollout });
      const response = await this.request({ operation: 'start', targets });
      if (!this.current(generation)) return;
      const result = normalizeUpgradeSubmission(response, targets);
      const completeRegionSet = matchesExpectedUpgradeRegions(expectedRegionNames, result.regions);
      const regions = rollout.regions.map(region => {
        const receipt = result.regions.find(item => item.region_name === region.region_name);
        return receipt ? { ...receipt, region_name: region.region_name, targets: region.targets }
          : { ...region, success: false, error: t('regionMismatch') };
      });
      const accepted = result.success && completeRegionSet;
      rollout = { ...rollout, regions, phase: accepted ? 'pending' : 'failed', submissionFailed: !accepted };
      this.persist(rollout);
      this.setState({ rollout, loading: false, error: accepted ? '' : t(completeRegionSet ? 'partialFailure' : 'regionMismatch') }, () => { if (accepted) this.poll(); });
    } catch (error) {
      if (!this.current(generation)) return;
      // Preserve exact targets when the response is lost during API replacement.
      // The administrator can explicitly refresh status without resubmitting.
      this.setState({ loading: false, error: messageOf(error), ...(rollout ? { rollout, reconnecting: true } : {}) });
    }
  };

  poll = async () => {
    clearTimeout(this.timer);
    const { rollout } = this.state;
    if (this.disposed || !rollout || rollout.phase === 'completed') return;
    if (!matchesExpectedUpgradeRegions(rollout.expectedRegionNames, rollout.regions)) {
      const failed = { ...rollout, phase: 'failed', submissionFailed: true };
      this.persist(failed);
      this.setState({ rollout: failed, loading: false, error: t('regionMismatch') });
      return;
    }
    const generation = this.generation;
    const sequence = this.pollSequence = (this.pollSequence || 0) + 1;
    try {
      const regions = await Promise.all(rollout.expectedRegionNames.map(async name => {
        const region = rollout.regions.find(item => item.region_name === name);
        const response = await this.request({ operation: 'status', region: region.region_name, targets: region.targets || rollout.targets });
        const snapshot = normalizeUpgradeStatus(response, region.targets || rollout.targets);
        return { ...region, snapshot, components: snapshot.components, error: snapshot.error };
      }));
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      const snapshots = regions.reduce((result, region) => ({ ...result, [region.region_name]: region.snapshot }), {});
      const complete = isUpgradeComplete(rollout.expectedRegionNames, snapshots, rollout.targets);
      const failed = rollout.submissionFailed || regions.some(region => region.components.some(component => component.status === 'Failed'));
      const reconnecting = !failed && regions.some(region => !region.snapshot.success);

      const next = { ...rollout, regions, phase: failed ? 'failed' : complete ? 'completed' : 'pending' };
      this.persist(next);
      this.setState({ rollout: next, loading: false, reconnecting, error: failed ? t('partialFailure') : '' });
      if (!complete && !failed) this.timer = setTimeout(this.poll, 2500);
    } catch (_) {
      if (!this.current(generation) || sequence !== this.pollSequence) return;
      this.setState({ reconnecting: true, loading: false });
      this.timer = setTimeout(this.poll, 2500);
    }
  };

  render() {
    const { versions, version, detail, loading, error, rollout, reconnecting } = this.state;
    const active = rollout?.phase === 'pending';
    const currentVersion = this.props.rainbondInfo?.version?.value || '—';
    return <div>
      <Alert className={styles.notice} type="info" showIcon message={`${t('current')}: ${currentVersion}`} />
      {error && <Alert className={styles.notice} type="error" showIcon message={error} />}
      {reconnecting && <Alert className={styles.notice} type="info" showIcon message={t('reconnecting')} />}
      <div className={styles.toolbar}>
        <Select className={styles.region} value={version || undefined} disabled={loading || active} onChange={this.selectVersion} placeholder={t('select')}>
          {versions.map(item => <Select.Option key={item}>{item}</Select.Option>)}
        </Select>
        <div className={styles.actions}><Button loading={loading} onClick={this.loadVersions} disabled={active}>{t('refreshVersions')}</Button>
          <Button type="primary" disabled={loading || active || !version} onClick={this.confirm}>{t('submit')}</Button></div>
      </div>
      {loading && <Spin />}
      {!loading && !versions.length && <Empty description={t('noVersions')} />}
      {detail.tag_name && <Descriptions bordered column={1}>
        <Descriptions.Item label={t('version')}>{detail.tag_name}</Descriptions.Item>
        <Descriptions.Item label={t('notes')}><ReactMarkdown source={detail.body || ''} /></Descriptions.Item>
      </Descriptions>}
      {rollout && <section className={styles.section}>
        <Alert className={styles.notice} showIcon type={rollout.phase === 'completed' ? 'success' : rollout.phase === 'failed' ? 'error' : 'info'}
          message={t(rollout.phase)} />
        {rollout.regions.map(region => <div className={styles.section} key={region.region_name}>
          <h3 className={styles.title}>{region.region_name}</h3>
          {region.error && <Alert type="error" message={region.error} />}
          <Table rowKey="name" size="small" pagination={false} dataSource={region.components} columns={[
            { title: t('component'), dataIndex: 'name' },
            { title: t('target'), dataIndex: 'target_image', render: value => <span className={styles.wrap}>{value}</span> },
            { title: t('status'), dataIndex: 'status', render: value => <Tag color={value === 'Completed' ? 'green' : value === 'Failed' ? 'red' : 'blue'}>{value}</Tag> },
            { title: t('message'), dataIndex: 'message' }
          ]} />
        </div>)}
        <div className={styles.footer}><span className={styles.muted}>{t('targetHint')}</span><Button onClick={this.poll}>{t('refreshStatus')}</Button></div>
      </section>}
    </div>;
  }
}
