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
  Select,
  Switch,
  Table,
  Tag,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { CopyToClipboard } from 'react-copy-to-clipboard';
import { FormattedMessage } from 'umi';
import cookie from '@/utils/cookie';
import handleAPIError from '@/utils/error';
import { formatMessage } from '@/utils/intl';
import AddPort from '../../components/AddPort';
import ConfirmModal from '../../components/ConfirmModal';
import NoPermTip from '../../components/NoPermTip';
import ScrollerX from '../../components/ScrollerX';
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
                {
                  required: true,
                  message: formatMessage({
                    id: 'componentOverview.body.EditAlias.label_k8s_service_name_message'
                  })
                },
                {
                  max: 63,
                  message: formatMessage({
                    id: 'componentOverview.body.EditAlias.label_k8s_service_name.max'
                  })
                },
                {
                  pattern: /^[a-z]([-a-z0-9]*[a-z0-9])?$/,
                  message: formatMessage({
                    id: 'componentOverview.body.EditAlias.label_k8s_service_name.pattern'
                  })
                }
              ]
            })(
              <Input
                placeholder={formatMessage({
                  id: 'componentOverview.body.EditAlias.label_k8s_service_name_message'
                })}
              />
            )}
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
export default class PortPage extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      showAddPort: false,
      showDeletePort: null,
      editingDnsPort: null,
      editingProtocolPort: null,
      troubleshootVisible: false
    };
  }

  componentDidMount() {
    this.loadPorts();
  }

  componentDidUpdate(prevProps) {
    if (prevProps.appAlias !== this.props.appAlias && this.props.appAlias) {
      this.loadPorts();
    }
  }

  loadPorts = () => {
    const { componentPermissions = {}, dispatch, appAlias } = this.props;
    if (!componentPermissions.isPort || !appAlias) return;
    this.fetchPorts();
    dispatch({
      type: 'region/fetchProtocols',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        region_name: globalUtil.getCurrRegionName()
      },
      handleError: err => handleAPIError(err)
    });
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
      notification.success({
        message: formatMessage({ id: 'notification.success.succeeded' })
      });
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
          notification.success({
            message: formatMessage({ id: 'notification.success.operationToUpdate' })
          });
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
          notification.success({
            message: formatMessage({ id: 'notification.success.operationToUpdate' })
          });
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

  handleCopySuccess = () => {
    notification.success({
      message: formatMessage({ id: 'notification.success.copy' })
    });
  };

  render() {
    const {
      componentPermissions = {},
      ports = [],
      appDetail,
      method,
      protocols = []
    } = this.props;
    const {
      showAddPort,
      showDeletePort,
      editingDnsPort,
      editingProtocolPort,
      troubleshootVisible
    } = this.state;

    if (!componentPermissions.isPort) {
      return <NoPermTip />;
    }

    const isImageApp = appUtil.isImageApp(appDetail);
    const isDockerfile = appUtil.isDockerfile(appDetail);
    const extendMethod = method || appDetail?.service?.extend_method;
    const isHelm = appDetail?.service?.component_type === 'helm';
    const isKubeBlocks = extendMethod === 'kubeblocks_component';
    const tcpDomainHost = this.getCurrentRegionTcpDomain();
    const protocolOptions =
      protocols.length > 0 ? protocols : ['http', 'tcp', 'udp', 'mysql', 'grpc'];

    const columns = [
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
                    <Tag
                      color={port.protocol === 'http' ? 'blue' : 'cyan'}
                      className={styles.protocolTag}
                    >
                      {port.protocol || 'tcp'}
                    </Tag>
                    {!isKubeBlocks && (
                      <Tooltip
                        title={formatMessage({
                          id: 'componentOverview.body.Port.changeProtocol'
                        })}
                      >
                        <a
                          onClick={() =>
                            this.setState({ editingProtocolPort: containerPort })
                          }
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
                onChange={checked =>
                  this.handleToggleInner(port.container_port, checked)
                }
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
                  onChange={checked =>
                    this.handleToggleOuter(port.container_port, checked)
                  }
                />
                {outerEnabled && (
                  <a
                    className={styles.gatewayLink}
                    style={{ marginTop: 0 }}
                    onClick={() => this.navigateToGateway(port)}
                  >
                    <span>
                      {port.protocol === 'http'
                        ? formatMessage({
                            id: 'componentOverview.body.Port.manageHttpGateway'
                          })
                        : formatMessage({
                            id: 'componentOverview.body.Port.manageL4Gateway'
                          })}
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
                          <CopyToClipboard
                            text={cleanEndpoint}
                            onCopy={this.handleCopySuccess}
                          >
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
        <Card
          style={{ borderRadius: 5 }}
          title={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>{formatMessage({ id: 'componentOverview.body.tab.section.port' })}</span>
              <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.troubleshoot' })}>
                <a
                  onClick={() => this.setState({ troubleshootVisible: true })}
                  style={{ color: '#8c8c8c', fontSize: 13 }}
                >
                  <Icon type="question-circle" />
                </a>
              </Tooltip>
            </span>
          }
          extra={
            !isHelm && (
              <Button
                data-testid="rbd-port-add-btn"
                onClick={() => this.setState({ showAddPort: true })}
              >
                <Icon type="plus" />
                <FormattedMessage id="componentOverview.body.Port.add" />
              </Button>
            )
          }
        >
          {ports.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={formatMessage({ id: 'componentOverview.body.Port.emptyDesc' })}
              style={{ margin: '24px 0' }}
            />
          ) : (
            <ScrollerX sm={650}>
              <Table
                rowKey="container_port"
                columns={columns}
                dataSource={ports}
                pagination={{
                  pageSize: 10,
                  hideOnSinglePage: ports.length <= 10
                }}
              />
            </ScrollerX>
          )}
        </Card>

        {showAddPort && (
          <AddPort
            isImageApp={isImageApp}
            isDockerfile={isDockerfile}
            extend_method={extendMethod}
            onCancel={() => this.setState({ showAddPort: false })}
            onOk={this.handleAddPort}
          />
        )}

        {showDeletePort !== null && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.delete.port.title" />}
            desc={<FormattedMessage id="confirmModal.delete.port.desc" />}
            subDesc={<FormattedMessage id="confirmModal.delete.port.subDesc" />}
            onOk={this.handleSubmitDeletePort}
            onCancel={() => this.setState({ showDeletePort: null })}
          />
        )}

        {editingDnsPort && (
          <EditServiceNameModal
            port={editingDnsPort}
            onCancel={() => this.setState({ editingDnsPort: null })}
            onOk={values => this.handleSaveDnsName(editingDnsPort, values)}
          />
        )}

        {troubleshootVisible && (
          <Modal
            title={formatMessage({ id: 'componentOverview.body.Port.troubleshootTitle' })}
            visible
            centered
            width={520}
            onCancel={() => this.setState({ troubleshootVisible: false })}
            footer={[
              <Button
                key="close"
                type="primary"
                onClick={() => this.setState({ troubleshootVisible: false })}
              >
                {formatMessage({ id: 'button.close' })}
              </Button>
            ]}
          >
            <div style={{ lineHeight: 1.75, color: '#334155', fontSize: 13 }}>
              <p style={{ marginBottom: 8 }}>
                {formatMessage({ id: 'componentOverview.body.Port.troubleshootLine1' })}
              </p>
              <p style={{ marginBottom: 8 }}>
                {formatMessage({ id: 'componentOverview.body.Port.troubleshootLine2' })}
              </p>
              <p style={{ marginBottom: 0 }}>
                {formatMessage({ id: 'componentOverview.body.Port.troubleshootLine3' })}
              </p>
            </div>
          </Modal>
        )}
      </Fragment>
    );
  }
}
