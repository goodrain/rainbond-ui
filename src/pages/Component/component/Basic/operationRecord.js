/* eslint-disable camelcase */
import { Card, Col, Form, Icon, Row, Tooltip, Modal, Spin } from 'antd';
import { connect } from 'dva';
import moment from 'moment';
import React, { PureComponent } from 'react';
import { routerRedux } from 'dva/router';
import globalUtil from '../../../../utils/global';
import LogShow from '../LogShow';
import styles from './operation.less';
// eslint-disable-next-line import/first
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import {
  getOperationLogTooltipTitle,
  getOperationLogTooltipVisible,
  getOperationRecordMessage,
  getOperationRecordStatusClass,
  getOperationRecordTypeText,
  isOperationLogRunning,
  shouldShowOperationLogTooltipByDefault
} from './operationRecordHelpers';

@connect()
@Form.create()
class Index extends PureComponent {
  constructor(arg) {
    super(arg);
    this.state = {
      activeLogTooltipEventID: null,
      logVisible: false,
      selectEventID: '',
      showEventStream: false,
      isLoadingMore: false
    };
    this.sentinelRef = React.createRef();
    this.observer = null;
    this.debounceTimer = null;
  }

  componentDidMount() {
    this.setupObserver();
  }

  componentDidUpdate(prevProps) {
    const { logList, has_next } = this.props;
    // 当列表数据更新后，重置加载状态并重新设置观察器
    if (prevProps.logList !== logList) {
      if (this.state.isLoadingMore) {
        this.setState({ isLoadingMore: false });
      }
      // 数据更新后重新设置观察器
      setTimeout(() => this.setupObserver(), 100);
    }
    // 当 has_next 变化时重新设置观察器
    if (prevProps.has_next !== has_next) {
      this.setupObserver();
    }
  }

  componentWillUnmount() {
    if (this.observer) {
      this.observer.disconnect();
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
  }

  // 设置 IntersectionObserver
  setupObserver = () => {
    const { has_next } = this.props;

    // 清除旧的观察器
    if (this.observer) {
      this.observer.disconnect();
    }

    // 如果没有更多数据，不需要观察
    if (!has_next || !this.sentinelRef.current) return;

    this.observer = new IntersectionObserver(
      entries => {
        const entry = entries[0];
        if (entry.isIntersecting) {
          this.loadMore();
        }
      },
      { threshold: 0.1 }
    );

    this.observer.observe(this.sentinelRef.current);
  };

  // 防抖加载更多
  loadMore = () => {
    const { has_next, handleNextPage } = this.props;
    const { isLoadingMore } = this.state;

    if (!has_next || isLoadingMore) return;

    // 防抖处理
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      this.setState({ isLoadingMore: true });
      if (handleNextPage) {
        handleNextPage();
      }
    }, 200);
  };

  handleMore = () => {
    const { handleMore } = this.props;
    if (handleMore) {
      handleMore(true);
    }
  };

  showLogModal = (event_id, showEventStream, opt_type = '') => {
    const { isopenLog, onLogPush } = this.props;
    if (isopenLog && onLogPush) {
      onLogPush(false);
    }
    this.setState({
      logVisible: true,
      selectEventID: event_id,
      showEventStream
    });
  };

  handleLogTooltipVisibleChange = (eventID, visible) => {
    this.setState(({ activeLogTooltipEventID }) => {
      if (visible) {
        return { activeLogTooltipEventID: eventID };
      }
      return activeLogTooltipEventID === eventID
        ? { activeLogTooltipEventID: null }
        : null;
    });
  };

  handleCancel = () => {
    this.setState({
      logVisible: false
    });
  };

  showUserName = UserName => {
    if (UserName === 'system') {
      return (
        <FormattedMessage id="componentOverview.body.tab.overview.handle.system" />
      );
    }
    if (UserName) {
      return `@${UserName}`;
    }
    return '';
  };
  jumpExpansion = (bool = false, service_alias) => {
    if (!bool) {
      this.props.dispatch(
        routerRedux.push(
          `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${globalUtil.getSlidePanelComponentID()}&tab=expansion`
        )
      );
    } else {
      this.props.dispatch(
        routerRedux.push(
          `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${service_alias}&tab=overview`
        )
      );
    }
  };
  jumpMessage = (val, bool) => {
    const regex = /\[([\s\S]*)\]/;
    const match = val.match(regex);
    const msgregex = /(.+)(?=\[)/;
    const message = val.match(msgregex);
    const messageText = message?.[1] || '';

    if (bool) {
      return messageText;
    }

    let arr = [];
    if (match && match.length > 1) {
      arr = JSON.parse(match[0]);
    }

    if (!arr || arr.length === 0) {
      return <>({messageText})</>;
    }

    if (arr.length > 3) {
      return (
        <>
          ({messageText}
          <span
            style={{ color: '#3296fa', cursor: 'pointer' }}
            onClick={() => this.showJumpModal(arr)}
          >
            {formatMessage({ id: 'componentOverview.body.tab.overview.handle.Dependent' })}
          </span>
          )
        </>
      );
    }

    return (
      <>
        ({messageText}
        {arr.map((item, index) => (
          <span
            key={index}
            style={{ color: '#3296fa', cursor: 'pointer' }}
            onClick={() => this.jumpExpansion(true, item.service_alias)}
          >
            {item.service_cname}
          </span>
        ))}
        )
      </>
    );
  };
  showJumpModal = (arr) => {
    this.setState({
      showModal: true,
      showModalArr: arr
    });
  };

  hideModal = () => {
    this.setState({
      showModal: false
    });
  };
  parseVMRestoreProgress = progress => {
    if (!progress) {
      return null;
    }
    const parsed = parseFloat(String(progress).replace('%', ''));
    return Number.isNaN(parsed) ? null : parsed;
  };
  getVMRestoreStageText = restore => {
    const progress = restore && restore.progress;
    const parsedProgress = this.parseVMRestoreProgress(progress);
    if (parsedProgress !== null && parsedProgress < 100) {
      return `${formatMessage({ id: 'global.vmRestoreStage.downloading' })} ${progress}`;
    }
    return formatMessage({ id: 'global.vmRestoreStage.restoring' });
  };
  renderVMRestoreStatus = restore => {
    if (!restore) {
      return null;
    }
    const volumes = restore.data_volumes || [];
    const stageText = this.getVMRestoreStageText(restore);
    const title = (
      <div>
        <div>{stageText}</div>
        {volumes.map(volume => (
          <div key={volume.name || volume.phase}>
            {volume.name || '-'}: {volume.phase || '-'} {volume.progress || 'N/A'}
          </div>
        ))}
        {restore.message && <div>{restore.message}</div>}
      </div>
    );
    return (
      <Tooltip title={title}>
        <span className={styles.restoreProgress}>{stageText}</span>
      </Tooltip>
    );
  };

  getActivityStatusMeta = (finalStatus, status) => {
    if (isOperationLogRunning(finalStatus) || status === 'checking' || status === 'restoring') {
      return {
        tone: 'running',
        icon: 'loading',
        label: formatMessage({ id: 'componentOverview.body.tab.LogItem.hand', defaultMessage: '进行中' })
      };
    }
    if (status === 'success') {
      return {
        tone: 'success',
        icon: 'check',
        label: '成功'
      };
    }
    if (status === 'failure') {
      return {
        tone: 'failure',
        icon: 'close',
        label: '失败'
      };
    }
    if (status === 'timeout') {
      return {
        tone: 'neutral',
        icon: 'clock-circle',
        label: '超时'
      };
    }
    return {
      tone: 'neutral',
      icon: 'minus',
      label: status || '已完成'
    };
  };

  groupLogsByDate = (list = []) => {
    const todayKey = moment().format('YYYY-MM-DD');
    const yesterdayKey = moment().subtract(1, 'day').format('YYYY-MM-DD');
    const thisYear = moment().format('YYYY');
    const groups = [];
    const groupMap = {};

    list.forEach((item, index) => {
      const m = item && item.create_time ? moment(item.create_time) : null;
      const valid = m && m.isValid();
      const dateKey = valid ? m.format('YYYY-MM-DD') : 'unknown';

      if (!groupMap[dateKey]) {
        let label = '更早';
        let subLabel = '';
        if (dateKey === todayKey) {
          label = '今天';
          subLabel = m.format('MM月DD日');
        } else if (dateKey === yesterdayKey) {
          label = '昨天';
          subLabel = m.format('MM月DD日');
        } else if (valid) {
          label = m.format('YYYY') === thisYear ? m.format('MM月DD日') : m.format('YYYY-MM-DD');
          subLabel = m.format('YYYY') === thisYear ? m.format('YYYY年') : '';
        }
        groupMap[dateKey] = {
          dateKey,
          label,
          subLabel,
          items: []
        };
        groups.push(groupMap[dateKey]);
      }

      groupMap[dateKey].items.push({ item, index });
    });

    return groups;
  };

  getLocalizedEventSummary = ({
    optType,
    optTypeText,
    status,
    statusMeta,
    displayMessage,
    translatedMessage,
    reason,
    message
  }) => {
    if (optType === 'INITIATING') {
      return this.jumpMessage(message, true);
    }
    if (status === 'failure') {
      const failureText = [
        globalUtil.fetchReason(reason),
        translatedMessage || displayMessage
      ]
        .filter(Boolean)
        .join(' · ');
      return failureText || `${optTypeText}失败，请查看日志`;
    }
    if (translatedMessage) {
      return translatedMessage;
    }
    // 后端直接返回中文说明时原样展示（如「更新组件环境变量成功」）
    if (displayMessage && /[\u4e00-\u9fa5]/.test(displayMessage)) {
      return displayMessage;
    }
    if (statusMeta.tone === 'running') {
      return `正在执行「${optTypeText}」，请稍候…`;
    }
    if (status === 'timeout') {
      return `${optTypeText}超时，建议观察实例运行状态`;
    }
    const successSummaryMap = {
      'start-service': '组件实例已启动并恢复运行',
      start: '组件实例已启动并恢复运行',
      'stop-service': '组件运行实例已安全停止',
      stop: '组件运行实例已安全停止',
      'restart-service': '组件实例已完成重启',
      restart: '组件实例已完成重启',
      'upgrade-service': '组件配置与运行版本已更新',
      upgrade: '组件配置与运行版本已更新',
      'build-service': '组件构建完成，新版本已生成',
      deploy: '组件构建与部署已完成',
      'callback-update': '组件滚动更新已完成',
      'HorizontalUpgrade-service': '组件实例副本数已调整完成',
      'VerticalUpgrade-service': '组件内存与 CPU 配额已调整完成'
    };
    return successSummaryMap[optType] || `已完成${optTypeText}`;
  };

  render() {
    const { logList, has_next, recordLoading, isopenLog } = this.props;
    const { logVisible, selectEventID, showEventStream, showModalArr, showModal, isLoadingMore, activeLogTooltipEventID } = this.state;
    let showLogEvent = '';
    const dateGroups = this.groupLogsByDate(logList || []);

    return (
      <Card
        title={<FormattedMessage id='componentOverview.body.tab.overview.handle.operationRecord' />}
        loading={recordLoading}
        className={styles.operationCard}
      >
        <div className={styles.dateGroupStack}>
          {dateGroups.map(group => (
            <div key={group.dateKey} className={styles.dateGroupSection}>
              <div className={styles.dateGroupHeader}>
                <span className={styles.dateGroupLabel}>{group.label}</span>
                {group.subLabel && (
                  <span className={styles.dateGroupSub}>{group.subLabel}</span>
                )}
                <span className={styles.dateGroupCount}>{group.items.length} 条</span>
              </div>
              <div className={styles.dateGroupCard}>
                {group.items.map(({ item, index }) => {
                  const {
                    status,
                    final_status,
                    user_name,
                    opt_type,
                    reason,
                    message,
                    end_time,
                    syn_type,
                    event_id,
                    create_time,
                    vm_restore
                  } = item;
                  if (
                    isopenLog &&
                    isOperationLogRunning(final_status) &&
                    opt_type &&
                    opt_type.indexOf('build') > -1 &&
                    showLogEvent === ''
                  ) {
                    showLogEvent = event_id;
                  }
                  const UserNames = this.showUserName(user_name);
                  const displayMessage = getOperationRecordMessage(message);
                  const optTypeText = getOperationRecordTypeText(
                    opt_type,
                    globalUtil.fetchStateOptTypeText(opt_type)
                  );
                  const Messages = globalUtil.fetchMessageLange(message, status, opt_type);
                  const logTooltipTitle = getOperationLogTooltipTitle({
                    defaultTitle: formatMessage({ id: 'componentOverview.body.tab.overview.handle.lookLog' }),
                    detail: status === 'failure' ? displayMessage : ''
                  });
                  const canShowLog =
                    opt_type !== 'Unschedulable' &&
                    opt_type !== 'INITIATING' &&
                    syn_type === 0;
                  const showFailureLogTip = shouldShowOperationLogTooltipByDefault({
                    status,
                    canShowLog,
                    isLatestRecord: index === 0
                  });
                  const logTooltipVisible = getOperationLogTooltipVisible({
                    eventID: event_id,
                    activeEventID: activeLogTooltipEventID,
                    isLatestRecord: index === 0,
                    finalStatus: final_status,
                    showByDefault: showFailureLogTip
                  });
                  const showVMRestoreStage =
                    opt_type === 'vm-disk-restore' &&
                    final_status === '' &&
                    status === 'restoring';
                  const statusMeta = this.getActivityStatusMeta(final_status, status);
                  const durationText =
                    end_time && create_time && new Date(end_time).getTime()
                      ? globalUtil.fetchTime(
                          new Date(end_time).getTime() - new Date(create_time).getTime()
                        )
                      : '';
                  const exactTimeOnly = create_time
                    ? moment(create_time).locale('zh-cn').format('HH:mm:ss')
                    : '—';
                  const fullTimestamp = create_time
                    ? moment(create_time).locale('zh-cn').format('YYYY-MM-DD HH:mm:ss')
                    : '';
                  const isFailureBuild = status === 'failure' && opt_type === 'build-service';
                  const failureDetail =
                    status === 'failure'
                      ? this.getLocalizedEventSummary({
                          optType: opt_type,
                          optTypeText,
                          status,
                          statusMeta,
                          displayMessage,
                          translatedMessage: Messages,
                          reason,
                          message
                        })
                      : opt_type === 'INITIATING'
                        ? this.jumpMessage(message, true)
                        : '';

                  return (
                    <div
                      key={event_id}
                      className={`${styles.eventRowWrap} ${styles[getOperationRecordStatusClass(status)]}`}
                    >
                      <div className={styles.eventGridRow}>
                        {/* 1. 操作事件 */}
                        <div
                          className={styles.eventColAction}
                          style={opt_type === 'source-scan' ? { cursor: 'pointer' } : {}}
                          onClick={
                            opt_type === 'source-scan'
                              ? () => {
                                  this.props.dispatch(
                                    routerRedux.push(
                                      `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview?type=components&componentID=${globalUtil.getSlidePanelComponentID()}&tab=rainbond-sourcescan`
                                    )
                                  );
                                }
                              : undefined
                          }
                        >
                          <span className={`${styles.eventDot} ${styles[`eventDot_${statusMeta.tone}`]}`} />
                          <Tooltip title={optTypeText}>
                            <span className={styles.activityTitle}>{optTypeText}</span>
                          </Tooltip>
                        </div>

                        {/* 2. 状态（垂直对齐列） */}
                        <div className={styles.eventColStatus}>
                          {showVMRestoreStage ? (
                            this.renderVMRestoreStatus(vm_restore)
                          ) : (
                            <span className={`${styles.activityPill} ${styles[`activityPill_${statusMeta.tone}`]}`}>
                              {statusMeta.label}
                            </span>
                          )}
                        </div>

                        {/* 3. 操作人 */}
                        <div className={styles.eventColActor}>
                          <Tooltip title={UserNames || '系统'}>
                            <span>{UserNames || '系统'}</span>
                          </Tooltip>
                        </div>

                        {/* 4. 耗时 */}
                        <div className={styles.eventColDuration}>
                          {durationText || '—'}
                        </div>

                        {/* 5. 时间（组内只显示 HH:mm:ss，悬停看完整日期时间） */}
                        <div className={styles.eventColTime}>
                          <Tooltip title={fullTimestamp}>
                            <span>{exactTimeOnly}</span>
                          </Tooltip>
                        </div>

                        {/* 6. 日志操作 */}
                        <div className={styles.eventColLog}>
                          {canShowLog ? (
                            <Tooltip
                              visible={logTooltipVisible && !logVisible}
                              onVisibleChange={visible => this.handleLogTooltipVisibleChange(event_id, visible)}
                              placement="top"
                              arrowPointAtCenter
                              autoAdjustOverflow={false}
                              title={logTooltipTitle}
                            >
                              <button
                                type="button"
                                className={`${styles.eventLogLink} ${isFailureBuild ? styles.eventLogLinkDanger : ''}`}
                                onClick={() => {
                                  this.showLogModal(event_id, isOperationLogRunning(final_status), opt_type);
                                }}
                              >
                                <Icon type="file-text" />
                                <span>日志</span>
                              </button>
                            </Tooltip>
                          ) : (
                            <span className={styles.eventNoLog}>—</span>
                          )}
                        </div>
                      </div>

                      {failureDetail && (
                        <Tooltip title={failureDetail}>
                          <div className={styles.eventDetailSub}>{failureDetail}</div>
                        </Tooltip>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {showLogEvent && this.showLogModal(showLogEvent, true)}
          {(!logList || logList.length === 0) && (
            <div className={styles.activityEmpty}>
              <FormattedMessage id='componentOverview.body.tab.overview.handle.handler' />
            </div>
          )}
          {/* 哨兵元素：当滚动到这里时触发加载更多 */}
          {has_next && (
            <div
              ref={this.sentinelRef}
              style={{ height: 1, marginBottom: 10 }}
            />
          )}
          {isLoadingMore && (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <Spin size="small" />
            </div>
          )}
          {/* 已到底提示 */}
          {!has_next && logList && logList.length > 0 && (
            <div className={styles.activityEndHint}>
              <FormattedMessage id="componentOverview.body.tab.overview.handle.noMore" defaultMessage="没有更多了" />
            </div>
          )}
        </div>
        {logVisible && (
          <LogShow
            title={<FormattedMessage id='componentOverview.body.tab.overview.handle.log' />}
            width="90%"
            onOk={this.handleCancel}
            onCancel={this.handleCancel}
            showEventStream={showEventStream}
            EventID={selectEventID}
          />
        )}
        <Modal
          title={formatMessage({ id: 'componentOverview.body.tab.overview.handle.DependentCom' })}
          visible={showModal}
          onCancel={this.hideModal}
          footer={null}
        >
          <div>
            {showModalArr && showModalArr.length > 0 && showModalArr.map((item, index) => (
              <p
                key={index}
                style={{ color: '#3296fa', cursor: 'pointer' }}
                onClick={() => this.jumpExpansion(true, item.service_alias)}
              >
                {item.service_cname}
              </p>
            ))}
          </div>
        </Modal>
      </Card>
    );
  }
}

export default Index;
