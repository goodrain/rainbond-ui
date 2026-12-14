const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const babel = require('@umijs/deps/compiled/babel/core');

function loadMockModule() {
  const file = path.join(__dirname, 'gitRepoMock.js');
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

test('global and team git repository mock store isolates scopes and lists mock projects/refs', () => {
  const store = loadMockModule();
  store.resetGitRepoMock();

  // Global repositories only contain git providers (no OAuth login providers).
  const globals = store.listGlobalGitRepos();
  assert.equal(globals.length, 2);
  assert.ok(globals.every(item => item.scope === 'global' && item.is_authenticated === true));

  // Team repositories are isolated per team and never leak global repositories.
  const teamA = store.listTeamGitRepos('team-a');
  assert.equal(teamA.length, 1);
  assert.equal(teamA[0].scope, 'team');
  assert.equal(teamA[0].team_name, 'team-a');

  const added = store.addGitRepo({
    name: 'team-gitlab',
    oauth_type: 'gitlab',
    home_url: 'https://gitlab.team-a.local/',
    access_token: 'glpat-secret',
    namespace: 'frontend',
    scope: 'team',
    team_name: 'team-a'
  });
  assert.equal(added.home_url, 'https://gitlab.team-a.local');
  assert.equal(store.listTeamGitRepos('team-a').length, 2);
  assert.equal(store.listTeamGitRepos('team-b').length, 1);
  assert.equal(store.listGlobalGitRepos().length, 2);

  // Available repos in creation flow combine team + global.
  const availableA = store.listAvailableGitRepos('team-a');
  assert.equal(availableA.length, 4);

  // Mock project & ref lookup works for newly added repo without OAuth auth redirect.
  const projects = store.listMockGitProjects(added.service_id, '', 'team-a');
  assert.ok(projects.length > 0);
  assert.ok(projects[0].project_url.startsWith('https://gitlab.team-a.local/frontend/'));
  assert.ok(store.listMockGitRefs('branches').includes('main'));
  assert.ok(store.listMockGitRefs('tags').includes('v1.3.0'));

  // Update and delete work cleanly within scope.
  store.updateGitRepo(added.service_id, 'team', 'team-a', { name: 'team-gitlab-v2' });
  assert.equal(store.findGitRepoById(added.service_id, 'team-a').name, 'team-gitlab-v2');
  assert.equal(store.deleteGitRepo(added.service_id, 'team', 'team-a'), true);
  assert.equal(store.listTeamGitRepos('team-a').length, 1);
});
