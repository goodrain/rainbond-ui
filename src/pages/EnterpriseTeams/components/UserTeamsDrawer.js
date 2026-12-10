import React, { PureComponent } from 'react';
import {
  Button,
  Drawer,
  Input,
  notification,
  Popconfirm,
  Radio,
  Select,
  Spin,
  Table,
  Tag
} from 'antd';
import { connect } from 'dva';
import { formatMessage } from '@/utils/intl';
import cookie from '../../../utils/cookie';
import roleUtil from '../../../utils/role';
import handleAPIError from '../../../utils/error';
import styles from './AccessDrawers.less';

const { Option } = Select;
const { Search } = Input;

@connect()
export default class UserTeamsDrawer extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      loading: false,
      list: [],
      keyword: '',
      filterMode: 'all',
      editingTeamName: null,
      editingOriginalHasRoles: false,
      editingRoleOptions: [],
      editingRoleIds: [],
      editingLoading: false,
      saveLoading: false
    };
  }

  componentDidMount() {
    if (this.props.visible && this.props.userInfo) {
      this.loadUserTeams();
    }
  }

  componentDidUpdate(prevProps) {
    const userChanged =
      (prevProps.userInfo && prevProps.userInfo.user_id) !==
      (this.props.userInfo && this.props.userInfo.user_id);
    const opened = !prevProps.visible && this.props.visible;

    if (this.props.visible && this.props.userInfo && (opened || userChanged)) {
      this.setState(
        {
          keyword: '',
          filterMode: 'all',
          editingTeamName: null,
          editingRoleOptions: [],
          editingRoleIds: []
        },
        () => {
          this.loadUserTeams();
        }
      );
    }
  }

  loadUserTeams = () => {
    const { dispatch, eid, userInfo } = this.props;
    if (!userInfo || !userInfo.user_id) {
      return;
    }
    this.setState({ loading: true });
    dispatch({
      type: 'global/fetchUserTeams',
      payload: {
        user_id: userInfo.user_id,
        enterprise_id: eid
      },
      callback: res => {
        this.setState({
          loading: false,
          list: (res && res.status_code === 200 && res.list) || []
        });
      }
    });
  };

  startEditTeam = record => {
    const { dispatch, eid, userInfo } = this.props;
    const hasRoles = Array.isArray(record.roles) && record.roles.length > 0;
    const teamName = record.team_name;

    this.setState({
      editingTeamName: teamName,
      editingOriginalHasRoles: hasRoles,
      editingRoleOptions: [],
      editingRoleIds: [],
      editingLoading: true
    });

    let rolesLoaded = false;
    let currentLoaded = !hasRoles;
    let roleOptions = [];
    let currentRoleIds = [];

    const finishIfReady = () => {
      if (!rolesLoaded || !currentLoaded) {
        return;
      }
      if (this.state.editingTeamName !== teamName) {
        return;
      }
      this.setState({
        editingRoleOptions: roleOptions,
        editingRoleIds: currentRoleIds,
        editingLoading: false
      });
    };

    dispatch({
      type: 'teamControl/fetchTeamRoles',
      payload: {
        team_name: teamName,
        page_size: -1,
        page: 1
      },
      callback: data => {
        roleOptions = (data && data.list) || [];
        rolesLoaded = true;
        finishIfReady();
      },
      handleError: err => {
        rolesLoaded = true;
        finishIfReady();
        handleAPIError(err);
      }
    });

    if (hasRoles) {
      dispatch({
        type: 'teamControl/fetchUserTeamsRoles',
        payload: {
          tenantName: teamName,
          team_name: teamName,
          enterprise_id: eid,
          user_id: userInfo.user_id,
          page: 1,
          page_size: -1
        },
        callback: res => {
          const currentRoles = (res && res.bean && res.bean.roles) || [];
          currentRoleIds = currentRoles
            .filter(item => item.role_id !== 0)
            .map(item => item.role_id);
          currentLoaded = true;
          finishIfReady();
        },
        handleError: err => {
          currentLoaded = true;
          finishIfReady();
          handleAPIError(err);
        }
      });
    }
  };

  cancelEditTeam = () => {
    this.setState({
      editingTeamName: null,
      editingOriginalHasRoles: false,
      editingRoleOptions: [],
      editingRoleIds: [],
      editingLoading: false,
      saveLoading: false
    });
  };

  saveEditTeam = record => {
    const { dispatch, eid, userInfo } = this.props;
    const { editingRoleIds, editingOriginalHasRoles } = this.state;
    if (!editingRoleIds || editingRoleIds.length === 0) {
      notification.warning({
        message: formatMessage({
          id: 'enterpriseTeamManagement.drawer.userTeams.selectRoleRequired',
          defaultMessage: '请至少选择一个角色'
        })
      });
      return;
    }

    this.setState({ saveLoading: true });
    const actionType = editingOriginalHasRoles
      ? 'teamControl/editMember'
      : 'user/editUserRoles';

    dispatch({
      type: actionType,
      payload: {
        enterprise_id: eid,
        team_name: record.team_name,
        user_id: userInfo.user_id,
        role_ids: editingRoleIds
      },
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'notification.success.setting_successfully' })
        });
        this.setState(
          {
            editingTeamName: null,
            editingOriginalHasRoles: false,
            editingRoleOptions: [],
            editingRoleIds: [],
            saveLoading: false
          },
          () => {
            this.loadUserTeams();
          }
        );
      },
      handleError: err => {
        this.setState({ saveLoading: false });
        handleAPIError(err);
      }
    });
  };

  handleRemoveFromTeam = record => {
    const { dispatch, userInfo } = this.props;
    dispatch({
      type: 'teamControl/delMember',
      payload: {
        team_name: record.team_name,
        user_ids: userInfo.user_id
      },
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'notification.success.delete' })
        });
        this.loadUserTeams();
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  isOwnerInTeam = roles => {
    if (!Array.isArray(roles)) {
      return false;
    }
    return roles.some(
      role =>
        role === 'owner' ||
        role === '拥有者' ||
        (role && (role.role_id === 0 || role.role_name === 'owner'))
    );
  };

  render() {
    const { visible, userInfo, onClose } = this.props;
    const {
      loading,
      list,
      keyword,
      filterMode,
      editingTeamName,
      editingRoleOptions,
      editingRoleIds,
      editingLoading,
      saveLoading
    } = this.state;

    const isZhCN = cookie.get('language') === 'zh-CN';
    const joinedCount = list.filter(item => item.roles && item.roles.length > 0).length;
    const unjoinedCount = list.length - joinedCount;

    const filteredList = list.filter(item => {
      const hasJoined = item.roles && item.roles.length > 0;
      if (filterMode === 'joined' && !hasJoined) {
        return false;
      }
      if (filterMode === 'unjoined' && hasJoined) {
        return false;
      }
      if (keyword) {
        const lower = keyword.toLowerCase();
        const alias = String(item.team_alias || '').toLowerCase();
        const name = String(item.team_name || '').toLowerCase();
        return alias.indexOf(lower) !== -1 || name.indexOf(lower) !== -1;
      }
      return true;
    });

    const columns = [
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.teamName' }),
        dataIndex: 'team_alias',
        width: 170
      },
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.td.role' }),
        dataIndex: 'roles',
        render: (val, record) => {
          const isEditing = editingTeamName === record.team_name;
          if (isEditing) {
            if (editingLoading) {
              return <Spin size="small" />;
            }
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
                {(editingRoleOptions || []).map(item => (
                  <Option key={item.ID} value={item.ID}>
                    {roleUtil.actionMap(item.name, isZhCN)}
                  </Option>
                ))}
              </Select>
            );
          }

          if (val && val.length > 0) {
            return (
              <div className={styles.roleTagList}>
                {val.map((item, idx) => {
                  const label = typeof item === 'string' ? item : item.role_name;
                  const isOwnerRole = label === 'owner' || label === '拥有者';
                  return (
                    <Tag key={`role-${idx}`} color={isOwnerRole ? 'blue' : undefined}>
                      {roleUtil.actionMap(label, isZhCN)}
                    </Tag>
                  );
                })}
              </div>
            );
          }

          return (
            <span className={styles.notJoinedText}>
              {formatMessage({
                id: 'enterpriseTeamManagement.drawer.userTeams.notJoined',
                defaultMessage: '尚未加入'
              })}
            </span>
          );
        }
      },
      {
        title: formatMessage({ id: 'enterpriseTeamManagement.table.handle' }),
        dataIndex: 'action',
        width: 160,
        render: (_, record) => {
          const isEditing = editingTeamName === record.team_name;
          const hasJoined = record.roles && record.roles.length > 0;
          const isOwner = this.isOwnerInTeam(record.roles);

          if (isEditing) {
            return (
              <div className={styles.inlineActionGroup}>
                <Button
                  type="link"
                  size="small"
                  loading={saveLoading}
                  disabled={editingLoading}
                  style={{ padding: 0 }}
                  onClick={() => this.saveEditTeam(record)}
                >
                  {formatMessage({ id: 'button.save', defaultMessage: '保存' })}
                </Button>
                <Button
                  type="link"
                  size="small"
                  disabled={saveLoading}
                  style={{ padding: 0 }}
                  onClick={this.cancelEditTeam}
                >
                  {formatMessage({ id: 'button.cancel', defaultMessage: '取消' })}
                </Button>
              </div>
            );
          }

          if (isOwner) {
            return <span className={styles.disabledLink}>-</span>;
          }

          return (
            <div className={styles.inlineActionGroup}>
              <a onClick={() => this.startEditTeam(record)}>
                {hasJoined
                  ? formatMessage({
                      id: 'enterpriseTeamManagement.drawer.userTeams.editRole',
                      defaultMessage: '修改角色'
                    })
                  : formatMessage({
                      id: 'enterpriseTeamManagement.drawer.userTeams.joinTeam',
                      defaultMessage: '加入并授权'
                    })}
              </a>
              {hasJoined && (
                <Popconfirm
                  title={formatMessage({
                    id: 'enterpriseTeamManagement.drawer.userTeams.removeConfirm',
                    defaultMessage: '确定要将该用户移出此团队吗？'
                  })}
                  onConfirm={() => this.handleRemoveFromTeam(record)}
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
            id: 'enterpriseTeamManagement.drawer.userTeams.title',
            defaultMessage: '团队授权管理'
          })}
          {userInfo && userInfo.nick_name ? ` · ${userInfo.nick_name}` : ''}
        </span>
        {userInfo && userInfo.real_name && (
          <span className={styles.drawerSubInfo}>({userInfo.real_name})</span>
        )}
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
          <Search
            allowClear
            style={{ width: 220 }}
            value={keyword}
            placeholder={formatMessage({
              id: 'enterpriseTeamManagement.drawer.userTeams.searchPlaceholder',
              defaultMessage: '搜索团队名称'
            })}
            onChange={e => this.setState({ keyword: e.target.value })}
          />
          <Radio.Group
            value={filterMode}
            onChange={e => this.setState({ filterMode: e.target.value })}
            size="small"
          >
            <Radio.Button value="all">
              {formatMessage({
                id: 'enterpriseTeamManagement.drawer.userTeams.filterAll',
                defaultMessage: '全部团队'
              })}{' '}
              ({list.length})
            </Radio.Button>
            <Radio.Button value="joined">
              {formatMessage({
                id: 'enterpriseTeamManagement.drawer.userTeams.filterJoined',
                defaultMessage: '已加入'
              })}{' '}
              ({joinedCount})
            </Radio.Button>
            <Radio.Button value="unjoined">
              {formatMessage({
                id: 'enterpriseTeamManagement.drawer.userTeams.filterUnjoined',
                defaultMessage: '未加入'
              })}{' '}
              ({unjoinedCount})
            </Radio.Button>
          </Radio.Group>
        </div>

        <Table
          rowKey="team_name"
          loading={loading}
          dataSource={filteredList}
          columns={columns}
          size="middle"
          pagination={{
            pageSize: 10,
            hideOnSinglePage: filteredList.length <= 10
          }}
        />
      </Drawer>
    );
  }
}
