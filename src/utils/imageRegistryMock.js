const STORAGE_KEY = 'rbd_v7_image_registry_mock_v1';

export const BUILTIN_IMAGE_REGISTRY = {
  secret_id: 'builtin',
  name: '平台内置镜像仓库',
  domain: 'registry.rainbond.local:30500',
  hub_type: 'Docker',
  status: 'ready',
  description: '默认用于源码构建、离线镜像导入与本地应用发布，开箱即用。'
};

const INITIAL_GLOBAL_REGISTRIES = [
  {
    secret_id: 'platform-harbor',
    domain: 'https://harbor.demo.rainbond.com',
    hub_type: 'Harbor',
    username: 'robot$platform',
    password: 'mock-password-1',
    access_key: '',
    access_secret: '',
    namespace: 'rainbond',
    scope: 'global',
    team_name: '',
    created_at: '2026-12-08 10:20'
  },
  {
    secret_id: 'aliyun-acr',
    domain: 'https://registry.cn-hangzhou.aliyuncs.com',
    hub_type: 'AliyunACR',
    username: 'acr-puller',
    password: 'mock-password-2',
    access_key: 'LTAI5tDemoKey',
    access_secret: 'mock-access-secret',
    namespace: 'goodrain',
    scope: 'global',
    team_name: '',
    created_at: '2026-12-10 15:40'
  }
];

function buildInitialTeamRegistry(teamName) {
  return {
    secret_id: 'team-harbor',
    domain: 'https://harbor.team.local',
    hub_type: 'Harbor',
    username: `robot$${teamName || 'team'}`,
    password: 'mock-team-password',
    access_key: '',
    access_secret: '',
    namespace: teamName || 'default',
    scope: 'team',
    team_name: teamName,
    created_at: '2026-12-12 09:15'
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
    defaultPush: {
      mode: 'builtin', // 'builtin' | 'custom'
      registryId: '',
      namespace: ''
    },
    registries: INITIAL_GLOBAL_REGISTRIES.map(item => ({ ...item })),
    seededTeams: {}
  };
}

function cloneState(state) {
  return {
    version: state.version || 1,
    defaultPush: {
      mode: state.defaultPush && state.defaultPush.mode === 'custom' ? 'custom' : 'builtin',
      registryId: (state.defaultPush && state.defaultPush.registryId) || '',
      namespace: (state.defaultPush && state.defaultPush.namespace) || ''
    },
    registries: Array.isArray(state.registries)
      ? state.registries.map(item => ({ ...item }))
      : [],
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
        if (parsed && Array.isArray(parsed.registries)) {
          memoryState = cloneState(parsed);
          return cloneState(memoryState);
        }
      }
    } catch (e) {
      // Ignore corrupt local mock data and fall back to default seed.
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
      // Ignore storage quota errors in mock mode.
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
  if (!normalizedTeam) {
    return state;
  }
  if (state.seededTeams[normalizedTeam]) {
    return state;
  }
  const next = cloneState(state);
  next.seededTeams[normalizedTeam] = true;
  const hasTeamItems = next.registries.some(
    item => item.scope === 'team' && item.team_name === normalizedTeam
  );
  if (!hasTeamItems) {
    next.registries.push(buildInitialTeamRegistry(normalizedTeam));
  }
  persistState(next);
  return next;
}

function formatNow() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function subscribeImageRegistryMock(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetImageRegistryMock() {
  const next = createDefaultState();
  persistState(next);
  return next;
}

export function listGlobalRegistries() {
  const state = readState();
  return state.registries
    .filter(item => item.scope === 'global')
    .map(item => ({
      ...item,
      is_default_push:
        state.defaultPush.mode === 'custom' &&
        state.defaultPush.registryId === item.secret_id
    }));
}

export function listTeamRegistries(teamName) {
  const normalizedTeam = String(teamName || '').trim();
  if (!normalizedTeam) {
    return [];
  }
  const state = ensureTeamSeeded(readState(), normalizedTeam);
  return state.registries
    .filter(item => item.scope === 'team' && item.team_name === normalizedTeam)
    .map(item => ({ ...item, is_default_push: false }));
}

export function listAvailableRegistries(teamName) {
  const normalizedTeam = String(teamName || '').trim();
  const state = normalizedTeam
    ? ensureTeamSeeded(readState(), normalizedTeam)
    : readState();
  const teamItems = normalizedTeam
    ? state.registries
        .filter(item => item.scope === 'team' && item.team_name === normalizedTeam)
        .map(item => ({ ...item, is_default_push: false }))
    : [];
  const globalItems = state.registries
    .filter(item => item.scope === 'global')
    .map(item => ({
      ...item,
      is_default_push:
        state.defaultPush.mode === 'custom' &&
        state.defaultPush.registryId === item.secret_id
    }));
  return [...teamItems, ...globalItems];
}

export function getDefaultPushRegistry() {
  const state = readState();
  if (state.defaultPush.mode === 'custom' && state.defaultPush.registryId) {
    const matched = state.registries.find(
      item => item.scope === 'global' && item.secret_id === state.defaultPush.registryId
    );
    if (matched) {
      return {
        mode: 'custom',
        registryId: matched.secret_id,
        namespace: state.defaultPush.namespace || matched.namespace || '',
        registry: { ...matched }
      };
    }
  }
  return {
    mode: 'builtin',
    registryId: BUILTIN_IMAGE_REGISTRY.secret_id,
    namespace: '',
    registry: { ...BUILTIN_IMAGE_REGISTRY }
  };
}

export function setDefaultPushRegistryBuiltin() {
  const state = readState();
  state.defaultPush = {
    mode: 'builtin',
    registryId: '',
    namespace: ''
  };
  persistState(state);
  return getDefaultPushRegistry();
}

export function setDefaultPushRegistryCustom(registryId, namespace = '') {
  const state = readState();
  const matched = state.registries.find(
    item => item.scope === 'global' && item.secret_id === registryId
  );
  if (!matched) {
    throw new Error('所选全局镜像仓库不存在');
  }
  const cleanNamespace = String(namespace || '').trim().replace(/^\/+|\/+$/g, '');
  state.defaultPush = {
    mode: 'custom',
    registryId: matched.secret_id,
    namespace: cleanNamespace || matched.namespace || ''
  };
  if (cleanNamespace) {
    matched.namespace = cleanNamespace;
  }
  persistState(state);
  return getDefaultPushRegistry();
}

export function addRegistry(input = {}) {
  const scope = input.scope === 'global' ? 'global' : 'team';
  const teamName = scope === 'team' ? String(input.team_name || '').trim() : '';
  const secretId = String(input.secret_id || '').trim();
  const domain = String(input.domain || '').trim().replace(/\/+$/, '');

  if (!secretId) {
    throw new Error('请输入仓库名称');
  }
  if (!domain) {
    throw new Error('请输入仓库地址');
  }
  if (scope === 'team' && !teamName) {
    throw new Error('缺少当前团队标识');
  }

  let state = readState();
  if (scope === 'team') {
    state = ensureTeamSeeded(state, teamName);
  }

  const duplicate = state.registries.some(item => {
    if (item.secret_id !== secretId) {
      return false;
    }
    if (scope === 'global') {
      return item.scope === 'global';
    }
    return item.scope === 'global' || (item.scope === 'team' && item.team_name === teamName);
  });

  if (duplicate) {
    const err = new Error('镜像仓库已存在');
    err.code = 'DUPLICATE_SECRET_ID';
    throw err;
  }

  const record = {
    secret_id: secretId,
    domain,
    hub_type: input.hub_type || 'Docker',
    username: String(input.username || '').trim(),
    password: input.password || '******',
    access_key: input.access_key || '',
    access_secret: input.access_secret || '',
    namespace: String(input.namespace || '').trim().replace(/^\/+|\/+$/g, ''),
    scope,
    team_name: teamName,
    created_at: formatNow()
  };

  state.registries.unshift(record);
  persistState(state);
  return { ...record };
}

export function updateRegistry(secretId, scope, teamName, updates = {}) {
  const normalizedScope = scope === 'global' ? 'global' : 'team';
  const normalizedTeam = normalizedScope === 'team' ? String(teamName || '').trim() : '';
  const state = readState();
  const index = state.registries.findIndex(
    item =>
      item.secret_id === secretId &&
      item.scope === normalizedScope &&
      (normalizedScope === 'global' || item.team_name === normalizedTeam)
  );
  if (index === -1) {
    throw new Error('镜像仓库不存在');
  }
  const current = state.registries[index];
  const next = {
    ...current,
    hub_type: updates.hub_type || current.hub_type,
    domain: updates.domain ? String(updates.domain).trim().replace(/\/+$/, '') : current.domain,
    username: updates.username !== undefined ? String(updates.username).trim() : current.username,
    password: updates.password ? updates.password : current.password,
    access_key: updates.access_key !== undefined ? updates.access_key : current.access_key,
    access_secret: updates.access_secret ? updates.access_secret : current.access_secret,
    namespace:
      updates.namespace !== undefined
        ? String(updates.namespace).trim().replace(/^\/+|\/+$/g, '')
        : current.namespace
  };
  state.registries[index] = next;
  if (
    normalizedScope === 'global' &&
    state.defaultPush.mode === 'custom' &&
    state.defaultPush.registryId === secretId &&
    updates.namespace !== undefined
  ) {
    state.defaultPush.namespace = next.namespace;
  }
  persistState(state);
  return { ...next };
}

export function deleteRegistry(secretId, scope, teamName) {
  const normalizedScope = scope === 'global' ? 'global' : 'team';
  const normalizedTeam = normalizedScope === 'team' ? String(teamName || '').trim() : '';
  const state = readState();
  const nextRegistries = state.registries.filter(
    item =>
      !(
        item.secret_id === secretId &&
        item.scope === normalizedScope &&
        (normalizedScope === 'global' || item.team_name === normalizedTeam)
      )
  );
  if (nextRegistries.length === state.registries.length) {
    return false;
  }
  state.registries = nextRegistries;
  if (
    normalizedScope === 'global' &&
    state.defaultPush.mode === 'custom' &&
    state.defaultPush.registryId === secretId
  ) {
    state.defaultPush = {
      mode: 'builtin',
      registryId: '',
      namespace: ''
    };
  }
  persistState(state);
  return true;
}

export function findRegistryBySecretId(secretId, teamName) {
  const list = listAvailableRegistries(teamName);
  return list.find(item => item.secret_id === secretId) || null;
}

const MOCK_CATALOG_BY_TYPE = {
  Harbor: {
    namespaces: ['library', 'platform', 'apps'],
    images: {
      library: [
        { name: 'nginx-gateway', description: '边缘网关基础镜像（内置健康检查）', pull_count: 182, created_at: '2026-12-12T10:20:00Z' },
        { name: 'rainbond-demo-api', description: '示例后端 API 服务镜像', pull_count: 96, created_at: '2026-12-11T06:05:00Z' },
        { name: 'redis-cache', description: 'Redis 7 缓存组件标准镜像', pull_count: 64, created_at: '2026-12-09T01:30:00Z' }
      ],
      platform: [
        { name: 'console-web', description: '前端控制台构建产物镜像', pull_count: 42, created_at: '2026-12-12T03:00:00Z' },
        { name: 'auth-service', description: '统一身份认证服务', pull_count: 35, created_at: '2026-12-10T08:40:00Z' }
      ],
      apps: [
        { name: 'order-service', description: '核心订单业务服务', pull_count: 78, created_at: '2026-12-13T01:10:00Z' },
        { name: 'billing-worker', description: '异步结算任务 Worker', pull_count: 29, created_at: '2026-12-12T12:15:00Z' }
      ]
    }
  },
  AliyunACR: {
    namespaces: ['goodrain', 'prod-services'],
    images: {
      goodrain: [
        { name: 'java-spring-demo', description: 'Spring Boot 示例服务镜像', pull_count: 120, created_at: '2026-12-12T02:15:00Z' },
        { name: 'node-frontend', description: 'Node.js Web 前端镜像', pull_count: 85, created_at: '2026-12-11T13:00:00Z' }
      ],
      'prod-services': [
        { name: 'payment-api', description: '支付网关生产镜像', pull_count: 54, created_at: '2026-12-13T00:50:00Z' }
      ]
    }
  },
  default: {
    namespaces: ['library', 'default'],
    images: {
      library: [
        { name: 'web-portal', description: '业务门户容器镜像', pull_count: 58, created_at: '2026-12-12T04:00:00Z' },
        { name: 'backend-api', description: '后端业务 API 镜像', pull_count: 47, created_at: '2026-12-11T09:30:00Z' }
      ],
      default: [
        { name: 'worker-job', description: '定时与后台批处理镜像', pull_count: 23, created_at: '2026-12-10T06:25:00Z' }
      ]
    }
  }
};

export function listMockNamespaces(secretId, teamName) {
  const reg = findRegistryBySecretId(secretId, teamName);
  const catalog = (reg && MOCK_CATALOG_BY_TYPE[reg.hub_type]) || MOCK_CATALOG_BY_TYPE.default;
  const namespaces = [...catalog.namespaces];
  if (reg && reg.namespace && !namespaces.includes(reg.namespace)) {
    namespaces.unshift(reg.namespace);
  }
  return namespaces;
}

export function listMockImages(secretId, namespace, searchKey = '', teamName) {
  const reg = findRegistryBySecretId(secretId, teamName);
  const catalog = (reg && MOCK_CATALOG_BY_TYPE[reg.hub_type]) || MOCK_CATALOG_BY_TYPE.default;
  const fallbackNs = catalog.namespaces[0];
  const baseList = catalog.images[namespace] || catalog.images[fallbackNs] || [];
  const cleanHost = (reg && reg.domain ? reg.domain : 'registry.example.local')
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const keyword = String(searchKey || '').trim().toLowerCase();

  return baseList
    .filter(item => !keyword || item.name.toLowerCase().includes(keyword))
    .map(item => ({
      name: item.name,
      description: item.description,
      image_url: `${cleanHost}/${namespace}/${item.name}`,
      pull_count: item.pull_count,
      created_at: item.created_at
    }));
}

export function listMockTags(secretId, namespace, imageName, searchKey = '') {
  const shortName = String(imageName || 'app').split('/').pop();
  const tags = [
    { name: 'latest', size: 158 * 1024 * 1024, os: 'linux', architecture: 'amd64', status: 'active', updated_at: '2026-12-13T01:30:00Z' },
    { name: 'v1.4.2', size: 154 * 1024 * 1024, os: 'linux', architecture: 'amd64', status: 'active', updated_at: '2026-12-11T08:45:00Z' },
    { name: 'v1.4.1', size: 149 * 1024 * 1024, os: 'linux', architecture: 'arm64', status: 'active', updated_at: '2026-12-08T03:20:00Z' },
    { name: `${shortName}-rc1`, size: 162 * 1024 * 1024, os: 'linux', architecture: 'amd64', status: 'active', updated_at: '2026-12-05T11:10:00Z' }
  ];
  const keyword = String(searchKey || '').trim().toLowerCase();
  return tags.filter(item => !keyword || item.name.toLowerCase().includes(keyword));
}

export function resolveMockImageRef(secretId, namespace, imageName, tag, teamName) {
  const reg = findRegistryBySecretId(secretId, teamName);
  const cleanHost = (reg && reg.domain ? reg.domain : 'registry.example.local')
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const cleanName = String(imageName || '').replace(/^\/+/, '');
  const fullPath = cleanName.includes('/') ? cleanName : `${namespace}/${cleanName}`;
  return `${cleanHost}/${fullPath}:${tag || 'latest'}`;
}
