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

test('unwraps real Rainbond Console general_message { code, data: { bean, list } } envelopes', async () => {
  const scope = {
    enterprise_id: 'eid-1',
    team_id: 'tid-1',
    team_name: 'team-a',
    region_name: 'region-a',
    app_id: '13'
  };
  const { bridge } = make({
    fetchImpl: async (url) => {
      if (url.includes('/topological?group_id=13')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            msg: 'Obtain topology success.',
            msg_show: '获取拓扑图成功',
            data: {
              bean: {
                json_data: {
                  svc1: {
                    service_id: 'svc1',
                    service_cname: 'nginx',
                    service_alias: 'gr6a0cc5',
                    cur_status: 'running',
                    node_num: 1,
                    component_memory: 512,
                    is_internet: true
                  }
                },
                json_svg: { svc1: [] }
              },
              list: []
            }
          })
        };
      }
      if (url.includes('/groups/13/upgradable_num')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ code: 200, data: { bean: { upgradable_num: 2 }, list: [] } })
        };
      }
      if (url.includes('/groups/13')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            data: {
              bean: {
                group_name: 'test',
                username: 'admin',
                create_time: '2026-12-14 10:00:00',
                update_time: '2026-12-14 13:00:00',
                note: 'demo app',
                namespace: 'ns-a',
                k8s_app: 'app-13'
              },
              list: []
            }
          })
        };
      }
      if (url.includes('/storage_statistics')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            data: { bean: { used_storage: { value: 128, unit: 'MB' } }, list: [] }
          })
        };
      }
      if (url.includes('/domain?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            data: { bean: {}, list: [{ http_rule_id: 'h1', domain_name: 'demo.example.com' }] }
          })
        };
      }
      if (url.includes('/tcpdomain?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            data: { bean: {}, list: [{ tcp_rule_id: 't1', end_point: '0.0.0.0:20001' }] }
          })
        };
      }
      if (url.includes('/certificates?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            data: { bean: {}, list: [{ id: 9, alias: 'wildcard' }] }
          })
        };
      }
      if (url.includes('/monitor/query_range')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            data: {
              bean: {
                resultType: 'matrix',
                result: [{ metric: {}, values: [[1700000000, '64.5']] }]
              },
              list: []
            }
          })
        };
      }
      return { ok: true, status: 200, json: async () => ({ code: 200, data: { bean: {}, list: [] } }) };
    }
  });

  const topo = await bridge.getAppTopology({ scope });
  assert.equal(topo.json_data.svc1.service_cname, 'nginx');

  const meta = await bridge.getAppMeta({ scope });
  assert.equal(meta.detail.username, 'admin');
  assert.equal(meta.detail.note, 'demo app');
  assert.deepEqual(meta.storage, { value: 128, unit: 'MB' });
  assert.equal(meta.upgradableNum, 2);

  const gw = await bridge.getAppGateway({ scope });
  assert.equal(gw.http.length, 1);
  assert.equal(gw.http[0].domain_name, 'demo.example.com');
  assert.equal(gw.tcp.length, 1);
  assert.equal(gw.certificates.length, 1);

  const metrics = await bridge.getComponentMetrics({
    scope,
    serviceAlias: 'gr6a0cc5',
    serviceId: 'svc1',
    namespace: 'ns-a',
    k8sApp: 'app-13',
    k8sComponentName: 'nginx',
    kind: 'memory',
    range: '15m'
  });
  assert.equal(metrics.result[0].values[0][1], '64.5');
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
