import React, { PureComponent } from 'react';
import { Icon } from 'antd';
import ModernIcon from '../../components/ModernIcon';
import styles from './SettingsSubTabs.less';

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
        <ModernIcon name="overview" size={16} />
      </span>
    );
  }
  if (typeof icon === 'string') {
    return <Icon type={icon} className={styles.tabIcon} />;
  }
  return <span className={styles.tabIcon}>{icon}</span>;
};

export default class SettingsSubTabs extends PureComponent {
  isTabActive = (itemPath, currentPathname) => {
    const normalizedItem = normalizePath(itemPath);
    const normalizedCurrent = normalizePath(currentPathname);
    if (!normalizedItem || !normalizedCurrent) {
      return false;
    }
    if (normalizedItem === normalizedCurrent) {
      return true;
    }
    if (
      /^\/enterprise\/[^/]+\/shared\/local$/.test(normalizedItem) &&
      /^\/enterprise\/[^/]+\/shared(\/|$)/.test(normalizedCurrent)
    ) {
      return true;
    }
    if (normalizedCurrent.indexOf(`${normalizedItem}/`) === 0) {
      return true;
    }
    return false;
  };

  handleTabClick = itemPath => {
    const { onNavigate, pathname } = this.props;
    if (!itemPath || !onNavigate) {
      return;
    }
    const target = itemPath.startsWith('/') ? itemPath : `/${itemPath}`;
    if (normalizePath(pathname) === normalizePath(target)) {
      return;
    }
    onNavigate(target);
  };

  render() {
    const { items = [], pathname } = this.props;
    const visibleItems = (Array.isArray(items) ? items : []).filter(
      item => item && item.name && !item.hideInMenu
    );

    if (visibleItems.length === 0) {
      return null;
    }

    return (
      <div className={styles.settingsTabsBarWrap}>
        <div
          className={styles.settingsTabsBar}
          role="tablist"
          aria-orientation="horizontal"
        >
          <div className={styles.tabList}>
            {visibleItems.map(item => {
              const active = this.isTabActive(item.path, pathname);
              return (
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
                  <span className={styles.tabLabel}>{item.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }
}
