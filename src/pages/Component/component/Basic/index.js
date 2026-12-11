/* eslint-disable no-nested-ternary */
import { Col, Form, Icon, Row, Skeleton, Spin, Tooltip } from 'antd';
import moment from 'moment';
import numeral from 'numeral';
import React, { Fragment, PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import cookie from '../../../../utils/cookie';
import globalUtil from '../../../../utils/global';
import Svg from '../../../../utils/pageHeaderSvg.js';
import styles from '../../Index.less';

// 构建来源类型
const BUILD_SOURCE_TYPE = {
  SOURCE_CODE: 'source_code',
  PACKAGE_BUILD: 'package_build'
};

// 构建类型
const BUILD_KIND = {
  SOURCE: '源码构建',
  LOCAL_FILE: '本地文件'
};

@Form.create()
class Index extends PureComponent {
  constructor(arg) {
    super(arg);
    this.state = {
      language: cookie.get('language') === 'zh-CN'
    };
  }

  handleMore = state => {
    const { handleMore, onPageChange } = this.props;
    if (handleMore && onPageChange) {
      onPageChange(1);
      handleMore(state);
    }
  };

  titleCase = str => {
    if (!str) return '';
    return str
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  // 获取构建详情配置（区分主来源、次时间、校验摘要，避免 32 位哈希抢占视觉焦点）
  getBuildMetaSummary = () => {
    const { beanData, buildSource } = this.props;
    const isSourceCode = buildSource === BUILD_SOURCE_TYPE.SOURCE_CODE;
    const isPackageBuild = buildSource === BUILD_SOURCE_TYPE.PACKAGE_BUILD;
    const isSourceBuild = beanData?.kind === BUILD_KIND.SOURCE;
    const isLocalFile = beanData?.kind === BUILD_KIND.LOCAL_FILE;

    const primarySource =
      isSourceBuild || isLocalFile
        ? beanData?.code_commit_msg || beanData?.image_repo
        : beanData?.image_repo || beanData?.image_domain;

    const secondaryMeta = isSourceBuild
      ? beanData?.code_branch
      : isLocalFile && beanData?.code_branch
      ? moment(beanData.code_branch).format('YYYY-MM-DD HH:mm')
      : beanData?.image_tag;

    const rawDigest =
      isSourceBuild && beanData?.code_version && isSourceCode
        ? beanData.code_version
        : isLocalFile && beanData?.code_version && isPackageBuild
        ? beanData.code_version
        : isSourceCode
        ? beanData?.code_version
        : beanData?.image_domain;

    const digestLabel = isSourceCode ? 'Commit' : isPackageBuild ? 'MD5' : '仓库';
    const shortDigest =
      rawDigest && rawDigest.length > 12 && (isPackageBuild || isSourceCode)
        ? `${rawDigest.slice(0, 8)}…`
        : rawDigest;

    return {
      primarySource,
      secondaryMeta,
      digestLabel,
      rawDigest,
      shortDigest
    };
  };

  render() {
    const { language } = this.state;
    const {
      status,
      beanData,
      more,
      resourcesLoading,
      memory,
      disk,
      dataList,
      isThird,
      method,
      vmProfile,
      vmDiskAllocation,
      showStorageUsed,
      storageUsed,
      instanceSlot,
      instanceCount = 0,
      runLoading = false,
      isRollingUpdate = false
    } = this.props;

    // 第三方组件不渲染
    if (isThird) {
      return <Row />;
    }

    // 计算显示值
    const memoryDisplay =
      memory === 0 && !showStorageUsed ? (
        <FormattedMessage id="componentOverview.body.tab.overview.unlimited" />
      ) : (
        numeral(memory).format('0,0')
      );
    const isVM = method === 'vm';
    const normalizedVmDiskAllocation =
      vmDiskAllocation === undefined || vmDiskAllocation === null || vmDiskAllocation === ''
        ? null
        : Number(vmDiskAllocation);
    const diskDisplay = isVM
      ? normalizedVmDiskAllocation === null || Number.isNaN(normalizedVmDiskAllocation)
        ? '-'
        : numeral(normalizedVmDiskAllocation).format('0,0')
      : showStorageUsed
      ? storageUsed?.value
      : numeral(disk).format('0,0');
    const diskUnit = isVM ? 'Gi' : showStorageUsed ? storageUsed?.unit : 'MB';
    const isDiskZero = !isVM && !showStorageUsed && Number(disk || 0) === 0;

    // 状态相关
    const hasStatus = status && Object.keys(status).length > 0;
    const currentStatus = status?.status || '';
    const statusDisplay =
      status && language
        ? this.titleCase(status.status_cn || currentStatus)
        : this.titleCase(currentStatus);
    const isRunning = currentStatus === 'running';
    const isAbnormal = ['abnormal', 'some_abnormal', 'build_failure'].includes(currentStatus);
    const isActive = currentStatus !== 'undeploy' && currentStatus !== 'closed';
    const uptimeText =
      isActive && status?.start_time
        ? globalUtil.fetchTime(Date.now() - new Date(status.start_time).getTime())
        : '';

    const statusTextColor = globalUtil.fetchStateColor(currentStatus);

    // 版本显示
    const versionValue = method === 'vm' ? vmProfile?.asset?.name || beanData?.vm_image : beanData?.build_version;
    const versionLabelId =
      method === 'vm'
        ? 'componentOverview.body.tab.overview.vmImage'
        : 'componentOverview.body.tab.overview.version';
    const showMoreVersionEntry = method === 'vm' ? !more : dataList && dataList.length > 0 && !more;

    const buildMeta = this.getBuildMetaSummary();

    // 加载态
    if (!hasStatus) {
      return (
        <Row>
          <div className={styles.overviewHeroCard}>
            <div className={styles.overviewHeroTop}>
              <Skeleton active paragraph={{ rows: 2 }} />
            </div>
          </div>
        </Row>
      );
    }

    const heroToneClass = isRunning
      ? styles.overviewHeroCardRunning
      : isAbnormal
      ? styles.overviewHeroCardDanger
      : '';

    return (
      <Row>
        <Col xs={24} xm={24} md={24} lg={24} xl={24}>
          <div className={styles.overviewStack}>
            {/* 第一层（绝对主角）：运行健康状态 + 资源配额 + 实时实例一体化 Hero 卡片 */}
            <div className={`${styles.overviewHeroCard} ${heroToneClass}`}>
              <div className={styles.overviewHeroTop}>
                <div className={styles.overviewHeroHealth}>
                  <span className={styles.overviewHeroEyebrow}>当前运行态</span>
                  <div className={styles.overviewHeroStatusRow}>
                    <span
                      className={`${styles.overviewHeroDot} ${isRunning ? styles.overviewHeroDotPulse : ''}`}
                      style={{ backgroundColor: statusTextColor }}
                    />
                    <span className={styles.overviewHeroStatusText}>{statusDisplay}</span>
                    {!more && (
                      <span
                        className={`${styles.overviewInstancePill} ${
                          instanceCount > 0 ? styles.overviewInstancePillActive : ''
                        }`}
                      >
                        {instanceCount > 0 ? `${instanceCount} 个运行实例` : '暂无运行实例'}
                      </span>
                    )}
                    {isRollingUpdate && (
                      <span role="status" className={styles.overviewRollingBadge}>
                        <FormattedMessage id="componentOverview.body.tab.overview.instance.Updating" />
                      </span>
                    )}
                  </div>
                  <div className={styles.overviewHeroSubline}>
                    {uptimeText ? (
                      <>
                        <span>
                          <FormattedMessage id="componentOverview.body.tab.overview.run" /> {uptimeText}
                        </span>
                        {!more && instanceCount > 0 && (
                          <>
                            <span className={styles.overviewSubDot}>·</span>
                            <span>点击下方实例查看 Pod 详情</span>
                          </>
                        )}
                      </>
                    ) : (
                      <span>组件当前未运行，可在顶部执行构建或启动操作</span>
                    )}
                  </div>
                </div>

                <div className={styles.overviewHeroSpecs}>
                  <div className={styles.overviewSpecItem}>
                    <span className={styles.overviewSpecLabel}>
                      <FormattedMessage id="componentOverview.body.tab.overview.allocation" />
                    </span>
                    {!resourcesLoading && (
                      <div className={styles.overviewSpecValue}>
                        <Tooltip title={memoryDisplay}>
                          <span>{memoryDisplay}</span>
                        </Tooltip>
                        {(memory !== 0 || showStorageUsed) && (
                          <small>
                            <FormattedMessage id="componentOverview.body.tab.overview.memory" />
                          </small>
                        )}
                      </div>
                    )}
                  </div>

                  <div className={styles.overviewSpecDivider} />

                  <div className={styles.overviewSpecItem}>
                    <span className={styles.overviewSpecLabel}>
                      <FormattedMessage id="componentOverview.body.tab.overview.occupy" />
                    </span>
                    {!resourcesLoading && (
                      <div
                        className={`${styles.overviewSpecValue} ${
                          isDiskZero ? styles.overviewSpecValueMuted : ''
                        }`}
                      >
                        <Tooltip title={`${diskDisplay} ${diskUnit}`}>
                          <span>{isDiskZero ? '0' : diskDisplay}</span>
                        </Tooltip>
                        <small>
                          {diskUnit} {formatMessage({ id: 'componentOverview.body.tab.overview.disk' })}
                        </small>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 融合实例条：与运行状态自然衔接，消除原先孤立的大片空白区块 */}
              {!more && instanceSlot && (
                <div className={styles.overviewHeroInstances}>
                  <span className={styles.overviewInstancesLabel}>
                    <FormattedMessage id="componentOverview.body.tab.overview.instance.title" />
                  </span>
                  <div className={styles.overviewInstancesBody}>
                    {runLoading ? <Spin size="small" /> : instanceSlot}
                  </div>
                </div>
              )}
            </div>

            {/* 第二层（次级参考）：极简单行部署版本条（隐藏冗长 32 位哈希，悬停查看） */}
            <div className={styles.overviewVersionBar}>
              <div className={styles.overviewVersionLeft}>
                <span className={styles.overviewVersionTag}>
                  <Icon type="tag" />
                  <FormattedMessage id={versionLabelId} />
                </span>
                <Tooltip title={versionValue || ''}>
                  <span className={styles.overviewVersionNum}>
                    {versionValue || <FormattedMessage id="componentOverview.body.tab.overview.not" />}
                  </span>
                </Tooltip>

                {method !== 'vm' && buildMeta.primarySource && (
                  <>
                    <span className={styles.overviewVersionSep}>·</span>
                    <Tooltip title={buildMeta.primarySource}>
                      <span className={styles.overviewVersionSource}>{buildMeta.primarySource}</span>
                    </Tooltip>
                  </>
                )}

                {method !== 'vm' && buildMeta.secondaryMeta && (
                  <>
                    <span className={styles.overviewVersionSep}>·</span>
                    <Tooltip title={buildMeta.secondaryMeta}>
                      <span className={styles.overviewVersionTime}>{buildMeta.secondaryMeta}</span>
                    </Tooltip>
                  </>
                )}

                {method !== 'vm' && buildMeta.shortDigest && (
                  <Tooltip title={`${buildMeta.digestLabel}: ${buildMeta.rawDigest}`}>
                    <span className={styles.overviewDigestPill}>
                      {buildMeta.digestLabel} {buildMeta.shortDigest}
                    </span>
                  </Tooltip>
                )}
              </div>

              <div className={styles.overviewVersionRight}>
                {showMoreVersionEntry && (
                  <button
                    type="button"
                    className={styles.overviewVersionAction}
                    onClick={() => this.handleMore(true)}
                  >
                    <FormattedMessage id="componentOverview.body.tab.overview.moreVersion" />
                    <Icon type="right" />
                  </button>
                )}
                {more && (
                  <button
                    type="button"
                    className={styles.overviewVersionAction}
                    onClick={() => this.handleMore(false)}
                  >
                    <Icon type="left" />
                    <FormattedMessage id="componentOverview.body.tab.overview.return" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </Col>
      </Row>
    );
  }
}

export default Index;
