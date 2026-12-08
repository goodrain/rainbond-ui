const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const babel = require('@umijs/deps/compiled/babel');
const helpers = require('./eventLogStreamHelpers');

// Execute the real component, including its event callbacks and rendered text.
const source = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const compiled = babel.core().transformSync(source, {
  configFile: false,
  babelrc: false,
  presets: [
    [babel.presetEnv(), { targets: { node: 'current' }, modules: 'commonjs' }],
    babel.presetReact()
  ],
  plugins: [
    [babel.pluginProposalDecorators(), { legacy: true }],
    [babel.pluginProposalClassProperties(), { loose: true }]
  ]
}).code;

class FakeEventSource {
  static CLOSED = 2;
  constructor() {
    this.readyState = 0;
    this.listeners = {};
    FakeEventSource.latest = this;
  }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  close() { this.closed = true; }
}
const runtime = { exports: {} };
const wrap = tag => ({ children, onClick, ...props }) => React.createElement(tag, { onClick }, children);
const translations = {
  'eventLog.connection.connecting': 'Connecting to live logs',
  'eventLog.connection.connected': 'Live logs connected',
  'eventLog.connection.reconnecting': 'Reconnecting live logs',
  'eventLog.connection.disconnected': 'Live logs disconnected',
  'eventLog.connection.retry': 'Reconnect logs'
};
vm.runInNewContext(compiled, {
  exports: runtime.exports,
  EventSource: FakeEventSource,
  require(name) {
    if (name === 'react') return React;
    if (name === 'antd') return { Button: wrap('button'), Modal: wrap('section') };
    if (name === 'dva') return { connect: () => Component => Component };
    if (name === 'umi') return { formatMessage: ({ id }) => translations[id] || id };
    if (name.endsWith('eventLogStreamHelpers')) return helpers;
    if (name.endsWith('utils/global')) return { getCurrRegionName: () => 'region', getCurrTeamName: () => 'team' };
    if (name.endsWith('/Ansi')) return wrap('span');
    if (name.endsWith('.less')) return {};
    return {};
  }
});
const LogShow = runtime.exports.default;
const component = new LogShow({ EventID: 'build-event', showEventStream: true });
component.setState = function(update, callback) {
  this.state = { ...this.state, ...(typeof update === 'function' ? update(this.state) : update) };
  if (callback) callback();
};
const html = () => renderToStaticMarkup(component.render());
component.openEventStream();
assert.ok(html().includes('Connecting to live logs'));
const first = FakeEventSource.latest;
first.onopen();
assert.ok(html().includes('Live logs connected'));
first.onerror();
assert.ok(html().includes('Reconnecting live logs'));
assert.strictEqual(component.state.status, null, 'log errors must not invent a failed build result');
first.onopen();
assert.ok(html().includes('Live logs connected'));
first.readyState = FakeEventSource.CLOSED;
first.onerror();
assert.ok(html().includes('Live logs disconnected'));
assert.ok(html().includes('Reconnect logs'));
component.openEventStream();
const second = FakeEventSource.latest;
assert.ok(first.closed);
first.onerror();
assert.ok(html().includes('Connecting to live logs'), 'stale source changed the new connection');
second.onopen();
second.onmessage({ data: JSON.stringify({ message: 'registry returned status 503; no progress', time: '2026-12-08T01:00:00Z' }) });
component.state.dynamic = false;
assert.ok(html().includes('registry returned status 503; no progress'), 'ordinary historical diagnostics were mistaken for progress JSON');
second.onmessage({ data: JSON.stringify({ step: 'callback', status: 'failure', message: 'build failed' }) });
assert.ok(second.closed);
assert.ok(!html().includes('Live logs connected'), 'completed builds must not show a live connection');
const before = component.state;
component.componentWillUnmount();
second.onerror();
assert.strictEqual(component.state, before, 'late event updated an unmounted component');
console.log('event log connection behavior passed');
