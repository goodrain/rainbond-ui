import React, { Component } from 'react';
import { connect } from 'dva';
import { Alert, Breadcrumb, Button, Checkbox, Icon, Input, Modal, Progress, Select, Table, Tooltip, notification } from 'antd';
import { formatMessage } from '@/utils/intl';
import globalUtil from '../../utils/global';
import styles from './index.less';
import { TransferControl } from '../../services/fileTransfer';

const text = (key, values) => formatMessage({ id: `fileManager.${key}` }, values);
const childPath = (root, relative) => `${root.replace(/\/+$/, '')}${relative ? `/${relative}` : ''}`;
const sizeText = value => {
  if (!value) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), 3);
  return `${(value / (1024 ** index)).toFixed(index ? 1 : 0)} ${units[index]}`;
};

@connect(({ appControl }) => ({ appDetail: appControl.appDetail }))
class DirectoryPersistence extends Component {
  state = {
    pods: [], pod: '', container: '', namespace: '', directory: '', entries: [], selected: [],
    loading: true, busy: false, readOnly: true, error: '', search: '', showHidden: false,
    folderVisible: false, folderName: '', maxFileBytes: 0, transfer: null, paused: false, downloadResult: null, retryFiles: null,
  };

  generation = 0;
  mounted = false;
  pending = false;
  fileInput = React.createRef();
  folderInput = React.createRef();

  componentDidMount() {
    this.mounted = true;
    this.fetchPods();
  }

  componentWillUnmount() {
    this.mounted = false;
    this.generation += 1;
    if (this.transferControl) this.transferControl.cancel();
  }

  fetchPods = () => {
    this.setState({ loading: true, error: '' });
    this.props.dispatch({
      type: 'appControl/fetchPods',
      payload: { team_name: globalUtil.getCurrTeamName(), app_alias: this.props.appAlias },
      shouldApply: () => this.mounted,
      callback: response => {
        const pods = (response.list && response.list.new_pods) || [];
        const pod = pods[0];
        const container = pod && pod.container && pod.container[0];
        if (!pod || !container) {
          this.setState({ pods, loading: false, error: text('noInstances') });
          return;
        }
        this.setState({ pods }, () => this.changeTarget(pod.pod_name, container.container_name));
      },
      handleError: () => {
        if (this.mounted) this.setState({ loading: false, error: text('loadFailed') });
      },
    });
  };

  changeTarget = (pod, container) => {
    if (this.state.busy) return;
    const generation = ++this.generation;
    this.setState({ retryFiles: null, downloadResult: null, pod, container, directory: '', namespace: '', entries: [], selected: [], readOnly: true, loading: true, error: '' });
    // Preserve the existing Console namespace resolution for custom namespaces.
    this.props.dispatch({
      type: 'appControl/getListFiles',
      payload: {
        team_name: globalUtil.getCurrTeamName(), group_id: this.props.appAlias,
        region_name: globalUtil.getCurrRegionName(), pod_name: pod, container_name: container,
        host_path: this.props.hostPath, metadata_only: 'true',
      },
      callback: response => {
        if (!this.mounted || generation !== this.generation) return;
        const namespace = response.bean && response.bean.namespace;
        if (!namespace) {
          this.setState({ loading: false, error: text('loadFailed') });
          return;
        }
        this.setState({ namespace }, () => this.loadDirectory(''));
      },
      handleError: () => {
        if (this.mounted && generation === this.generation) this.setState({ loading: false, error: text('loadFailed') });
      },
    });
  };

  request = (operation, extra = {}, files) => new Promise((resolve, reject) => {
    this.props.dispatch({
      type: 'appControl/fileManager',
      payload: {
        operation, files, teamName: globalUtil.getCurrTeamName(), regionName: globalUtil.getCurrRegionName(), appAlias: this.props.appAlias,
        params: {
          pod_name: this.state.pod, container_name: this.state.container, namespace: this.state.namespace,
          volume_name: this.props.volumeName, path: childPath(this.props.hostPath, this.state.directory), ...extra,
        },
      },
      callback: resolve,
      onError: reject,
    });
  });

  loadDirectory = async (directory = this.state.directory) => {
    if (!this.mounted) return;
    const generation = ++this.generation;
    this.setState({ loading: true, error: '', selected: [], ...(directory !== this.state.directory ? { retryFiles: null, downloadResult: null } : {}) });
    try {
      const response = await this.request('list', { path: childPath(this.props.hostPath, directory) });
      if (!this.mounted || generation !== this.generation) return;
      const bean = response.bean;
      if (!bean || !bean.scope || !Array.isArray(bean.entries)) throw new Error(text('loadFailed'));
      this.setState({ directory, entries: bean.entries, readOnly: bean.scope.read_only, maxFileBytes: (bean.limits && bean.limits.max_file_bytes) || 0, loading: false });
    } catch (error) {
      if (this.mounted && generation === this.generation) this.setState({ entries: [], loading: false, error: error.message || text('loadFailed') });
    }
  };

  run = async action => {
    if (this.pending || this.state.busy || this.state.loading || this.state.error) return;
    this.pending = true;
    this.setState({ busy: true });
    try {
      await action();
    } catch (error) {
      if (this.mounted && error.code !== 'TRANSFER_CANCELLED') notification.error({ message: text('operationFailed'), description: error.fileName ? `${error.fileName}: ${error.message}` : error.message });
    } finally {
      this.pending = false;
      if (this.mounted) this.setState({ busy: false });
    }
  };

  showResults = results => {
    if (!this.mounted) return;
    if (!Array.isArray(results) || results.length === 0) throw new Error(text('operationFailed'));
    const failures = results.filter(item => !item.success);
    if (failures.length) {
      Modal.warning({
        title: text('partialResult', { success: results.length - failures.length, failed: failures.length }),
        content: <div className={styles.resultList}>{failures.slice(0, 20).map(item => <p key={item.name}>{item.name}: {item.error}</p>)}</div>,
      });
    } else {
      notification.success({ message: text('success', { count: results.length }) });
    }
  };

  transferScope = () => ({
    teamName: globalUtil.getCurrTeamName(), regionName: globalUtil.getCurrRegionName(), appAlias: this.props.appAlias,
    params: {
      pod_name: this.state.pod, container_name: this.state.container, namespace: this.state.namespace,
      volume_name: this.props.volumeName, path: childPath(this.props.hostPath, this.state.directory),
    },
  });

  startTransfer = payload => new Promise((resolve, reject) => {
    this.transferControl = new TransferControl();
    this.setState({ transfer: { phase: payload.kind === 'upload' ? 'hashing' : 'preparing' }, paused: false });
    this.props.dispatch({
      type: 'appControl/fileTransfer',
      payload: {
        ...payload, scope: this.transferScope(), control: this.transferControl,
        onProgress: transfer => { if (this.mounted) this.setState({ transfer }); },
      },
      callback: resolve, onError: reject,
    });
  });

  saveDownload = result => {
    const link = document.createElement('a');
    link.href = result.url;
    link.download = result.name;
    link.rel = 'noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  download = entries => this.run(async () => {
    if (!entries.length || entries.length > 100) throw new Error(text('selectionLimit'));
    if (entries.length === 1 && entries[0].type === 'file' && this.state.maxFileBytes && entries[0].size > this.state.maxFileBytes) {
      throw new Error(text('fileTooLarge', { size: sizeText(this.state.maxFileBytes) }));
    }
    try {
      const result = await this.startTransfer({ kind: 'download', entries });
      if (!this.mounted) return;
      this.setState({ downloadResult: result });
      this.saveDownload(result);
    } finally { if (this.mounted) this.setState({ transfer: null, paused: false }); }
  });

  pauseTransfer = () => {
    if (this.state.paused) this.transferControl.resume();
    else this.transferControl.pause();
    this.setState(({ paused }) => ({ paused: !paused }));
  };

  uploadFiles = files => this.run(async () => {
    if (this.state.maxFileBytes && files.some(file => file.size > this.state.maxFileBytes)) {
      throw new Error(text('fileTooLarge', { size: sizeText(this.state.maxFileBytes) }));
    }
    this.setState({ retryFiles: files });
    try {
      const results = await this.startTransfer({ kind: 'upload', files });
      if (!this.mounted) return;
      this.showResults(results);
      this.setState({ retryFiles: null });
      await this.loadDirectory();
    } finally { if (this.mounted) this.setState({ transfer: null, paused: false }); }
  });

  confirmDelete = entries => {
    if (this.state.readOnly || this.state.busy || this.state.loading || !entries.length) return;
    const hasDirectory = entries.some(entry => entry.type === 'directory');
    Modal.confirm({
      title: text('deleteTitle', { count: entries.length }),
      okText: text('delete'), cancelText: text('cancel'), okType: 'danger',
      content: <div>
        <p>{text('deleteWarning')}</p>
        {hasDirectory && <Alert type="warning" showIcon message={text('recursiveWarning')} />}
        <p className={styles.confirmPath}>{this.state.pod} / {this.state.container}<br />{childPath(this.props.hostPath, this.state.directory)}</p>
        <ul className={styles.resultList}>{entries.map(entry => <li key={entry.name}>{entry.name}</li>)}</ul>
      </div>,
      onOk: () => this.run(async () => {
        const response = await this.request('delete', { names: entries.map(entry => entry.name), confirm: 'true' });
        this.showResults(response.list);
        await this.loadDirectory();
      }),
    });
  };

  createFolder = () => this.run(async () => {
    const name = this.state.folderName;
    if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\0')) throw new Error(text('invalidName'));
    await this.request('mkdir', { name });
    if (this.mounted) this.setState({ folderVisible: false, folderName: '' });
    await this.loadDirectory();
  });

  upload = async event => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (files.length > 10000) {
      notification.warning({ message: text('transferLimit') });
      return;
    }
    await this.uploadFiles(files);
  };

  render() {
    const { pods, pod, container, directory, entries, selected, loading, busy, error, readOnly, search, showHidden, folderVisible, folderName, transfer, paused, downloadResult, retryFiles } = this.state;
    const currentPod = pods.find(item => item.pod_name === pod);
    const containers = (currentPod && currentPod.container) || [];
    const selectedEntries = entries.filter(entry => selected.includes(entry.name));
    const visibleEntries = entries.filter(entry => (showHidden || !entry.name.startsWith('.')) && entry.name.toLowerCase().includes(search.toLowerCase()));
    const disabled = busy || loading || Boolean(error);
    const canDownload = selectedEntries.length > 0 && selectedEntries.every(entry => ['file', 'directory'].includes(entry.type));
    const columns = [
      {
        title: text('name'), dataIndex: 'name', sorter: (a, b) => a.name.localeCompare(b.name),
        render: (name, entry) => <span className={styles.filename}>
          <Icon type={entry.type === 'directory' ? 'folder' : entry.type === 'symlink' ? 'link' : 'file'} />
          {entry.type === 'directory' ? <Button type="link" disabled={disabled} onClick={() => this.loadDirectory(directory ? `${directory}/${name}` : name)}>{name}</Button> : <span>{name}</span>}
        </span>,
      },
      { title: text('type'), dataIndex: 'type', width: 100, render: value => text(value) },
      { title: text('size'), dataIndex: 'size', width: 105, sorter: (a, b) => a.size - b.size, render: (value, entry) => entry.type === 'file' ? sizeText(value) : '—' },
      { title: text('modified'), dataIndex: 'modified', width: 170, sorter: (a, b) => a.modified - b.modified, render: value => value ? new Date(value * 1000).toLocaleString() : '—' },
      {
        title: text('actions'), key: 'actions', width: 140,
        render: (_, entry) => <span className={styles.actions}>
          {['file', 'directory'].includes(entry.type) && <Button type="link" disabled={disabled} onClick={() => this.download([entry])}>{text('download')}</Button>}
          <Button type="link" disabled={disabled || readOnly} onClick={() => this.confirmDelete([entry])}>{text('delete')}</Button>
        </span>,
      },
    ];
    return <Modal visible title={text('title')} width={1100} maskClosable={false} closable={!busy} onCancel={this.props.isShow}
      footer={<Button disabled={busy} onClick={this.props.isShow}>{text('close')}</Button>}>
      <div className={styles.context}>
        <Select value={pod || undefined} disabled={busy} placeholder={text('instance')} onChange={value => {
          const next = pods.find(item => item.pod_name === value);
          const first = next && next.container && next.container[0];
          if (first) this.changeTarget(value, first.container_name);
        }}>{pods.map(item => <Select.Option key={item.pod_name} value={item.pod_name}>{item.pod_name}</Select.Option>)}</Select>
        <Select value={container || undefined} disabled={busy} placeholder={text('container')} onChange={value => this.changeTarget(pod, value)}>
          {containers.map(item => <Select.Option key={item.container_name} value={item.container_name}>{item.container_name}</Select.Option>)}
        </Select>
        <Button icon="reload" disabled={busy || loading} onClick={() => this.state.namespace ? this.loadDirectory() : this.fetchPods()}>{text('refresh')}</Button>
      </div>
      {readOnly && !loading && !error && <Alert type="info" showIcon message={text('readOnly')} />}
      <Breadcrumb className={styles.breadcrumb}>
        <Breadcrumb.Item><Button type="link" disabled={disabled} onClick={() => this.loadDirectory('')}>{this.props.hostPath}</Button></Breadcrumb.Item>
        {directory.split('/').filter(Boolean).map((part, index, parts) => <Breadcrumb.Item key={parts.slice(0, index + 1).join('/')}>
          <Button type="link" disabled={disabled} onClick={() => this.loadDirectory(parts.slice(0, index + 1).join('/'))}>{part}</Button>
        </Breadcrumb.Item>)}
      </Breadcrumb>
      <div className={styles.toolbar}>
        <div className={styles.buttons}>
          <Button icon="folder-add" disabled={disabled || readOnly} onClick={() => this.setState({ folderVisible: true, folderName: '' })}>{text('newFolder')}</Button>
          <Tooltip title={text('overwriteHint')}><Button icon="upload" disabled={disabled || readOnly} onClick={() => this.fileInput.current.click()}>{text('uploadFiles')}</Button></Tooltip>
          <Tooltip title={text('overwriteHint')}><Button disabled={disabled || readOnly} onClick={() => this.folderInput.current.click()}>{text('uploadFolder')}</Button></Tooltip>
          <Button icon="download" disabled={disabled || !canDownload} onClick={() => this.download(selectedEntries)}>{text('batchDownload')}</Button>
          <Button type="danger" icon="delete" disabled={disabled || readOnly || !selected.length} onClick={() => this.confirmDelete(selectedEntries)}>{text('batchDelete')}</Button>
        </div>
        <Input.Search value={search} placeholder={text('search')} disabled={busy} onChange={event => this.setState({ search: event.target.value, selected: [] })} />
      </div>
      <div className={styles.summary}>
        <span>{text('selection', { count: selected.length })}
          <Button type="link" disabled={disabled || !visibleEntries.length} onClick={() => {
            const names = visibleEntries.filter(entry => entry.type !== 'other').map(entry => entry.name);
            if (names.length > 100) notification.warning({ message: text('selectionLimit') });
            else this.setState({ selected: names });
          }}>{text('selectAll')}</Button>
          <Button type="link" disabled={busy || !selected.length} onClick={() => this.setState({ selected: [] })}>{text('clearSelection')}</Button>
        </span>
        <Checkbox checked={showHidden} disabled={busy} onChange={event => this.setState({ showHidden: event.target.checked, selected: [] })}>{text('showHidden')}</Checkbox>
      </div>
      {transfer && <div className={styles.transfer}>
        <div className={styles.transferHeader}>
          <span>{text(paused ? 'paused' : transfer.phase)} {transfer.name}</span>
          <span>
            {transfer.phase !== 'preparing' && <Button size="small" onClick={this.pauseTransfer}>{text(paused ? 'resume' : 'pause')}</Button>}
            <Button size="small" onClick={() => this.transferControl.cancel()}>{text('stopTransfer')}</Button>
          </span>
        </div>
        {transfer.phase !== 'preparing' && <Progress status={paused ? 'normal' : 'active'} percent={Math.min(100, Math.round(
          transfer.phase === 'hashing' ? (transfer.hashed || 0) / (transfer.fileSize || 1) * 100 : (transfer.bytes || 0) / (transfer.total || 1) * 100
        ))} />}
        {transfer.count && <span>{transfer.index} / {transfer.count} · {sizeText(transfer.bytes)} / {sizeText(transfer.total)}</span>}
      </div>}
      {downloadResult && <Alert type="info" showIcon message={<span>{text('nativeDownloadHint')} <a href={downloadResult.url} download={downloadResult.name}>{text('downloadAgain')}</a></span>} />}
      {!busy && retryFiles && <Alert type="warning" showIcon message={<span>{text('resumeHint')} <Button size="small" onClick={() => this.uploadFiles(retryFiles)}>{text('retryUpload')}</Button></span>} />}
      {error ? <Alert type="error" showIcon message={text('loadFailed')} description={error} /> : <Table rowKey="name" size="small" loading={loading || busy} columns={columns} dataSource={visibleEntries}
        rowSelection={{
          selectedRowKeys: selected,
          onChange: keys => keys.length <= 100 ? this.setState({ selected: keys }) : notification.warning({ message: text('selectionLimit') }),
          getCheckboxProps: entry => ({ disabled: disabled || entry.type === 'other' }),
        }}
        pagination={{ pageSize: 20, showTotal: total => text('total', { count: total }) }} />}
      <p className={styles.limitHint}>{text('limits')}</p>
      <input ref={this.fileInput} type="file" multiple hidden onChange={this.upload} />
      <input ref={this.folderInput} type="file" multiple webkitdirectory="" directory="" hidden onChange={this.upload} />
      <Modal visible={folderVisible} title={text('newFolder')} maskClosable={false} confirmLoading={busy} onOk={this.createFolder}
        onCancel={() => !busy && this.setState({ folderVisible: false })} okText={text('create')} cancelText={text('cancel')}>
        <p>{childPath(this.props.hostPath, directory)}</p>
        <Input value={folderName} maxLength={255} placeholder={text('folderName')} disabled={busy} onChange={event => this.setState({ folderName: event.target.value })} onPressEnter={this.createFolder} />
      </Modal>
    </Modal>;
  }
}

export default DirectoryPersistence;
