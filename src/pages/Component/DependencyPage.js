/* eslint-disable camelcase */
/* eslint-disable react/no-multi-comp */
import {
  Button,
  Card,
  Empty,
  Form,
  Icon,
  Input,
  Modal,
  notification,
  Popconfirm,
  Table,
  Tag,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { CopyToClipboard } from 'react-copy-to-clipboard';
import { FormattedMessage } from 'umi';
import handleAPIError from '@/utils/error';
import { formatMessage } from '@/utils/intl';
import AddRelation from '../../components/AddRelation';
import NoPermTip from '../../components/NoPermTip';
import ScrollerX from '../../components/ScrollerX';
import {
  addInnerEnvs,
  batchAddRelationedApp,
  deleteEnvs,
  editEvns,
  editPortAlias,
  getOuterEnvs,
  getPorts,
  getRelationedApp,
  getRelatumApp,
  removeRelationedApp
} from '../../services/app';
import appPortUtil from '../../utils/appPort-util';
import globalUtil from '../../utils/global';
import styles from './NetworkPage.less';

const FormItem = Form.Item;

const MONO_FONT =
  "SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace";

const FORM_LAYOUT = {
  labelCol: { xs: { span: 24 }, sm: { span: 5 } },
  wrapperCol: { xs: { span: 24 }, sm: { span: 19 } }
};

function isSensitiveEnvName(name = '') {
  const upper = String(name || '').toUpperCase();
  return (
    upper.includes('PASS') ||
    upper.includes('SECRET') ||
    upper.includes('TOKEN')
  );
}

@Form.create()
class OutboundVarModal extends PureComponent {
  handleSubmit = e => {
    e.preventDefault();
    const { form, onSubmit } = this.props;
    form.validateFields((err, values) => {
      if (!err && onSubmit) {
        onSubmit({
          attr_name: (values.attr_name || '').trim(),
          attr_value: values.attr_value || '',
          name: (values.name || '').trim()
        });
      }
    });
  };

  render() {
    const { form, record, loading, onCancel } = this.props;
    const { getFieldDecorator } = form;
    const isEdit = Boolean(record);

    return (
      <Modal
        title={formatMessage({
          id: isEdit
            ? 'componentOverview.body.Dep.editOutboundTitle'
            : 'componentOverview.body.Dep.addOutboundTitle'
        })}
        width={520}
        centered
        visible
        maskClosable={false}
        onCancel={onCancel}
        footer={[
          <Button key="cancel" onClick={onCancel} disabled={loading}>
            <FormattedMessage id="button.cancel" />
          </Button>,
          <Button
            key="save"
            type="primary"
            loading={loading}
            onClick={this.handleSubmit}
          >
            <FormattedMessage id="button.save" />
          </Button>
        ]}
      >
        <Form onSubmit={this.handleSubmit}>
          <FormItem
            {...FORM_LAYOUT}
            label={formatMessage({
              id: 'componentOverview.body.tab.env.table.column.attr_name'
            })}
          >
            {getFieldDecorator('attr_name', {
              initialValue: record ? record.attr_name : '',
              rules: [
                {
                  required: true,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_name.required'
                  })
                },
                {
                  max: 1024,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_name.max'
                  })
                },
                {
                  pattern: /^[-._a-zA-Z][-._a-zA-Z0-9]*$/,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_name.pattern'
                  })
                }
              ]
            })(
              <Input
                style={{ fontFamily: MONO_FONT }}
                placeholder={formatMessage({
                  id: 'componentOverview.body.tab.env.table.attr_name.placeholders'
                })}
              />
            )}
          </FormItem>

          <FormItem
            {...FORM_LAYOUT}
            label={formatMessage({
              id: 'componentOverview.body.tab.env.table.column.attr_value'
            })}
          >
            {getFieldDecorator('attr_value', {
              initialValue: record ? record.attr_value : '',
              rules: [
                {
                  max: 65535,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_value.max'
                  })
                }
              ]
            })(
              <Input.TextArea
                autoSize={{ minRows: 1, maxRows: 4 }}
                style={{ fontFamily: MONO_FONT }}
                placeholder={formatMessage({
                  id: 'componentOverview.body.tab.env.table.attr_value.placeholders'
                })}
              />
            )}
          </FormItem>

          <FormItem
            {...FORM_LAYOUT}
            style={{ marginBottom: 0 }}
            label={formatMessage({
              id: 'componentOverview.body.tab.env.table.column.name'
            })}
          >
            {getFieldDecorator('name', {
              initialValue: record ? record.name : '',
              rules: [
                {
                  max: 1024,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_path.max'
                  })
                }
              ]
            })(
              <Input
                placeholder={formatMessage({
                  id: 'componentOverview.body.tab.env.table.attr_path.placeholders'
                })}
              />
            )}
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

@Form.create()
class EditPortPrefixModal extends PureComponent {
  handleSubmit = e => {
    e.preventDefault();
    const { form, onSubmit } = this.props;
    form.validateFields((err, values) => {
      if (!err && onSubmit) {
        onSubmit((values.port_alias || '').trim().toUpperCase());
      }
    });
  };

  render() {
    const { form, portInfo = {}, loading, onCancel } = this.props;
    const { getFieldDecorator, getFieldValue } = form;
    const rawPrefix =
      getFieldValue('port_alias') !== undefined
        ? getFieldValue('port_alias')
        : portInfo.port_alias || '';
    const previewPrefix = (rawPrefix || 'PREFIX').trim().toUpperCase();

    return (
      <Modal
        title={formatMessage(
          { id: 'componentOverview.body.EnvUnified.editPrefixTitle' },
          { port: portInfo.container_port }
        )}
        width={480}
        centered
        visible
        maskClosable={false}
        confirmLoading={loading}
        onOk={this.handleSubmit}
        onCancel={onCancel}
      >
        <Form onSubmit={this.handleSubmit}>
          <FormItem
            {...FORM_LAYOUT}
            label={formatMessage({
              id: 'componentOverview.body.EnvUnified.prefixLabel'
            })}
          >
            {getFieldDecorator('port_alias', {
              initialValue: portInfo.port_alias || '',
              rules: [
                {
                  required: true,
                  message: formatMessage({
                    id: 'componentOverview.body.EnvUnified.prefixRequired'
                  })
                },
                {
                  pattern: /^[A-Za-z][A-Za-z0-9_]*$/,
                  message: formatMessage({
                    id: 'componentOverview.body.EnvUnified.prefixPattern'
                  })
                }
              ]
            })(
              <Input
                style={{ fontFamily: MONO_FONT }}
                placeholder={formatMessage({
                  id: 'componentOverview.body.EnvUnified.prefixPlaceholder'
                })}
              />
            )}
          </FormItem>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              padding: '10px 14px',
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12
            }}
          >
            <span style={{ color: '#64748b' }}>
              {formatMessage({
                id: 'componentOverview.body.EnvUnified.prefixPreview'
              })}
            </span>
            <span
              style={{
                fontFamily: MONO_FONT,
                color: '#0f172a',
                fontWeight: 500
              }}
            >
              {previewPrefix}_HOST / {previewPrefix}_PORT
            </span>
          </div>
        </Form>
      </Modal>
    );
  }
}

@connect(null, null, null, { withRef: true })
export default class DependencyPage extends PureComponent {
  constructor(props) {
    super(props);
    this.unmounted = false;
    this.state = {
      upstreamList: [],
      upstreamLoading: false,
      upstreamAddressesMap: {},
      upstreamEnvsMap: {},
      expandedUpstreamKeys: [],
      downstreamList: [],
      showAddUpstream: false,
      outboundLoading: true,
      outboundVars: [],
      revealedKeys: {},
      showOutboundModal: false,
      editingOutbound: null,
      outboundSubmitting: false,
      showBatchModal: false,
      batchContent: '',
      batchSaving: false,
      editingPortPrefix: null,
      portPrefixSaving: false
    };
  }

  componentDidMount() {
    this.loadAll();
  }

  componentDidUpdate(prevProps) {
    if (prevProps.appAlias !== this.props.appAlias && this.props.appAlias) {
      this.loadAll();
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  loadAll = () => {
    const { componentPermissions = {} } = this.props;
    if (!componentPermissions.isRely) return;
    this.loadUpstream();
    this.loadDownstream();
    this.loadOutboundVars();
  };

  // --- Upstream dependencies ---
  loadUpstream = () => {
    const { appAlias } = this.props;
    if (!appAlias) return;
    this.setState({ upstreamLoading: true });
    getRelationedApp({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      page: 1,
      pageSize: 50
    })
      .then(res => {
        if (this.unmounted) return;
        const list = (res && res.list) || [];
        this.setState({ upstreamList: list, upstreamLoading: false });
        list.forEach(item => {
          if (item && item.service_alias) {
            this.loadUpstreamDetails(item.service_alias);
          }
        });
      })
      .catch(err => {
        if (!this.unmounted) {
          this.setState({ upstreamLoading: false });
          handleAPIError(err);
        }
      });
  };

  loadUpstreamDetails = serviceAlias => {
    const teamName = globalUtil.getCurrTeamName();
    Promise.all([
      getPorts({ team_name: teamName, app_alias: serviceAlias }).catch(() => ({
        list: []
      })),
      getOuterEnvs({
        team_name: teamName,
        app_alias: serviceAlias,
        page: 1,
        page_size: 100
      }).catch(() => ({ list: [] }))
    ]).then(([portsRes, envsRes]) => {
      if (this.unmounted) return;
      const innerAddresses = ((portsRes && portsRes.list) || [])
        .filter(p => appPortUtil.isOpenInner(p))
        .map(p =>
          p.k8s_service_name
            ? `${p.k8s_service_name}:${p.container_port}`
            : appPortUtil.getInnerUrl(p)
        )
        .filter(Boolean);
      const outerEnvs = (envsRes && envsRes.list) || [];
      this.setState(prev => ({
        upstreamAddressesMap: {
          ...prev.upstreamAddressesMap,
          [serviceAlias]: innerAddresses
        },
        upstreamEnvsMap: {
          ...prev.upstreamEnvsMap,
          [serviceAlias]: outerEnvs
        }
      }));
    });
  };

  loadDownstream = () => {
    const { appAlias } = this.props;
    if (!appAlias) return;
    getRelatumApp({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      page: 1,
      pageSize: 50
    })
      .then(res => {
        if (this.unmounted || !res) return;
        this.setState({ downstreamList: res.list || [] });
      })
      .catch(() => {});
  };

  handleAddUpstream = ids => {
    const {
      dispatch,
      appAlias,
      isShowUpdate,
      handleOperation,
      method
    } = this.props;
    batchAddRelationedApp({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      dep_service_ids: ids
    })
      .then(data => {
        if (data) {
          const timestamp = Date.now();
          const url = `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${appAlias}&tab=relation&refresh=${timestamp}`;
          this.setState({ showAddUpstream: false });
          if (isShowUpdate && handleOperation) {
            const operation =
              method === 'vm' ? 'putReStart' : 'putUpdateRolling';
            handleOperation(operation, () => {
              dispatch(routerRedux.push(url));
            });
          } else {
            this.loadUpstream();
            dispatch(routerRedux.push(url));
          }
        }
      })
      .catch(err => handleAPIError(err));
  };

  handleRemoveUpstream = app => {
    const {
      dispatch,
      appAlias,
      isShowUpdate,
      handleOperation,
      method
    } = this.props;
    removeRelationedApp({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      dep_service_id: app.service_id
    })
      .then(data => {
        if (data) {
          const timestamp = Date.now();
          const url = `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${appAlias}&tab=relation&refresh=${timestamp}`;
          if (isShowUpdate && handleOperation) {
            const operation =
              method === 'vm' ? 'putReStart' : 'putUpdateRolling';
            handleOperation(operation, () => {
              dispatch(routerRedux.push(url));
            });
          } else {
            this.loadUpstream();
            dispatch(routerRedux.push(url));
          }
        }
      })
      .catch(err => handleAPIError(err));
  };

  toggleExpandUpstream = serviceId => {
    this.setState(prev => {
      const exists = prev.expandedUpstreamKeys.includes(serviceId);
      return {
        expandedUpstreamKeys: exists
          ? prev.expandedUpstreamKeys.filter(k => k !== serviceId)
          : [...prev.expandedUpstreamKeys, serviceId]
      };
    });
  };

  // --- Outbound connection variables ---
  loadOutboundVars = () => {
    const { appAlias } = this.props;
    if (!appAlias) return;
    this.setState({ outboundLoading: true });
    getOuterEnvs({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      page: 1,
      page_size: 1000,
      env_name: ''
    })
      .then(res => {
        if (this.unmounted) return;
        const list = ((res && res.list) || []).slice().sort((a, b) => {
          const pa = Number(a.container_port || 0);
          const pb = Number(b.container_port || 0);
          // Port auto-generated vars grouped cleanly first, then custom vars alphabetically
          if (pa > 0 && pb === 0) return -1;
          if (pa === 0 && pb > 0) return 1;
          if (pa !== pb) return pa - pb;
          return String(a.attr_name || '').localeCompare(
            String(b.attr_name || '')
          );
        });
        this.setState({ outboundVars: list, outboundLoading: false });
      })
      .catch(() => {
        if (!this.unmounted) this.setState({ outboundLoading: false });
      });
  };

  handleSubmitOutbound = values => {
    const { appAlias } = this.props;
    const { editingOutbound } = this.state;
    const teamName = globalUtil.getCurrTeamName();
    this.setState({ outboundSubmitting: true });

    const req = editingOutbound
      ? editEvns({
          team_name: teamName,
          app_alias: appAlias,
          ID: editingOutbound.ID,
          attr_name: values.attr_name,
          attr_value: values.attr_value,
          name: values.name
        })
      : addInnerEnvs({
          team_name: teamName,
          app_alias: appAlias,
          attr_name: values.attr_name,
          attr_value: values.attr_value,
          name: values.name,
          scope: 'outer'
        });

    req
      .then(res => {
        if (this.unmounted) return;
        if (!res || res.status_code !== 200) {
          this.setState({ outboundSubmitting: false });
          return;
        }
        notification.success({
          message: formatMessage({
            id: editingOutbound
              ? 'notification.success.edit'
              : 'notification.success.add'
          })
        });
        this.setState({
          showOutboundModal: false,
          editingOutbound: null,
          outboundSubmitting: false
        });
        this.loadOutboundVars();
      })
      .catch(err => {
        if (!this.unmounted) this.setState({ outboundSubmitting: false });
        handleAPIError(err);
      });
  };

  handleDeleteOutbound = row => {
    const { appAlias } = this.props;
    deleteEnvs({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      ID: row.ID
    })
      .then(res => {
        if (this.unmounted) return;
        if (res && res.status_code === 200) {
          notification.success({
            message: formatMessage({ id: 'notification.success.delete' })
          });
          this.loadOutboundVars();
        }
      })
      .catch(err => handleAPIError(err));
  };

  openBatchEdit = () => {
    const { outboundVars } = this.state;
    const editableVars = outboundVars.filter(
      v => Number(v.container_port || 0) === 0
    );
    const content = editableVars
      .map(env => {
        const comment = env.name ? ` # ${env.name}` : '';
        return `${env.attr_name || ''}=${env.attr_value || ''}${comment}`;
      })
      .join('\n');
    this.setState({ showBatchModal: true, batchContent: content });
  };

  parseDotenv = content => {
    if (!content || !content.trim()) return [];
    return content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#'))
      .map(line => {
        const commentIndex = line.indexOf(' #');
        let envLine = line;
        let comment = '';
        if (commentIndex !== -1) {
          envLine = line.substring(0, commentIndex);
          comment = line.substring(commentIndex + 2).trim();
        }
        const eqIdx = envLine.indexOf('=');
        if (eqIdx === -1) return null;
        const attr_name = envLine.substring(0, eqIdx).trim();
        const attr_value = envLine.substring(eqIdx + 1).trim();
        if (!attr_name) return null;
        return { attr_name, attr_value, name: comment };
      })
      .filter(Boolean);
  };

  handleSaveBatch = async () => {
    const { appAlias } = this.props;
    const { batchContent, outboundVars } = this.state;
    const teamName = globalUtil.getCurrTeamName();
    const editableVars = outboundVars.filter(
      v => Number(v.container_port || 0) === 0
    );
    const parsed = this.parseDotenv(batchContent);

    const origMap = new Map();
    editableVars.forEach(v => origMap.set(v.attr_name, v));
    const newMap = new Map();
    parsed.forEach(v => newMap.set(v.attr_name, v));

    const toAdd = [];
    const toUpdate = [];
    const toDelete = [];

    parsed.forEach(item => {
      const orig = origMap.get(item.attr_name);
      if (!orig) {
        toAdd.push(item);
      } else if (
        (orig.attr_value || '') !== (item.attr_value || '') ||
        (orig.name || '') !== (item.name || '')
      ) {
        toUpdate.push({ ...item, ID: orig.ID });
      }
    });
    editableVars.forEach(orig => {
      if (!newMap.has(orig.attr_name)) {
        toDelete.push(orig);
      }
    });

    if (!toAdd.length && !toUpdate.length && !toDelete.length) {
      notification.info({
        message: formatMessage({ id: 'notification.success.save' })
      });
      this.setState({ showBatchModal: false });
      return;
    }

    this.setState({ batchSaving: true });
    try {
      const results = await Promise.all([
        ...toDelete.map(env =>
          deleteEnvs({ team_name: teamName, app_alias: appAlias, ID: env.ID })
        ),
        ...toUpdate.map(env =>
          editEvns({
            team_name: teamName,
            app_alias: appAlias,
            ID: env.ID,
            attr_value: env.attr_value,
            name: env.name
          })
        ),
        ...toAdd.map(env =>
          addInnerEnvs({
            team_name: teamName,
            app_alias: appAlias,
            attr_name: env.attr_name,
            attr_value: env.attr_value,
            name: env.name,
            scope: 'outer'
          })
        )
      ]);
      if (this.unmounted) return;
      const allOk = results.every(r => r && r.status_code === 200);
      this.setState({ showBatchModal: !allOk, batchSaving: false });
      if (allOk) {
        notification.success({
          message: formatMessage({ id: 'notification.success.save' })
        });
      }
      this.loadOutboundVars();
    } catch (err) {
      if (!this.unmounted) this.setState({ batchSaving: false });
      handleAPIError(err);
    }
  };

  openEditPortPrefix = containerPort => {
    const { appAlias } = this.props;
    getPorts({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias
    })
      .then(res => {
        if (this.unmounted) return;
        const portObj = ((res && res.list) || []).find(
          p => Number(p.container_port) === Number(containerPort)
        );
        if (portObj) {
          this.setState({ editingPortPrefix: portObj });
        }
      })
      .catch(err => handleAPIError(err));
  };

  handleSavePortPrefix = newAlias => {
    const { appAlias, onshowRestartTips } = this.props;
    const { editingPortPrefix } = this.state;
    if (!editingPortPrefix) return;
    this.setState({ portPrefixSaving: true });
    editPortAlias({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: appAlias,
      port: editingPortPrefix.container_port,
      port_alias: newAlias,
      k8s_service_name: editingPortPrefix.k8s_service_name
    })
      .then(res => {
        if (this.unmounted) return;
        if (!res || res.status_code !== 200) {
          this.setState({ portPrefixSaving: false });
          return;
        }
        notification.success({
          message: formatMessage({ id: 'notification.success.edit' })
        });
        this.setState({ editingPortPrefix: null, portPrefixSaving: false });
        if (onshowRestartTips) onshowRestartTips(true);
        this.loadOutboundVars();
      })
      .catch(err => {
        if (!this.unmounted) this.setState({ portPrefixSaving: false });
        handleAPIError(err);
      });
  };

  toggleReveal = keyId => {
    this.setState(prev => ({
      revealedKeys: { ...prev.revealedKeys, [keyId]: !prev.revealedKeys[keyId] }
    }));
  };

  handleCopySuccess = () => {
    notification.success({
      message: formatMessage({ id: 'notification.success.copy' })
    });
  };

  render() {
    const {
      componentPermissions = {},
      appDetail,
      appAlias,
      method
    } = this.props;
    const {
      upstreamList,
      upstreamLoading,
      upstreamAddressesMap,
      upstreamEnvsMap,
      expandedUpstreamKeys,
      downstreamList,
      showAddUpstream,
      outboundLoading,
      outboundVars,
      revealedKeys,
      showOutboundModal,
      editingOutbound,
      outboundSubmitting,
      showBatchModal,
      batchContent,
      batchSaving,
      editingPortPrefix,
      portPrefixSaving
    } = this.state;

    if (!componentPermissions.isRely) {
      return <NoPermTip />;
    }

    const extendMethod = method || appDetail?.service?.extend_method;
    const isKubeBlocks = extendMethod === 'kubeblocks_component';
    const canDependUpstream = extendMethod !== 'vm' && !isKubeBlocks;
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();

    const upstreamColumns = [
      {
        title: formatMessage({ id: 'componentOverview.body.Relation.table.name' }),
        dataIndex: 'service_cname',
        width: '22%',
        render: (val, row) => (
          <Link
            to={`/team/${teamName}/region/${regionName}/apps/${row.group_id}/overview?type=components&componentID=${row.service_alias}&tab=overview`}
            style={{ fontWeight: 500 }}
          >
            {val}
          </Link>
        )
      },
      {
        title: formatMessage({ id: 'componentOverview.body.Relation.table.group' }),
        dataIndex: 'group_name',
        width: '16%',
        render: val => <Tag style={{ marginRight: 0 }}>{val || '-'}</Tag>
      },
      {
        title: formatMessage({ id: 'componentOverview.body.Network.colInnerAddress' }),
        dataIndex: 'service_alias',
        width: '28%',
        render: alias => {
          const addrs = upstreamAddressesMap[alias];
          if (!addrs) return <span className={styles.mutedText}>...</span>;
          if (!addrs.length) return <span className={styles.mutedText}>-</span>;
          return (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {addrs.map(addr => (
                <div key={addr} className={styles.addressLine}>
                  <span>{addr}</span>
                  <CopyToClipboard text={addr} onCopy={this.handleCopySuccess}>
                    <Icon type="copy" className={styles.copyIcon} />
                  </CopyToClipboard>
                </div>
              ))}
            </div>
          );
        }
      },
      {
        title: formatMessage({ id: 'componentOverview.body.Dep.colInjected' }),
        dataIndex: 'injected',
        width: '22%',
        render: (_, row) => {
          const envs = upstreamEnvsMap[row.service_alias];
          if (!envs) return <span className={styles.mutedText}>...</span>;
          if (!envs.length) {
            return (
              <span className={styles.mutedText}>
                {formatMessage({ id: 'componentOverview.body.Dep.noInjected' })}
              </span>
            );
          }
          const expanded = expandedUpstreamKeys.includes(row.service_id);
          return (
            <a
              onClick={() => this.toggleExpandUpstream(row.service_id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12.5
              }}
            >
              <span>
                {formatMessage(
                  { id: 'componentOverview.body.Dep.injectedCount' },
                  { count: envs.length }
                )}
              </span>
              <Icon type={expanded ? 'up' : 'down'} style={{ fontSize: 10 }} />
            </a>
          );
        }
      },
      {
        title: formatMessage({ id: 'componentOverview.body.Relation.table.operation' }),
        dataIndex: 'action',
        width: '12%',
        render: (_, row) => (
          <Popconfirm
            title={formatMessage({
              id: 'componentOverview.body.Network.confirmRemoveDep'
            })}
            onConfirm={() => this.handleRemoveUpstream(row)}
            okText={formatMessage({ id: 'button.confirm' })}
            cancelText={formatMessage({ id: 'button.cancel' })}
          >
            <a style={{ color: '#ef4444' }}>
              {formatMessage({ id: 'componentOverview.body.Network.remove' })}
            </a>
          </Popconfirm>
        )
      }
    ];

    const outboundColumns = [
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.attr_name'
        }),
        dataIndex: 'attr_name',
        width: '26%',
        render: v => (
          <span
            style={{
              fontFamily: MONO_FONT,
              fontSize: 12.5,
              fontWeight: 500,
              color: '#0f172a',
              wordBreak: 'break-all'
            }}
          >
            {v}
          </span>
        )
      },
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.attr_value'
        }),
        dataIndex: 'attr_value',
        width: '34%',
        render: (v, row) => {
          const sensitive = isSensitiveEnvName(row.attr_name);
          const revealed = Boolean(revealedKeys[`out-${row.ID}`]);
          const displayVal = sensitive && !revealed ? '••••••••' : v;
          return (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8
              }}
            >
              <span
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 12.5,
                  color: '#334155',
                  wordBreak: 'break-all'
                }}
              >
                {displayVal !== '' && displayVal !== undefined ? displayVal : '—'}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  flexShrink: 0
                }}
              >
                {sensitive && (
                  <Icon
                    type={revealed ? 'eye-invisible' : 'eye'}
                    style={{ color: '#94a3b8', cursor: 'pointer', fontSize: 13 }}
                    onClick={() => this.toggleReveal(`out-${row.ID}`)}
                  />
                )}
                <CopyToClipboard text={v || ''} onCopy={this.handleCopySuccess}>
                  <Icon
                    type="copy"
                    style={{ color: '#94a3b8', cursor: 'pointer', fontSize: 12 }}
                  />
                </CopyToClipboard>
              </span>
            </div>
          );
        }
      },
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.name'
        }),
        dataIndex: 'name',
        width: '22%',
        render: (v, row) => {
          const portNum = Number(row.container_port || 0);
          if (portNum > 0) {
            return (
              <Tag color="blue" style={{ marginRight: 0, fontFamily: MONO_FONT }}>
                {formatMessage(
                  { id: 'componentOverview.body.Dep.portTag' },
                  { port: portNum }
                )}
              </Tag>
            );
          }
          return (
            <span style={{ color: v ? '#475569' : '#cbd5e1', fontSize: 12.5 }}>
              {v || '—'}
            </span>
          );
        }
      },
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.action'
        }),
        dataIndex: 'action',
        width: '18%',
        render: (_, row) => {
          const portNum = Number(row.container_port || 0);
          if (portNum > 0) {
            return (
              <a onClick={() => this.openEditPortPrefix(portNum)}>
                {formatMessage({
                  id: 'componentOverview.body.EnvUnified.editPrefix'
                })}
              </a>
            );
          }
          return (
            <Fragment>
              <a
                onClick={() =>
                  this.setState({ showOutboundModal: true, editingOutbound: row })
                }
                style={{ marginRight: 12 }}
              >
                <FormattedMessage id="componentOverview.body.tab.env.table.column.edit" />
              </a>
              <Popconfirm
                title={formatMessage(
                  { id: 'componentOverview.body.EnvUnified.deleteConfirm' },
                  { name: row.attr_name }
                )}
                onConfirm={() => this.handleDeleteOutbound(row)}
                okText={formatMessage({ id: 'button.confirm' })}
                cancelText={formatMessage({ id: 'button.cancel' })}
              >
                <a style={{ color: '#ef4444' }}>
                  <FormattedMessage id="componentOverview.body.tab.env.table.column.delete" />
                </a>
              </Popconfirm>
            </Fragment>
          );
        }
      }
    ];

    return (
      <Fragment>
        {canDependUpstream && (
          <Card
            style={{ borderRadius: 5, marginBottom: 20 }}
            loading={upstreamLoading}
            title={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span>
                  {formatMessage({ id: 'componentOverview.body.Dep.upstreamTitle' })}
                </span>
                <Tooltip
                  title={formatMessage({
                    id: 'componentOverview.body.Dep.upstreamTooltip'
                  })}
                >
                  <Icon
                    type="question-circle"
                    style={{ color: '#8c8c8c', fontSize: 13 }}
                  />
                </Tooltip>
              </span>
            }
            extra={
              <Button
                onClick={() => this.setState({ showAddUpstream: true })}
              >
                <Icon type="plus" />
                {formatMessage({ id: 'componentOverview.body.Network.addDep' })}
              </Button>
            }
          >
            {upstreamList.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={formatMessage({
                  id: 'componentOverview.body.Network.emptyUpstream'
                })}
                style={{ margin: '20px 0' }}
              />
            ) : (
              <ScrollerX sm={650}>
                <Table
                  rowKey="service_id"
                  columns={upstreamColumns}
                  dataSource={upstreamList}
                  expandedRowKeys={expandedUpstreamKeys}
                  expandIconAsCell={false}
                  expandIcon={() => null}
                  expandIconColumnIndex={-1}
                  expandedRowRender={row => {
                    const envs = upstreamEnvsMap[row.service_alias] || [];
                    return (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          padding: '4px 8px'
                        }}
                      >
                        {envs.map((env, idx) => {
                          const keyId = `up-${row.service_alias}-${env.attr_name}-${idx}`;
                          const sensitive = isSensitiveEnvName(env.attr_name);
                          const revealed = Boolean(revealedKeys[keyId]);
                          const displayVal =
                            sensitive && !revealed ? '••••••••' : env.attr_value;
                          return (
                            <div
                              key={keyId}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 12,
                                fontSize: 12,
                                fontFamily: MONO_FONT
                              }}
                            >
                              <div style={{ wordBreak: 'break-all' }}>
                                <span
                                  style={{ color: '#0369a1', fontWeight: 500 }}
                                >
                                  {env.attr_name}
                                </span>
                                <span style={{ color: '#94a3b8', margin: '0 6px' }}>
                                  =
                                </span>
                                <span style={{ color: '#334155' }}>
                                  {displayVal}
                                </span>
                              </div>
                              <div
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 10,
                                  flexShrink: 0
                                }}
                              >
                                {sensitive && (
                                  <Icon
                                    type={revealed ? 'eye-invisible' : 'eye'}
                                    style={{
                                      color: '#64748b',
                                      cursor: 'pointer'
                                    }}
                                    onClick={() => this.toggleReveal(keyId)}
                                  />
                                )}
                                <CopyToClipboard
                                  text={`${env.attr_name}=${env.attr_value || ''}`}
                                  onCopy={this.handleCopySuccess}
                                >
                                  <Icon
                                    type="copy"
                                    style={{
                                      color: '#64748b',
                                      cursor: 'pointer'
                                    }}
                                  />
                                </CopyToClipboard>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }}
                  pagination={{
                    pageSize: 5,
                    hideOnSinglePage: upstreamList.length <= 5
                  }}
                />
              </ScrollerX>
            )}

            {downstreamList.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: '1px solid #f0f0f0',
                  fontSize: 12.5
                }}
              >
                <span style={{ color: '#64748b', flexShrink: 0 }}>
                  {formatMessage({
                    id: 'componentOverview.body.Network.usedByLabel'
                  })}
                </span>
                {downstreamList.map(item => (
                  <Link
                    key={item.service_id}
                    to={`/team/${teamName}/region/${regionName}/apps/${item.group_id}/overview?type=components&componentID=${item.service_alias}&tab=overview`}
                  >
                    <Tag style={{ cursor: 'pointer', marginRight: 0 }}>
                      {item.service_cname}
                    </Tag>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        )}

        <Card
          style={{ borderRadius: 5 }}
          loading={outboundLoading}
          title={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>
                {formatMessage({ id: 'componentOverview.body.Dep.outboundTitle' })}
              </span>
              <Tooltip
                title={formatMessage({
                  id: 'componentOverview.body.Dep.outboundTooltip'
                })}
              >
                <Icon
                  type="question-circle"
                  style={{ color: '#8c8c8c', fontSize: 13 }}
                />
              </Tooltip>
            </span>
          }
          extra={
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Button onClick={this.openBatchEdit}>
                <Icon type="edit" />
                <FormattedMessage id="componentOverview.body.tab.env.table.column.batchEdit" />
              </Button>
              <Button
                onClick={() =>
                  this.setState({ showOutboundModal: true, editingOutbound: null })
                }
              >
                <Icon type="plus" />
                <FormattedMessage id="componentOverview.body.tab.env.table.column.add" />
              </Button>
            </div>
          }
        >
          {outboundVars.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={formatMessage({
                id: 'componentOverview.body.Dep.outboundEmpty'
              })}
              style={{ margin: '20px 0' }}
            />
          ) : (
            <ScrollerX sm={600}>
              <Table
                rowKey="ID"
                columns={outboundColumns}
                dataSource={outboundVars}
                pagination={{
                  pageSize: 10,
                  hideOnSinglePage: outboundVars.length <= 10
                }}
              />
            </ScrollerX>
          )}
        </Card>

        {showAddUpstream && (
          <AddRelation
            appAlias={appAlias}
            onCancel={() => this.setState({ showAddUpstream: false })}
            onSubmit={this.handleAddUpstream}
          />
        )}

        {showOutboundModal && (
          <OutboundVarModal
            record={editingOutbound}
            loading={outboundSubmitting}
            onSubmit={this.handleSubmitOutbound}
            onCancel={() =>
              this.setState({ showOutboundModal: false, editingOutbound: null })
            }
          />
        )}

        {showBatchModal && (
          <Modal
            title={
              <FormattedMessage id="componentOverview.body.tab.env.table.column.batchEditModal.title" />
            }
            visible
            centered
            width={760}
            onCancel={() => this.setState({ showBatchModal: false })}
            footer={[
              <Button
                key="cancel"
                disabled={batchSaving}
                onClick={() => this.setState({ showBatchModal: false })}
              >
                <FormattedMessage id="button.cancel" />
              </Button>,
              <Button
                key="save"
                type="primary"
                loading={batchSaving}
                onClick={this.handleSaveBatch}
              >
                <FormattedMessage id="button.save" />
              </Button>
            ]}
          >
            <Input.TextArea
              value={batchContent}
              onChange={e => this.setState({ batchContent: e.target.value })}
              rows={14}
              placeholder="KEY=value # comment"
              style={{ fontFamily: MONO_FONT, fontSize: 13 }}
            />
          </Modal>
        )}

        {editingPortPrefix && (
          <EditPortPrefixModal
            portInfo={editingPortPrefix}
            loading={portPrefixSaving}
            onSubmit={this.handleSavePortPrefix}
            onCancel={() => this.setState({ editingPortPrefix: null })}
          />
        )}
      </Fragment>
    );
  }
}
