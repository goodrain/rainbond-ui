import React, { PureComponent } from 'react';
import { Button, Icon, Input, Modal, notification, Radio, Select, Table, Tag } from 'antd';
import { connect } from 'dva';
import AddOrEditImageRegistry from '../AddOrEditImageRegistry';
import ConfirmModal from '../ConfirmModal';
import { getImageRegistryTypeLabel } from '../../utils/imageRegistry';
import {
  BUILTIN_IMAGE_REGISTRY,
  addRegistry,
  deleteRegistry,
  getDefaultPushRegistry,
  listGlobalRegistries,
  listTeamRegistries,
  setDefaultPushRegistryBuiltin,
  setDefaultPushRegistryCustom,
  subscribeImageRegistryMock,
  updateRegistry
} from '../../utils/imageRegistryMock';
import styles from './index.less';

@connect(({ teamControl }) => ({
  currentTeam: teamControl.currentTeam
}))
export default class ImageRegistryPanel extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      globalList: [],
      teamList: [],
      defaultPush: getDefaultPushRegistry(),
      showFormModal: false,
      editData: null,
      toDelete: null,
      showDefaultModal: false,
      draftDefaultMode: 'builtin',
      draftDefaultRegistryId: '',
      draftDefaultNamespace: '',
      secretIdErrorKey: 0,
      secretIdErrorMessage: ''
    };
  }

  componentDidMount() {
    this.reload();
    this.unsubscribe = subscribeImageRegistryMock(this.reload);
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
    const teamName = this.getTeamName();
    this.setState({
      globalList: listGlobalRegistries(),
      teamList: teamName ? listTeamRegistries(teamName) : [],
      defaultPush: getDefaultPushRegistry()
    });
  };

  handleOpenAdd = () => {
    this.setState({
      showFormModal: true,
      editData: null,
      secretIdErrorMessage: ''
    });
  };

  handleOpenEdit = record => {
    this.setState({
      showFormModal: true,
      editData: record,
      secretIdErrorMessage: ''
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
    const scope = mode === 'global' ? 'global' : 'team';
    const teamName = this.getTeamName();

    try {
      if (editData) {
        updateRegistry(editData.secret_id, editData.scope || scope, teamName, values);
        notification.success({ message: '镜像仓库已更新（Mock）' });
        if (onChange) onChange('update');
      } else {
        addRegistry({
          ...values,
          scope,
          team_name: scope === 'team' ? teamName : ''
        });
        notification.success({
          message: scope === 'global' ? '已添加全局镜像仓库（Mock）' : '已添加团队镜像仓库（Mock）'
        });
        if (onChange) onChange('add');
      }
      this.handleCloseForm();
      this.reload();
    } catch (err) {
      if (err && err.code === 'DUPLICATE_SECRET_ID') {
        this.setState(prev => ({
          secretIdErrorKey: prev.secretIdErrorKey + 1,
          secretIdErrorMessage: '仓库名称已存在，请更换其他名称'
        }));
      } else {
        notification.warning({ message: (err && err.message) || '保存失败' });
      }
    }
  };

  handleConfirmDelete = () => {
    const { toDelete } = this.state;
    const { onChange } = this.props;
    if (!toDelete) return;
    deleteRegistry(toDelete.secret_id, toDelete.scope, this.getTeamName());
    notification.success({ message: '已删除镜像仓库（Mock）' });
    this.setState({ toDelete: null });
    this.reload();
    if (onChange) onChange('delete');
  };

  handleQuickSetDefault = record => {
    if (record.is_default_push) {
      setDefaultPushRegistryBuiltin();
      notification.success({ message: '已恢复使用平台内置镜像仓库作为默认构建与发布仓库' });
    } else {
      setDefaultPushRegistryCustom(record.secret_id, record.namespace || '');
      notification.success({
        message: `已将「${record.secret_id}」设为默认构建与发布仓库`
      });
    }
    this.reload();
  };

  handleOpenDefaultModal = () => {
    const { defaultPush, globalList } = this.state;
    const fallbackId = (globalList[0] && globalList[0].secret_id) || '';
    this.setState({
      showDefaultModal: true,
      draftDefaultMode: defaultPush.mode,
      draftDefaultRegistryId: defaultPush.mode === 'custom' ? defaultPush.registryId : fallbackId,
      draftDefaultNamespace:
        defaultPush.mode === 'custom'
          ? defaultPush.namespace
          : (globalList[0] && globalList[0].namespace) || ''
    });
  };

  handleSaveDefaultPush = () => {
    const { draftDefaultMode, draftDefaultRegistryId, draftDefaultNamespace } = this.state;
    if (draftDefaultMode === 'builtin') {
      setDefaultPushRegistryBuiltin();
      notification.success({ message: '已切换为平台内置镜像仓库' });
      this.setState({ showDefaultModal: false });
      this.reload();
      return;
    }
    if (!draftDefaultRegistryId) {
      notification.warning({ message: '请先添加一个全局镜像仓库，再将其设为默认构建与发布仓库' });
      return;
    }
    setDefaultPushRegistryCustom(draftDefaultRegistryId, draftDefaultNamespace);
    notification.success({ message: '默认构建与发布仓库已更新' });
    this.setState({ showDefaultModal: false });
    this.reload();
  };

  renderDefaultPushStrip = (embedded = false) => {
    const { mode = 'global' } = this.props;
    const { defaultPush } = this.state;
    const isCustom = defaultPush.mode === 'custom';
    const reg = defaultPush.registry || BUILTIN_IMAGE_REGISTRY;
    const displayHost = String(reg.domain || '').replace(/^https?:\/\//, '');
    const fullTarget = defaultPush.namespace ? `${displayHost}/${defaultPush.namespace}` : displayHost;

    return (
      <div className={embedded ? styles.defaultStrip : styles.defaultStripCard}>
        <div className={styles.defaultInfo}>
          <div className={styles.defaultTitleRow}>
            <span className={`${styles.statusDot} ${isCustom ? styles.statusDotCustom : ''}`} />
            <span className={styles.defaultLabel}>
              {isCustom ? `默认构建/发布仓库：${reg.secret_id}` : '默认构建与发布仓库：内置镜像仓库（已就绪）'}
            </span>
            <span className={styles.domainChip}>{fullTarget}</span>
            {isCustom && <Tag color="blue" style={{ marginRight: 0 }}>外部仓库</Tag>}
          </div>
          <p className={styles.defaultDesc}>
            {isCustom
              ? '源码构建产物、离线镜像包导入与应用发布将默认推送到此全局仓库；随时可一键切回内置仓库。'
              : '平台默认自带内置镜像仓库，源码构建、离线包导入与本地发布开箱即用，无需额外配置。'}
          </p>
        </div>
        {mode === 'global' && (
          <div className={styles.defaultActions}>
            {isCustom && (
              <button
                type="button"
                className={styles.pillBtn}
                onClick={() => {
                  setDefaultPushRegistryBuiltin();
                  notification.success({ message: '已恢复使用内置镜像仓库' });
                  this.reload();
                }}
              >
                恢复内置
              </button>
            )}
            <button
              type="button"
              className={styles.pillBtn}
              onClick={this.handleOpenDefaultModal}
            >
              <Icon type="swap" />
              <span>{isCustom ? '切换仓库' : '切换外部仓库'}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  buildColumns = ({ editable = true, allowSetDefault = false }) => {
    const columns = [
      {
        title: '仓库名称',
        dataIndex: 'secret_id',
        key: 'secret_id',
        render: (text, record) => (
          <div className={styles.nameCell}>
            <span>{text}</span>
            {record.is_default_push && (
              <Tag color="blue" style={{ marginRight: 0 }}>默认构建/发布</Tag>
            )}
          </div>
        )
      },
      {
        title: '类型',
        dataIndex: 'hub_type',
        key: 'hub_type',
        width: 140,
        render: text => getImageRegistryTypeLabel(text)
      },
      {
        title: '仓库地址',
        dataIndex: 'domain',
        key: 'domain',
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
        title: '用户名',
        dataIndex: 'username',
        key: 'username',
        width: 150,
        render: text => text || '-'
      }
    ];

    if (editable) {
      columns.push({
        title: '操作',
        key: 'action',
        width: allowSetDefault ? 220 : 120,
        align: 'right',
        render: (_, record) => (
          <div className={styles.actionLinks}>
            {allowSetDefault && (
              <a onClick={() => this.handleQuickSetDefault(record)}>
                {record.is_default_push ? '取消默认' : '设为默认构建'}
              </a>
            )}
            <a onClick={() => this.handleOpenEdit(record)}>编辑</a>
            <a
              className={styles.dangerLink}
              onClick={() => this.setState({ toDelete: record })}
            >
              删除
            </a>
          </div>
        )
      });
    }

    return columns;
  };

  renderDefaultPushModal = () => {
    const {
      showDefaultModal,
      draftDefaultMode,
      draftDefaultRegistryId,
      draftDefaultNamespace,
      globalList
    } = this.state;

    if (!showDefaultModal) return null;

    return (
      <Modal
        title="配置默认构建与发布仓库"
        visible
        width={540}
        onCancel={() => this.setState({ showDefaultModal: false })}
        onOk={this.handleSaveDefaultPush}
        okText="保存设置"
        cancelText="取消"
      >
        <p className={styles.modalHint}>
          源码构建产物、离线镜像导入与应用发布将推送到此处指定的仓库。单机或默认场景下推荐使用平台内置仓库。
        </p>

        <Radio.Group
          style={{ width: '100%' }}
          value={draftDefaultMode}
          onChange={e => this.setState({ draftDefaultMode: e.target.value })}
        >
          <div
            className={`${styles.defaultOptionCard} ${
              draftDefaultMode === 'builtin' ? styles.defaultOptionCardActive : ''
            }`}
            onClick={() => this.setState({ draftDefaultMode: 'builtin' })}
          >
            <Radio value="builtin">
              <strong>使用平台内置镜像仓库（推荐）</strong>
            </Radio>
            <div style={{ marginLeft: 24, marginTop: 4, fontSize: 12.5, color: '#64748b' }}>
              地址：<code>{BUILTIN_IMAGE_REGISTRY.domain}</code>，无需配置账号密码，开箱即用。
            </div>
          </div>

          <div
            className={`${styles.defaultOptionCard} ${
              draftDefaultMode === 'custom' ? styles.defaultOptionCardActive : ''
            }`}
            onClick={() => this.setState({ draftDefaultMode: 'custom' })}
          >
            <Radio value="custom">
              <strong>指定一个全局外部镜像仓库</strong>
            </Radio>
            <div style={{ marginLeft: 24, marginTop: 4, fontSize: 12.5, color: '#64748b' }}>
              适用于多集群分发或需要统一推送到公司私有 Harbor / 云厂商镜像仓库的场景。
            </div>
          </div>
        </Radio.Group>

        {draftDefaultMode === 'custom' && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ marginBottom: 6, fontSize: 13, fontWeight: 500 }}>选择全局镜像仓库</div>
              {globalList.length > 0 ? (
                <Select
                  style={{ width: '100%' }}
                  value={draftDefaultRegistryId}
                  placeholder="请选择一个全局镜像仓库"
                  onChange={val => {
                    const matched = globalList.find(item => item.secret_id === val);
                    this.setState({
                      draftDefaultRegistryId: val,
                      draftDefaultNamespace: (matched && matched.namespace) || ''
                    });
                  }}
                >
                  {globalList.map(item => (
                    <Select.Option key={item.secret_id} value={item.secret_id}>
                      {item.secret_id} · {item.domain}
                    </Select.Option>
                  ))}
                </Select>
              ) : (
                <div style={{ fontSize: 13, color: '#d97706' }}>
                  当前尚未添加任何全局外部镜像仓库，请先点击「添加全局仓库」后再切换。
                </div>
              )}
            </div>
            <div>
              <div style={{ marginBottom: 6, fontSize: 13, fontWeight: 500 }}>推送命名空间（可选）</div>
              <Input
                value={draftDefaultNamespace}
                placeholder="例如：rainbond 或 library"
                onChange={e => this.setState({ draftDefaultNamespace: e.target.value })}
              />
            </div>
          </div>
        )}
      </Modal>
    );
  };

  renderGlobalMode = () => {
    const { embedded = false } = this.props;
    const { globalList } = this.state;

    const tableContent =
      globalList.length > 0 ? (
        <Table
          rowKey="secret_id"
          pagination={false}
          dataSource={globalList}
          columns={this.buildColumns({ editable: true, allowSetDefault: true })}
        />
      ) : (
        <div className={styles.emptyBox}>
          <div className={styles.emptyTitle}>暂未配置全局外部镜像仓库</div>
          <div className={styles.emptyDesc}>
            平台内置仓库已默认就绪；如需在所有团队中共享 Harbor、阿里云 ACR 等私有仓库，可在此添加。
          </div>
          <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
            添加全局仓库
          </Button>
        </div>
      );

    if (embedded) {
      return (
        <div className={styles.embeddedRoot}>
          {this.renderDefaultPushStrip(true)}
          <div className={styles.embeddedToolbar}>
            <div>
              <div className={styles.sectionTitle}>
                <span>全局镜像仓库列表</span>
                <Tag style={{ marginRight: 0 }}>{globalList.length}</Tag>
              </div>
              <div className={styles.sectionDesc}>
                所有团队创建组件时均可直接选用全局仓库；也可将其中任一仓库设为默认构建/发布仓库。
              </div>
            </div>
            <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
              添加全局仓库
            </Button>
          </div>
          <div className={`${styles.tableWrap} ${styles.embeddedTableWrap}`}>
            {tableContent}
          </div>
        </div>
      );
    }

    return (
      <div className={styles.panelRoot}>
        {this.renderDefaultPushStrip(false)}
        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <div>
              <h4 className={styles.sectionTitle}>
                <span>全局镜像仓库</span>
                <Tag style={{ marginRight: 0 }}>{globalList.length}</Tag>
              </h4>
              <p className={styles.sectionDesc}>
                由平台管理员维护，所有团队在创建镜像组件时均可直接使用。
              </p>
            </div>
            <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
              添加全局仓库
            </Button>
          </div>
          <div className={styles.tableWrap}>{tableContent}</div>
        </div>
      </div>
    );
  };

  renderTeamMode = () => {
    const { teamList } = this.state;
    const teamAlias = this.getTeamAlias();

    return (
      <div className={styles.panelRoot}>
        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <div>
              <h4 className={styles.sectionTitle}>
                <span>团队镜像仓库</span>
                <Tag color="cyan" style={{ marginRight: 0 }}>{teamList.length}</Tag>
              </h4>
              <p className={styles.sectionDesc}>
                归属团队「{teamAlias}」，仅本团队成员可见与共享；在创建组件页快捷添加的镜像仓库也会保存在此处。
              </p>
            </div>
            <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
              添加团队仓库
            </Button>
          </div>
          <div className={styles.tableWrap}>
            {teamList.length > 0 ? (
              <Table
                rowKey="secret_id"
                pagination={false}
                dataSource={teamList}
                columns={this.buildColumns({ editable: true, allowSetDefault: false })}
              />
            ) : (
              <div className={styles.emptyBox}>
                <div className={styles.emptyTitle}>当前团队暂未配置私有镜像仓库</div>
                <div className={styles.emptyDesc}>
                  添加后，本团队成员在创建组件时可直接从该仓库选择镜像。
                </div>
                <Button type="primary" icon="plus" onClick={this.handleOpenAdd}>
                  添加团队仓库
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  render() {
    const { mode = 'global' } = this.props;
    const {
      showFormModal,
      editData,
      toDelete,
      globalList,
      teamList,
      secretIdErrorKey,
      secretIdErrorMessage
    } = this.state;

    const existingForValidation =
      mode === 'global' ? globalList : [...teamList, ...globalList];

    return (
      <>
        {mode === 'team' ? this.renderTeamMode() : this.renderGlobalMode()}

        {showFormModal && (
          <AddOrEditImageRegistry
            scopeMode={mode === 'global' ? 'global' : 'team'}
            defaultScope={mode === 'global' ? 'global' : 'team'}
            teamAlias={this.getTeamAlias()}
            imageList={existingForValidation}
            secretIdErrorKey={secretIdErrorKey}
            secretIdErrorMessage={secretIdErrorMessage}
            data={editData}
            onOk={this.handleSubmitForm}
            onCancel={this.handleCloseForm}
          />
        )}

        {this.renderDefaultPushModal()}

        {toDelete && (
          <ConfirmModal
            onOk={this.handleConfirmDelete}
            title={`确认删除镜像仓库「${toDelete.secret_id}」？`}
            subDesc={
              toDelete.is_default_push
                ? '该仓库当前为默认构建与发布仓库，删除后将自动恢复为平台内置镜像仓库。'
                : '删除后，创建组件时将无法继续选择该仓库。'
            }
            desc={
              toDelete.scope === 'global'
                ? '此操作将移除该全局镜像仓库配置，影响所有团队的快捷选择列表。'
                : '此操作仅移除当前团队下的镜像仓库配置。'
            }
            onCancel={() => this.setState({ toDelete: null })}
          />
        )}
      </>
    );
  }
}
