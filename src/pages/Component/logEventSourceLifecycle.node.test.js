const assert = require('assert');
const fs = require('fs');
const path = require('path');

const logSource = fs.readFileSync(path.join(__dirname, 'log.js'), 'utf8');

// EventSource identity, heartbeat recovery, and replay reconciliation are
// exercised through the actual component in runtimeLogConnection.node.test.js.

const errorBody = logSource.match(
  /\.onerror = \(error\) => \{([\s\S]*?)\n    \};/
);
assert.ok(errorBody, 'component log EventSources should define an error handler');
assert.ok(
  !/closeEventSource|closeAllEventSources/.test(errorBody[1]),
  'EventSource errors should keep the connection available for native reconnection'
);

assert.ok(
  /onChangeCascader = value => \{[\s\S]*?if \(value && value\.length > 1\)[\s\S]*?this\.closeAllEventSources\(\);[\s\S]*?this\.fetchContainerLog\(\);/.test(
    logSource
  ),
  'selecting one container should close every all-container EventSource'
);

assert.ok(
  /if \(value && value\.length > 1\)[\s\S]*?this\.closeTimer\(\);[\s\S]*?this\.closeAllEventSources\(\);/.test(
    logSource
  ) &&
    /closeTimer = \(\) => \{[\s\S]*?this\.timer = null;/.test(logSource),
  'switching containers should cancel and clear the previous HTTP refresh timer'
);

assert.ok(
  /componentWillUnmount\(\) \{[\s\S]*?this\.unmounted = true;[\s\S]*?this\.closeAllEventSources\(\);[\s\S]*?this\.closeTimer\(\);/.test(
    logSource
  ),
  'unmounting the component log page should clean up streams and its container timer'
);

assert.ok(
  /closeEventSource\(podsName\) \{[\s\S]*?eventSource\.onopen = null;[\s\S]*?eventSource\.onmessage = null;[\s\S]*?eventSource\.onerror = null;[\s\S]*?eventSource\.close\(\);[\s\S]*?delete this\.runtimeLogReplayBudgets\[podsName\]/.test(
    logSource
  ),
  'closing a pod stream should detach callbacks and discard only its replay budget'
);

// Stateful discovery, late responses, and filtering/replay are exercised by
// runtimeLogConnection.node.test.js rather than source-shape assertions.
console.log('component log EventSource lifecycle assertions passed');
