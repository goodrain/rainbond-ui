const test = require('node:test');
const assert = require('node:assert/strict');
const { createAgentAppLoader } = require('./agentAppLoader');
const { selectAgentPlugin, isEnabledAgentPlugin, safeAgentReturnPath, buildAgentPagePath, publicAgentUser } = require('./agentPagePolicy');

test('uses installed real architecture name, excludes market-only entries and recognizes disabled plugins', () => {
  const active = { name: 'rainbond-agent-ARM64', enable_status: 'true' };
  assert.equal(selectAgentPlugin([{ name: 'rainbond-agent', installed: false }, active]), active);
  assert.equal(selectAgentPlugin([{ name: 'rainbond-agent', installed: false }]), null);
  assert.equal(isEnabledAgentPlugin({ enable_status: 'false' }), false);
  assert.equal(isEnabledAgentPlugin({}), false);
  assert.equal(selectAgentPlugin([{ name: 'rainbond-copilot', enable_status: true }]), null);
  assert.equal(selectAgentPlugin([{ name: 'rainbond-copilot-ARM64', enable_status: true }]), null);
});

test('bridge strips user secrets and return navigation cannot leave the application', () => {
  const user = publicAgentUser({ user_id: 7, nick_name: 'Demo', token: 'secret', password: 'secret', enterprise_id: 'e' });
  assert.equal(user.token, undefined);
  assert.equal(user.password, undefined);
  for (const target of ['https://example.com', '//example.com', '/\\example.com', '/agent/rainbond', '/team/team-a/region/cluster-a/agent', '/team/../user']) {
    assert.equal(safeAgentReturnPath(target), '/redirect');
  }
  const path = buildAgentPagePath({ regionName: 'cluster-a', teamName: 'team-a', returnTo: '/team/team-a/region/cluster-a/index?token=secret' });
  assert.match(path, /^\/team\/team-a\/region\/cluster-a\/agent\?/);
  assert.ok(!path.includes('teamName='));
  assert.ok(!path.includes('secret'));
  assert.ok(!path.includes('token'));

  const componentPath = buildAgentPagePath({
    regionName: 'cluster-a',
    teamName: 'team-a',
    appId: '42',
    componentId: 'svc-1',
    componentName: '订单服务',
    returnTo: '/team/team-a/region/cluster-a/apps/42/overview'
  });
  assert.equal(componentPath.split('?')[0], '/team/team-a/region/cluster-a/agent');
  const componentQuery = new URLSearchParams(componentPath.split('?')[1]);
  assert.equal(componentQuery.get('teamName'), null);
  assert.equal(componentQuery.get('appId'), '42');
  assert.equal(componentQuery.get('componentId'), 'svc-1');
  assert.equal(componentQuery.get('componentName'), '订单服务');
  assert.equal(componentQuery.get('returnTo'), '/team/team-a/region/cluster-a/apps/42/overview');

  const clusterOnlyPath = buildAgentPagePath({
    regionName: 'cluster-a',
    teamName: '',
    appId: undefined,
    componentId: '',
    componentName: undefined,
    returnTo: ''
  });
  assert.equal(clusterOnlyPath, '/agent/cluster-a');
});

test('explicit AMD format, protocol contract and forced retry support SystemJS 0.20 and same-name upgrades', async () => {
  const configured = [];
  const deleted = [];
  const imported = [];
  let response = { plugin: { init() { throw new Error('Legacy init must not run'); } } };
  const system = {
    resolve: async path => `https://console.example${path}`,
    config: value => configured.push(value),
    registry: { delete: id => deleted.push(id) },
    import: async id => { imported.push(id); return response; },
  };
  const load = createAgentAppLoader(system);
  await assert.rejects(load({ name: 'rainbond-copilot' }, 'r'), { code: 'AGENT_PLUGIN_NOT_SUPPORTED' });
  await assert.rejects(load({ name: 'rainbond-agent-ARM64' }, 'cluster-a'), { code: 'AGENT_APP_UPGRADE_REQUIRED' });
  assert.equal(configured[0].meta[imported[0]].format, 'amd');
  assert.equal(deleted[0], imported[0]);
  const app = { protocolVersion: 1, mount() {} };
  response = { agentApp: app };
  assert.equal(await load({ name: 'rainbond-agent-ARM64' }, 'cluster-a', { reload: 42 }), app);
  assert.match(imported[1], /rainbond-agent-ARM64\?/);
  assert.match(imported[1], /reload=42/);
  assert.notEqual(imported[0], imported[1]);
  response = { agentApp: { ...app, pages: ['other'] } };
  await assert.rejects(load({ name: 'rainbond-agent' }, 'r', { page: 'root' }), { code: 'AGENT_APP_UPGRADE_REQUIRED' });
});

test('transport errors evict a failed module and remain errors', async () => {
  let removed;
  const failure = new Error('upstream unavailable');
  const load = createAgentAppLoader({
    resolve: async path => path, config() {}, registry: { delete: id => { removed = id; } },
    import: async () => { throw failure; },
  });
  await assert.rejects(load({ name: 'rainbond-agent' }, 'r'), error => error === failure);
  assert.match(removed, /static\/plugins\/rainbond-agent/);
});
