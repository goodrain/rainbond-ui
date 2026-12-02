const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { isSuccessfulPluginResponse } = require('../utils/pluginInitialization');
const { publicAgentUser } = require('../utils/agentPagePolicy');
const source = fs.readFileSync(require.resolve('./agentPage'), 'utf8')
  .replace(/^import .+;\r?\n/gm, '').replace(/export /g, '');

function harness(getUserInfo) {
  const context = { module: { exports: {} }, getUserInfo, isSuccessfulPluginResponse, publicAgentUser };
  vm.runInNewContext(`${source}\nmodule.exports = { createAgentUserReader };`, context);
  return context.module.exports.createAgentUserReader;
}

test('user refresh calls the host service only on demand and exposes only safe display fields', async () => {
  let requests = 0;
  const currentUser = { user_id: 7, enterprise_id: 'e' };
  const createReader = harness(async () => {
    requests++;
    return { bean: { ...currentUser, nick_name: 'Updated name', token: 'private', password: 'private' }, status_code: 200 };
  });
  const read = createReader(() => currentUser, () => true);
  assert.equal(requests, 0);
  const refreshed = await read();
  assert.equal(requests, 1);
  assert.equal(refreshed.nick_name, 'Updated name');
  assert.equal(refreshed.token, undefined);
  assert.equal(refreshed.password, undefined);
});

test('missing or failed responses and a different backend identity never escape the bridge', async () => {
  const user = { user_id: 7, enterprise_id: 'e' };
  for (const response of [undefined, {}, { bean: user, business_code: 403 },
    { bean: { user_id: 8, enterprise_id: 'e' } }, { bean: { user_id: 7, enterprise_id: 'other' } }]) {
    const read = harness(async () => response)(() => user, () => true);
    await assert.rejects(read(), /Could not refresh/);
  }
});

test('logout, account switch and unmount during refresh discard late authenticated responses', async () => {
  for (const endState of ['logout', 'switch', 'unmount']) {
    let user = { user_id: 7, enterprise_id: 'e' };
    const responseUser = user;
    let active = true;
    let finish;
    const createReader = harness(() => new Promise(resolve => { finish = resolve; }));
    const read = createReader(() => user, () => active);
    const pending = read();
    if (endState === 'logout') user = null;
    if (endState === 'switch') user = { user_id: 8, enterprise_id: 'e' };
    if (endState === 'unmount') active = false;
    finish({ bean: responseUser });
    await assert.rejects(pending, /context has changed/);
  }
});

test('a disposed bridge or missing user does not issue a request', async () => {
  let requests = 0;
  const createReader = harness(async () => { requests++; });
  await assert.rejects(createReader(() => null, () => true)(), /no longer available/);
  await assert.rejects(createReader(() => ({ user_id: 7, enterprise_id: 'e' }), () => false)(), /no longer available/);
  assert.equal(requests, 0);
});

test('transport errors are normalized without passing request credentials to the plugin', async () => {
  const error = Object.assign(new Error('HTTP failed'), { config: { headers: { Authorization: 'private' } } });
  const read = harness(async () => { throw error; })(() => ({ user_id: 7, enterprise_id: 'e' }), () => true);
  await assert.rejects(read(), failure => failure.message === 'Could not refresh the current user' &&
    !failure.config && !failure.response && !failure.cause);
});
