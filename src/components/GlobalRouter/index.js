/* eslint-disable react/jsx-no-target-blank */
/* eslint-disable no-console */
import ModernIcon from '../ModernIcon';
import { Icon, Tooltip, Popover } from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import React, { PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import defaultLogo from '../../../public/logo-icon.png';
import fullRainbondLogo from '../../../public/logoLogin.png';
import globalUtil from '../../utils/global';
import {
  DESKTOP_SIDEBAR_COMPACT_BREAKPOINT,
  subscribeResponsiveSidebar
} from '../../utils/responsiveSidebar';
import rainbondUtil from '../../utils/rainbond';
import userUtil from '../../utils/user';
import platformVersion from '../../utils/platformVersion';
import { hasTeamSettingsPermission } from '../../common/teamMenu';
import { isSettingsSubTabRoute } from '../../common/enterpriseMenu';
import SelectTeam from '../SelectTeam';
import SidebarUserMenu from './SidebarUserMenu';
import styles from './index.less';

const { isSourceRoute } = require('./permission');

/**
 * 获取菜单图标
 */
const getIcon = icon => {
  if (!icon) return null;

  // URL 图标
  if (typeof icon === 'string' && icon.indexOf('http') === 0) {
    return <img src={icon} alt="icon" className={styles.menuIcon} />;
  }
  if (icon === 'dashboard') {
    return <span className={styles.menuIcon}><ModernIcon name="overview" size={18} /></span>;
  }
  // Preserve third-party Antd icon names.
  if (typeof icon === 'string') {
    return <Icon type={icon} className={styles.menuIcon} />;
  }
  // React 组件（SVG 等）
  return <span className={styles.menuIcon}>{icon}</span>;
};

const PLATFORM_UPDATE_DELAY_MS = 5000;

@connect(({ loading, global, user, agent, teamControl }) => ({
  viewLoading: loading.effects['user/addCollectionView'],
  collapsed: global.collapsed,
  rainbondInfo: global.rainbondInfo,
  enterprise: global.enterprise,
  currentUser: user.currentUser,
  currentTeam: teamControl && teamControl.currentTeam,
  agentVisible: !!(agent && agent.visible)
}))
export default class GlobalRouter extends PureComponent {
  constructor(props) {
    super(props);
    // 初始化时计算一次 isTeamView，避免后续多次更新导致闪烁
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    this.state = {
      expandedKeys: [], // 展开的子菜单 keys
      hasUpgradeVersion: false
    };
    this.platformUpdateTimer = null;
  }

  componentDidMount() {
    // 初始化展开状态
    this.initExpandedKeys();
    this.schedulePlatformUpdateStatus();
    this.syncCollapsedWithAgent();
    this.unsubscribeResponsiveSidebar = subscribeResponsiveSidebar(nextCollapsed => {
      const { onCollapse } = this.props;
      if (onCollapse) {
        onCollapse(nextCollapsed);
      }
    });
  }

  componentWillUnmount() {
    if (this.platformUpdateTimer) {
      clearTimeout(this.platformUpdateTimer);
    }
    if (this.unsubscribeResponsiveSidebar) {
      this.unsubscribeResponsiveSidebar();
      this.unsubscribeResponsiveSidebar = null;
    }
  }

  componentDidUpdate(prevProps) {
    if (prevProps.location?.pathname !== this.props.location?.pathname) {
      this.initExpandedKeys();
    }

    if (
      prevProps.currentUser?.is_enterprise_admin !== this.props.currentUser?.is_enterprise_admin ||
      prevProps.currentUser?.enterprise_id !== this.props.currentUser?.enterprise_id ||
      prevProps.currentEnterprise?.enterprise_id !== this.props.currentEnterprise?.enterprise_id ||
      prevProps.rainbondInfo?.version?.value !== this.props.rainbondInfo?.version?.value
    ) {
      this.schedulePlatformUpdateStatus();
    }

    if (
      prevProps.agentVisible !== this.props.agentVisible ||
      prevProps.collapsed !== this.props.collapsed ||
      prevProps.showMenu !== this.props.showMenu
    ) {
      this.syncCollapsedWithAgent();
    }
  }

  getEnterpriseId = () => {
    const { currentEnterprise, currentUser, pathname } = this.props;
    if (currentEnterprise?.enterprise_id) {
      return currentEnterprise.enterprise_id;
    }
    if (currentUser?.enterprise_id) {
      return currentUser.enterprise_id;
    }
    const match = pathname && pathname.match(/\/enterprise\/([^/]+)/);
    return match ? match[1] : '';
  };

  schedulePlatformUpdateStatus = () => {
    if (this.platformUpdateTimer) {
      clearTimeout(this.platformUpdateTimer);
    }
    this.platformUpdateTimer = setTimeout(() => {
      this.platformUpdateTimer = null;
      this.fetchPlatformUpdateStatus();
    }, PLATFORM_UPDATE_DELAY_MS);
  };

  fetchPlatformUpdateStatus = () => {
    const { dispatch, currentUser, rainbondInfo } = this.props;
    const enterpriseId = this.getEnterpriseId();
    const currentVersion = rainbondInfo?.version?.value || '';

    if (!currentUser?.is_enterprise_admin || !enterpriseId || !currentVersion) {
      if (this.state.hasUpgradeVersion) {
        this.setState({ hasUpgradeVersion: false });
      }
      return;
    }

    dispatch({
      type: 'global/fetchAllVersion',
      callback: res => {
        const list = Array.isArray(res && res.response_data) ? res.response_data : [];
        const latestVersion = platformVersion.latestStableVersion(list);
        const hasUpgradeVersion = platformVersion.isVersionNewer(latestVersion, currentVersion);
        this.setState({ hasUpgradeVersion });
      },
      handleError: () => {
        this.setState({ hasUpgradeVersion: false });
      }
    });
  };

  handleUpgradeNavigation = () => {
    const { dispatch, isMobile, onCollapse } = this.props;
    const enterpriseId = this.getEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    if (isMobile) {
      onCollapse?.(true);
    }

    dispatch(routerRedux.push(`/enterprise/${enterpriseId}/setting?type=updateVersion`));
  };

  /**
   * 初始化展开的菜单
   */
  initExpandedKeys = () => {
    const { pathname } = this.props;
    const allItems = this.getAllMenuItems();
    const expandedKeys = [];

    allItems.forEach(item => {
      if (item.children) {
        const isParentActive =
          item.navigateOnTitleClick && this.isMenuItemActive(item.path, pathname);
        const hasActiveChild = item.children.some(child =>
          this.isMenuItemActive(child.path, pathname)
        );
        if (isParentActive || hasActiveChild) {
          expandedKeys.push(item.path);
        }
      }
    });

    this.setState({ expandedKeys });
  };

  /**
   * 获取所有菜单项（展平分组）
   */
  getAllMenuItems = () => {
    const { menuData } = this.props;
    if (!menuData || !Array.isArray(menuData)) return [];
    return menuData.reduce((acc, group) => {
      if (group.items) {
        return [...acc, ...group.items];
      }
      return acc;
    }, []);
  };

  /**
   * 转换路径
   */
  conversionPath = path => {
    if (path && path.indexOf('http') === 0) {
      return path;
    }
    return `/${path || ''}`.replace(/\/+/g, '/');
  };

  /**
   * 判断菜单项是否激活（兼容 query 参数及子路由高亮）
   */
  isMenuItemActive = (itemPath, currentPath) => {
    const normalizedItem = this.conversionPath(itemPath).split('?')[0].replace(/\/$/, '');
    const normalizedCurrent = this.conversionPath(currentPath).split('?')[0].replace(/\/$/, '');
    if (!normalizedItem || !normalizedCurrent) {
      return false;
    }
    if (normalizedItem === normalizedCurrent) {
      return true;
    }
    // 进入应用详情（二级 Tab 视图）时，主侧栏「应用/工作台」保持高亮
    if (
      /^\/team\/[^/]+\/region\/[^/]+\/index$/.test(normalizedItem) &&
      /^\/team\/[^/]+\/region\/[^/]+\/apps(\/|$)/.test(normalizedCurrent)
    ) {
      return true;
    }
    // 应用市场详情页保持高亮「应用市场」
    if (/^\/explore\/[^/]+\/index$/.test(normalizedItem) && /^\/explore\/[^/]+\//.test(normalizedCurrent)) {
      return true;
    }
    // 应用模版详情/导入页保持高亮「应用模版」
    if (/^\/enterprise\/[^/]+\/shared\/local$/.test(normalizedItem) && /^\/enterprise\/[^/]+\/shared\//.test(normalizedCurrent)) {
      return true;
    }
    // 集群子页（节点/集群管理/添加集群）保持高亮「集群管理」
    if (
      /^\/enterprise\/[^/]+\/clusters$/.test(normalizedItem) &&
      (/^\/enterprise\/[^/]+\/clusters\//.test(normalizedCurrent) ||
        /^\/enterprise\/[^/]+\/(addCluster|importMessage|provider)\b/.test(normalizedCurrent))
    ) {
      return true;
    }
    // 扩展中心子页保持高亮「扩展」
    if (/^\/enterprise\/[^/]+\/extension$/.test(normalizedItem) && /^\/enterprise\/[^/]+\/extension\//.test(normalizedCurrent)) {
      return true;
    }
    // 平台设置子页保持高亮
    if (/^\/enterprise\/[^/]+\/setting$/.test(normalizedItem) && /^\/enterprise\/[^/]+\/setting\//.test(normalizedCurrent)) {
      return true;
    }
    // 团队设置子页保持高亮
    if (/^\/team\/[^/]+\/region\/[^/]+\/team$/.test(normalizedItem) && /^\/team\/[^/]+\/region\/[^/]+\/team\//.test(normalizedCurrent)) {
      return true;
    }
    return false;
  };

  getEffectiveCollapsed = () => {
    const { navMode, collapsed } = this.props;
    if (navMode === 'app-rail') {
      return true;
    }
    return Boolean(collapsed);
  };

  getWorkspaceHomePath = () => {
    const { currentUser } = this.props;
    const teamName = globalUtil.getCurrTeamName() || currentUser?.teams?.[0]?.team_name;
    const regionName =
      globalUtil.getCurrRegionName() ||
      currentUser?.teams?.[0]?.region?.[0]?.team_region_name;
    if (teamName && regionName) {
      return `/team/${teamName}/region/${regionName}/index`;
    }
    const eid = this.getEnterpriseId();
    return eid ? `/enterprise/${eid}/index` : '/';
  };

  handleBackToWorkspace = () => {
    const { dispatch, isMobile, onCollapse } = this.props;
    if (isMobile) {
      onCollapse?.(true);
    }
    dispatch(routerRedux.push(this.getWorkspaceHomePath()));
  };

  getSettingsEntryContext = () => {
    const { currentUser, currentTeam } = this.props;
    const isAdmin = userUtil.isCompanyAdmin(currentUser);
    const eid = this.getEnterpriseId();
    const fallbackTeam = currentUser?.teams?.[0];
    const teamName = globalUtil.getCurrTeamName() || (fallbackTeam && fallbackTeam.team_name) || '';
    const resolvedTeam =
      (teamName && userUtil.getTeamByTeamName(currentUser, teamName)) ||
      currentTeam ||
      fallbackTeam;
    const regionName =
      globalUtil.getCurrRegionName() ||
      (resolvedTeam && resolvedTeam.region && resolvedTeam.region[0] && resolvedTeam.region[0].team_region_name) ||
      '';
    const canOpenTeamSettings = Boolean(
      teamName &&
      regionName &&
      hasTeamSettingsPermission(resolvedTeam && resolvedTeam.tenant_actions)
    );
    return {
      isAdmin: Boolean(isAdmin && eid),
      eid,
      teamName,
      regionName,
      canOpenTeamSettings
    };
  };

  handleEnterPlatformSettings = () => {
    const { dispatch, isMobile, onCollapse } = this.props;
    const { isAdmin, eid, teamName, regionName, canOpenTeamSettings } = this.getSettingsEntryContext();
    let targetPath = '';
    if (isAdmin && eid) {
      targetPath = `/enterprise/${eid}/setting`;
    } else if (canOpenTeamSettings && teamName && regionName) {
      targetPath = `/team/${teamName}/region/${regionName}/team`;
    }
    if (!targetPath) {
      return;
    }
    if (isMobile) {
      onCollapse?.(true);
    }
    dispatch(routerRedux.push(targetPath));
  };

  /**
   * 切换子菜单展开状态
   */
  toggleSubMenu = (key) => {
    this.setState(prevState => {
      const { expandedKeys } = prevState;
      if (expandedKeys.includes(key)) {
        return { expandedKeys: expandedKeys.filter(k => k !== key) };
      }
      return { expandedKeys: [...expandedKeys, key] };
    });
  };

  /**
   * 统一更新菜单折叠状态，并同步本地持久化。
   */
  setCollapsedState = nextCollapsed => {
    const { onCollapse } = this.props;
    onCollapse && onCollapse(nextCollapsed);
    if (typeof window !== 'undefined' && window.innerWidth >= DESKTOP_SIDEBAR_COMPACT_BREAKPOINT) {
      window.localStorage.setItem('collapsed', String(nextCollapsed));
    }
  };

  /**
   * Agent 展开时强制收起菜单，避免双侧同时挤压内容区。
   */
  syncCollapsedWithAgent = () => {
    const { agentVisible, collapsed, showMenu, navMode } = this.props;
    if (navMode === 'app-rail') {
      return;
    }
    if (showMenu && agentVisible && !collapsed) {
      this.setCollapsedState(true);
    }
  };

  /**
   * 切换折叠状态
   */
  toggleCollapsed = () => {
    const { collapsed } = this.props;
    this.setCollapsedState(!collapsed);
  };

  /**
   * 权限检查
   */
  checkPermission = (item) => {
    const { currentUser } = this.props;
    const team_name = globalUtil.getCurrTeamName();

    if (isSourceRoute(item.path)) {
      return currentUser?.is_sys_admin || currentUser?.is_user_enter_amdin;
    }
    if (item.path?.indexOf('finance') > -1) {
      const region_name = globalUtil.getCurrRegionName();
      const region = userUtil.hasTeamAndRegion(currentUser, team_name, region_name);
      if (region && region.region_scope !== 'public') {
        return true;
      }
    }
    return true;
  };

  /**
   * 渲染单个菜单项
   */
  renderMenuItem = (item, isChild = false) => {
    const { pathname, isMobile, onCollapse } = this.props;
    const collapsed = this.getEffectiveCollapsed();
    const itemPath = this.conversionPath(item.path);
    const isActive = this.isMenuItemActive(item.path, pathname);
    const isExternal = /^https?:\/\//.test(itemPath);

    const handleClick = isMobile ? () => onCollapse?.(true) : undefined;

    const content = (
      <>
        {getIcon(item.icon)}
        {!collapsed && <span className={styles.menuText}>{item.name}</span>}
      </>
    );

    const itemClass = `${styles.menuItem} ${isActive ? styles.active : ''} ${isChild ? styles.childItem : ''} ${collapsed ? styles.collapsed : ''}`;

    let menuItem;
    if (isExternal) {
      menuItem = (
        <a
          key={item.path}
          href={itemPath}
          target={item.target}
          className={itemClass}
          aria-label={collapsed ? item.name : undefined}
          onClick={handleClick}
        >
          {content}
        </a>
      );
    } else {
      menuItem = (
        <Link
          key={item.path}
          to={itemPath}
          className={itemClass}
          aria-label={collapsed ? item.name : undefined}
          onClick={handleClick}
        >
          {content}
        </Link>
      );
    }

    // 折叠状态使用 Tooltip 显示名称
    if (collapsed) {
      return (
        <Tooltip key={item.path} title={item.name} placement="right">
          {menuItem}
        </Tooltip>
      );
    }

    return menuItem;
  };

  /**
   * 渲染带子菜单的菜单项
   */
  renderSubMenu = (item) => {
    const { pathname, dispatch, isMobile, onCollapse } = this.props;
    const collapsed = this.getEffectiveCollapsed();
    const { expandedKeys } = this.state;
    const isExpanded = expandedKeys.includes(item.path);
    const isParentActive = Boolean(
      item.navigateOnTitleClick && this.isMenuItemActive(item.path, pathname)
    );

    const visibleChildren = item.children?.filter(
      child => child.name && !child.hideInMenu && this.checkPermission(child)
    ) || [];

    const handleTitleClick = () => {
      if (item.navigateOnTitleClick && item.path) {
        const targetPath = this.conversionPath(item.path);
        if (!expandedKeys.includes(item.path)) {
          this.setState({ expandedKeys: [...expandedKeys, item.path] });
        }
        if (isMobile) {
          onCollapse?.(true);
        }
        dispatch(routerRedux.push(targetPath));
        return;
      }
      this.toggleSubMenu(item.path);
    };

    const handleChevronClick = e => {
      e.stopPropagation();
      this.toggleSubMenu(item.path);
    };

    // 折叠状态使用 Popover 显示子菜单（含父级默认页入口）
    if (collapsed) {
      const popoverContent = (
        <div className={styles.popoverMenu}>
          {item.navigateOnTitleClick && (
            <Link
              key={item.path}
              to={this.conversionPath(item.path)}
              className={`${styles.popoverMenuItem} ${isParentActive ? styles.active : ''}`}
            >
              {getIcon(item.icon)}
              <span>{formatMessage({ id: 'menu.enterprise.setting', defaultMessage: '平台设置' })}</span>
            </Link>
          )}
          {visibleChildren.map(child => {
            const childPath = this.conversionPath(child.path);
            const isActive = this.isMenuItemActive(child.path, pathname);
            return (
              <Link
                key={child.path}
                to={childPath}
                className={`${styles.popoverMenuItem} ${isActive ? styles.active : ''}`}
              >
                {getIcon(child.icon)}
                <span>{child.name}</span>
              </Link>
            );
          })}
        </div>
      );

      return (
        <Popover
          key={item.path}
          content={popoverContent}
          placement="right"
          overlayClassName={styles.subMenuPopover}
        >
          <div
            aria-label={item.name}
            className={`${styles.subMenuTitle} ${styles.collapsed} ${isParentActive ? styles.active : ''}`}
            onClick={item.navigateOnTitleClick ? handleTitleClick : undefined}
          >
            {getIcon(item.icon)}
          </div>
        </Popover>
      );
    }

    return (
      <div key={item.path} className={styles.subMenu}>
        <div
          className={`${styles.subMenuTitle} ${isExpanded ? styles.expanded : ''} ${isParentActive ? styles.active : ''}`}
          onClick={handleTitleClick}
        >
          {getIcon(item.icon)}
          <span className={styles.menuText}>{item.name}</span>
          <button
            type="button"
            className={styles.arrowBtn}
            onClick={handleChevronClick}
            aria-label={isExpanded ? '收起' : '展开'}
          >
            <ModernIcon
              name="chevron"
              size={12}
              className={`${styles.arrow} ${isExpanded ? styles.expanded : ''}`}
            />
          </button>
        </div>
        {isExpanded && (
          <div className={styles.subMenuContent}>
            {visibleChildren.map(child => this.renderMenuItem(child, true))}
          </div>
        )}
      </div>
    );
  };

  /**
   * 渲染菜单分组
   */
  renderMenuGroups = () => {
    const { menuData, navMode = 'workspace' } = this.props;
    const collapsed = this.getEffectiveCollapsed();
    const showGroupTitle = navMode !== 'app-rail' && !collapsed;

    if (!menuData || !Array.isArray(menuData)) {
      return null;
    }

    return menuData.map((group, groupIndex) => {
      const { groupKey, groupName, items } = group;
      const visibleItems = items?.filter(
        item => item.name && !item.hideInMenu && this.checkPermission(item)
      ) || [];

      if (visibleItems.length === 0) return null;

      const resolvedGroupName =
        groupName || (groupIndex === 0 && navMode !== 'app-rail' ? '主要' : '');

      return (
        <div
          key={groupKey || groupIndex}
          className={`${styles.menuGroup} ${groupIndex > 0 ? styles.menuGroupSeparated : ''}`}
        >
          {showGroupTitle && resolvedGroupName ? (
            <div className={styles.groupTitle}>{resolvedGroupName}</div>
          ) : null}
          <div className={styles.groupItems}>
            {visibleItems.map(item => {
              if (item.children && item.children.some(child => child.name)) {
                return this.renderSubMenu(item);
              }
              return this.renderMenuItem(item);
            })}
          </div>
        </div>
      );
    });
  };

  /**
   * 渲染 OpenShip 风格极简品牌头（紧凑图标 + 深墨品牌字标 + 右上角收起侧栏按钮）
   */
  renderBrandHeader = () => {
    const { logo, rainbondInfo, title, agentVisible, navMode = 'workspace' } = this.props;
    const collapsed = this.getEffectiveCollapsed();
    const hasCustomLogo = Boolean(
      rainbondInfo && rainbondInfo.logo && rainbondInfo.logo.enable && rainbondInfo.logo.value
    );
    const iconLogoSrc = hasCustomLogo ? (logo || rainbondInfo.logo.value) : defaultLogo;
    const brandName = title || 'Rainbond';
    const canToggleCollapse = navMode !== 'app-rail' && !agentVisible;
    const toggleLabel = collapsed
      ? formatMessage({ id: 'menu.expand', defaultMessage: '展开侧边栏' })
      : formatMessage({ id: 'menu.collapse', defaultMessage: '收起侧边栏' });

    return (
      <div className={`${styles.sidebarBrandHeader} ${collapsed ? styles.sidebarBrandHeaderCollapsed : ''}`}>
        <button
          type="button"
          className={styles.sidebarBrandBtn}
          onClick={collapsed && canToggleCollapse ? this.toggleCollapsed : this.handleBackToWorkspace}
          aria-label={collapsed && canToggleCollapse ? toggleLabel : brandName}
          title={collapsed && canToggleCollapse ? toggleLabel : brandName}
        >
          <img
            src={iconLogoSrc}
            alt={brandName}
            className={styles.sidebarBrandMark}
          />
          {!collapsed && <span className={styles.sidebarBrandWordmark}>{brandName}</span>}
        </button>
        {!collapsed && canToggleCollapse && (
          <Tooltip title={toggleLabel} placement="right">
            <button
              type="button"
              className={styles.headerCollapseBtn}
              onClick={this.toggleCollapsed}
              aria-label={toggleLabel}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="1.75" y="2.25" width="12.5" height="11.5" rx="2.5" stroke="currentColor" strokeWidth="1.35" />
                <path d="M5.75 2.5V13.5" stroke="currentColor" strokeWidth="1.35" />
                <path d="M10.5 6.25L8.75 8L10.5 9.75" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </Tooltip>
        )}
      </div>
    );
  };

  /**
   * 渲染侧栏顶部区域（主工作台模式展示团队切换器 + 团队设置小齿轮图标）
   */
  renderSidebarTop = () => {
    const {
      navMode = 'workspace',
      currentUser,
      currentTeam,
      currentEnterprise,
      enterprise,
      pathname,
      dispatch,
      isMobile,
      onCollapse
    } = this.props;
    const collapsed = this.getEffectiveCollapsed();

    if (navMode === 'app-rail' || collapsed) {
      return null;
    }

    const fallbackTeam = currentUser?.teams?.[0];
    const teamName = globalUtil.getCurrTeamName() || (fallbackTeam && fallbackTeam.team_name) || '';
    const resolvedTeam =
      (teamName && userUtil.getTeamByTeamName(currentUser, teamName)) ||
      currentTeam ||
      fallbackTeam;
    const regionName =
      globalUtil.getCurrRegionName() ||
      (resolvedTeam && resolvedTeam.region && resolvedTeam.region[0] && resolvedTeam.region[0].team_region_name) ||
      '';
    const resolvedRegion =
      (resolvedTeam &&
        Array.isArray(resolvedTeam.region) &&
        resolvedTeam.region.find(item => item.team_region_name === regionName)) ||
      (resolvedTeam && resolvedTeam.region && resolvedTeam.region[0]) ||
      null;
    const resolvedEnterprise =
      currentEnterprise ||
      enterprise ||
      (currentUser && { enterprise_id: currentUser.enterprise_id });

    if (!teamName || !resolvedTeam || !resolvedEnterprise) {
      return null;
    }

    const canOpenTeamSettings = Boolean(
      teamName &&
      regionName &&
      hasTeamSettingsPermission(resolvedTeam && resolvedTeam.tenant_actions)
    );
    const teamSettingsPath = `/team/${teamName}/region/${regionName}/team`;
    const isTeamSettingsActive = Boolean(
      pathname && /\/team\/[^/]+\/region\/[^/]+\/team(\/|$)/.test(pathname)
    );

    return (
      <div className={styles.workspaceTeamTop}>
        <div className={styles.workspaceTeamSwitcher}>
          <SelectTeam
            active
            variant="sidebar"
            teamName={teamName}
            currentEnterprise={resolvedEnterprise}
            currentTeam={resolvedTeam}
            currentRegion={resolvedRegion}
          />
        </div>
        {canOpenTeamSettings && (
          <Tooltip
            title={formatMessage({ id: 'menu.sidebar.teamSettingsTip', defaultMessage: '团队设置' })}
            placement="right"
          >
            <button
              type="button"
              className={`${styles.teamSettingsBtn} ${isTeamSettingsActive ? styles.teamSettingsBtnActive : ''}`}
              onClick={() => {
                if (isMobile) {
                  onCollapse?.(true);
                }
                dispatch(routerRedux.push(teamSettingsPath));
              }}
              aria-label={formatMessage({ id: 'menu.sidebar.teamSettingsTip', defaultMessage: '团队设置' })}
            >
              <ModernIcon name="settings" size={16} />
            </button>
          </Tooltip>
        )}
      </div>
    );
  };

  /**
   * 渲染左下角固定「设置」入口（点击默认进平台设置，并展开画布左侧可收起/展开的二级 Tab 栏）
   */
  renderSettingsFooterRow = () => {
    const { navMode = 'workspace', pathname } = this.props;
    const collapsed = this.getEffectiveCollapsed();

    if (navMode === 'app-rail') {
      return null;
    }

    const { isAdmin } = this.getSettingsEntryContext();
    if (!isAdmin) {
      return null;
    }

    const isSettingsActive = isSettingsSubTabRoute(pathname);
    const settingsLabel = formatMessage({ id: 'menu.sidebar.settings', defaultMessage: '设置' });

    if (collapsed) {
      return (
        <Tooltip title={settingsLabel} placement="right">
          <button
            type="button"
            className={`${styles.platformSettingsBtn} ${styles.platformSettingsBtnCollapsed} ${
              isSettingsActive ? styles.platformSettingsBtnActive : ''
            }`}
            onClick={this.handleEnterPlatformSettings}
            aria-label={settingsLabel}
          >
            <ModernIcon name="settings" size={18} className={styles.platformSettingsIcon} />
          </button>
        </Tooltip>
      );
    }

    return (
      <div className={styles.workspaceFooterActions}>
        <button
          type="button"
          className={`${styles.platformSettingsBtn} ${styles.workspaceSettingsBtn} ${
            isSettingsActive ? styles.platformSettingsBtnActive : ''
          }`}
          onClick={this.handleEnterPlatformSettings}
        >
          <ModernIcon name="settings" size={18} className={styles.platformSettingsIcon} />
          <span className={styles.platformSettingsText}>{settingsLabel}</span>
        </button>
      </div>
    );
  };

  /**
   * 渲染侧边栏底部主行动按钮（OpenShip 风格深石墨「+ 新建应用」快捷入口）
   */
  renderQuickCreateCta = () => {
    const { navMode = 'workspace', dispatch, isMobile, onCollapse } = this.props;
    const collapsed = this.getEffectiveCollapsed();
    if (navMode === 'app-rail') {
      return null;
    }
    const { teamName, regionName } = this.getSettingsEntryContext();
    if (!teamName || !regionName) {
      return null;
    }
    const label = formatMessage({ id: 'versionUpdata_6_1.createApp', defaultMessage: '新建应用' });
    const handleCreate = () => {
      if (isMobile) {
        onCollapse?.(true);
      }
      dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/create/wizard`));
    };

    if (collapsed) {
      return (
        <Tooltip title={label} placement="right">
          <button
            type="button"
            className={`${styles.sidebarPrimaryCta} ${styles.sidebarPrimaryCtaCollapsed}`}
            onClick={handleCreate}
            aria-label={label}
          >
            <Icon type="plus" />
          </button>
        </Tooltip>
      );
    }

    return (
      <div className={styles.sidebarCtaWrap}>
        <button
          type="button"
          className={styles.sidebarPrimaryCta}
          onClick={handleCreate}
        >
          <Icon type="plus" />
          <span>{label}</span>
        </button>
      </div>
    );
  };

  /**
   * 收起入口已整合至品牌头右上角，移除边缘凸出把手避免视觉杂乱
   */
  renderEdgeCollapseHandle = () => null;

  // 暂不展示左下角「新版本待升级」提示卡片
  renderUpgradeEntry = () => null;

  render() {
    const { showMenu, agentVisible, navMode = 'workspace', pathname } = this.props;
    const collapsed = this.getEffectiveCollapsed();
    const isRail = navMode === 'app-rail';
    const isAccountActive = Boolean(pathname && pathname.includes('/account/'));
    const menuFooterClassName = `${styles.menuFooter} ${agentVisible ? styles.menuFooterAgentOpen : ''}`;

    return (
      <div
        className={`${styles.menuWrapper} ${collapsed ? styles.collapsed : ''} ${isRail ? styles.appRail : ''}`}
        style={{ display: showMenu ? 'flex' : 'none' }}
      >
        {/* 顶部极简品牌头 + 右上角收起按钮 */}
        {this.renderBrandHeader()}

        {/* 嵌入式工作空间胶囊切换器 */}
        {this.renderSidebarTop()}

        {/* 中间：无分割线有序分组菜单 */}
        <div className={styles.menuContent}>
          <nav className={styles.menuNav}>
            {this.renderMenuGroups()}
          </nav>
        </div>

        {/* 底部：平台设置 + 石墨黑主按钮 + 账户区块 */}
        <div className={menuFooterClassName}>
          {this.renderUpgradeEntry()}
          {this.renderSettingsFooterRow()}
          {this.renderQuickCreateCta()}
          <div className={styles.userFooterSlot}>
            {!collapsed && <div className={styles.userSectionLabel}>账户</div>}
            <SidebarUserMenu collapsed={collapsed} isActive={isAccountActive} />
          </div>
        </div>
      </div>
    );
  }
}
