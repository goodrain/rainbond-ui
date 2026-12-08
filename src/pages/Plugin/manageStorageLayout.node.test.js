const assert = require('assert');
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');

const source = fs.readFileSync(path.join(__dirname, 'manage.js'), 'utf8');
const ast = parser.parse(source, {
  sourceType: 'module',
  plugins: [
    'classProperties',
    'decorators-legacy',
    'dynamicImport',
    'jsx',
    'objectRestSpread'
  ]
});

function findStorageCard(node, listName, storageType) {
  if (!node || typeof node !== 'object') {
    return null;
  }

  if (
    node.type === 'JSXElement' &&
    node.openingElement &&
    node.openingElement.name &&
    node.openingElement.name.name === 'Card'
  ) {
    const cardSource = source.slice(node.start, node.end);
    if (
      cardSource.includes(`dataSource={${listName}}`) &&
      cardSource.includes(`this.showAddStorgeConfig('${storageType}')`)
    ) {
      return node;
    }
  }

  const values = Array.isArray(node) ? node : Object.values(node);
  for (const value of values) {
    const match = findStorageCard(value, listName, storageType);
    if (match) {
      return match;
    }
  }
  return null;
}

const files = findStorageCard(ast, 'configFileListData', 'config-file');
const volumes = findStorageCard(ast, 'persistentStorageListData', 'storage');
assert.ok(files, 'the configuration-file card should pair its table and create action');
assert.ok(volumes, 'the persistent-storage card should pair its table and create action');
assert.notStrictEqual(files, volumes, 'configuration files and volumes have separate cards');

assert.ok(
  source.includes('partitionPluginVersionConfig(data && data.list)') &&
    source.includes('buildStorageSavePayload({') &&
    source.includes('buildStorageDeletePayload({') &&
    source.includes('toStorageEditorData(data)'),
  'plugin management should use the tested storage transformations for read, save, edit, and delete'
);

console.log('plugin management storage layout tests passed');
