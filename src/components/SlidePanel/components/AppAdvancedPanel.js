import React, { Component } from 'react';
import { Icon } from 'antd';
import { connect } from 'dva';
import { formatMessage } from '@/utils/intl';
import globalUtil from '@/utils/global';
import roleUtil from '@/utils/newRole';
import PluginUtil from '@/utils/pulginUtils';
import { isPluginBaseId } from '@/utils/pluginArchUtils';
import deferredComponent from '../../DeferredComponent';
import styles from './AppAdvancedPanel.less';

const GATEWAY_MONITORING_PLUGIN_ID = 'rainbond-observability';

const AppVersion = deferredComponent(() => import('../../../pages/AppVersion'));
const AppBackup = deferredComponent(() => import('../../../pages/Group/Backup'));
const AppResource = deferredComponent(() => import('../../../pages/Resource'));
const AppConfiguration = deferredComponent(() => import('../../../pages/Configuration'));
const AppPlugin = deferredComponent(() => import('../../../pages/RbdPlugins'));

function getApplicationPluginTabName(plugin) {
  if (isPluginBaseId(plugin, GATEWAY_MONITORING_PLUGIN_ID)) {
    return formatMessage({
      id: 'menu.app.gatewayMonitoring.applicationTraffic',
      defaultMessage: '流量分析'
    });
  }
  return plugin.display_name || plugin.alias || plugin.name;
}

@connect(({ user, teamControl, global }) => ({
  currUser: user.currentUser,
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
  pluginsList: teamControl.pluginsList,
  rainbondInfo: global.rainbondInfo
}))
export default class AppAdvancedPanel extends Component {
  getRouteContext = () => ({
    teamName: globalUtil.getCurrTeamName(),
    regionName: globalUtil.getCurrRegionName(),
    appID: globalUtil.getAppID()
  });

  getApplicationPlugins = () => {
    const { pluginsList } = this.props;
    return PluginUtil.segregatePluginsByHierarchy(pluginsList, 'Application') || [];
  };

  getTabList = () => {
    const {
      currUser,
      currentTeamPermissionsInfo,
      pluginsList,
      rainbondInfo
    } = this.props;
    const { appID } = this.getRouteContext();
    const appPermissions =
      roleUtil.queryTeamOrAppPermissionsInfo(
        currentTeamPermissionsInfo && currentTeamPermissionsInfo.team,
        'app',
        `app_${appID}`
      ) || {};
    const isEnterpriseAdmin = !!(currUser && currUser.is_enterprise_admin);
    const canAccessSaasAdminFeature = !(rainbondInfo && rainbondInfo.is_saas) || isEnterpriseAdmin;
    const securityRestricted = Boolean(
      rainbondInfo &&
      rainbondInfo.security_restrictions &&
      rainbondInfo.security_restrictions.enable
    );

    const tabs = [
      {
        key: 'overview',
        label: formatMessage({ id: 'appOverview.advanced.tab.overview', defaultMessage: '概览' })
      },
      {
        key: 'version',
        label: formatMessage({ id: 'menu.app.version', defaultMessage: '应用版本' })
      }
    ];

    if (
      canAccessSaasAdminFeature &&
      PluginUtil.isInstallEnterprisePlugin(pluginsList) &&
      (isEnterpriseAdmin || !securityRestricted)
    ) {
      tabs.push({
        key: 'backup',
        label: formatMessage({ id: 'menu.app.backup', defaultMessage: '应用备份' })
      });
    }

    if (
      appPermissions.isAppResources &&
      (isEnterpriseAdmin || !securityRestricted) &&
      canAccessSaasAdminFeature
    ) {
      tabs.push({
        key: 'asset',
        label: formatMessage({ id: 'menu.app.k8s', defaultMessage: 'K8s 资源' })
      });
    }

    if (appPermissions.isAppConfigGroup) {
      tabs.push({
        key: 'configgroups',
        label: formatMessage({ id: 'menu.app.configgroups', defaultMessage: '配置与变量' })
      });
    }

    const pluginArr = this.getApplicationPlugins();
    pluginArr.forEach(plugin => {
      if (plugin && plugin.name) {
        tabs.push({
          key: plugin.name,
          label: getApplicationPluginTabName(plugin)
        });
      }
    });

    return tabs;
  };

  resolveActiveKey = (requestedKey, tabList) => {
    if (requestedKey && tabList.some(item => item.key === requestedKey)) {
      return requestedKey;
    }
    if (requestedKey === 'upgrade' || requestedKey === 'publish') {
      return 'version';
    }
    return 'overview';
  };

  renderMainContent = activeKey => {
    const { renderOverviewContent } = this.props;
    const { teamName, regionName, appID } = this.getRouteContext();
    const syntheticMatch = {
      params: {
        teamName,
        regionName,
        appID
      }
    };

    if (activeKey === 'overview') {
      return typeof renderOverviewContent === 'function' ? renderOverviewContent() : null;
    }

    if (activeKey === 'version') {
      return <AppVersion key={appID} embedded match={syntheticMatch} />;
    }

    if (activeKey === 'backup') {
      return <AppBackup key={appID} embedded />;
    }

    if (activeKey === 'asset') {
      return <AppResource key={appID} embedded />;
    }

    if (activeKey === 'configgroups') {
      return (
        <AppConfiguration
          key={appID}
          embedded
          teamName={teamName}
          regionName={regionName}
          appID={appID}
          match={syntheticMatch}
        />
      );
    }

    const pluginArr = this.getApplicationPlugins();
    const matchedPlugin = pluginArr.find(plugin => plugin && plugin.name === activeKey);
    if (matchedPlugin) {
      return (
        <AppPlugin
          key={`${appID}-${matchedPlugin.name}`}
          isCom
          pluginId={matchedPlugin.name}
          viewPosition="Application"
          match={{
            params: {
              teamName,
              regionName,
              appID,
              pluginId: matchedPlugin.name
            }
          }}
        />
      );
    }

    return null;
  };

  render() {
    const { activeTab, onTabChange, onClose } = this.props;
    const tabList = this.getTabList();
    const activeKey = this.resolveActiveKey(activeTab, tabList);
    const activeIndex = Math.max(
      0,
      tabList.findIndex(item => item.key === activeKey)
    );

    return (
      <div className={styles.panel}>
        <div className={styles.main}>
          {this.renderMainContent(activeKey)}
        </div>
        <div className={styles.rightSide}>
          <div className={styles.closeRow}>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={onClose}
              aria-label={formatMessage({ id: 'button.close', defaultMessage: '关闭' })}
            >
              <Icon type="close" style={{ fontSize: 16 }} />
            </button>
          </div>
          <div className={styles.sliderRail} role="tablist" aria-orientation="vertical">
            <div
              className={styles.sliderIndicator}
              style={{ transform: `translateY(${activeIndex * 42}px)` }}
            />
            {tabList.map(item => {
              const isActive = item.key === activeKey;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`${styles.sliderItem} ${isActive ? styles.sliderItemActive : ''}`}
                  onClick={() => onTabChange && onTabChange(item.key)}
                >
                  <span className={styles.sliderItemLabel}>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }
}
