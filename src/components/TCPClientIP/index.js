import React, { PureComponent } from 'react';
import { Alert, Button, Modal, Popover, Switch, Tag, notification } from 'antd';
import { connect } from 'dva';
import { formatMessage } from '@/utils/intl';
import globalUtil from '@/utils/global';
import roleUtil from '@/utils/newRole';
import styles from './index.less';

const text = key => formatMessage({ id: `tcpClientIP.${key}` });
const policy = record => record.configuredExternalTrafficPolicy || record.externalTrafficPolicy || 'Cluster';
const address = (ip, port) => `${ip.includes(':') ? `[${ip}]` : ip}:${port}`;

export function TCPIngressNodes({ record }) {
  if (!record.nodeInfoAvailable) return <span>{text('nodesUnavailable')}</span>;
  const nodes = Array.isArray(record.readyNodes) ? record.readyNodes : [];
  if (!nodes.length) return <span>{text('noReadyNodes')}</span>;
  return (
    <div className={styles.nodes}>
      {nodes.map(node => (
        <div key={node.name}>
          <strong>{node.name}</strong>
          {node.externalIP && <div>{text('externalAddress')}：{address(node.externalIP, record.nodePort)}</div>}
          {node.internalIP && <div>{text('internalAddress')}：{address(node.internalIP, record.nodePort)}</div>}
        </div>
      ))}
      <div className={styles.hint}>{text('nodeHint')}</div>
    </div>
  );
}

@connect(({ teamControl }) => ({ permissions: teamControl.currentTeamPermissionsInfo }))
export default class TCPClientIP extends PureComponent {
  state = { visible: false, saving: false, enabled: false, savedRecord: null, errorMessage: '' };

  componentDidUpdate(previous) {
    if (previous.record !== this.props.record && this.state.savedRecord) {
      this.setState({ savedRecord: null });
    }
  }

  canEdit = () => {
    if (this.props.editable !== undefined) return this.props.editable;
    const { permissions, appID } = this.props;
    return roleUtil.queryPermissionsInfo(
      permissions && permissions.team,
      appID ? 'app_route_manage' : 'team_route_manage',
      appID ? `app_${appID}` : ''
    ).isEdit;
  };

  open = () => {
    const record = this.state.savedRecord || this.props.record;
    this.setState({ visible: true, enabled: policy(record) === 'Local', errorMessage: '' });
  };

  save = () => {
    if (this.state.saving) return;
    const { record, appID, dispatch, onSaved } = this.props;
    this.setState({ saving: true, errorMessage: '' });
    dispatch({
      type: 'gateWay/configureTCPClientIP',
      payload: {
        teamName: globalUtil.getCurrTeamName(),
        region_name: globalUtil.getCurrRegionName(),
        appID: appID || '',
        name: record.name || record.service_name,
        externalTrafficPolicy: this.state.enabled ? 'Local' : 'Cluster'
      },
      callback: response => {
        if (!response || response.status_code !== 200 || !response.bean) {
          this.setState({ saving: false });
          return;
        }
        this.setState({ saving: false, visible: false, savedRecord: response.bean });
        notification.success({ message: text('saved') });
        if (onSaved) onSaved();
      },
      handleError: error => {
        const errorMessage = error?.data?.msg_show || error?.response?.data?.msg_show || text('saveFailed');
        this.setState({ saving: false, errorMessage });
        notification.error({ message: errorMessage });
        if (onSaved) onSaved();
      }
    });
  };

  render() {
    const record = this.state.savedRecord || this.props.record;
    const { visible, saving, enabled, errorMessage } = this.state;
    const local = policy(record) === 'Local';
    const showNodes = local || record.externalTrafficPolicy === 'Local';
    const editable = this.canEdit() && record.trafficPolicySupported === true;
    return (
      <div className={styles.root}>
        <div>
          {this.props.showLabel && <span>{text('label')}：</span>}
          <Tag color={local ? 'blue' : undefined}>{text(local ? 'enabled' : 'disabled')}</Tag>
          {editable && <Button type="link" size="small" onClick={this.open}>{text('settings')}</Button>}
        </div>
        {!record.policyInfoAvailable && <div className={styles.warning}>{text('policyUnavailable')}</div>}
        {record.policyInfoAvailable && !record.configuredExternalTrafficPolicy && showNodes && (
          <div className={styles.warning}>{text('unmanaged')}</div>
        )}
        {record.policyApplied === false && <div className={styles.warning}>{text('pending')}</div>}
        {showNodes && this.props.showNodes !== false && (
          <Popover trigger="click" title={text('nodes')} content={<TCPIngressNodes record={record} />}>
            <Button type="link" size="small">{text('nodes')}</Button>
          </Popover>
        )}
        {visible && (
          <Modal
            title={text('settings')}
            visible
            confirmLoading={saving}
            maskClosable={!saving}
            closable={!saving}
            onCancel={() => !saving && this.setState({ visible: false })}
            onOk={this.save}
            okText={text('save')}
            cancelText={text('cancel')}
          >
            {errorMessage && <Alert className={styles.error} type="error" showIcon message={errorMessage} />}
            <p>{text('mapping')}：{record.name || record.service_name} / {record.nodePort}</p>
            <div className={styles.control}>
              <label htmlFor="tcp-client-ip-switch">{text('label')}</label>
              <Switch
                id="tcp-client-ip-switch"
                checked={enabled}
                disabled={saving || record.trafficPolicyLocked}
                onChange={value => this.setState({ enabled: value })}
              />
            </div>
            {record.trafficPolicyLocked && <p className={styles.hint}>{text('vmDefault')}</p>}
            {enabled && <Alert showIcon type="info" message={text('hint')} />}
            {enabled && <div className={styles.nodes}><TCPIngressNodes record={record} /></div>}
          </Modal>
        )}
      </div>
    );
  }
}
