const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const React = require('react');
const babel = require('@umijs/deps/compiled/babel/core');

const filename = path.join(__dirname, 'index.js');
const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
  filename,
  babelrc: false,
  configFile: false,
  presets: [
    [require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
    require('@umijs/deps/compiled/babel/preset-react').default
  ],
  plugins: [
    [require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
    [require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]
  ]
});
const exportsObject = {};
const Collapse = () => null;
Collapse.Panel = () => null;
vm.runInNewContext(code, {
  exports: exportsObject,
  setTimeout: () => 1,
  clearInterval: () => {},
  require: name => {
    if (name === 'react') return React;
    if (name === 'dva') return { connect: () => Component => Component };
    if (name === 'antd') return { Collapse, Button: 'button' };
    if (name === '../Result') return () => null;
    if (name === '@/utils/intl') return { formatMessage: ({ id }) => id };
    if (name === '@/utils/global') return { getCurrEnterpriseId: () => 'enterprise' };
    return {};
  }
}, { filename });

function harness(regionNames = ['first', 'last']) {
  const requests = [];
  const component = new exportsObject.default({ dispatch: action => requests.push(action) });
  component.setState = update => {
    const patch = typeof update === 'function' ? update(component.state) : update;
    component.state = { ...component.state, ...patch };
  };
  component.state.clusters = regionNames.map(region_name => ({ region_name, updateInfo: [] }));
  component.cyclicQueryUpdateInfo();
  return {
    respond(regionName, statuses) {
      requests.find(action => action.payload.region_name === regionName).callback({
        list: statuses.map((status, index) => ({ name: index === 0 ? 'rbd-app-ui' : 'rbd-api', status }))
      });
    },
    get title() { return component.render().props.children[0].props.title; }
  };
}

const pendingTitle = 'platformUpgrade.EscalationState.updataing';
const successTitle = 'platformUpgrade.EscalationState.updatasuccess';

for (const status of ['Upgrading', 'Failed']) {
  for (const incompleteRegion of ['first', 'last']) {
    test(`${incompleteRegion} cluster ${status} prevents overall success regardless of response order`, () => {
      const h = harness();
      const completedRegion = incompleteRegion === 'first' ? 'last' : 'first';
      h.respond(incompleteRegion, ['Completed', status]);
      h.respond(completedRegion, ['Completed', 'Completed']);
      assert.equal(h.title, pendingTitle);
      h.respond(incompleteRegion, ['Completed', 'Completed']);
      assert.equal(h.title, successTitle);
    });
  }
}

test('clusters without a status response or with an empty component list remain pending', () => {
  const h = harness();
  h.respond('last', ['Completed']);
  assert.equal(h.title, pendingTitle);
  h.respond('first', []);
  assert.equal(h.title, pendingTitle);
  h.respond('first', ['Completed']);
  assert.equal(h.title, successTitle);
});

test('an empty cluster list cannot report overall success', () => {
  assert.equal(harness([]).title, pendingTitle);
});
