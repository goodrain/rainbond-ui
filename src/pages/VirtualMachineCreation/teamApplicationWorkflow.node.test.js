const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const React = require('react');
const babel = require('@umijs/deps/compiled/babel/core');
const filename = path.join(__dirname, 'Workflow.js');
const code = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
  filename, babelrc: false, configFile: false,
  presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
    require('@umijs/deps/compiled/babel/preset-react').default],
  plugins: [[require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
    [require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]]
}).code;
const Box = ({ children }) => React.createElement('div', null, children);
Box.Step = Box.Item = Box.Option = Box;
const values = { cpu: 4, memory: 8, disk: 80, disk_volume_type: 'pool-a' };
const source = extra => ({ service_cname: 'migration-vm', k8s_component_name: 'migration-vm',
  group_name: 'migration target', k8s_app: 'migration-target', source_type: 'url',
  vm_url: 'https://example.invalid/disk.vmdk', format: 'vmdk', ...extra });

function harness({ application, allowed = true, fixedGroup = application, dispatch } = {}) {
  const scope = { team: 'team-a', region: 'region-a', application };
  const actions = [], collectors = [], warnings = [], exported = {};
  const permissions = { canCreate: allowed };
  let mapping, canceled = 0;
  vm.runInNewContext(code, { exports: exported, require(name) {
    if (name === 'react') return React;
    if (name === 'dva') return { connect: map => { mapping = map; return Component => Component; } };
    if (name === 'dva/router') return { routerRedux: { push: destination => ({ type: 'navigate', destination }) } };
    if (name === 'antd') return { message: { warning: key => warnings.push(key) },
      Alert: Box, Button: Box, Descriptions: Box, Empty: Box, Select: Box, Spin: Box, Steps: Box };
    if (name === '@/utils/global') return { getCurrTeamName: () => scope.team,
      getCurrRegionName: () => scope.region, getAppID: () => scope.application };
    if (name.endsWith('/newRole')) return { queryPermissionsInfo: (data, module) =>
      module === 'team_app_create' ? { isAccess: data && data.canCreate } : { isCreate: true, isConstruct: true } };
    if (name.endsWith('/vmCreationEntry')) return require('../Create/vmCreationEntry');
    if (name.endsWith('/vmCreationStorage')) return require('../../utils/vmCreationStorage');
    if (name.endsWith('/vmLoginCredentials')) return require('../../utils/vmLoginCredentials');
    if (name === '@/utils/vmQuickStart') return require('../../utils/vmQuickStart');
    if (name === './messages') return { t: key => key };
    if (name === './CreateVm') return Box;
    return {};
  } }, { filename });
  const instance = new exported.VmCreateWorkflow({ teamName: scope.team, regionName: scope.region,
    groupId: fixedGroup, currentTeamPermissionsInfo: { team: permissions },
    sourceSummary: { name: 'migration-vm' }, isSourceScopeCurrent: () => true,
    collectSourcePayload: callback => collectors.push(callback), onCancel: () => { canceled += 1; },
    dispatch: action => { actions.push(action); return dispatch && dispatch(action); } });
  instance.setState = update => { instance.state = { ...instance.state,
    ...(typeof update === 'function' ? update(instance.state) : update) }; };
  instance.componentDidMount();
  const storage = actions.find(action => action.type === 'createApp/fetchVMCreationStorage');
  storage.callback({ status: 'ready', options: [{ value: 'pool-a', label: 'Pool A' }] });
  return { instance, actions, collectors, warnings, scope, permissions, mapping,
    canceled: () => canceled, storage, groups: () => actions.filter(action => action.type === 'application/addGroup'),
    creates: () => actions.filter(action => action.type === 'createApp/createVirtualMachineWorkflow') };
}

function collect(h, data = source(), options = {}) {
  h.instance.create(values); h.collectors.at(-1)(data, options);
}

test('team configuration and cancel do not create an application; empty route IDs share one read scope', () => {
  const h = harness();
  assert.equal(h.storage.isActive(), true);
  h.scope.application = '';
  assert.equal(h.storage.isActive(), true);
  assert.equal(h.instance.state.creationStorage.status, 'ready');
  assert.equal(h.groups().length, 0); assert.equal(h.creates().length, 0);
  h.instance.props.onCancel(); h.instance.componentWillUnmount();
  assert.equal(h.canceled(), 1); assert.equal(h.groups().length, 0);
});

test('the connected workflow receives the live team creation permissions', () => {
  const h = harness();
  assert.equal(typeof h.mapping, 'function');
  const permissions = { team: { canCreate: true } };
  assert.equal(h.mapping({ teamControl: { currentTeamPermissionsInfo: permissions } }).currentTeamPermissionsInfo, permissions);
});

test('final team creation waits for collection and creates one application before the VM', () => {
  const h = harness();
  h.instance.create(values); h.instance.create(values);
  assert.equal(h.collectors.length, 1); assert.equal(h.groups().length, 0);
  h.collectors[0](source()); h.collectors[0](source()); h.instance.create(values);
  assert.equal(h.groups().length, 1); assert.equal(h.creates().length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(h.groups()[0].payload)), {
    team_name: 'team-a', region_name: 'region-a', group_name: 'migration target', k8s_app: 'migration-target', note: ''
  });
  h.groups()[0].callback({ group_id: 901 }); h.groups()[0].callback({ group_id: 902 });
  assert.equal(h.creates().length, 1); assert.equal(String(h.creates()[0].payload.group_id), '901');
  assert.equal(h.creates()[0].isActive(), true);
  assert.equal(h.scope.application, undefined, 'creating a group cannot change the route scope');
});

test('native default application naming reaches the existing addGroup API', () => {
  const h = harness(); collect(h, source({ group_name: '', k8s_app: 'migration-vm' }));
  assert.equal(h.groups()[0].payload.group_name, 'migration-vm');
  assert.equal(h.groups()[0].payload.k8s_app, 'migration-vm');
});

test('fixed application creation skips addGroup and rejects a conflicting collected group', () => {
  const h = harness({ application: '68' }); collect(h, source({ group_id: 68 }));
  assert.equal(h.groups().length, 0); assert.equal(String(h.creates()[0].payload.group_id), '68');
  const changed = harness({ application: '68' }); collect(changed, source({ group_id: '99' }));
  assert.equal(changed.groups().length, 0); assert.equal(changed.creates().length, 0);
});

test('denied team permission, invalid storage and canceled collection cannot create an application', () => {
  const denied = harness({ allowed: false }); collect(denied);
  assert.equal(denied.groups().length, 0); assert.equal(denied.creates().length, 0);
  const invalid = harness(); invalid.instance.create({ ...values, disk_volume_type: 'unknown' });
  assert.equal(invalid.collectors.length, 0); assert.equal(invalid.groups().length, 0);
  const canceled = harness(); collect(canceled, null);
  assert.equal(canceled.groups().length, 0); assert.equal(canceled.instance.state.quickStartSubmitting, false);
});

test('a late source callback after a team change or unmount cannot create resources', () => {
  for (const change of [h => { h.scope.team = 'other'; }, h => h.instance.componentWillUnmount(),
    h => { h.instance.props.isSourceScopeCurrent = () => false; }]) {
    const h = harness(); h.instance.create(values); change(h); h.collectors[0](source());
    assert.equal(h.groups().length, 0); assert.equal(h.creates().length, 0);
  }
});

test('scope changes, source replacement and permission revocation invalidate pending group completion', () => {
  for (const change of [h => { h.scope.region = 'other'; }, h => h.instance.componentWillUnmount(),
    h => { h.permissions.canCreate = false; }, h => { h.instance.props.sourceSummary = { name: 'another' }; },
    h => { h.instance.props.isSourceScopeCurrent = () => false; }]) {
    const h = harness(); collect(h); change(h); h.groups()[0].callback({ group_id: 901 });
    assert.equal(h.creates().length, 0);
  }
});

test('application failure or malformed success unlocks explicit retry and ignores the old callback', () => {
  for (const fail of [request => request.handleError(), request => request.callback({}),
    request => request.callback({ group_id: '../901' })]) {
    const h = harness(); collect(h); const first = h.groups()[0]; fail(first);
    assert.equal(h.instance.state.quickStartSubmitting, false); assert.equal(h.creates().length, 0);
    collect(h); assert.equal(h.groups().length, 2);
    first.callback({ group_id: 900 }); assert.equal(h.creates().length, 0);
    h.groups()[1].callback({ group_id: 901 }); assert.equal(h.creates().length, 1);
  }
});

test('settled group dispatch without a callback and synchronous dispatch failure release submission', async () => {
  for (const dispatch of [action => action.type === 'application/addGroup' ? Promise.resolve() : undefined,
    action => { if (action.type === 'application/addGroup') throw new Error('fixed failure'); }]) {
    const h = harness({ dispatch }); collect(h); await Promise.resolve();
    assert.equal(h.instance.state.quickStartSubmitting, false); assert.equal(h.creates().length, 0);
  }
});

test('password binding follows confirmed group creation without reading or retaining the closure', () => {
  const h = harness(); const bound = []; let reads = 0;
  const options = { passwordBootstrapSupported: true, bindReadCredentials: id => {
    bound.push(String(id)); return () => { reads += 1; return {}; };
  } };
  collect(h, source(), options); assert.equal(bound.length, 0);
  h.groups()[0].callback({ group_id: 901 });
  assert.deepEqual(bound, ['901']); assert.equal(reads, 0);
  assert.equal(typeof h.creates()[0].readCredentials, 'function');
  assert.equal(h.creates()[0].payload.login_password, undefined);
  assert.equal(JSON.stringify(h.instance.state).includes('bindReadCredentials'), false);
});

test('manual retry after VM create failure reuses its application and recollects the native form', () => {
  const h = harness(); collect(h); h.groups()[0].callback({ group_id: 901 });
  h.creates()[0].callback({ status: 'failed', stage: 'create', error: 'quickStartCreateFailed', groupId: '901' });
  h.instance.retryQuickStart();
  assert.equal(h.collectors.length, 2);
  h.collectors[1](source()); assert.equal(h.groups().length, 1); assert.equal(h.creates().length, 2);
  assert.equal(String(h.creates()[1].payload.group_id), '901');
  assert.equal(h.creates()[1].payload.disk_volume_type, 'pool-a');
});

test('changing the advanced application intent does not reuse an unrelated created group', () => {
  const h = harness(); collect(h); h.groups()[0].callback({ group_id: 901 });
  h.creates()[0].callback({ status: 'failed', stage: 'create', error: 'quickStartCreateFailed', groupId: '901' });
  h.instance.create(values); h.collectors[1](source({ group_name: 'other target', k8s_app: 'other-target' }));
  assert.equal(h.groups().length, 2);
  h.groups()[1].callback({ group_id: 902 }); assert.equal(String(h.creates()[1].payload.group_id), '902');
});


test('storage must still be valid after native collection and before starting the VM', () => {
  const beforeGroup = harness(); beforeGroup.instance.create(values);
  beforeGroup.instance.state.creationStorage = { status: 'failed', options: [] };
  beforeGroup.collectors[0](source());
  assert.equal(beforeGroup.groups().length, 0); assert.equal(beforeGroup.creates().length, 0);
  const beforeVm = harness(); collect(beforeVm);
  beforeVm.instance.state.creationStorage = { status: 'failed', options: [] };
  beforeVm.groups()[0].callback({ group_id: 901 });
  assert.equal(beforeVm.creates().length, 0);
});

test('team routes cannot smuggle an existing group through the collected native payload', () => {
  for (const allowed of [true, false]) {
    for (const groupId of ['901', 901, 0, false, '../901']) {
      const h = harness({ allowed }); collect(h, source({ group_id: groupId }));
      assert.equal(h.groups().length, 0);
      assert.equal(h.creates().length, 0);
      assert.equal(h.instance.state.quickStartSubmitting, false);
    }
  }
});

test('unset native group fields still create a new application and reuse its internal receipt', () => {
  for (const groupId of [undefined, null, '']) {
    const h = harness(); collect(h, source({ group_id: groupId }));
    assert.equal(h.groups().length, 1); h.groups()[0].callback({ group_id: 901 });
    h.creates()[0].callback({ status: 'failed', stage: 'create', error: 'quickStartCreateFailed', groupId: '901' });
    h.instance.retryQuickStart(); h.collectors[1](source({ group_id: groupId }));
    assert.equal(h.groups().length, 1); assert.equal(h.creates().length, 2);
    assert.equal(String(h.creates()[1].payload.group_id), '901');
  }
});
