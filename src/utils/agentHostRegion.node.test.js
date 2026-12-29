const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const parser = require('@babel/parser');
const agentHostRegion = require('./agentHostRegion');
const pluginInitialization = require('./pluginInitialization');

const {
  getCachedAgentHostRegion,
  setCachedAgentHostRegion,
  clearCachedAgentHostRegion,
  pickAgentHostRegion,
  resolveAgentPluginHostRegion,
  resolveCopilotApiRegion,
  _resetAgentHostRegionCacheForTest
} = agentHostRegion;

function makeMockSessionStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    }
  };
}

test('agent host region cache isolates enterprises and persists via sessionStorage', () => {
  const originalWindow = global.window;
  const sessionStorage = makeMockSessionStorage();
  global.window = { sessionStorage };
  _resetAgentHostRegionCacheForTest();

  try {
    assert.equal(getCachedAgentHostRegion('ent-a'), '');
    setCachedAgentHostRegion('ent-a', 'rainbond');
    setCachedAgentHostRegion('ent-b', 'arm-cluster');

    assert.equal(getCachedAgentHostRegion('ent-a'), 'rainbond');
    assert.equal(getCachedAgentHostRegion('ent-b'), 'arm-cluster');

    // Clear in-memory cache and confirm sessionStorage restores it per enterprise.
    _resetAgentHostRegionCacheForTest();
    assert.equal(getCachedAgentHostRegion('ent-a'), 'rainbond');
    assert.equal(getCachedAgentHostRegion('ent-b'), 'arm-cluster');

    clearCachedAgentHostRegion('ent-a');
    assert.equal(getCachedAgentHostRegion('ent-a'), '');
    assert.equal(getCachedAgentHostRegion('ent-b'), 'arm-cluster');
  } finally {
    _resetAgentHostRegionCacheForTest();
    global.window = originalWindow;
  }
});

test('pickAgentHostRegion prefers currentRegion when present, else first discovered host', () => {
  assert.equal(pickAgentHostRegion(['rainbond', 'x86-cluster'], 'x86-cluster'), 'x86-cluster');
  assert.equal(pickAgentHostRegion(['rainbond', 'arm-2'], 'x86-cluster'), 'rainbond');
  assert.equal(pickAgentHostRegion(['', '  ', 'rainbond'], ''), 'rainbond');
  assert.equal(pickAgentHostRegion([], 'x86-cluster'), '');
});

test('resolveAgentPluginHostRegion prefers cached host region over current x86 region', () => {
  _resetAgentHostRegionCacheForTest();
  setCachedAgentHostRegion('ent-a', 'rainbond');

  assert.equal(
    resolveAgentPluginHostRegion({
      enterpriseId: 'ent-a',
      currentRegion: 'x86-cluster',
      fallbackRegion: 'x86-cluster'
    }),
    'rainbond'
  );
  assert.equal(
    resolveAgentPluginHostRegion({
      enterpriseId: 'ent-other',
      currentRegion: 'x86-cluster',
      fallbackRegion: 'fallback-region'
    }),
    'x86-cluster'
  );
  assert.equal(
    resolveAgentPluginHostRegion({
      enterpriseId: 'ent-other',
      currentRegion: '',
      fallbackRegion: ''
    }),
    'rainbond'
  );

  _resetAgentHostRegionCacheForTest();
});

test('resolveCopilotApiRegion keeps current team region and falls back to cached host in enterprise view', () => {
  _resetAgentHostRegionCacheForTest();
  setCachedAgentHostRegion('ent-a', 'rainbond');

  // Team view on x86 keeps x86 in URL so console receives active region context and proxies to host
  assert.equal(
    resolveCopilotApiRegion({
      enterpriseId: 'ent-a',
      currentRegion: 'x86-cluster',
      cookieRegion: 'x86-cluster'
    }),
    'x86-cluster'
  );

  // Enterprise view (no currentRegion) prefers cached host region over stale or empty cookie
  assert.equal(
    resolveCopilotApiRegion({
      enterpriseId: 'ent-a',
      currentRegion: '',
      cookieRegion: 'x86-cluster'
    }),
    'rainbond'
  );
  assert.equal(
    resolveCopilotApiRegion({
      enterpriseId: 'ent-a',
      currentRegion: '',
      cookieRegion: ''
    }),
    'rainbond'
  );

  // Without cache, falls back to cookieRegion
  assert.equal(
    resolveCopilotApiRegion({
      enterpriseId: 'ent-other',
      currentRegion: '',
      cookieRegion: 'legacy-region'
    }),
    'legacy-region'
  );

  _resetAgentHostRegionCacheForTest();
});

test('GlobalHeader team view preserves installed status via enterprise host cache and probes once when uncached', () => {
  _resetAgentHostRegionCacheForTest();
  const source = fs.readFileSync(
    path.resolve(__dirname, '../components/GlobalHeader/index.js'),
    'utf8'
  );
  const ast = parser.parse(source, { sourceType: 'module', plugins: ['decorators-legacy', 'jsx'] });
  const node = ast.program.body
    .map(item => item.declaration || item)
    .find(item => item.type === 'ClassDeclaration' && item.id.name === 'GlobalHeader');
  assert.ok(node);

  const methodNames = [
    'constructor',
    'getEnterpriseId',
    'getAgentPluginFetchKey',
    'getFallbackPluginRegionName',
    'isInstalledPlugin',
    'recordAgentHostRegion',
    'syncPluginStatusFromList',
    'fetchAgentPluginStatus',
    'getAgentPluginPath'
  ];
  const methods = node.body.body
    .filter(item => item.key && methodNames.includes(item.key.name))
    .map(item => source.slice(item.start, item.end))
    .join('\n');

  class PureComponent {
    constructor(props) { this.props = props; }
    setState(update, cb) {
      const next = typeof update === 'function' ? update(this.state, this.props) : update;
      if (next) this.state = { ...this.state, ...next };
      if (cb) cb();
    }
  }

  let currentRegion = 'x86-cluster';
  const dispatched = [];
  const scheduledUpdates = [];
  const Header = new Function(
    'PureComponent',
    'React',
    'cookie',
    'globalUtil',
    'isPluginBaseId',
    'shouldFetchUserBalanceForPlugins',
    'cacheCopilotPluginNameFromList',
    'isSuccessfulPluginResponse',
    'getCachedAgentHostRegion',
    'setCachedAgentHostRegion',
    'clearCachedAgentHostRegion',
    'pickAgentHostRegion',
    'resolveAgentPluginHostRegion',
    `return class extends PureComponent { ${methods} };`
  )(
    PureComponent,
    { createRef: () => ({ current: null }) },
    { get: () => 'zh-CN' },
    {
      getCurrTeamName: () => 'team-a',
      getCurrRegionName: () => currentRegion,
      getCurrEnterpriseId: () => 'ent-multi'
    },
    (plugin, baseId) => plugin && (plugin.name === baseId || plugin.plugin_id === baseId),
    () => false,
    () => {},
    pluginInitialization.isSuccessfulPluginResponse,
    getCachedAgentHostRegion,
    setCachedAgentHostRegion,
    clearCachedAgentHostRegion,
    pickAgentHostRegion,
    resolveAgentPluginHostRegion
  );

  Header.prototype.checkIsTeamView = () => true;
  const header = new Header({
    eid: 'ent-multi',
    enterprise: { enterprise_id: 'ent-multi' },
    currentUser: { user_id: 'u1', enterprise_id: 'ent-multi', is_enterprise_admin: true },
    dispatch: action => dispatched.push(action)
  });
  header.loadAgentAccessState = () => {};
  header.fetchBalance = () => {};
  header.scheduleAgentUpdate = (eid, regions) => scheduledUpdates.push({ eid, regions });

  // Scenario 1: Fresh page load on x86-cluster (no rainbond-agent locally, cache empty)
  header.syncPluginStatusFromList([{ name: 'rainbond-enterprise-pipeline', installed: true }], true);
  // Must NOT falsely mark missing; triggers one enterprise-wide cluster probe
  assert.equal(header.state.agentPluginStatus, 'pending');
  const clusterReq = dispatched.find(a => a.type === 'region/fetchEnterpriseClusters');
  assert.ok(clusterReq, 'should probe enterprise clusters once in team view');

  // Cluster discovery returns ARM + x86; ARM has rainbond-agent, x86 does not
  clusterReq.callback({ list: [{ region_name: 'rainbond' }, { region_name: 'x86-cluster' }] });
  const pluginReqs = dispatched.filter(a => a.type === 'global/getPluginList');
  assert.equal(pluginReqs.length, 2);
  pluginReqs[0].callback({ list: [{ name: 'rainbond-agent', installed: true }] });
  pluginReqs[1].callback({ list: [] });

  assert.equal(header.state.agentPluginStatus, 'installed');
  assert.equal(getCachedAgentHostRegion('ent-multi'), 'rainbond');
  assert.equal(header.getAgentPluginPath(), '/enterprise/ent-multi/plugins/rainbond/rainbond-agent');

  // Scenario 2: Subsequent region list refresh on x86-cluster uses cached host without re-probing
  const reqCountBefore = dispatched.length;
  header.syncPluginStatusFromList([{ name: 'rainbond-enterprise-logs', installed: true }], true);
  assert.equal(header.state.agentPluginStatus, 'installed');
  const newClusterReqs = dispatched.slice(reqCountBefore).filter(a => a.type === 'region/fetchEnterpriseClusters');
  assert.equal(newClusterReqs.length, 0);
  assert.deepEqual(scheduledUpdates.at(-1), { eid: 'ent-multi', regions: ['rainbond'] });

  _resetAgentHostRegionCacheForTest();
});
