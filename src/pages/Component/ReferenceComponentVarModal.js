/* eslint-disable camelcase */
import {
  Button,
  Checkbox,
  Empty,
  Icon,
  Input,
  Modal,
  notification,
  Select,
  Spin,
  Table,
  Tag,
  Tooltip
} from 'antd';
import React, { PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import {
  addInnerEnvs,
  getOuterEnvs,
  getPorts,
  getRelationedApp,
  getUnRelationedApp
} from '../../services/app';
import appPortUtil from '../../utils/appPort-util';
import handleAPIError from '../../utils/error';
import globalUtil from '../../utils/global';

const { Option } = Select;

function sanitizePrefix(name = '') {
  return String(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'SVC';
}

export default class ReferenceComponentVarModal extends PureComponent {
  constructor(props) {
    super(props);
    this.unmounted = false;
    this.state = {
      components: [],
      componentsLoading: true,
      selectedAlias: undefined,
      items: [],
      itemsLoading: false,
      checkedMap: {},
      customKeyMap: {},
      submitting: false
    };
  }

  componentDidMount() {
    this.loadCandidateComponents();
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  loadCandidateComponents = () => {
    const teamName = globalUtil.getCurrTeamName();
    const { appAlias } = this.props;
    this.setState({ componentsLoading: true });
    Promise.all([
      getRelationedApp({ team_name: teamName, app_alias: appAlias, page: 1, pageSize: 50 }).catch(() => ({ list: [] })),
      getUnRelationedApp({ team_name: teamName, app_alias: appAlias, page: 1, page_size: 50 }).catch(() => ({ list: [] }))
    ]).then(([depRes, otherRes]) => {
      if (this.unmounted) return;
      const seen = new Set();
      const merged = [];
      ((depRes && depRes.list) || []).forEach(item => {
        if (item && item.service_alias && !seen.has(item.service_alias)) {
          seen.add(item.service_alias);
          merged.push({ ...item, isDependency: true });
        }
      });
      ((otherRes && otherRes.list) || []).forEach(item => {
        if (item && item.service_alias && !seen.has(item.service_alias)) {
          seen.add(item.service_alias);
          merged.push({ ...item, isDependency: false });
        }
      });

      const defaultAlias = merged[0] ? merged[0].service_alias : undefined;
      this.setState(
        {
          components: merged,
          componentsLoading: false,
          selectedAlias: defaultAlias
        },
        () => {
          if (defaultAlias) {
            this.loadTargetVariables(defaultAlias);
          }
        }
      );
    });
  };

  loadTargetVariables = targetAlias => {
    const teamName = globalUtil.getCurrTeamName();
    this.setState({ itemsLoading: true, items: [], checkedMap: {}, customKeyMap: {} });
    Promise.all([
      getPorts({ team_name: teamName, app_alias: targetAlias }).catch(() => ({ list: [] })),
      getOuterEnvs({ team_name: teamName, app_alias: targetAlias, page: 1, page_size: 50 }).catch(() => ({ list: [] }))
    ]).then(([portsRes, envsRes]) => {
      if (this.unmounted) return;
      const targetComp = this.state.components.find(c => c.service_alias === targetAlias) || {};
      const rows = [];
      const openInnerPorts = ((portsRes && portsRes.list) || []).filter(p => appPortUtil.isOpenInner(p));
      const portAutoKeys = new Set();

      openInnerPorts.forEach((p, idx) => {
        const host = p.k8s_service_name || '';
        const portNum = String(p.container_port || '');
        const basePrefix = sanitizePrefix(host || targetComp.service_cname);
        const suffix = openInnerPorts.length > 1 ? `_${portNum}` : '';
        if (p.port_alias) {
          portAutoKeys.add(`${p.port_alias}_HOST`);
          portAutoKeys.add(`${p.port_alias}_PORT`);
        }
        if (host) {
          rows.push({
            id: `host-${idx}`,
            sourceKind: 'network',
            sourceLabel: `:${portNum} Host`,
            defaultKey: `${basePrefix}${suffix}_HOST`,
            value: host,
            desc: `${targetComp.service_cname || targetAlias} Host`
          });
          rows.push({
            id: `port-${idx}`,
            sourceKind: 'network',
            sourceLabel: `:${portNum} Port`,
            defaultKey: `${basePrefix}${suffix}_PORT`,
            value: portNum,
            desc: `${targetComp.service_cname || targetAlias} Port`
          });
          rows.push({
            id: `addr-${idx}`,
            sourceKind: 'network',
            sourceLabel: `:${portNum} Address`,
            defaultKey: `${basePrefix}${suffix}_ADDR`,
            value: `${host}:${portNum}`,
            desc: `${targetComp.service_cname || targetAlias} Address`
          });
        }
      });

      ((envsRes && envsRes.list) || []).forEach((env, idx) => {
        if (!env || !env.attr_name || portAutoKeys.has(env.attr_name)) {
          return;
        }
        rows.push({
          id: `env-${idx}`,
          sourceKind: 'shared',
          sourceLabel: env.attr_name,
          defaultKey: env.attr_name,
          value: env.attr_value || '',
          desc: env.name || `${targetComp.service_cname || targetAlias}`
        });
      });

      const customKeyMap = {};
      rows.forEach(r => {
        customKeyMap[r.id] = r.defaultKey;
      });

      this.setState({
        items: rows,
        itemsLoading: false,
        customKeyMap,
        checkedMap: {}
      });
    });
  };

  handleSubmit = async () => {
    const { items, checkedMap, customKeyMap } = this.state;
    const { appAlias, onOk } = this.props;
    const selected = items.filter(item => checkedMap[item.id]);

    if (!selected.length) {
      notification.warning({
        message: formatMessage({ id: 'componentOverview.body.EnvRef.selectAtLeastOne' })
      });
      return;
    }

    const keyPattern = /^[-._a-zA-Z][-._a-zA-Z0-9]*$/;
    for (let i = 0; i < selected.length; i += 1) {
      const targetKey = (customKeyMap[selected[i].id] || '').trim();
      if (!targetKey || !keyPattern.test(targetKey)) {
        notification.warning({
          message: formatMessage({ id: 'componentOverview.body.EnvRef.invalidKey' })
        });
        return;
      }
    }

    this.setState({ submitting: true });
    try {
      const teamName = globalUtil.getCurrTeamName();
      for (let i = 0; i < selected.length; i += 1) {
        const item = selected[i];
        const attrName = (customKeyMap[item.id] || '').trim();
        await addInnerEnvs({
          team_name: teamName,
          app_alias: appAlias,
          attr_name: attrName,
          attr_value: item.value,
          name: item.desc || ''
        });
      }
      notification.success({ message: formatMessage({ id: 'notification.success.add' }) });
      if (onOk) onOk();
    } catch (err) {
      handleAPIError(err);
    } finally {
      if (!this.unmounted) {
        this.setState({ submitting: false });
      }
    }
  };

  render() {
    const { onCancel } = this.props;
    const {
      components,
      componentsLoading,
      selectedAlias,
      items,
      itemsLoading,
      checkedMap,
      customKeyMap,
      submitting
    } = this.state;

    const columns = [
      {
        title: '',
        dataIndex: 'select',
        width: 42,
        render: (_, row) => (
          <Checkbox
            checked={Boolean(checkedMap[row.id])}
            onChange={e =>
              this.setState(prev => ({
                checkedMap: { ...prev.checkedMap, [row.id]: e.target.checked }
              }))
            }
          />
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.EnvRef.colTargetKey' }),
        dataIndex: 'defaultKey',
        width: '36%',
        render: (_, row) => (
          <Input
            size="small"
            style={{ fontFamily: 'SFMono-Regular, Consolas, Liberation Mono, Menlo, monospace' }}
            value={customKeyMap[row.id] ?? row.defaultKey}
            onChange={e => {
              const val = e.target.value;
              this.setState(prev => ({
                customKeyMap: { ...prev.customKeyMap, [row.id]: val },
                checkedMap: { ...prev.checkedMap, [row.id]: true }
              }));
            }}
          />
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.EnvRef.colValue' }),
        dataIndex: 'value',
        width: '40%',
        render: val => (
          <Tooltip title={val}>
            <span
              style={{
                fontFamily: 'SFMono-Regular, Consolas, Liberation Mono, Menlo, monospace',
                fontSize: 12,
                color: '#334155',
                wordBreak: 'break-all'
              }}
            >
              {val || '-'}
            </span>
          </Tooltip>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.EnvRef.colSource' }),
        dataIndex: 'sourceKind',
        width: '18%',
        render: (kind, row) => (
          <Tag color={kind === 'network' ? 'blue' : 'purple'} style={{ marginRight: 0 }}>
            {kind === 'network'
              ? formatMessage({ id: 'componentOverview.body.EnvRef.tagNetwork' })
              : formatMessage({ id: 'componentOverview.body.EnvRef.tagShared' })}
          </Tag>
        )
      }
    ];

    return (
      <Modal
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>{formatMessage({ id: 'componentOverview.body.EnvRef.title' })}</span>
            <Tooltip title={formatMessage({ id: 'componentOverview.body.EnvRef.tooltip' })}>
              <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
            </Tooltip>
          </span>
        }
        width={720}
        centered
        visible
        maskClosable={false}
        onCancel={onCancel}
        footer={[
          <Button key="cancel" onClick={onCancel} disabled={submitting}>
            {formatMessage({ id: 'button.cancel' })}
          </Button>,
          <Button key="ok" type="primary" loading={submitting} onClick={this.handleSubmit}>
            {formatMessage({ id: 'button.determine' })}
          </Button>
        ]}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: '#334155', flexShrink: 0 }}>
            {formatMessage({ id: 'componentOverview.body.EnvRef.selectComponent' })}
          </span>
          <Select
            showSearch
            optionFilterProp="label"
            loading={componentsLoading}
            value={selectedAlias}
            style={{ width: 320 }}
            placeholder={formatMessage({ id: 'componentOverview.body.EnvRef.selectPlaceholder' })}
            onChange={alias => {
              this.setState({ selectedAlias: alias });
              this.loadTargetVariables(alias);
            }}
          >
            {components.map(comp => (
              <Option
                key={comp.service_alias}
                value={comp.service_alias}
                label={comp.service_cname}
              >
                <span>{comp.service_cname}</span>
                {comp.isDependency ? (
                  <Tag color="green" style={{ marginLeft: 8, fontSize: 11 }}>
                    {formatMessage({ id: 'componentOverview.body.EnvRef.dependedTag' })}
                  </Tag>
                ) : null}
              </Option>
            ))}
          </Select>
        </div>

        {itemsLoading ? (
          <div style={{ padding: 32, textAlign: 'center' }}>
            <Spin size="small" />
          </div>
        ) : items.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={formatMessage({ id: 'componentOverview.body.EnvRef.empty' })}
          />
        ) : (
          <Table
            size="small"
            rowKey="id"
            columns={columns}
            dataSource={items}
            pagination={false}
            scroll={{ y: 320 }}
          />
        )}
      </Modal>
    );
  }
}
