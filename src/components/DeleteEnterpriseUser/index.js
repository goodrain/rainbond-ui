import React, { PureComponent } from 'react';
import { connect } from 'dva';
import { Alert, Avatar, Button, Collapse, Empty, Input, Modal, Select, Spin, Steps, Table, Tabs } from 'antd';
import { formatMessage } from '@/utils/intl';
import styles from './index.less';

const { Option } = Select;
const { Panel } = Collapse;
const { TabPane } = Tabs;
const { Step } = Steps;
const INHERIT = '__inherit__';
const t = (key, values) => formatMessage({ id: `userDeletion.${key}` }, values);
const successful = response => response && Number(response._condition) === 200;

@connect()
export default class DeleteEnterpriseUser extends PureComponent {
  state = {
    preview: null, previewLoading: true, error: '', step: 0, tab: 'owned',
    defaultOwner: undefined, overrides: {}, selected: [],
    query: '', filter: 'all', page: 1,
    candidateIds: [], candidateCache: {}, candidateQuery: '', candidatePage: 1,
    candidateTotal: 0, candidateLoading: false, candidateError: '',
    batchOwner: undefined, submitting: false
  };

  componentDidMount() {
    this.active = true;
    this.loadPreview();
  }

  componentWillUnmount() {
    this.active = false;
    this.previewVersion = (this.previewVersion || 0) + 1;
    this.candidateVersion = (this.candidateVersion || 0) + 1;
    clearTimeout(this.searchTimer);
  }

  scope = () => ({ enterprise_id: this.props.eid, user_id: this.props.userInfo.user_id });

  errorData = error => error?.response?.data || error?.data || {};

  errorMessage = error => this.errorData(error).msg_show || t('requestError');

  loadPreview = (preserve = false) => {
    const version = (this.previewVersion || 0) + 1;
    this.previewVersion = version;
    this.setState({ previewLoading: true, error: preserve ? this.state.error : '' });
    this.props.dispatch({
      type: 'userDeletion/preview',
      payload: this.scope(),
      callback: response => {
        if (!this.active || version !== this.previewVersion) return;
        if (!successful(response)) {
          this.setState({ previewLoading: false, error: response.msg_show || t('requestError') });
          return;
        }
        const preview = response.bean;
        const ownedIds = new Set(preview.owned_teams.map(team => team.tenant_id));
        this.setState(state => ({
          preview, previewLoading: false, step: preview.owned_teams.length ? 0 : 1,
          page: 1, selected: [],
          defaultOwner: preserve ? state.defaultOwner : undefined,
          overrides: preserve
            ? Object.keys(state.overrides).reduce((result, key) => {
              if (ownedIds.has(key)) result[key] = state.overrides[key];
              return result;
            }, {})
            : {}
        }));
        this.loadCandidates('', 1);
      },
      handleError: error => {
        if (this.active && version === this.previewVersion) {
          this.setState({ previewLoading: false, error: this.errorMessage(error) });
        }
      }
    });
  };

  loadCandidates = (query, page = 1) => {
    const version = (this.candidateVersion || 0) + 1;
    this.candidateVersion = version;
    this.setState({ candidateLoading: true, candidateError: '', candidateQuery: query });
    this.props.dispatch({
      type: 'userDeletion/candidates',
      payload: { ...this.scope(), query, page },
      callback: response => {
        if (!this.active || version !== this.candidateVersion) return;
        if (!successful(response)) {
          this.setState({ candidateLoading: false, candidateError: response.msg_show || t('requestError') });
          return;
        }
        this.setState(state => {
          const cache = { ...state.candidateCache };
          const ids = response.list.map(user => {
            const id = String(user.user_id);
            cache[id] = user;
            return id;
          });
          return {
            candidateCache: cache,
            candidateIds: Array.from(new Set(page === 1 ? ids : [...state.candidateIds, ...ids])),
            candidatePage: page, candidateTotal: response.total, candidateLoading: false
          };
        });
      },
      handleError: error => {
        if (this.active && version === this.candidateVersion) {
          this.setState({ candidateLoading: false, candidateError: this.errorMessage(error) });
        }
      }
    });
  };

  searchCandidates = query => {
    clearTimeout(this.searchTimer);
    this.candidateVersion = (this.candidateVersion || 0) + 1;
    this.setState({ candidateLoading: true, candidateQuery: query });
    this.searchTimer = setTimeout(() => {
      if (this.active) this.loadCandidates(query);
    }, 250);
  };

  loadMoreCandidates = event => {
    const { candidateLoading, candidateIds, candidateTotal, candidateQuery, candidatePage } = this.state;
    const { scrollTop, offsetHeight, scrollHeight } = event.target;
    if (!candidateLoading && candidateIds.length < candidateTotal && scrollTop + offsetHeight >= scrollHeight - 12) {
      this.loadCandidates(candidateQuery, candidatePage + 1);
    }
  };

  receiverId = team => this.state.overrides[team.tenant_id] || this.state.defaultOwner;

  receiverName = id => {
    const user = this.state.candidateCache[id];
    if (!user) return id || t('notAssigned');
    return user.real_name && user.real_name !== user.nick_name
      ? `${user.real_name}（${user.nick_name}）` : user.nick_name;
  };

  filteredTeams = () => {
    const { preview, query, filter, overrides } = this.state;
    const search = query.trim().toLowerCase();
    return (preview?.owned_teams || []).filter(team => {
      const matches = !search || `${team.tenant_alias} ${team.tenant_name}`.toLowerCase().includes(search);
      return matches && (filter !== 'pending' || !this.receiverId(team)) &&
        (filter !== 'custom' || overrides[team.tenant_id]);
    });
  };

  setOverride = (teamId, value) => {
    this.setState(state => {
      const overrides = { ...state.overrides };
      if (value && value !== INHERIT) overrides[teamId] = value;
      else delete overrides[teamId];
      return { overrides, error: '' };
    });
  };

  selectTeams = (teams, checked) => {
    this.setState(state => {
      const selected = new Set(state.selected);
      teams.forEach(team => {
        if (checked) selected.add(team.tenant_id);
        else selected.delete(team.tenant_id);
      });
      return { selected: Array.from(selected) };
    });
  };

  applyBatch = inherit => {
    this.setState(state => {
      const overrides = { ...state.overrides };
      state.selected.forEach(id => {
        if (inherit) delete overrides[id];
        else if (state.batchOwner) overrides[id] = state.batchOwner;
      });
      return { overrides, selected: [], batchOwner: undefined, error: '' };
    });
  };

  handleSubmit = () => {
    const { preview, defaultOwner, overrides, submitting, previewLoading } = this.state;
    if (!preview || previewLoading || submitting || preview.owned_teams.some(team => !this.receiverId(team))) return;
    this.setState({ submitting: true, error: '' });
    this.props.dispatch({
      type: 'userDeletion/deleteUser',
      payload: {
        ...this.scope(), default_owner_id: defaultOwner || null,
        owner_overrides: overrides, ownership_version: preview.ownership_version
      },
      callback: response => {
        if (!this.active) return;
        this.setState({ submitting: false });
        if (successful(response)) this.props.onSuccess(response);
        else this.setState({ error: response.msg_show || t('requestError') });
      },
      handleError: error => {
        if (!this.active) return;
        const data = this.errorData(error);
        const info = data.data?.bean || data.bean || {};
        const invalid = new Set((info.invalid_receiver_ids || []).map(String));
        this.setState(state => {
          const next = { ...state.overrides };
          Object.keys(next).forEach(key => {
            if (invalid.has(String(next[key]))) delete next[key];
          });
          return {
            submitting: false, error: this.errorMessage(error), overrides: next,
            defaultOwner: invalid.has(String(state.defaultOwner)) ? undefined : state.defaultOwner
          };
        }, () => {
          if (info.refresh_preview) this.loadPreview(true);
        });
      }
    });
  };

  renderReceiverSelect = (value, onChange, team) => {
    const { candidateCache, candidateIds, candidateLoading, candidateQuery, defaultOwner, overrides, submitting } = this.state;
    const selected = [defaultOwner, this.state.batchOwner, ...Object.values(overrides)].filter(Boolean);
    const ids = Array.from(new Set([...candidateIds, ...selected])).filter(id => candidateCache[id]);
    return (
      <Select
        id={team ? `team-receiver-${team.tenant_id}` : undefined}
        aria-label={team ? t('teamReceiver', { team: team.tenant_alias }) : t('receiver')}
        className={styles.receiverSelect}
        value={value}
        onChange={onChange}
        showSearch
        filterOption={false}
        allowClear={!team}
        disabled={submitting}
        placeholder={t('selectReceiver')}
        notFoundContent={candidateLoading ? <Spin size="small" /> : t('noCandidates')}
        onSearch={this.searchCandidates}
        onPopupScroll={this.loadMoreCandidates}
        onDropdownVisibleChange={visible => {
          if (visible && candidateQuery) {
            clearTimeout(this.searchTimer);
            this.loadCandidates('');
          }
        }}
      >
        {team && (
          <Option value={INHERIT}>
            {defaultOwner ? t('inheritReceiver', { name: this.receiverName(defaultOwner) }) : t('followDefault')}
          </Option>
        )}
        {ids.map(id => <Option key={id} value={id}>{this.receiverName(id)}</Option>)}
      </Select>
    );
  };

  renderOwnedTeams = () => {
    const { defaultOwner, overrides, selected, batchOwner, filter, query, page, submitting, candidateError } = this.state;
    const teams = this.filteredTeams();
    const customCount = Object.keys(overrides).length;
    const total = this.state.preview.owned_teams.length;
    const columns = [
      {
        title: t('team'), dataIndex: 'tenant_alias',
        render: (name, team) => <div><div>{name}</div><div className={styles.secondary}>{team.tenant_name}</div></div>
      },
      { title: t('applications'), dataIndex: 'app_count', width: 70, align: 'right' },
      {
        title: t('receiver'), key: 'receiver', width: '46%',
        render: (_, team) => {
          const id = this.receiverId(team);
          const user = this.state.candidateCache[id];
          const isMember = user?.member_team_ids?.includes(team.tenant_id);
          return (
            <div>
              {this.renderReceiverSelect(overrides[team.tenant_id] || INHERIT, value => this.setOverride(team.tenant_id, value), team)}
              <div className={overrides[team.tenant_id] ? styles.customSource : styles.secondary}>
                {id
                  ? `${t(overrides[team.tenant_id] ? 'customSource' : 'defaultSource')} · ${t(isMember ? 'alreadyMember' : 'willJoin')}`
                  : t('notAssigned')}
              </div>
            </div>
          );
        }
      }
    ];
    return (
      <div>
        <div className={styles.unified}>
          <div className={styles.labelRow}>
            <span>{t('defaultReceiver')}</span>
            <span className={styles.secondary}>{t('defaultScope', { count: total - customCount })}</span>
          </div>
          <div className={styles.defaultSelect}>
            {this.renderReceiverSelect(defaultOwner, value => this.setState({ defaultOwner: value, error: '' }))}
          </div>
          <p className={styles.hint}>{t('defaultHint')}</p>
        </div>
        {candidateError && (
          <Alert type="error" showIcon className={styles.alert} message={candidateError}
            description={<Button type="link" onClick={() => this.loadCandidates('')}>{t('retryCandidates')}</Button>} />
        )}
        <div className={styles.toolbar}>
          <div className={styles.filters}>
            <Input.Search
              aria-label={t('searchTeams')} placeholder={t('searchTeams')} value={query} disabled={submitting}
              onChange={event => this.setState({ query: event.target.value, page: 1 })}
              className={styles.search}
            />
            <Select aria-label={t('filterTeams')} value={filter} disabled={submitting}
              onChange={value => this.setState({ filter: value, page: 1 })} className={styles.filter}>
              <Option value="all">{t('allTeams')}</Option>
              <Option value="pending">{t('pendingTeams')}</Option>
              <Option value="custom">{t('customTeams')}</Option>
            </Select>
          </div>
          <span className={styles.secondary}>{t('customCount', { count: customCount })}</span>
        </div>
        {selected.length > 0 && (
          <div className={styles.batch}>
            <span>{t('selectedCount', { count: selected.length })}</span>
            <div className={styles.batchSelect}>
              {this.renderReceiverSelect(batchOwner, value => this.setState({ batchOwner: value }))}
            </div>
            <Button disabled={!batchOwner || submitting} onClick={() => this.applyBatch(false)}>{t('apply')}</Button>
            <Button type="link" disabled={submitting} onClick={() => this.applyBatch(true)}>{t('restoreDefault')}</Button>
            <Button type="link" disabled={submitting} onClick={() => this.setState({ selected: [] })}>{t('clearSelection')}</Button>
          </div>
        )}
        {teams.length > 6 && (
          <Button type="link" className={styles.selectAll} disabled={submitting}
            onClick={() => this.selectTeams(teams, true)}>{t('selectAllResults', { count: teams.length })}</Button>
        )}
        <Table
          size="small" rowKey="tenant_id" columns={columns} dataSource={teams} scroll={{ x: 560 }}
          rowSelection={{
            selectedRowKeys: selected,
            getCheckboxProps: () => ({ disabled: submitting }),
            onSelect: (team, checked) => this.selectTeams([team], checked),
            onSelectAll: (checked, selectedRows, changedRows) => this.selectTeams(changedRows, checked)
          }}
          pagination={{
            current: Math.min(page, Math.max(1, Math.ceil(teams.length / 6))), pageSize: 6,
            onChange: next => this.setState({ page: next }), showTotal: count => t('totalTeams', { count }),
            hideOnSinglePage: true
          }}
          locale={{ emptyText: <Empty description={t('noTeams')} image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </div>
    );
  };

  renderJoinedTeams = () => (
    <div>
      <Alert type="info" showIcon message={t('joinedHint')} className={styles.alert} />
      <Table size="small" rowKey="tenant_id" dataSource={this.state.preview.joined_teams}
        columns={[
          { title: t('team'), dataIndex: 'tenant_alias' },
          { title: t('currentOwner'), dataIndex: 'owner_name', render: name => name || '-' },
          { title: t('handling'), key: 'handling', render: () => t('autoLeave') }
        ]}
        pagination={{ pageSize: 6, hideOnSinglePage: true }}
      />
    </div>
  );

  renderReview = () => {
    const { preview, candidateCache } = this.state;
    const groups = {};
    let joining = 0;
    preview.owned_teams.forEach(team => {
      const id = this.receiverId(team);
      if (!groups[id]) groups[id] = [];
      groups[id].push(team);
      if (!candidateCache[id]?.member_team_ids?.includes(team.tenant_id)) joining += 1;
    });
    return (
      <div>
        <Alert type="warning" showIcon className={styles.alert}
          message={t('reviewSummary', {
            owned: preview.owned_teams.length, joined: preview.joined_teams.length,
            name: this.props.userInfo.nick_name
          })}
          description={t('resourcesContinue')}
        />
        {preview.owned_teams.length > 0 ? (
          <div>
            <h3 className={styles.sectionTitle}>{t('handoverDetails')}</h3>
            <Collapse bordered={false}>
              {Object.keys(groups).map(id => (
                <Panel key={id} header={<div className={styles.reviewHeader}>
                  <span>{this.receiverName(id)}</span><span>{t('totalTeams', { count: groups[id].length })}</span>
                </div>}>
                  <div className={styles.secondary}>{groups[id].map(team => team.tenant_alias).join(t('listSeparator'))}</div>
                </Panel>
              ))}
            </Collapse>
            {joining > 0 && <p className={styles.hint}>{t('joiningCount', { count: joining })}</p>}
          </div>
        ) : <p className={styles.secondary}>{t('noOwnedTeams')}</p>}
      </div>
    );
  };

  render() {
    const { preview, previewLoading, error, submitting, step, tab } = this.state;
    const { userInfo, onCancel } = this.props;
    const pending = (preview?.owned_teams || []).filter(team => !this.receiverId(team)).length;
    const ready = !!preview && !previewLoading && !pending;
    return (
      <Modal visible width={880} title={t('title')} destroyOnClose maskClosable={false} keyboard={!submitting}
        onCancel={() => { if (!submitting) onCancel(); }}
        footer={<div className={styles.footer}>
          <span className={pending ? styles.pending : styles.secondary} role="status" aria-live="polite">
            {preview && !previewLoading
              ? (step === 1 ? t('cannotLogin') : t(pending ? 'pendingCount' : 'readyCount', { count: pending || preview.owned_teams.length }))
              : t('loadingPreview')}
          </span>
          <div className={styles.actions}>
            <Button disabled={submitting} onClick={onCancel}>{t('cancel')}</Button>
            {step === 1 && preview?.owned_teams.length > 0 &&
              <Button disabled={submitting || previewLoading} onClick={() => this.setState({ step: 0 })}>{t('back')}</Button>}
            {step === 0
              ? <Button type="primary" disabled={!ready || submitting} onClick={() => this.setState({ step: 1, error: '' })}>{t('next')}</Button>
              : <Button type="danger" loading={submitting} disabled={!ready} onClick={this.handleSubmit}>
                {t(preview?.owned_teams.length ? 'confirmHandover' : 'confirmDelete')}
              </Button>}
          </div>
        </div>}
      >
        <Steps size="small" current={step} className={styles.steps}>
          <Step title={t('handoverStep')} /><Step title={t('deleteStep')} />
        </Steps>
        <div className={styles.person}>
          <Avatar className={styles.avatar}>{(userInfo.nick_name || '?').slice(0, 1).toUpperCase()}</Avatar>
          <div><span>{userInfo.nick_name}</span><span className={styles.targetLabel}>{t('targetUser')}</span>
            {preview && <div className={styles.secondary}>
              {t('teamSummary', { owned: preview.owned_teams.length, joined: preview.joined_teams.length })}
            </div>}
          </div>
        </div>
        {error && <Alert type="error" showIcon message={error} className={styles.alert}
          description={!preview && <Button type="link" onClick={() => this.loadPreview()}>{t('retryPreview')}</Button>} />}
        <Spin spinning={previewLoading}>
          {preview ? (step === 0 ? (
            <Tabs activeKey={tab} onChange={value => this.setState({ tab: value })}>
              <TabPane key="owned" tab={t('ownedTab', { count: preview.owned_teams.length })}>{this.renderOwnedTeams()}</TabPane>
              <TabPane key="joined" tab={t('joinedTab', { count: preview.joined_teams.length })}>{this.renderJoinedTeams()}</TabPane>
            </Tabs>
          ) : this.renderReview()) : <div className={styles.loadingSpace} />}
        </Spin>
      </Modal>
    );
  }
}
