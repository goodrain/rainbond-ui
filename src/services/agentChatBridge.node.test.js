const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('./agentChatBridge'), 'utf8')
  .replace(/^import .+;\r?\n/gm, '').replace(/export /g, '');
function make(overrides = {}) {
  const calls = [];
  let active = true;
  let user = { user_id: 7, enterprise_id: 'e' };
  const context = {
    fetch: async () => {}, URLSearchParams, AbortController, JSON, encodeURIComponent,
    cookie: { get: () => 'token' },
    fetchMyTeams: async () => ({ list: [] }),
    getTeamAppList: async value => { calls.push(value); return { list: [], bean: { total: 0 } }; },
    addGroup: async () => ({ bean: {} }), getGroupDetail: async () => ({ bean: {} }),
    subscribeToRunEvents: async () => {}, ...overrides,
  };
  const create = vm.runInNewContext(`${source}\ncreateAgentChatBridge`, context);
  const bridge = create({ regionName: 'region-a', pluginName: 'rainbond-agent-AMD64', readUser: () => user,
    isActive: () => active,
    fetchImpl: async (url, options) => { calls.push({ url, options }); return { ok: true, status: 200, json: async () => ({ data: [] }) }; },
  });
  return { bridge, calls, dispose() { active = false; }, changeUser() { user = { user_id: 8, enterprise_id: 'e' }; } };
}
test('Agent requests bind the installed name and explicit resource scope', async () => {
  const { bridge, calls } = make();
  await bridge.listSessions({ scope: { team_name: 'selected-team', region_name: 'region-a', app_id: '12' } });
  assert.match(calls[0].url, /regions\/region-a\/backend\/plugins\/rainbond-agent-AMD64\/api\/v1\/copilot\/sessions/);
  assert.equal(calls[0].options.headers.X_TEAM_NAME, 'selected-team');
  assert.equal(calls[0].options.headers.X_REGION_NAME, 'region-a');
  assert.equal(calls[0].options.credentials, 'include');
});
test('application search carries its scope into the existing host service', async () => {
  const { bridge, calls } = make();
  await bridge.listApplications({ team: { team_id: 't', team_name: 'chosen' }, query: 'orders' });
  assert.equal(calls[0].agent_scope.teamName, 'chosen');
  assert.equal(calls[0].agent_scope.regionName, 'region-a');
  assert.equal(calls[0].query, 'orders');
});
test('disposed, changed-user or mismatched-region capabilities cannot issue requests', async () => {
  const first = make();
  first.dispose();
  await assert.rejects(first.bridge.getCapabilities());
  assert.equal(first.calls.length, 0);
  const second = make(); second.changeUser();
  await assert.rejects(second.bridge.getCapabilities());
  const third = make();
  await assert.rejects(third.bridge.listSessions({ scope: { region_name: 'other', app_id: '12' } }));
  assert.equal(third.calls.length, 0);
});
