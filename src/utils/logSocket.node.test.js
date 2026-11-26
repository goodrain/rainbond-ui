const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadLogSocket(EventSourceMock, cookies = {}) {
  const source = fs.readFileSync(path.join(__dirname, 'logSocket.js'), 'utf8');
  // Transform minimal ES module imports/exports into CJS for standalone node execution.
  const cjs = source
    .replace("import cookie from './cookie';", "const cookie = require('./cookie');")
    .replace(
      "import TimerQueue from './timerQueue';",
      "const TimerQueue = require('./timerQueue');"
    )
    .replace(
      'export { buildEventStreamUrl };',
      'exports.buildEventStreamUrl = buildEventStreamUrl;'
    )
    .replace('export default LogSocket;', 'exports.default = LogSocket;');

  const timerQueueSource = fs
    .readFileSync(path.join(__dirname, 'timerQueue.js'), 'utf8')
    .replace("import Queue from './queue';", "const Queue = require('./queue');")
    .replace('export default TimerQueue;', 'module.exports = TimerQueue;');

  const queueSource = fs
    .readFileSync(path.join(__dirname, 'queue.js'), 'utf8')
    .replace('export default Queue;', 'module.exports = Queue;');

  function runModule(code, filename, customRequire) {
    const mod = { exports: {} };
    const fn = vm.runInNewContext(
      `(function(exports, require, module, EventSource, document, URL) { ${code}\n})`,
      { setInterval, clearInterval, console, URLSearchParams }
    );
    fn(
      mod.exports,
      customRequire,
      mod,
      EventSourceMock,
      {},
      URL
    );
    return mod.exports;
  }

  const Queue = runModule(queueSource, 'queue.js', () => {});
  const TimerQueue = runModule(timerQueueSource, 'timerQueue.js', id => {
    if (id === './queue') return Queue;
    throw new Error(`unexpected require: ${id}`);
  });
  const cookieMock = {
    get: name => cookies[name] || null
  };
  return runModule(cjs, 'logSocket.js', id => {
    if (id === './timerQueue') return TimerQueue;
    if (id === './cookie') return cookieMock;
    throw new Error(`unexpected require: ${id}`);
  });
}

const created = [];
class FakeEventSource {
  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.closed = false;
    created.push(this);
  }
  close() {
    this.closed = true;
  }
}

const { default: LogSocket, buildEventStreamUrl } = loadLogSocket(
  FakeEventSource,
  { region_name: 'cookie-region' }
);

assert.strictEqual(
  buildEventStreamUrl(
    'ws://127.0.0.1:7070/console/regions/local-cluster/websocket/event_log',
    'evt#1'
  ),
  '/console/sse/v2/events/evt%231/stream?region_name=local-cluster',
  'should convert legacy region WebSocket URL to SSE stream URL'
);

assert.strictEqual(
  buildEventStreamUrl(
    '/console/teams/team-a/regions/reg-1/resource-center/websocket/event_log',
    'evt-2'
  ),
  '/console/sse/v2/events/evt-2/stream?region_name=reg-1&team_name=team-a',
  'should extract region and team from resource-center URL'
);

assert.strictEqual(
  buildEventStreamUrl(
    '/console/sse/v2/events/evt-3/stream?region_name=direct',
    'evt-3'
  ),
  '/console/sse/v2/events/evt-3/stream?region_name=direct',
  'should preserve already-formatted SSE stream URL'
);

assert.strictEqual(
  buildEventStreamUrl('', 'evt-4'),
  '/console/sse/v2/events/evt-4/stream?region_name=cookie-region',
  'should fall back to region_name cookie when URL lacks region'
);

const scoped = loadLogSocket(FakeEventSource, {
  region_name: '旧集群',
  team_name: '旧团队'
}).buildEventStreamUrl;
const stream = '/console/sse/v2/events/evt/stream';
assert.strictEqual(
  scoped('/console/teams/a%2Fb/regions/r%2B1/websocket/docker_console?team_name=ignored', 'evt'),
  stream + '?region_name=r%2B1&team_name=a%2Fb'
);
assert.strictEqual(
  scoped('/logs?tenant_name=old&team_name=a+b&region_name=r%261', 'evt'),
  stream + '?region_name=r%261&team_name=a+b'
);
assert.strictEqual(
  scoped('/logs?tenant_name=team-b&region_name=r2', 'evt'),
  stream + '?region_name=r2&team_name=team-b'
);
assert.strictEqual(scoped('/console/regions/r2/logs', 'evt'),
  stream + '?region_name=r2&team_name=' + encodeURIComponent('旧团队'));
assert.strictEqual(scoped(stream, 'evt'), stream);
assert.strictEqual(loadLogSocket(FakeEventSource).buildEventStreamUrl('', 'evt'), stream);

async function runLifecycleChecks() {
  // 1. Success lifecycle
  created.length = 0;
  let opened = 0;
  let closed = 0;
  let errors = 0;
  let succeeded = null;
  let completed = null;
  const messages = [];

  const sock1 = new LogSocket({
    url: 'ws://127.0.0.1:7070/console/regions/r1/websocket/event_log',
    eventId: 'ev-success',
    interval: 1,
    onOpen: () => {
      opened += 1;
    },
    onClose: () => {
      closed += 1;
    },
    onError: () => {
      errors += 1;
    },
    onSuccess: data => {
      succeeded = data;
    },
    onComplete: data => {
      completed = data;
    },
    onMessage: data => {
      messages.push(data);
    }
  });

  assert.strictEqual(created.length, 1);
  assert.strictEqual(
    created[0].url,
    '/console/sse/v2/events/ev-success/stream?region_name=r1'
  );
  assert.strictEqual(created[0].options && created[0].options.withCredentials, true);

  created[0].onopen();
  assert.strictEqual(opened, 1);
  created[0].onmessage({ data: JSON.stringify({ message: 'step 1', level: 'info' }) });
  created[0].onmessage({
    data: JSON.stringify({
      message: 'start succeeded',
      level: 'info',
      step: 'last',
      status: 'success'
    })
  });
  // EventSource must be closed immediately on terminal frame so no spurious error fires.
  assert.strictEqual(created[0].closed, true);
  assert.strictEqual(closed, 1);
  assert.strictEqual(errors, 0);
  assert.strictEqual(succeeded && succeeded.status, 'success');
  assert.strictEqual(completed && completed.step, 'last');

  await new Promise(resolve => setTimeout(resolve, 25));
  assert.strictEqual(messages.length, 2);
  sock1.destroy();

  // 2. Failure lifecycle
  created.length = 0;
  let failed = null;
  const sock2 = new LogSocket({
    url: '/console/regions/r1/websocket/event_log',
    eventId: 'ev-fail',
    interval: 1,
    onFail: data => {
      failed = data;
    }
  });
  created[0].onmessage({
    data: JSON.stringify({
      message: 'boom',
      level: 'error',
      step: 'callback',
      status: 'failure'
    })
  });
  assert.strictEqual(created[0].closed, true);
  assert.ok(failed && failed.message.includes('boom'));
  sock2.destroy();

  // 3. Timeout lifecycle
  created.length = 0;
  let timedOut = null;
  const sock3 = new LogSocket({
    url: '/console/regions/r1/websocket/event_log',
    eventId: 'ev-timeout',
    interval: 1,
    onTimeout: data => {
      timedOut = data;
    }
  });
  created[0].onmessage({
    data: JSON.stringify({
      message: 'deadline',
      level: 'error',
      step: 'callback',
      status: 'timeout'
    })
  });
  assert.strictEqual(created[0].closed, true);
  assert.strictEqual(timedOut && timedOut.status, 'timeout');
  sock3.destroy();

  // 4. Destroy suppresses callbacks and closes stream
  created.length = 0;
  let closeAfterDestroy = 0;
  const sock4 = new LogSocket({
    url: '/console/regions/r1/websocket/event_log',
    eventId: 'ev-destroy',
    onClose: () => {
      closeAfterDestroy += 1;
    }
  });
  sock4.destroy();
  assert.strictEqual(created[0].closed, true);
  assert.strictEqual(closeAfterDestroy, 0);

  console.log('logSocket SSE unit tests passed');
}

runLifecycleChecks().catch(err => {
  console.error(err);
  process.exit(1);
});
