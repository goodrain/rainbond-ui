const assert = require('assert');
const test = require('node:test');
const {
  getFallbackRoute,
  isMissingResourceError,
} = require('./missingResourceHelpers');

test('missing resource helper recognizes status and business messages', () => {
  assert.strictEqual(isMissingResourceError({ response: { status: 404, data: {} } }), true);
  assert.strictEqual(isMissingResourceError({ data: { code: 400, msg_show: '应用不存在' } }), true);
  assert.strictEqual(isMissingResourceError({ data: { code: 500, msg_show: 'region unavailable' } }), false);
});

test('application checks require an application error rather than an unrelated 404', () => {
  for (const data of [
    { code: 404, msg: 'app not found', msg_show: '应用不存在' },
    { code: 400, msg_show: '应用不存在' },
    { code: 21000 },
    { msg: 'application not found' },
    { msg: 'Group does not exist' },
  ]) {
    assert.strictEqual(isMissingResourceError({ response: { status: 404, data } }, 'app'), true);
  }
  for (const data of [
    {},
    { code: 404, msg_show: '数据中心资源不存在' },
    { code: 404, msg_show: '配置组不存在' },
    { code: 404, msg: 'service not found' },
    { code: 500, msg_show: '数据库暂不可用' },
  ]) {
    assert.strictEqual(isMissingResourceError({ response: { status: 404, data } }, 'app'), false);
  }
});

test('fallback route ignores the stale current route and selects an available team', () => {
  assert.strictEqual(getFallbackRoute({
    teams: [{ team_name: 'default', region: [{ team_region_name: 'rainbond' }] }],
  }), '/team/default/region/rainbond/index');
  assert.strictEqual(getFallbackRoute({
    teams: [
      { team_name: 'deleted', region: [{ team_region_name: 'rainbond' }] },
      { team_name: 'default', region: [{ team_region_name: 'rainbond' }] },
    ],
  }, 'deleted'), '/team/default/region/rainbond/index');
  assert.strictEqual(getFallbackRoute({
    teams: [],
    is_enterprise_admin: true,
    enterprise_id: 'eid',
  }), '/enterprise/eid/index');
});
