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
  Select,
  Spin,
  Switch,
  Table,
  Tag,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { CopyToClipboard } from 'react-copy-to-clipboard';
import { FormattedMessage } from 'umi';
import cookie from '@/utils/cookie';
import handleAPIError from '@/utils/error';
import { formatMessage } from '@/utils/intl';
import AddPort from '../../components/AddPort';
import AddRelation from '../../components/AddRelation';
import ConfirmModal from '../../components/ConfirmModal';
import NoPermTip from '../../components/NoPermTip';
import ScrollerX from '../../components/ScrollerX';
import {
  batchAddRelationedApp,
  getPorts,
  getRelationedApp,
  getRelatumApp,
  removeRelationedApp
} from '../../services/app';
import appPortUtil from '../../utils/appPort-util';
import appUtil from '../../utils/app';
import globalUtil from '../../utils/global';
import styles from './NetworkPage.less';

const FormItem = Form.Item;
const { Option } = Select;

const formItemLayout = {
  labelCol: { xs: { span: 24 }, sm: { span: 6 } },
  wrapperCol: { xs: { span: 24 }, sm: { span: 18 } }
};

const enFormItemLayout = {
  labelCol: { xs: { span: 24 }, sm: { span: 8 } },
  wrapperCol: { xs: { span: 24 }, sm: { span: 16 } }
};

@Form.create()
class EditServiceNameModal extends PureComponent {
  handleSubmit = e => {
    e.preventDefault();
    const { onOk, form, port = {} } = this.props;
    form.validateFields({ force: true }, (err, values) => {
      if (!err && onOk) {
        onOk({
          k8s_service_name: values.k8s_service_name,
          alias: port.port_alias
        });
      }
    });
  };

  render() {
    const { form, port = {}, onCancel } = this.props;
    const { getFieldDecorator, getFieldValue } = form;
    const isZh = cookie.get('language') === 'zh-CN';
    const layoutProps = isZh ? formItemLayout : enFormItemLayout;
    const currentServiceName =
      getFieldValue('k8s_service_name') !== undefined
        ? getFieldValue('k8s_service_name')
        : port.k8s_service_name || '';
    const containerPort = port.container_port || '';

    return (
      <Modal
        title={formatMessage(
          { id: 'componentOverview.body.Port.editDnsTitle' },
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
            {...layoutProps}
            label={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span>{formatMessage({ id: 'componentOverview.body.Port.k8sServiceLabel' })}</span>
                <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.k8sServiceHint' })}>
                  <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                </Tooltip>
              </span>
            }
          >
            {getFieldDecorator('k8s_service_name', {
              initialValue: port.k8s_service_name,
              rules: [
                { required: true, message: formatMessage({ id: 'componentOverview.body.EditAlias.label_k8s_service_name_message' }) },
                { max: 63, message: formatMessage({ id: 'componentOverview.body.EditAlias.label_k8s_service_name.max' }) },
                { pattern: /^[a-z]([-a-z0-9]*[a-z0-9])?$/, message: formatMessage({ id: 'componentOverview.body.EditAlias.label_k8s_service_name.pattern' }) }
              ]
            })(<Input placeholder={formatMessage({ id: 'componentOverview.body.EditAlias.label_k8s_service_name_message' })} />)}
          </FormItem>
          <div className={styles.previewBox}>
            <div className={styles.previewRow}>
              <span style={{ color: '#64748b' }}>
                {formatMessage({ id: 'componentOverview.body.Port.previewDns' })}
              </span>
              <span className={styles.envVal}>
                {currentServiceName || '<service>'}:{containerPort}
              </span>
            </div>
          </div>
        </Form>
      </Modal>
    );
  }
}

@connect(
  ({ appControl, user, region }) => ({
    ports: appControl.ports || [],
    currUser: user.currentUser,
    protocols: region.protocols || []
  }),
  null,
  null,
  { withRef: true }
)
export default class NetworkPage extends PureComponent {
  constructor(props) {
    super(props);
    this.unmounted = false;
    this.state = {
      showAddPort: false,
      showDeletePort: null,
      editingDnsPort: null,
      editingProtocolPort: null,
      troubleshootVisible: false,
      showAddUpstream: false,
      upstreamList: [],
      upstreamLoading: false,
      upstreamAddressesMap: {},
      downstreamList: []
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
    const { componentPermissions = {}, dispatch } = this.props;
    if (componentPermissions.isPort) {
      this.fetchPorts();
      dispatch({
        type: 'region/fetchProtocols',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          region_name: globalUtil.getCurrRegionName()
        },
        handleError: err => handleAPIError(err)
      });
    }
    if (componentPermissions.isRely) {
      this.loadUpstream();
      this.loadDownstream();
    }
  };

  fetchPorts = () => {
    const { dispatch, appAlias } = this.props;
    if (!appAlias) return;
    dispatch({
      type: 'appControl/fetchPorts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias
      },
      handleError: err => handleAPIError(err)
    });
  };

  showPortSuccess = () => {
    if (!this.props.appDetail?.is_third) {
      notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
    }
  };

  handleAddPort = vals => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/addPort',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        protocol: vals.protocol,
        port: vals.port
      },
      callback: () => {
        this.setState({ showAddPort: false });
        this.fetchPorts();
        if (!this.props.appDetail?.is_third) {
          notification.success({ message: formatMessage({ id: 'notification.success.operationToUpdate' }) });
        }
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleSubmitDeletePort = () => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { showDeletePort } = this.state;
    dispatch({
      type: 'appControl/deletePort',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port: showDeletePort
      },
      callback: () => {
        this.setState({ showDeletePort: null });
        this.fetchPorts();
        this.showPortSuccess();
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleToggleInner = (portNum, checked) => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: checked ? 'appControl/openPortInner' : 'appControl/closePortInner',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port: portNum
      },
      callback: () => {
        this.fetchPorts();
        this.showPortSuccess();
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleToggleOuter = (portNum, checked) => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: checked ? 'appControl/openPortOuter' : 'appControl/closePortOuter',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port: portNum
      },
      callback: () => {
        this.fetchPorts();
        this.showPortSuccess();
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleSubmitProtocol = (protocol, portNum) => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/changeProtocol',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port: portNum,
        protocol
      },
      callback: () => {
        this.setState({ editingProtocolPort: null });
        this.fetchPorts();
        this.showPortSuccess();
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleSaveDnsName = (targetPort, values) => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/editPortAlias',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        k8s_service_name: values.k8s_service_name,
        port: targetPort.container_port,
        port_alias: values.alias
      },
      callback: () => {
        this.setState({ editingDnsPort: null });
        this.fetchPorts();
        if (!this.props.appDetail?.is_third) {
          notification.success({ message: formatMessage({ id: 'notification.success.operationToUpdate' }) });
        }
        if (onshowRestartTips) onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  getCurrentRegionTcpDomain = () => {
    const { currUser } = this.props;
    const teams = (currUser && currUser.teams) || [];
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const matchedTeam = teams.find(item => item.team_name === teamName);
    const regions = (matchedTeam && matchedTeam.region) || [];
    const matchedRegion = regions.find(item => item.team_region_name === regionName);
    return (matchedRegion && matchedRegion.tcpdomain) || '';
  };

  navigateToGateway = port => {
    const { dispatch, appDetail } = this.props;
    const service = (appDetail && appDetail.service) || {};
    const team = globalUtil.getCurrTeamName();
    const region = globalUtil.getCurrRegionName();
    const appId = globalUtil.getAppID();
    const isHttp = port && port.protocol === 'http';
    const svcName =
      (port && port.k8s_service_name) ||
      service.k8s_component_name ||
      service.service_alias ||
      '';
    const compAlias = service.service_alias || '';
    const compDisplay = service.service_cname || svcName;
    const query = new URLSearchParams({
      type: 'gateway',
      gwTab: isHttp ? 'http' : 'l4',
      component: svcName,
      componentName: compDisplay,
      port: String(port.container_port || ''),
      fromComponent: compAlias
    }).toString();
    dispatch(
      routerRedux.push(`/team/${team}/region/${region}/apps/${appId}/overview?${query}`)
    );
  };

  // --- Dependencies (unidirectional depends_on) ---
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
            this.loadUpstreamAddresses(item.service_alias);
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

  loadUpstreamAddresses = serviceAlias => {
    getPorts({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: serviceAlias
    })
      .then(res => {
        if (this.unmounted) return;
        const innerAddresses = ((res && res.list) || [])
          .filter(p => appPortUtil.isOpenInner(p))
          .map(p =>
            p.k8s_service_name
              ? `${p.k8s_service_name}:${p.container_port}`
              : appPortUtil.getInnerUrl(p)
          )
          .filter(Boolean);
        this.setState(prev => ({
          upstreamAddressesMap: {
            ...prev.upstreamAddressesMap,
            [serviceAlias]: innerAddresses
          }
        }));
      })
      .catch(() => {
        if (!this.unmounted) {
          this.setState(prev => ({
            upstreamAddressesMap: {
              ...prev.upstreamAddressesMap,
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
        this.setState({ downstreamList: res.list || [] });
      })
      .catch(() => {});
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
          const url = `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${appAlias}&tab=network&refresh=${timestamp}`;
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
          const url = `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${appAlias}&tab=network&refresh=${timestamp}`;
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

  handleCopySuccess = () => {
    notification.success({ message: formatMessage({ id: 'notification.success.copy' }) });
  };

  render() {
    const {
      componentPermissions = {},
      ports = [],
      appDetail,
      appAlias,
      method,
      protocols = []
    } = this.props;
    const { isPort, isRely } = componentPermissions;
    const {
      showAddPort,
      showDeletePort,
      editingDnsPort,
      editingProtocolPort,
      troubleshootVisible,
      showAddUpstream,
      upstreamList,
      upstreamLoading,
      upstreamAddressesMap,
      downstreamList
    } = this.state;

    if (!isPort && !isRely) {
      return <NoPermTip />;
    }

    const isImageApp = appUtil.isImageApp(appDetail);
    const isDockerfile = appUtil.isDockerfile(appDetail);
    const extendMethod = method || appDetail?.service?.extend_method;
    const isHelm = appDetail?.service?.component_type === 'helm';
    const isKubeBlocks = extendMethod === 'kubeblocks_component';
    const canDependUpstream = extendMethod !== 'vm' && !isKubeBlocks;
    const tcpDomainHost = this.getCurrentRegionTcpDomain();
    const protocolOptions =
      protocols.length > 0 ? protocols : ['http', 'tcp', 'udp', 'mysql', 'grpc'];
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();

    const portColumns = [
      {
        title: formatMessage({ id: 'componentOverview.body.Port.colPort' }),
        dataIndex: 'container_port',
        width: 130,
        render: (containerPort, port) => {
          const isEditingProtocol = editingProtocolPort === containerPort;
          return (
            <div>
              <div className={styles.portNumber}>:{containerPort}</div>
              <div className={styles.protocolRow}>
                {isEditingProtocol ? (
                  <Select
                    size="small"
                    defaultOpen
                    value={port.protocol}
                    style={{ width: 88 }}
                    onBlur={() => this.setState({ editingProtocolPort: null })}
                    onChange={val => this.handleSubmitProtocol(val, containerPort)}
                  >
                    {protocolOptions.map(item => (
                      <Option key={item} value={item}>
                        {item}
                      </Option>
                    ))}
                  </Select>
                ) : (
                  <Fragment>
                    <Tag color={port.protocol === 'http' ? 'blue' : 'cyan'} className={styles.protocolTag}>
                      {port.protocol || 'tcp'}
                    </Tag>
                    {!isKubeBlocks && (
                      <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.changeProtocol' })}>
                        <a
                          onClick={() => this.setState({ editingProtocolPort: containerPort })}
                          style={{ color: '#94a3b8', fontSize: 12 }}
                        >
                          <Icon type="edit" />
                        </a>
                      </Tooltip>
                    )}
                  </Fragment>
                )}
              </div>
            </div>
          );
        }
      },
      {
        title: (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span>{formatMessage({ id: 'componentOverview.body.Port.colInternal' })}</span>
            <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.innerReadyHint' })}>
              <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
            </Tooltip>
          </span>
        ),
        dataIndex: 'is_inner_service',
        width: '36%',
        render: (_, port) => {
          const innerEnabled = appPortUtil.isOpenInner(port);
          const dnsAddress = port.k8s_service_name
            ? `${port.k8s_service_name}:${port.container_port}`
            : appPortUtil.getInnerUrl(port);
          return (
            <div className={styles.accessRow}>
              <Switch
                size="small"
                checked={innerEnabled}
                onChange={checked => this.handleToggleInner(port.container_port, checked)}
              />
              {innerEnabled && dnsAddress ? (
                <div className={styles.addressLine}>
                  <span>{dnsAddress}</span>
                  <CopyToClipboard text={dnsAddress} onCopy={this.handleCopySuccess}>
                    <Tooltip title={formatMessage({ id: 'componentOverview.body.Ports.copy' })}>
                      <Icon type="copy" className={styles.copyIcon} />
                    </Tooltip>
                  </CopyToClipboard>
                  <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.editDnsShort' })}>
                    <Icon
                      type="edit"
                      className={styles.copyIcon}
                      onClick={() => this.setState({ editingDnsPort: port })}
                    />
                  </Tooltip>
                </div>
              ) : null}
            </div>
          );
        }
      },
      {
        title: (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span>{formatMessage({ id: 'componentOverview.body.Port.colExternal' })}</span>
            <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.outerClosedHint' })}>
              <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
            </Tooltip>
          </span>
        ),
        dataIndex: 'is_outer_service',
        width: '40%',
        render: (_, port) => {
          const outerEnabled = appPortUtil.isOpenOuter(port);
          const domains = appPortUtil.getDomains(port);
          const tcpDomains = appPortUtil.getTcpDomains(port);
          return (
            <div>
              <div className={styles.accessRow}>
                <Switch
                  size="small"
                  checked={outerEnabled}
                  onChange={checked => this.handleToggleOuter(port.container_port, checked)}
                />
                {outerEnabled && (
                  <a
                    className={styles.gatewayLink}
                    style={{ marginTop: 0 }}
                    onClick={() => this.navigateToGateway(port)}
                  >
                    <span>
                      {port.protocol === 'http'
                        ? formatMessage({ id: 'componentOverview.body.Port.manageHttpGateway' })
                        : formatMessage({ id: 'componentOverview.body.Port.manageL4Gateway' })}
                    </span>
                    <Icon type="arrow-right" style={{ fontSize: 11 }} />
                  </a>
                )}
              </div>

              {outerEnabled && (domains.length > 0 || tcpDomains.length > 0) && (
                <div className={styles.domainList}>
                  {domains.map((domain, idx) => {
                    const scheme = domain.protocol === 'http' ? 'http' : 'https';
                    const fullUrl = `${scheme}://${domain.domain_name}${domain.domain_path || '/'}`;
                    const isDefault = domain.domain_type === 'goodrain-sld';
                    return (
                      <div key={`http-${idx}`} className={styles.domainItem}>
                        <Tag style={{ marginRight: 0, fontSize: 11 }}>
                          {formatMessage({
                            id: isDefault
                              ? 'componentOverview.body.Port.defaultDomainTag'
                              : 'componentOverview.body.Port.customDomainTag'
                          })}
                        </Tag>
                        <a href={fullUrl} target="_blank" rel="noopener noreferrer">
                          {fullUrl}
                        </a>
                        <CopyToClipboard text={fullUrl} onCopy={this.handleCopySuccess}>
                          <Icon type="copy" className={styles.copyIcon} />
                        </CopyToClipboard>
                      </div>
                    );
                  })}

                  {tcpDomains.map((domain, idx) => {
                    let endpoint = domain.end_point || '';
                    if (endpoint.indexOf('0.0.0.0') > -1 && tcpDomainHost) {
                      endpoint = endpoint.replace(/0\.0\.0\.0/g, tcpDomainHost);
                    }
                    const cleanEndpoint = endpoint.replace(/\s+/g, '');
                    return (
                      <div key={`tcp-${idx}`} className={styles.domainItem}>
                        <Tag color="orange" style={{ marginRight: 0, fontSize: 11 }}>
                          L4
                        </Tag>
                        <span className={styles.addressLine}>
                          <span>{cleanEndpoint}</span>
                          <CopyToClipboard text={cleanEndpoint} onCopy={this.handleCopySuccess}>
                            <Icon type="copy" className={styles.copyIcon} />
                          </CopyToClipboard>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }
      },
      {
        title: formatMessage({ id: 'componentOverview.body.Ports.operation' }),
        dataIndex: 'action',
        width: 80,
        render: (_, port) =>
          !isHelm ? (
            <a onClick={() => this.setState({ showDeletePort: port.container_port })}>
              <FormattedMessage id="componentOverview.body.Ports.delete" />
            </a>
          ) : (
            <span className={styles.mutedText}>-</span>
          )
      }
    ];

    return (
      <Fragment>
        <div className={styles.networkRoot}>
          {isPort && (
            <section className={styles.sectionGroup}>
              <div className={styles.groupHeader}>
                <div className={styles.groupTitleWrap}>
                  <span className={styles.groupAccent} />
                  <h3 className={styles.groupTitle}>
                    {formatMessage({ id: 'componentOverview.body.tab.section.port' })}
                  </h3>
                  <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.troubleshoot' })}>
                    <a
                      onClick={() => this.setState({ troubleshootVisible: true })}
                      style={{ color: '#94a3b8', fontSize: 13 }}
                    >
                      <Icon type="question-circle" />
                    </a>
                  </Tooltip>
                </div>

                {!isHelm && (
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    data-testid="rbd-port-add-btn"
                    onClick={() => this.setState({ showAddPort: true })}
                  >
                    <Icon type="plus" />
                    <FormattedMessage id="componentOverview.body.Port.add" />
                  </Button>
                )}
              </div>

              <div className={styles.sectionCard}>
                {!ports.length ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    style={{ margin: '20px 0' }}
                    description={
                      <span>
                        <FormattedMessage id="componentOverview.body.Port.msg" />
                        <a
                          onClick={() => this.setState({ showAddPort: true })}
                          href="javascript:;"
                        >
                          <FormattedMessage id="componentOverview.body.Port.addMsg" />
                        </a>
                      </span>
                    }
                  />
                ) : (
                  <div className={styles.portTableWrap}>
                    <ScrollerX sm={720}>
                      <Table
                        size="middle"
                        rowKey="container_port"
                        columns={portColumns}
                        dataSource={ports}
                        pagination={{
                          pageSize: 5,
                          size: 'small',
                          hideOnSinglePage: ports.length <= 5
                        }}
                      />
                    </ScrollerX>
                  </div>
                )}
              </div>
            </section>
          )}

          {isRely && canDependUpstream && (
            <section className={styles.sectionGroup}>
              <div className={styles.groupHeader}>
                <div className={styles.groupTitleWrap}>
                  <span className={styles.groupAccent} />
                  <h3 className={styles.groupTitle}>
                    {formatMessage({ id: 'componentOverview.body.Network.dependsOnTitle' })}
                  </h3>
                  <Tooltip title={formatMessage({ id: 'componentOverview.body.Network.dependsOnTooltip' })}>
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
                  <div style={{ padding: 24, textAlign: 'center' }}>
                    <Spin size="small" />
                  </div>
                ) : upstreamList.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    style={{ margin: '20px 0' }}
                    description={formatMessage({ id: 'componentOverview.body.Relation.upstreamEmpty' })}
                  />
                ) : (
                  upstreamList.map(dep => {
                    const addresses = upstreamAddressesMap[dep.service_alias] || [];
                    return (
                      <div key={dep.service_id || dep.service_alias} className={styles.depRow}>
                        <div className={styles.depRowMain}>
                          <div className={styles.depIdentity}>
                            <Link
                              className={styles.depName}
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
                            {addresses.map(addr => (
                              <span key={addr} className={styles.addressLine}>
                                <span>{addr}</span>
                                <CopyToClipboard text={addr} onCopy={this.handleCopySuccess}>
                                  <Tooltip title={formatMessage({ id: 'componentOverview.body.Ports.copy' })}>
                                    <Icon type="copy" className={styles.copyIcon} />
                                  </Tooltip>
                                </CopyToClipboard>
                              </span>
                            ))}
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
                      </div>
                    );
                  })
                )}

                {downstreamList.length > 0 && (
                  <div className={styles.downstreamBar}>
                    <div className={styles.downstreamLeft}>
                      <span className={styles.downstreamLabel}>
                        <span>{formatMessage({ id: 'componentOverview.body.Network.referencedBy' })}</span>
                        <Tooltip title={formatMessage({ id: 'componentOverview.body.Network.referencedByTooltip' })}>
                          <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 12 }} />
                        </Tooltip>
                      </span>
                      {downstreamList.map(item => (
                        <span key={item.service_id || item.service_alias} className={styles.downstreamChip}>
                          <Link
                            to={`/team/${teamName}/region/${regionName}/apps/${item.group_id}/overview?type=components&componentID=${item.service_alias}&tab=overview`}
                          >
                            {item.service_cname}
                          </Link>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {showAddPort && (
          <AddPort
            isImageApp={isImageApp}
            isDockerfile={isDockerfile}
            onCancel={() => this.setState({ showAddPort: false })}
            onOk={this.handleAddPort}
            extendMethod={extendMethod}
          />
        )}

        {showDeletePort && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.deldete.port.title" />}
            desc={<FormattedMessage id="confirmModal.deldete.port.desc" />}
            subDesc={<FormattedMessage id="confirmModal.deldete.port.subDesc" />}
            onOk={this.handleSubmitDeletePort}
            onCancel={() => this.setState({ showDeletePort: null })}
          />
        )}

        {editingDnsPort && (
          <EditServiceNameModal
            port={editingDnsPort}
            onCancel={() => this.setState({ editingDnsPort: null })}
            onOk={vals => this.handleSaveDnsName(editingDnsPort, vals)}
          />
        )}

        {showAddUpstream && (
          <AddRelation
            appAlias={appAlias}
            onCancel={() => this.setState({ showAddUpstream: false })}
            onSubmit={this.handleAddUpstream}
          />
        )}

        {troubleshootVisible && (
          <Modal
            title={formatMessage({ id: 'componentOverview.body.Port.troubleshoot.title' })}
            centered
            visible
            onCancel={() => this.setState({ troubleshootVisible: false })}
            footer={[
              <Button
                key="close"
                size="small"
                onClick={() => this.setState({ troubleshootVisible: false })}
              >
                <FormattedMessage id="button.close" />
              </Button>
            ]}
          >
            <ul className={styles.ulStyle}>
              <li>{formatMessage({ id: 'componentOverview.body.Port.troubleshoot.li1' })}</li>
              <li>{formatMessage({ id: 'componentOverview.body.Port.troubleshoot.li2' })}</li>
              <li>{formatMessage({ id: 'componentOverview.body.Port.troubleshoot.li3' })}</li>
              <li>{formatMessage({ id: 'componentOverview.body.Port.troubleshoot.li4' })}</li>
            </ul>
          </Modal>
        )}
      </Fragment>
    );
  }
}
