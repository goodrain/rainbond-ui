/* eslint-disable class-methods-use-this */
/* eslint-disable no-unused-expressions */
/* eslint-disable array-callback-return */
/* eslint-disable camelcase */
/* eslint-disable react/sort-comp */
import { Button, Card, notification } from 'antd';
import { connect } from 'dva';
import PropTypes from 'prop-types';
import React, { Fragment, PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import LogProcress from '../../components/LogProcress';
import { getActionLogDetail } from '../../services/app';
import appAcionLogUtil from '../../utils/app-action-log-util';
import dateUtil from '../../utils/date-util';
import handleAPIError from '../../utils/error';
import globalUtil from '../../utils/global';
import regionUtil from '../../utils/region';
import teamUtil from '../../utils/team';
import userUtil from '../../utils/user';
import Basic from './component/Basic/index';
import VMProfilePanel from './component/Basic/VMProfilePanel';
import OperationRecord from './component/Basic/operationRecord';
import BuildHistory from './component/BuildHistory/index';
import Instance from './component/Instance/index';
import styles from './Index.less';
import { shouldRefreshVMProfileForVNC } from './vmProfileRefreshHelpers';
import { shouldLoadStorageUsage } from '../../components/SlidePanel/components/componentViewPerformance';
const { getComponentPollingDelay, createComponentPollingGuard } = require('./componentPolling');

const ButtonGroup = Button.Group;

@connect(({ user, appControl }) => ({
  currUser: user.currentUser,
  appDetail: appControl.appDetail
}))
class LogItem extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      status: '',
      resultStatus: '',
      opened: false,
      logType: 'info',
      logs: []
    };
  }
  static contextTypes = {
    isActionIng: PropTypes.func,
    appRolback: PropTypes.func
  };
  showLogType = () => {
    const { status, opened } = this.state;
    if (status === 'ing' || !opened) return 'none';
    return '';
  };

  componentDidMount() {
    const { data } = this.props;
    if (data) {
      if (this.ref) {
        this.ref.querySelector('.actioncn').textContent = appAcionLogUtil.getActionCN(data);
        if (appAcionLogUtil.isSuccess(data)) {
          this.onSuccess();
        }
        if (appAcionLogUtil.isFail(data)) {
          this.onFail(data);
        }
        if (appAcionLogUtil.isTimeout(data)) {
          this.onTimeout(data);
        }
        if (appAcionLogUtil.isActioning(data)) {
          this.setState({ status: 'ing' });
          this.ref.querySelector('.actionresultcn').textContent = formatMessage({id:'componentOverview.body.tab.LogItem.hand'});
          this.context.isActionIng(true);
        }
        this.ref.querySelector('.action-user').textContent = `@${appAcionLogUtil.getActionUser(data)}`;
      }
    }
  }

  loadLog = () => {
    getActionLogDetail({
      app_alias: this.props.appAlias,
      level: this.state.logType,
      team_name: globalUtil.getCurrTeamName(),
      event_id: this.props.data.event_id
    }).then(data => {
      if (data) {
        this.setState({
          logs: data.list || []
        });
      }
    });
  };
  getSocketUrl = () => {
    const currTeam = userUtil.getTeamByTeamName(
      this.props.currUser,
      globalUtil.getCurrTeamName()
    );
    const currRegionName = globalUtil.getCurrRegionName();

    if (currTeam) {
      const region = teamUtil.getRegionByName(currTeam, currRegionName);

      if (region) {
        return regionUtil.getEventWebSocketUrl(region);
      }
    }
    return '';
  };

  onClose = () => {
    this.isDoing = false;
  };
  onSuccess = data => {
    this.setState({ resultStatus: 'success' });
    this.ref.querySelector('.actionresultcn').textContent = formatMessage({id:'componentOverview.body.tab.LogItem.complete'});
  };
  onTimeout = data => {
    this.setState({ resultStatus: 'timeout' });
    this.ref.querySelector('.actionresultcn').textContent = formatMessage({id:'componentOverview.body.tab.LogItem.timeout'});

    this.ref.querySelector(
      '.action-error-msg'
    ).textContent = `(${appAcionLogUtil.getFailMessage(data)})`;
  };
  onFail = data => {
    this.setState({ resultStatus: 'fail' });
    this.ref.querySelector('.actionresultcn').textContent = formatMessage({id:'componentOverview.body.tab.LogItem.fail'});

    this.ref.querySelector(
      '.action-error-msg'
    ).textContent = `(${appAcionLogUtil.getFailMessage(data)})`;
  };
  onComplete = data => {
    this.setState({ status: '' });
    this.context.isActionIng(false);
    this.close();
  };
  getLogContHeight = () => {
    const { status, opened } = this.state;
    if (status === 'ing' && !opened) return 15;
    if (opened) return 'auto';
    return 0;
  };
  open = () => {
    this.setState(
      {
        opened: true,
        logType: 'info'
      },
      () => {
        this.loadLog();
      }
    );
  };
  close = () => {
    this.setState({ opened: false });
  };
  changeLogType = type => {
    if (type === this.state.logType) {
      return;
    }
    this.setState(
      {
        logType: type,
        logs: []
      },
      () => {
        this.loadLog();
      }
    );
  };
  saveRef = ref => {
    this.ref = ref;
  };
  getResultClass = () => {
    const { resultStatus } = this.state;
    if (resultStatus === 'fail') return styles.fail;
    if (resultStatus === 'success') return styles.success;
    return '';
  };
  handleRollback = () => {
    this.context.appRolback(
      appAcionLogUtil.getRollbackVersion(this.props.data)
    );
  };
  render() {
    const { status, opened, logType, logs } = this.state;
    const { data } = this.props;
    const box = document.getElementById('box');
    if (!data) {
      return null;
    }

    return (
      <div
        ref={this.saveRef}
        className={`${styles.logItem} ${this.getResultClass()}`}
      >
        <div className={styles.logItemDate}>
          <span className={styles.time}>
            {appAcionLogUtil.getActionTime(data)}
          </span>
          <span className={styles.date}>
            {dateUtil.dateToCN(
              appAcionLogUtil.getActionDateTime(data),
              'yyyy-MM-dd'
            )}
          </span>
        </div>
        <div className={styles.logItemMain}>
          <div className={styles.hd}>
            <label className={styles.tit}>
              <span className="actioncn" />
              <span className="actionresultcn" />
              <span className="action-error-msg" />
              <span className="action-user" />
            </label>
            <div className={styles.btns}>
              {!opened ? (
                <span onClick={this.open} className={styles.btn}>
                  <FormattedMessage id='componentOverview.body.tab.LogItem.details'/>
                </span>
              ) : (
                <span onClick={this.close} className={styles.btn}>
                  <FormattedMessage id='componentOverview.body.tab.LogItem.put'/>
                </span>
              )}
            </div>
          </div>
          {appAcionLogUtil.isShowCommitInfo(data) ? (
            <div className={styles.codeVersion}>
              <div className={styles.versionInfo}>
                <FormattedMessage id='componentOverview.body.tab.LogItem.information'/> {appAcionLogUtil.getCommitLog(data)}
              </div>
              <div className={styles.versionAuthor}>
                #{appAcionLogUtil.getCodeVersion(data)}
                by {appAcionLogUtil.getCommitUser(data)}
              </div>
            </div>
          ) : (
            ''
          )}

          <ButtonGroup
            style={{
              display: this.showLogType()
            }}
            size="small"
            className={styles.logTypeBtn}
          >
            <Button
              onClick={() => {
                this.changeLogType('info');
              }}
              className={logType === 'info' ? 'active' : ''}
              type="dashed"
            >
              <FormattedMessage id='componentOverview.body.tab.LogItem.info'/>
            </Button>
            <Button
              onClick={() => {
                this.changeLogType('debug');
              }}
              className={logType === 'debug' ? 'active' : ''}
              type="dashed"
            >
              <FormattedMessage id='componentOverview.body.tab.LogItem.debug'/>
            </Button>
            <Button
              onClick={() => {
                this.changeLogType('error');
              }}
              className={logType === 'error' ? 'active' : ''}
              type="dashed"
            >
              <FormattedMessage id='componentOverview.body.tab.LogItem.error'/>
            </Button>
          </ButtonGroup>
          <div
            style={{
              height: this.getLogContHeight(),
              maxHeight: 350,
              overflowY: 'auto'
            }}
            className={`${styles.logContent} logs-cont`}
          >
            {/* 动态日志 */}
            {status === 'ing' ? (
              <LogProcress
                resover
                onClose={this.onClose}
                onComplete={this.onComplete}
                onSuccess={this.onSuccess}
                onTimeout={this.onTimeout}
                onFail={this.onFail}
                socketUrl={this.getSocketUrl()}
                eventId={data.event_id}
                opened={opened}
                list={this.state.logs}
              />
            ) : (
              <div>
                {logs &&
                  logs.length > 0 &&
                  logs.map((item, index) => (
                    <p key={index}>
                      <span
                        style={{
                          marginRight: 10
                        }}
                      >
                        {dateUtil.format(item.time, 'hh:mm:ss')}
                      </span>
                      <span>{item.message}</span>
                    </p>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
}

// eslint-disable-next-line react/no-multi-comp
class LogList extends PureComponent {
  render() {
    const { list } = this.props;
    return (
      <div className={styles.logs}>
        {list.map(item => (
          <LogItem
            appDetail={this.props.appDetail}
            key={item.event_id}
            appAlias={this.props.appAlias}
            data={item}
          />
        ))}
      </div>
    );
  }
}

// eslint-disable-next-line react/no-multi-comp
@connect(
  ({ user, appControl, teamControl }) => ({
    currUser: user.currentUser,
    appRequest: appControl.appRequest,
    appRequestRange: appControl.appRequestRange,
    requestTime: appControl.requestTime,
    requestTimeRange: appControl.requestTimeRange,
    appDisk: appControl.appDisk,
    appMemory: appControl.appMemory,
    pluginsList: teamControl.pluginsList,
    appDetail: appControl.appDetail
  }),
  null,
  null,
  { withRef: true }
)
export default class Index extends PureComponent {
  constructor(arg) {
    super(arg);
    this.state = {
      logList: [],
      recordLoading: true,
      page: 1,
      page_size: 6,
      // 安装的性能分析插件
      disk: 0,
      memory: 0,
      resourcesLoading: true,
      beanData: null,
      dataList: [],
      runLoading: true,
      new_pods: null,
      old_pods: null,
      more: false,
      current_version: null,
      pages: 1,
      pageSize: 10,
      total: 0,
      status: '',
      isopenLog: false,
      buildSource: null,
      componentTimers: this.props.timers,
      storageUsed: {
        value: 0,
        unit: 'MB'
      }
    };
    this.storageUsageRequested = false;
    this.operationLogPollFailures = 0;
    this.podsPollFailures = 0;
    this.pollingEnabled = false;
    this.pollingGuard = createComponentPollingGuard(
      () => this.mounted && this.pollingEnabled,
      () => this.getPollingIdentity()
    );
  }
  static contextTypes = {
    isActionIng: PropTypes.func,
    appRolback: PropTypes.func
  };
  componentDidMount() {
    this.mounted = true;
    this.pollingEnabled = !!this.props.timers;
    this.pollingIdentity = this.getPollingIdentity();
    if (this.props.method !== 'vm') {
      this.loadBuildSourceInfo();
      this.getVersionList();
    }
    this.fetchAppDiskAndMemory();
    this.load();
    this.refreshVMProfileForVNC();
  }

  componentDidUpdate(prevProps) {
    this.syncPolling();
    const signal = this.props.runtimeRefresh;
    if (signal && signal !== prevProps.runtimeRefresh && signal.identity === this.getPollingIdentity()) {
      this.refreshRuntime(signal.reset);
    }
    if (prevProps.status !== this.props.status) {
      this.refreshVMProfileForVNC();
    }
    if (prevProps.pluginsList !== this.props.pluginsList) {
      this.loadStorageUsageIfNeeded(this.props.pluginsList);
    }
  }

  componentWillReceiveProps(nextProps) {
    const { status: newStatus, timers: newTimers } = nextProps;
    const { status, timers } = this.props;

    if (newStatus !== status) {
      this.setState({ status: newStatus });
    }

    if (newTimers !== timers || this.getPollingIdentity(nextProps) !== this.pollingIdentity) {
      this.resetPolling();
      this.setState({ componentTimers: !!newTimers });
    }
  }

  componentWillUnmount() {
    this.mounted = false;
    this.resetPolling();
  }
  getPollingIdentity = (props = this.props) => JSON.stringify([
    globalUtil.getCurrTeamName(), globalUtil.getCurrRegionName(), props.appAlias
  ]);

  resetPolling = () => {
    this.pollingEnabled = false;
    this.afterPodRead = null;
    this.pollingGuard.invalidate();
    this.operationLogRefreshPending = null;
    this.closeTimer();
  };

  syncPolling = () => {
    const identity = this.getPollingIdentity();
    const enabled = !!this.props.timers;
    if (identity !== this.pollingIdentity || enabled !== this.pollingEnabled) {
      this.resetPolling();
      this.pollingIdentity = identity;
      this.pollingEnabled = enabled;
      this.operationLogPollFailures = 0;
      this.podsPollFailures = 0;
      if (enabled) this.load();
    }
  };
  load = () => {
    this.fetchPods(true);
    this.fetchOperationLog(true);
    this.loadStorageUsageIfNeeded(this.props.pluginsList);
  };
  closeTimer = () => {
    if (this.fetchOperationLogTimer) {
      clearTimeout(this.fetchOperationLogTimer);
      this.fetchOperationLogTimer = null;
    }
    if (this.fetchPodsTimer) {
      clearTimeout(this.fetchPodsTimer);
      this.fetchPodsTimer = null;
    }
  };

  fetchAppDiskAndMemory() {
    this.props.dispatch({
      type: 'appControl/getAppResource',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appAlias
      },
      callback: data => {
        if (data && data.bean) {
          this.setState({
            disk: data.bean.disk || 0,
            memory: data.bean.memory || 0
          });
        }
        this.handleResourcesLoading();
      },
      handleError: err => {
        this.handleResourcesLoading();
        this.handleError(err);
      }
    });
  }
  handleResourcesLoading = () => {
    this.setState({
      resourcesLoading: false
    });
  };

  fetchOperationLog = (isCycle, isopenLog = false) => {
    if (!this.mounted || !this.pollingEnabled) return;
    const request = this.pollingGuard.begin('events');
    if (!request) {
      if (!isCycle) this.operationLogRefreshPending = { isopenLog };
      return;
    }
    const shouldCycle = isCycle || !!this.fetchOperationLogTimer;
    clearTimeout(this.fetchOperationLogTimer);
    this.fetchOperationLogTimer = null;
    const refreshPending = () => {
      if (!this.operationLogRefreshPending) return false;
      const pending = this.operationLogRefreshPending;
      this.operationLogRefreshPending = null;
      this.fetchOperationLog(shouldCycle, pending.isopenLog);
      return true;
    };
    this.props.dispatch({
      type: 'appControl/fetchOperationLog',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appAlias,
        target: 'service',
        page: this.state.page,
        page_size: this.state.page_size
      },
      callback: res => {
        if (!request.complete() || refreshPending()) return;
        if (res && res.status_code === 200) {
          this.operationLogPollFailures = 0;
          this.setState(
            {
              isopenLog,
              has_next: res.has_next || false,
              logList: res.list || [],
              recordLoading: false
            },
            () => {
              if (shouldCycle && request.isCurrent()) {
                this.handleTimers(
                  'fetchOperationLogTimer',
                  () => {
                    this.fetchOperationLog(true);
                  },
                  getComponentPollingDelay({
                    status: this.props.status && this.props.status.status
                  })
                );
              }
            }
          );
        }
      },
      handleError: err => {
        if (!request.complete() || refreshPending()) return;
        this.operationLogPollFailures += 1;
        this.handleError(err);
        if (shouldCycle) {
          this.handleTimers(
            'fetchOperationLogTimer',
            () => {
              this.fetchOperationLog(true);
            },
            getComponentPollingDelay({ failureCount: this.operationLogPollFailures })
          );
        }
      }
    });
  };

  handleError = err => {
    const { componentTimers } = this.state;
    if (!componentTimers) {
      return null;
    }
    handleAPIError(err);
  };
  handleTimers = (timerName, callback, times) => {
    if (!this.mounted || !this.pollingEnabled) {
      return null;
    }
    if (this[timerName]) {
      clearTimeout(this[timerName]);
    }
    const isCurrent = this.pollingGuard.checkpoint();
    this[timerName] = setTimeout(() => {
      this[timerName] = null;
      if (isCurrent()) callback();
    }, times);
  };

  handleNextPage = () => {
    this.setState(
      {
        page: 1,
        page_size: this.state.page_size * (this.state.page + 1)
      },
      () => {
        this.fetchOperationLog(false);
      }
    );
  };

  handleRollback = data => {
    this.context.appRolback(data);
  };

  refreshRuntime = reset => {
    if (!this.mounted || !this.pollingEnabled) return;
    if (reset) {
      this.pollingGuard.invalidate();
      this.closeTimer();
      this.operationLogRefreshPending = null;
      this.fetchOperationLog(true);
      this.fetchAppDiskAndMemory();
      this.getVersionList();
    }
    this.fetchPods(true);
  };

  resolveCurrentInstance = (name, selected) => {
    const previous = [...(this.state.new_pods || []), ...(this.state.old_pods || [])];
    this.afterPodRead = list => {
      const latest = [...list.new_pods, ...list.old_pods];
      if (latest.some(pod => pod.pod_name === name)) selected(name);
      else if (previous.length === 1 && latest.length === 1) selected(latest[0].pod_name);
    };
    this.fetchPods(true);
  };

  onAction = action => {
    this.fetchOperationLog(false);
    this.getVersionList();
  };
  onLogPush = isopen => {
    this.fetchOperationLog(false, isopen);
  };

  handleDel = item => {
    this.props.dispatch({
      type: 'appControl/delAppVersion',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: this.props.appAlias,
        version_id: item.build_version
      },
      callback: res => {
        if (res) {
          notification.success({
            message: formatMessage({id:'notification.success.delete'})
          });
          this.getVersionList();
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };
  onPageChange = pages => {
    this.setState(
      {
        pages
      },
      () => {
        this.getVersionList();
      }
    );
  };
  onShowSizeChange = (pages, pageSize) => {
    this.setState(
      {
        pages,
        pageSize
      },
      () => {
        this.getVersionList();
      }
    );
  };
  getVersionList = update => {
    const { setShowUpgrade, appAlias, dispatch } = this.props;
    const { pages, pageSize } = this.state;

    if (update) setShowUpgrade();

    dispatch({
      type: 'appControl/getAppVersionList',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: appAlias,
        page_num: pages,
        page_size: pageSize
      },
      callback: data => {
        if (data && data.bean && data.list) {
          const { bean, list, total = 0 } = data;
          const beanobj = list.find(item => item.build_version === bean.current_version) || null;

          this.setState({
            current_version: bean.current_version,
            beanData: beanobj,
            dataList: list,
            total
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  loadBuildSourceInfo = () => {
    const { dispatch, appAlias } = this.props;
    dispatch({
      type: 'appControl/getAppBuidSource',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: appAlias
      },
      callback: data => {
        if (data && data.bean && data.bean.service_source) {
          this.setState({
            buildSource: data.bean.service_source
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  fetchPods = isCycle => {
    const { appAlias, dispatch } = this.props;
    const request = this.pollingGuard.begin('pods');
    if (!request) return;
    const shouldCycle = isCycle || !!this.fetchPodsTimer;
    clearTimeout(this.fetchPodsTimer);
    this.fetchPodsTimer = null;
    dispatch({
      type: 'appControl/fetchPods',
      shouldApply: request.isCurrent,
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias
      },
      callback: res => {
        if (!request.complete()) return;
        if (res && res.status_code === 200) {
          this.podsPollFailures = 0;
          this.setState(
            {
              new_pods: res.list.new_pods,
              old_pods: res.list.old_pods,
              runLoading: false
            },
            () => {
              if (!request.isCurrent()) return;
              const selected = this.afterPodRead;
              this.afterPodRead = null;
              if (selected) selected(res.list);
              if (shouldCycle) {
                this.handleTimers(
                  'fetchPodsTimer',
                  () => {
                    this.fetchPods(true);
                  },
                  getComponentPollingDelay({
                    status: this.props.status && this.props.status.status
                  })
                );
              }
            }
          );
        }
      },
      handleError: err => {
        if (!request.complete()) return;
        this.afterPodRead = null;
        this.podsPollFailures += 1;
        this.handleError(err);
        if (shouldCycle) {
          this.handleTimers(
            'fetchPodsTimer',
            () => {
              this.fetchPods(true);
            },
            getComponentPollingDelay({ failureCount: this.podsPollFailures })
          );
        }
      }
    });
  };

  handleMore = more => {
    this.setState({
      more
    }, () => {
      if (more && this.props.method === 'vm' && this.state.dataList.length === 0) {
        this.getVersionList();
      }
    });
  };

  loadStorageUsageIfNeeded = pluginsList => {
    if (this.storageUsageRequested || !shouldLoadStorageUsage(pluginsList)) {
      return;
    }
    this.storageUsageRequested = true;
    this.getStorageUsed();
  };

  getStorageUsed = () => {
    const { dispatch, appDetail } = this.props;
    dispatch({
      type: 'global/fetchStorageUsed',
      payload: {
        service_id: appDetail?.service?.service_id
      },
      callback: res => {
        if (res && res.bean && res.bean.used_storage) {
          this.setState({
            storageUsed: res.bean.used_storage
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  refreshVMProfile = () => {
    const { dispatch, appAlias } = this.props;
    return new Promise((resolve, reject) => {
      dispatch({
        type: 'appControl/fetchDetail',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: appAlias
        },
        callback: detail => {
          resolve(detail);
        },
        handleError: err => {
          reject(err);
        }
      });
    });
  };

  refreshVMProfileForVNC = () => {
    if (
      !shouldRefreshVMProfileForVNC({
        appDetail: this.props.appDetail,
        status: this.props.status,
        refreshing: this.vmProfileRefreshing
      })
    ) {
      return;
    }

    this.vmProfileRefreshing = true;
    this.refreshVMProfile()
      .then(() => {
        this.vmProfileRefreshing = false;
      })
      .catch(err => {
        this.vmProfileRefreshing = false;
        if (this.mounted) {
          this.handleError(err);
        }
      });
  };

  render() {
    const { status, componentPermissions, appDetail, method, pluginsList } = this.props;
    const {
      resourcesLoading,
      logList,
      memory,
      beanData,
      dataList,
      new_pods,
      old_pods,
      runLoading,
      more,
      disk,
      buildSource,
      isopenLog,
      recordLoading,
      has_next,
      current_version,
      pages,
      pageSize,
      total,
      storageUsed
    } = this.state;
    const showStorageUsed = shouldLoadStorageUsage(pluginsList);
    const isRollingUpdate = Boolean(
      this.props.runtimeRefresh &&
        this.props.runtimeRefresh.identity === this.getPollingIdentity() &&
        this.props.runtimeRefresh.rolling &&
        !(old_pods && old_pods.length)
    );
    const totalLivePods = (new_pods ? new_pods.length : 0) + (old_pods ? old_pods.length : 0);
    const instanceNode = !more ? (
      <Instance
        status={status}
        runLoading={runLoading}
        new_pods={new_pods}
        old_pods={old_pods}
        resolveCurrentInstance={this.resolveCurrentInstance}
        appAlias={this.props.appAlias}
        podType={appDetail?.service?.extend_method}
        inline
      />
    ) : null;

    return (
      <Fragment>
        <Basic
          isThird={appDetail?.is_third}
          buildSource={buildSource}
          beanData={beanData}
          resourcesLoading={resourcesLoading}
          memory={memory}
          disk={disk}
          dataList={dataList}
          status={status}
          onPageChange={this.onPageChange}
          handleMore={this.handleMore}
          more={more}
          method={method}
          vmProfile={appDetail?.vm_profile}
          vmDiskAllocation={appDetail?.service?.disk_cap}
          showStorageUsed={showStorageUsed}
          storageUsed={storageUsed}
          instanceSlot={instanceNode}
          instanceCount={totalLivePods}
          runLoading={runLoading}
          isRollingUpdate={isRollingUpdate}
        />
        {!more && method === 'vm' && appDetail?.vm_profile && (
          <VMProfilePanel
            vmProfile={appDetail.vm_profile}
            serviceAlias={this.props.appAlias}
            onRefresh={this.refreshVMProfile}
          />
        )}

        {more && (
          <BuildHistory
            componentPermissions={componentPermissions}
            beanData={beanData}
            current_version={current_version}
            dataList={dataList}
            onPageChange={this.onPageChange}
            onShowSizeChange={this.onShowSizeChange}
            handleDel={this.handleDel}
            onRollback={this.handleRollback}
            pages={pages}
            pageSize={pageSize}
            total={total}
          />
        )}
        {!more && appDetail?.is_third && (
          <Card
            loading={runLoading}
            title={<FormattedMessage id="componentOverview.body.tab.overview.instance.title" />}
            style={{ margin: '0 0 16px' }}
            bodyStyle={{ padding: '14px 0 18px', background: 'transparent' }}
          >
            {instanceNode}
          </Card>
        )}
        {!more && (
          <OperationRecord
            isopenLog={isopenLog}
            onLogPush={this.onLogPush}
            has_next={has_next}
            logList={logList}
            recordLoading={recordLoading}
            handleNextPage={this.handleNextPage}
          />
        )}
      </Fragment>
    );
  }
}
