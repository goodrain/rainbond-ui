const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const dva = require('dva');
const { Provider } = require(require.resolve('react-redux', { paths: [require.resolve('dva')] }));
const { createStore } = require('redux');
const babel = require('@umijs/deps/compiled/babel/core');
const MenuContext = React.createContext();
const base = { name: 'rainbond-enterprise-base', enable_status: 'true', region_app_id: 'base', namespace: 'plugins' };
const disk = { ...base, name: 'rainbond-disk' };
const Select = ({ children }) => React.createElement('div', null, children);
Select.Option = ({ children }) => React.createElement('span', null, children);
const fixtures = {
  react: React,
  dva,
  'dva/router': { routerRedux: { push: value => value } },
  antd: { Select, Empty: () => React.createElement('p', null, 'unavailable') },
  '@/utils/intl': { formatMessage: ({ id }) => id },
  '../../layouts/MenuContext': { __esModule: true, default: MenuContext },
  '../../layouts/PageHeaderLayout': ({ children, extraContent }) => React.createElement('main', null, extraContent, children),
  '../../components/EnterprisePluginsPage': ({ regionName, type }) =>
    React.createElement('article', { 'data-region': regionName }, type),
  '../../utils/enterpriseDiskCleanup': require('../../utils/enterpriseDiskCleanup')
};
const filename = path.join(__dirname, 'index.js');
const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
  filename, babelrc: false, configFile: false,
  presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
    require('@umijs/deps/compiled/babel/preset-react').default],
  plugins: [[require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
    [require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]]
});
const box = { exports: {} };
new Function('require', 'module', 'exports', code)(name => {
  assert.ok(Object.hasOwn(fixtures, name), `Unexpected dependency ${name}`);
  return fixtures[name];
}, box, box.exports);

function render(pluginMap, reduxList, selected = 'rainbond') {
  const store = createStore(() => ({ global: { pluginsList: reduxList }, region: { cluster_info: {} } }));
  return renderToStaticMarkup(React.createElement(Provider, { store },
    React.createElement(MenuContext.Provider, { value: {
      enterprisePluginList: pluginMap,
      enterpriseClusters: Object.keys(pluginMap).map(region_name => ({ region_name, region_alias: region_name }))
    } }, React.createElement(box.exports.default, {
      match: { params: { eid: 'enterprise' } }, location: { search: `?regionName=${selected}` }
    }))));
}

test('the connected entry uses layout region snapshots after the global plugin list refreshes', () => {
  for (const reduxList of [[], [base, disk]]) {
    assert.match(render({ rainbond: [base, disk] }, reduxList), /data-region="rainbond">DiskCleanup/);
  }
});

test('region switching keeps the layout map and cluster labels while Redux contains a flat list', () => {
  assert.match(render({ first: [base, disk], second: [base, disk] }, [disk], 'second'),
    /data-region="second">DiskCleanup/);
});

test('a standalone alias and stale Redux entries cannot expose a bundled cleanup page', () => {
  assert.match(render({ standalone: [disk], oldBase: [base] }, [base, disk]), /unavailable/);
});
