import React, { PureComponent } from 'react';
import { Button, Empty, Spin, Tag } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import ModernIcon from '../../components/ModernIcon';
import globalUtil from '../../utils/global';
import userUtil from '../../utils/user';
import styles from './Workbench.less';

@connect(({ user, global, teamControl }) => ({
  currentUser: user.currentUser,
  enterprise: global.enterprise,
  currentTeam: teamControl.currentTeam,
  teamOverview: global.teamOverview
}))
export default class Workbench extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      apps: [],
      totalApps: 0,
      loading: true
    };
    this._isMounted = false;
  }

  componentDidMount() {
    this._isMounted = true;
    this.loadApps();
  }

  componentDidUpdate(prevProps) {
    const prevTeam = prevProps.match && prevProps.match.params && prevProps.match.params.teamName;
    const nextTeam = this.props.match && this.props.match.params && this.props.match.params.teamName;
    const prevRegion = prevProps.match && prevProps.match.params && prevProps.match.params.regionName;
    const nextRegion = this.props.match && this.props.match.params && this.props.match.params.regionName;
    if (prevTeam !== nextTeam || prevRegion !== nextRegion) {
      this.loadApps();
    }
  }

  componentWillUnmount() {
    this._isMounted = false;
  }

  getRouteContext = () => {
    const { match, currentUser, currentTeam, enterprise } = this.props;
    const teamName =
      (match && match.params && match.params.teamName) || globalUtil.getCurrTeamName() || '';
    const regionName =
      (match && match.params && match.params.regionName) || globalUtil.getCurrRegionName() || '';
    const eid =
      (enterprise && enterprise.enterprise_id) ||
      (currentUser && currentUser.enterprise_id) ||
      globalUtil.getCurrEnterpriseId() ||
      '';
    const resolvedTeam =
      (teamName && userUtil.getTeamByTeamName(currentUser, teamName)) || currentTeam || {};
    const resolvedRegion =
      (Array.isArray(resolvedTeam.region) &&
        resolvedTeam.region.find(item => item.team_region_name === regionName)) ||
      (resolvedTeam.region && resolvedTeam.region[0]) ||
      {};
    return {
      teamName,
      regionName,
      eid,
      teamAlias: resolvedTeam.team_alias || teamName,
      regionAlias: resolvedRegion.team_region_alias || regionName
    };
  };

  loadApps = () => {
    const { dispatch } = this.props;
    const { teamName, regionName } = this.getRouteContext();
    if (!teamName || !regionName) {
      this.setState({ loading: false });
      return;
    }
    this.setState({ loading: true });
    dispatch({
      type: 'global/getTeamAppList',
      payload: {
        team_name: teamName,
        region: regionName,
        query: '',
        page: 1,
        page_size: 6,
        sort: 1
      },
      callback: res => {
        if (!this._isMounted) return;
        if (res && res.status_code === 200) {
          this.setState({
            apps: res.list || [],
            totalApps: (res.bean && res.bean.total) || (res.list || []).length,
            loading: false
          });
        } else {
          this.setState({ loading: false });
        }
      },
      handleError: () => {
        if (!this._isMounted) return;
        this.setState({ loading: false });
      }
    });
  };

  navigate = path => {
    const { dispatch } = this.props;
    if (path) {
      dispatch(routerRedux.push(path));
    }
  };

  render() {
    const { currentUser, teamOverview } = this.props;
    const { apps, totalApps, loading } = this.state;
    const { teamName, regionName, eid, teamAlias, regionAlias } = this.getRouteContext();
    const isAdmin = userUtil.isCompanyAdmin(currentUser);
    const displayName =
      (currentUser && (currentUser.nick_name || currentUser.user_name)) || '开发者';

    const quickActions = [
      {
        key: 'code',
        title: '从源码部署',
        desc: '连接 Git 仓库，自动识别语言并构建运行',
        icon: 'code',
        tone: 'primary',
        path: `/team/${teamName}/region/${regionName}/create/wizard?tab=code`
      },
      {
        key: 'image',
        title: '运行镜像 / Compose',
        desc: '直接部署 Docker 镜像或 Docker Compose 项目',
        icon: 'container',
        tone: 'primary',
        path: `/team/${teamName}/region/${regionName}/create/wizard?tab=image`
      },
      {
        key: 'market',
        title: '应用市场一键安装',
        desc: '精选开源应用与中间件，开箱即用',
        icon: 'market',
        tone: 'success',
        path: `/team/${teamName}/region/${regionName}/create/wizard?tab=market`
      },
      {
        key: 'yaml',
        title: 'YAML / Helm 部署',
        desc: '导入原生 Kubernetes YAML 或 Helm Chart',
        icon: 'fileCode',
        tone: 'primary',
        path: `/team/${teamName}/region/${regionName}/create/wizard?tab=native&sub=yaml`
      },
      {
        key: 'database',
        title: '托管数据库',
        desc: '在当前空间快速创建 MySQL / PostgreSQL / Redis',
        icon: 'database',
        tone: 'warning',
        path: `/team/${teamName}/region/${regionName}/create/wizard?tab=extension&sub=database`
      },
      {
        key: 'vm',
        title: '虚拟机',
        desc: '在当前空间创建与管理轻量虚拟机实例',
        icon: 'vm',
        tone: 'warning',
        path: `/team/${teamName}/region/${regionName}/create/wizard?tab=extension&sub=vm`
      }
    ].filter(item => Boolean(item.path));

    const runningApps = apps.filter(app => app.status === 'RUNNING').length;
    const totalServices = apps.reduce((sum, app) => sum + (app.services_num || 0), 0);
    const usedMemMb =
      (teamOverview && teamOverview.team_service_memory_count) ||
      apps.reduce((sum, app) => sum + (app.used_mem || 0), 0);

    return (
      <div className={styles.workbench}>
        <div className={styles.heroHeader}>
          <div className={styles.heroTitleWrap}>
            <h1 className={styles.heroTitle}>你好，{displayName}</h1>
            <div className={styles.heroSubtitle}>
              <span>选择一个快捷动作立即部署，或直接管理正在运行的服务</span>
              {teamAlias && (
                <span className={styles.contextBadge}>
                  <ModernIcon name="cluster" size={14} />
                  {teamAlias}
                  {regionAlias ? ` · ${regionAlias}` : ''}
                </span>
              )}
            </div>
          </div>
          <Button
            type="primary"
            icon="plus"
            onClick={() => this.navigate(`/team/${teamName}/region/${regionName}/create/wizard`)}
          >
            新建应用
          </Button>
        </div>

        {/* 快速启动台 */}
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>快速开始</h2>
          </div>
          <div className={styles.launchpadGrid}>
            {quickActions.map(action => {
              const iconClass =
                action.tone === 'success'
                  ? `${styles.actionIcon} ${styles.actionIconSuccess}`
                  : action.tone === 'warning'
                    ? `${styles.actionIcon} ${styles.actionIconWarning}`
                    : styles.actionIcon;
              return (
                <button
                  key={action.key}
                  type="button"
                  className={styles.actionCard}
                  onClick={() => this.navigate(action.path)}
                >
                  <span className={iconClass}>
                    <ModernIcon name={action.icon} size={20} />
                  </span>
                  <div className={styles.actionBody}>
                    <div className={styles.actionTitle}>{action.title}</div>
                    <div className={styles.actionDesc}>{action.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 运行概览 */}
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>空间概览</h2>
            {isAdmin && eid && (
              <span
                className={styles.sectionLink}
                onClick={() => this.navigate(`/enterprise/${eid}/clusters`)}
              >
                查看集群资源 →
              </span>
            )}
          </div>
          <div className={styles.statsGrid}>
            <div className={styles.statCard}>
              <div className={styles.statLabel}>应用总数</div>
              <div className={styles.statValue}>{totalApps}</div>
              <div className={styles.statMeta}>当前空间运行中 {runningApps} 个</div>
            </div>
            <div className={styles.statCard}>
              <div className={styles.statLabel}>服务组件</div>
              <div className={styles.statValue}>
                {(teamOverview && teamOverview.team_service_num) || totalServices}
              </div>
              <div className={styles.statMeta}>归属于当前空间 Namespace</div>
            </div>
            <div className={styles.statCard}>
              <div className={styles.statLabel}>内存占用</div>
              <div className={styles.statValue}>
                {usedMemMb >= 1024 ? `${(usedMemMb / 1024).toFixed(1)} GB` : `${usedMemMb} MB`}
              </div>
              <div className={styles.statMeta}>集群：{regionAlias || regionName}</div>
            </div>
          </div>
        </div>

        {/* 最近应用 */}
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>最近应用</h2>
            <span
              className={styles.sectionLink}
              onClick={() => this.navigate(`/team/${teamName}/region/${regionName}/index`)}
            >
              全部应用 →
            </span>
          </div>

          {loading ? (
            <div className={styles.emptyCard}>
              <Spin />
            </div>
          ) : apps.length > 0 ? (
            <div className={styles.appGrid}>
              {apps.map(app => {
                const isRunning = app.status === 'RUNNING';
                const isAbnormal = app.status === 'ABNORMAL';
                const dotClass = isRunning
                  ? `${styles.statusDot} ${styles.statusRunning}`
                  : isAbnormal
                    ? `${styles.statusDot} ${styles.statusAbnormal}`
                    : styles.statusDot;
                const statusLabel = isRunning ? '运行中' : isAbnormal ? '异常' : '已停止';
                return (
                  <div
                    key={app.group_id}
                    className={styles.appCard}
                    onClick={() =>
                      this.navigate(
                        `/team/${teamName}/region/${regionName}/apps/${app.group_id}/overview`
                      )
                    }
                  >
                    <div className={styles.appCardTop}>
                      <span className={styles.appName}>{app.group_name}</span>
                      <Tag color={isRunning ? 'green' : isAbnormal ? 'red' : 'default'}>
                        <span className={dotClass} />
                        {statusLabel}
                      </Tag>
                    </div>
                    <div className={styles.appMetaRow}>
                      <span>{app.services_num || 0} 个组件</span>
                      <span>{app.used_mem || 0} MB</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyCard}>
              <Empty description="当前空间还没有应用，点击上方「快速开始」一键部署" />
            </div>
          )}
        </div>
      </div>
    );
  }
}
