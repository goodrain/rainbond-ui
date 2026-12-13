import React, { PureComponent } from 'react';
import { Alert, Button, Descriptions, Empty, Select, Spin, Steps, message } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import globalUtil from '@/utils/global';
import roleUtil from '@/utils/newRole';
import { normalizeVmTargetGroupId, vmCreationEntryPermissions } from '../Create/vmCreationEntry';
import { isLinuxQcow2QuickStart, sanitizeVmErrorDetail } from '@/utils/vmQuickStart';
import { assertNoVmPasswordPayload, resolveVmPasswordReaderOptions } from '@/utils/vmLoginCredentials';
import { normalizeStorageChoice } from '../../utils/vmCreationStorage';
import CreateVm from './CreateVm';
import { t } from './messages';
import styles from './index.less';

function identity(props) {
  return {
    team: props.teamName || globalUtil.getCurrTeamName(),
    region: props.regionName || globalUtil.getCurrRegionName(),
    application: String(props.groupId || globalUtil.getAppID() || '')
  };
}

@connect(({ teamControl }) => ({ currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo }))
export class VmCreateWorkflow extends PureComponent {
  state = { quickStart: null, quickStartSubmitting: false, selectedStorage: '', creationStorage: { status: 'loading', options: [] } };
  mounted = false;
  quickStartInFlight = false;
  sourceCollectionInFlight = false;
  credentialsCleared = false;
  storageReadGeneration = 0;
  creationAttempt = null;
  createdApplication = null;

  componentDidMount() {
    this.mounted = true;
    if (this.props.sourceSummary) this.loadCreationStorage();
  }
  componentDidUpdate(previous) {
    if (previous.sourceSummary !== this.props.sourceSummary && !this.state.quickStart)
      this.loadCreationStorage();
  }
  componentWillUnmount() {
    this.mounted = false;
    this.storageReadGeneration += 1;
    this.creationAttempt = null;
    this.sourceCollectionInFlight = false;
    this.createdApplication = null;
    if (this.props.clearSourceCredentials) this.props.clearSourceCredentials();
  }

  isCurrentContext = context => {
    const current = identity(this.props);
    return this.mounted && (!this.props.isSourceScopeCurrent || this.props.isSourceScopeCurrent()) &&
      context.team === current.team && context.region === current.region && context.application === current.application &&
      context.team === globalUtil.getCurrTeamName() && context.region === globalUtil.getCurrRegionName() &&
      context.application === String(globalUtil.getAppID() || '');
  };

  canCreateApplication = () => vmCreationEntryPermissions(
    roleUtil, this.props.currentTeamPermissionsInfo?.team, ''
  ).canCreateApplication;

  loadCreationStorage = (refreshCapability = false) => {
    if (this.state.quickStartSubmitting || this.state.quickStart?.serviceAlias) return;
    const context = identity(this.props);
    const source = this.props.sourceSummary;
    const generation = ++this.storageReadGeneration;
    const isActive = () => generation === this.storageReadGeneration && source === this.props.sourceSummary &&
      this.isCurrentContext(context);
    const preserve = refreshCapability === true && this.state.creationStorage.status === 'ready';
    this.setState({ creationStorage: preserve
      ? { ...this.state.creationStorage, capabilityRefreshing: true }
      : { status: 'loading', options: [] } });
    let settled = false;
    const finish = result => {
      if (!isActive()) return;
      settled = true;
      const options = (Array.isArray(result?.options) ? result.options : [])
        .map(normalizeStorageChoice).filter(Boolean);
      const status = result?.status === 'deferred' && result.reason === 'legacy-permission' ? 'deferred'
        : result?.status === 'ready' ? options.length ? 'ready' : 'empty'
        : result?.status === 'empty' ? 'empty' : 'failed';
      // A capability refresh failure invalidates old support, but does not
      // revoke an already listed storage choice for ordinary VM creation.
      this.setState(previous => ({ creationStorage: preserve && status === 'failed'
        ? { status: 'ready', options: previous.creationStorage.options.map(option => ({ ...option,
          snapshotCapability: { state: 'failed' } })), capabilityFailed: true }
        : { status, options: status === 'ready' ? options : [] } }));
    };
    const request = this.props.dispatch({
      type: 'createApp/fetchVMCreationStorage',
      payload: { team_name: context.team, region_name: context.region },
      isActive,
      callback: finish
    });
    if (request && request.then) request.then(() => {
      if (!settled) finish({ status: 'failed' });
    }, () => finish({ status: 'failed' }));
  };

  refreshSnapshotCapability = () => this.loadCreationStorage(true);

  creationStorageError = values => {
    if (!this.props.sourceSummary) return '';
    const storage = this.state.creationStorage;
    if (storage.status === 'ready') return storage.options.some(option => option.value === values.disk_volume_type)
      ? '' : 'storageRequired';
    return storage.status === 'deferred' ? '' : 'creationStorageFailed';
  };

  create = values => {
    if (this.quickStartInFlight || this.sourceCollectionInFlight) return;
    const context = identity(this.props);
    if (!this.isCurrentContext(context)) return;
    const storageError = this.creationStorageError(values);
    if (storageError) { message.warning(t(storageError)); return; }
    if (!this.props.collectSourcePayload) {
      message.warning(t('nativeSourceRequired'));
      return;
    }
    const attempt = { context, source: this.props.sourceSummary, collected: false };
    this.creationAttempt = attempt;
    this.sourceCollectionInFlight = true;
    this.setState({ quickStartSubmitting: true });
    const current = () => this.creationAttempt === attempt && this.isCurrentContext(context) &&
      attempt.source === this.props.sourceSummary;
    const finish = error => {
      if (this.creationAttempt !== attempt) return;
      this.creationAttempt = null;
      this.sourceCollectionInFlight = false;
      if (this.isCurrentContext(context) && attempt.source === this.props.sourceSummary) {
        this.setState({ quickStartSubmitting: false });
        if (error) message.warning(t(error));
      }
    };
    const collect = (source, requestOptions = {}) => {
      if (!current()) { finish(); return; }
      if (attempt.collected) return;
      attempt.collected = true;
      if (!source) { finish(); return; }
      const storageError = this.creationStorageError(values);
      if (storageError) { finish(storageError); return; }
      try { assertNoVmPasswordPayload(source); } catch (_) { finish('loginPasswordUnavailable'); return; }
      const fixedGroup = normalizeVmTargetGroupId(context.application);
      const sourceGroup = normalizeVmTargetGroupId(source.group_id);
      const hasSourceGroup = source.group_id !== undefined && source.group_id !== null && source.group_id !== '';
      if ((context.application && !fixedGroup) ||
          (hasSourceGroup && (!fixedGroup || sourceGroup !== fixedGroup))) {
        finish('targetApplicationInvalid');
        return;
      }
      const start = groupId => {
        if (!current()) { finish(); return; }
        const storageError = this.creationStorageError(values);
        if (storageError) { finish(storageError); return; }
        let boundOptions;
        try { boundOptions = resolveVmPasswordReaderOptions(requestOptions, groupId); }
        catch (_) { finish('loginPasswordUnavailable'); return; }
        this.creationAttempt = null;
        this.sourceCollectionInFlight = false;
        this.runQuickStart({
          ...source, team_name: context.team, group_id: groupId,
          resources: { cpu: values.cpu, memory: values.memory, disk: values.disk },
          ...(values.disk_volume_type ? { disk_volume_type: values.disk_volume_type } : {})
        }, undefined, boundOptions);
      };
      if (fixedGroup) { start(fixedGroup); return; }
      if (!this.canCreateApplication()) { finish('quickStartInvalidRequest'); return; }
      const groupName = String(source.group_name || source.service_cname || '').trim();
      const k8sApp = typeof source.k8s_app === 'string' ? source.k8s_app.trim() : '';
      if (!groupName || !/^[a-z]([-a-z0-9]*[a-z0-9])?$/.test(k8sApp)) {
        finish('quickStartInvalidRequest');
        return;
      }
      const previous = this.createdApplication;
      if (previous && previous.context.team === context.team && previous.context.region === context.region &&
          previous.context.application === context.application && previous.groupName === groupName && previous.k8sApp === k8sApp) {
        start(previous.groupId);
        return;
      }
      try {
        const request = this.props.dispatch({
          type: 'application/addGroup',
          payload: { team_name: context.team, region_name: context.region,
            group_name: groupName, k8s_app: k8sApp, note: '' },
          callback: group => {
            if (!current()) { finish(); return; }
            if (!this.canCreateApplication()) { finish('quickStartInvalidRequest'); return; }
            const groupId = normalizeVmTargetGroupId(group?.group_id);
            if (!groupId) { finish('quickStartCreateFailed'); return; }
            // Retain only the confirmed application identity, never source data or credentials.
            this.createdApplication = { context, groupName, k8sApp, groupId };
            start(groupId);
          },
          handleError: () => finish('quickStartCreateFailed')
        });
        if (request && request.then) request.then(() => {
          if (current()) finish('quickStartCreateFailed');
        }, () => finish('quickStartCreateFailed'));
      } catch (_) { finish('quickStartCreateFailed'); }
    };
    try { this.props.collectSourcePayload(collect); }
    catch (_) { finish('quickStartInvalidRequest'); }
  };

  runQuickStart = (payload, resume, requestOptions = {}) => {
    if (this.quickStartInFlight) return;
    try { assertNoVmPasswordPayload(payload); } catch (_) { return; }
    const context = identity(this.props);
    if (!this.isCurrentContext(context)) return;
    this.quickStartInFlight = true;
    const isActive = () => this.isCurrentContext(context);
    this.setState({
      quickStartSubmitting: true,
      ...(payload.disk_volume_type ? { selectedStorage: payload.disk_volume_type } : {}),
      quickStart: { ...resume, status: 'processing', stage: resume?.stage || 'create', error: '', errorDetail: '', groupId: payload.group_id || context.application,
        sshRequired: resume?.sshRequired === true || isLinuxQcow2QuickStart(payload.source_type, payload.vm_url),
        resources: { cpu: payload.resources.cpu, memory: payload.resources.memory, disk: payload.resources.disk } }
    });
    const update = (result = {}, finished = false) => {
      if (!isActive()) return;
      const stages = ['create', 'ssh', 'storage', 'configure', 'build'];
      const errors = ['quickStartCreateFailed', 'quickStartSshUnconfirmed', 'quickStartStorageFailed', 'quickStartStorageRequired', 'quickStartConfigureFailed', 'quickStartBuildFailed', 'quickStartInvalidRequest'];
      const safe = {
        status: finished && ['failed', 'storage-required', 'submitted'].includes(result.status) ? result.status : finished ? 'failed' : 'processing',
        error: finished ? errors.includes(result.error) ? result.error : result.status === 'submitted' ? '' : 'quickStartInvalidRequest' : '',
        errorDetail: finished && result.status === 'failed' ? sanitizeVmErrorDetail(result.errorDetail) : ''
      };
      if (stages.includes(result.stage)) safe.stage = result.stage;
      if (typeof result.serviceAlias === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(result.serviceAlias)) safe.serviceAlias = result.serviceAlias;
      if (safe.serviceAlias && !this.credentialsCleared) {
        this.credentialsCleared = true;
        if (this.props.clearSourceCredentials) this.props.clearSourceCredentials();
      }
      if (/^\d+$/.test(String(result.groupId))) safe.groupId = String(result.groupId);
      if (typeof result.portConfigured === 'boolean') safe.portConfigured = result.portConfigured;
      if (typeof result.resourceConfigured === 'boolean') safe.resourceConfigured = result.resourceConfigured;
      if (typeof result.sshRequired === 'boolean') safe.sshRequired = result.sshRequired;
      if (Array.isArray(result.storageOptions)) safe.storageOptions = result.storageOptions
        .filter(option => option && typeof option.value === 'string' && typeof option.label === 'string')
        .map(option => ({ value: option.value.slice(0, 128), label: option.label.slice(0, 128) }));
      if (finished) this.quickStartInFlight = false;
      this.setState(previous => ({
        quickStart: { ...previous.quickStart, ...safe }, quickStartSubmitting: !finished,
        ...(safe.status === 'storage-required' && safe.storageOptions &&
          !safe.storageOptions.some(option => option.value === previous.selectedStorage) ? { selectedStorage: '' } : {})
      }));
    };
    const request = this.props.dispatch({
      type: 'createApp/createVirtualMachineWorkflow', payload, resume, isActive,
      readCredentials: resume?.serviceAlias ? undefined : requestOptions.readCredentials,
      passwordBootstrapSupported: !resume?.serviceAlias && requestOptions.passwordBootstrapSupported === true,
      onProgress: result => update(result), callback: result => update(result, true)
    });
    if (request && request.catch) request.catch(() => update({ status: 'failed', error: 'quickStartInvalidRequest' }, true));
  };

  retryQuickStart = () => {
    const { quickStart, selectedStorage } = this.state;
    if (!quickStart || this.state.quickStartSubmitting) return;
    if (!quickStart.serviceAlias) {
      this.create({ ...quickStart.resources, ...(selectedStorage ? { disk_volume_type: selectedStorage } : {}) });
      return;
    }
    this.runQuickStart({
      team_name: identity(this.props).team,
      group_id: quickStart.groupId,
      resources: quickStart.resources,
      ...(selectedStorage ? { disk_volume_type: selectedStorage } : {})
    }, quickStart);
  };

  openQuickStartComponent = () => {
    if (this.state.quickStartSubmitting || this.quickStartInFlight) return;
    const context = identity(this.props);
    const result = this.state.quickStart;
    if (!result?.serviceAlias || !/^\d+$/.test(String(result.groupId))) return;
    if (this.props.onCancel) this.props.onCancel();
    this.props.dispatch(routerRedux.push({
      pathname: `/team/${context.team}/region/${context.region}/apps/${result.groupId}/overview`,
      query: { type: 'components', componentID: result.serviceAlias, tab: 'overview' }
    }));
  };

  renderQuickStart = () => {
    const { quickStart: result, quickStartSubmitting: loading, selectedStorage } = this.state;
    const stages = ['create', ...(result.sshRequired ? ['ssh'] : []), 'storage', 'configure', 'build'];
    const current = result.status === 'submitted' ? stages.length - 1 : Math.max(0, stages.indexOf(result.stage));
    const storageRequired = result.status === 'storage-required';
    const baseDescription = result.status === 'submitted'
      ? t(result.sshRequired ? 'quickStartSubmittedHelp' : 'vmCreationSubmittedHelp')
      : result.serviceAlias ? t('quickStartPartialHelp') : t('quickStartCreateBoundary');
    const description = !loading && result.status === 'failed' && result.errorDetail ? (
      <div>
        <div>{result.errorDetail}</div>
        <div>{baseDescription}</div>
      </div>
    ) : baseDescription;
    return <section className={styles.quickStartResult} aria-label={t('quickStartProgress')}>
      <Steps current={current} size="small" labelPlacement="vertical" status={result.status === 'failed' ? 'error' : 'process'}>
        {stages.map(stage => <Steps.Step key={stage} title={t(`quickStartStage.${stage}`)} />)}
      </Steps>
      <Alert showIcon type={loading ? 'info' : result.status === 'submitted' ? 'success' : storageRequired ? 'warning' : 'error'}
        message={loading ? t(`quickStartStage.${result.stage}`) : result.status === 'submitted' ? t('quickStartSubmitted') : t(result.error)}
        description={description} />
      {loading && <Spin className={styles.spaced} />}
      {result.serviceAlias && <Descriptions column={1} bordered size="small" className={styles.spaced}>
        <Descriptions.Item label={t('quickStartComponent')}>{result.serviceAlias}</Descriptions.Item>
      </Descriptions>}
      {result.serviceAlias && result.sshRequired && <Alert className={styles.spaced} type={result.portConfigured ? 'info' : 'warning'}
        message={t('quickStartInternalSsh')} description={t(result.portConfigured ? 'quickStartPortSaved' : 'quickStartPortUnconfirmed')} />}
      {(storageRequired || result.stage === 'configure') && result.storageOptions?.length > 0 && <div className={styles.quickStartStorage}>
        <label htmlFor="quick-start-storage">{t('quickStartChooseStorage')}</label>
        <Select id="quick-start-storage" value={selectedStorage || undefined} disabled={loading}
          placeholder={t('quickStartChooseStorage')} onChange={value => this.setState({ selectedStorage: value })}>
          {result.storageOptions.map(option => <Select.Option key={option.value} value={option.value}>{option.label}</Select.Option>)}
        </Select>
      </div>}
      <div className={`${styles.actions} ${styles.spaced}`}>
        <Button disabled={loading} onClick={this.props.onCancel}>{t('backToApplication')}</Button>
        {result.serviceAlias && <Button disabled={loading} onClick={this.openQuickStartComponent}>{t('quickStartOpenComponent')}</Button>}
        {!loading && result.status !== 'submitted' && <Button type="primary"
          disabled={storageRequired && !selectedStorage} onClick={this.retryQuickStart}>
          {t(storageRequired ? 'quickStartContinue' : 'quickStartRetry')}
        </Button>}
      </div>
    </section>;
  };

  render() {
    return <div className={`${styles.workflowCreate} ${styles.workflowCreatePage}`}>
      <div className={styles.creationWorkspace}>
        {this.state.quickStart ? this.renderQuickStart() : this.props.sourceSummary ? <CreateVm
          sourceSummary={this.props.sourceSummary} onBackToSource={this.props.onBackToSource}
          creationStorage={this.state.creationStorage} onRetryStorage={this.loadCreationStorage}
          onStorageChange={this.refreshSnapshotCapability} onRetrySnapshotCapability={this.refreshSnapshotCapability}
          onCreate={this.create} onCancel={this.props.onCancel} submitting={this.state.quickStartSubmitting}
        /> : <Empty description={t('nativeSourceRequired')} />}
      </div>
    </div>;
  }
}
