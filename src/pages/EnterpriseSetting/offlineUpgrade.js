import React, { PureComponent } from 'react';
import { Alert, Button, Descriptions, Empty, Icon, Modal, Progress, Select, Steps, Table, Tag, Timeline, Upload } from 'antd';
import { connect } from 'dva';
import { formatMessage } from '@/utils/intl';
import globalUtil from '../../utils/global';
import { createAttemptId } from '../../utils/operationAttempt';
import styles from './offlineUpgrade.less';

const t = (key, values) => formatMessage({ id: `offlineUpgrade.${key}` }, values);
const terminal = status => ['succeeded', 'failed', 'partial_failed'].includes(status);
const failed = status => ['invalid', 'failed', 'partial_failed'].includes(status);
const listOf = response => Array.isArray(response.list) ? response.list : Array.isArray(response.bean) ? response.bean : [];
const sizeText = size => Number(size || 0) < 1024 * 1024
  ? `${Math.ceil(Number(size || 0) / 1024)} KB` : `${(Number(size || 0) / (1024 * 1024)).toFixed(1)} MB`;
const errorText = error => error?.response?.data?.msg_show || error?.response?.data?.msg || error?.message || t('unavailable');

@connect()
export default class OfflineUpgrade extends PureComponent {
  constructor(props) {
    super(props);
    const clusters = this.clusters(props);
    this.state = {
      region: clusters[0]?.region_name || '', packages: [], current: null, operation: null, operations: [],
      environments: [], activeId: '', plan: null, loading: false, uploading: false, progress: 0,
      error: '', reconnecting: false, logText: null, history: false, paused: false
    };
    this.generation = 0;
    this.disposed = false;
    this.pauseRequested = false;
  }

  componentDidMount() {
    this.disposed = false;
    if (this.state.region) this.refresh();
    if (!this.clusters(this.props).length) {
      this.props.dispatch({
        type: 'region/fetchEnterpriseClusters', payload: { enterprise_id: globalUtil.getCurrEnterpriseId() },
        callback: response => {
          if (!this.disposed && !this.state.region && Array.isArray(response.list) && response.list.length) {
            this.setState({ region: response.list[0].region_name }, () => this.refresh());
          }
        }
      });
    }
  }

  componentDidUpdate(previous) {
    const clusters = this.clusters(this.props);
    if (previous.cluster_info !== this.props.cluster_info && !this.state.region && clusters.length) {
      this.setState({ region: clusters[0].region_name }, () => this.refresh());
    }
  }

  componentWillUnmount() {
    this.disposed = true;
    this.pauseRequested = true;
    this.generation += 1;
    clearTimeout(this.pollTimer);
  }

  clusters = props => Array.isArray(props.cluster_info) ? props.cluster_info : [];

  storageKey = () => `rainbond.offline:${globalUtil.getCurrEnterpriseId()}:${this.state.region}:${this.props.kind}`;

  saved = () => {
    try { return JSON.parse(window.localStorage.getItem(this.storageKey()) || '{}'); } catch (_) { return {}; }
  };

  remember = patch => {
    try { window.localStorage.setItem(this.storageKey(), JSON.stringify({ ...this.saved(), ...patch })); } catch (_) { /* Storage is optional. */ }
  };

  request = (resource, method = 'get', data, options = {}) => new Promise((resolve, reject) => {
    this.props.dispatch({
      type: 'offlineUpgrade/request', payload: { region: this.state.region, resource, method, data, ...options },
      callback: resolve, onError: reject
    });
  });

  currentGeneration = generation => !this.disposed && generation === this.generation;

  schedule = () => {
    clearTimeout(this.pollTimer);
    if (!this.disposed) this.pollTimer = setTimeout(() => this.refresh(true), 2500);
  };

  refresh = async (quiet = false) => {
    if (!this.state.region || this.state.uploading) return;
    const generation = this.generation;
    if (!quiet) this.setState({ loading: true });
    try {
      const resources = await Promise.all([
        this.request('packages'), this.request('operations'),
        this.props.kind === 'build-environment' ? this.request('build-environments') : Promise.resolve({ bean: {} })
      ]);
      if (!this.currentGeneration(generation)) return;
      const packages = listOf(resources[0]);
      const operations = listOf(resources[1]);
      const saved = this.saved();
      const current = packages.find(item => item.id === saved.packageId) || packages.find(item => item.kind === this.props.kind) || null;
      const operationId = this.state.operation?.id || saved.operationId;
      let operation = operations.find(item => item.id === operationId) || null;
      // Read by ID as well: the task can be older than the bounded recent list.
      if (operationId && !operation) operation = (await this.request(`operations/${operationId}`)).bean;
      if (!this.currentGeneration(generation)) return;
      this.setState({
        packages, current, operations, operation, environments: resources[2].bean?.environments || [],
        activeId: resources[2].bean?.active_id || '', loading: false, error: '', reconnecting: false
      });
      if ((current && ['parsing', 'uploading'].includes(current.status)) || (operation && !terminal(operation.status))) this.schedule();
    } catch (error) {
      if (!this.currentGeneration(generation)) return;
      const recovering = Boolean(this.state.operation?.id || this.saved().operationId);
      this.setState({ loading: false, error: recovering ? '' : errorText(error), reconnecting: recovering });
      if (recovering || this.state.current?.status === 'parsing') this.schedule();
    }
  };

  changeRegion = region => {
    this.generation += 1;
    clearTimeout(this.pollTimer);
    this.setState({ region, current: null, operation: null, packages: [], operations: [], environments: [], plan: null, error: '',
      reconnecting: false, progress: 0, paused: false }, () => this.refresh());
  };

  selectPackage = id => {
    this.remember({ packageId: id, operationId: null, attemptId: null });
    this.setState({ current: this.state.packages.find(item => item.id === id), operation: null, plan: null, error: '' });
  };

  upload = async file => {
    if (this.state.uploading) return false;
    if (!/\.tar(?:\.gz|\.zst)?$/i.test(file.name) || !file.size || file.size > 40 * 1024 * 1024 * 1024) {
      this.setState({ error: t('invalidFile') });
      return false;
    }
    const generation = this.generation;
    this.pauseRequested = false;
    clearTimeout(this.pollTimer);
    this.setState({ uploading: true, paused: false, error: '', plan: null, operation: null, progress: 0 });
    try {
      let current;
      const prior = this.saved().upload;
      if (prior && prior.name === file.name && prior.size === file.size && prior.lastModified === file.lastModified) {
        current = (await this.request(`packages/${prior.id}`)).bean;
        if (current.status !== 'uploading' || current.size !== file.size || current.name !== file.name) current = null;
      }
      if (!current) current = (await this.request('packages', 'post', { name: file.name, size: file.size })).bean;
      if (!this.currentGeneration(generation)) return false;
      this.remember({ packageId: current.id, operationId: null,
        upload: { id: current.id, name: file.name, size: file.size, lastModified: file.lastModified } });
      this.setState({ current, progress: Math.round(100 * current.offset / file.size) });
      let offset = current.offset;
      while (offset < file.size && !this.pauseRequested && this.currentGeneration(generation)) {
        const chunk = file.slice(offset, Math.min(offset + 5 * 1024 * 1024, file.size));
        const response = await this.request(`packages/${current.id}/content`, 'put', chunk, { offset });
        if (!this.currentGeneration(generation)) return false;
        current = response.bean;
        if (!Number.isSafeInteger(current?.offset) || current.offset <= offset || current.offset > file.size) throw new Error(t('invalidOffset'));
        offset = current.offset;
        this.setState({ current, progress: Math.round(100 * offset / file.size) });
      }
      if (!this.currentGeneration(generation)) return false;
      if (this.pauseRequested) {
        this.setState({ uploading: false, paused: true });
        return false;
      }
      current = (await this.request(`packages/${current.id}/complete`, 'post', {})).bean;
      if (!this.currentGeneration(generation)) return false;
      this.remember({ upload: null });
      this.setState({ current, uploading: false, progress: 100 }, () => this.refresh(true));
    } catch (error) {
      if (this.currentGeneration(generation)) this.setState({ uploading: false, paused: true, error: errorText(error) });
    }
    return false;
  };

  preflight = async (action, environmentId) => {
    const generation = this.generation;
    this.setState({ loading: true, error: '', plan: null });
    try {
      const resource = environmentId ? `build-environments/${environmentId}/plans` : `packages/${this.state.current.id}/plans`;
      const response = await this.request(resource, 'post', environmentId ? {} : { action });
      if (this.currentGeneration(generation)) {
        let environments = {};
        if (this.props.kind === 'build-environment') {
          environments = (await this.request('build-environments')).bean || {};
        }
        if (this.currentGeneration(generation)) this.setState({ plan: response.bean, loading: false,
          ...(this.props.kind === 'build-environment' ? { environments: environments.environments || [], activeId: environments.active_id || '' } : {}) });
      }
    } catch (error) {
      if (this.currentGeneration(generation)) this.setState({ loading: false, error: errorText(error) });
    }
  };

  execute = () => {
    const { plan } = this.state;
    const expiry = Date.parse(plan?.expires_at);
    if (!plan?.can_execute || !Number.isFinite(expiry) || expiry <= Date.now()) return;
    const generation = this.generation;
    const actionLabel = t(`action.${plan.action}`);
    const cluster = this.clusters(this.props).find(item => item.region_name === this.state.region);
    Modal.confirm({ title: t('confirmTitle', { action: actionLabel, cluster: cluster?.region_alias || this.state.region }), content: t(plan.action === 'activate' ? 'confirmActivate' : 'confirmExecute'),
      okText: actionLabel, cancelText: t('cancel'), onOk: () => this.currentGeneration(generation) && this.startOperation(plan) });
  };

  startOperation = async plan => {
    const generation = this.generation;
    const prior = this.saved();
    const attemptId = prior.planId === plan.id && prior.attemptId ? prior.attemptId : createAttemptId();
    if (!attemptId) { this.setState({ error: t('identifierUnavailable') }); return; }
    this.remember({ planId: plan.id, attemptId });
    this.setState({ loading: true, error: '' });
    try {
      const response = await this.request('operations', 'post', { plan_id: plan.id }, { attemptId });
      if (!this.currentGeneration(generation)) return;
      this.remember({ operationId: response.bean.id, packageId: response.bean.package_id });
      this.setState({ operation: response.bean, plan: null, loading: false }, this.schedule);
    } catch (error) {
      if (this.currentGeneration(generation)) this.setState({ loading: false, error: errorText(error) });
    }
  };

  retryOperation = async () => {
    const generation = this.generation;
    this.setState({ loading: true, error: '' });
    try {
      const response = await this.request(`operations/${this.state.operation.id}/retry`, 'post', {});
      if (this.currentGeneration(generation)) this.setState({ operation: response.bean, loading: false }, this.schedule);
    } catch (error) {
      if (this.currentGeneration(generation)) this.setState({ loading: false, error: errorText(error) });
    }
  };

  showLogs = async () => {
    const generation = this.generation;
    try {
      const response = await this.request(`operations/${this.state.operation.id}/logs`);
      if (this.currentGeneration(generation)) this.setState({ logText: response.bean?.text || t('noLogs') });
    } catch (error) { if (this.currentGeneration(generation)) this.setState({ error: errorText(error) }); }
  };

  statusTag = status => <Tag color={failed(status) ? 'red' : ['succeeded', 'ready', 'active'].includes(status) ? 'green' : 'blue'}>
    {t(`status.${status}`)}
  </Tag>;

  renderPackage = () => {
    const { current, uploading, progress, paused, operation } = this.state;
    if (!current) return <Empty description={t('choosePackage')} />;
    const build = current.kind === 'build-environment';
    const matches = !current.kind || current.kind === this.props.kind;
    const components = Object.entries(current.manifest?.components || {}).map(([component, image]) => ({ component, target: image.reference }));
    return <>
      <div className={styles.package}>
        <Icon type="file-zip" />
        <div className={styles.packageInfo}><strong>{current.name}</strong><div className={styles.muted}>
          {sizeText(current.size)} · {current.manifest?.architectures?.join(' / ') || t('awaitingParse')}
        </div></div>{this.statusTag(current.status)}
      </div>
      {uploading && <div className={styles.section}><Progress percent={progress} /><Button onClick={() => { this.pauseRequested = true; }}>{t('pause')}</Button></div>}
      {paused && <Alert className={styles.section} type="info" showIcon message={t('resumeHint')} />}
      {current.status === 'parsing' && <Alert className={styles.section} type="info" showIcon message={t('parsing')} />}
      {current.error && <Alert className={styles.section} type="error" showIcon message={current.error} />}
      {!matches && <Alert className={styles.section} type="warning" showIcon message={t('wrongKind')} />}
      {current.preview?.unverified && <section className={styles.section}>
        <Alert className={styles.notice} type="warning" showIcon message={t('unverifiedPreview')} />
        <Table size="small" rowKey={(row, index) => `${row.reference}:${index}`} pagination={false} dataSource={current.preview.candidates || []} columns={[
          { title: t('component'), dataIndex: 'component', render: value => value || t('unmatchedImage') },
          { title: t('targetImage'), dataIndex: 'reference', render: value => <span className={styles.wrap}>{value}</span> }
        ]} />
      </section>}
      {current.manifest && <Descriptions className={styles.section} size="small" column={{ xs: 1, sm: 2 }} bordered>
        <Descriptions.Item label={t('packageVersion')}>{current.version}</Descriptions.Item>
        <Descriptions.Item label={t('platformRange')}>{current.manifest.platform_range}</Descriptions.Item>
        <Descriptions.Item label={t('publisher')}>{current.manifest.key_id}</Descriptions.Item>
        <Descriptions.Item label={t('protocol')}>{current.manifest.protocol}</Descriptions.Item>
      </Descriptions>}
      {components.length > 0 && <div className={styles.section}><h3 className={styles.title}>{t('includedComponents')}</h3><Table size="small" rowKey="component" pagination={false}
        dataSource={components} columns={[{ title: t('component'), dataIndex: 'component' },
          { title: t('targetImage'), dataIndex: 'target', render: value => <span className={styles.wrap}>{value}</span> }]} /></div>}
      {build && this.renderLanguages(current.languages)}
      {build && <div className={styles.section}><h3 className={styles.title}>{t('includedImages')}</h3>
        {Object.entries(current.images || {}).map(([role, image]) => <div key={role} className={styles.node}><Tag>{role}</Tag><span className={styles.wrap}>{image}</span></div>)}
        <p className={styles.muted}>{t('completeEnvironment')}</p></div>}
      {current.status === 'ready' && matches && <div className={styles.footer}>
        <span className={styles.muted}>{t(build ? 'importHint' : 'partialHint')}</span>
        <Button type="primary" loading={this.state.loading} disabled={uploading || (operation && !terminal(operation.status))}
          onClick={() => this.preflight(build ? 'import' : 'platform')}>{t('preflight')}</Button>
      </div>}
    </>;
  };

  renderLanguages = languages => {
    if (!languages) return null;
    const active = this.state.environments.find(item => item.id === this.state.activeId);
    const data = Object.entries(languages).map(([language, versions]) => ({ language, versions: Array.isArray(versions) ? versions : [],
      previous: active?.languages?.[language] || [] }));
    return <div className={styles.section}><h3 className={styles.title}>{t('languageVersions')}</h3><Table size="small" rowKey="language" pagination={false} dataSource={data}
      columns={[{ title: t('language'), dataIndex: 'language' }, { title: t('availableVersions'), render: (_, row) => row.versions.map(v => v.version).join(' / ') },
        { title: t('defaultVersion'), render: (_, row) => row.versions.find(v => v.default)?.version || '—' },
        { title: t('changes'), render: (_, row) => {
          if (!active) return '—';
          const added = row.versions.filter(v => !row.previous.some(old => old.version === v.version)).map(v => v.version);
          const removed = row.previous.filter(v => !row.versions.some(next => next.version === v.version)).map(v => v.version);
          return <>{added.length > 0 && <Tag color="blue">{t('added', { versions: added.join(' / ') })}</Tag>}
            {removed.length > 0 && <Tag color="orange">{t('removed', { versions: removed.join(' / ') })}</Tag>}
            {!added.length && !removed.length && t('unchanged')}</>;
        } }]} /></div>;
  };

  renderPlan = () => {
    const { plan, loading } = this.state;
    if (!plan) return null;
    const expiry = Date.parse(plan.expires_at);
    const expired = !Number.isFinite(expiry) || expiry <= Date.now();
    return <section className={styles.section}>
      <h3 className={styles.title}>{t('plan')}</h3>
      <div className={styles.checks}>{(plan.checks || []).map((check, index) => <Tag key={`${check.name}:${index}`} color={check.status === 'passed' ? 'green' : 'red'}>
        <Icon type={check.status === 'passed' ? 'check-circle' : 'close-circle'} /> {check.name.startsWith('component_')
          ? t('check.component', { component: check.name.slice(10) })
          : t(`check.${['platform_compatibility', 'active_environment', 'environment_target', 'imported', 'language_constraints'].includes(check.name) ? check.name : 'other'}`)}
      </Tag>)}</div>
      {(plan.checks || []).filter(check => check.status !== 'passed').map((check, index) => <Alert key={`${check.name}:${index}`} className={styles.notice} type="error" message={check.message} showIcon />)}
      <Table rowKey="component" size="small" pagination={false} dataSource={plan.changes || []} columns={[
        { title: t('component'), dataIndex: 'component' },
        { title: t('current'), dataIndex: 'current', render: value => <span className={styles.wrap}>{value || '—'}</span> },
        { title: t('target'), dataIndex: 'target', render: value => <span className={styles.wrap}>{value}</span> }
      ]} />
      <div className={styles.footer}><span className={styles.muted}>{expired ? t('expired') : t('expiresAt', { time: new Date(plan.expires_at).toLocaleTimeString() })}</span>
        <Button type="primary" loading={loading} disabled={!plan.can_execute || expired} onClick={this.execute}>{t(`action.${plan.action}`)}</Button></div>
    </section>;
  };

  renderOperation = () => {
    const { operation, loading } = this.state;
    if (!operation) return null;
    return <section className={styles.section}>
      <div className={styles.toolbar}><h3 className={styles.title}>{t(`action.${operation.action}`)} {this.statusTag(operation.status)}</h3>
        <Button size="small" onClick={this.showLogs}>{t('logs')}</Button></div>
      {operation.error && <Alert className={styles.notice} type="error" message={operation.error} showIcon />}
      {operation.status === 'succeeded' && <Alert className={styles.notice} type="success" showIcon message={t(`success.${operation.action}`)} />}
      <Timeline>{(operation.steps || []).map((step, index) => <Timeline.Item key={`${step.name}:${index}`} color={failed(step.status) ? 'red' : ['succeeded', 'completed'].includes(step.status) ? 'green' : 'blue'}>
        {step.name} · {t(`status.${step.status}`)}{step.message && <div className={styles.muted}>{step.message}</div>}
      </Timeline.Item>)}</Timeline>
      {['failed', 'partial_failed', 'pending'].includes(operation.status) && <Button loading={loading} onClick={this.retryOperation}>{t('retry')}</Button>}
    </section>;
  };

  renderEnvironments = () => {
    const { environments, activeId, loading, operation } = this.state;
    if (this.props.kind !== 'build-environment' || !environments.length) return null;
    return <section className={styles.section}><h3 className={styles.title}>{t('environments')}</h3><Table size="small" rowKey="id" pagination={false} dataSource={environments} columns={[
      { title: t('environmentVersion'), dataIndex: 'version' },
      { title: t('status'), render: (_, row) => this.statusTag(row.id === activeId ? 'active' : row.status === 'active' ? 'imported' : row.status) },
      { title: t('actionLabel'), render: (_, row) => row.id === activeId ? t('inUse') : <Button size="small" disabled={loading || (operation && !terminal(operation.status))}
        onClick={() => this.preflight('activate', row.id)}>{t('checkAndActivate')}</Button> }
    ]} /></section>;
  };

  render() {
    const { region, packages, current, operation, uploading, loading, error, reconnecting, logText, history, operations } = this.state;
    const build = this.props.kind === 'build-environment';
    const candidates = packages.filter(item => item.kind === this.props.kind || item.id === current?.id);
    const step = operation ? operation.status === 'succeeded' ? 3 : 2 : current ? 1 : 0;
    return <div className={styles.container}>
      <div className={styles.toolbar}>
        <div className={styles.actions}><span>{t('targetCluster')}</span><Select className={styles.region} value={region || undefined} placeholder={t('selectCluster')}
          disabled={uploading} onChange={this.changeRegion}>{this.clusters(this.props).map(item => <Select.Option key={item.region_name} value={item.region_name}>
            {item.region_alias || item.region_name}</Select.Option>)}</Select></div>
        <Upload accept=".tar,.tar.gz,.tar.zst" showUploadList={false} beforeUpload={file => { this.upload(file); return false; }} disabled={!region || uploading}>
          <Button type="primary" disabled={!region || uploading}><Icon type="upload" />{t(build ? 'uploadEnvironment' : 'uploadPlatform')}</Button>
        </Upload>
      </div>
      {!region ? <Empty description={t('selectCluster')} /> : <>
        <Alert className={styles.notice} showIcon type="info" message={t(build ? 'environmentNotice' : 'platformNotice')} />
        {error && <Alert className={styles.notice} type="error" showIcon message={error} />}
        {reconnecting && <Alert className={styles.notice} type="info" showIcon message={t('reconnecting')} />}
        <Steps className={styles.steps} size="small" current={step}>
          {[t('upload'), t('preview'), t(build ? 'import' : 'execute'), t(build ? 'activate' : 'complete')].map(label => <Steps.Step title={label} key={label} />)}
        </Steps>
        {candidates.length > 1 && <Select value={current?.id} style={{ width: '100%', marginBottom: 16 }} onChange={this.selectPackage}>
          {candidates.map(item => <Select.Option key={item.id} value={item.id}>{item.name}</Select.Option>)}</Select>}
        {this.renderPackage()}{this.renderPlan()}{this.renderOperation()}{this.renderEnvironments()}
        <div className={styles.footer}><span className={styles.muted}>{t('persistentTask')}</span><div className={styles.actions}>
          <Button loading={loading} onClick={() => this.refresh()}>{t('refresh')}</Button>
          <Button onClick={() => this.setState({ history: true })}>{t('history')}</Button></div></div>
      </>}
      <Modal visible={logText !== null} title={t('logs')} width={760} footer={null} onCancel={() => this.setState({ logText: null })}>
        <pre className={styles.logs}>{logText}</pre>
      </Modal>
      <Modal visible={history} title={t('history')} width={860} footer={null} onCancel={() => this.setState({ history: false })}>
        <Table rowKey="id" size="small" dataSource={operations} pagination={{ pageSize: 8 }} columns={[
          { title: t('actionLabel'), render: (_, row) => t(`action.${row.action}`) },
          { title: t('status'), render: (_, row) => this.statusTag(row.status) },
          { title: t('createdAt'), render: (_, row) => new Date(row.created_at).toLocaleString() },
          { title: t('actionLabel'), render: (_, row) => <Button size="small" onClick={() => {
            this.remember({ operationId: row.id, packageId: row.package_id });
            this.setState({ history: false, operation: row, plan: null }, () => this.refresh(true));
          }}>{t('details')}</Button> }
        ]} />
      </Modal>
    </div>;
  }
}
