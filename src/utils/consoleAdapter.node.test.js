const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const adapter = fs.readFileSync(path.join(__dirname, 'consoleAdapter.js'));
const loadAdapter = import(`data:text/javascript;base64,${adapter.toString('base64')}`);
const app = { id: '250c5716cb824abca166a15722de39d1', group_id: 36, name: 'Orders' };
const base = '/api/teams/demo/clusters/local/applications';

test('both team application lists supply numeric group IDs and the original region identity', async () => {
  const { adaptConsoleRequest } = await loadAdapter;
  for (const resource of ['overview/groups', 'apps']) {
    const response = await adaptConsoleRequest(`/console/teams/demo/${resource}`, {}, { cluster: 'local' }, async url => {
      assert.equal(url, base);
      return { applications: [app], total: 1 };
    });
    assert.equal(response.list[0].group_id, 36);
    assert.equal(response.list[0].region_app_id, app.id);
  }
});

test('member lists on numeric and legacy overview URLs expose the canonical group ID', async () => {
  const { adaptConsoleRequest } = await loadAdapter;
  for (const appID of ['36', app.id]) {
    for (const resource of ['service/group', 'regions/local/components', `groups/${appID}/services`]) {
      const scope = { cluster: 'local', app: appID };
      const response = await adaptConsoleRequest(`/console/teams/demo/${resource}`, {}, scope, async url => {
        assert.equal(url, `${base}/${appID}`);
        return { ...app, members: [{ alias: 'web', application_id: app.id }] };
      });
      assert.equal(response.list[0].service_alias, 'web');
      assert.equal(response.list[0].group_id, 36);
    }
  }
});
