const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const babel = require('@umijs/deps/compiled/babel/core');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function createPage({ deferContainerLogs = false } = {}) {
  const filename = path.join(__dirname, 'log.js');
  const code = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    presets: [
      [require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }],
      require('@umijs/deps/compiled/babel/preset-react').default
    ],
    plugins: [
      [require('@umijs/deps/compiled/babel/plugin-proposal-decorators').default, { legacy: true }],
      require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default
    ]
  }).code;
  const sources = [];
  const timers = new Map();
  const pending = [];
  let requests = 0;
  class EventSource {
    static CLOSED = 2;
    constructor() { sources.push(this); }
    close() { this.closed = true; }
  }
  const Status = ({ id }) => React.createElement('span', null, id);
  const Input = Object.assign(() => React.createElement('input'), { Search: () => React.createElement('input') });
  const importModule = name => {
    if (name === 'react') return React;
    if (name === 'dva') return { connect: () => Component => Component };
    if (name === 'antd') return { Button: 'button', Cascader: 'select', Select: { Option: 'option' }, Input };
    if (name === 'umi') return { FormattedMessage: Status };
    if (name === '@/utils/intl') return { formatMessage: ({ id }) => id };
    if (name.endsWith('/app')) return { __esModule: true, default: { canManageAppLog: () => true }, getContainerLog: () => {
      requests++;
      if (deferContainerLogs) return new Promise(resolve => pending.push(resolve));
      return Promise.resolve({ status_code: 200, response_data: 'a container log' });
    } };
    if (name.endsWith('/global')) return { __esModule: true, default: { getCurrTeamName: () => 'team' } };
    if (name === './runtimeLogReplayHelpers') return require('./runtimeLogReplayHelpers');
    return { __esModule: true, default: {} };
  };
  const module = { exports: {} };
  new Function('module', 'exports', 'require', 'EventSource', 'setTimeout', 'clearTimeout', 'console', code)(
    module, module.exports, importModule, EventSource,
    callback => { const id = timers.size + 1; timers.set(id, callback); return id; }, id => timers.delete(id),
    { error() {} }
  );
  const page = new module.exports.default({ appAlias: 'service', teamName: 'team', regionName: 'region' });
  page.setState = (next, callback) => { page.state = { ...page.state, ...(typeof next === 'function' ? next(page.state) : next) }; if (callback) callback(); };
  page.state.instances = [{ pod_name: 'pod-a' }, { pod_name: 'pod-b' }];
  return { page, sources, timers, pending, requests: () => requests,
    header: () => renderToStaticMarkup(page.render().props.children[0]) };
}

test('status follows every pod connection and recovers after reconnect', () => {
  const f = createPage();
  f.page.initializeEventSources(f.page.state.instances, 100);
  assert.match(f.header(), /tab.log.connecting/);
  f.sources[0].onopen();
  assert.match(f.header(), /tab.log.connecting/);
  f.sources[1].onopen();
  assert.match(f.header(), /tab.log.streaming/);
  f.sources[0].onerror();
  assert.match(f.header(), /tab.log.reconnecting/);
  f.sources[0].onopen();
  assert.match(f.header(), /tab.log.streaming/);
});

test('pause and container changes cannot reopen streams until resumed', async () => {
  const f = createPage();
  f.page.initializeEventSources(f.page.state.instances, 100);
  const lateOpen = f.sources[0].onopen;
  f.page.handleStop();
  lateOpen();
  assert.match(f.header(), /tab.log.paused/);
  assert.ok(f.sources.every(source => source.closed));
  f.page.onChangeCascader(['实例：pod-a', '容器：main']);
  assert.equal(f.requests(), 0);
  f.page.handleStart();
  await Promise.resolve();
  assert.equal(f.requests(), 1);
  assert.equal(Object.keys(f.page.eventSources).length, 0);
  assert.match(f.header(), /tab.log.refresh/);
  f.page.handleStop();
  assert.equal(f.timers.size, 0);
  f.page.onChangeCascader(['全部日志']);
  assert.equal(f.sources.length, 2);
});

test('unmount and replaced streams ignore queued callbacks', () => {
  const f = createPage();
  f.page.initializeEventSources(f.page.state.instances, 100);
  const oldError = f.sources[0].onerror;
  f.page.initializeEventSources([{ pod_name: 'pod-a' }], 100);
  f.sources[2].onopen();
  oldError();
  assert.match(f.header(), /tab.log.streaming/);
  const lateOpen = f.sources[2].onopen;
  f.page.componentWillUnmount();
  lateOpen();
  assert.equal(Object.keys(f.page.eventSources).length, 0);
  assert.equal(f.timers.size, 0);
});

test('permanently closed connections are not presented as retrying', () => {
  const f = createPage();
  f.page.initializeEventSources([{ pod_name: 'pod-a' }], 100);
  f.sources[0].readyState = 2;
  f.sources[0].onerror();
  assert.match(f.header(), /tab.log.disconnected/);
});

test('resuming a container ignores the previous request even when it returns last', async () => {
  const f = createPage({ deferContainerLogs: true });
  f.page.onChangeCascader(['实例：pod-a', '容器：main']);
  f.page.handleStop();
  f.page.handleStart();
  assert.equal(f.pending.length, 2);
  f.pending[1]({ status_code: 200, response_data: 'new logs' });
  await Promise.resolve();
  assert.deepEqual(f.page.state.containerLog, ['new logs']);
  f.pending[0]({ status_code: 200, response_data: 'old logs' });
  await Promise.resolve();
  assert.deepEqual(f.page.state.containerLog, ['new logs']);
  assert.equal(f.timers.size, 1);
});

test('switching away and back ignores requests from the previous selection', async () => {
  const f = createPage({ deferContainerLogs: true });
  f.page.onChangeCascader(['实例：pod-a', '容器：main']);
  f.page.onChangeCascader(['实例：pod-b', '容器：main']);
  f.page.onChangeCascader(['实例：pod-a', '容器：main']);
  f.pending[2]({ status_code: 200, response_data: 'current selection' });
  await Promise.resolve();
  f.pending[0]({ status_code: 200, response_data: 'previous selection' });
  f.pending[1]({ status_code: 200, response_data: 'other pod' });
  await Promise.resolve();
  assert.deepEqual(f.page.state.containerLog, ['current selection']);
  assert.equal(f.timers.size, 1);
});

test('filtering pauses the stream and resuming clears the filter and updates the indicator', () => {
  const f = createPage();
  f.page.state.logs = ['error first', 'info second'];
  f.page.initializeEventSources(f.page.state.instances, 100);
  f.sources.forEach(source => source.onopen());
  f.sources[0].onmessage({ data: 'error buffered' });
  f.sources[0].onmessage({ data: 'info buffered' });
  f.page.onFinish('error');
  assert.ok(f.sources.every(source => source.closed));
  assert.match(f.header(), /tab.log.paused/);
  assert.match(f.header(), /tab.log.startPushing/);
  assert.doesNotMatch(f.header(), /tab.log.push</);
  assert.equal(f.page.state.logs.length, 2);
  assert.ok(f.page.state.logs.every(line => line.includes('error')));
  assert.equal(f.timers.size, 0);
  f.page.handleStart();
  assert.equal(f.page.state.filter, '');
  f.sources.filter(source => !source.closed).forEach(source => source.onopen());
  assert.match(f.header(), /tab.log.streaming/);
  assert.match(f.header(), /tab.log.push/);
  assert.doesNotMatch(f.header(), /tab.log.paused/);
});

test('container filters use the selected container and stop its pending polling', async () => {
  const f = createPage();
  f.page.state.pod_name = 'pod-a';
  f.page.state.container_name = 'main';
  f.page.state.logs = ['error from another view'];
  f.page.state.containerLog = ['error from selected container', 'info from selected container'];
  f.page.hanleTimer();
  f.page.onFinish('error');
  assert.equal(f.page.state.containerLog.length, 1);
  assert.match(f.page.state.containerLog[0].replace(/\x1b\[[0-9;]*m/g, ''), /error from selected container/);
  assert.match(f.header(), /tab.log.paused/);
  assert.match(f.header(), /tab.log.startPushing/);
  assert.equal(f.timers.size, 0);
  f.page.handleStart();
  await Promise.resolve();
  assert.deepEqual(f.page.state.containerLog, ['a container log']);
  assert.equal(f.page.state.filter, '');
  assert.match(f.header(), /tab.log.refresh/);
});
