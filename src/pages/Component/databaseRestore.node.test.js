const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync(require.resolve('./databaseBackup.js'), 'utf8');
const handler = source.match(/handleConfirmRestore = \(\) => \{([\s\S]*?)\n  \};/);
assert(handler, 'actual restore callback should be available');

for (const code of [200, 202, 409]) {
  const notices = [];
  const actions = [];
  const controller = {
    props: { appDetail: { service: { service_alias: 'source' } }, dispatch: action => actions.push(action) },
    state: { selectedBackupName: 'backup' },
    setState(value) { Object.assign(this.state, value); }
  };
  const run = vm.runInNewContext(`(function() {${handler[1]}})`, {
    notification: Object.fromEntries(['success', 'info', 'error'].map(kind => [kind, value => notices.push({kind, value})])),
    formatMessage: ({id}) => id,
    globalUtil: { getCurrTeamName: () => 'team', getCurrRegionName: () => 'region' },
    routerRedux: { push: route => ({route}) }, handleAPIError: () => {}
  });
  run.call(controller);
  actions[0].callback({status_code: code, msg_show: code === 202 ? '恢复处理中' : undefined,
    bean: {service_alias: 'restored', group_id: 1}});
  assert.strictEqual(notices[0].kind, code === 202 ? 'info' : code === 200 ? 'success' : 'error');
  assert.strictEqual(actions.some(action => action.route && action.route.includes('componentID=restored')), code !== 409);
  assert.strictEqual(controller.state.restoring, false);
}
console.log('Actual restore handler accepted/complete/failure checks passed');
