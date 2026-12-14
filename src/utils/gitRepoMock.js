const STORAGE_KEY = 'rbd_v7_git_repo_mock_v1';

export const GIT_PROVIDER_OPTIONS = [
  {
    value: 'github',
    label: 'GitHub',
    defaultUrl: 'https://github.com',
    urlPlaceholder: 'https://github.com',
    tokenPlaceholder: '例如：ghp_xxxxxxxxxxxxxxxxxxxx'
  },
  {
    value: 'gitlab',
    label: 'GitLab',
    defaultUrl: '',
    urlPlaceholder: 'https://gitlab.example.com',
    tokenPlaceholder: '例如：glpat-xxxxxxxxxxxxxxxxxxxx'
  },
  {
    value: 'gitee',
    label: 'Gitee',
    defaultUrl: 'https://gitee.com',
    urlPlaceholder: 'https://gitee.com',
    tokenPlaceholder: '请输入 Gitee 私人令牌（Access Token）'
  },
  {
    value: 'gitea',
    label: 'Gitea',
    defaultUrl: '',
    urlPlaceholder: 'https://gitea.example.com',
    tokenPlaceholder: '请输入 Gitea 访问令牌（Access Token）'
  }
];

export function getGitProviderLabel(type) {
  const normalized = String(type || '').toLowerCase();
  const matched = GIT_PROVIDER_OPTIONS.find(item => item.value === normalized);
  return matched ? matched.label : type || 'Git';
}

export function getGitProviderMeta(type) {
  const normalized = String(type || '').toLowerCase();
  return (
    GIT_PROVIDER_OPTIONS.find(item => item.value === normalized) ||
    GIT_PROVIDER_OPTIONS[0]
  );
}

const INITIAL_GLOBAL_GIT_REPOS = [
  {
    service_id: 'git-global-gitlab',
    name: 'company-gitlab',
    oauth_type: 'gitlab',
    home_url: 'https://gitlab.company.local',
    access_token: 'glpat-mock-platform',
    namespace: 'platform',
    scope: 'global',
    team_name: '',
    is_authenticated: true,
    is_expired: false,
    is_git: true,
    enable: true,
    created_at: '2026-12-09 14:20'
  },
  {
    service_id: 'git-global-github',
    name: 'github-org',
    oauth_type: 'github',
    home_url: 'https://github.com',
    access_token: 'ghp_mock_platform',
    namespace: 'goodrain',
    scope: 'global',
    team_name: '',
    is_authenticated: true,
    is_expired: false,
    is_git: true,
    enable: true,
    created_at: '2026-12-11 09:45'
  }
];

function buildInitialTeamGitRepo(teamName) {
  return {
    service_id: `git-team-${teamName || 'default'}-gitee`,
    name: 'team-gitee',
    oauth_type: 'gitee',
    home_url: 'https://gitee.com',
    access_token: 'gitee-mock-team-token',
    namespace: teamName || 'team-apps',
    scope: 'team',
    team_name: teamName,
    is_authenticated: true,
    is_expired: false,
    is_git: true,
    enable: true,
    created_at: '2026-12-12 16:30'
  };
}

let memoryState = null;
const listeners = new Set();

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch (e) {
    return null;
  }
  return null;
}

function createDefaultState() {
  return {
    version: 1,
    repos: INITIAL_GLOBAL_GIT_REPOS.map(item => ({ ...item })),
    seededTeams: {}
  };
}

function cloneState(state) {
  return {
    version: state.version || 1,
    repos: Array.isArray(state.repos) ? state.repos.map(item => ({ ...item })) : [],
    seededTeams: { ...(state.seededTeams || {}) }
  };
}

function readState() {
  if (memoryState) {
    return cloneState(memoryState);
  }
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.repos)) {
          memoryState = cloneState(parsed);
          return cloneState(memoryState);
        }
      }
    } catch (e) {
      // Ignore corrupt local mock data.
    }
  }
  memoryState = createDefaultState();
  persistState(memoryState);
  return cloneState(memoryState);
}

function persistState(nextState) {
  memoryState = cloneState(nextState);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(memoryState));
    } catch (e) {
      // Ignore storage quota errors.
    }
  }
  listeners.forEach(fn => {
    try {
      fn();
    } catch (e) {
      // Ignore subscriber errors.
    }
  });
}

function ensureTeamSeeded(state, teamName) {
  const normalizedTeam = String(teamName || '').trim();
  if (!normalizedTeam || state.seededTeams[normalizedTeam]) {
    return state;
  }
  const next = cloneState(state);
  next.seededTeams[normalizedTeam] = true;
  const hasTeamItems = next.repos.some(
    item => item.scope === 'team' && item.team_name === normalizedTeam
  );
  if (!hasTeamItems) {
    next.repos.push(buildInitialTeamGitRepo(normalizedTeam));
  }
  persistState(next);
  return next;
}

function formatNow() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function buildServiceId(scope, teamName, name) {
  const slug = String(name || 'git')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'git';
  const suffix = Math.random().toString(36).slice(2, 7);
  return scope === 'global'
    ? `git-global-${slug}-${suffix}`
    : `git-team-${teamName || 'default'}-${slug}-${suffix}`;
}

export function subscribeGitRepoMock(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetGitRepoMock() {
  const next = createDefaultState();
  persistState(next);
  return next;
}

export function listGlobalGitRepos() {
  const state = readState();
  return state.repos.filter(item => item.scope === 'global');
}

export function listTeamGitRepos(teamName) {
  const normalizedTeam = String(teamName || '').trim();
  if (!normalizedTeam) {
    return [];
  }
  const state = ensureTeamSeeded(readState(), normalizedTeam);
  return state.repos.filter(
    item => item.scope === 'team' && item.team_name === normalizedTeam
  );
}

export function listAvailableGitRepos(teamName) {
  const normalizedTeam = String(teamName || '').trim();
  const state = normalizedTeam
    ? ensureTeamSeeded(readState(), normalizedTeam)
    : readState();
  const teamItems = normalizedTeam
    ? state.repos.filter(
        item => item.scope === 'team' && item.team_name === normalizedTeam
      )
    : [];
  const globalItems = state.repos.filter(item => item.scope === 'global');
  return [...teamItems, ...globalItems];
}

export function findGitRepoById(serviceId, teamName) {
  const list = listAvailableGitRepos(teamName);
  return list.find(item => String(item.service_id) === String(serviceId)) || null;
}

export function addGitRepo(input = {}) {
  const scope = input.scope === 'global' ? 'global' : 'team';
  const teamName = scope === 'team' ? String(input.team_name || '').trim() : '';
  const name = String(input.name || '').trim();
  const provider = String(input.oauth_type || 'github').toLowerCase();
  const meta = getGitProviderMeta(provider);
  const homeUrl = String(input.home_url || meta.defaultUrl || '').trim().replace(/\/+$/, '');

  if (!name) {
    throw new Error('请输入连接名称');
  }
  if (!homeUrl) {
    throw new Error('请输入 Git 服务地址');
  }
  if (scope === 'team' && !teamName) {
    throw new Error('缺少当前团队标识');
  }

  let state = readState();
  if (scope === 'team') {
    state = ensureTeamSeeded(state, teamName);
  }

  const duplicate = state.repos.some(item => {
    if (item.name !== name) return false;
    if (scope === 'global') return item.scope === 'global';
    return item.scope === 'team' && item.team_name === teamName;
  });
  if (duplicate) {
    const err = new Error('Git 仓库连接名称已存在');
    err.code = 'DUPLICATE_GIT_NAME';
    throw err;
  }

  const record = {
    service_id: buildServiceId(scope, teamName, name),
    name,
    oauth_type: provider,
    home_url: homeUrl,
    access_token: String(input.access_token || '').trim() || 'mock-token',
    namespace: String(input.namespace || '').trim().replace(/^\/+|\/+$/g, ''),
    scope,
    team_name: teamName,
    is_authenticated: true,
    is_expired: false,
    is_git: true,
    enable: true,
    created_at: formatNow()
  };

  state.repos.unshift(record);
  persistState(state);
  return { ...record };
}

export function updateGitRepo(serviceId, scope, teamName, updates = {}) {
  const normalizedScope = scope === 'global' ? 'global' : 'team';
  const normalizedTeam = normalizedScope === 'team' ? String(teamName || '').trim() : '';
  const state = readState();
  const index = state.repos.findIndex(
    item =>
      String(item.service_id) === String(serviceId) &&
      item.scope === normalizedScope &&
      (normalizedScope === 'global' || item.team_name === normalizedTeam)
  );
  if (index === -1) {
    throw new Error('Git 仓库连接不存在');
  }
  const current = state.repos[index];
  const nextName = updates.name !== undefined ? String(updates.name).trim() : current.name;
  const duplicate = state.repos.some(
    (item, idx) =>
      idx !== index &&
      item.name === nextName &&
      item.scope === normalizedScope &&
      (normalizedScope === 'global' || item.team_name === normalizedTeam)
  );
  if (duplicate) {
    const err = new Error('Git 仓库连接名称已存在');
    err.code = 'DUPLICATE_GIT_NAME';
    throw err;
  }

  const next = {
    ...current,
    name: nextName,
    home_url: updates.home_url ? String(updates.home_url).trim().replace(/\/+$/, '') : current.home_url,
    access_token: updates.access_token ? String(updates.access_token).trim() : current.access_token,
    namespace:
      updates.namespace !== undefined
        ? String(updates.namespace).trim().replace(/^\/+|\/+$/g, '')
        : current.namespace
  };
  state.repos[index] = next;
  persistState(state);
  return { ...next };
}

export function deleteGitRepo(serviceId, scope, teamName) {
  const normalizedScope = scope === 'global' ? 'global' : 'team';
  const normalizedTeam = normalizedScope === 'team' ? String(teamName || '').trim() : '';
  const state = readState();
  const nextRepos = state.repos.filter(
    item =>
      !(
        String(item.service_id) === String(serviceId) &&
        item.scope === normalizedScope &&
        (normalizedScope === 'global' || item.team_name === normalizedTeam)
      )
  );
  if (nextRepos.length === state.repos.length) {
    return false;
  }
  state.repos = nextRepos;
  persistState(state);
  return true;
}

const MOCK_PROJECTS_BY_PROVIDER = {
  gitlab: [
    {
      name: 'order-center',
      desc: '核心订单微服务（Java Spring Boot + Maven）',
      branch: 'main'
    },
    {
      name: 'console-portal',
      desc: '前端控制台单页应用（React + Vite）',
      branch: 'develop'
    },
    {
      name: 'gateway-router',
      desc: '统一 API 网关与路由编排服务（Go）',
      branch: 'main'
    }
  ],
  github: [
    {
      name: 'rainbond-java-demo',
      desc: 'Rainbond 官方 Java Spring Boot 示例项目',
      branch: 'main'
    },
    {
      name: 'rainbond-node-demo',
      desc: 'Node.js Web 服务快速部署模板',
      branch: 'main'
    },
    {
      name: 'python-fastapi-starter',
      desc: 'Python FastAPI + Dockerfile 示例仓库',
      branch: 'main'
    }
  ],
  gitee: [
    {
      name: 'mall-backend',
      desc: '团队电商后端接口服务（Go + GORM）',
      branch: 'master'
    },
    {
      name: 'mall-admin-web',
      desc: '团队运营后台管理前端',
      branch: 'develop'
    }
  ],
  gitea: [
    {
      name: 'internal-worker',
      desc: '内部异步任务处理服务',
      branch: 'main'
    },
    {
      name: 'docs-site',
      desc: '团队文档站点（Static Site）',
      branch: 'main'
    }
  ]
};

export function listMockGitProjects(serviceId, search = '', teamName) {
  const repo = findGitRepoById(serviceId, teamName);
  const provider = (repo && repo.oauth_type) || 'github';
  const baseUrl = ((repo && repo.home_url) || 'https://github.com').replace(/\/+$/, '');
  const owner = (repo && repo.namespace) || (repo && repo.name) || 'demo';
  const templates = MOCK_PROJECTS_BY_PROVIDER[provider] || MOCK_PROJECTS_BY_PROVIDER.github;
  const keyword = String(search || '').trim().toLowerCase();

  return templates
    .filter(
      item =>
        !keyword ||
        item.name.toLowerCase().includes(keyword) ||
        item.desc.toLowerCase().includes(keyword)
    )
    .map((item, idx) => {
      const fullName = `${owner}/${item.name}`;
      return {
        project_id: `${serviceId}-${idx + 1}`,
        project_name: item.name,
        project_full_name: fullName,
        project_url: `${baseUrl}/${fullName}.git`,
        project_description: item.desc,
        project_default_branch: item.branch
      };
    });
}

export function listMockGitRefs(tabType = 'branches') {
  if (tabType === 'tags') {
    return ['v1.3.0', 'v1.2.4', 'v1.2.0', 'v1.1.0'];
  }
  return ['main', 'develop', 'release/v1.3', 'feat/desktop-v7'];
}
