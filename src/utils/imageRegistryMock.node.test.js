const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const babel = require('@umijs/deps/compiled/babel/core');

function loadMockModule() {
  const file = path.join(__dirname, 'imageRegistryMock.js');
  const code = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    babelrc: false,
    configFile: false,
    presets: [
      [
        require('@umijs/babel-preset-umi').default,
        { env: { targets: { node: 'current' }, modules: 'commonjs' } }
      ]
    ]
  }).code;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(require, mod, mod.exports);
  return mod.exports;
}

test('global and team image registry mock store manages two-tier scopes and default push registry', () => {
  const store = loadMockModule();
  store.resetImageRegistryMock();

  // Default push registry starts with built-in registry ready.
  const initialDefault = store.getDefaultPushRegistry();
  assert.equal(initialDefault.mode, 'builtin');
  assert.equal(initialDefault.registry.domain, 'registry.rainbond.local:30500');

  // Seeded global + team registries are separated cleanly by scope.
  const globals = store.listGlobalRegistries();
  assert.equal(globals.length, 2);
  assert.ok(globals.every(item => item.scope === 'global'));

  const teamA = store.listTeamRegistries('team-a');
  assert.equal(teamA.length, 1);
  assert.equal(teamA[0].scope, 'team');
  assert.equal(teamA[0].team_name, 'team-a');

  // Adding a team registry is isolated to that team.
  store.addRegistry({
    secret_id: 'alpha-acr',
    domain: 'https://alpha.acr.local/',
    hub_type: 'Harbor',
    username: 'alpha-bot',
    password: 'secret',
    scope: 'team',
    team_name: 'team-a'
  });
  assert.equal(store.listTeamRegistries('team-a').length, 2);
  assert.equal(store.listTeamRegistries('team-b').length, 1);
  assert.equal(store.listGlobalRegistries().length, 2);

  // Available registries for team-a include team-a + global only (no team-b, no personal).
  const availableA = store.listAvailableRegistries('team-a');
  assert.equal(availableA.length, 4);
  assert.ok(availableA.every(item => item.scope === 'team' || item.scope === 'global'));

  // Duplicate secret_id in same team or colliding with global is rejected.
  assert.throws(
    () =>
      store.addRegistry({
        secret_id: 'platform-harbor',
        domain: 'https://dup.example.com',
        hub_type: 'Docker',
        username: 'u',
        password: 'p',
        scope: 'team',
        team_name: 'team-a'
      }),
    /已存在/
  );

  // Switching default push registry to a global registry and falling back on delete.
  const customDefault = store.setDefaultPushRegistryCustom('platform-harbor', 'release-ns');
  assert.equal(customDefault.mode, 'custom');
  assert.equal(customDefault.registryId, 'platform-harbor');
  assert.equal(customDefault.namespace, 'release-ns');

  store.deleteRegistry('platform-harbor', 'global');
  const fallbackDefault = store.getDefaultPushRegistry();
  assert.equal(fallbackDefault.mode, 'builtin');
});
