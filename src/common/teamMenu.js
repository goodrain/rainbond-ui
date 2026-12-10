import { formatMessage } from '@/utils/intl';
import cookie from '../utils/cookie';
import roleUtil from '../utils/newRole';
import userUtil from '../utils/user';
import { isUrl } from '../utils/utils';
import getMenuSvg from './getMenuSvg';
import PluginUtil from '../utils/pulginUtils';
import { isRainbondInfoAgentEnabled } from '../utils/agentVisibility';
import { getPluginBaseId, groupPluginsByLogicalId } from '../utils/pluginArchUtils';

const newbieGuide = cookie.get('newbie_guide');
const AI_ENGINE_PLUGIN_NAME = 'rainbond-ai-engine';
// 临时演示用：模拟「虚拟机」「数据库」等团队级（Team）插件在第一块区域的展示效果，正式上线前设为 false 即可关闭
const ENABLE_DEMO_TEAM_PLUGINS = true;
const DEMO_TEAM_PLUGINS = [
  {
    id: 'demo-vm',
    name: '虚拟机',
    icon: 'vm'
  },
  {
    id: 'demo-database',
    name: '数据库',
    icon: 'database'
  }
];

function setTeamMenu(pluginMenu, menuName) {
  if (pluginMenu) {
    const isShow = pluginMenu.some(item => {
      return item.name == menuName;
    });
    return isShow;
  }
}

function buildPlatformPluginPath(eid, pluginId, regionNames = []) {
  const logicalId = getPluginBaseId(pluginId);
  const validRegions = (regionNames || []).filter(Boolean);
  const firstPluginRegion = validRegions[0];
  const query = firstPluginRegion ? [`regionName=${encodeURIComponent(firstPluginRegion)}`] : [];

  if (validRegions.length > 1) {
    query.push('showSelect=true');
    query.push(`pluginRegions=${encodeURIComponent(validRegions.join(','))}`);
  }

  return `/enterprise/${eid}/plugins/${logicalId}${query.length ? `?${query.join('&')}` : ''}`;
}

function normalizePlatformPluginMap(platformPluginMap, pluginList, regionName) {
  if (platformPluginMap && typeof platformPluginMap === 'object' && Object.keys(platformPluginMap).length > 0) {
    return platformPluginMap;
  }
  if (Array.isArray(pluginList) && pluginList.length > 0 && regionName) {
    return { [regionName]: pluginList };
  }
  return {};
}

export function hasTeamSettingsPermission(permissionsInfo) {
  if (!permissionsInfo || !permissionsInfo.team) {
    return false;
  }
  const {
    isTeamDynamic,
    isTeamRegion,
    isTeamRole,
    isTeamRegistryAuth
  } = roleUtil.queryTeamOrAppPermissionsInfo(permissionsInfo.team, 'team') || {};
  return Boolean(isTeamDynamic || isTeamRegion || isTeamRole || isTeamRegistryAuth);
}

/**
 * 模式 1（K8S 统一控制台）：生成平台级两块主侧栏菜单
 * - 第一块：业务与团队能力（应用/工作台、应用市场、K8S 原生资源、团队级插件、扩展）
 * - 第二块：高频可观测性（监控中心、日志中心、告警中心）
 * 平台管理（含集群管理、团队管理、成员管理、平台级插件等）统一收纳到底部「设置」模式（见 getSettingsMenuData）
 * @param {string} teamName - 团队名称
 * @param {string} regionName - 集群名称
 * @param {object} permissionsInfo - 权限信息
 * @param {array} pluginList - 当前集群插件列表
 * @param {object} enterpriseSettings - 企业平台设置（可选）
 * @param {object} options - 扩展上下文（eid, currentUser, platformPluginMap, clusterList, rainbondInfo）
 * @returns {array} 分组菜单数组
 */
function menuData(teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options = {}) {
  const menuGroups = [];
  const { eid, currentUser, platformPluginMap, clusterList, rainbondInfo } = options || {};
  const enterpriseId =
    eid ||
    (enterpriseSettings && enterpriseSettings.enterprise_id) ||
    (currentUser && currentUser.enterprise_id) ||
    '';
  const isAdmin = userUtil.isCompanyAdmin(currentUser);
  const normalizedMap = normalizePlatformPluginMap(platformPluginMap, pluginList, regionName);
  const firstClusterName =
    (Array.isArray(clusterList) && clusterList[0] && clusterList[0].region_name) ||
    regionName ||
    '';

  const pluginArr = PluginUtil.segregatePluginsByHierarchy(pluginList, 'Team');
  const aiEnginePlugin = (pluginArr || []).find(item =>
    getPluginBaseId(item && (item.name || item.plugin_id)) === AI_ENGINE_PLUGIN_NAME
  );
  const teamPluginArr = (pluginArr || []).filter(item =>
    getPluginBaseId(item && (item.name || item.plugin_id)) !== AI_ENGINE_PLUGIN_NAME
  );

  // ============ 第一块：应用管理 / 应用市场 / K8S原生资源 ============
  const overviewItems = [];

  if (teamName && regionName) {
    overviewItems.push({
      name: formatMessage({ id: 'menu.team.dashboard' }),
      icon: getMenuSvg.getSvg('shareAlt'),
      path: `team/${teamName}/region/${regionName}/index`,
      authority: ['admin', 'user']
    });
  }

  if (enterpriseId) {
    const marketPath = teamName
      ? `explore/${enterpriseId}/index?teamName=${teamName}`
      : `explore/${enterpriseId}/index`;
    overviewItems.push({
      name: formatMessage({ id: 'menu.switcher.appmarket', defaultMessage: '应用市场' }),
      icon: getMenuSvg.getSvg('market'),
      path: marketPath,
      authority: ['admin', 'user']
    });
  }

  if (teamName && regionName && enterpriseSettings && enterpriseSettings.enable_team_resource_view) {
    overviewItems.push({
      name: formatMessage({ id: 'menu.team.resource_center', defaultMessage: 'K8S Native Resources' }),
      icon: getMenuSvg.getSvg('k8s'),
      path: `team/${teamName}/region/${regionName}/k8s-center`,
      authority: ['admin', 'user']
    });
  }

  // 功能扩展放在 K8S 原生资源下面（所有用户可见）
  if (enterpriseId) {
    overviewItems.push({
      name: formatMessage({ id: 'menu.enterprise.extension' }),
      icon: getMenuSvg.getSvg('extension'),
      path: `enterprise/${enterpriseId}/extension`,
      authority: ['admin', 'user']
    });
  }

  if (overviewItems.length > 0) {
    menuGroups.push({
      groupKey: 'overview',
      groupName: '',
      items: overviewItems
    });
  }

  // ============ 第二块：插件（含 AI 引擎、监控、告警、日志与团队级插件） ============
  const extensionItems = [];
  const seenPluginKeys = new Set();

  if (teamName && regionName && aiEnginePlugin) {
    seenPluginKeys.add(AI_ENGINE_PLUGIN_NAME);
    extensionItems.push({
      name: aiEnginePlugin.display_name || aiEnginePlugin.alias || aiEnginePlugin.name,
      icon: getMenuSvg.getSvg('aiEngine'),
      path: `team/${teamName}/region/${regionName}/plugins/${aiEnginePlugin.name}`,
      authority: ['admin', 'user']
    });
  }

  // 监控、告警、日志归入插件分组
  if (enterpriseId) {
    const gatewayMonitoringPlugin = PluginUtil.getPluginInfo(normalizedMap, 'rainbond-observability');
    const alarmPlugin = PluginUtil.getPluginInfo(normalizedMap, 'rainbond-enterprise-alarm');
    const lokiPlugin = PluginUtil.getPluginInfo(normalizedMap, 'rainbond-enterprise-logs');

    if (gatewayMonitoringPlugin && Object.keys(gatewayMonitoringPlugin).length !== 0) {
      const firstEntry = Object.entries(gatewayMonitoringPlugin)[0];
      if (firstEntry) {
        const [, plugin] = firstEntry;
        seenPluginKeys.add('rainbond-observability');
        extensionItems.push({
          name: formatMessage({ id: 'menu.enterprise.monitoring', defaultMessage: '监控中心' }),
          icon: getMenuSvg.getSvg('monitoringSvg'),
          path: buildPlatformPluginPath(enterpriseId, plugin?.name || 'rainbond-observability', Object.keys(gatewayMonitoringPlugin)).replace(/^\//, ''),
          authority: ['admin', 'user']
        });
      }
    }

    if (alarmPlugin && Object.keys(alarmPlugin).length !== 0) {
      const firstEntry = Object.entries(alarmPlugin)[0];
      if (firstEntry) {
        const [, plugin] = firstEntry;
        seenPluginKeys.add('rainbond-enterprise-alarm');
        extensionItems.push({
          name: plugin?.display_name || formatMessage({ id: 'menu.enterprise.alarm', defaultMessage: '告警中心' }),
          icon: getMenuSvg.getSvg('rainbond-enterprise-alarm'),
          path: buildPlatformPluginPath(enterpriseId, plugin?.name || 'rainbond-enterprise-alarm', Object.keys(alarmPlugin)).replace(/^\//, ''),
          authority: ['admin', 'user']
        });
      }
    }

    if (lokiPlugin && Object.keys(lokiPlugin).length !== 0) {
      const firstEntry = Object.entries(lokiPlugin)[0];
      if (firstEntry) {
        const [, plugin] = firstEntry;
        seenPluginKeys.add('rainbond-enterprise-logs');
        extensionItems.push({
          name: plugin?.display_name || formatMessage({ id: 'menu.enterprise.logs', defaultMessage: '日志中心' }),
          icon: getMenuSvg.getSvg('rainbond-enterprise-logs'),
          path: buildPlatformPluginPath(enterpriseId, plugin?.name || 'rainbond-enterprise-logs', Object.keys(lokiPlugin)).replace(/^\//, ''),
          authority: ['admin', 'user']
        });
      }
    }
  }

  if (permissionsInfo && teamName && regionName && setTeamMenu(pluginList, 'pipeline')) {
    extensionItems.push({
      name: formatMessage({ id: 'menu.team.pipeline' }),
      icon: getMenuSvg.getSvg('Pipeline'),
      path: `team/${teamName}/region/${regionName}/Pipeline`,
      authority: ['admin', 'user']
    });
  }

  // 严格按插件层级：第二块展示「团队级（Team）」插件（平台级插件归属设置→平台插件，应用级插件归属应用左侧二级 Tab）
  if (permissionsInfo && teamName && regionName && newbieGuide !== 'false' && teamPluginArr && teamPluginArr.length > 0) {
    const pluginItems = teamPluginArr.map(item => ({
      name: item.display_name,
      icon: getMenuSvg.getSvg('plugin'),
      path: `team/${teamName}/region/${regionName}/plugins/${item.name}`,
      authority: ['admin', 'user'],
      _logicalId: getPluginBaseId(item?.name || item?.plugin_id)
    }));
    pluginItems.forEach(item => {
      if (!seenPluginKeys.has(item._logicalId)) {
        seenPluginKeys.add(item._logicalId);
        extensionItems.push({
          name: item.name,
          icon: item.icon,
          path: item.path,
          authority: item.authority
        });
      }
    });
  }

  // 模拟团队级插件（虚拟机、数据库）在第二块「插件」下的展示效果
  if (ENABLE_DEMO_TEAM_PLUGINS && teamName && regionName) {
    DEMO_TEAM_PLUGINS.forEach(demoPlugin => {
      if (!seenPluginKeys.has(demoPlugin.id)) {
        seenPluginKeys.add(demoPlugin.id);
        extensionItems.push({
          name: demoPlugin.name,
          icon: getMenuSvg.getSvg(demoPlugin.icon),
          path: `team/${teamName}/region/${regionName}/plugins/${demoPlugin.id}`,
          authority: ['admin', 'user']
        });
      }
    });
  }

  if (extensionItems.length > 0) {
    menuGroups.push({
      groupKey: 'extensions',
      groupName: formatMessage({ id: 'menu.workspace.group.plugins', defaultMessage: '插件' }),
      items: extensionItems
    });
  }

  // ============ 第三块：基础设施（项目/团队 挪到 服务器与集群 上一位） ============
  const infrastructureItems = [];

  if (isAdmin && enterpriseId) {
    infrastructureItems.push({
      name: formatMessage({ id: 'menu.enterprise.team_and_user', defaultMessage: '团队与用户' }),
      icon: getMenuSvg.getSvg('teams'),
      path: `enterprise/${enterpriseId}/teams`,
      authority: ['admin', 'user']
    });
    infrastructureItems.push({
      name: formatMessage({ id: 'menu.enterprise.cluster' }),
      icon: getMenuSvg.getSvg('clusters'),
      path: `enterprise/${enterpriseId}/clusters`,
      authority: ['admin', 'user']
    });
  }

  if (infrastructureItems.length > 0) {
    menuGroups.push({
      groupKey: 'infrastructure',
      groupName: formatMessage({ id: 'menu.workspace.group.infrastructure', defaultMessage: '基础设施' }),
      items: infrastructureItems
    });
  }

  return menuGroups;
}

function buildEnterpriseSettingTabPath(eid, tab, regionName) {
  const query = [`tab=${encodeURIComponent(tab)}`];
  if (regionName) {
    query.push(`regionName=${encodeURIComponent(regionName)}`);
  }
  return `enterprise/${eid}/setting?${query.join('&')}`;
}

/**
 * 生成左下角「平台设置」对应的右侧竖向滑块导航（常规设置、平台管理员、应用市场、存储管理、版本更新，以及平台级插件）
 */
export const getPlatformSettingsSubTabs = (teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options = {}) => {
  const { eid, currentUser, platformPluginMap, clusterList, rainbondInfo } = options || {};
  const enterpriseId =
    eid ||
    (enterpriseSettings && enterpriseSettings.enterprise_id) ||
    (currentUser && currentUser.enterprise_id) ||
    '';
  const isAdmin = userUtil.isCompanyAdmin(currentUser);
  if (!isAdmin || !enterpriseId) {
    return [];
  }
  const normalizedMap = normalizePlatformPluginMap(platformPluginMap, pluginList, regionName);
  const firstClusterName =
    (Array.isArray(clusterList) && clusterList[0] && clusterList[0].region_name) ||
    regionName ||
    '';

  const items = [
    {
      key: 'general',
      settingTab: 'general',
      name: formatMessage({ id: 'menu.platformSettings.general', defaultMessage: '常规设置' }),
      path: buildEnterpriseSettingTabPath(enterpriseId, 'general'),
      authority: ['admin', 'user']
    },
    {
      key: 'management',
      settingTab: 'management',
      name: formatMessage({ id: 'enterpriseSetting.TabPane.enterpriseAdmin', defaultMessage: '平台管理员' }),
      path: buildEnterpriseSettingTabPath(enterpriseId, 'management'),
      authority: ['admin', 'user']
    },
    {
      key: 'share',
      name: formatMessage({ id: 'menu.enterprise.share', defaultMessage: '应用市场' }),
      path: `enterprise/${enterpriseId}/shared/local`,
      authority: ['admin', 'user']
    }
  ];

  if (firstClusterName) {
    items.push({
      key: 'platform-resources',
      name: formatMessage({ id: 'menu.enterprise.platform_resources', defaultMessage: '存储管理' }),
      path: `enterprise/${enterpriseId}/region/${firstClusterName}/platform-resources`,
      authority: ['admin', 'user']
    });
  }

  items.push({
    key: 'updateversion',
    settingTab: 'updateversion',
    name: formatMessage({ id: 'enterpriseSetting.TabPane.updateVersion', defaultMessage: '版本更新' }),
    path: buildEnterpriseSettingTabPath(enterpriseId, 'updateVersion'),
    authority: ['admin', 'user']
  });

  // 平台级插件紧随其后（AI助手配置、计量计费、其他动态平台插件）
  const agentEnabled = isRainbondInfoAgentEnabled(rainbondInfo);
  const agentPlugin = PluginUtil.getPluginInfo(normalizedMap, 'rainbond-agent');
  if (agentEnabled && agentPlugin && Object.keys(agentPlugin).length > 0) {
    items.push({
      key: 'rainbond-agent',
      name: formatMessage({ id: 'menu.enterprise.agent_config', defaultMessage: 'AI助手配置' }),
      path: buildPlatformPluginPath(enterpriseId, 'rainbond-agent', Object.keys(agentPlugin)).replace(/^\//, ''),
      authority: ['admin', 'user']
    });
  }

  const billPlugin = PluginUtil.getPluginInfo(normalizedMap, 'rainbond-bill');
  if (billPlugin && Object.keys(billPlugin).length !== 0) {
    items.push({
      key: 'rainbond-bill',
      name: formatMessage({ id: 'menu.enterprise.billing', defaultMessage: '计量计费' }),
      path: buildPlatformPluginPath(enterpriseId, 'rainbond-bill', Object.keys(billPlugin)).replace(/^\//, ''),
      authority: ['admin', 'user']
    });
  }

  const excludePlatformPlugins = [
    'rainbond-observability',
    'rainbond-enterprise-alarm',
    'rainbond-enterprise-logs',
    'rainbond-bill',
    'rainbond-agent'
  ];
  if (clusterList && clusterList.length > 1) {
    excludePlatformPlugins.push('rainbond-recovery');
  }
  const platformPluginObj = {};
  Object.entries(normalizedMap).forEach(([key, value]) => {
    const platformArr = PluginUtil.segregatePluginsByHierarchy(value, 'Platform');
    const filtered = platformArr.filter(p => !excludePlatformPlugins.includes(getPluginBaseId(p?.name)));
    if (filtered.length > 0) {
      platformPluginObj[key] = filtered;
    }
  });
  if (Object.keys(platformPluginObj).length > 0) {
    const platformGroups = groupPluginsByLogicalId(platformPluginObj);
    platformGroups.forEach(({ logicalId, plugin, regionNames }) => {
      items.push({
        key: logicalId,
        name: plugin.display_name,
        path: buildPlatformPluginPath(enterpriseId, logicalId, regionNames).replace(/^\//, ''),
        authority: ['admin', 'user']
      });
    });
  }

  return formatMenuItems(items);
};

/**
 * 生成设置模式（navMode="platform"）的分组菜单：
 * - 第一段：当前团队设置（Namespace 级）
 * - 第二段：平台管理（企业/全局级：含资源概览、集群管理、团队管理、成员管理、应用模版、平台资源、平台级插件、平台设置）
 */
function settingsMenuData(teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options = {}) {
  const menuGroups = [];
  const { eid, currentUser, platformPluginMap, clusterList, rainbondInfo } = options || {};
  const enterpriseId =
    eid ||
    (enterpriseSettings && enterpriseSettings.enterprise_id) ||
    (currentUser && currentUser.enterprise_id) ||
    '';
  const isAdmin = userUtil.isCompanyAdmin(currentUser);
  const normalizedMap = normalizePlatformPluginMap(platformPluginMap, pluginList, regionName);
  const firstClusterName =
    (Array.isArray(clusterList) && clusterList[0] && clusterList[0].region_name) ||
    regionName ||
    '';

  // ---- 分组一：当前团队 ----
  const teamSettingsItems = [];
  if (teamName && regionName && hasTeamSettingsPermission(permissionsInfo)) {
    teamSettingsItems.push({
      name: formatMessage({ id: 'menu.team.setting' }),
      icon: getMenuSvg.getSvg('setting'),
      path: `team/${teamName}/region/${regionName}/team`,
      authority: ['admin', 'user']
    });
  }

  if (teamSettingsItems.length > 0) {
    menuGroups.push({
      groupKey: 'teamSettings',
      groupName: formatMessage({ id: 'menu.settings.group.team', defaultMessage: '当前团队' }),
      items: teamSettingsItems
    });
  }

  // ---- 分组二：平台管理（核心系统与资源，企业管理员可见） ----
  if (isAdmin && enterpriseId) {
    const platformItems = [
      {
        name: formatMessage({ id: 'menu.sidebar.overview', defaultMessage: '资源概览' }),
        icon: getMenuSvg.getSvg('dashboard'),
        path: `enterprise/${enterpriseId}/index`,
        authority: ['admin', 'user']
      },
      {
        name: formatMessage({ id: 'menu.enterprise.team_and_user', defaultMessage: '团队与用户' }),
        icon: getMenuSvg.getSvg('teams'),
        path: `enterprise/${enterpriseId}/teams`,
        authority: ['admin', 'user']
      },
      {
        name: formatMessage({ id: 'menu.enterprise.share' }),
        icon: getMenuSvg.getSvg('shareAlt'),
        path: `enterprise/${enterpriseId}/shared/local`,
        authority: ['admin', 'user']
      }
    ];

    if (firstClusterName) {
      platformItems.push({
        name: formatMessage({ id: 'menu.enterprise.platform_resources', defaultMessage: '平台资源' }),
        icon: getMenuSvg.getSvg('StorageMgtL'),
        path: `enterprise/${enterpriseId}/region/${firstClusterName}/platform-resources`,
        authority: ['admin', 'user']
      });
    }

    platformItems.push({
      name: formatMessage({ id: 'menu.enterprise.setting' }),
      icon: getMenuSvg.getSvg('setting'),
      path: `enterprise/${enterpriseId}/setting`,
      authority: ['admin', 'user']
    });

    menuGroups.push({
      groupKey: 'platformSettings',
      groupName: formatMessage({ id: 'menu.settings.group.platform', defaultMessage: '平台管理' }),
      items: platformItems
    });

    // ---- 分组三：平台插件（与平台管理核心项分开展示） ----
    const platformPluginItems = [];

    const billPlugin = PluginUtil.getPluginInfo(normalizedMap, 'rainbond-bill');
    if (billPlugin && Object.keys(billPlugin).length !== 0) {
      platformPluginItems.push({
        name: formatMessage({ id: 'menu.enterprise.billing', defaultMessage: '计量计费' }),
        icon: getMenuSvg.getSvg('bill'),
        path: buildPlatformPluginPath(enterpriseId, 'rainbond-bill', Object.keys(billPlugin)).replace(/^\//, ''),
        authority: ['admin', 'user']
      });
    }

    const agentEnabled = isRainbondInfoAgentEnabled(rainbondInfo);
    const agentPlugin = PluginUtil.getPluginInfo(normalizedMap, 'rainbond-agent');
    if (agentEnabled && agentPlugin && Object.keys(agentPlugin).length > 0) {
      platformPluginItems.push({
        name: formatMessage({ id: 'menu.enterprise.agent_config', defaultMessage: 'AI助手配置' }),
        icon: getMenuSvg.getSvg('agentConfig'),
        path: buildPlatformPluginPath(enterpriseId, 'rainbond-agent', Object.keys(agentPlugin)).replace(/^\//, ''),
        authority: ['admin', 'user']
      });
    }

    const excludePlatformPlugins = [
      'rainbond-observability',
      'rainbond-enterprise-alarm',
      'rainbond-enterprise-logs',
      'rainbond-bill',
      'rainbond-agent'
    ];
    if (clusterList && clusterList.length > 1) {
      excludePlatformPlugins.push('rainbond-recovery');
    }
    const platformPluginObj = {};
    Object.entries(normalizedMap).forEach(([key, value]) => {
      const platformArr = PluginUtil.segregatePluginsByHierarchy(value, 'Platform');
      const filtered = platformArr.filter(p => !excludePlatformPlugins.includes(getPluginBaseId(p?.name)));
      if (filtered.length > 0) {
        platformPluginObj[key] = filtered;
      }
    });
    if (Object.keys(platformPluginObj).length > 0) {
      const platformGroups = groupPluginsByLogicalId(platformPluginObj);
      platformGroups.forEach(({ logicalId, plugin, regionNames }) => {
        platformPluginItems.push({
          name: plugin.display_name,
          icon: getMenuSvg.getSvg('plugin'),
          path: buildPlatformPluginPath(enterpriseId, logicalId, regionNames).replace(/^\//, ''),
          authority: ['admin', 'user']
        });
      });
    }

    if (platformPluginItems.length > 0) {
      menuGroups.push({
        groupKey: 'platformPlugins',
        groupName: formatMessage({ id: 'menu.settings.group.platformPlugins', defaultMessage: '平台插件' }),
        items: platformPluginItems
      });
    }
  }

  return menuGroups;
}

/**
 * 格式化菜单项路径
 */
function formatMenuItems(items, parentPath = '', parentAuthority) {
  return items.map(item => {
    let { path } = item;
    if (!isUrl(path) && !item.preserveChildPaths) {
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
        item.preserveChildPaths ? '' : `${parentPath}${item.path}/`,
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
 * 获取主工作台分组菜单数据（两块：业务与能力 + 集群与可观测）
 */
export const getMenuData = (teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options) => {
  const menuGroups = menuData(teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options);
  return formatter(menuGroups);
};

/**
 * 获取设置模式分组菜单数据（当前团队 + 平台管理）
 */
export const getSettingsMenuData = (teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options) => {
  const menuGroups = settingsMenuData(teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options);
  return formatter(menuGroups);
};

/**
 * 将分组菜单展平为普通菜单数组（兼容旧代码）
 */
export const getFlatMenuData = (teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options) => {
  const menuGroups = getMenuData(teamName, regionName, permissionsInfo, pluginList, enterpriseSettings, options);
  return menuGroups.reduce((acc, group) => [...acc, ...group.items], []);
};
