const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { normalizeComponentTabTarget } = require('./componentTabHelpers');

const normalComponent = { service: { extend_method: 'stateless_multiple' } };
const vmComponent = { service: { extend_method: 'vm' } };
const kbComponent = { service: { extend_method: 'kubeblocks_component' } };

assert.deepStrictEqual(
  normalizeComponentTabTarget('port', '', normalComponent, false),
  { tab: 'port', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('network', '', normalComponent, false),
  { tab: 'port', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('relation', '', normalComponent, false),
  { tab: 'relation', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('mnt', '', normalComponent, false),
  { tab: 'environmentConfiguration', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('environmentConfiguration', '', normalComponent, false),
  { tab: 'environmentConfiguration', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('resource', '', normalComponent, false),
  { tab: 'setting', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('setting', '', normalComponent, false),
  { tab: 'setting', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'port', normalComponent, false),
  { tab: 'port', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'relation', normalComponent, false),
  { tab: 'relation', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'mnt', normalComponent, false),
  { tab: 'environmentConfiguration', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'resource', normalComponent, false),
  { tab: 'setting', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'setting', normalComponent, false),
  { tab: 'setting', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'plugin', normalComponent, false),
  { tab: 'overview', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('monitor', '', normalComponent, false),
  { tab: 'overview', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('plugin', '', normalComponent, false),
  { tab: 'overview', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('resource', '', vmComponent, false),
  { tab: 'setting', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('overview', '', kbComponent, false),
  { tab: 'databaseOverview', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'port', kbComponent, false),
  { tab: 'port', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('advancedSettings', 'parameter', kbComponent, false),
  { tab: 'parameter', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('port', '', normalComponent, true),
  { tab: 'port', section: '' }
);
assert.deepStrictEqual(
  normalizeComponentTabTarget('rainbond-observability', '', normalComponent, false),
  { tab: 'rainbond-observability', section: '' }
);

const drawerSource = fs.readFileSync(
  path.join(__dirname, '../../components/SlidePanel/components/components.js'),
  'utf8'
);
assert.ok(
  /key:\s*'environmentConfiguration'/.test(drawerSource) &&
    /key:\s*'port'/.test(drawerSource) &&
    /key:\s*'relation'/.test(drawerSource) &&
    /key:\s*'setting'/.test(drawerSource),
  'component drawer should expose the 7 flat top-level tabs'
);
assert.ok(
  !/key:\s*'mnt'/.test(drawerSource) &&
    !/key:\s*'resource'/.test(drawerSource) &&
    !/key:\s*'network'/.test(drawerSource) &&
    !/key:\s*'advancedSettings'/.test(drawerSource),
  'component drawer should not render legacy mnt/resource/network/advancedSettings tabs'
);

console.log('componentTabHelpers 7-tab tests passed');
