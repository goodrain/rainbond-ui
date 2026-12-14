const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs
  .readFileSync(require.resolve('./agentWorkbenchBridge'), 'utf8')
  .replace(/^import .+;\r?\n/gm, '')
  .replace(/export /g, '');

function make(overrides = {}) {
  const calls = [];
  let active = true;
  let user = { user_id: 7, enterprise_id: 'eid-1' };
  const context = {
    fetch: async () => {},
    JSON,
    encodeURIComponent,
    cookie: { get: () => 'jwt-token' },
    ...overrides
  };
  const create = vm.runInNewContext(`${source}\ncreateAgentWorkbenchBridge`, context);
  const bridge = create({
    regionName: 'region-a',
    pluginName: 'rainbond-agent-AMD64',
    readUser: () => user,
    isActive: () => active,
    fetchImpl:
      overrides.fetchImpl ||
      (async (url, options) => {
        calls.push({ url, options });
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { ok: true }, list: [] })
        };
      })
  });
  return {
    bridge,
    calls,
    dispose() {
      active = false;
    },
    changeUser() {
      user = { user_id: 8, enterprise_id: 'eid-1' };
    }
  };
}

test('getAppTopology and invokeWorkbenchTool bind scope headers and plugin path', async () => {
  const { bridge, calls } = make();
  const scope = {
    enterprise_id: 'eid-1',
    team_id: 'tid-1',
    team_name: 'team-a',
    region_name: 'region-a',
    app_id: '12'
  };
  await bridge.getAppTopology({ scope });
  assert.match(calls[0].url, /\/console\/teams\/team-a\/regions\/region-a\/topological\?group_id=12$/);
  assert.equal(calls[0].options.headers['X-Team-Name'], 'team-a');
  assert.equal(calls[0].options.headers.Authorization, 'GRJWT jwt-token');

  await bridge.invokeWorkbenchTool({
    scope,
    sessionId: 'sess-1',
    tool: 'rainbond_get_component_summary',
    args: { service_id: 'svc-1' }
  });
  assert.match(
    calls[1].url,
    /\/console\/regions\/region-a\/backend\/plugins\/rainbond-agent-AMD64\/api\/v1\/copilot\/sessions\/sess-1\/workbench\/mcp$/
  );
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    tool: 'rainbond_get_component_summary',
    args: { service_id: 'svc-1' }
  });
});

test('rejects mismatched region or disposed/changed user context', async () => {
  const first = make();
  await assert.rejects(
    first.bridge.getAppTopology({ scope: { team_name: 't', region_name: 'other', app_id: '1' } }),
    { code: 'scope_mismatch' }
  );
  first.changeUser();
  await assert.rejects(
    first.bridge.getAppTopology({ scope: { team_name: 't', region_name: 'region-a', app_id: '1' } }),
    { code: 'context_changed' }
  );
  assert.equal(first.calls.length, 0);
});
