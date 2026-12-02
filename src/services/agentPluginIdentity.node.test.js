const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { isIndependentAgentPlugin } = require('../utils/agentPagePolicy');

function client(initialCache = {}) {
  const storage = new Map(Object.entries(initialCache));
  const source = fs.readFileSync(require.resolve('./agent'), 'utf8').replace(/^import .+;\r?\n/gm, '').replace(/export /g, '');
  const sandbox = { module: { exports: {} }, agentPayload: {}, agentStream: {}, isIndependentAgentPlugin,
    window: { sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } } };
  vm.runInNewContext(source + '\nmodule.exports = { cacheCopilotPluginNameFromList, readCachedCopilotPluginName };', sandbox);
  return sandbox.module.exports;
}

test('Agent service accepts only rainbond-agent real names and architecture variants', () => {
  const api = client();
  assert.equal(api.cacheCopilotPluginNameFromList([{ name: 'rainbond-copilot' }]), '');
  assert.equal(api.cacheCopilotPluginNameFromList([{ name: 'rainbond-copilot-ARM64' }]), '');
  assert.equal(api.cacheCopilotPluginNameFromList([{ name: 'rainbond-agent-ARM64' }]), 'rainbond-agent-ARM64');
  assert.equal(api.cacheCopilotPluginNameFromList([{ name: 'rainbond-agent', installed: false }]), '');
});

test('retired plugin cache values are never used as a backend destination', () => {
  const api = client({ rainbond_ui_copilot_plugin_name_v1: 'rainbond-copilot', rainbond_ui_agent_plugin_name_v2: 'rainbond-copilot' });
  assert.equal(api.readCachedCopilotPluginName(), '');
  const current = client({ rainbond_ui_agent_plugin_name_v2: 'rainbond-agent-AMD64' });
  assert.equal(current.readCachedCopilotPluginName(), 'rainbond-agent-AMD64');
});
