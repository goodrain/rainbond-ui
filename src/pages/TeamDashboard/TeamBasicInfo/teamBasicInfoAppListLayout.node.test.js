const assert = require('assert');
const fs = require('fs');
const path = require('path');

const jsSource = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const lessSource = fs.readFileSync(path.join(__dirname, 'index.less'), 'utf8');

assert.ok(
  /\.teamHotAppItem\s*\{[\s\S]*?border-radius:\s*var\(--rbd-radius-xl,\s*16px\);[\s\S]*?box-shadow:\s*var\(--rbd-shadow-surface\);/m.test(
    lessSource
  ),
  'app cards should use Design System 1.0 16px floating white surface styling'
);

assert.ok(
  !/className=\{styles\.appStatusBar\}/.test(jsSource),
  'app cards should not render the legacy thick colored top status bar'
);

assert.ok(
  !/teamHotAppItemEmpty/.test(jsSource),
  'app list should not render fake empty placeholder cards'
);

assert.ok(
  /renderListView\s*=/.test(jsSource) && /viewModeSwitch/.test(jsSource),
  'app management should support grid/list view switching'
);

assert.ok(
  /data-testid="rbd-app-create-btn"/.test(jsSource) && /this\.onJumpToWizard\(\)/.test(jsSource),
  'app management should keep the create application entry wired to CreateStudio'
);

assert.ok(
  /className=\{styles\.appCardHeaderRight\}[\s\S]*?className=\{styles\.appCardStatus\}/.test(jsSource),
  'app status pill should remain in the card header right area'
);

assert.ok(
  /renderAppRuntimeButton\s*=\s*item\s*=>[\s\S]*?<Button className=\{styles\.appActionButton\}/.test(jsSource),
  'runtime start/stop action should be preserved'
);

assert.ok(
  /访问/.test(jsSource) && /管理/.test(jsSource),
  'visit and manage actions should be preserved'
);

assert.ok(
  /emptyCardIsland/.test(jsSource) && /清除搜索/.test(jsSource),
  'empty state should distinguish zero search results from empty workspace'
);

console.log('team basic info Design System 1.0 layout tests passed');
