const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const parser = require('@babel/parser');
function modal() {
  const source = fs.readFileSync(`${__dirname}/index.js`, 'utf8');
  const declaration = parser.parse(source, { sourceType: 'module', plugins: ['jsx', 'classProperties', 'decorators-legacy'] })
    .program.body.find(node => node.type === 'ExportNamedDeclaration' && node.declaration && node.declaration.id && node.declaration.id.name === 'ListingModal').declaration;
  const methods = declaration.body.body.filter(node => node.key && ['changeMarket', 'componentWillUnmount'].includes(node.key.name))
    .map(node => source.slice(node.start, node.end)).join('\n');
  const Target = vm.runInNewContext(`class Target { ${methods} }; Target`);
  const item = new Target(), actions = [];
  item.alive = true; item.ticket = 0; item.state = { appId: 'old' };
  item.setState = patch => Object.assign(item.state, patch);
  item.props = { scope: {}, dispatch: action => actions.push(action) };
  return { item, actions };
}
test('switching markets clears the old target and ignores an out-of-order response', () => {
  const { item, actions } = modal();
  item.changeMarket('first'); assert.equal(item.state.appId, undefined);
  item.changeMarket('second');
  actions[0].callback({ items: [{ id: 'wrong-market' }] });
  assert.equal(item.state.templates.length, 0);
  actions[1].callback({ items: [{ id: 'right-market' }] });
  assert.equal(item.state.templates[0].id, 'right-market');
  assert.equal(item.state.templatesLoading, false);
});
test('a closed publication dialog ignores pending target reads', () => {
  const { item, actions } = modal(); item.changeMarket('market'); item.componentWillUnmount();
  actions[0].callback({ items: [{ id: 'late' }] });
  assert.equal(item.state.templates.length, 0);
});
