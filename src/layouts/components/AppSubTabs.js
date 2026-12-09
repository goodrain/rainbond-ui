import React, { PureComponent } from 'react';
import { Icon, Tooltip } from 'antd';
import ModernIcon from '../../components/ModernIcon';
import styles from './AppSubTabs.less';

const normalizePath = path => {
  if (!path) return '';
  return `/${String(path).split('?')[0]}`.replace(/\/+/g, '/').replace(/\/$/, '');
};

const renderTabIcon = icon => {
  if (!icon) return null;
  if (typeof icon === 'string' && icon.indexOf('http') === 0) {
    return <img src={icon} alt="" className={styles.tabIcon} />;
  }
  if (icon === 'dashboard') {
    return (
      <span className={styles.tabIcon}>
        <ModernIcon name="overview" size={20} />
      </span>
    );
  }
  if (typeof icon === 'string') {
    return <Icon type={icon} className={styles.tabIcon} />;
  }
  return <span className={styles.tabIcon}>{icon}</span>;
};

export default class AppSubTabs extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      expanded: false
    };
  }

  isTabActive = (itemPath, currentPathname) => {
    const normalizedItem = normalizePath(itemPath);
    const normalizedCurrent = normalizePath(currentPathname);
    if (!normalizedItem || !normalizedCurrent) {
      return false;
    }
    if (normalizedItem === normalizedCurrent) {
      return true;
    }
    if (/\/overview$/.test(normalizedItem) && /\/helminstall(\/|$)/.test(normalizedCurrent)) {
      return true;
    }
    if (
      /\/version$/.test(normalizedItem) &&
      (/\/publish(\/|$)/.test(normalizedCurrent) || /\/upgrade(\/|$)/.test(normalizedCurrent))
    ) {
      return true;
    }
    if (
      /\/configgroups$/.test(normalizedItem) &&
      normalizedCurrent.indexOf(`${normalizedItem}/`) === 0
    ) {
      return true;
    }
    return false;
  };

  handleTabClick = itemPath => {
    const { onNavigate, pathname } = this.props;
    const targetPath = normalizePath(itemPath);
    if (!targetPath || !onNavigate) {
      return;
    }
    if (normalizePath(pathname) === targetPath) {
      return;
    }
    onNavigate(targetPath);
  };

  toggleExpanded = () => {
    this.setState(prev => ({ expanded: !prev.expanded }));
  };

  render() {
    const { appMenuData = [], pathname } = this.props;
    const { expanded } = this.state;
    const allItems = (Array.isArray(appMenuData) ? appMenuData : []).reduce(
      (acc, group) => [...acc, ...((group && group.items) || [])],
      []
    );

    const visibleItems = allItems.filter(item => item && item.name && !item.hideInMenu);
    if (visibleItems.length === 0) {
      return null;
    }

    const tabItems = visibleItems.filter(
      item => !/^\/?enterprise\/[^/]+\/extension(\/|$)/.test(String(item.path || ''))
    );
    if (tabItems.length === 0) {
      return null;
    }
    const toggleLabel = expanded ? '收起应用菜单' : '展开应用菜单';

    return (
      <div
        className={`${styles.appSubTabsRail} ${expanded ? styles.expanded : ''}`}
        role="tablist"
        aria-orientation="vertical"
      >
        <Tooltip title={toggleLabel} placement="right">
          <button
            type="button"
            className={styles.edgeCollapseHandle}
            onClick={this.toggleExpanded}
            aria-label={toggleLabel}
          >
            <ModernIcon
              name="chevron"
              size={13}
              className={`${styles.edgeCollapseIcon} ${expanded ? '' : styles.edgeCollapseIconExpand}`}
            />
          </button>
        </Tooltip>

        <div className={styles.tabList}>
          {tabItems.map(item => {
            const active = this.isTabActive(item.path, pathname);
            const button = (
              <button
                key={item.path}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={item.name}
                className={`${styles.tabItem} ${active ? styles.tabItemActive : ''}`}
                onClick={() => this.handleTabClick(item.path)}
              >
                {renderTabIcon(item.icon)}
                {expanded && <span className={styles.tabLabel}>{item.name}</span>}
              </button>
            );

            if (!expanded) {
              return (
                <Tooltip key={item.path} title={item.name} placement="right">
                  {button}
                </Tooltip>
              );
            }

            return button;
          })}
        </div>
      </div>
    );
  }
}
