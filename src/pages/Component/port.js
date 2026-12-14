import { Button, Card, Empty, Form, Icon, Input, Modal, notification, Select, Switch, Table, Tag, Tooltip } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { CopyToClipboard } from 'react-copy-to-clipboard';
import { FormattedMessage } from 'umi';
import AddDomain from '../../components/AddDomain';
import AddPort from '../../components/AddPort';
import ConfirmModal from '../../components/ConfirmModal';
import NoPermTip from '../../components/NoPermTip';
import ScrollerX from '../../components/ScrollerX';
import SubDomain from '../../components/SubDomain';
import SubPort from '../../components/SubPort';
import appPortUtil from '../../utils/appPort-util';
import appUtil from '../../utils/app';
import cookie from '@/utils/cookie';
import handleAPIError from '@/utils/error';
import globalUtil from '../../utils/global';
import { formatMessage } from '@/utils/intl';
import styles from './port.less';

const FormItem = Form.Item;
const { Option } = Select;
const { TextArea } = Input;

const formItemLayout = {
  labelCol: { xs: { span: 24 }, sm: { span: 6 } },
  wrapperCol: { xs: { span: 24 }, sm: { span: 18 } }
};

const enFormItemLayout = {
  labelCol: { xs: { span: 24 }, sm: { span: 8 } },
  wrapperCol: { xs: { span: 24 }, sm: { span: 16 } }
};

@Form.create()
class EditAlias extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      language: cookie.get('language') === 'zh-CN'
    };
  }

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

  handleCancel = () => {
    const { onCancel } = this.props;
    onCancel?.();
  };

  render() {
    const { form, port = {} } = this.props;
    const { getFieldDecorator, getFieldValue } = form;
    const { language } = this.state;
    const layoutProps = language ? formItemLayout : enFormItemLayout;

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
        onOk={this.handleSubmit}
        maskClosable={false}
        visible
        onCancel={this.handleCancel}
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
              <span className={styles.previewVal}>
                {currentServiceName || '<service>'}:{containerPort}
              </span>
            </div>
          </div>
        </Form>
      </Modal>
    );
  }
}

// eslint-disable-next-line react/no-multi-comp
@Form.create()
class AddKey extends PureComponent {
  handleSubmit = e => {
    e.preventDefault();
    const { onOk, form } = this.props;
    form.validateFields({ force: true }, (err, values) => {
      if (!err && onOk) {
        onOk(values);
      }
    });
  };

  handleCancel = () => {
    const { onCancel } = this.props;
    onCancel?.();
  };

  render() {
    const { form } = this.props;
    const { getFieldDecorator } = form;

    return (
      <Modal
        title={<FormattedMessage id="componentOverview.body.AddKey.title" />}
        onOk={this.handleSubmit}
        visible
        onCancel={this.handleCancel}
      >
        <Form onSubmit={this.handleSubmit}>
          <FormItem {...formItemLayout} label={<FormattedMessage id="componentOverview.body.AddKey.alias" />}>
            {getFieldDecorator('alias', {
              initialValue: '',
              rules: [
                { required: true, message: formatMessage({ id: 'componentOverview.body.AddKey.required' }) },
                { max: 64, message: formatMessage({ id: 'componentOverview.body.AddKey.max' }) }
              ]
            })(<Input placeholder={formatMessage({ id: 'componentOverview.body.AddKey.required' })} />)}
          </FormItem>
          <FormItem {...formItemLayout} label={formatMessage({ id: 'popover.manage.certificate.label.kind' })}>
            {getFieldDecorator('certificate_type', {
              initialValue: formatMessage({ id: 'popover.manage.certificate.label.server' }),
              rules: [{ required: true }]
            })(
              <RadioGroup>
                <Radio value={formatMessage({ id: 'popover.manage.certificate.label.server' })}>
                  {formatMessage({ id: 'popover.manage.certificate.label.server' })}
                </Radio>
              </RadioGroup>
            )}
          </FormItem>
          <FormItem {...formItemLayout} label="key">
            {getFieldDecorator('private_key', {
              rules: [{ required: true, message: formatMessage({ id: 'componentOverview.body.AddKey.private_key' }) }]
            })(<TextArea placeholder={formatMessage({ id: 'componentOverview.body.AddKey.private_key' })} />)}
          </FormItem>
          <FormItem {...formItemLayout} label={<FormattedMessage id="componentOverview.body.AddKey.certificate" />}>
            {getFieldDecorator('certificate', {
              rules: [{ required: true, message: formatMessage({ id: 'componentOverview.body.AddKey.placeholder' }) }]
            })(<TextArea placeholder={formatMessage({ id: 'componentOverview.body.AddKey.placeholder' })} />)}
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

// eslint-disable-next-line react/no-multi-comp
@connect(
  ({ appControl, user, region }) => ({
    ports: appControl.ports,
    certificates: appControl.certificates,
    currUser: user.currentUser,
    protocols: region.protocols || []
  }),
  null,
  null,
  { withRef: true }
)
export default class Index extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      showDeletePort: null,
      showDeleteDomain: null,
      showAddPort: false,
      showAddDomain: null,
      showAddKey: false,
      showEditAlias: null,
      showSubDomain: false,
      showSubPort: false,
      sld_suffix: '',
      single_port: null,
      tcp_ports: [],
      subPort: '',
      page: 1,
      page_size: 10,
      isAddLicense: false,
      troubleshootVisible: false,
      editingProtocolPort: null
    };
  }

  componentDidMount() {
    const { dispatch } = this.props;
    this.fetchPorts();
    this.fetchCertificates();
    dispatch({
      type: 'region/fetchProtocols',
      payload: { team_name: globalUtil.getCurrTeamName(), region_name: globalUtil.getCurrRegionName() },
      handleError: err => handleAPIError(err)
    });
  }

  showSuccessNotification = () => {
    const { appDetail } = this.props;
    if (!appDetail?.is_third) {
      notification.success({ message: formatMessage({ id: 'notification.success.succeeded' }) });
    }
  };

  onCloseInner = port => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/closePortInner',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port
      },
      callback: () => {
        this.fetchPorts();
        this.showSuccessNotification();
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  onCloseOuter = port => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/closePortOuter',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port
      },
      callback: () => {
        this.fetchPorts();
        this.showSuccessNotification();
        onshowRestartTips(true);
      },
      handleError: err => { this.fetchPorts(); handleAPIError(err); }
    });
  };

  onCancelAddDomain = () => this.setState({ showAddDomain: null });

  onAddDomain = val => this.setState({ showAddDomain: val });

  onCancelAddPort = () => this.setState({ showAddPort: false });

  addLicense = () => {
    const { page_size } = this.state;
    this.setState({ page_size: page_size + 10 }, () => {
      this.fetchCertificates();
    });
  };

  fetchCertificates = () => {
    const { dispatch } = this.props;
    const { page, page_size } = this.state;
    dispatch({
      type: 'appControl/fetchCertificates',
      payload: {
        page,
        page_size: 99999,
        team_name: globalUtil.getCurrTeamName()
      },
      callback: data => {
        if (data?.list) {
          const listNum = data.bean?.nums || 0;
          this.setState({ isAddLicense: listNum > page_size });
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  fetchPorts = () => {
    const { dispatch, appAlias } = this.props;
    dispatch({
      type: 'appControl/fetchPorts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleSubmitProtocol = (protocol, port, callback) => {
    const { dispatch, appAlias } = this.props;
    dispatch({
      type: 'appControl/changeProtocol',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port,
        protocol
      },
      callback: () => {
        this.fetchPorts();
        callback();
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleDeletePort = port => this.setState({ showDeletePort: port });

  cancalDeletePort = () => this.setState({ showDeletePort: null });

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
        this.cancalDeletePort();
        this.fetchPorts();
        this.showSuccessNotification();
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleDeleteDomain = port => this.setState({ showDeleteDomain: port });

  cancalDeleteDomain = () => this.setState({ showDeleteDomain: null });

  handleSubmitDeleteDomain = () => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { showDeleteDomain } = this.state;
    dispatch({
      type: 'appControl/unbindDomain',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port: showDeleteDomain.port,
        domain: showDeleteDomain.domain
      },
      callback: () => {
        this.cancalDeleteDomain();
        this.fetchPorts();
        this.showSuccessNotification();
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  showAddPort = () => this.setState({ showAddPort: true });

  showSubPort = port => {
    const { dispatch, appAlias } = this.props;
    dispatch({
      type: 'appControl/getSubPort',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: appAlias,
        port: port.container_port
      },
      callback: data => {
        const portlist = data?.list;
        if (portlist?.length === 0) {
          notification.info({ message: formatMessage({ id: 'notification.success.cannotModify' }) });
        } else {
          this.setState({
            showSubPort: true,
            tcp_ports: portlist,
            subPort: port.container_port
          });
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleSubPort = values => {
    const { dispatch, appAlias } = this.props;
    const { subPort } = this.state;
    const valList = values.port.split('||');
    dispatch({
      type: 'appControl/SubPort',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: appAlias,
        port: subPort,
        lb_mapping_port: valList[1],
        service_id: valList[0]
      },
      callback: () => {
        this.setState({ showSubPort: false });
        notification.success({ message: formatMessage({ id: 'notification.success.edit_port' }) });
        this.fetchPorts();
      },
      handleError: err => handleAPIError(err)
    });
  };

  hideSubPort = () => this.setState({ showSubPort: false });

  showSubDomain = port => {
    const { dispatch, appAlias } = this.props;
    this.setState({ showSubDomain: true, single_port: port.mapping_port });
    dispatch({
      type: 'appControl/getSubDomain',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: appAlias
      },
      callback: data => {
        if (data) {
          this.setState({ sld_suffix: data.bean.sld_suffix });
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  hideSubDomain = () => this.setState({ showSubDomain: false });

  handleSubDomain = values => {
    const { dispatch, appAlias } = this.props;
    const { sld_suffix, single_port } = this.state;
    const newdomain = `${values.domain}.${sld_suffix}`;
    dispatch({
      type: 'appControl/SubDomain',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: appAlias,
        domain_name: newdomain,
        container_port: single_port
      },
      callback: () => {
        this.setState({ sld_suffix: null, showSubDomain: false });
        notification.success({ message: formatMessage({ id: 'notification.success.secondary' }) });
        this.fetchPorts();
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleAddPort = val => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/addPort',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        protocol: val.protocol,
        port: val.port
      },
      callback: () => {
        this.onCancelAddPort();
        this.fetchPorts();
        this.showSuccessNotification();
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleCreateKey = () => {
    this.setState({ showAddDomain: null, showAddKey: true });
  };

  cancelCreateKey = () => this.setState({ showAddKey: false });

  handleSubmitKey = vals => {
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/addCertificate',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        alias: vals.alias,
        private_key: vals.private_key,
        certificate: vals.certificate,
        certificate_type: vals.certificate_type
      },
      callback: () => {
        notification.success({ message: formatMessage({ id: 'notification.success.setUp' }) });
        this.cancelCreateKey();
        this.fetchCertificates();
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleOpenOuter = port => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/openPortOuter',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port
      },
      callback: () => {
        this.fetchPorts();
        this.showSuccessNotification();
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleOpenInner = port => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    dispatch({
      type: 'appControl/openPortInner',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port
      },
      callback: () => {
        this.fetchPorts();
        this.showSuccessNotification();
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleAddDomain = values => {
    const { dispatch, appDetail, appAlias } = this.props;
    const { showAddDomain } = this.state;

    if (values.protocol === 'httptohttps') {
      values.rule_extensions = [{ key: values.protocol, value: 'true' }];
    }

    dispatch({
      type: 'appControl/bindDomain',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        port: showAddDomain.container_port,
        domain: values.domain,
        protocol: values.protocol,
        certificate_id: values.certificate_id,
        group_id: appDetail.service.group_id,
        rule_extensions: values.rule_extensions || []
      },
      callback: () => {
        notification.success({ message: formatMessage({ id: 'notification.success.setUp' }) });
        this.fetchPorts();
        this.onCancelAddDomain();
      },
      handleError: err => handleAPIError(err)
    });
  };

  showEditAlias = port => this.setState({ showEditAlias: port });

  hideEditAlias = () => this.setState({ showEditAlias: null });

  handleEditAlias = val => {
    const { dispatch, appAlias, onshowRestartTips } = this.props;
    const { showEditAlias } = this.state;
    dispatch({
      type: 'appControl/editPortAlias',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        k8s_service_name: val.k8s_service_name,
        port: showEditAlias.container_port,
        port_alias: val.alias
      },
      callback: () => {
        this.fetchPorts();
        this.hideEditAlias();
        if (!this.props.appDetail?.is_third) {
          notification.success({ message: formatMessage({ id: 'notification.success.operationToUpdate' }) });
        }
        onshowRestartTips(true);
      },
      handleError: err => handleAPIError(err)
    });
  };

  canView = () => {
    const { componentPermissions: { isPort } } = this.props;
    return isPort;
  };

  handleTroubleshoot = () => this.setState({ troubleshootVisible: true });

  handleCancelTroubleshoot = () => this.setState({ troubleshootVisible: false });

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
    notification.success({ message: formatMessage({ id: 'notification.success.copy' }) });
  };

  render() {
    const { ports = [], certificates, appDetail, protocols = [] } = this.props;
    const {
      isAddLicense, troubleshootVisible, showDeletePort, showDeleteDomain,
      showAddPort, showAddDomain, showAddKey, showEditAlias, showSubDomain,
      showSubPort, sld_suffix, tcp_ports, editingProtocolPort
    } = this.state;

    if (!this.canView()) return <NoPermTip />;

    const isImageApp = appUtil.isImageApp(appDetail);
    const isDockerfile = appUtil.isDockerfile(appDetail);
    const extendMethod = appDetail?.service?.extend_method;
    const isHelm = appDetail?.service?.component_type === 'helm';
    const isKubeBlocks = extendMethod === 'kubeblocks_component';
    const tcpDomainHost = this.getCurrentRegionTcpDomain();
    const protocolOptions = protocols.length > 0 ? protocols : ['http', 'tcp', 'udp', 'mysql', 'grpc'];

    const columns = [
      {
        title: formatMessage({ id: 'componentOverview.body.Port.colPort' }),
        dataIndex: 'container_port',
        width: 140,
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
                    style={{ width: 92 }}
                    onBlur={() => this.setState({ editingProtocolPort: null })}
                    onChange={nextProtocol => {
                      this.handleSubmitProtocol(nextProtocol, containerPort, () => {
                        this.setState({ editingProtocolPort: null });
                      });
                    }}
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
          const alias = port.port_alias || '';
          return (
            <div>
              <div className={styles.accessHeader}>
                <Switch
                  size="small"
                  checked={innerEnabled}
                  onChange={checked =>
                    checked
                      ? this.handleOpenInner(port.container_port)
                      : this.onCloseInner(port.container_port)
                  }
                />
                <span className={styles.accessTitle}>
                  {formatMessage({ id: 'componentOverview.body.Port.innerSwitch' })}
                </span>
              </div>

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
                      onClick={() => this.showEditAlias(port)}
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
        width: '38%',
        render: (_, port) => {
          const outerEnabled = appPortUtil.isOpenOuter(port);
          const domains = appPortUtil.getDomains(port);
          const tcpDomains = appPortUtil.getTcpDomains(port);

          return (
            <div>
              <div className={styles.accessHeader}>
                <Switch
                  size="small"
                  checked={outerEnabled}
                  onChange={checked =>
                    checked
                      ? this.handleOpenOuter(port.container_port)
                      : this.onCloseOuter(port.container_port)
                  }
                />
                <span className={styles.accessTitle}>
                  {formatMessage({ id: 'componentOverview.body.Port.outerSwitch' })}
                </span>
              </div>

              {outerEnabled ? (
                <div>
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

                  <div>
                    <a
                      className={styles.gatewayLink}
                      onClick={() => this.navigateToGateway(port)}
                    >
                      <span>
                        {port.protocol === 'http'
                          ? formatMessage({ id: 'componentOverview.body.Port.manageHttpGateway' })
                          : formatMessage({ id: 'componentOverview.body.Port.manageL4Gateway' })}
                      </span>
                      <Icon type="arrow-right" style={{ fontSize: 11 }} />
                    </a>
                  </div>
                </div>
              ) : null}
            </div>
          );
        }
      },
      {
        title: formatMessage({ id: 'componentOverview.body.Ports.operation' }),
        dataIndex: 'action',
        width: 116,
        render: (_, port) => (
          <div style={{ whiteSpace: 'nowrap' }}>
            {!isHelm ? (
              <a onClick={() => this.handleDeletePort(port.container_port)}>
                <FormattedMessage id="componentOverview.body.Ports.delete" />
              </a>
            ) : (
              <span className={styles.mutedHint}>-</span>
            )}
          </div>
        )
      }
    ];

    return (
      <Fragment>
        <Card
          className={styles.portCard}
          bodyStyle={{ padding: ports.length ? '8px 16px 16px' : '24px 16px' }}
          title={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>{formatMessage({ id: 'componentOverview.body.tab.section.port' })}</span>
              <Tooltip title={formatMessage({ id: 'componentOverview.body.Port.troubleshoot' })}>
                <a onClick={this.handleTroubleshoot} style={{ color: '#8c8c8c', fontSize: 13 }}>
                  <Icon type="question-circle" />
                </a>
              </Tooltip>
            </span>
          }
          extra={
            !isHelm && (
              <Button data-testid="rbd-port-add-btn" onClick={this.showAddPort}>
                <Icon type="plus" />
                <FormattedMessage id="componentOverview.body.Port.add" />
              </Button>
            )
          }
        >
          {!ports.length ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              style={{ margin: '20px 0' }}
              description={
                <span>
                  <FormattedMessage id="componentOverview.body.Port.msg" />
                  <a onClick={this.showAddPort} href="javascript:;">
                    <FormattedMessage id="componentOverview.body.Port.addMsg" />
                  </a>
                </span>
              }
            />
          ) : (
            <ScrollerX sm={760}>
              <Table
                rowKey="container_port"
                columns={columns}
                dataSource={ports}
                pagination={false}
              />
            </ScrollerX>
          )}
        </Card>
        {showDeletePort && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.deldete.port.title" />}
            desc={<FormattedMessage id="confirmModal.deldete.port.desc" />}
            subDesc={<FormattedMessage id="confirmModal.deldete.port.subDesc" />}
            onOk={this.handleSubmitDeletePort}
            onCancel={this.cancalDeletePort}
          />
        )}
        {showDeleteDomain && (
          <ConfirmModal
            title={<FormattedMessage id="confirmModal.deldete.unbound.title" />}
            desc={<FormattedMessage id="confirmModal.deldete.unbound.desc" />}
            subDesc={showDeleteDomain.domain}
            onOk={this.handleSubmitDeleteDomain}
            onCancel={this.cancalDeleteDomain}
          />
        )}
        {showAddPort && (
          <AddPort
            isImageApp={isImageApp}
            isDockerfile={isDockerfile}
            onCancel={this.onCancelAddPort}
            onOk={this.handleAddPort}
            extendMethod={extendMethod}
          />
        )}
        {showAddDomain && (
          <AddDomain
            addLicense={this.addLicense}
            isAddLicense={isAddLicense}
            certificates={certificates || []}
            onCreateKey={this.handleCreateKey}
            onOk={this.handleAddDomain}
            onCancel={this.onCancelAddDomain}
          />
        )}
        {showAddKey && (
          <AddKey onOk={this.handleSubmitKey} onCancel={this.cancelCreateKey} />
        )}
        {showEditAlias && (
          <EditAlias
            port={showEditAlias}
            onOk={this.handleEditAlias}
            onCancel={this.hideEditAlias}
          />
        )}
        {showSubDomain && (
          <SubDomain
            sld_suffix={sld_suffix}
            onCancel={this.hideSubDomain}
            onOk={this.handleSubDomain}
          />
        )}
        {showSubPort && (
          <SubPort
            postList={tcp_ports}
            onCancel={this.hideSubPort}
            onOk={this.handleSubPort}
          />
        )}
        {troubleshootVisible && (
          <Modal
            title={formatMessage({ id: 'componentOverview.body.Port.troubleshoot.title' })}
            visible
            onCancel={this.handleCancelTroubleshoot}
            footer={[
              <Button key="close" size="small" onClick={this.handleCancelTroubleshoot}>
                {formatMessage({ id: 'button.close' })}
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
