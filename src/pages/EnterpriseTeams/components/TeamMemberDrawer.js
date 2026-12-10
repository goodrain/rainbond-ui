import React, { PureComponent } from 'react';
import {
  Button,
  Drawer,
  Icon,
  notification,
  Popconfirm,
  Select,
  Table,
  Tag,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { formatMessage } from '@/utils/intl';
import cookie from '../../../utils/cookie';
import roleUtil from '../../../utils/role';
import cloud from '../../../utils/cloud';
import handleAPIError from '../../../utils/error';
import UserSelect from '../../../components/UserSelect';
import CreatUser from '../../../components/CreatUserForm';
import styles from './AccessDrawers.less';

const { Option } = Select;

@connect(({ user }) => ({
  currUser: user.currentUser
}))
export default class TeamMemberDrawer extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      loading: false,
      members: [],
      total: 0,
      page: 1,
      pageSize: 10,
      roles: [],
      showAddExisting: false,
      selectedUsers: [],
      selectedRoleIds: [],
      addSubmitting: false,
      showCreateUser: false,
      createUserLoading: false,
      editingUserId: null,
      editingRoleIds: [],
      editSubmitting: false,
      userSelectRefreshKey: 0
    };
  }

  componentDidMount() {
    if (this.props.visible && this.props.team) {
      this.loadTeamData();
    }
  }

  componentDidUpdate(prevProps) {
    const teamChanged =
      (prevProps.team && prevProps.team.team_name) !==
      (this.props.team && this.props.team.team_name);
    const opened = !prevProps.visible && this.props.visible;

    if (this.props.visible && this.props.team && (opened || teamChanged)) {
      this.setState(
        {
          page: 1,
          showAddExisting: false,
          selectedUsers: [],
          selectedRoleIds: [],
          editingUserId: null,
          editingRoleIds: []
        },
        () => {
          this.loadTeamData();
        }
      );
    }
  }

  getTeamRegionName = () => {
    const { team } = this.props;
    const regions = (team && team.region_list) || [];
    return (regions[0] && regions[0].region_name) || '';
  };

  getTeamRegionAlias = () => {
    const { team } = this.props;
    const regions = (team && team.region_list) || [];
    return (regions[0] && (regions[0].region_alias || regions[0].region_name)) || '';
  };

  loadTeamData = () => {
    this.loadMembers();
    this.loadRoles();
  };

  loadMembers = () => {
    const { dispatch, team } = this.props;
    if (!team || !team.team_name) {
      return;
    }
    const { page, pageSize } = this.state;
    this.setState({ loading: true });
    dispatch({
      type: 'teamControl/fetchTeamMember',
      payload: {
        team_name: team.team_name,
        region_name: this.getTeamRegionName(),
        page_size: pageSize,
        page
      },
      callback: data => {
        this.setState({
          loading: false,
          members: (data && data.list) || [],
          total: (data && data.total) || 0
        });
      },
      handleError: err => {
        this.setState({ loading: false });
        handleAPIError(err);
      }
    });
  };

  loadRoles = () => {
    const { dispatch, team } = this.props;
    if (!team || !team.team_name) {
      return;
    }
    dispatch({
      type: 'teamControl/fetchTeamRoles',
      payload: {
        team_name: team.team_name,
        page_size: -1,
        page: 1
      },
      callback: data => {
        if (data) {
          this.setState({ roles: data.list || [] });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  handlePageChange = (page, pageSize) => {
    this.setState({ page, pageSize }, () => {
      this.loadMembers();
    });
  };

  toggleAddExisting = () => {
    this.setState(prev => ({
      showAddExisting: !prev.showAddExisting,
      selectedUsers: [],
      selectedRoleIds: []
    }));
  };

  handleAddExistingMembers = () => {
    const { dispatch, team } = this.props;
    const { selectedUsers, selectedRoleIds } = this.state;
    if (!selectedUsers || selectedUsers.length === 0) {
      notification.warning({
        message: formatMessage({
          id: 'enterpriseTeamManagement.drawer.userTeams.selectUserRequired',
          defaultMessage: '请至少选择一个用户'
        })
      });
      return;
    }
    if (!selectedRoleIds || selectedRoleIds.length === 0) {
      notification.warning({
        message: formatMessage({
          id: 'enterpriseTeamManagement.drawer.userTeams.selectRoleRequired',
          defaultMessage: '请至少选择一个角色'
        })
      });
      return;
    }

    this.setState({ addSubmitting: true });
    dispatch({
      type: 'teamControl/addMember',
      payload: {
        team_name: team.team_name,
        user_ids: selectedUsers.map(item => item.key).join(','),
        role_ids: selectedRoleIds.join(',')
      },
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'notification.success.add_success' })
        });
        this.setState(
          prev => ({
            addSubmitting: false,
            showAddExisting: false,
            selectedUsers: [],
            selectedRoleIds: [],
            userSelectRefreshKey: prev.userSelectRefreshKey + 1
          }),
          () => {
            this.loadMembers();
          }
        );
      },
      handleError: err => {
        this.setState({ addSubmitting: false });
        handleAPIError(err);
      }
    });
  };

  handleCreateUser = values => {
    const { dispatch, eid, onUsersChanged } = this.props;
    this.setState({ createUserLoading: true });
    dispatch({
      type: 'global/creatUser',
      payload: {
        enterprise_id: eid,
        ...values
      },
      callback: res => {
        this.setState({ createUserLoading: false });
        if (res && res._condition === 200) {
          notification.success({
            message: formatMessage({ id: 'notification.success.add_success' })
          });
          this.setState(
            prev => ({
              showCreateUser: false,
              userSelectRefreshKey: prev.userSelectRefreshKey + 1
            }),
            () => {
              this.loadMembers();
              if (onUsersChanged) {
                onUsersChanged();
              }
            }
          );
        }
      },
      handleError: err => {
        this.setState({ createUserLoading: false });
        if (err && err.data && err.data.code && err.data.code < 600 && err.data.msg_show) {
          notification.warning({ message: err.data.msg_show });
        } else {
          cloud.handleCloudAPIError(err);
        }
      }
    });
  };

  startEditMemberRole = record => {
    const roleIds = (record.roles || [])
      .filter(item => item.role_id !== 0)
      .map(item => item.role_id);
    this.setState({
      editingUserId: record.user_id,
      editingRoleIds: roleIds
    });
  };

  cancelEditMemberRole = () => {
    this.setState({
      editingUserId: null,
      editingRoleIds: [],
      editSubmitting: false
    });
  };

  saveEditMemberRole = record => {
    const { dispatch, team } = this.props;
    const { editingRoleIds } = this.state;
    if (!editingRoleIds || editingRoleIds.length === 0) {
      notification.warning({
        message: formatMessage({
          id: 'enterpriseTeamManagement.drawer.userTeams.selectRoleRequired',
          defaultMessage: '请至少选择一个角色'
        })
      });
      return;
    }

    this.setState({ editSubmitting: true });
    dispatch({
      type: 'teamControl/editMember',
      payload: {
        team_name: team.team_name,
        user_id: record.user_id,
        role_ids: editingRoleIds
      },
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'notification.success.setting_successfully' })
        });
        this.setState(
          {
            editingUserId: null,
            editingRoleIds: [],
            editSubmitting: false
          },
          () => {
            this.loadMembers();
          }
        );
      },
      handleError: err => {
        this.setState({ editSubmitting: false });
        handleAPIError(err);
      }
    });
  };

  handleRemoveMember = record => {
    const { dispatch, team } = this.props;
    dispatch({
      type: 'teamControl/delMember',
      payload: {
        team_name: team.team_name,
        user_ids: record.user_id
      },
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'notification.success.delete' })
        });
        this.setState(
          prev => ({
            userSelectRefreshKey: prev.userSelectRefreshKey + 1
          }),
          () => {
            this.loadMembers();
          }
        );
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  render() {
    const { visible, team, eid, currUser, onClose } = this.props;
    const {
      loading,
      members,
      total,
      page,
      pageSize,
      roles,
      showAddExisting,
      selectedUsers,
      selectedRoleIds,
      addSubmitting,
      showCreateUser,
      createUserLoading,
      editingUserId,
      editingRoleIds,
      editSubmitting,
      userSelectRefreshKey
    } = this.state;

    const isZhCN = cookie.get('language') === 'zh-CN';
    const regionAlias = this.getTeamRegionAlias();

    const columns = [
      {
        title: formatMessage({ id: 'teamManage.tabs.member.table.userName' }),
        dataIndex: 'nick_name',
        width: 140,
        render: (val, record) => (
          <div>
            <div>{val}</div>
            {record.email && (
              <div className={styles.drawerSubInfo}>{record.email}</div>
            )}
          </div>
        )
      },
      {
        title: formatMessage({ id: 'teamManage.tabs.member.table.role' }),
        dataIndex: 'roles',
        render: (val, record) => {
          const isEditing = editingUserId === record.user_id;
          if (isEditing) {
            return (
              <Select
                mode="multiple"
                size="small"
                style={{ width: '100%' }}
                value={editingRoleIds}
                placeholder={formatMessage({
                  id: 'enterpriseTeamManagement.drawer.teamMembers.selectRoles',
                  defaultMessage: '选择团队角色'
                })}
                onChange={nextRoles => this.setState({ editingRoleIds: nextRoles })}
              >
                {(roles || []).map(item => (
                  <Option key={item.ID} value={item.ID}>
                    {roleUtil.actionMap(item.name, isZhCN)}
                  </Option>
                ))}
              </Select>
            );
          }

          return (
            <div className={styles.roleTagList}>
              {(val || []).map(item => (
                <Tag
                  key={`role-${item.role_id}`}
                  color={item.role_id === 0 ? 'blue' : undefined}
                >
                  {roleUtil.actionMap(item.role_name, isZhCN)}
                </Tag>
              ))}
            </div>
          );
        }
      },
      {
        title: formatMessage({ id: 'teamManage.tabs.member.table.operate' }),
        dataIndex: 'action',
        width: 150,
        render: (_, record) => {
          const isOwner = (record.roles || []).some(role => role.role_id === 0);
          const isCurrUser = currUser && currUser.user_id === record.user_id;
          const isEditing = editingUserId === record.user_id;

          if (isEditing) {
            return (
              <div className={styles.inlineActionGroup}>
                <Button
                  type="link"
                  size="small"
                  loading={editSubmitting}
                  style={{ padding: 0 }}
                  onClick={() => this.saveEditMemberRole(record)}
                >
                  {formatMessage({ id: 'button.save', defaultMessage: '保存' })}
                </Button>
                <Button
                  type="link"
                  size="small"
                  disabled={editSubmitting}
                  style={{ padding: 0 }}
                  onClick={this.cancelEditMemberRole}
                >
                  {formatMessage({ id: 'button.cancel', defaultMessage: '取消' })}
                </Button>
              </div>
            );
          }

          if (isOwner) {
            return (
              <Tooltip
                title={formatMessage({
                  id: 'enterpriseTeamManagement.drawer.teamMembers.ownerTip',
                  defaultMessage: '团队创建者不可移除或修改角色'
                })}
              >
                <span className={styles.disabledLink}>-</span>
              </Tooltip>
            );
          }

          return (
            <div className={styles.inlineActionGroup}>
              <a onClick={() => this.startEditMemberRole(record)}>
                {formatMessage({ id: 'teamManage.tabs.member.table.editRole' })}
              </a>
              {!isCurrUser && (
                <Popconfirm
                  title={formatMessage({
                    id: 'enterpriseTeamManagement.drawer.teamMembers.removeConfirm',
                    defaultMessage: '确定要将该成员移出当前团队吗？'
                  })}
                  onConfirm={() => this.handleRemoveMember(record)}
                >
                  <a className={styles.dangerLink}>
                    {formatMessage({ id: 'teamManage.tabs.member.table.delete' })}
                  </a>
                </Popconfirm>
              )}
            </div>
          );
        }
      }
    ];

    const drawerTitle = (
      <div className={styles.drawerHeaderMeta}>
        <span>
          {formatMessage({
            id: 'enterpriseTeamManagement.drawer.teamMembers.title',
            defaultMessage: '团队成员管理'
          })}
          {team && team.team_alias ? ` · ${team.team_alias}` : ''}
        </span>
        {regionAlias && <Tag color="blue">{regionAlias}</Tag>}
      </div>
    );

    return (
      <Drawer
        title={drawerTitle}
        width={680}
        visible={visible}
        onClose={onClose}
        destroyOnClose
      >
        <div className={styles.toolbar}>
          <span className={styles.drawerSubInfo}>
            {isZhCN ? `共 ${total} 名成员` : `${total} members`}
          </span>
          <div className={styles.toolbarActions}>
            <Button
              type={showAddExisting ? 'default' : 'primary'}
              icon={showAddExisting ? 'up' : 'user-add'}
              onClick={this.toggleAddExisting}
            >
              {formatMessage({
                id: 'enterpriseTeamManagement.drawer.teamMembers.addExisting',
                defaultMessage: '添加已有用户'
              })}
            </Button>
            <Button
              icon="plus"
              onClick={() => this.setState({ showCreateUser: true })}
            >
              {formatMessage({
                id: 'enterpriseTeamManagement.drawer.teamMembers.createAndAdd',
                defaultMessage: '新建用户并加入'
              })}
            </Button>
          </div>
        </div>

        {showAddExisting && team && (
          <div className={styles.addPanel}>
            <div className={styles.addPanelRow}>
              <div>
                <div className={styles.addPanelLabel}>
                  {formatMessage({
                    id: 'enterpriseTeamManagement.drawer.teamMembers.selectUsers',
                    defaultMessage: '选择未加入该团队的用户'
                  })}
                </div>
                <UserSelect
                  teamName={team.team_name}
                  refreshKey={userSelectRefreshKey}
                  value={selectedUsers}
                  onChange={val => this.setState({ selectedUsers: val })}
                />
              </div>
              <div>
                <div className={styles.addPanelLabel}>
                  {formatMessage({
                    id: 'enterpriseTeamManagement.drawer.teamMembers.selectRoles',
                    defaultMessage: '选择团队角色'
                  })}
                </div>
                <Select
                  mode="multiple"
                  style={{ width: '100%' }}
                  value={selectedRoleIds}
                  placeholder={formatMessage({
                    id: 'enterpriseTeamManagement.drawer.teamMembers.selectRoles',
                    defaultMessage: '选择团队角色'
                  })}
                  onChange={val => this.setState({ selectedRoleIds: val })}
                >
                  {(roles || []).map(item => (
                    <Option key={item.ID} value={item.ID}>
                      {roleUtil.actionMap(item.name, isZhCN)}
                    </Option>
                  ))}
                </Select>
              </div>
            </div>
            <div className={styles.addPanelFooter}>
              <Button size="small" onClick={this.toggleAddExisting}>
                {formatMessage({ id: 'button.cancel', defaultMessage: '取消' })}
              </Button>
              <Button
                type="primary"
                size="small"
                loading={addSubmitting}
                onClick={this.handleAddExistingMembers}
              >
                <Icon type="check" />
                {formatMessage({ id: 'button.confirm', defaultMessage: '确定' })}
              </Button>
            </div>
          </div>
        )}

        <Table
          rowKey="user_id"
          loading={loading}
          dataSource={members}
          columns={columns}
          size="middle"
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: this.handlePageChange,
            hideOnSinglePage: total <= pageSize
          }}
        />

        {showCreateUser && team && (
          <CreatUser
            eid={eid}
            loading={createUserLoading}
            defaultTeamName={team.team_name}
            defaultTeamAlias={team.team_alias}
            lockTeam
            title={formatMessage({
              id: 'enterpriseTeamManagement.drawer.teamMembers.createAndAdd',
              defaultMessage: '新建用户并加入'
            })}
            onOk={this.handleCreateUser}
            onCancel={() => this.setState({ showCreateUser: false })}
          />
        )}
      </Drawer>
    );
  }
}
