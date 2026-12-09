import {
  Alert,
  Button,
  Col,
  Form,
  Icon,
  Input,
  notification,
  Row,
  Switch,
  Table,
  Tooltip,
  Collapse,
  Tag
} from 'antd';
import { connect } from 'dva';
import React, { Fragment, PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import AddOrEditVolume from '../../components/AddOrEditVolume';
import AddOrEditVMVolume from '../../components/AddOrEditVMVolume';
import AddPort from '../../components/AddPort';
import AddRelationMnt from '../../components/AddRelationMnt';
import AddStorage from '../../components/AddStorage';
import ScrollerX from '../../components/ScrollerX';
import ConfirmModal from '../../components/ConfirmModal';
import EditPortAlias from '../../components/EditPortAlias';
import EnvironmentVariable from '../../components/EnvironmentVariable';
import Port, { PortTable } from '../../components/Port';
import {
  addMnt,
  getMnt
} from '../../services/app';
import appUtil from '../../utils/app';
import globalUtil from '../../utils/global';
import roleUtil from '../../utils/role';
import cookie from '@/utils/cookie';
import { getVolumeTypeShowName } from '../../utils/utils';
import handleAPIError from '../../utils/error';
import styles from './setting.less';
const { Panel } = Collapse;

// 端口
// eslint-disable-next-line react/no-multi-comp
@connect(null, null, null, { withRef: true })
@Form.create()
class Ports extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      showEditAlias: null,
      showDeletePort: null,
      showAddPort: false,
      ports: []
    };
  }
  componentDidMount() {
    this.fetchPorts();
  }

  fetchPorts = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/fetchPorts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      },
      callback: data => {
        this.setState({
          ports: (data && data.list) || []
        });
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleSubmitProtocol = (protocol, port, callback) => {
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/changeProtocol',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        port,
        protocol
      },
      callback: () => {
        this.fetchPorts();
        callback();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  showEditAlias = port => {
    this.setState({ showEditAlias: port });
  };
  hideEditAlias = () => {
    this.setState({ showEditAlias: null });
  };
  handleEditAlias = vals => {
    this.props.dispatch({
      type: 'appControl/editPortAlias',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        port: this.state.showEditAlias.container_port,
        port_alias: vals.alias
      },
      callback: () => {
        this.fetchPorts();
        this.hideEditAlias();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleOpenInner = port => {
    this.props.dispatch({
      type: 'appControl/openPortInner',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        port
      },
      callback: () => {
        this.fetchPorts();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  onCloseInner = port => {
    this.props.dispatch({
      type: 'appControl/closePortInner',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        port
      },
      callback: () => {
        this.fetchPorts();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleOpenOuter = port => {
    this.props.dispatch({
      type: 'appControl/openPortOuter',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        port
      },
      callback: () => {
        this.fetchPorts();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  onCloseOuter = port => {
    this.props.dispatch({
      type: 'appControl/closePortOuter',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        port
      },
      callback: () => {
        this.fetchPorts();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleDeletePort = port => {
    this.setState({ showDeletePort: port });
  };
  cancalDeletePort = () => {
    this.setState({ showDeletePort: null });
  };
  handleSubmitDeletePort = () => {
    this.props.dispatch({
      type: 'appControl/deletePort',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        port: this.state.showDeletePort
      },
      callback: () => {
        this.cancalDeletePort();
        this.fetchPorts();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  showAddPort = () => {
    this.setState({ showAddPort: true });
  };

  onCancelAddPort = () => {
    this.setState({ showAddPort: false });
  };
  handleAddPort = val => {
    this.props.dispatch({
      type: 'appControl/addPort',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        protocol: val.protocol,
        port: val.port
      },
      callback: () => {
        this.onCancelAddPort();
        this.fetchPorts();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  render() {
    const ports = this.state.ports || [];
    const isImageApp = appUtil.isImageApp(this.props.appDetail);
    const isDockerfile = appUtil.isDockerfile(this.props.appDetail);
    return (
      <div>
        <div
          style={{
            textAlign: 'right',
            marginBottom: 12
          }}
        >
          <Button type="default" onClick={this.showAddPort}>
            <Icon type="plus" />
            {formatMessage({ id: 'button.add_port' })}
          </Button>
        </div>
        <div className={styles.ports}>
          {ports.length > 0 && (
            <PortTable showDomain={false}>
              {ports.map(port => {
                return (
                  <Port
                    key={port.ID}
                    rowOnly
                    showOuterUrl={false}
                    showDomain={false}
                    port={port}
                    onDelete={this.handleDeletePort}
                    onEditAlias={this.showEditAlias}
                    onSubmitProtocol={this.handleSubmitProtocol}
                    onOpenInner={this.handleOpenInner}
                    onCloseInner={this.onCloseInner}
                    onOpenOuter={this.handleOpenOuter}
                    onCloseOuter={this.onCloseOuter}
                  />
                );
              })}
            </PortTable>
          )}
          {!ports.length ? (
            <p
              style={{
                textAlign: 'center'
              }}
            >
              {formatMessage({ id: 'componentCheck.advanced.setup.port_manage.btn.null' })}
            </p>
          ) : (
            ''
          )}
        </div>

        {this.state.showEditAlias && (
          <EditPortAlias
            port={this.state.showEditAlias}
            onOk={this.handleEditAlias}
            onCancel={this.hideEditAlias}
          />
        )}
        {this.state.showDeletePort && (
          <ConfirmModal
            title={formatMessage({ id: 'confirmModal.port.delete.title' })}
            desc={formatMessage({ id: 'confirmModal.delete.port.desc' })}
            subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
            onOk={this.handleSubmitDeletePort}
            onCancel={this.cancalDeletePort}
          />
        )}
        {this.state.showAddPort && (
          <AddPort
            isImageApp={isImageApp}
            isDockerfile={isDockerfile}
            extendMethod={this.props.appDetail?.service?.extend_method}
            onCancel={this.onCancelAddPort}
            onOk={this.handleAddPort}
          />
        )}
      </div>
    );
  }
}

// 存储管理
// eslint-disable-next-line react/no-multi-comp
@connect(null, null, null, { withRef: true })
class Mnt extends PureComponent {
  constructor(arg) {
    super(arg);
    this.state = {
      showAddVar: null,
      showAddRelation: false,
      selfPathList: [],
      mntList: [],
      toDeleteMnt: null,
      toDeleteVolume: null,
      volumes: [],
      volumeOpts: []
    };
  }

  componentDidMount() {
    this.fetchVolumeOpts();
    this.loadMntList();
    this.fetchVolumes();
  }
  fetchVolumes = () => {
    this.props.dispatch({
      type: 'appControl/fetchVolumes',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        is_config: false
      },
      callback: data => {
        if (data) {
          this.setState({
            volumes: data.list || []
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  fetchVolumeOpts = () => {
    this.props.dispatch({
      type: 'appControl/fetchVolumeOpts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      },
      callback: data => {
        if (data) {
          this.setState({
            volumeOpts: data.list || []
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  loadMntList = () => {
    getMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appDetail.service.service_alias,
      page: 1,
      page_size: 1000
    }).then(data => {
      if (data) {
        this.setState({
          mntList: data.list || []
        });
      }
    });
  };
  handleAddVar = () => {
    this.setState({
      showAddVar: {
        new: true
      }
    });
  };
  handleCancelAddVar = () => {
    this.setState({ showAddVar: null });
  };
  handleSubmitAddVar = vals => {
    this.props.dispatch({
      type: 'appControl/addVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        ...vals
      },
      callback: () => {
        this.fetchVolumes();
        this.handleCancelAddVar();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  showAddRelation = () => {
    this.setState({ showAddRelation: true });
  };
  handleCancelAddRelation = () => {
    this.setState({ showAddRelation: false });
  };
  handleSubmitAddMnt = mnts => {
    addMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appDetail.service.service_alias,
      body: mnts
    }).then(data => {
      if (data) {
        this.handleCancelAddRelation();
        this.loadMntList();
      }
    });
  };
  onDeleteMnt = mnt => {
    this.setState({ toDeleteMnt: mnt });
  };
  onDeleteVolume = data => {
    this.setState({ toDeleteVolume: data });
  };
  onCancelDeleteVolume = () => {
    this.setState({ toDeleteVolume: null });
  };
  handleDeleteVolume = () => {
    this.props.dispatch({
      type: 'appControl/deleteVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        volume_id: this.state.toDeleteVolume.ID
      },
      callback: () => {
        this.onCancelDeleteVolume();
        this.fetchVolumes();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleDeleteMnt = () => {
    this.props.dispatch({
      type: 'appControl/deleteMnt',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        dep_vol_id: this.state.toDeleteMnt.dep_vol_id
      },
      callback: () => {
        this.cancelDeleteMnt();
        this.loadMntList();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  cancelDeleteMnt = () => {
    this.setState({ toDeleteMnt: null });
  };
  getVolumeTypeShowName = volume_type => {
    const { volumeOpts } = this.state;
    return getVolumeTypeShowName(volumeOpts, volume_type);
  };
  render() {
    const { appDetail } = this.props
    const { volumes, mntList } = this.state;
    const method = appDetail && appDetail.service && appDetail.service.extend_method

    const columns = [
      {
        title: formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.volume_name' }),
        dataIndex: 'volume_name'
      },
      {
        title: formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.volume_path' }),
        dataIndex: 'volume_path'
      },
      {
        title: formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.volume_type' }),
        dataIndex: 'volume_type',
        render: (text, record) => {
          return <span>{this.getVolumeTypeShowName(text)}</span>;
        }
      },
      {
        title: formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.volume_capacity' }),
        dataIndex: 'volume_capacity',
        render: (text, record) => {
          if (text == 0) {
            return <span>{formatMessage({ id: 'appOverview.no_limit' })}</span>;
          }
          return <span>{text}GB</span>;
        }
      },
      // {
      //   title: formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.status' }),
      //   dataIndex: 'status',
      //   render: (text, record) => {
      //     if (text == 'not_bound') {
      //       return <span style={{ color: 'red' }}>{formatMessage({ id: 'status.not_mount' })}</span>;
      //     }
      //     return <span style={{ color: 'green' }}>{formatMessage({ id: 'status.mounted' })}</span>;
      //   }
      // },
      {
        title: formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.action' }),
        dataIndex: 'action',
        render: (val, data) => {
          return (
            <a
              onClick={() => {
                this.onDeleteVolume(data);
              }}
              href="javascript:;"
            >
              {formatMessage({ id: 'button.delete' })}
            </a>
          );
        }
      }
    ];
    return (
      <Fragment>
        <div
          style={{
            textAlign: 'right',
            marginBottom: 12
          }}
        >
          <Button onClick={this.handleAddVar}>
            <Icon type="plus" />
            {formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.btn.add' })}
          </Button>
        </div>
        <Table rowKey={(record, index) => index} pagination={false} dataSource={volumes} columns={columns} />

        {this.state.showAddVar && (
          <AddOrEditVolume
            volumeOpts={this.state.volumeOpts}
            onCancel={this.handleCancelAddVar}
            onSubmit={this.handleSubmitAddVar}
            data={this.state.showAddVar}
            method={method}
          />
        )}
        {this.state.showAddRelation && (
          <AddRelationMnt
            appAlias={this.props.appDetail.service.service_alias}
            onCancel={this.handleCancelAddRelation}
            onSubmit={this.handleSubmitAddMnt}
          />
        )}
        {this.state.toDeleteMnt && (
          <ConfirmModal
            title={formatMessage({ id: 'confirmModal.umount.dalete.title' })}
            desc={formatMessage({ id: 'confirmModal.delete.umount.desc' })}
            onCancel={this.cancelDeleteMnt}
            onOk={this.handleDeleteMnt}
          />
        )}
        {this.state.toDeleteVolume && (
          <ConfirmModal
            title={formatMessage({ id: 'confirmModal.path.delete.title' })}
            desc={formatMessage({ id: 'confirmModal.delete.path.desc' })}
            onCancel={this.onCancelDeleteVolume}
            onOk={this.handleDeleteVolume}
          />
        )}
      </Fragment>
    );
  }
}
// 配置文件
// eslint-disable-next-line react/no-multi-comp
@connect(null, null, null, { withRef: true })
class ConfigFiles extends PureComponent {
  constructor(arg) {
    super(arg);
    this.state = {
      volumes: [],
      showAddVars: null,
      editor: null,
      toDeleteMnt: null,
      toDeleteVolume: null
    };
  }
  componentDidMount() {
    this.fetchVolumes();
    this.fetchBaseInfo();
  }

  fetchVolumes = () => {
    this.props.dispatch({
      type: 'appControl/fetchVolumes',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        is_config: true
      },
      callback: data => {
        if (data) {
          this.setState({
            volumes: data.list || []
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  fetchBaseInfo = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/fetchBaseInfo',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  onDeleteVolume = data => {
    this.setState({ toDeleteVolume: data });
  };
  onCancelDeleteVolume = () => {
    this.setState({ toDeleteVolume: null });
  };
  onEditVolume = data => {
    this.setState({ showAddVars: data, editor: data });
  };
  handleAddVars = () => {
    this.setState({
      showAddVars: {
        new: true
      }
    });
  };
  handleCancelAddVars = () => {
    this.setState({ showAddVars: null, editor: null });
  };
  handleSubmitAddVars = vals => {
    const { editor } = this.state;
    if (editor) {
      this.props.dispatch({
        type: 'appControl/editorVolume',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: this.props.appDetail.service.service_alias,
          new_volume_path: vals.volume_path,
          new_file_content: vals.file_content,
          mode: vals.mode,
          ID: editor.ID
        },
        callback: res => {
          if (res && res.status_code === 200) {
            this.fetchVolumes();
            this.handleCancelAddVars();
            notification.success({ message: formatMessage({ id: 'notification.success.edit' }) });
          }
        },
        handleError: err => {
          handleAPIError(err);
        }
      });
    } else {
      this.props.dispatch({
        type: 'appControl/addVolume',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: this.props.appDetail.service.service_alias,
          ...vals
        },
        callback: res => {
          if (res && res.status_code === 200) {
            this.fetchVolumes();
            this.handleCancelAddVars();
            notification.success({ message: formatMessage({ id: 'notification.success.add' }) });
          }
        },
        handleError: err => {
          handleAPIError(err);
        }
      });
    }
  };
  handleDeleteVolume = () => {
    this.props.dispatch({
      type: 'appControl/deleteVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        volume_id: this.state.toDeleteVolume.ID
      },
      callback: res => {
        if (res && res.status_code === 200) {
          notification.success({ message: formatMessage({ id: 'notification.success.delete' }) });
          this.onCancelDeleteVolume();
          this.fetchVolumes();
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  render() {
    const { appDetail } = this.props;
    const { volumes } = this.state;
    const language = appUtil.getLanguage(appDetail);
    return (
      <div>
        <div>
          <div
            style={{
              textAlign: 'right',
              marginBottom: 12
            }}
          >
            <Button onClick={this.handleAddVars}>
              <Icon type="plus" />
              <FormattedMessage id='componentOverview.body.tab.env.setting.add' />
            </Button>
          </div>
          <ScrollerX sm={650}>
            <Table
              pagination={false}
              rowKey={(record, index) => index}
              columns={[
                {
                  title: formatMessage({ id: 'componentOverview.body.tab.env.setting.volume_name' }),
                  dataIndex: 'volume_name'
                },
                {
                  title: formatMessage({ id: 'componentOverview.body.tab.env.setting.volume_path' }),
                  dataIndex: 'volume_path'
                },
                {
                  title: formatMessage({ id: 'componentOverview.body.tab.env.setting.mode' }),
                  dataIndex: 'mode'
                },
                {
                  title: formatMessage({ id: 'componentOverview.body.tab.env.setting.action' }),
                  dataIndex: 'action',
                  render: (v, data) => (
                    <div>
                      <a
                        onClick={() => {
                          this.onDeleteVolume(data);
                        }}
                        href="javascript:;"
                      >
                        <FormattedMessage id='componentOverview.body.tab.env.setting.delete' />
                      </a>
                      <a
                        onClick={() => {
                          this.onEditVolume(data);
                        }}
                        href="javascript:;"
                      >
                        <FormattedMessage id='componentOverview.body.tab.env.setting.edit' />
                      </a>
                    </div>
                  )
                }
              ]}
              dataSource={volumes}
            />
          </ScrollerX>
        </div>
        {this.state.showAddVars && (
          <AddStorage
            appBaseInfo={this.props.appBaseInfo}
            onCancel={this.handleCancelAddVars}
            onSubmit={this.handleSubmitAddVars}
            data={this.state.showAddVars}
            editor={this.state.editor}
            {...this.props}
          />
        )}
        {this.state.toDeleteVolume && (
          <ConfirmModal
            title={<FormattedMessage id='confirmModal.deldete.configurationFile.title' />}
            desc={<FormattedMessage id='confirmModal.deldete.configurationFile.desc' />}
            onCancel={this.onCancelDeleteVolume}
            onOk={this.handleDeleteVolume}
          />
        )}
      </div>
    );
  }
}

// 虚拟机存储管理
// eslint-disable-next-line react/no-multi-comp
@connect(null, null, null, { withRef: true })
class VmMnt extends PureComponent {
  constructor(arg) {
    super(arg);
    this.state = {
      showAddVar: null,
      showAddRelation: false,
      selfPathList: [],
      mntList: [],
      toDeleteMnt: null,
      toDeleteVolume: null,
      volumes: [],
      volumeOpts: [],
      vmDiskDraft: [],
      vmDiskChanged: false,
      vmDiskSaving: false
    };
  }

  componentDidMount() {
    this.fetchVolumeOpts();
    this.loadMntList();
    this.fetchVMDiskLayout();
  }
  fetchVMDiskLayout = () => {
    this.props.dispatch({
      type: 'appControl/fetchVMDiskLayout',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      },
      callback: data => {
        if (data) {
          this.setState({
            vmDiskDraft: data.list || [],
            vmDiskChanged: false
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  fetchVolumeOpts = () => {
    this.props.dispatch({
      type: 'appControl/fetchVolumeOpts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      },
      callback: data => {
        if (data) {
          const volumeOpts = data.list || [];
          this.setState({
            volumeOpts
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  loadMntList = () => {
    getMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appDetail.service.service_alias,
      page: 1,
      page_size: 1000
    }).then(data => {
      if (data) {
        this.setState({
          mntList: data.list || []
        });
      }
    });
  };
  handleAddVar = () => {
    this.setState({
      showAddVar: {
        new: true
      }
    });
  };
  handleCancelAddVar = () => {
    this.setState({ showAddVar: null });
  };
  handleSubmitAddVar = vals => {
    if (vals.source_kind === 'container_disk') {
      const image = `${vals.image || ''}`.trim();
      const volumeName = `${vals.volume_name || ''}`.trim();
      this.updateVmDiskDraft(current => current.concat([{
        disk_key: volumeName,
        disk_name: volumeName,
        disk_role: 'data',
        device_type: 'cdrom',
        device_path: '/cdrom',
        source_kind: 'container_disk',
        image,
        deletable: true,
        status: 'ready'
      }]));
      this.handleCancelAddVar();
      return;
    }
    this.props.dispatch({
      type: 'appControl/addVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        ...vals
      },
      callback: () => {
        this.fetchVMDiskLayout();
        this.handleCancelAddVar();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  showAddRelation = () => {
    this.setState({ showAddRelation: true });
  };
  handleCancelAddRelation = () => {
    this.setState({ showAddRelation: false });
  };
  handleSubmitAddMnt = mnts => {
    addMnt({
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appDetail.service.service_alias,
      body: mnts
    }).then(data => {
      if (data) {
        this.handleCancelAddRelation();
        this.loadMntList();
      }
    });
  };
  onDeleteMnt = mnt => {
    this.setState({ toDeleteMnt: mnt });
  };
  onDeleteVolume = data => {
    if (data.source_kind === 'installer_media') {
      this.removeInstallerDisk(data.disk_key);
    } else if (data.source_kind === 'container_disk') {
      this.removeContainerDisk(data.disk_key);
    } else if (data.disk_key === 'disk' || data.disk_role === 'root') {
      notification.warning({ message: formatMessage({ id: 'notification.warn.vm_system_disk_cannot_delete' }) });
    } else {
      this.setState({ toDeleteVolume: data });
    }
  };
  onCancelDeleteVolume = () => {
    this.setState({ toDeleteVolume: null });
  };
  handleDeleteVolume = () => {
    this.props.dispatch({
      type: 'appControl/deleteVolume',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        volume_id: this.state.toDeleteVolume.ID
      },
      callback: () => {
        this.onCancelDeleteVolume();
        this.fetchVMDiskLayout();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleDeleteMnt = () => {
    this.props.dispatch({
      type: 'appControl/deleteMnt',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        dep_vol_id: this.state.toDeleteMnt.dep_vol_id
      },
      callback: () => {
        this.cancelDeleteMnt();
        this.loadMntList();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  cancelDeleteMnt = () => {
    this.setState({ toDeleteMnt: null });
  };
  getVolumeTypeShowName = volume_type => {
    const { volumeOpts } = this.state;
    return getVolumeTypeShowName(volumeOpts, volume_type);
  };
  handleMountFormat = (key) => {
    const obj = {
      '/lun': 'LUN',
      '/disk': '磁盘',
      '/cdrom': '光盘',
      '/filesystems': '文件系统',
    }
    return obj[key] || '-'
  }
  getVmDiskDevicePath = record => {
    if (record && record.device_path) {
      return record.device_path;
    }
    if (record && record.device_type) {
      return `/${record.device_type}`;
    }
    return record && record.volume_path;
  }
  handleVmDiskSource = sourceKind => {
    const sourceMap = {
      volume: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource.volume' }),
      installer_media: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource.installer' }),
      container_disk: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource.containerDisk' })
    };
    return sourceMap[sourceKind] || '-';
  };
  getVmDiskDraft = () => {
    const { vmDiskDraft = [] } = this.state;
    return vmDiskDraft.map((item, index) => ({
      ...item,
      order_index: index,
      boot: index === 0
    }));
  };
  updateVmDiskDraft = updater => {
    const current = this.getVmDiskDraft();
    const next = updater(current).map((item, index) => ({
      ...item,
      order_index: index,
      boot: index === 0
    }));
    this.setState({
      vmDiskDraft: next,
      vmDiskChanged: true
    });
  };
  moveVmDisk = (index, offset) => {
    this.updateVmDiskDraft(current => {
      const targetIndex = index + offset;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }
      const next = [...current];
      const currentItem = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = currentItem;
      return next;
    });
  };
  removeInstallerDisk = diskKey => {
    this.updateVmDiskDraft(current =>
      current.filter(item => !(item.disk_key === diskKey && item.source_kind === 'installer_media'))
    );
  };
  removeContainerDisk = diskKey => {
    this.updateVmDiskDraft(current =>
      current.filter(item => !(item.disk_key === diskKey && item.source_kind === 'container_disk'))
    );
  };
  handleSaveVmDiskLayout = () => {
    const disks = this.getVmDiskDraft().map(item => ({
      disk_key: item.disk_key,
      disk_name: item.disk_name,
      disk_role: item.disk_role,
      device_type: item.device_type,
      source_kind: item.source_kind,
      image: item.image,
      order_index: item.order_index,
      boot: item.boot
    }));
    this.setState({ vmDiskSaving: true });
    this.props.dispatch({
      type: 'appControl/updateVMDiskLayout',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        disks
      },
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'componentOverview.body.tab.overview.vmRuntimeSaveSuccess' })
        });
        this.setState({
          vmDiskSaving: false,
          vmDiskChanged: false
        });
        this.fetchVMDiskLayout();
      },
      handleError: err => {
        this.setState({ vmDiskSaving: false });
        handleAPIError(err);
      }
    });
  };
  render() {
    const { vmDiskChanged, vmDiskSaving } = this.state;

    const columns = [
      {
        title: formatMessage({ id: 'Vm.createVm.Storagename' }),
        dataIndex: 'disk_name',
        render: (text, record) => (
          <span>
            {text}
            {record.boot ? (
              <span style={{ color: globalUtil.getPublicColor(), marginLeft: 8 }}>
                ({formatMessage({ id: 'componentOverview.body.mnt.vmDiskBoot' })})
              </span>
            ) : null}
          </span>
        )
      },
      {
        title: formatMessage({ id: 'Vm.createVm.Storagetype' }),
        dataIndex: 'volume_path',
        render: (_, record) => <span>{this.handleMountFormat(this.getVmDiskDevicePath(record))}</span>
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.vmDiskSource' }),
        dataIndex: 'source_kind',
        render: text => <span>{this.handleVmDiskSource(text)}</span>
      },
      {
        title: formatMessage({ id: 'componentOverview.body.AddVolumes.image' }),
        dataIndex: 'image',
        render: text => <span>{text || '-'}</span>
      },
      {
        title: formatMessage({ id: 'componentOverview.body.mnt.vmDiskOrder' }),
        dataIndex: 'order_index',
        render: (_, __, index) => <span>{index + 1}</span>
      },
      {
        title: formatMessage({ id: 'Vm.createVm.capacity' }),
        dataIndex: 'volume_capacity',
        render: (text, record) => {
          if (record.source_kind === 'container_disk' || record.source_kind === 'installer_media') {
            return <span>-</span>;
          }
          if (text == 0 || text === undefined || text === null) {
            return <span>{formatMessage({ id: 'appOverview.no_limit' })}</span>;
          }
          return <span>{text}GB</span>;
        }
      },
      {
        title: formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.volume_type' }),
        dataIndex: 'volume_type',
        render: (text, record) => (
          <span>{record.source_kind === 'container_disk' || record.source_kind === 'installer_media' ? '-' : this.getVolumeTypeShowName(text)}</span>
        )
      },
      {
        title: formatMessage({ id: 'Vm.createVm.handle' }),
        dataIndex: 'action',
        render: (val, data, index) => {
          return (
            <span>
              <a
                onClick={() => this.moveVmDisk(index, -1)}
                href="javascript:;"
                style={{ marginRight: 8, color: index === 0 ? '#999' : '' }}
              >
                ↑
              </a>
              <a
                onClick={() => this.moveVmDisk(index, 1)}
                href="javascript:;"
                style={{ marginRight: 8, color: index === this.getVmDiskDraft().length - 1 ? '#999' : '' }}
              >
                ↓
              </a>
              <a
                onClick={() => {
                  this.onDeleteVolume(data);
                }}
                href="javascript:;"
              >
                {formatMessage({ id: 'button.delete' })}
              </a>
            </span>
          );
        }
      }
    ];
    return (
      <Fragment>
        <div
          style={{
            textAlign: 'right',
            marginBottom: 12
          }}
        >
          <Button
            type="primary"
            onClick={this.handleSaveVmDiskLayout}
            loading={vmDiskSaving}
            disabled={!vmDiskChanged}
            style={{ marginRight: 8 }}
          >
            {formatMessage({ id: 'button.save' })}
          </Button>
          <Button onClick={this.handleAddVar}>
            <Icon type="plus" />
            {formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.btn.add' })}
          </Button>
        </div>
        {this.state.volumeOpts.length === 0 ? (
          <Alert
            showIcon
            message={formatMessage({ id: 'Vm.createVm.noLiveMigrationStorage' })}
            description={formatMessage({ id: 'Vm.createVm.noLiveMigrationStorageHint' })}
            type="warning"
            style={{ marginBottom: 16 }}
          />
        ) : null}
        <Alert
          showIcon
          message={formatMessage({ id: 'componentOverview.body.tab.overview.vmRuntimeSaveTip' })}
          type="info"
          style={{ marginBottom: 16 }}
        />
        <Table
          pagination={false}
          rowKey={(record, index) => index}
          dataSource={this.getVmDiskDraft()}
          columns={columns}
        />

        {this.state.showAddVar && (
          <AddOrEditVMVolume
            volumeOpts={this.state.volumeOpts}
            onCancel={this.handleCancelAddVar}
            onSubmit={this.handleSubmitAddVar}
            data={this.state.showAddVar}
          />
        )}
        {this.state.toDeleteVolume && (
          <ConfirmModal
            title={formatMessage({ id: 'confirmModal.path.delete.title' })}
            desc={formatMessage({ id: 'confirmModal.delete.path.desc' })}
            onCancel={this.onCancelDeleteVolume}
            onOk={this.handleDeleteVolume}
          />
        )}
      </Fragment>
    );
  }
}
// eslint-disable-next-line react/no-multi-comp
@connect(
  ({ teamControl }) => ({
    currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo
  }),
  null,
  null,
  {
    withRef: true
  }
)
export default class Index extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      // componentPermissions: this.handlePermissions('queryComponentInfo'),
      type: 'deploy',
      language: cookie.get('language') === 'zh-CN' ? true : false,
      portsData: [],
      volumesData: [],
      mntDataList: [],
      innerEnvsList: [],
      isPortFlag: false,
      isVolumesFlag: false,
      isMntFlag: false,
      isInnerEnvsFlag: false,
      activeKeyPort: true,
      activeKeyVolume: true,
      activeKeyEnv: true,
      activeKeyMnt: true,
      iconPort: false,
      iconVolume: false,
      iconEnv: false,
      iconMnt: false,
      sourceCodeDetection: false,
      showCodeScanPlugin: window.sessionStorage.getItem('showCodeScanPlugin') === 'true'
    };
  }
  componentDidMount() {
    if (this.state.showCodeScanPlugin && this.props.appDetail?.service?.service_source === 'source_code') {
      this.getSourceCodeDetection();
    }
    this.handleFetchPorts();
    this.handleFetchVolumes();
    this.handleLoadMntList();
    this.handleFetchInnerEnvs();
  }
  getSourceCodeDetection = () => {

    const { dispatch, appDetail } = this.props;
    dispatch({
      type: 'appControl/getSourceCodeScanStatus',
      payload: {
        regionID: globalUtil.getCurrRegionName(),
        component_id: appDetail.service.service_alias,
        pluginName: 'rainbond-sourcescan'
      },
      callback: data => {
        if (typeof data?.enabled !== 'boolean') {
          this.setState({ showCodeScanPlugin: false, sourceCodeDetection: false });
          return;
        }
        this.setState({
          sourceCodeDetection: data.enabled
        })
      },
      handleError: () => {
        this.setState({ showCodeScanPlugin: false, sourceCodeDetection: false });
      }
    });
  }
  handlePermissions = type => {
    const { currentTeamPermissionsInfo } = this.props;
    return roleUtil.querySpecifiedPermissionsInfo(
      currentTeamPermissionsInfo,
      type
    );
  };
  handleFetchPorts = (isFlag) => {
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/fetchPorts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      },
      callback: data => {
        this.setState({
          portsData: (data && data.list) || [],
          isPortFlag: true
        });
        if (!isFlag) {
          this.setState({
            iconPort: data && data.list.length > 0
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleFetchVolumes = (isFlag) => {
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/fetchVolumes',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        is_config: true
      },
      callback: data => {
        if (data) {
          this.setState({
            volumesData: data.list || [],
            isVolumesFlag: true
          });
          if (!isFlag) {
            this.setState({
              iconVolume: data && data.list.length > 0
            });
          }
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleLoadMntList = (isFlag) => {
    const method = this.props.appDetail && this.props.appDetail.service && this.props.appDetail.service.extend_method;
    const dispatchType = method == 'vm' ? 'appControl/fetchVMDiskLayout' : 'appControl/fetchVolumes';
    const payload = method == 'vm'
      ? {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      }
      : {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias,
        is_config: false
      };
    this.props.dispatch({
      type: dispatchType,
      payload,
      callback: data => {
        const list = (data && data.list) || [];
        this.setState({
          mntDataList: list,
          isMntFlag: true
        });
        if (!isFlag) {
          this.setState({
            iconMnt: list.length > 0
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  handleFetchInnerEnvs = (isFlag) => {
    const { dispatch } = this.props;

    const obj = {
      team_name: globalUtil.getCurrTeamName(),
      app_alias: this.props.appDetail.service.service_alias,
      page: 1,
      page_size: 5,
      env_name: ''
    };
    dispatch({
      type: 'appControl/fetchInnerEnvs',
      payload: obj,
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            innerEnvsList: res.list,
            isInnerEnvsFlag: true
          });
          if (!isFlag) {
            this.setState({
              iconEnv: res && res.list.length > 0
            });
          }
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  genExtraPort = (key) => {
    return (
      <span style={{ color: globalUtil.getPublicColor(), fontWeight: '600' }}>{key ? formatMessage({ id: 'button.fold' }) : formatMessage({ id: 'button.config' })}</span>
    )
  }

  genExtraVolume = (key) => {
    return (
      <span style={{ color: globalUtil.getPublicColor(), fontWeight: '600' }}>{key ? formatMessage({ id: 'button.fold' }) : formatMessage({ id: 'button.config' })}</span>
    )
  }

  genExtraEnv = (key) => {
    return (
      <span style={{ color: globalUtil.getPublicColor(), fontWeight: '600' }}>{key ? formatMessage({ id: 'button.fold' }) : formatMessage({ id: 'button.config' })}</span>
    )
  }

  genExtraMnt = (key) => {
    return (
      <span style={{ color: globalUtil.getPublicColor(), fontWeight: '600' }}>{key ? formatMessage({ id: 'button.fold' }) : formatMessage({ id: 'button.config' })}</span>
    )
  }

  callbackPort = (e) => {
    this.setState({
      activeKeyPort: e.length,
      iconPort: true
    })
    if (!e.length) {
      this.setState({
        iconPort: false,
      })
      this.handleFetchPorts(true)
    }
  }
  callbackVolume = (e) => {
    this.setState({
      activeKeyVolume: e.length,
      iconVolume: true
    })
    if (!e.length) {
      this.setState({
        iconVolume: false,
      })
      this.handleFetchVolumes(true)
    }
  }
  callbackEnv = (e) => {
    this.setState({
      activeKeyEnv: e.length,
      iconEnv: true
    })
    if (!e.length) {
      this.setState({
        iconEnv: false,
      })
      this.handleFetchInnerEnvs(true)
    }
  }
  callbackMnt = (e) => {
    this.setState({
      activeKeyMnt: e.length,
      iconMnt: true
    })
    if (!e.length) {
      this.setState({
        iconMnt: false,
      })
      this.handleLoadMntList(true)
    }
  }
  handleSourceCodeDetectionChange = (checked) => {
    const { dispatch, appDetail } = this.props;
    const url = checked ? 'appControl/enableSourceCodeScan' : 'appControl/disableSourceCodeScan'
    dispatch({
      type: url,
      payload: {
        regionID: globalUtil.getCurrRegionName(),
        component_id: appDetail.service.service_alias,
        component_name: appDetail.service.service_cname,
        pluginName: 'rainbond-sourcescan'
      },
      callback: data => {
        notification.success({ message: formatMessage({ id: checked ? 'enterpriseColony.source_code_detection.enabled_success' : 'enterpriseColony.source_code_detection.disabled_success' }) });
        this.setState({
          sourceCodeDetection: checked
        });
      },
      handleError: err => {
        handleAPIError(err);
      }
    })

  }
  render() {
    const { appDetail } = this.props;
    const {
      type,
      // componentPermissions: { isEnv, isRely, isStorage, isPort },
      language,
      portsData,
      volumesData,
      mntDataList,
      innerEnvsList,
      isPortFlag,
      isVolumesFlag,
      isMntFlag,
      isInnerEnvsFlag,
      activeKeyPort,
      activeKeyVolume,
      activeKeyEnv,
      activeKeyMnt,
      iconPort,
      iconVolume,
      iconEnv,
      iconMnt,
      sourceCodeDetection,
      showCodeScanPlugin
    } = this.state;
    const isEnv = true;
    const isRely = true;
    const isStorage = true;
    const isPort = true;
    const method = appDetail && appDetail.service && appDetail.service.extend_method
    const service_source = appDetail && appDetail.service && appDetail.service.service_source;
    return (
      <div>
        <div
          style={{
            overflow: 'hidden'
          }}
        >
          <div
            className={styles.content}
            style={{
              overflow: 'hidden',
              marginBottom: 40
            }}
          >
            {isPortFlag &&
              <Collapse onChange={this.callbackPort} defaultActiveKey={portsData.length > 0 ? 'port' : ''} expandIconPosition='right'>
                <Panel
                  header={
                    <span className={styles.spanBox}>
                      <span className={styles.panelTitle} style={{ color: portsData.length > 0 ? globalUtil.getPublicColor('rbd-content-color') : globalUtil.getPublicColor('rbd-content-color-secondary') }}>{formatMessage({ id: 'enterpriseColony.import.recognition.port' })}</span>
                      <span className={styles.panelSpan}>
                        <Tooltip title={formatMessage({ id: 'enterpriseColony.import.recognition.port.desc' })}>
                          {formatMessage({ id: 'enterpriseColony.import.recognition.port.desc' })}
                        </Tooltip>
                      </span>
                      {!activeKeyPort && portsData.length > 0 &&
                        <span className={styles.spanList}>
                          {formatMessage({ id: 'enterpriseColony.import.recognition.port.info' })}&nbsp;&nbsp;
                          {portsData.map((item => {
                            return <span>
                              <Tag color={globalUtil.getPublicColor()}>{item.container_port}</Tag>
                            </span>
                          }))}
                        </span>}
                    </span>}
                  key="port"
                  extra={this.genExtraPort(iconPort)}
                  showArrow={false}
                >
                  <Ports appDetail={appDetail} />
                </Panel>
              </Collapse>}
            {isVolumesFlag && method !== 'vm' &&
              <Collapse style={{ marginTop: '40px' }} onChange={this.callbackVolume} defaultActiveKey={volumesData.length > 0 ? 'volume' : ''} expandIconPosition='right'>
                <Panel
                  header={
                    <span>
                      <span className={styles.panelTitle} style={{ color: volumesData.length > 0 ? globalUtil.getPublicColor('rbd-content-color') : globalUtil.getPublicColor('rbd-content-color-secondary') }}>{formatMessage({ id: 'enterpriseColony.import.recognition.tabs.configFiles' })}</span>
                      <span className={styles.panelSpan}>
                        <Tooltip title={formatMessage({ id: 'enterpriseColony.import.recognition.tabs.configFiles.desc' })}>
                          {formatMessage({ id: 'enterpriseColony.import.recognition.tabs.configFiles.desc' })}
                        </Tooltip>
                      </span>
                      {!activeKeyVolume && volumesData.length > 0 &&
                        <span className={styles.spanList}>
                          {formatMessage({ id: 'enterpriseColony.import.recognition.tabs.configFiles.name' })}&nbsp;&nbsp;
                          {volumesData.map((item => {
                            return <span>
                              <Tag color={globalUtil.getPublicColor()}>{item.volume_name}</Tag>
                            </span>
                          }))}
                        </span>}
                    </span>}
                  extra={this.genExtraVolume(iconVolume)}
                  showArrow={false}
                  key="volume"
                >
                  <ConfigFiles appDetail={appDetail} />
                </Panel>
              </Collapse>
            }
            {isInnerEnvsFlag && method !== 'vm' &&
              <Collapse style={{ marginTop: '40px' }} onChange={this.callbackEnv} defaultActiveKey={innerEnvsList.length > 0 ? 'env' : ''} expandIconPosition='right'>
                <Panel
                  header={
                    <span>
                      <span className={styles.panelTitle} style={{ color: innerEnvsList.length > 0 ? globalUtil.getPublicColor('rbd-content-color') : globalUtil.getPublicColor('rbd-content-color-secondary') }}>{formatMessage({ id: 'appPublish.shop.pages.title.environment_variable' })}</span>
                      <span className={styles.panelSpan}>
                        <Tooltip title={formatMessage({ id: 'appPublish.shop.pages.title.environment_variable.desc' })}>
                          {formatMessage({ id: 'appPublish.shop.pages.title.environment_variable.desc' })}
                        </Tooltip>
                      </span>
                      {!activeKeyEnv && innerEnvsList.length > 0 &&
                        <span className={styles.spanList}>
                          {formatMessage({ id: 'appPublish.shop.pages.title.environment_variable.name' })}&nbsp;&nbsp;
                          {innerEnvsList.map((item => {
                            return <span>
                              <Tag color={globalUtil.getPublicColor()}>{item.attr_name}</Tag>
                            </span>
                          }))}
                        </span>}
                    </span>}
                  key="env"
                  extra={this.genExtraEnv(iconEnv)}
                  showArrow={false}
                >
                  {isEnv && (
                    <EnvironmentVariable
                      isConfigPort={true}
                      title={formatMessage({ id: 'componentCheck.advanced.setup.environment_variable.title' })}
                      type="Inner"
                      appAlias={appDetail.service.service_alias}
                    />
                  )}
                </Panel>
              </Collapse>
            }

            {isMntFlag &&
              <Collapse style={{ marginTop: '40px' }} onChange={this.callbackMnt} defaultActiveKey={mntDataList.length > 0 ? 'mnt' : ''} expandIconPosition='right'>
                <Panel
                  header={
                    <span>
                      <span className={styles.panelTitle} style={{ color: mntDataList.length > 0 ? globalUtil.getPublicColor('rbd-content-color') : globalUtil.getPublicColor('rbd-content-color-secondary') }}>{formatMessage({ id: 'componentCheck.advanced.setup.storage_config.title' })}</span>
                      <span className={styles.panelSpan}>
                        <Tooltip title={formatMessage({ id: 'componentCheck.advanced.setup.storage_config.desc' })}>
                          {formatMessage({ id: 'componentCheck.advanced.setup.storage_config.desc' })}
                        </Tooltip>
                      </span>
                      {!activeKeyMnt && mntDataList.length > 0 &&
                        <span className={styles.spanList}>
                          {formatMessage({ id: 'componentCheck.advanced.setup.storage_config.name' })}&nbsp;&nbsp;
                          {mntDataList.map((item => {
                            return <span>
                              <Tag color={globalUtil.getPublicColor()}>{item.volume_name || item.disk_name || item.disk_key}</Tag>
                            </span>
                          }))}
                        </span>}
                    </span>}
                  key="mnt"
                  extra={this.genExtraMnt(iconMnt)}
                  showArrow={false}
                >

                  {isStorage &&
                    <>
                      {method == 'vm' ? <VmMnt appDetail={appDetail} /> : <Mnt appDetail={appDetail} />}
                    </>
                  }
                </Panel>
              </Collapse>
            }
            {service_source === 'source_code' && showCodeScanPlugin && (
              <div
                style={{
                  marginTop: '40px',
                  borderRadius: '12px',
                  background: '#f2f4f7'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 36px 12px 12px',
                    cursor: 'default'
                  }}
                >
                  <span>
                    <span className={styles.panelTitle} style={{ color: globalUtil.getPublicColor('rbd-content-color-secondary') }}>
                      {formatMessage({ id: 'componentCheck.advanced.setup.source_code_detection.title' })}
                    </span>
                    <span className={styles.panelSpan}>
                      <Tooltip title={formatMessage({ id: 'componentCheck.advanced.setup.source_code_detection.desc' })}>
                        {formatMessage({ id: 'componentCheck.advanced.setup.source_code_detection.desc' })}
                      </Tooltip>
                    </span>
                  </span>
                  <Switch
                    checked={sourceCodeDetection}
                    onChange={this.handleSourceCodeDetectionChange}
                  />
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    );
  }
}
