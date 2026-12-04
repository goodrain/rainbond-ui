const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const babel = require('@umijs/deps/compiled/babel/core');
const { matchPath } = require('react-router');

function load(filename, dependencies = {}) {
  const code = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }]]
  }).code;
  const exported = {};
  vm.runInNewContext(code, { exports: exported, require(name) {
    if (name in dependencies) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  } }, { filename });
  return exported;
}

function menu(settingsAllowed) {
  return load(path.resolve(__dirname, 'teamMenu.js'), {
    '@/utils/intl': { formatMessage: ({ id }) => id },
    '../utils/cookie': { get: () => undefined },
    '../utils/newRole': { queryTeamOrAppPermissionsInfo: () => ({ isTeamDynamic: settingsAllowed }) },
    '../utils/utils': { isUrl: value => /^https?:/.test(value) },
    './getMenuSvg': { getSvg: name => name },
    '../utils/pulginUtils': { segregatePluginsByHierarchy: plugins => plugins || [] },
    '../utils/pluginArchUtils': { getPluginBaseId: name => name }
  });
}

function resolvePage(routes, pathname) {
  for (const route of routes) {
    if (route.path && !matchPath(pathname, { path: route.path, exact: !route.routes })) continue;
    if (route.routes) {
      const child = resolvePage(route.routes, pathname);
      if (child) return child;
    } else if (route.component) return route.component;
  }
  return undefined;
}

test('team navigation retains permitted entries without offering a recycle page', () => {
  for (const settingsAllowed of [true, false]) {
    const menus = menu(settingsAllowed);
    const groups = menus.getMenuData('team-a', 'region-a', { team: {} }, [], {
      enable_team_resource_view: true
    });
    const items = menus.getFlatMenuData('team-a', 'region-a', { team: {} }, [], {
      enable_team_resource_view: true
    });
    assert.ok(items.some(item => item.path === 'team/team-a/region/region-a/index'));
    assert.ok(items.some(item => item.path === 'team/team-a/region/region-a/k8s-center'));
    assert.equal(items.some(item => item.path.includes('recycle')), false);
    assert.equal(items.some(item => item.path.endsWith('/team')), settingsAllowed);
    assert.equal(groups.some(group => group.groupKey === 'administration'), settingsAllowed);
  }
});

test('team and application VM pages remain reachable while the old recycle URL resolves to 404', () => {
  const routes = load(path.resolve(__dirname, '../../config/router.config.js')).default;
  const prefix = '/team/team-a/region/region-a';
  assert.equal(resolvePage(routes, `${prefix}/create/vm`), './Create/vm');
  assert.equal(resolvePage(routes, `${prefix}/apps/68/create/vm`), './Create/vm');
  assert.equal(resolvePage(routes, `${prefix}/index`), './TeamDashboard/Index');
  assert.match(resolvePage(routes, `${prefix}/recycle-bin`) || '', /404/);
});
