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
  const timerDelays = new Map();
  let nextTimer = 1;
  const pending = [];
  const podRequests = [];
  let requests = 0;
  class EventSource {
    static CLOSED = 2;
    constructor(url) { this.url = url; this.listeners = new Map(); sources.push(this); }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
    removeEventListener(name, callback) { if (this.listeners.get(name) === callback) this.listeners.delete(name); }
    heartbeat() { if (this.listeners.has('heartbeat')) this.listeners.get('heartbeat')({ data: 'alive' }); }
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
    (callback, delay) => { const id = nextTimer++; timers.set(id, callback); timerDelays.set(id, delay); return id; }, id => { timers.delete(id); timerDelays.delete(id); },
    { error() {} }
  );
  const page = new module.exports.default({
    appAlias: 'service', teamName: 'team', regionName: 'region',
    dispatch: action => podRequests.push(action)
  });
  page.setState = (next, callback) => { page.state = { ...page.state, ...(typeof next === 'function' ? next(page.state) : next) }; if (callback) callback(); };
  page.state.instances = [{ pod_name: 'pod-a' }, { pod_name: 'pod-b' }];
  return { page, sources, timers, timerDelays, pending, podRequests, requests: () => requests,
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
  f.page.initializeEventSources(f.page.state.instances, 100);
  f.sources.forEach(source => source.onopen());
  f.sources[0].onmessage({ data: 'error first' });
  f.sources[0].onmessage({ data: 'info second' });
  f.page.processBatchMessages();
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

test('resuming a filter restores unfiltered raw history including application ANSI colors', () => {
  const f = createPage();
  const raw = [
    '2026-12-01T09:00:00.000000001Z \x1b[31mGET error\x1b[0m',
    '2026-12-01T09:00:00.000000002Z INFO ready'
  ];
  f.page.initializeEventSources([{ pod_name: 'pod-a' }], 100);
  f.sources[0].onopen();
  raw.forEach(data => f.sources[0].onmessage({ data }));
  f.page.processBatchMessages();
  f.page.onFinish('GET');
  assert.equal(f.page.state.logs.length, 1);
  assert.ok(f.page.state.logs[0].includes('\x1b[33mGET\x1b[0m'));
  f.page.onFinish('INFO');
  assert.equal(f.page.state.logs.length, 1);
  assert.match(f.page.state.logs[0], /ready/);
  f.page.handleStart();
  assert.deepEqual(f.page.state.logs, raw);
});

test('filtered reconnect consumes replay per pod and retains logs produced while paused', () => {
  const f = createPage();
  const repeated = '2026-12-01T09:00:00.000000001Z GET repeated';
  const unmatched = '2026-12-01T09:00:00.000000002Z INFO ready';
  const paused = '2026-12-01T09:00:01.000000001Z GET produced while paused';
  const newer = '2026-12-01T09:00:02.000000001Z GET repeated';
  f.page.initializeEventSources(f.page.state.instances, 100);
  f.sources.forEach(source => source.onopen());
  f.sources[0].onmessage({ data: repeated });
  f.sources[0].onmessage({ data: repeated });
  f.sources[0].onmessage({ data: unmatched });
  f.sources[1].onmessage({ data: repeated });
  f.page.processBatchMessages();
  f.page.onFinish('GET');
  f.page.handleStart();
  const resumed = f.sources.slice(-2);
  resumed.forEach(source => source.onopen());
  [repeated, repeated, unmatched, paused].forEach(data => resumed[0].onmessage({ data }));
  resumed[1].onmessage({ data: repeated });
  resumed[1].onmessage({ data: newer });
  f.page.processBatchMessages();
  assert.deepEqual(f.page.state.logs, [repeated, repeated, unmatched, repeated, paused, newer]);
  f.page.handleStop();
  f.page.handleStart();
  const again = f.sources.slice(-2);
  again.forEach(source => source.onopen());
  [repeated, repeated, unmatched, paused].forEach(data => again[0].onmessage({ data }));
  [repeated, newer].forEach(data => again[1].onmessage({ data }));
  f.page.processBatchMessages();
  assert.deepEqual(f.page.state.logs, [repeated, repeated, unmatched, repeated, paused, newer]);
});

test('pod discovery respects pauses, filtered snapshots, and selected containers', () => {
  for (const mode of ['paused', 'filtered', 'container', 'streaming']) {
    const f = createPage();
    if (mode === 'paused') f.page.handleStop();
    if (mode === 'filtered') f.page.onFinish('GET');
    if (mode === 'container') f.page.state.pod_name = 'pod-a';
    f.page.fetchInstanceInfo();
    f.podRequests[0].callback({ list: { new_pods: [{ pod_name: 'pod-new', container: [] }] } });
    assert.equal(f.sources.length, mode === 'streaming' ? 1 : 0, mode);
  }
});

test('a late HTTP response after unmount cannot update logs or restart polling', async () => {
  const f = createPage({ deferContainerLogs: true });
  f.page.onChangeCascader(['实例：pod-a', '容器：main']);
  f.page.componentWillUnmount();
  f.pending[0]({ status_code: 200, response_data: 'obsolete response' });
  await Promise.resolve();
  assert.deepEqual(f.page.state.containerLog, []);
  assert.equal(f.timers.size, 0);
});

test('restarting while a batch is pending cannot append the buffered line twice', () => {
  const f = createPage();
  const raw = '2026-12-01T09:00:00.000000001Z GET buffered';
  f.page.state.instances = [{ pod_name: 'pod-a' }];
  f.page.initializeEventSources(f.page.state.instances, 100);
  f.sources[0].onopen();
  f.sources[0].onmessage({ data: raw });
  const queuedBatch = f.timers.values().next().value;
  f.page.handleStart();
  queuedBatch();
  const resumed = f.sources.filter(source => !source.closed);
  resumed.forEach(source => {
    source.onopen();
    source.onmessage({ data: raw });
  });
  f.page.processBatchMessages();
  assert.deepEqual(f.page.state.logs, [raw]);
});

test('stalled observable heartbeats recreate only the affected pod and retain replay history', () => {
 const f=createPage();
 const oldLine='2026-12-02T00:00:00.000000001Z previous output';
 const newLine='2026-12-02T00:00:01.000000001Z recovered output';
 f.page.initializeEventSources(f.page.state.instances,100);
 f.sources.forEach(source=>{source.onopen();source.heartbeat();});
 f.sources[0].onmessage({data:oldLine});f.page.processBatchMessages();
 const timeoutId=[...f.timerDelays].filter(([,delay])=>delay===45000).at(-1)[0];
 const stalledTimeout=f.timers.get(timeoutId);
 stalledTimeout();
 assert.equal(f.sources.length,3);
 assert.ok(f.sources[0].closed);
 assert.ok(!f.sources[1].closed);
 assert.match(f.header(),/tab.log.reconnecting/);
 f.sources[2].onopen();f.sources[2].heartbeat();
 f.sources[2].onmessage({data:oldLine});f.sources[2].onmessage({data:newLine});
 f.page.processBatchMessages();
 assert.deepEqual(f.page.state.logs,[oldLine,newLine]);
 assert.match(f.header(),/tab.log.streaming/);
 f.page.componentWillUnmount();assert.equal(f.timers.size,0);
});

test('heartbeats and replayed logs renew liveness but cannot append heartbeat content', () => {
 const f=createPage();f.page.state.instances=[{pod_name:'pod-a'}];
 f.page.initializeEventSources(f.page.state.instances,100);const source=f.sources[0];source.onopen();
 assert.match(source.url,/heartbeat=event/);
 source.heartbeat();const oldTimeout=[...f.timers.values()][0];
 source.heartbeat();oldTimeout();assert.equal(f.sources.length,1);
 assert.deepEqual(f.page.state.logs,[]);
 source.onmessage({data:'a log'});f.page.processBatchMessages();
 const beforeReplay=[...f.timers.values()].find(callback=>callback!==oldTimeout);
 source.onopen();source.onmessage({data:'a log'});beforeReplay();
 assert.equal(f.sources.length,1);assert.deepEqual(f.page.state.logs,['a log']);
 f.page.handleStop();assert.equal(f.timers.size,0);assert.equal(source.listeners.size,0);
});

test('legacy streams do not gain an idle reconnect loop and paused watchdogs cannot reopen', () => {
 const f=createPage();f.page.initializeEventSources([{pod_name:'pod-a'}],100);const source=f.sources[0];source.onopen();
 assert.equal(f.timers.size,0);
 source.heartbeat();const watchdog=[...f.timers.values()][0];
 f.page.handleStop();watchdog();assert.equal(f.sources.length,1);assert.equal(f.timers.size,0);
});

test('recovery keeps retrying while the console is unavailable and cleans up on unmount', () => {
 const f=createPage();f.page.state.instances=[{pod_name:'pod-a'}];
 f.page.initializeEventSources(f.page.state.instances,100);f.sources[0].onopen();f.sources[0].heartbeat();
 const expire=()=>{const id=[...f.timerDelays].find(([,delay])=>delay===45000)[0];f.timers.get(id)();};
 expire();f.sources[1].readyState=2;f.sources[1].onerror();
 assert.match(f.header(),/tab.log.reconnecting/);
 expire();assert.equal(f.sources.length,3);assert.ok(f.sources[1].closed);
 f.sources[2].onopen();f.sources[2].heartbeat();
 assert.match(f.header(),/tab.log.streaming/);
 const queued=[...f.timers.values()][0];const lateHeartbeat=f.sources[2].listeners.get('heartbeat');
 f.page.componentWillUnmount();queued();lateHeartbeat();
 assert.equal(f.sources.length,3);assert.equal(f.timers.size,0);assert.equal(f.sources[2].listeners.size,0);
});
