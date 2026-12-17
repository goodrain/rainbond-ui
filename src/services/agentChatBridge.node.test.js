const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createServer } = require('node:http');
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
    fetchImpl: overrides.fetchImpl || (async (url, options) => { calls.push({ url, options }); return { ok: true, status: 200, json: async () => ({ data: [] }) }; }),
  });
  return { bridge, calls, dispose() { active = false; }, changeUser() { user = { user_id: 8, enterprise_id: 'e' }; } };
}
test('Agent requests bind the installed name and explicit resource scope', async () => {
  const { bridge, calls } = make();
  await bridge.listSessions({ scope: { team_name: 'selected-team', region_name: 'region-a', app_id: '12' } });
  assert.match(calls[0].url, /regions\/region-a\/backend\/plugins\/rainbond-agent-AMD64\/api\/v1\/copilot\/sessions/);
  assert.equal(calls[0].options.headers['X-Team-Name'], 'selected-team');
  assert.equal(calls[0].options.headers['X-Region-Name'], 'region-a');
  assert.equal(calls[0].options.credentials, 'include');
});
test('application search carries its scope into the existing host service', async () => {
  const { bridge, calls } = make();
  await bridge.listApplications({ team: { team_id: 't', team_name: 'chosen' }, query: 'orders' });
  assert.equal(calls[0].agent_scope.teamName, 'chosen');
  assert.equal(calls[0].agent_scope.regionName, 'region-a');
  assert.equal(calls[0].query, 'orders');
});
test('pinning, creating sessions and sending retain team scope through proxies that discard underscore headers', async () => {
  const received = [];
  const server = createServer((request, response) => {
    const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !name.includes('_')));
    received.push(headers);
    const missing = headers['x-team-name'] !== 'selected-team' || headers['x-region-name'] !== 'region-a';
    request.resume();
    response.writeHead(missing ? 400 : 200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(missing ? { error: { message: 'Team is required' } } : { data: {} }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const { bridge } = make({ fetchImpl: (url, options) => fetch(origin + url, options) });
  const scope = { enterprise_id: 'e', team_id: 't', team_name: 'selected-team', region_name: 'region-a', app_id: '12' };
  try {
    await bridge.pinApplication({ scope });
    await bridge.createSession({ scope, requestId: 'new-chat' });
    await bridge.submitMessage({ scope, sessionId: 's', message: 'Inspect', clientMessageId: 'm' });
    assert.equal(received.length, 3);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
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

test('structured answers use a scoped and identity-bound request', async () => {
  const { bridge, calls, changeUser } = make();
  const value = { scope: { team_name: 'selected-team', region_name: 'region-a' },
    sessionId: 'session/name', runId: 'run-1', requestId: 'question-1', toolCallId: 'call-1',
    answers: [{ id: 'mode', selected: ['blue'] }] };
  await bridge.getPendingQuestions(value);
  await bridge.answerQuestion(value);
  assert.match(calls[0].url, /sessions\/session%2Fname\/questions$/);
  assert.match(calls[1].url, /questions\/question-1\/answers$/);
  assert.equal(calls[1].options.headers['X-Team-Name'], 'selected-team');
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    run_id: 'run-1', tool_call_id: 'call-1', answers: value.answers
  });
  changeUser();
  await assert.rejects(bridge.answerQuestion(value), { code: 'context_changed' });
  assert.equal(calls.length, 2);
});

test('a manual approval sends only its one-time decision', async () => {
  const { bridge, calls } = make();
  await bridge.decideApproval({ approvalId: 'approval-a', decision: 'approved', rememberPolicy: true });
  assert.deepEqual(JSON.parse(calls[0].options.body), { decision: 'approved' });
});

test('getMessages forwards optional pagination parameters while keeping execution history enabled', async () => {
  const { bridge, calls } = make();
  const base = { scope: { team_name: 'selected-team', region_name: 'region-a' }, sessionId: 'sess-1' };
  await bridge.getMessages(base);
  await bridge.getMessages({ ...base, limitTurns: 12, beforeRunId: 'run-9' });
  assert.match(calls[0].url, /\/sessions\/sess-1\/messages\?include_execution_history=true$/);
  assert.match(calls[1].url, /\/sessions\/sess-1\/messages\?include_execution_history=true&limit_turns=12&before_run_id=run-9$/);
});

test('getSidebarSummary, listAllApplications pagination, and typed createSession forward expected payloads', async () => {
  const pageCalls = [];
  const fetchCalls = [];
  const { bridge } = make({
    getTeamAppList: async (params) => {
      pageCalls.push(params);
      if (params.page === 1) {
        return {
          list: [
            { group_id: 101, group_name: 'Orders', tenant_id: 'tid-1' },
            { group_id: 102, group_name: 'Portal', tenant_id: 'tid-1' }
          ],
          bean: { total: 3 }
        };
      }
      return {
        list: [{ group_id: 103, group_name: 'Billing', tenant_id: 'tid-1' }],
        bean: { total: 3 }
      };
    },
    fetchImpl: async (url, options) => {
      fetchCalls.push({ url, options });
      return { ok: true, status: 200, json: async () => ({ data: { cluster_session: null, app_sessions: {}, uncategorized_sessions: [] } }) };
    }
  });

  const all = await bridge.listAllApplications({
    team: { team_id: 'tid-1', team_name: 'team-alpha' },
    pageSize: 2
  });
  assert.equal(pageCalls.length, 2);
  assert.deepEqual([...all.map((item) => item.app_id)], ['101', '102', '103']);

  await bridge.getSidebarSummary({ teamName: 'team-alpha' });
  assert.match(fetchCalls[0].url, /\/api\/v1\/copilot\/sidebar-summary$/);
  assert.equal(fetchCalls[0].options.headers['X-Team-Name'], 'team-alpha');

  await bridge.createSession({ sessionKind: 'cluster', requestId: 'c-req-1' });
  assert.deepEqual(JSON.parse(fetchCalls[1].options.body), {
    session_kind: 'cluster',
    client_request_id: 'c-req-1'
  });

  await bridge.createSession({
    sessionKind: 'uncategorized',
    teamName: 'team-alpha',
    teamId: 'tid-1',
    requestId: 'u-req-1'
  });
  assert.equal(fetchCalls[2].options.headers['X-Team-Name'], 'team-alpha');
  assert.deepEqual(JSON.parse(fetchCalls[2].options.body), {
    session_kind: 'uncategorized',
    team_name: 'team-alpha',
    team_id: 'tid-1',
    client_request_id: 'u-req-1'
  });
});
