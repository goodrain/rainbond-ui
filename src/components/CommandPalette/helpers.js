const { pinyin } = require('pinyin-pro');

const normalizeText = value => String(value || '').trim().toLowerCase();

function buildCommandItems({
  currentUser,
  enterprise,
  groups,
  currentTeamName,
  currentRegionName,
  showAgent,
  canCreate,
  t
}) {
  const translate =
    typeof t === 'function'
      ? t
      : (id, defaultMessage) => defaultMessage || id;
  const items = [];
  const eid =
    (enterprise && enterprise.enterprise_id) ||
    (currentUser && currentUser.enterprise_id) ||
    '';
  const isAdmin = !!(currentUser && currentUser.is_enterprise_admin);
  const teams = Array.isArray(currentUser && currentUser.teams)
    ? currentUser.teams
    : [];

  const fallbackTeam = currentTeamName ? teams.find(team => team && team.team_name === currentTeamName) : teams[0];
  const fallbackRegion =
    fallbackTeam && Array.isArray(fallbackTeam.region) && fallbackTeam.region[0]
      ? fallbackTeam.region[0].team_region_name
      : '';
  const activeTeamName = currentTeamName || (fallbackTeam && fallbackTeam.team_name) || '';
  const activeRegionName = currentRegionName || fallbackRegion || '';

  // 1. Quick views & actions
  if (activeTeamName && activeRegionName) {
    items.push({
      id: 'view-workspace',
      group: 'quick',
      groupLabel: translate('header.command.group.quick', '快捷跳转'),
      title: translate('menu.switcher.workspace', '工作空间'),
      subtitle: `${activeTeamName} / ${activeRegionName}`,
      path: `/team/${activeTeamName}/region/${activeRegionName}/index`,
      icon: 'appstore',
      keywords: ['workspace', 'team', '工作空间', '团队', '首页', 'overview']
    });
  }

  if (eid) {
    items.push({
      id: 'view-explore',
      group: 'quick',
      groupLabel: translate('header.command.group.quick', '快捷跳转'),
      title: translate('GlobalHeader.market', '应用市场'),
      subtitle: translate('header.command.desc.market', '浏览与安装开源应用模板'),
      path: activeTeamName
        ? `/explore/${eid}/index?teamName=${activeTeamName}`
        : `/explore/${eid}/index`,
      icon: 'shop',
      keywords: ['explore', 'market', 'appmarket', '应用市场', '商店', '模板']
    });
  }

  if (isAdmin && eid) {
    items.push({
      id: 'view-platform',
      group: 'quick',
      groupLabel: translate('header.command.group.quick', '快捷跳转'),
      title: translate('menu.switcher.platform', '平台管理'),
      subtitle: translate('header.command.desc.platform', '企业总览与全局运维控制台'),
      path: `/enterprise/${eid}/index`,
      icon: 'control',
      keywords: ['enterprise', 'platform', 'admin', '平台管理', '平台总览', '企业总览']
    });
  }

  items.push({
    id: 'view-account',
    group: 'quick',
    groupLabel: translate('header.command.group.quick', '快捷跳转'),
    title: translate('GlobalHeader.core', '个人中心'),
    subtitle: (currentUser && (currentUser.nick_name || currentUser.user_name)) || '',
    path: '/account/center/personal',
    icon: 'user',
    keywords: ['account', 'profile', 'user', '个人中心', '账号']
  });

  if (showAgent) {
    items.push({
      id: 'action-agent',
      group: 'quick',
      groupLabel: translate('header.command.group.quick', '快捷跳转'),
      title: translate('header.command.action.agent', '打开 AI 助手'),
      subtitle: translate('header.command.desc.agent', '唤起智能部署与诊断助手'),
      action: 'openAgent',
      icon: 'robot',
      keywords: ['ai', 'agent', 'copilot', 'assistant', '智能助手', 'ai助手']
    });
  }

  if (canCreate && currentTeamName && currentRegionName) {
    items.push({
      id: 'create-app',
      group: 'quick',
      groupLabel: translate('header.command.group.quick', '快捷跳转'),
      title: translate('versionUpdata_6_1.createApp', '创建应用'),
      path: `/team/${currentTeamName}/region/${currentRegionName}/create/wizard`,
      icon: 'plus',
      keywords: ['create', '创建应用']
    });
  }

  // 2. Applications in current team
  if (Array.isArray(groups) && groups.length > 0 && activeTeamName && activeRegionName) {
    groups.forEach(group => {
      if (!group || group.group_id == null) {
        return;
      }
      const groupName = group.group_name || `#${group.group_id}`;
      items.push({
        id: `app-${group.group_id}`,
        group: 'apps',
        groupLabel: translate('header.command.group.apps', '当前团队应用'),
        title: groupName,
        subtitle: `${activeTeamName} · ${activeRegionName}`,
        path: `/team/${activeTeamName}/region/${activeRegionName}/apps/${group.group_id}/overview`,
        icon: 'deployment-unit',
        keywords: [groupName, String(group.group_id), 'app', 'application', '应用']
      });
    });
  }

  // 3. Teams & regions
  teams.forEach(team => {
    if (!team || !team.team_name) {
      return;
    }
    const regions = Array.isArray(team.region) ? team.region : [];
    const teamLabel = team.team_alias || team.team_name;
    regions.forEach(region => {
      if (!region || !region.team_region_name) {
        return;
      }
      const regionLabel = region.team_region_alias || region.team_region_name;
      items.push({
        id: `team-${team.team_name}-${region.team_region_name}`,
        group: 'teams',
        groupLabel: translate('header.command.group.teams', '团队与集群'),
        title: teamLabel,
        subtitle: regionLabel,
        path: `/team/${team.team_name}/region/${region.team_region_name}/index`,
        icon: 'team',
        keywords: [
          teamLabel,
          team.team_name,
          regionLabel,
          region.team_region_name,
          'team',
          'cluster',
          'region',
          '团队',
          '集群'
        ]
      });
    });
  });

  // 4. Team & Platform management pages
  if (activeTeamName && activeRegionName) {
    items.push({
      id: 'team-setting',
      group: 'pages',
      groupLabel: translate('header.command.group.pages', '常用页面'),
      title: translate('menu.team.setting', '团队设置'),
      subtitle: activeTeamName,
      path: `/team/${activeTeamName}/region/${activeRegionName}/team`,
      icon: 'setting',
      keywords: ['team setting', 'member', 'role', '团队设置', '成员', '权限']
    });
  }

  if (isAdmin && eid) {
    const platformPages = [
      {
        id: 'ent-clusters',
        title: translate('menu.enterprise.cluster', '集群管理'),
        path: `/enterprise/${eid}/clusters`,
        icon: 'cluster',
        keywords: ['clusters', 'node', '集群管理', '节点']
      },
      {
        id: 'ent-teams',
        title: translate('menu.enterprise.team', '团队管理'),
        path: `/enterprise/${eid}/teams`,
        icon: 'team',
        keywords: ['teams', '团队管理']
      },
      {
        id: 'ent-users',
        title: translate('menu.enterprise.user', '用户管理'),
        path: `/enterprise/${eid}/users`,
        icon: 'user',
        keywords: ['users', '用户管理']
      },
      {
        id: 'ent-shared',
        title: translate('menu.enterprise.share', '应用模版'),
        path: `/enterprise/${eid}/shared/local`,
        icon: 'appstore',
        keywords: ['shared', 'library', 'template', '应用模版', '组件库']
      },
      {
        id: 'ent-extension',
        title: translate('menu.enterprise.extension', '扩展中心'),
        path: `/enterprise/${eid}/extension`,
        icon: 'api',
        keywords: ['extension', 'plugin', '扩展', '插件']
      },
      {
        id: 'ent-setting',
        title: translate('menu.enterprise.setting', '平台设置'),
        path: `/enterprise/${eid}/setting`,
        icon: 'setting',
        keywords: ['setting', 'oauth', 'upgrade', '平台设置', '配置']
      }
    ];

    platformPages.forEach(page => {
      items.push({
        ...page,
        group: 'pages',
        groupLabel: translate('header.command.group.pages', '常用页面'),
        subtitle: translate('menu.switcher.platform', '平台管理')
      });
    });
  }

  return items.map(item => ({ ...item, searchText: searchText(item) }));
}

function searchText(item) {
  const fields = [item.title, item.subtitle, item.groupLabel, ...(item.keywords || [])].filter(Boolean);
  const initials = [...new Set(fields)].filter(field => /[\u3400-\u9fff]/.test(field))
    .map(field => pinyin(field, { pattern: 'first', type: 'array', toneType: 'none' }).join(''));
  return normalizeText(fields.concat(initials).join(' '));
}

function filterCommandItems(items, query) {
  const tokens = normalizeText(query).split(/\s+/).filter(Boolean);
  return (items || []).filter(item => tokens.every(token => (item.searchText || searchText(item)).includes(token)));
}

function nextIndex(index, key, count) {
  if (!count) return 0;
  const current = Math.min(Math.max(index, 0), count - 1);
  return (current + (key === 'ArrowUp' ? -1 : 1) + count) % count;
}

function isPaletteShortcut(event) {
  return !event.defaultPrevented && !event.isComposing && !event.repeat &&
    !event.altKey && !event.shiftKey && (event.metaKey || event.ctrlKey) &&
    normalizeText(event.key) === 'k' &&
    !(event.target && event.target.closest && event.target.closest('.CodeMirror, .xterm'));
}

function groupCommandItems(items) {
  const groups = [];
  const groupMap = new Map();

  (Array.isArray(items) ? items : []).forEach(item => {
    const key = item.group || 'other';
    if (!groupMap.has(key)) {
      const entry = {
        key,
        label: item.groupLabel || '',
        items: []
      };
      groupMap.set(key, entry);
      groups.push(entry);
    }
    groupMap.get(key).items.push(item);
  });

  return groups;
}

module.exports = {
  buildCommandItems,
  filterCommandItems,
  groupCommandItems,
  nextIndex,
  isPaletteShortcut
};
