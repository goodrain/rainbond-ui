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

function harness({ target, application = '', allowed = true, appAllowed = true, appConstruct = true, sourceType = 'url', onCancel } = {}) {
  const filename = path.resolve(__dirname, 'virtual-machine.js');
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
    currentTeamPermissionsInfo: { team: {} }, dispatch: action => actions.push(action), onCancel,
    location: { query: { group_id: target, source_type: sourceType,
      vm_url: 'https://invalid.example/not-forwarded.qcow2' } }
  });
  instance.componentDidMount();
  return { instance, actions, scope };
}

test('entry destination accepts only a real target and whitelisted navigation fields', () => {
  for (const id of [null, '', '0', '-1', '../68', ['68'], '1e2', '9007199254740992'])
    assert.equal(entry.normalizeVmTargetGroupId(id), '');
  assert.equal(entry.normalizeVmTargetGroupId(68), '68');
  assert.deepEqual(entry.vmCreationEntryDestination({ team: 'team-a', region: 'region-a' }, '68', 'upload'), {
    pathname: '/team/team-a/region/region-a/apps/68/overview', query: { type: 'vm-create', source_type: 'upload' }
  });
  assert.equal(entry.vmCreationEntryDestination({ team: '../team', region: 'r' }, 68), null);
  assert.deepEqual(entry.vmCreationEntryDestination({ team: 't', region: 'r' }, 68, 'secret-value').query, { type: 'vm-create' });
  assert.equal(entry.requestedVmTargetGroup({ location: { search: '?group_id=68' } }), '68');
});

test('team routes open the shared VM form without application reads or creation', () => {
  const h = harness({ sourceType: 'upload' });
  const page = h.instance.render();
  assert.equal(page.type, 'CreateComponentModal');
  assert.equal(page.props.visible, true);
  assert.equal(page.props.initialVmForm, true);
  assert.equal(page.props.initialVmSource, 'upload');
  assert.deepEqual(h.actions, []);
  assert.equal(page.props.vm_url, undefined);
});

test('application routes open the same form using existing application permissions', () => {
  const h = harness({ application: '68', allowed: false, appAllowed: true });
  assert.equal(h.instance.render().type, 'CreateComponentModal');
  assert.deepEqual(h.actions, []);
});

test('an explicit existing target navigates once with only source navigation metadata', () => {
  const h = harness({ target: '68', sourceType: 'existing' });
  h.instance.componentDidUpdate();
  assert.equal(h.actions.length, 1);
  assert.equal(h.instance.render(), null);
  assert.deepEqual(JSON.parse(JSON.stringify(h.actions[0].destination)), {
    pathname: '/team/team-a/region/region-a/apps/68/overview', query: { type: 'vm-create', source_type: 'existing' }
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

test('cancelling the shared form calls the caller without creating an application', () => {
  let cancelled = 0;
  const h = harness({ onCancel: () => cancelled++ });
  h.instance.render().props.onCancel();
  assert.equal(cancelled, 1);
  assert.deepEqual(h.actions, []);
});
