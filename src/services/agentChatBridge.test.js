const assert = require('assert');
const fs = require('fs');
const path = require('path');

/**
 * Lightweight unit test for createAgentChatBridge IM API passthrough and
 * empty-scope session requests. Runs with plain Node (>= 18) without extra deps.
 */
function loadBridgeModule() {
  const sourcePath = path.join(__dirname, 'agentChatBridge.js');
  const raw = fs.readFileSync(sourcePath, 'utf8');
  const transformed = raw
    .replace(/import\s+cookie\s+from\s+['"][^'"]+['"];?/, 'const cookie = { get: () => "jwt-token" };')
    .replace(/import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];?/g, '')
    .replace(/export\s+function\s+createAgentChatBridge/, 'function createAgentChatBridge')
    .concat('\nmodule.exports = { createAgentChatBridge };');
  const mod = { exports: {} };
  const fn = new Function('module', 'exports', 'fetch', transformed);
  fn(mod, mod.exports, () => {
    throw new Error('fetchImpl must be provided');
  });
  return mod.exports;
}

async function run() {
  const { createAgentChatBridge } = loadBridgeModule();
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({
      url,
      method: init.method,
      headers: init.headers,
      body: init.body ? JSON.parse(init.body) : undefined
    });
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: { ok: true } })
    };
  };

  const bridge = createAgentChatBridge({
    regionName: 'rainbond',
    pluginName: 'rainbond-agent',
    readUser: () => ({ user_id: 'u1', enterprise_id: 'e1' }),
    isActive: () => true,
    fetchImpl
  });

  const prefix =
    '/console/regions/rainbond/backend/plugins/rainbond-agent/api/v1/copilot';

  await bridge.listImBots();
  await bridge.startImBotOnboarding({ provider: 'feishu', displayName: '飞书助手' });
  await bridge.pollImBotOnboarding({ attemptId: 'att/1' });
  await bridge.cancelImBotOnboarding({ attemptId: 'att/1' });
  await bridge.createImBotManual({
    provider: 'wecom',
    displayName: '企微',
    credentials: { bot_id: 'b1', secret: 's1' }
  });
  await bridge.updateImBot({ botId: 'bot-1', patch: { enabled: false } });
  await bridge.claimImBotOwner({ botId: 'bot-1', claimId: 'claim-1' });
  await bridge.testImBot({ botId: 'bot-1' });
  await bridge.deleteImBot({ botId: 'bot-1' });
  await bridge.listImBotGroups({ botId: 'bot-1' });
  await bridge.updateImBotGroup({
    botId: 'bot-1',
    groupId: 'grp-1',
    patch: { enabled: true, mode: 'authorized_only' }
  });
  await bridge.listImSessions();

  // Verify empty-scope IM session operations do not fail or send X-Team-Name
  await bridge.getSession({ sessionId: 'im-s1', scope: {} });
  await bridge.getMessages({ sessionId: 'im-s1', scope: null });
  await bridge.submitMessage({
    sessionId: 'im-s1',
    scope: {},
    message: '查看状态',
    clientMessageId: 'cm-1'
  });
  await bridge.decideApproval({
    approvalId: 'apr-1',
    scope: {},
    decision: 'approved'
  });
  await bridge.deleteSession({ sessionId: 'im-s1', scope: {} });

  const expected = [
    ['GET', `${prefix}/im/bots`, undefined],
    ['POST', `${prefix}/im/bots/onboarding`, { provider: 'feishu', display_name: '飞书助手' }],
    ['GET', `${prefix}/im/bots/onboarding/att%2F1`, undefined],
    ['DELETE', `${prefix}/im/bots/onboarding/att%2F1`, undefined],
    ['POST', `${prefix}/im/bots/manual`, { provider: 'wecom', display_name: '企微', credentials: { bot_id: 'b1', secret: 's1' } }],
    ['PATCH', `${prefix}/im/bots/bot-1`, { enabled: false }],
    ['POST', `${prefix}/im/bots/bot-1/claim-owner`, { claim_id: 'claim-1' }],
    ['POST', `${prefix}/im/bots/bot-1/test`, {}],
    ['DELETE', `${prefix}/im/bots/bot-1`, undefined],
    ['GET', `${prefix}/im/bots/bot-1/groups`, undefined],
    ['PATCH', `${prefix}/im/bots/bot-1/groups/grp-1`, { enabled: true, mode: 'authorized_only' }],
    ['GET', `${prefix}/im/sessions`, undefined],
    ['GET', `${prefix}/sessions/im-s1`, undefined],
    ['GET', `${prefix}/sessions/im-s1/messages?include_execution_history=true`, undefined],
    ['POST', `${prefix}/sessions/im-s1/messages`, { message: '查看状态', client_message_id: 'cm-1', stream: true }],
    ['POST', `${prefix}/approvals/apr-1/decisions`, { decision: 'approved' }],
    ['DELETE', `${prefix}/sessions/im-s1`, undefined]
  ];

  assert.strictEqual(requests.length, expected.length);
  expected.forEach(([method, url, body], index) => {
    const actual = requests[index];
    assert.strictEqual(actual.method, method, `request #${index} method`);
    assert.strictEqual(actual.url, url, `request #${index} url`);
    assert.strictEqual(actual.headers['X-Region-Name'], 'rainbond');
    assert.strictEqual(actual.headers.Authorization, 'GRJWT jwt-token');
    assert.strictEqual(actual.headers['X-Team-Name'], undefined);
    if (body !== undefined) {
      assert.deepStrictEqual(actual.body, body, `request #${index} body`);
    }
  });

  console.log('agentChatBridge IM passthrough test passed');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
