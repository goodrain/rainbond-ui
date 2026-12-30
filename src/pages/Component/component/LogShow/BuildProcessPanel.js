import { Button } from 'antd';
import React, { PureComponent } from 'react';
import {
  buildRedactedCopySummary,
  buildStageItems,
  resolveBuildWindowPresentation
} from './buildFeedbackHelpers';
import styles from './BuildProcessPanel.less';

class BuildProcessPanel extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      copyPreviewVisible: false,
      copyFeedback: ''
    };
    this.copyAreaRef = React.createRef();
  }

  componentDidUpdate(prevProps) {
    if (prevProps.eventId !== this.props.eventId) {
      this.setState({
        copyPreviewVisible: false,
        copyFeedback: ''
      });
    }
  }

  handleToggleCopyPreview = () => {
    this.setState(prev => ({
      copyPreviewVisible: !prev.copyPreviewVisible,
      copyFeedback: ''
    }));
  };

  handleConfirmCopy = summaryText => {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      navigator.clipboard
        .writeText(summaryText)
        .then(() => {
          this.setState({ copyFeedback: '已复制脱敏摘要（仅含白名单与脱敏证据）。' });
        })
        .catch(() => {
          this.fallbackSelectCopy();
        });
      return;
    }
    this.fallbackSelectCopy();
  };

  fallbackSelectCopy = () => {
    const el = this.copyAreaRef && this.copyAreaRef.current;
    if (el && typeof el.select === 'function') {
      el.select();
    }
    this.setState({ copyFeedback: '浏览器未允许直接复制，请按 Ctrl+C / ⌘C 手动复制。' });
  };

  handleActionClick = actionKey => {
    const {
      onNavigateConfig,
      onNavigateVersions,
      onLocateEvidence,
      onRetryDiagnose
    } = this.props;
    if (actionKey === 'copy_summary') {
      this.handleToggleCopyPreview();
    } else if (actionKey === 'locate_evidence' && onLocateEvidence) {
      onLocateEvidence();
    } else if (actionKey === 'retry_diagnose' && onRetryDiagnose) {
      onRetryDiagnose();
    } else if ((actionKey === 'check_source' || actionKey === 'check_registry') && onNavigateConfig) {
      onNavigateConfig(actionKey);
    } else if (actionKey === 'versions' && onNavigateVersions) {
      onNavigateVersions();
    }
  };

  renderStageBar = (stage, observedStages, state, serviceSource) => {
    const items = buildStageItems({ stage, observedStages, state, serviceSource });
    return (
      <div className={styles.stageBar}>
        {items.map((item, idx) => {
          const itemClass =
            item.status === 'done'
              ? styles.stageDone
              : item.status === 'active'
              ? styles.stageActive
              : item.status === 'error'
              ? styles.stageError
              : item.status === 'uncertain'
              ? styles.stageUncertain
              : '';
          const iconText =
            item.status === 'done'
              ? '✓'
              : item.status === 'error'
              ? '×'
              : item.status === 'uncertain'
              ? '?'
              : String(idx + 1);
          return (
            <React.Fragment key={item.key}>
              <span className={`${styles.stageItem} ${itemClass}`}>
                <span className={styles.stageIcon}>{iconText}</span>
                <span>{item.label}</span>
              </span>
              {idx < items.length - 1 && <span className={styles.stageLine} />}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  render() {
    const {
      eventId,
      componentName,
      serviceSource,
      buildDetail,
      realtimeProgress,
      terminalState,
      upgradeRequested,
      isHistorical,
      isSlidePanel,
      permissions,
      diagnoseLoading,
      diagnoseUnavailable,
      onRetryDiagnose,
      evidenceLocateMessage,
      evidenceMatchCount,
      evidenceMatchCursor
    } = this.props;
    const { copyPreviewVisible, copyFeedback } = this.state;

    const presentation = resolveBuildWindowPresentation({
      buildDetail,
      realtimeProgress,
      terminalState,
      upgradeRequested,
      isHistorical,
      isSlidePanel,
      permissions,
      evidenceMatchCount,
      evidenceMatchCursor
    });

    const toneClass =
      presentation.tone === 'success'
        ? styles.toneSuccess
        : presentation.tone === 'warning'
        ? styles.toneWarning
        : presentation.tone === 'error'
        ? styles.toneError
        : styles.toneInfo;

    const buildVersion = (buildDetail && buildDetail.build_version) || null;
    const startedAt = (buildDetail && buildDetail.started_at) || null;
    const summaryText = buildRedactedCopySummary({
      componentName,
      eventId,
      buildVersion,
      state: presentation.state,
      stage: presentation.stage,
      startedAt,
      diagnosis: presentation.diagnosis
    });

    return (
      <div className={styles.processPanel}>
        <div className={styles.metaHeader}>
          <div className={styles.metaTags}>
            {componentName && <span className={styles.metaTag}>{componentName}</span>}
            {eventId && <span className={styles.metaTag}>事件 {eventId}</span>}
            {buildVersion && <span className={styles.metaTag}>版本 {buildVersion}</span>}
          </div>
          {startedAt && <span>开始时间：{startedAt}</span>}
        </div>

        {this.renderStageBar(
          presentation.stage,
          presentation.observedStages,
          presentation.state,
          serviceSource
        )}

        <div className={`${styles.resultBox} ${toneClass}`}>
          <div className={styles.resultTitle}>{presentation.title}</div>
          <div className={styles.resultDesc}>{presentation.description}</div>
          {presentation.statusNote && (
            <div className={styles.statusNote}>{presentation.statusNote}</div>
          )}

          {presentation.auxiliaryNotice && (
            <div className={styles.auxNotice}>
              <div className={styles.auxTitle}>{presentation.auxiliaryNotice.title}</div>
              <div>{presentation.auxiliaryNotice.description}</div>
            </div>
          )}

          {presentation.evidence.length > 0 && (
            <div className={styles.evidenceBox}>
              {presentation.evidence.map((ev, idx) => (
                <div className={styles.evidenceLine} key={`${ev.time || ''}-${idx}`}>
                  {ev.time && <span className={styles.evidenceTime}>{ev.time}</span>}
                  <span>{ev.message}</span>
                  {ev.count > 1 && (
                    <span className={styles.evidenceCount}>×{ev.count}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {evidenceLocateMessage && (
            <div className={styles.statusNote} style={{ marginTop: 6 }}>
              {evidenceLocateMessage}
            </div>
          )}

          {diagnoseLoading && (
            <div className={styles.statusNote} style={{ marginTop: 6 }}>
              正在分析失败证据…
            </div>
          )}

          {diagnoseUnavailable && (
            <div className={styles.statusNote} style={{ marginTop: 6 }}>
              当前无法获取结构化诊断摘要，您仍可查看下方原始日志或下载完整日志。
              {onRetryDiagnose && (
                <a onClick={onRetryDiagnose} style={{ marginLeft: 8 }}>
                  重新获取
                </a>
              )}
            </div>
          )}

          {presentation.actions.length > 0 && (
            <div className={styles.actionRow}>
              {presentation.actions.map(action => (
                <Button
                  key={action.key}
                  size="small"
                  type={action.primary ? 'primary' : 'default'}
                  onClick={() => this.handleActionClick(action.key)}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )}

          {presentation.handoff ? (
            <div className={styles.handoffBox}>{presentation.handoff}</div>
          ) : presentation.showSupportFooter ? (
            <div className={styles.handoffBox}>
              仍未解决？
              <a
                onClick={() => this.handleActionClick('copy_summary')}
                style={{ margin: '0 4px' }}
              >
                复制诊断信息
              </a>
              联系平台技术支持协助排查。
            </div>
          ) : null}
        </div>

        {copyPreviewVisible && (
          <div className={styles.copyPreview}>
            <div style={{ fontSize: 12, fontWeight: 500 }}>
              脱敏摘要预览（仅白名单字段与脱敏证据，不含整份日志与构建配置）
            </div>
            <textarea
              ref={this.copyAreaRef}
              readOnly
              className={styles.copyTextarea}
              value={summaryText}
            />
            <div className={styles.actionRow}>
              <Button
                size="small"
                type="primary"
                onClick={() => this.handleConfirmCopy(summaryText)}
              >
                复制摘要
              </Button>
              <Button size="small" onClick={this.handleToggleCopyPreview}>
                收起
              </Button>
              {copyFeedback && <span className={styles.copyStatus}>{copyFeedback}</span>}
            </div>
          </div>
        )}
      </div>
    );
  }
}

export default BuildProcessPanel;
