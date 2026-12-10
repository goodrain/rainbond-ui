import React, { PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import { resolveEnterpriseSettingTab } from '../../common/enterpriseMenu';
import styles from './SettingsSubTabs.less';

const normalizePath = path => {
  if (!path) return '';
  return `/${String(path).split('?')[0]}`.replace(/\/+/g, '/').replace(/\/$/, '');
};

const isEnterpriseSettingPath = path => /^\/enterprise\/[^/]+\/setting$/.test(normalizePath(path));

export default class SettingsSubTabs extends PureComponent {
  isTabActive = (item, currentPathname, currentLocation) => {
    const normalizedItem = normalizePath(item && item.path);
    const normalizedCurrent = normalizePath(currentPathname);
    if (!normalizedItem || !normalizedCurrent) {
      return false;
    }

    if (item.settingTab && isEnterpriseSettingPath(normalizedItem)) {
      if (!isEnterpriseSettingPath(normalizedCurrent)) {
        return false;
      }
      return resolveEnterpriseSettingTab(currentLocation) === item.settingTab;
    }

    if (
      /^\/enterprise\/[^/]+\/shared\/local$/.test(normalizedItem) &&
      /^\/enterprise\/[^/]+\/shared(\/|$)/.test(normalizedCurrent)
    ) {
      return true;
    }

    if (
      /^\/enterprise\/[^/]+\/region\/[^/]+\/platform-resources$/.test(normalizedItem) &&
      /^\/enterprise\/[^/]+\/region\/[^/]+\/platform-resources(\/|$)/.test(normalizedCurrent)
    ) {
      return true;
    }

    if (normalizedItem === normalizedCurrent) {
      return true;
    }

    if (normalizedCurrent.indexOf(`${normalizedItem}/`) === 0) {
      return true;
    }

    return false;
  };

  handleTabClick = item => {
    const { onNavigate, pathname, location } = this.props;
    if (!item || !item.path || !onNavigate) {
      return;
    }
    const target = item.path.startsWith('/') ? item.path : `/${item.path}`;
    if (this.isTabActive(item, pathname, location)) {
      return;
    }
    onNavigate(target);
  };

  render() {
    const { items = [], pathname, location } = this.props;
    const visibleItems = (Array.isArray(items) ? items : []).filter(
      item => item && item.name && !item.hideInMenu
    );

    if (visibleItems.length === 0) {
      return null;
    }

    const activeIndex = visibleItems.findIndex(item =>
      this.isTabActive(item, pathname, location)
    );

    return (
      <aside className={styles.rightSide}>
        <nav
          aria-label={formatMessage({ id: 'menu.sidebar.settings', defaultMessage: '平台设置' })}
          className={styles.sliderRail}
          role="tablist"
          aria-orientation="vertical"
        >
          {activeIndex >= 0 && (
            <div
              className={styles.sliderIndicator}
              style={{ transform: `translateY(${activeIndex * 42}px)` }}
            />
          )}
          {visibleItems.map(item => {
            const isActive = this.isTabActive(item, pathname, location);
            return (
              <button
                key={item.key || item.path}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-pressed={isActive}
                className={`${styles.sliderItem} ${isActive ? styles.sliderItemActive : ''}`}
                onClick={() => this.handleTabClick(item)}
              >
                <span className={styles.sliderItemLabel}>{item.name}</span>
              </button>
            );
          })}
        </nav>
      </aside>
    );
  }
}
