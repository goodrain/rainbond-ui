import React, { PureComponent } from 'react';
import { Button, notification, Table, Tag } from 'antd';
import { connect } from 'dva';
import AddOrEditGitRepo from '../AddOrEditGitRepo';
import ConfirmModal from '../ConfirmModal';
import {
  addGitRepo,
  deleteGitRepo,
  getGitProviderLabel,
  listGlobalGitRepos,
  listTeamGitRepos,
  subscribeGitRepoMock,
  updateGitRepo
} from '../../utils/gitRepoMock';
import styles from '../ImageRegistryPanel/index.less';

@connect(({ teamControl }) => ({
  currentTeam: teamControl.currentTeam
}))
export default class GitRepoPanel extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      list: [],
      showFormModal: false,
      editData: null,
      toDelete: null,
      nameErrorKey: 0,
      nameErrorMessage: ''
    };
  }

  componentDidMount() {
    this.reload();
    this.unsubscribe = subscribeGitRepoMock(this.reload);
  }

  componentDidUpdate(prevProps) {
    if (prevProps.teamName !== this.props.teamName || prevProps.mode !== this.props.mode) {
      this.reload();
    }
  }

  componentWillUnmount() {
    if (this.unsubscribe) {
      this.unsubscribe();
    }
  }

  getTeamName = () => {
    const { teamName, currentTeam } = this.props;
    return teamName || (currentTeam && currentTeam.team_name) || '';
  };

  getTeamAlias = () => {
    const { teamAlias, currentTeam } = this.props;
    return teamAlias || (currentTeam && currentTeam.team_alias) || this.getTeamName();
  };

  reload = () => {
    const { mode = 'global' } = this.props;
    const list =
      mode === 'team' ? listTeamGitRepos(this.getTeamName()) : listGlobalGitRepos();
    this.setState({ list });
  };

  handleOpenAdd = () => {
    this.setState({
      showFormModal: true,
      editData: null,
      nameErrorMessage: ''
    });
  };

  handleOpenEdit = record => {
    this.setState({
      showFormModal: true,
      editData: record,
      nameErrorMessage: ''
    });
  };

  handleCloseForm = () => {
    this.setState({
      showFormModal: false,
      editData: null
    });
  };

  handleSubmitForm = values => {
    const { mode = 'global', onChange } = this.props;
    const { editData } = this.state;
    const scope = mode === 'team' ? 'team' : 'global';
    const teamName = this.getTeamName();

    try {
      if (editData) {
        updateGitRepo(editData.service_id, scope, teamName, values);
        notification.success({ message: 'Git 仓库配置已更新（Mock）' });
        if (onChange) onChange('update');
      } else {
        addGitRepo({
          ...values,
          scope,
          team_name: scope === 'team' ? teamName : ''
        });
        notification.success({
          message:
            scope === 'global'
              ? '已对接全局 Git 仓库（Mock）'
              : '已对接当前团队 Git 仓库（Mock）'
        });
        if (onChange) onChange('add');
      }
      this.handleCloseForm();
      this.reload();
    } catch (err) {
      if (err && err.code === 'DUPLICATE_GIT_NAME') {
        this.setState(prev => ({
          nameErrorKey: prev.nameErrorKey + 1,
          nameErrorMessage: '连接名称已存在，请更换其他名称'
        }));
      } else {
        notification.warning({ message: (err && err.message) || '保存失败' });
      }
    }
  };

  handleConfirmDelete = () => {
    const { toDelete } = this.state;
    const { mode = 'global', onChange } = this.props;
    if (!toDelete) return;
    deleteGitRepo(
      toDelete.service_id,
      mode === 'team' ? 'team' : 'global',
      this.getTeamName()
    );
    notification.success({ message: '已移除 Git 仓库连接（Mock）' });
    this.setState({ toDelete: null });
    this.reload();
    if (onChange) onChange('delete');
  };

  buildColumns = () => [
    {
      title: '连接名称',
      dataIndex: 'name',
      key: 'name',
      render: text => (
        <div className={styles.nameCell}>
          <span className={styles.statusDot} />
          <span>{text}</span>
        </div>
      )
    },
    {
      title: '平台类型',
      dataIndex: 'oauth_type',
      key: 'oauth_type',
      width: 120,
      render: text => getGitProviderLabel(text)
    },
    {
      title: '服务地址',
      dataIndex: 'home_url',
      key: 'home_url',
      render: (text, record) => (
        <div>
          <span className={styles.domainText}>{text}</span>
          {record.namespace ? (
            <span className={styles.domainText}> / {record.namespace}</span>
          ) : null}
        </div>
      )
    },
    {
      title: '状态',
      key: 'status',
      width: 100,
      render: () => <Tag color="green" style={{ marginRight: 0 }}>已连接</Tag>
    },
    {
      title: '操作',
      key: 'action',
      width: 130,
      align: 'right',
      render: (_, record) => (
        <div className={styles.actionLinks}>
          <a onClick={() => this.handleOpenEdit(record)}>编辑</a>
          <a
            className={styles.dangerLink}
            onClick={() => this.setState({ toDelete: record })}
          >
            删除
          </a>
        </div>
      )
    }
  ];

  renderTableContent = () => {
    const { mode = 'global' } = this.props;
    const { list } = this.state;
    const isGlobal = mode !== 'team';

    if (list.length > 0) {
      return (
        <Table
          rowKey="service_id"
          pagination={false}
          dataSource={list}
          columns={this.buildColumns()}
        />
      );
    }

    return (
      <div className={styles.emptyBox}>
        <div className={styles.emptyTitle}>
          {isGlobal ? '暂未对接全局 Git 仓库' : '当前团队暂未对接私有 Git 仓库'}
        </div>
        <div className={styles.emptyDesc}>
          {isGlobal
            ? '通过访问令牌对接 GitHub、GitLab、Gitee 或 Gitea 后，所有团队创建源码组件时均可直接浏览仓库并部署。'
            : '添加后，本团队成员在创建源码组件时可直接浏览和拉取对应仓库代码，无需配置 OAuth 登录。'}
        </div>
        <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
          {isGlobal ? '对接全局 Git 仓库' : '对接团队 Git 仓库'}
        </Button>
      </div>
    );
  };

  render() {
    const { mode = 'global', embedded = false } = this.props;
    const {
      list,
      showFormModal,
      editData,
      toDelete,
      nameErrorKey,
      nameErrorMessage
    } = this.state;
    const isGlobal = mode !== 'team';
    const teamAlias = this.getTeamAlias();

    return (
      <>
        {embedded ? (
          <div className={styles.embeddedRoot}>
            <div className={styles.embeddedToolbar}>
              <div>
                <div className={styles.sectionTitle}>
                  <span>全局 Git 仓库列表</span>
                  <Tag style={{ marginRight: 0 }}>{list.length}</Tag>
                </div>
                <div className={styles.sectionDesc}>
                  仅用于源码仓库拉取与部署（无需 OAuth 第三方登录），所有团队创建组件时均可直接选用。
                </div>
              </div>
              <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
                对接 Git 仓库
              </Button>
            </div>
            <div className={`${styles.tableWrap} ${styles.embeddedTableWrap}`}>
              {this.renderTableContent()}
            </div>
          </div>
        ) : (
          <div className={styles.panelRoot}>
            <div className={styles.sectionCard}>
              <div className={styles.sectionHeader}>
                <div>
                  <h4 className={styles.sectionTitle}>
                    <span>{isGlobal ? '全局 Git 仓库' : '团队 Git 仓库'}</span>
                    <Tag color={isGlobal ? 'geekblue' : 'cyan'} style={{ marginRight: 0 }}>
                      {list.length}
                    </Tag>
                  </h4>
                  <p className={styles.sectionDesc}>
                    {isGlobal
                      ? '由平台统一维护，所有团队在创建源码组件时均可直接选择仓库与分支。'
                      : `归属团队「${teamAlias}」，仅本团队成员可见与共享；在创建组件页快捷对接的 Git 仓库也会保存在此处。`}
                  </p>
                </div>
                <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
                  {isGlobal ? '对接全局 Git 仓库' : '对接团队 Git 仓库'}
                </Button>
              </div>
              <div className={styles.tableWrap}>{this.renderTableContent()}</div>
            </div>
          </div>
        )}

        {showFormModal && (
          <AddOrEditGitRepo
            scopeMode={isGlobal ? 'global' : 'team'}
            teamAlias={teamAlias}
            data={editData}
            nameErrorKey={nameErrorKey}
            nameErrorMessage={nameErrorMessage}
            onOk={this.handleSubmitForm}
            onCancel={this.handleCloseForm}
          />
        )}

        {toDelete && (
          <ConfirmModal
            onOk={this.handleConfirmDelete}
            title={`确认移除 Git 仓库「${toDelete.name}」？`}
            subDesc="移除后，创建源码组件时将无法继续从该连接浏览项目列表。"
            desc={
              isGlobal
                ? '此操作仅移除平台全局 Git 仓库连接配置，不影响已创建的组件运行。'
                : '此操作仅移除当前团队下的 Git 仓库连接配置，不影响已创建的组件运行。'
            }
            onCancel={() => this.setState({ toDelete: null })}
          />
        )}
      </>
    );
  }
}
