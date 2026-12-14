/* eslint-disable camelcase */
/* eslint-disable react/no-multi-comp */
import {
  Button,
  Empty,
  Form,
  Icon,
  Input,
  Modal,
  notification,
  Popconfirm,
  Spin,
  Tag,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { CopyToClipboard } from 'react-copy-to-clipboard';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import AddRelation from '../../components/AddRelation';
import EnvironmentVariable from '../../components/EnvironmentVariable';
import NoPermTip from '../../components/NoPermTip';
import {
  batchAddRelationedApp,
  getOuterEnvs,
  getRelationedApp,
  getRelatumApp,
  removeRelationedApp
} from '../../services/app';
import appPortUtil from '../../utils/appPort-util';
import handleAPIError from '../../utils/error';
import globalUtil from '../../utils/global';
import styles from './relation.less';

const FormItem = Form.Item;

@Form.create()
class EditPortPrefixModal extends PureComponent {
  handleSubmit = e => {
    e.preventDefault();
    const { form, onOk, port = {} } = this.props;
    form.validateFields({ force: true }, (err, values) => {
      if (!err && onOk) {
        onOk({
          k8s_service_name: port.k8s_service_name,
          alias: values.alias
        });
      }
    });
  };

  render() {
    const { form, port = {}, onCancel } = this.props;
    const { getFieldDecorator, getFieldValue } = form;
    const prefix =
      getFieldValue('alias') !== undefined ? getFieldValue('alias') : port.port_alias || '';
    const hostVal = port.k8s_service_name || '<service>';
    const containerPort = port.container_port || '';

    return (
      <Modal
        title={formatMessage(
          { id: 'componentOverview.body.Relation.editPrefixTitle' },
          { port: containerPort }
        )}
        width={520}
        centered
        visible
        maskClosable={false}
        onOk={this.handleSubmit}
        onCancel={onCancel}
      >
        <Form onSubmit={this.handleSubmit}>
          <FormItem
            label={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span>{formatMessage({ id: 'componentOverview.body.Port.envPrefixLabel' })}</span>
                <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.envPrefixHint' })}>
                  <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                </Tooltip>
              </span>
            }
          >
            {getFieldDecorator('alias', {
              initialValue: port.port_alias || '',
              rules: [
                {
                  required: true,
                  message: formatMessage({ id: 'componentOverview.body.EditAlias.label_alias.message' })
                },
                {
                  pattern: /^[A-Z][A-Z0-9_]*$/,
                  message: formatMessage({ id: 'applicationMarket.HelmForm.invalid_format' })
                }
              ]
            })(<Input placeholder="MYSQL" />)}
          </FormItem>

          <div className={styles.previewBox}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6 }}>
              {formatMessage({ id: 'componentOverview.body.Port.previewTitle' })}
            </div>
            <div className={styles.previewRow}>
              <span className={styles.envKey}>{prefix || 'PREFIX'}_HOST</span>
              <span className={styles.envVal}>{hostVal}</span>
            </div>
            <div className={styles.previewRow}>
              <span className={styles.envKey}>{prefix || 'PREFIX'}_PORT</span>
              <span className={styles.envVal}>{containerPort}</span>
            </div>
          </div>
        </Form>
      </Modal>
    );
  }
}

@connect(
  ({ appControl }) => ({
    ports: appControl.ports || []
  }),
  null,
  null,
  { withRef: true }
)
export default class RelationPage extends PureComponent {
  constructor(props) {
    super(props);
    this.unmounted = false;
    this.state = {
      showAddUpstream: false,
      showAddDownstream: false,
      upstreamList: [],
      upstreamLoading: false,
      upstreamEnvsMap: {},
      downstreamList: [],
      selfServiceId: '',
      revealedKeys: {},
      editingPrefixPort: null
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

  canView() {
    const {
      componentPermissions: { isRely } = {}
    } = this.props;
    return isRely;
  }

  loadAll = () => {
    this.loadUpstream();
    this.loadDownstream();
    this.fetchSelfPorts();
  };

  fetchSelfPorts = () => {
    const { dispatch, appAlias } = this.props;
    if (!appAlias) return;
    dispatch({
      type: 'appControl/fetchPorts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias
      },
      handleError: () => {}
    });
  };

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
        this.setState({
          upstreamList: list,
          upstreamLoading: false
        });
        list.forEach(item => {
          if (item && item.service_alias) {
            this.loadUpstreamEnvs(item.service_alias);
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

  loadUpstreamEnvs = serviceAlias => {
    getOuterEnvs({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: serviceAlias,
      page: 1,
      page_size: 50
    })
      .then(res => {
        if (this.unmounted) return;
        this.setState(prev => ({
          upstreamEnvsMap: {
            ...prev.upstreamEnvsMap,
            [serviceAlias]: (res && res.list) || []
          }
        }));
      })
      .catch(() => {
        if (!this.unmounted) {
          this.setState(prev => ({
            upstreamEnvsMap: {
              ...prev.upstreamEnvsMap,
              [serviceAlias]: []
            }
          }));
        }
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
        this.setState({
          downstreamList: res.list || [],
          selfServiceId: (res.bean && res.bean.service_id) || ''
        });
      })
      .catch(err => {
        if (!this.unmounted) handleAPIError(err);
      });
  };

  handleAddUpstream = ids => {
    const { dispatch, appAlias, isShowUpdate, handleOperation, method } = this.props;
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
            const operation = method === 'vm' ? 'putReStart' : 'putUpdateRolling';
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
    const { dispatch, appAlias, isShowUpdate, handleOperation, method } = this.props;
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
            const operation = method === 'vm' ? 'putReStart' : 'putUpdateRolling';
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

  handleAddDownstream = ids => {
    const { dispatch, appAlias } = this.props;
    dispatch({
      type: 'appControl/addReverseDependency',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        be_dep_service_ids: ids.join(',')
      },
      callback: data => {
        if (data) {
          notification.info({ message: formatMessage({ id: 'notification.hint.toUpdata' }) });
          this.setState({ showAddDownstream: false });
          this.loadDownstream();
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleRemoveDownstream = downstreamApp => {
    const { selfServiceId } = this.state;
    if (!selfServiceId) return;
    removeRelationedApp({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: downstreamApp.service_alias,
      dep_service_id: selfServiceId
    })
      .then(data => {
        if (data) {
          this.loadDownstream();
        }
      })
      .catch(err => handleAPIError(err));
  };

  handleSavePortPrefix = values => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { editingPrefixPort } = this.state;
    if (!editingPrefixPort) return;
    dispatch({
      type: 'appControl/editPortAlias',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        k8s_service_name: values.k8s_service_name,
        port: editingPrefixPort.container_port,
        port_alias: values.alias
      },
      callback: () => {
        this.setState({ editingPrefixPort: null });
        this.fetchSelfPorts();
        notification.success({
          message: formatMessage({ id: 'notification.success.operationToUpdate' })
        });
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  isSensitiveEnv = name => {
    const upper = String(name || '').toUpperCase();
    return upper.includes('PASS') || upper.includes('SECRET') || upper.includes('TOKEN');
  };

  toggleReveal = key => {
    this.setState(prev => ({
      revealedKeys: {
        ...prev.revealedKeys,
        [key]: !prev.revealedKeys[key]
      }
    }));
  };

  handleCopySuccess = () => {
    notification.success({ message: formatMessage({ id: 'notification.success.copy' }) });
  };

  render() {
    if (!this.canView()) return <NoPermTip />;

    const { appAlias, method, ports = [] } = this.props;
    const {
      showAddUpstream,
      showAddDownstream,
      upstreamList,
      upstreamLoading,
      upstreamEnvsMap,
      downstreamList,
      revealedKeys,
      editingPrefixPort
    } = this.state;

    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const canDependUpstream = method !== 'vm' && method !== 'kubeblocks_component';
    const openInnerPorts = (ports || []).filter(p => appPortUtil.isOpenInner(p) && p.port_alias);

    return (
      <Fragment>
        <div className={styles.relationRoot}>
          {canDependUpstream && (
            <section className={styles.sectionGroup}>
              <div className={styles.groupHeader}>
                <div className={styles.groupTitleWrap}>
                  <span className={styles.groupAccent} />
                  <h3 className={styles.groupTitle}>
                    {formatMessage({ id: 'componentOverview.body.Relation.upstreamTitle' })}
                  </h3>
                  <Tooltip title={formatMessage({ id: 'componentOverview.body.Relation.upstreamDesc' })}>
                    <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                  </Tooltip>
                </div>
                <Button
                  size="small"
                  data-testid="rbd-dep-add-btn"
                  onClick={() => this.setState({ showAddUpstream: true })}
                >
                  <Icon type="plus" />
                  <FormattedMessage id="componentOverview.body.Relation.EnvironmentVariable.add" />
                </Button>
              </div>

              <div className={styles.sectionCard}>
                {upstreamLoading ? (
                  <div style={{ padding: 28, textAlign: 'center' }}>
                    <Spin size="small" />
                  </div>
                ) : upstreamList.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    style={{ margin: '24px 0' }}
                    description={formatMessage({ id: 'componentOverview.body.Relation.upstreamEmpty' })}
                  />
                ) : (
                  upstreamList.map(dep => {
                    const envList = upstreamEnvsMap[dep.service_alias];
                    const envsLoaded = Array.isArray(envList);
                    return (
                      <div key={dep.service_id || dep.service_alias} className={styles.upstreamItem}>
                        <div className={styles.upstreamHeader}>
                          <div className={styles.upstreamIdentity}>
                            <Link
                              className={styles.upstreamName}
                              to={`/team/${teamName}/region/${regionName}/apps/${dep.group_id}/overview?type=components&componentID=${dep.service_alias}&tab=overview`}
                            >
                              {dep.service_cname}
                            </Link>
                            {dep.group_name ? (
                              <Tag style={{ marginRight: 0 }}>
                                <Link
                                  to={`/team/${teamName}/region/${regionName}/apps/${dep.group_id}/overview`}
                                >
                                  {dep.group_name}
                                </Link>
                              </Tag>
                            ) : null}
                          </div>

                          <Popconfirm
                            title={formatMessage(
                              { id: 'componentOverview.body.Relation.confirmRemove' },
                              { name: dep.service_cname }
                            )}
                            onConfirm={() => this.handleRemoveUpstream(dep)}
                          >
                            <a style={{ fontSize: 12.5 }}>
                              <FormattedMessage id="componentOverview.body.Relation.table.cancel" />
                            </a>
                          </Popconfirm>
                        </div>

                        <div className={styles.injectedBox}>
                          {!envsLoaded ? (
                            <Spin size="small" />
                          ) : envList.length === 0 ? (
                            <div className={styles.mutedText}>
                              {formatMessage({ id: 'componentOverview.body.Relation.noInjectedVars' })}
                            </div>
                          ) : (
                            <div className={styles.envGrid}>
                              {envList.map((env, idx) => {
                                const uniqueKey = `${dep.service_alias}-${env.attr_name}-${idx}`;
                                const sensitive = this.isSensitiveEnv(env.attr_name);
                                const isRevealed = Boolean(revealedKeys[uniqueKey]);
                                const displayVal =
                                  sensitive && !isRevealed ? '••••••••' : env.attr_value;
                                return (
                                  <div key={uniqueKey} className={styles.envLine}>
                                    <div className={styles.envKeyVal}>
                                      <span className={styles.envKey}>{env.attr_name}</span>
                                      <span style={{ color: '#94a3b8' }}>=</span>
                                      <span className={styles.envVal}>{displayVal}</span>
                                      {env.name ? (
                                        <span className={styles.envDesc}>({env.name})</span>
                                      ) : null}
                                    </div>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                                      {sensitive && (
                                        <Icon
                                          type={isRevealed ? 'eye-invisible' : 'eye'}
                                          className={styles.copyBtn}
                                          onClick={() => this.toggleReveal(uniqueKey)}
                                        />
                                      )}
                                      <CopyToClipboard
                                        text={`${env.attr_name}=${env.attr_value || ''}`}
                                        onCopy={this.handleCopySuccess}
                                      >
                                        <Tooltip title={formatMessage({ id: 'componentOverview.body.Ports.copy' })}>
                                          <Icon type="copy" className={styles.copyBtn} />
                                        </Tooltip>
                                      </CopyToClipboard>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          <section className={styles.sectionGroup}>
            <div className={styles.groupHeader}>
              <div className={styles.groupTitleWrap}>
                <span className={styles.groupAccent} />
                <h3 className={styles.groupTitle}>
                  {formatMessage({ id: 'componentOverview.body.Relation.downstreamGroupTitle' })}
                </h3>
                <Tooltip title={formatMessage({ id: 'componentOverview.body.Relation.downstreamGroupDesc' })}>
                  <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                </Tooltip>
              </div>
            </div>

            <div className={styles.sectionCard}>
              <div className={styles.blockRow}>
                <div className={styles.blockRowHeader}>
                  <div className={styles.blockLabel} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>{formatMessage({ id: 'componentOverview.body.Relation.consumersLabel' })}</span>
                    <Tooltip title={formatMessage({ id: 'componentOverview.body.Relation.consumersHint' })}>
                      <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                    </Tooltip>
                  </div>
                  <Button
                    size="small"
                    onClick={() => this.setState({ showAddDownstream: true })}
                  >
                    <Icon type="plus" />
                    {formatMessage({ id: 'componentOverview.body.Relation.addConsumer' })}
                  </Button>
                </div>

                {downstreamList.length === 0 ? (
                  <div className={styles.mutedText}>
                    {formatMessage({ id: 'componentOverview.body.Relation.consumersEmpty' })}
                  </div>
                ) : (
                  <div className={styles.downstreamTags}>
                    {downstreamList.map(item => (
                      <span key={item.service_id || item.service_alias} className={styles.downstreamTag}>
                        <Link
                          to={`/team/${teamName}/region/${regionName}/apps/${item.group_id}/overview?type=components&componentID=${item.service_alias}&tab=overview`}
                        >
                          {item.service_cname}
                        </Link>
                        <Popconfirm
                          title={formatMessage(
                            { id: 'componentOverview.body.Relation.confirmRemoveConsumer' },
                            { name: item.service_cname }
                          )}
                          onConfirm={() => this.handleRemoveDownstream(item)}
                        >
                          <Icon
                            type="close"
                            style={{ fontSize: 11, color: '#94a3b8', cursor: 'pointer' }}
                          />
                        </Popconfirm>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.blockRow}>
                <div className={styles.blockRowHeader}>
                  <div className={styles.blockLabel} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>{formatMessage({ id: 'componentOverview.body.Relation.exportedVarsLabel' })}</span>
                    <Tooltip title={formatMessage({ id: 'componentOverview.body.Relation.exportedVarsHint' })}>
                      <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                    </Tooltip>
                  </div>
                </div>

                {openInnerPorts.length > 0 && (
                  <div className={styles.portAutoStrip}>
                    {openInnerPorts.map(port => (
                      <div key={port.container_port} className={styles.portAutoRow}>
                        <div className={styles.portAutoLeft}>
                          <Tag color="blue" style={{ marginRight: 0 }}>
                            {formatMessage(
                              { id: 'componentOverview.body.Relation.fromPortTag' },
                              { port: port.container_port }
                            )}
                          </Tag>
                          <span className={styles.monoChip}>
                            {port.port_alias}_HOST = {port.k8s_service_name || '-'}
                          </span>
                          <span className={styles.monoChip}>
                            {port.port_alias}_PORT = {port.container_port}
                          </span>
                        </div>
                        <Button
                          size="small"
                          onClick={() => this.setState({ editingPrefixPort: port })}
                        >
                          {formatMessage({ id: 'componentOverview.body.Relation.editPrefixBtn' })}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <EnvironmentVariable
                  title=""
                  type="Outer"
                  autoQuery
                  isConfigPort
                  appAlias={appAlias}
                />
              </div>
            </div>
          </section>
        </div>

        {showAddUpstream && (
          <AddRelation
            appAlias={appAlias}
            onCancel={() => this.setState({ showAddUpstream: false })}
            onSubmit={this.handleAddUpstream}
          />
        )}

        {showAddDownstream && (
          <AddRelation
            type="relatum"
            appAlias={appAlias}
            onCancel={() => this.setState({ showAddDownstream: false })}
            onSubmit={this.handleAddDownstream}
          />
        )}

        {editingPrefixPort && (
          <EditPortPrefixModal
            port={editingPrefixPort}
            onOk={this.handleSavePortPrefix}
            onCancel={() => this.setState({ editingPrefixPort: null })}
          />
        )}
      </Fragment>
    );
  }
}
