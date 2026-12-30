import downLoadTools from '@/utils/downLoadTools';
import { Button, Modal } from 'antd';
import { connect } from 'dva';
import React from 'react';
import { formatMessage } from 'umi';
import Ansi from '../../../../components/Ansi';
import dateUtil from '../../../../utils/date-util';
import globalUtil from '../../../../utils/global';
import LogSocket from '../../../../utils/logSocket';
import {
  buildEventLogReplayBudget,
  buildEventLogStreamUrl,
  getEventLogTerminalState,
  shouldAppendEventStreamMessage,
  shouldAppendEventLog
} from './eventLogStreamHelpers';
import {
  extractRealtimeBuildProgress,
  findEvidenceMatches
} from './buildFeedbackHelpers';
import BuildProcessPanel from './BuildProcessPanel';
import styles from './index.less';

@connect(
  ({ user }) => ({
    currUser: user.currentUser
  }),
  null,
  null,
  { withRef: true }
)
class Index extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      logs: [],
      dockerprogress: null,
      status: null,
      terminalState: null,
      dynamic: false,
      logConnection: null,
      buildDetail: null,
      diagnoseLoading: false,
      diagnoseUnavailable: false,
      onlyErrorLogs: false,
      logsCollapsed: false,
      userToggledLogs: false,
      highlightedLineIndex: -1,
      evidenceMatchCursor: -1,
      evidenceLocateMessage: '',
      silenceClock: Date.now()
    };
    this.state.dockerprogress = new Map();
    // 仅供需要保留历史行为的独立 WebSocket 日志去重
    this.seenMessages = new Set();
    this.eventLogReplayBudget = null;
    this.eventSource = null;
    this.socket = null;
    this.unmounted = false;
    this.buildDetailSeq = 0;
    this.silenceTimer = null;
    this.terminalSyncTimer = null;
  }
  componentDidMount() {
    this.loadEventLog();
    this.initBuildFeedback();
  }
  componentWillUnmount() {
    this.unmounted = true;
    this.buildDetailSeq += 1;
    this.stopSilenceTimer();
    this.clearTerminalSyncTimer();
    this.closeEventSource();
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
  }
  shouldComponentUpdate() {
    return true;
  }
  componentDidUpdate(prevProps, prevState) {
    if (prevProps.EventID !== this.props.EventID) {
      this.buildDetailSeq += 1;
      this.stopSilenceTimer();
      this.clearTerminalSyncTimer();
      this.closeEventSource();
      if (this.socket) {
        this.socket.destroy();
        this.socket = null;
      }
      this.seenMessages = new Set();
      this.setState(
        {
          logs: [],
          dockerprogress: new Map(),
          status: null,
          terminalState: null,
          dynamic: false,
          logConnection: null,
          buildDetail: null,
          diagnoseLoading: false,
          diagnoseUnavailable: false,
          onlyErrorLogs: false,
          logsCollapsed: false,
          userToggledLogs: false,
          highlightedLineIndex: -1,
          evidenceMatchCursor: -1,
          evidenceLocateMessage: '',
          silenceClock: Date.now()
        },
        () => {
          this.loadEventLog();
          this.initBuildFeedback();
        }
      );
      return;
    }
    // 判断日志是否有更新
    if (prevState.logs.length !== this.state.logs.length && this.refs.box) {
      // 将滚动条滚动到底部
      this.refs.box.scrollTop = this.refs.box.scrollHeight;
    }
  }
  stopSilenceTimer = () => {
    if (this.silenceTimer) {
      clearInterval(this.silenceTimer);
      this.silenceTimer = null;
    }
  };
  clearTerminalSyncTimer = () => {
    if (this.terminalSyncTimer) {
      clearTimeout(this.terminalSyncTimer);
      this.terminalSyncTimer = null;
    }
  };
  startSilenceTimer = () => {
    this.stopSilenceTimer();
    if (!this.props.isBuildEvent || !this.props.showEventStream) {
      return;
    }
    this.silenceTimer = setInterval(() => {
      if (!this.unmounted) {
        this.setState({ silenceClock: Date.now() });
      }
    }, 30000);
  };
  initBuildFeedback = () => {
    const { isBuildEvent, buildContext } = this.props;
    if (!isBuildEvent || !buildContext) {
      return;
    }
    this.startSilenceTimer();
    if (buildContext.initialDetail) {
      this.setState({
        buildDetail: buildContext.initialDetail
      });
    }
    this.loadBuildDetail(false);
  };
  loadBuildDetail = (diagnose = false, allowTerminalRetry = false) => {
    const { EventID, isBuildEvent, buildContext, dispatch } = this.props;
    if (!isBuildEvent || !buildContext || !EventID || !dispatch) {
      return;
    }
    const teamName = buildContext.teamName || globalUtil.getCurrTeamName();
    const serviceAlias = buildContext.serviceAlias;
    if (!teamName || !serviceAlias) {
      return;
    }
    this.clearTerminalSyncTimer();
    const seq = (this.buildDetailSeq += 1);
    if (diagnose) {
      this.setState({ diagnoseLoading: true, diagnoseUnavailable: false });
    }
    dispatch({
      type: 'appControl/fetchComponentBuildDetail',
      shouldApply: () => !this.unmounted && seq === this.buildDetailSeq,
      payload: {
        team_name: teamName,
        service_alias: serviceAlias,
        event_id: EventID,
        diagnose
      },
      callback: res => {
        if (this.unmounted || seq !== this.buildDetailSeq) {
          return;
        }
        const bean = res && res.bean ? res.bean : null;
        if (!bean || bean.event_id !== EventID) {
          if (diagnose) {
            this.setState({ diagnoseLoading: false, diagnoseUnavailable: true });
          }
          return;
        }
        this.setState(
          {
            buildDetail: bean,
            diagnoseLoading: false,
            diagnoseUnavailable: false,
            evidenceMatchCursor: -1
          },
          () => {
            if (buildContext.onBuildStatusUpdate) {
              buildContext.onBuildStatusUpdate(bean);
            }
            if (!diagnose && bean.state === 'failed' && !bean.diagnosis) {
              this.loadBuildDetail(true, false);
            } else if (
              allowTerminalRetry &&
              (bean.state === 'submitted' || bean.state === 'running')
            ) {
              this.terminalSyncTimer = setTimeout(() => {
                this.terminalSyncTimer = null;
                if (!this.unmounted && seq === this.buildDetailSeq) {
                  this.loadBuildDetail(diagnose, false);
                }
              }, 1200);
            }
          }
        );
      },
      handleError: () => {
        if (this.unmounted || seq !== this.buildDetailSeq) {
          return;
        }
        if (diagnose) {
          this.setState({ diagnoseLoading: false, diagnoseUnavailable: true });
        }
      }
    });
  };
  handleLocateEvidence = () => {
    const { logs, buildDetail, evidenceMatchCursor } = this.state;
    const evidence =
      buildDetail && buildDetail.diagnosis && Array.isArray(buildDetail.diagnosis.evidence)
        ? buildDetail.diagnosis.evidence
        : [];
    const matches =
      typeof findEvidenceMatches === 'function'
        ? findEvidenceMatches(logs, evidence)
        : { indices: [], firstIndex: -1, count: 0 };
    if (!matches.indices || matches.indices.length === 0) {
      this.setState({
        logsCollapsed: false,
        onlyErrorLogs: false,
        highlightedLineIndex: -1,
        evidenceMatchCursor: -1,
        evidenceLocateMessage: '当前日志窗口未匹配到完整片段，请查看下方日志或下载完整日志。'
      });
      return;
    }
    const nextCursor =
      evidenceMatchCursor >= 0 ? (evidenceMatchCursor + 1) % matches.indices.length : 0;
    const targetIndex = matches.indices[nextCursor];
    this.setState(
      {
        logsCollapsed: false,
        onlyErrorLogs: false,
        highlightedLineIndex: targetIndex,
        evidenceMatchCursor: nextCursor,
        evidenceLocateMessage:
          matches.indices.length > 1
            ? `已定位到第 ${nextCursor + 1}/${matches.indices.length} 处匹配（再次点击可切换下一处）。`
            : ''
      },
      () => {
        if (this.refs.box) {
          const lineEl = this.refs.box.querySelector(`[data-log-index="${targetIndex}"]`);
          if (lineEl && typeof lineEl.scrollIntoView === 'function') {
            lineEl.scrollIntoView({ block: 'center' });
          }
        }
      }
    );
  };
  getLineHtml = (lineNumber, message, logIndex = -1) => {
    const isHit = logIndex >= 0 && logIndex === this.state.highlightedLineIndex;
    return (
      <div
        className={`${styles.logline}${isHit ? ` ${styles.loglineHit}` : ''}`}
        key={`${lineNumber}-${logIndex}`}
        data-log-index={logIndex >= 0 ? logIndex : undefined}
      >
        <a>{lineNumber}</a>
        <Ansi>{message}</Ansi>
      </div>
    );
  };
  handleCancel = () => {
    this.props.handleCancel();
  };
  loadEventLog() {
    const { EventID, buildContext } = this.props;
    const teamName =
      (buildContext && buildContext.teamName) || globalUtil.getCurrTeamName();
    const payload = {
      team_name: teamName,
      eventID: EventID
    };
    if (buildContext && buildContext.serviceAlias) {
      payload.service_alias = buildContext.serviceAlias;
    }
    this.props.dispatch({
      type: 'appControl/fetchLogContent',
      payload,
      callback: res => {
        if (this.unmounted) {
          return;
        }
        if (res) {
          this.setState(this.mergeHistoryLogs(res.list), this.startRealtimeLog);
        } else {
          this.startRealtimeLog();
        }
      }
    });
  }
  startRealtimeLog = () => {
    if (this.unmounted) {
      return;
    }
    const { showEventStream, showSocket, socketUrl } = this.props;
    if (showEventStream) {
      this.openEventStream();
    } else if (showSocket && socketUrl) {
      this.showSocket();
    }
  };
  // progress.id 保持覆盖更新；普通日志默认全部保留。
  // AppShareLoading 的独立 WebSocket 通过显式 prop 保留原去重行为。
  mergeHistoryLogs = list => {
    const { dockerprogress } = this.state;
    const { deduplicateMessages } = this.props;
    const logs = [];
    (list || []).forEach(item => {
      const progress = this.parseProgressMessage(item.message);
      if (progress) {
        if (dockerprogress.get(progress.id) === undefined) {
          logs.push(item);
        }
        dockerprogress.set(progress.id, progress);
        return;
      }
      if (
        shouldAppendEventLog(
          item.message,
          this.seenMessages,
          deduplicateMessages
        )
      ) {
        logs.push(item);
      }
    });
    return { logs, dockerprogress };
  };
  parseProgressMessage = message => {
    if (!message || message.indexOf('id') === -1) {
      return null;
    }
    try {
      const m = JSON.parse(message);
      if (m && m.id !== undefined) {
        return m;
      }
    } catch (err) {
      // 非 JSON 进度消息，按普通日志处理
    }
    return null;
  };
  handleMessage = data => {
    const { deduplicateMessages } = this.props;
    const progress = this.parseProgressMessage(data.message);
    this.setState(
      prevState => {
        const logs = [...(prevState.logs || [])];
        const dockerprogress = new Map(prevState.dockerprogress);
        if (progress) {
          if (dockerprogress.get(progress.id) === undefined) {
            logs.push(data);
          }
          dockerprogress.set(progress.id, progress);
        } else if (
          shouldAppendEventLog(
            data.message,
            this.seenMessages,
            deduplicateMessages
          )
        ) {
          logs.push(data);
        }
        return { dockerprogress, logs, dynamic: true };
      },
      () => {
        if (this.refs.box) {
          this.refs.box.scrollTop = this.refs.box.scrollHeight;
        }
      }
    );
  };
  openEventStream = () => {
    const { EventID } = this.props;
    const regionName = globalUtil.getCurrRegionName();
    const url = buildEventLogStreamUrl(EventID, regionName);
    this.closeEventSource();
    const eventSource = new EventSource(url, { withCredentials: true });
    this.eventSource = eventSource;
    this.setState({ logConnection: 'connecting' });
    eventSource.onopen = () => {
      if (this.eventSource !== eventSource) {
        return;
      }
      this.setState({ logConnection: 'connected' });
      this.eventLogReplayBudget = buildEventLogReplayBudget(this.state.logs);
    };
    eventSource.onerror = () => {
      if (this.eventSource !== eventSource || this.unmounted) {
        return;
      }
      this.setState({
        logConnection:
          eventSource.readyState === EventSource.CLOSED
            ? 'disconnected'
            : 'reconnecting'
      });
    };
    eventSource.addEventListener('replay-complete', () => {
      if (this.eventSource !== eventSource) {
        return;
      }
      this.eventLogReplayBudget = null;
    });
    eventSource.onmessage = event => {
      if (this.eventSource !== eventSource) {
        return;
      }
      let message;
      try {
        message = JSON.parse(event.data);
      } catch (err) {
        return;
      }
      if (
        shouldAppendEventStreamMessage(message, this.eventLogReplayBudget)
      ) {
        this.handleMessage(message);
      }
      const terminalState = getEventLogTerminalState(message);
      if (terminalState) {
        this.stopSilenceTimer();
        this.setState(
          {
            terminalState,
            status:
              terminalState === 'success' ? (
                <p style={{ color: 'green' }}>操作已成功</p>
              ) : (
                <p style={{ color: 'red' }}>操作失败</p>
              )
          },
          () => {
            if (this.props.isBuildEvent) {
              this.loadBuildDetail(terminalState === 'failure', true);
            }
          }
        );
        this.closeEventSource();
      }
    };
  };
  closeEventSource = () => {
    this.eventLogReplayBudget = null;
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  };
  showSocket() {
    const { EventID, socketUrl } = this.props;
    if (socketUrl) {
      const { onClose, onSuccess, onTimeout, onFail, onComplete } = this.props;
      const isThrough = dateUtil.isWebSocketOpen(socketUrl);
      if (isThrough && isThrough === 'through') {
        this.socket = new LogSocket({
          eventId: EventID,
          url: socketUrl,
          onClose: () => {
            if (onClose) {
              onClose();
            }
          },
          onSuccess: data => {
            if (onSuccess) {
              onSuccess(data);
            }
          },
          onTimeout: data => {
            if (onTimeout) {
              onTimeout(data);
            }
          },
          onFail: data => {
            if (onFail) {
              onFail(data);
            }
          },
          onMessage: data => {
            this.handleMessage(data);
          },
          onComplete: () => {
            if (onComplete) {
              onComplete();
            }
          }
        });
      }
    }
  }

  render() {
    const { title, onOk, onCancel, width, EventID, isBuildEvent, buildContext } = this.props;
    const {
      logs,
      status,
      terminalState,
      dockerprogress,
      dynamic,
      logConnection,
      buildDetail,
      diagnoseLoading,
      diagnoseUnavailable,
      onlyErrorLogs,
      logsCollapsed,
      highlightedLineIndex,
      evidenceMatchCursor,
      evidenceLocateMessage,
      silenceClock
    } = this.state;
    const showBuildPanel = Boolean(
      isBuildEvent && buildContext && typeof BuildProcessPanel === 'function'
    );
    const realtimeProgress =
      showBuildPanel && typeof extractRealtimeBuildProgress === 'function'
        ? extractRealtimeBuildProgress(logs, {
            logConnection,
            nowMs: silenceClock
          })
        : null;
    const isErrorOrWarnLine = msg =>
      /(error|err!|fatal|exception|failed|unauthorized|denied|timed out|warn|warning|失败|超时)/i.test(
        String(msg || '')
      );
    let lineNumber = 0;
    let bodyText = '';
    const renderLogLines = () =>
      logs &&
      logs.map((log, rawIdx) => {
        if (showBuildPanel && onlyErrorLogs && !isErrorOrWarnLine(log && log.message)) {
          return null;
        }
        lineNumber += 1;
        try {
          if (log.message.indexOf('"stream"') != -1) {
            const m = JSON.parse(log.message);
            if (m && m.stream !== undefined) {
              return this.getLineHtml(lineNumber, m.stream, rawIdx);
            }
          }
          const progress = this.parseProgressMessage(log.message);
          if (progress && (progress.status !== undefined || progress.progress !== undefined)) {
            if (!dynamic) {
              lineNumber -= 1;
              return null;
            }
            const m = progress;
            if (m && m.status !== undefined && m.id !== undefined) {
              const dp = dockerprogress.get(m.id);
              if (dp && dp.progress !== undefined) {
                return this.getLineHtml(
                  lineNumber,
                  `${m.id}:${m.status} ${dp.progress}`,
                  rawIdx
                );
              }
              return this.getLineHtml(lineNumber, `${m.id}:${m.status}`, rawIdx);
            }
            if (m && m.status !== undefined) {
              return this.getLineHtml(lineNumber, m.status, rawIdx);
            }
            if (m && m.progress !== undefined && m.id !== undefined) {
              return this.getLineHtml(
                lineNumber,
                `${m.id}:${m.progress}`,
                rawIdx
              );
            }
          }
          return this.getLineHtml(lineNumber, log.message, rawIdx);
        } catch (err) {
          // ignore
          return this.getLineHtml(lineNumber, log.message, rawIdx);
        }
      });

    if (logs && logs.length > 0) {
      logs.map(item => {
        bodyText = `${bodyText}\n${item.message}`;
      });
    }
    const isDownloadb = bodyText.length >= 1024 * 1024 && !dynamic;
    const totalLogCount = Array.isArray(logs) ? logs.length : 0;
    const matchedErrorCount =
      showBuildPanel && onlyErrorLogs
        ? (logs || []).filter(log => isErrorOrWarnLine(log && log.message)).length
        : totalLogCount;
    const buildLogSummaryLabel = logsCollapsed
      ? `构建日志（已收起，共 ${totalLogCount} 行）`
      : onlyErrorLogs
      ? `构建日志（已筛选报错与警告 ${matchedErrorCount} / 共 ${totalLogCount} 行）`
      : `构建日志${totalLogCount > 0 ? `（共 ${totalLogCount} 行）` : ''}`;

    const evidenceList =
      buildDetail && buildDetail.diagnosis && Array.isArray(buildDetail.diagnosis.evidence)
        ? buildDetail.diagnosis.evidence
        : [];
    const evidenceMatches =
      showBuildPanel && typeof findEvidenceMatches === 'function'
        ? findEvidenceMatches(logs, evidenceList)
        : { indices: [], firstIndex: -1, count: 0 };

    const buildPanel = showBuildPanel ? (
      <BuildProcessPanel
        eventId={EventID}
        componentName={buildContext.componentName}
        serviceSource={buildContext.serviceSource}
        buildDetail={buildDetail}
        realtimeProgress={realtimeProgress}
        terminalState={terminalState}
        upgradeRequested={buildContext.upgradeRequested}
        isHistorical={buildContext.isHistorical}
        isSlidePanel={buildContext.isSlidePanel}
        permissions={buildContext.permissions}
        diagnoseLoading={diagnoseLoading}
        diagnoseUnavailable={diagnoseUnavailable}
        evidenceLocateMessage={evidenceLocateMessage}
        evidenceMatchCount={evidenceMatches.count}
        evidenceMatchCursor={evidenceMatchCursor}
        onRetryDiagnose={() => this.loadBuildDetail(true)}
        onLocateEvidence={this.handleLocateEvidence}
        onNavigateConfig={buildContext.onNavigateConfig}
        onNavigateVersions={buildContext.onNavigateVersions}
      />
    ) : null;

    const box = (
      <div>
        {buildPanel}
        {logConnection && !status && (
          <div className={styles.connectionBar} role="status" aria-live="polite">
            <span className={logConnection === 'connected' ? styles.connected : styles.connectionWarning}>
              {formatMessage({ id: `eventLog.connection.${logConnection}` })}
            </span>
            {logConnection === 'disconnected' && (
              <Button size="small" onClick={this.openEventStream}>
                {formatMessage({ id: 'eventLog.connection.retry' })}
              </Button>
            )}
          </div>
        )}
        {showBuildPanel && (
          <div className={styles.buildLogBar}>
            <span>{buildLogSummaryLabel}</span>
            <div className={styles.buildLogBarActions}>
              {!logsCollapsed && (
                <Button
                  size="small"
                  type={onlyErrorLogs ? 'primary' : 'default'}
                  onClick={() =>
                    this.setState(prev => ({
                      onlyErrorLogs: !prev.onlyErrorLogs,
                      logsCollapsed: false
                    }))
                  }
                >
                  {onlyErrorLogs ? '显示全部日志' : '只看报错与警告'}
                </Button>
              )}
              <Button
                size="small"
                onClick={() =>
                  this.setState(prev => ({
                    logsCollapsed: !prev.logsCollapsed,
                    userToggledLogs: true
                  }))
                }
              >
                {logsCollapsed ? '展开日志' : '收起日志'}
              </Button>
              {bodyText && (
                <Button
                  size="small"
                  onClick={() => {
                    downLoadTools.saveTXT(bodyText, `build-${EventID || 'log'}`);
                  }}
                >
                  下载完整日志
                </Button>
              )}
            </div>
          </div>
        )}
        {(!showBuildPanel || !logsCollapsed) && (
          <div className={styles.logsss} ref="box">
            {showBuildPanel && onlyErrorLogs && totalLogCount > 0 && matchedErrorCount === 0 ? (
              <div style={{ padding: '12px 16px', color: '#bfbfbf' }}>
                当前日志中未匹配到报错或警告行，可点击「显示全部日志」查看完整输出。
              </div>
            ) : (
              renderLogLines()
            )}
          </div>
        )}
        {!showBuildPanel && status && <div style={{ textAlign: 'center' }}>{status}</div>}
      </div>
    );

    const downloadbBox = (
      <div>
        {buildPanel}
        <div style={{ padding: '12px 0' }}>
          当前日志过大请下载后查看
          <a
            style={{ marginLeft: '30px' }}
            onClick={() => {
              downLoadTools.saveTXT(bodyText, '日志');
            }}
          >
            下载日志
          </a>
        </div>
      </div>
    );

    const modalClassName = showBuildPanel
      ? styles.buildModal
      : !isDownloadb && styles.logModal;
    const modalBodyStyle = showBuildPanel
      ? { background: '#f5f7fa', padding: '14px 16px' }
      : isDownloadb
      ? {}
      : { background: '#222222', color: '#fff' };

    return (
      <Modal
        className={modalClassName}
        title={showBuildPanel ? `构建过程${buildContext.componentName ? ` · ${buildContext.componentName}` : ''}` : title}
        maskClosable={false}
        visible
        onOk={onOk}
        onCancel={onCancel}
        width={isDownloadb && !showBuildPanel ? '520px' : width}
        bodyStyle={modalBodyStyle}
        footer={isDownloadb && !showBuildPanel ? [<Button onClick={onCancel}>关闭</Button>] : null}
      >
        <div>{isDownloadb ? downloadbBox : box}</div>
      </Modal>
    );
  }
}

export default Index;
