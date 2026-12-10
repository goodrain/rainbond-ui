const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const React = require('react');
const babel = require('@umijs/deps/compiled/babel/core');
const entry = require('./vmCreationEntry');

const transform = (text, filename) => babel.transformSync(text, {
  filename, babelrc: false, configFile: false,
  presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
    require('@umijs/deps/compiled/babel/preset-react').default],
  plugins: [[require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
    [require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]]
}).code;

function harness({ target, application = '', allowed = true, appAllowed = true, appConstruct = true, sourceType = 'url', pathApplication, pageFile = 'virtual-machine.js', vmCreationPage = true, onCancel, onClose } = {}) {
  const filename = path.resolve(__dirname, pageFile);
  const actions = [], scope = { team: 'team-a', region: 'region-a', application };
  const exported = {};
  vm.runInNewContext(transform(fs.readFileSync(filename, 'utf8'), filename), {
    exports: exported, URLSearchParams,
    require(name) {
      if (name === 'react') return React;
      if (name === 'dva') return { connect: () => Component => Component };
      if (name === 'antd') return { Select: { Option: 'Option' }, Form: { Item: 'FormItem' },
        Modal: 'Modal', Button: 'Button', Spin: 'Spin', Alert: 'Alert' };
      if (name === '@/utils/intl') return { formatMessage: ({ id }) => id };
      if (name === 'dva/router') return { routerRedux: {
        replace: destination => ({ type: 'navigate', destination })
      } };
      if (name.endsWith('/CreateComponentModal')) return 'CreateComponentModal';
      if (name === './virtual-machine') return 'VirtualMachineRoute';
      if (name.endsWith('/layouts/PageHeaderLayout')) return 'PageHeaderLayout';
      if (name.endsWith('/VirtualMachineCreation/messages')) return { t: key => `vmCreation.${key}` };
      if (name.endsWith('/utils/global')) return { getCurrTeamName: () => scope.team,
        getCurrRegionName: () => scope.region, getAppID: () => scope.application };
      if (name.endsWith('/utils/newRole')) return { queryPermissionsInfo: (data, module) =>
        module === 'app_overview' ? { isCreate: appAllowed, isConstruct: appConstruct } : { isAccess: allowed },
        noPermission: () => 'forbidden' };
      if (name === './vmCreationEntry') return entry;
      return {};
    }
  }, { filename });
  const instance = new exported.default({
    currentTeamPermissionsInfo: { team: {} }, dispatch: action => actions.push(action), onCancel, onClose, vmCreationPage,
    match: { params: pathApplication === undefined ? {} : { appID: pathApplication } },
    location: { query: { group_id: target, source_type: sourceType,
      vm_url: 'https://invalid.example/not-forwarded.qcow2' } }
  });
  instance.componentDidMount?.();
  return { instance, actions, scope };
}

function sourceForm(page) {
  if (!page || typeof page !== 'object') return null;
  if (page.type === 'CreateComponentModal') return page;
  for (const child of React.Children.toArray(page.props?.children)) {
    const found = sourceForm(child);
    if (found) return found;
  }
  return null;
}

function scopeKey(page) {
  return sourceForm(page)?.key || page?.key;
}

test('entry destinations distinguish team scope from an invalid explicit application and only carry source navigation metadata', () => {
  const scope = { team: 'team-a', region: 'region-a', vm_url: 'https://images.invalid/not-navigation.img' };
  for (const empty of [undefined, null, '']) {
    assert.deepEqual(entry.vmCreationEntryDestination(scope, empty, 'url'), {
      pathname: '/team/team-a/region/region-a/create/vm', query: { source_type: 'url' }
    });
  }
  for (const id of ['0', 0, false, '-1', '../68', ['68'], '1e2', '9007199254740992']) {
    assert.equal(entry.normalizeVmTargetGroupId(id), '');
    assert.equal(entry.vmCreationEntryDestination(scope, id, 'upload'), null);
  }
  assert.equal(entry.normalizeVmTargetGroupId(68), '68');
  assert.deepEqual(entry.vmCreationEntryDestination(scope, '68', 'upload'), {
    pathname: '/team/team-a/region/region-a/apps/68/create/vm', query: { source_type: 'upload' }
  });
  assert.equal(entry.vmCreationEntryDestination({ team: '../team', region: 'r' }, 68), null);
  assert.deepEqual(entry.vmCreationEntryDestination(scope, 68, 'not-a-source').query, {});
  for (const source of ['url', 'upload', 'existing']) {
    const destination = entry.vmCreationEntryDestination(scope, '68', source);
    assert.deepEqual(Object.keys(destination.query), ['source_type']);
    assert.equal(destination.query.source_type, source);
    assert.equal(JSON.stringify(destination).includes('not-navigation'), false);
    assert.equal(destination.query.type, undefined);
    assert.equal(destination.query.vm_url, undefined);
    assert.equal(destination.query.payload, undefined);
  }
  assert.equal(entry.requestedVmTargetGroup({ location: { search: '?group_id=68' } }), '68');
});

test('team creation route owns the source modal under a full page without application reads or creation', () => {
  const h = harness({ sourceType: 'upload' });
  const page = h.instance.render(), form = sourceForm(page);
  assert.equal(page.type, 'PageHeaderLayout');
  assert.equal(page.props.title, 'vmCreation.createTitle');
  assert.ok(form);
  assert.equal(form.props.visible, true);
  assert.equal(form.props.initialVmForm, true);
  assert.equal(form.props.vmCreationPage, true);
  assert.equal(form.props.initialVmSource, 'upload');
  assert.deepEqual(h.actions, []);
  assert.equal(form.props.vm_url, undefined);
  assert.equal(form.props.payload, undefined);
});

test('application routes own the same form and use the existing application permissions', () => {
  const h = harness({ application: '68', allowed: false, appAllowed: true });
  const form = sourceForm(h.instance.render());
  assert.ok(form);
  assert.equal(form.props.vmCreationPage, true);
  assert.deepEqual(h.actions, []);
});

test('a route scope change keys a new form owner instead of reusing another team or application draft', () => {
  const h = harness();
  const initial = scopeKey(h.instance.render());
  assert.ok(initial, 'The route owner must be keyed by its full scope');
  h.scope.team = 'team-b';
  const team = scopeKey(h.instance.render());
  assert.notEqual(team, initial);
  h.scope.region = 'region-b';
  const region = scopeKey(h.instance.render());
  assert.notEqual(region, team);
  h.scope.application = '68';
  const application = scopeKey(h.instance.render());
  assert.notEqual(application, region);
  h.instance.props = { ...h.instance.props, sourceType: 'upload' };
  assert.notEqual(scopeKey(h.instance.render()), application);
  assert.deepEqual(h.actions, []);
});

test('a legacy explicit application target replaces once into its canonical creation route with no source payload', () => {
  const h = harness({ target: '68', sourceType: 'existing' });
  h.instance.componentDidUpdate();
  assert.equal(h.actions.length, 1);
  assert.equal(h.instance.render(), null);
  assert.deepEqual(JSON.parse(JSON.stringify(h.actions[0].destination)), {
    pathname: '/team/team-a/region/region-a/apps/68/create/vm', query: { source_type: 'existing' }
  });
});

test('permissions block team creation and existing application create or construct denial', () => {
  for (const options of [{ allowed: false }, { application: '68', appAllowed: false },
    { application: '68', appConstruct: false }]) {
    const h = harness(options);
    assert.equal(h.instance.render(), 'forbidden');
    assert.deepEqual(h.actions, []);
  }
});

test('cancelling the page-owned source form calls its caller without creating an application', () => {
  let cancelled = 0;
  const h = harness({ onCancel: () => cancelled++ });
  sourceForm(h.instance.render()).props.onCancel();
  assert.equal(cancelled, 1);
  assert.deepEqual(h.actions, []);
});

test('page cancellation returns to its team or fixed application without a new creation intent', () => {
  for (const application of ['', '68']) {
    const h = harness({ application });
    sourceForm(h.instance.render()).props.onCancel();
    assert.equal(h.actions.length, 1);
    const destination = h.actions[0].destination;
    assert.equal(typeof destination === 'string' ? destination : destination.pathname,
      `/team/team-a/region/region-a/${application ? `apps/${application}/overview` : 'index'}`);
    assert.equal(h.actions.some(action => /addGroup|createApp|Workflow/.test(action.type)), false);
  }
});

test('both canonical VM creation routes are real team-layout routes', () => {
  const configFile = path.resolve(__dirname, '../../../config/router.config.js');
  const exported = {};
  vm.runInNewContext(transform(fs.readFileSync(configFile, 'utf8'), configFile), { exports: exported });
  const flatten = routes => routes.flatMap(route => [route, ...flatten(route.routes || [])]);
  const routes = flatten(exported.default);
  const teamLayout = routes.find(route => route.component === '../layouts/TeamLayout');
  for (const pathname of ['/team/:teamName/region/:regionName/create/vm',
    '/team/:teamName/region/:regionName/apps/:appID/create/vm']) {
    const route = teamLayout.routes.find(value => value.path === pathname || value.path?.startsWith(`${pathname}/:`));
    assert.ok(route, `Missing canonical route ${pathname}`);
    assert.equal(route.component, './Create/vm');
  }
});

test('the fixed application path is authoritative over a conflicting query target', () => {
  assert.equal(entry.requestedVmTargetGroup({ match: { params: { appID: '68' } },
    location: { query: { group_id: '72' } } }, '68'), '68');
  const h = harness({ application: '68', pathApplication: '68', target: '72' });
  assert.ok(sourceForm(h.instance.render()));
  assert.deepEqual(h.actions, []);
});

test('an invalid explicit application path cannot fall back to team creation', () => {
  for (const appID of ['invalid', '0', '../68', '9007199254740992']) {
    assert.equal(entry.requestedVmTargetGroup({ match: { params: { appID } },
      location: { query: { group_id: '68' } } }, ''), '');
    const h = harness({ application: appID, pathApplication: appID, allowed: true });
    assert.equal(h.instance.render(), 'forbidden');
    assert.deepEqual(h.actions, []);
  }
});

test('the outer VM route also rejects an invalid explicit application path before opening the owner', () => {
  for (const appID of ['invalid', '0', '../68']) {
    const h = harness({ pageFile: 'vm.js', application: appID, pathApplication: appID, allowed: true });
    assert.equal(h.instance.render(), 'forbidden');
    assert.deepEqual(h.actions, []);
  }
});

test('the canonical outer route marks its child as the page owner', () => {
  const h = harness({ pageFile: 'vm.js' });
  const child = h.instance.render();
  assert.equal(child.type, 'VirtualMachineRoute');
  assert.equal(child.props.vmCreationPage, true);
  assert.deepEqual(h.actions, []);
});

test('an embedded legacy entry navigates once even in the same scope and closes its drawer without mounting a page', () => {
  for (const application of ['', '68']) {
    let closed = 0;
    const h = harness({ application, vmCreationPage: false, onClose: () => closed++ });
    assert.equal(h.instance.render(), null);
    assert.equal(h.actions.length, 1);
    const destination = h.actions[0].destination;
    assert.equal(destination.pathname,
      `/team/team-a/region/region-a/${application ? `apps/${application}/` : ''}create/vm`);
    assert.deepEqual(JSON.parse(JSON.stringify(destination.query)), { source_type: 'url' });
    assert.equal(closed, 1);
    h.instance.componentDidUpdate();
    assert.equal(h.actions.length, 1);
    assert.equal(closed, 1);
  }
});
