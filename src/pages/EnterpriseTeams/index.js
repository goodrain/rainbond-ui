/* eslint-disable consistent-return */
/* eslint-disable array-callback-return */
/* eslint-disable no-underscore-dangle */
/* eslint-disable no-unused-expressions */
/* eslint-disable react/sort-comp */
/* eslint-disable camelcase */
import {
  Button,
  Divider,
  Dropdown,
  Icon,
  Input,
  Menu,
  notification,
  Table,
  Spin,
  Modal,
  Alert,
  Form,
  InputNumber
} from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import React, { PureComponent } from 'react';
import ConfirmModal from '../../components/ConfirmModal';
import CreateTeam from '../../components/CreateTeam';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import userUtil from '../../utils/user';
import pageheaderSvg from '@/utils/pageHeaderSvg';
import cookie from '../../utils/cookie';
import globalUtil from '../../utils/global';
import styles from './index.less';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import pluginUtile from '../../utils/pulginUtils';
import TeamMemberDrawer from './components/TeamMemberDrawer';
import UsersPanel from './components/UsersPanel';

const { Search } = Input;

const resolveActiveTab = location => {
  const queryTab = location && location.query && location.query.tab;
  if (queryTab === 'users') {
    return 'users';
  }
  const search = (location && location.search) || '';
  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('tab') === 'users') {
      return 'users';
    }
  }
  return 'teams';
};

@Form.create()
@connect(({ user, global, region }) => ({
  user: user.currentUser,
  pluginsList: global.pluginsList,
  cluster_info: region.cluster_info
}))
export default class EnterpriseTeams extends PureComponent {
  constructor(props) {
    super(props);
    const { user, location } = this.props;
    const adminer = userUtil.isCompanyAdmin(user);
    this.state = {
      activeTab: resolveActiveTab(location),
      usersRefreshKey: 0,
      teamList: [],
      showAddTeam: false,
      exitTeamName: '',
      enterpriseTeamsLoading: false,
      adminer,
      showDelTeam: false,
      page: 1,
      page_size: 10,
      name: '',
      total: 1,
      delTeamLoading: false,
      initShow: false,
      searchConfig: false,
      language: cookie.get('language') === 'zh-CN',
      showEnterprisePlugin: false,
      activeMemberTeam: null
    };
  }

  componentDidMount() {
    const { adminer } = this.state;
    const { dispatch } = this.props;
    if (!adminer) {
      dispatch(routerRedux.push('/'));
      return;
    }
    this.load();
    this.isShowEnterprisePlugin();
  }

  componentDidUpdate(prevProps) {
    const prevSearch = prevProps.location && prevProps.location.search;
    const nextSearch = this.props.location && this.props.location.search;
    if (prevSearch !== nextSearch) {
      const nextTab = resolveActiveTab(this.props.location);
      if (nextTab !== this.state.activeTab) {
        this.setState({ activeTab: nextTab });
      }
    }
  }

  handleTabChange = key => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    this.setState({ activeTab: key });
    const targetUrl =
      key === 'users'
        ? `/enterprise/${eid}/teams?tab=users`
        : `/enterprise/${eid}/teams`;
    dispatch(routerRedux.replace(targetUrl));
  };

  isShowEnterprisePlugin = () => {
    const { dispatch, cluster_info } = this.props;
    const clusters = Array.isArray(cluster_info) ? cluster_info : [];
    clusters.forEach(item => {
      dispatch({
        type: 'global/getPluginList',
        payload: {
          enterprise_id: globalUtil.getCurrEnterpriseId(),
          region_name: item.region_name
        },
        callback: res => {
          if (res && res.list) {
            const showEnterprisePlugin = pluginUtile.isInstallEnterprisePlugin(res.list);
            if (showEnterprisePlugin) {
              this.setState({
                showEnterprisePlugin: true
              });
            }
          }
        },
        handleError: () => {
          this.setState({ plugins: {}, loading: false });
        }
      });
    });
  };

  onPageChangeTeam = (page, pageSize) => {
    this.setState({ page, page_size: pageSize }, () => {
      this.getEnterpriseTeams();
    });
  };

  getEnterpriseTeams = () => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    const { page, page_size, name } = this.state;
    dispatch({
      type: 'global/fetchEnterpriseTeams',
      payload: {
        page,
        page_size,
        enterprise_id: eid,
        name
      },
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            total: (res.bean && res.bean.total_count) || 1,
            initShow: this.state.searchConfig
              ? false
              : res.bean.total_count === 0,
            teamList: (res.bean && res.bean.list) || [],
            enterpriseTeamsLoading: false,
            searchConfig: false
          });
        }
      }
    });
  };

  load = () => {
    this.getEnterpriseTeams();
  };

  handleSearchTeam = name => {
    this.setState(
      {
        page: 1,
        name,
        searchConfig: true
      },
      () => {
        this.getEnterpriseTeams();
      }
    );
  };

  handleCreateTeam = values => {
    this.props.dispatch({
      type: 'teamControl/createTeam',
      payload: values,
      callback: res => {
        const { response_data } = res || {};
        if (response_data && response_data.code) {
          if (response_data.code === 400) {
            notification.warning({ message: response_data.msg_show });
          } else {
            notification.success({ message: response_data.msg_show });
          }
        }
        this.load();
        this.cancelCreateTeam();
      }
    });
  };

  onAddTeam = () => {
    this.setState({ showAddTeam: true });
  };

  cancelCreateTeam = () => {
    this.setState({ showAddTeam: false, initShow: false });
  };

  showCloseAllComponent = exitTeamName => {
    this.setState({ showCloseAllComponent: true, exitTeamName });
  };

  hideCloseAllComponent = () => {
    this.setState({ showCloseAllComponent: false, exitTeamName: '' });
  };

  showDelTeam = exitTeamName => {
    this.setState({ showDelTeam: true, exitTeamName });
  };

  hideDelTeam = () => {
    this.setState({ showExitTeam: false, showDelTeam: false });
  };

  openTeamMembersDrawer = team => {
    this.setState({ activeMemberTeam: team });
  };

  closeTeamMembersDrawer = () => {
    this.setState({ activeMemberTeam: null });
  };

  handleUsersChanged = () => {
    this.setState(prev => ({ usersRefreshKey: prev.usersRefreshKey + 1 }));
  };

  handleCloseAllComponentInTeam = () => {
    const { exitTeamName, closeTeamComponentLoading } = this.state;
    if (closeTeamComponentLoading) {
      return;
    }
    this.setState({ closeTeamComponentLoading: true });
    this.props.dispatch({
      type: 'teamControl/stopComponentInTeam',
      payload: {
        team_name: exitTeamName
      },
      callback: res => {
        this.setState({ closeTeamComponentLoading: false });
        if (res && res.status_code === 200) {
          notification.success({
            message: formatMessage({ id: 'notification.success.operate_successfully_close' })
          });
        }
        this.hideCloseAllComponent();
      },
      handleError: err => {
        if (err.data) {
          notification.warning({
            message: err.data.msg_show
          });
        }
        notification.warning({
          message: formatMessage({ id: 'notification.warn.malfunction' })
        });
        this.setState({ closeTeamComponentLoading: false });
      }
    });
  };

  handleDelTeam = () => {
    const { exitTeamName, delTeamLoading } = this.state;
    if (delTeamLoading) {
      return;
    }
    this.setState({ delTeamLoading: true });
    this.props.dispatch({
      type: 'teamControl/delTeam',
      payload: {
        team_name: exitTeamName
      },
      callback: res => {
        this.setState({ delTeamLoading: false });
        if (res && res.status_code === 200) {
          this.setState(
            {
              page: 1
            },
            () => {
              this.getEnterpriseTeams();
            }
          );

          this.hideDelTeam();
          notification.success({
            message: formatMessage({ id: 'notification.success.project_team_delete' })
          });
        }
      },
      handleError: err => {
        if (err.data) {
          notification.warning({
            message: err.data.msg_show
          });
        }
        this.setState({ delTeamLoading: false });
      }
    });
  };

  showRegion = regions => {
    const region = Array.isArray(regions) && regions.length > 0 ? regions[0] : null;
    if (!region) {
      return <span>-</span>;
    }
    return <span>{region.region_alias || region.region_name || '-'}</span>;
  };

  onJumpTeam = (team_name, region) => {
    if (!team_name || !region) {
      return;
    }
    const { dispatch } = this.props;
    dispatch(routerRedux.push(`/team/${team_name}/region/${region}/index`));
  };

  setTenantLimit = (name, teamList) => {
    let info = {};
    teamList &&
      teamList.length > 0 &&
      teamList.map(item => {
        if (item.team_name == name) {
          info = item;
        }
      });
    const { region_list } = info;
    if (!region_list || !region_list[0]) {
      return;
    }
    this.setState({
      setTenantLimitShow: true,
      limitTenantName: info.team_name,
      limitTeamName: info.team_alias,
      initLimitValue: info.set_limit_memory,
      initCupLimitValue: info.set_limit_cpu || 0,
      showTenantListRegion: region_list[0].region_id,
      regionAlias: region_list[0].region_alias,
      initLimitStorageValue: info.set_limit_storage || 0
    });
  };

  submitLimit = e => {
    e.preventDefault();
    const { form, dispatch } = this.props;
    const eid = globalUtil.getCurrEnterpriseId();
    const { limitTenantName, showTenantListRegion } = this.state;
    form.validateFields(
      {
        force: true
      },
      (err, values) => {
        if (!err) {
          this.setState({ limitSummitLoading: true });
          dispatch({
            type: 'region/setEnterpriseTenantLimit',
            payload: {
              enterprise_id: eid,
              region_id: showTenantListRegion,
              tenant_name: limitTenantName,
              limit_memory: values.limit_memory,
              limit_cpu: values.limit_cpu,
              limit_storage: values.limit_storage
            },
            callback: () => {
              this.getEnterpriseTeams();
              notification.success({
                message: formatMessage({ id: 'notification.success.setting_successfully' })
              });
              this.setState({
                limitSummitLoading: false,
                setTenantLimitShow: false
              });
            },
            handleError: () => {
              notification.warning({
                message: formatMessage({ id: 'notification.error.setting_failed' })
              });
              this.setState({ limitSummitLoading: false });
            }
          });
        }
      }
    );
  };

  hideTenantListShow = () => {
    this.setState({
      setTenantLimitShow: false
    });
  };

  render() {
    const {
      match: {
        params: { eid }
      },
      form
    } = this.props;
    const formItemLayout = {
      labelCol: {
        xs: { span: 24 },
        sm: { span: 6 }
      },
      wrapperCol: {
        xs: { span: 20 },
        sm: { span: 12 }
      }
    };
    const { getFieldDecorator } = form;
    const {
      activeTab,
      usersRefreshKey,
      teamList,
      enterpriseTeamsLoading,
      delTeamLoading,
      showCloseAllComponent,
      closeTeamComponentLoading,
      initShow,
      language,
      setTenantLimitShow,
      limitTeamName,
      initLimitValue,
      initCupLimitValue,
      regionAlias,
      limitSummitLoading,
      initLimitStorageValue,
      showEnterprisePlugin,
      activeMemberTeam
    } = this.state;

    const managementMenu = exitTeamName => {
      return (
        <Menu>
          <Menu.Item>
            <a
              onClick={() => {
                this.showCloseAllComponent(exitTeamName);
              }}
            >
              <FormattedMessage id="enterpriseTeamManagement.admin.handle.turnoff" />
            </a>
          </Menu.Item>
          {showEnterprisePlugin && (
            <Menu.Item>
              <a
                onClick={() => {
                  this.setTenantLimit(exitTeamName, teamList);
                }}
              >
                <FormattedMessage id="enterpriseColony.table.handle.quota" />
              </a>
            </Menu.Item>
          )}
          <Menu.Item>
            <a
              className={styles.dangerMenuLink}
              onClick={() => {
                this.showDelTeam(exitTeamName);
              }}
            >
              <FormattedMessage id="enterpriseTeamManagement.admin.handle.delete" />
            </a>
          </Menu.Item>
        </Menu>
      );
    };

    const baseColumns = [
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.teamName' }),
        dataIndex: 'team_alias',
        align: 'center',
        render: (val, row) => (
          <a
            className={styles.primaryLink}
            onClick={() =>
              this.onJumpTeam(row.team_name, row.region_list && row.region_list[0]?.region_name)
            }
          >
            {val}
          </a>
        )
      },
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.colony' }),
        dataIndex: 'region_list',
        align: 'center',
        render: regions => this.showRegion(regions)
      }
    ];

    const enterprisePluginColumns = [
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.memory_total' }),
        dataIndex: 'memory_request',
        align: 'center',
        render: (val, row) => {
          const memory = val === 0 ? 0 : val % 1024 === 0 ? val / 1024 : (val / 1024).toFixed(1);
          const limit =
            row.set_limit_memory === 0
              ? formatMessage({ id: 'appOverview.no_limit' })
              : row.set_limit_memory % 1024 === 0
                ? row.set_limit_memory / 1024
                : (row.set_limit_memory / 1024).toFixed(1);
          return `${memory}/${limit}`;
        }
      },
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.CUP_total' }),
        dataIndex: 'cpu_request',
        align: 'center',
        render: (val, row) =>
          `${val}/${
            row.set_limit_cpu === 0
              ? formatMessage({ id: 'appOverview.no_limit' })
              : row.set_limit_cpu
          }`
      },
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.quota_total' }),
        dataIndex: 'storage_request',
        align: 'center',
        render: (val, row) =>
          `${val}/${
            row.set_limit_storage === 0
              ? formatMessage({ id: 'appOverview.no_limit' })
              : `${row.set_limit_storage}(GB)`
          }`
      }
    ];

    const normalColumns = [
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.memory' }),
        dataIndex: 'memory_request',
        align: 'center',
        render: val => (val === 0 ? 0 : val % 1024 === 0 ? val / 1024 : (val / 1024).toFixed(1))
      },
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.CUP' }),
        dataIndex: 'cpu_request',
        align: 'center'
      }
    ];

    const actionColumns = [
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.operation' }),
        dataIndex: 'running_apps',
        align: 'center'
      },
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.handle' }),
        dataIndex: 'action',
        align: 'center',
        width: 180,
        render: (_, row) => (
          <div className={styles.actionCell}>
            <a onClick={() => this.openTeamMembersDrawer(row)}>
              <FormattedMessage
                id="enterpriseTeamManagement.action.members"
                defaultMessage="成员管理"
              />
            </a>
            <Divider type="vertical" style={{ margin: 0 }} />
            <Dropdown overlay={managementMenu(row.team_name)} placement="bottomRight">
              <a className={styles.moreTrigger} onClick={e => e.preventDefault()}>
                <span>{language ? '更多' : 'More'}</span>
                <Icon type="down" style={{ fontSize: 12 }} />
              </a>
            </Dropdown>
          </div>
        )
      }
    ];

    const columns = showEnterprisePlugin
      ? [...baseColumns, ...enterprisePluginColumns, ...actionColumns]
      : [...baseColumns, ...normalColumns, ...actionColumns];

    const managementTeams = (
      <div>
        <div className={styles.listToolbar}>
          <Search
            allowClear
            className={styles.searchInput}
            placeholder={formatMessage({ id: 'enterpriseTeamManagement.allProject.search' })}
            onSearch={this.handleSearchTeam}
          />
          <Button type="primary" onClick={this.onAddTeam} icon="plus">
            <FormattedMessage id="enterpriseTeamManagement.allProject.button.setup" />
          </Button>
        </div>
        <Table
          rowKey="team_id"
          dataSource={teamList}
          columns={columns}
          scroll={showEnterprisePlugin ? { x: 'max-content' } : undefined}
          pagination={{
            current: this.state.page,
            pageSize: this.state.page_size,
            total: Number(this.state.total),
            onChange: this.onPageChangeTeam,
            showQuickJumper: true,
            showTotal: total => (language ? `共 ${total} 条` : `Total ${total} items`),
            showSizeChanger: true,
            onShowSizeChange: this.onPageChangeTeam,
            hideOnSinglePage: this.state.total <= 10
          }}
        />
      </div>
    );

    const tabList = [
      {
        key: 'teams',
        tab: formatMessage({
          id: 'enterpriseTeamManagement.tab.teams',
          defaultMessage: '团队管理'
        })
      },
      {
        key: 'users',
        tab: formatMessage({
          id: 'enterpriseTeamManagement.tab.users',
          defaultMessage: '用户管理'
        })
      }
    ];

    const title = <FormattedMessage id="enterpriseTeamManagement.PageHeaderLayout.title.admin" />;
    const content = <FormattedMessage id="enterpriseTeamManagement.PageHeaderLayout.context" />;

    return (
      <PageHeaderLayout
        wrapperClassName={styles.pageWrapper}
        title={title}
        content={content}
        titleSvg={pageheaderSvg.getPageHeaderSvg('teams', 20)}
        tabList={tabList}
        tabActiveKey={activeTab}
        onTabChange={this.handleTabChange}
      >
        {showCloseAllComponent && (
          <ConfirmModal
            onOk={this.handleCloseAllComponentInTeam}
            loading={closeTeamComponentLoading}
            title={formatMessage({ id: 'confirmModal.project_team_close.delete.title' })}
            subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
            desc={formatMessage({ id: 'confirmModal.delete.project_team_close.desc' })}
            onCancel={this.hideCloseAllComponent}
          />
        )}
        {this.state.showAddTeam && (
          <CreateTeam
            enterprise_id={eid}
            onOk={this.handleCreateTeam}
            onCancel={this.cancelCreateTeam}
          />
        )}
        {initShow && activeTab === 'teams' && (
          <CreateTeam
            title={<FormattedMessage id="enterpriseTeamManagement.allProject.title" />}
            enterprise_id={eid}
            onOk={this.handleCreateTeam}
            onCancel={this.cancelCreateTeam}
          />
        )}
        {this.state.showDelTeam && (
          <ConfirmModal
            loading={delTeamLoading}
            onOk={this.handleDelTeam}
            title={formatMessage({ id: 'confirmModal.project_team_delete.delete.title' })}
            subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
            desc={formatMessage({ id: 'confirmModal.delete.project_team_delete.desc' })}
            onCancel={this.hideDelTeam}
          />
        )}

        <TeamMemberDrawer
          visible={Boolean(activeMemberTeam)}
          team={activeMemberTeam}
          eid={eid}
          onClose={this.closeTeamMembersDrawer}
          onUsersChanged={this.handleUsersChanged}
        />

        <div className={styles.tabPanelBody}>
          {activeTab === 'teams' ? (
            enterpriseTeamsLoading ? (
              <div className={styles.example}>
                <Spin />
              </div>
            ) : (
              managementTeams
            )
          ) : (
            <UsersPanel eid={eid} refreshKey={usersRefreshKey} />
          )}
        </div>

        <Modal
          centered
          maskClosable={false}
          title="编辑资源限额"
          width={800}
          visible={setTenantLimitShow}
          footer={null}
          onOk={this.hideTenantListShow}
          onCancel={this.hideTenantListShow}
        >
          {setTenantLimitShow && (
            <div>
              <Alert
                style={{ margin: '0px 0 16px 0' }}
                message={
                  formatMessage(
                    { id: 'enterpriseColony.table.handle.quota.alert' },
                    { name: limitTeamName }
                  ) +
                  formatMessage(
                    { id: 'enterpriseColony.table.handle.quota.alert1' },
                    { region: regionAlias }
                  )
                }
              />
              <Form onSubmit={this.submitLimit}>
                <Form.Item
                  {...formItemLayout}
                  name="limit_memory"
                  label={formatMessage({
                    id: 'enterpriseColony.table.handle.quota.form.label.limit_memory'
                  })}
                >
                  {getFieldDecorator('limit_memory', {
                    initialValue: initLimitValue,
                    rules: [
                      {
                        required: true,
                        message: '内存限额必填'
                      }
                    ]
                  })(
                    <InputNumber
                      style={{ width: '200px' }}
                      min={0}
                      precision={0}
                      max={2147483647}
                    />
                  )}
                </Form.Item>
                <Form.Item
                  {...formItemLayout}
                  name="limit_cpu"
                  label={formatMessage({
                    id: 'enterpriseColony.table.handle.quota.form.label.limit_cpu'
                  })}
                >
                  {getFieldDecorator('limit_cpu', {
                    initialValue: initCupLimitValue,
                    rules: [
                      {
                        required: true,
                        message: 'CPU限额必填'
                      }
                    ]
                  })(
                    <InputNumber
                      style={{ width: '200px' }}
                      min={0}
                      precision={0}
                      max={2147483647}
                    />
                  )}
                </Form.Item>
                <Form.Item {...formItemLayout} name="limit_storage" label="存储限额(GB)">
                  {getFieldDecorator('limit_storage', {
                    initialValue: initLimitStorageValue,
                    rules: [
                      {
                        required: true,
                        message: '请填写存储限额'
                      }
                    ]
                  })(
                    <InputNumber
                      style={{ width: '200px' }}
                      min={0}
                      precision={0}
                      max={2147483647}
                    />
                  )}
                </Form.Item>
                <div style={{ textAlign: 'right' }}>
                  <Button
                    onClick={() => {
                      this.setState({
                        setTenantLimitShow: false
                      });
                    }}
                  >
                    {formatMessage({ id: 'button.cancel' })}
                  </Button>
                  <Button
                    style={{ marginLeft: '16px' }}
                    loading={limitSummitLoading}
                    type="primary"
                    htmlType="submit"
                  >
                    {formatMessage({ id: 'button.confirm' })}
                  </Button>
                </div>
              </Form>
            </div>
          )}
        </Modal>
      </PageHeaderLayout>
    );
  }
}
