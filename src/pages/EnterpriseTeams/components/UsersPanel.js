import { Button, Divider, Input, notification, Table } from 'antd';
import { connect } from 'dva';
import moment from 'moment';
import React, { PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import ConfirmModal from '../../../components/ConfirmModal';
import CreatUser from '../../../components/CreatUserForm';
import cloud from '../../../utils/cloud';
import cookie from '../../../utils/cookie';
import userUtil from '../../../utils/user';
import UserTeamsDrawer from './UserTeamsDrawer';
import styles from './AccessDrawers.less';
import pageStyles from '../index.less';

const { Search } = Input;

@connect(({ user }) => ({
  user: user.currentUser
}))
export default class UsersPanel extends PureComponent {
  constructor(props) {
    super(props);
    const { user } = this.props;
    const adminer = userUtil.isCompanyAdmin(user);
    this.state = {
      page: 1,
      pageSize: 10,
      adminer,
      userList: [],
      total: 0,
      loadingList: false,
      currentUserInfo: null,
      userVisible: false,
      userInfo: false,
      text: '',
      delVisible: false,
      name: '',
      submitting: false
    };
  }

  componentDidMount() {
    this.loadUser();
  }

  componentDidUpdate(prevProps) {
    if (
      prevProps.eid !== this.props.eid ||
      prevProps.refreshKey !== this.props.refreshKey
    ) {
      this.loadUser();
    }
  }

  onPageChange = (page, pageSize) => {
    this.setState({ page, pageSize }, () => {
      this.loadUser();
    });
  };

  handleUser = values => {
    this.setState({ submitting: true });
    const { dispatch, eid } = this.props;
    const { userInfo } = this.state;
    let info = values;
    let setType = 'global/creatUser';
    let setMessage = formatMessage({ id: 'notification.success.add_success' });
    if (userInfo) {
      info = Object.assign({}, userInfo, info);
      setType = 'global/upEnterpriseUsers';
      setMessage = formatMessage({ id: 'notification.success.edit' });
    }
    dispatch({
      type: setType,
      payload: {
        enterprise_id: eid,
        ...info
      },
      callback: res => {
        if (res && res._condition === 200) {
          this.cancelUser();
          this.loadUser();
          notification.success({ message: setMessage });
        }
        this.setState({ submitting: false });
      },
      handleError: err => {
        if (
          err &&
          err.data &&
          err.data.code &&
          err.data.code < 600 &&
          err.data.msg_show
        ) {
          notification.warning({ message: err.data.msg_show });
        } else {
          cloud.handleCloudAPIError(err);
        }
        this.setState({ submitting: false });
      }
    });
  };

  handleDelete = () => {
    const { userInfo } = this.state;
    const { dispatch, eid } = this.props;
    dispatch({
      type: 'global/deleteEnterpriseUsers',
      payload: {
        user_id: userInfo.user_id,
        enterprise_id: eid
      },
      callback: res => {
        if (res && res._condition === 200) {
          this.loadUser();
          this.cancelDelUser();
          notification.success({
            message: formatMessage({ id: 'notification.success.delete' })
          });
        }
      }
    });
  };

  loadUser = () => {
    const { dispatch, eid } = this.props;
    const { page, pageSize, name } = this.state;
    if (!eid) {
      return;
    }
    this.setState({ loadingList: true });
    dispatch({
      type: 'global/fetchEnterpriseUsers',
      payload: {
        enterprise_id: eid,
        page,
        page_size: pageSize,
        name
      },
      callback: res => {
        if (res) {
          this.setState({
            userList: res.list || [],
            total: res.total || 0,
            loadingList: false
          });
        } else {
          this.setState({ loadingList: false });
        }
      }
    });
  };

  addUser = () => {
    this.setState({
      userVisible: true,
      userInfo: false,
      text: formatMessage({ id: 'enterpriseUser.button.adduser' })
    });
  };

  cancelUser = () => {
    this.setState({
      userVisible: false,
      text: '',
      userInfo: false,
      submitting: false
    });
  };

  handleEdit = item => {
    this.setState({
      userInfo: item,
      userVisible: true,
      text: formatMessage({ id: 'enterpriseUser.button.edituser' })
    });
  };

  delUser = userInfo => {
    this.setState({
      delVisible: true,
      userInfo
    });
  };

  cancelDelUser = () => {
    this.setState({
      delVisible: false,
      userInfo: false
    });
  };

  handleSearch = value => {
    this.setState(
      {
        name: value !== undefined ? String(value).trim() : this.state.name,
        page: 1
      },
      () => {
        this.loadUser();
      }
    );
  };

  handleChange = value => {
    this.setState({ name: value && value.trim() });
  };

  openUserTeamsDrawer = currentUserInfo => {
    this.setState({ currentUserInfo });
  };

  closeUserTeamsDrawer = () => {
    this.setState({ currentUserInfo: null });
  };

  render() {
    const {
      userList,
      loadingList,
      adminer,
      text,
      userInfo,
      delVisible,
      userVisible,
      page,
      pageSize,
      total,
      submitting,
      currentUserInfo
    } = this.state;
    const { eid, user } = this.props;
    const isZhCN = cookie.get('language') === 'zh-CN';

    const columns = [
      {
        title: formatMessage({ id: 'enterpriseUser.table.userName' }),
        dataIndex: 'nick_name',
        rowKey: 'nick_name',
        align: 'center',
        render: (val, data) => (
          <a
            className={pageStyles.primaryLink}
            onClick={() => this.openUserTeamsDrawer(data)}
          >
            {val}
          </a>
        )
      },
      {
        title: formatMessage({ id: 'enterpriseUser.table.name' }),
        dataIndex: 'real_name',
        rowKey: 'real_name',
        align: 'center',
        render: val => <span>{val || '-'}</span>
      },
      {
        title: formatMessage({ id: 'enterpriseUser.table.phone' }),
        dataIndex: 'phone',
        rowKey: 'phone',
        align: 'center',
        render: val => <span>{val || '-'}</span>
      },
      {
        title: formatMessage({ id: 'enterpriseUser.table.email' }),
        dataIndex: 'email',
        rowKey: 'email',
        align: 'center',
        render: val => <span>{val || '-'}</span>
      },
      {
        title: formatMessage({ id: 'enterpriseUser.table.time' }),
        dataIndex: 'create_time',
        rowKey: 'create_time',
        align: 'center',
        render: val => (
          <span>
            {moment(val)
              .locale('zh-cn')
              .format('YYYY-MM-DD HH:mm:ss')}
          </span>
        )
      },
      {
        title: formatMessage({ id: 'enterpriseUser.table.handle' }),
        dataIndex: 'user_id',
        align: 'center',
        rowKey: 'user_id',
        width: 210,
        render: (_, item) => {
          const isSelf = user && item.nick_name === user.user_name;
          return (
            <div className={styles.inlineActionGroup}>
              <a onClick={() => this.openUserTeamsDrawer(item)}>
                <FormattedMessage
                  id="enterpriseTeamManagement.action.assignTeams"
                  defaultMessage="分配团队"
                />
              </a>
              <Divider type="vertical" style={{ margin: 0 }} />
              <a onClick={() => this.handleEdit(item)}>
                <FormattedMessage id="button.edit" />
              </a>
              {!isSelf && (
                <>
                  <Divider type="vertical" style={{ margin: 0 }} />
                  <a
                    className={styles.dangerLink}
                    onClick={() => this.delUser(item)}
                  >
                    <FormattedMessage id="button.delete" />
                  </a>
                </>
              )}
            </div>
          );
        }
      }
    ];

    return (
      <div>
        {delVisible && (
          <ConfirmModal
            onOk={this.handleDelete}
            title={formatMessage({ id: 'confirmModal.user.delete.title' })}
            subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
            desc={formatMessage({ id: 'confirmModal.delete.user.desc' })}
            onCancel={this.cancelDelUser}
          />
        )}
        {userVisible && (
          <CreatUser
            eid={eid}
            loading={submitting}
            userInfo={userInfo}
            title={text}
            onOk={this.handleUser}
            onCancel={this.cancelUser}
          />
        )}
        <UserTeamsDrawer
          visible={Boolean(currentUserInfo)}
          eid={eid}
          userInfo={currentUserInfo}
          onClose={this.closeUserTeamsDrawer}
        />

        <div className={pageStyles.listToolbar}>
          <Search
            allowClear
            className={pageStyles.searchInput}
            placeholder={formatMessage({ id: 'placeholder.searchUser.user' })}
            onSearch={this.handleSearch}
            onChange={e => this.handleChange(e.target.value)}
          />
          {adminer && (
            <Button type="primary" icon="plus" onClick={this.addUser}>
              <FormattedMessage id="enterpriseUser.button.adduser" />
            </Button>
          )}
        </div>

        <Table
          rowKey="user_id"
          loading={loadingList}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: this.onPageChange,
            showQuickJumper: true,
            showSizeChanger: true,
            showTotal: t => (isZhCN ? `共 ${t} 条` : `Total ${t} items`),
            onShowSizeChange: this.onPageChange,
            hideOnSinglePage: total <= 10
          }}
          dataSource={userList}
          columns={columns}
        />
      </div>
    );
  }
}
