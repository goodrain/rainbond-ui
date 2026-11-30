/* eslint-disable react/react-in-jsx-scope */
import { formatMessage } from '@/utils/intl';
import userUtil from '../utils/user';
import { isUrl } from '../utils/utils';
import getMenuSvg from './getMenuSvg';
import PluginUtil from '../utils/pulginUtils'
import { isRainbondInfoAgentEnabled } from '../utils/agentVisibility';
import { getPluginBaseId, groupPluginsByLogicalId } from '../utils/pluginArchUtils';
import { bundledDiskCleanupRegions, isBundledDiskCleanup } from '../utils/enterpriseDiskCleanup';

function getAgentPluginPath(eid, agentPlugin) {
  return buildPlatformPluginPath(eid, 'rainbond-agent', Object.keys(agentPlugin || {}));
}

function buildPlatformPluginPath(eid, pluginId, regionNames = []) {
  const logicalId = getPluginBaseId(pluginId);
  const firstPluginRegion = regionNames[0];
  const query = [`regionName=${encodeURIComponent(firstPluginRegion)}`];

  if (regionNames.length > 1) {
    query.push('showSelect=true');
    query.push(`pluginRegions=${encodeURIComponent(regionNames.join(','))}`);
  }

  return `/enterprise/${eid}/plugins/${logicalId}?${query.join('&')}`;
}

/**
 * 生成分组菜单数据
 * @param {string} eid - 企业ID
 * @param {object} currentUser - 当前用户
 * @param {object} enterprise - 企业信息
 * @param {object} pluginList - 插件列表
 * @param {array} clusterList - 集群列表
 * @param {object} rainbondInfo - 平台个性化配置
 * @returns {array} 分组菜单数组
 */
function menuData(eid, currentUser, enterprise, pluginList, clusterList, rainbondInfo) {
  const adminer = userUtil.isCompanyAdmin(currentUser);
  const agentEnabled = isRainbondInfoAgentEnabled(rainbondInfo);
  const agentPlugin = PluginUtil.getPluginInfo(pluginList, 'rainbond-agent');
  const agentInstalled = Object.keys(agentPlugin || {}).length > 0;
  const menuGroups = [];

  // ============ 第一组：企业总览（无标题） ============
  menuGroups.push({
    groupKey: 'overview',
    groupName: '', // 无标题
    items: [
      {
        name: formatMessage({ id: 'menu.enterprise.dashboard' }),
        icon: getMenuSvg.getSvg('dashboard'),
        path: `/enterprise/${eid}/index`,
        authority: ['admin', 'user']
      }
    ]
  });

  // ============ 第二组：资源管理 ============
  if (adminer) {
    const resourceItems = [
      {
        name: formatMessage({ id: 'menu.enterprise.cluster' }),
        icon: getMenuSvg.getSvg('clusters'),
        path: `/enterprise/${eid}/clusters`,
        authority: ['admin', 'user']
      },
      {
        name: formatMessage({ id: 'menu.enterprise.team' }),
        icon: getMenuSvg.getSvg('teams'),
        path: `/enterprise/${eid}/teams`,
        authority: ['admin', 'user']
      },
      {
        name: formatMessage({ id: 'workflow.center' }),
        icon: getMenuSvg.getSvg('shareAlt'),
        path: `/enterprise/${eid}/development-delivery`,
        authority: ['admin', 'user']
      },
      {
        name: formatMessage({ id: 'menu.enterprise.user' }),
        icon: getMenuSvg.getSvg('users'),
        path: `/enterprise/${eid}/users`,
        authority: ['admin', 'user']
      },
      {
        name: formatMessage({ id: 'menu.enterprise.share' }),
        icon: getMenuSvg.getSvg('shareAlt'),
        path: `/enterprise/${eid}/shared/local`,
        authority: ['admin', 'user']
      },
      {
        name: formatMessage({ id: 'menu.enterprise.log' }),
        icon: getMenuSvg.getSvg('logs'),
        path: `/enterprise/${eid}/logs`,
        authority: ['admin', 'user']
      }
    ];

    // 平台资源（需要至少一个集群）
    if (clusterList && clusterList.length > 0) {
      const firstCluster = clusterList[0];
      resourceItems.push({
        name: formatMessage({ id: 'menu.enterprise.platform_resources', defaultMessage: '平台资源' }),
        icon: getMenuSvg.getSvg('StorageMgtL'),
        path: `/enterprise/${eid}/region/${firstCluster.region_name}/platform-resources`,
        authority: ['admin', 'user']
      });
    }

    const cleanupRegions = bundledDiskCleanupRegions(pluginList);
    if (cleanupRegions.length > 0) {
      resourceItems.push({
        name: formatMessage({ id: 'menu.enterprise.disk_cleanup' }),
        icon: getMenuSvg.getSvg('StorageMgtL'),
        path: `/enterprise/${eid}/disk-cleanup?regionName=${encodeURIComponent(cleanupRegions[0])}`,
        authority: ['admin']
      });
    }

    // 计量计费
    const billPlugin = PluginUtil.getPluginInfo(pluginList, 'rainbond-bill');
    if (billPlugin && Object.keys(billPlugin).length !== 0) {
      const firstEntry = Object.entries(billPlugin)[0];
      if (firstEntry) {
        resourceItems.push({
          name: formatMessage({ id: 'menu.enterprise.billing', defaultMessage: '计量计费' }),
          icon: getMenuSvg.getSvg('bill'),
          path: buildPlatformPluginPath(eid, 'rainbond-bill', Object.keys(billPlugin)),
          authority: ['admin', 'user']
        });
      }
    }

    menuGroups.push({
      groupKey: 'resource',
      groupName: formatMessage({ id: 'menu.group.resource', defaultMessage: '资源管理' }),
      items: resourceItems
    });
  }

  // ============ 第三组：平台设置 ============
  if (adminer) {
    menuGroups.push({
      groupKey: 'settings',
      groupName: formatMessage({ id: 'menu.group.settings', defaultMessage: '平台设置' }),
      items: [
        {
          name: formatMessage({ id: 'menu.enterprise.extension' }),
          icon: getMenuSvg.getSvg('extension'),
          path: `/enterprise/${eid}/extension`,
          authority: ['admin', 'user']
        },
        {
          name: formatMessage({ id: 'menu.enterprise.setting' }),
          icon: getMenuSvg.getSvg('setting'),
          path: `/enterprise/${eid}/setting`,
          authority: ['admin', 'user']
        }
      ]
    });
  }

  // ============ 第四组：AI功能 ============
  if (adminer && agentEnabled && agentInstalled) {
    menuGroups.push({
      groupKey: 'ai',
      groupName: formatMessage({ id: 'menu.group.ai', defaultMessage: 'AI功能' }),
      items: [
        {
          name: formatMessage({ id: 'menu.enterprise.agent_config', defaultMessage: 'AI助手配置' }),
          icon: getMenuSvg.getSvg('agentConfig'),
          path: getAgentPluginPath(eid, agentPlugin),
          authority: ['admin', 'user']
        }
      ]
    });
  }

  // ============ 第五组：可观测性（监控中心、告警中心、日志中心） ============
  const observabilityItems = [];
  const alarmPlugin = PluginUtil.getPluginInfo(pluginList, 'rainbond-enterprise-alarm');
  const lokiPlugin = PluginUtil.getPluginInfo(pluginList, 'rainbond-enterprise-logs');
  const gatewayMonitoringPlugin = PluginUtil.getPluginInfo(pluginList, 'rainbond-observability');

  // 监控中心：使用网关监测插件承载，原 rainbond-observability 不再渲染到企业侧边栏
  if (gatewayMonitoringPlugin && Object.keys(gatewayMonitoringPlugin).length !== 0) {
    const firstEntry = Object.entries(gatewayMonitoringPlugin)[0];
    if (firstEntry) {
      const [, plugin] = firstEntry;
      observabilityItems.push({
        name: formatMessage({ id: 'menu.enterprise.monitoring', defaultMessage: '监控中心' }),
        icon: getMenuSvg.getSvg('monitoringSvg'),
        path: buildPlatformPluginPath(eid, plugin?.name || 'rainbond-observability', Object.keys(gatewayMonitoringPlugin)),
        authority: ['admin', 'user']
      });
    }
  }

  // 告警中心
  if (alarmPlugin && Object.keys(alarmPlugin).length !== 0) {
    const firstEntry = Object.entries(alarmPlugin)[0];
    if (firstEntry) {
      const [, plugin] = firstEntry;
      observabilityItems.push({
        name: plugin?.display_name || formatMessage({ id: 'menu.enterprise.alarm', defaultMessage: '告警中心' }),
        icon: getMenuSvg.getSvg('rainbond-enterprise-alarm'),
        path: buildPlatformPluginPath(eid, plugin?.name || 'rainbond-enterprise-alarm', Object.keys(alarmPlugin)),
        authority: ['admin', 'user']
      });
    }
  }

  // 日志中心
  if (lokiPlugin && Object.keys(lokiPlugin).length !== 0) {
    const firstEntry = Object.entries(lokiPlugin)[0];
    if (firstEntry) {
      const [, plugin] = firstEntry;
      observabilityItems.push({
        name: plugin?.display_name || formatMessage({ id: 'menu.enterprise.logs', defaultMessage: '日志中心' }),
        icon: getMenuSvg.getSvg('rainbond-enterprise-logs'),
        path: buildPlatformPluginPath(eid, plugin?.name || 'rainbond-enterprise-logs', Object.keys(lokiPlugin)),
        authority: ['admin', 'user']
      });
    }
  }

  if (observabilityItems.length > 0) {
    menuGroups.push({
      groupKey: 'observability',
      groupName: formatMessage({ id: 'menu.group.observability', defaultMessage: '可观测性' }),
      items: observabilityItems
    });
  }

  // ============ 第六组：插件（排除可观测性相关插件） ============
  const excludePlugins = ['rainbond-observability', 'rainbond-enterprise-alarm', 'rainbond-enterprise-logs', 'rainbond-bill'];
  // 多集群情况下，排除 rainbond-recovery 插件（从集群管理页面进入）
  if (clusterList && clusterList.length > 1) {
    excludePlugins.push('rainbond-recovery');
  }
  const pluginObj = {};

  if (pluginList && Object.keys(pluginList).length !== 0) {
    Object.entries(pluginList).forEach(([key, value]) => {
      const pluginArr = PluginUtil.segregatePluginsByHierarchy(value, 'Platform');
      // 过滤掉已在其他分组中显示的插件
      const filteredPlugins = pluginArr.filter(p => !excludePlugins.includes(p.name) && !isBundledDiskCleanup(p, value));
      if (filteredPlugins.length > 0) {
        pluginObj[key] = filteredPlugins;
      }
    });
  }

  if (pluginObj && Object.keys(pluginObj).length > 0) {
    const platformPluginGroups = groupPluginsByLogicalId(pluginObj);
    const pluginItems = platformPluginGroups.map(({ logicalId, plugin, regionNames }) => {
      return {
        name: plugin.display_name,
        icon: getMenuSvg.getSvg('plugin'),
        path: buildPlatformPluginPath(eid, logicalId, regionNames),
        authority: ['admin', 'user']
      };
    });

    if (pluginItems.length > 0) {
      menuGroups.push({
        groupKey: 'plugins',
        groupName: formatMessage({ id: 'menu.group.plugins', defaultMessage: '插件' }),
        items: pluginItems
      });
    }
  }

  return menuGroups;
}

function getRegionDispalyName(list, name) {
  const display_name = (list || []).filter(item => item.region_name == name)
  return display_name[0]?.region_alias || name
}

/**
 * 格式化菜单项路径
 */
function formatMenuItems(items, parentPath = '', parentAuthority) {
  return items.map(item => {
    let { path } = item;
    if (!isUrl(path)) {
      path = parentPath + item.path;
    }
    const result = {
      ...item,
      path,
      authority: item.authority || parentAuthority
    };
    if (item.children) {
      result.children = formatMenuItems(
        item.children,
        `${parentPath}${item.path}/`,
        item.authority
      );
    }
    return result;
  });
}

/**
 * 格式化分组菜单数据
 */
function formatter(menuGroups) {
  return menuGroups.map(group => ({
    ...group,
    items: formatMenuItems(group.items)
  }));
}

/**
 * 获取分组菜单数据
 */
export const getMenuData = (eid, currentUser, enterprise, pluginList, clusterList, rainbondInfo) => {
  const menuGroups = menuData(eid, currentUser, enterprise, pluginList, clusterList, rainbondInfo);
  return formatter(menuGroups);
};

/**
 * 将分组菜单展平为普通菜单数组（兼容旧代码）
 */
export const getFlatMenuData = (eid, currentUser, enterprise, pluginList, clusterList, rainbondInfo) => {
  const menuGroups = getMenuData(eid, currentUser, enterprise, pluginList, clusterList, rainbondInfo);
  return menuGroups.reduce((acc, group) => [...acc, ...group.items], []);
};
