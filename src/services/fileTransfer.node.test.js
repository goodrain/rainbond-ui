const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const babel = require('@umijs/deps/compiled/babel/core');
const md5 = require('js-md5');
const filename = path.join(__dirname, 'fileTransfer.js');
const code = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
  filename, babelrc: false, configFile: false,
  presets: [[require('@umijs/deps/compiled/babel/preset-env').default, { targets: { node: 'current' } }]],
  plugins: [[require('@umijs/deps/compiled/babel/plugin-proposal-class-properties').default, { loose: true }]]
}).code;
const scope = { teamName: 'team', regionName: 'region', appAlias: 'component', params: {
  pod_name: 'pod', namespace: 'team', container_name: 'app', volume_name: 'data', path: '/data'
} };
function harness(request, records = {}) {
  const exported = {};
  const storage = { getItem: key => records[key] || null, setItem: (key, value) => { records[key] = value; },
    removeItem: key => { delete records[key]; } };
  vm.runInNewContext(code, {
    exports: exported, URLSearchParams, File, Blob, localStorage: storage,
    setTimeout: (fn, delay) => setTimeout(fn, Math.min(delay, 5)),
    require(name) {
      if (name === 'axios') return { CancelToken: { source: () => ({ token: {}, cancel() {} }) } };
      if (name === 'js-md5') return md5;
      if (name === './fileManager') return { fileManagerBase: () => '/file-proxy/v2/file-operate', fileManagerRequest: request };
      throw new Error(name);
    }
  }, { filename });
  return exported;
}
function uploadServer({ loseResponse = false, chunkSize = 4 } = {}) {
  const requests = [], chunks = [], sessions = new Map();
  let lost = false, initializations = 0;
  const request = async options => {
    const { operation, params, files } = options;
    requests.push(operation);
    if (operation === 'transfers/uploads') {
      initializations++;
      const session = { id: String(initializations).padStart(32, '0'), kind: 'upload', name: params.name,
        fingerprint: params.fingerprint, size: Number(params.size), offset: 0, chunk_size: chunkSize,
        expires_at: new Date(Date.now() + 86400000).toISOString(), status: 'uploading' };
      sessions.set(session.id, session);
      return { bean: { ...session } };
    }
    const id = operation.split('/')[1], session = sessions.get(id);
    if (!session) throw Object.assign(new Error('Missing'), { status: 404 });
    if (operation.endsWith('/chunk')) {
      assert.equal(params.offset, session.offset);
      const data = Buffer.from(await files[0].arrayBuffer());
      assert.equal(md5(data), params.checksum);
      chunks.push(data);
      session.offset += data.length;
      if (loseResponse && !lost) { lost = true; throw Object.assign(new Error('Response lost'), { status: 502 }); }
    }
    if (operation.endsWith('/complete')) {
      assert.equal(session.offset, session.size);
      session.status = 'completed';
    }
    return { bean: { ...session } };
  };
  return { request, requests, chunks, sessions, get initializations() { return initializations; } };
}

test('lost chunk response resumes from durable server offset without duplicating bytes', async () => {
  const server = uploadServer({ loseResponse: true });
  const api = harness(server.request), progress = [];
  const results = await api.uploadFileTransfers({ scope, files: [new File(['abcdefghij'], 'data.txt')],
    control: new api.TransferControl(), onProgress: item => progress.push(item) });
  assert.equal(results[0].success, true);
  assert.equal(Buffer.concat(server.chunks).toString(), 'abcdefghij');
  assert.equal(server.requests.filter(value => value.endsWith('/chunk')).length, 3);
  assert.equal(progress.at(-1).bytes, 10);
});

test('a fresh page reselects the same file and reuses acknowledged chunks', async () => {
  const server = uploadServer(), records = {};
  let interrupt = true;
  const request = async options => {
    if (options.operation.endsWith('/chunk') && options.params.offset >= 4 && interrupt) {
      throw Object.assign(new Error('Offline'), { status: 503 });
    }
    return server.request(options);
  };
  let api = harness(request, records);
  const file = new File(['abcdefghij'], 'data.txt');
  await assert.rejects(api.uploadFileTransfers({ scope, files: [file], control: new api.TransferControl(), onProgress() {} }));
  assert.equal(server.sessions.values().next().value.offset, 4);
  interrupt = false;
  api = harness(request, records);
  await api.uploadFileTransfers({ scope, files: [file], control: new api.TransferControl(), onProgress() {} });
  assert.equal(server.initializations, 1);
  assert.equal(Buffer.concat(server.chunks).toString(), 'abcdefghij');
  assert.equal(Object.keys(records).length, 0);
});

test('pause waits for resume and cancellation stops further requests', async () => {
  const server = uploadServer();
  const api = harness(server.request), control = new api.TransferControl();
  control.pause();
  const uploading = api.uploadFileTransfers({ scope, files: [new File(['abcd'], 'a')], control, onProgress() {} });
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(server.requests.length, 0);
  control.cancel();
  await assert.rejects(uploading, error => error.code === 'TRANSFER_CANCELLED');
  assert.equal(server.requests.length, 0);
  const resumed = new api.TransferControl();
  resumed.pause();
  const next = api.uploadFileTransfers({ scope, files: [new File([], 'empty')], control: resumed, onProgress() {} });
  resumed.resume();
  await next;
  assert.equal(server.sessions.values().next().value.status, 'completed');
});

test('download polls preparation and returns a native URL without fetching contents', async () => {
  const requests = [];
  const id = 'a'.repeat(32);
  const api = harness(async options => {
    requests.push(options);
    return { bean: { id, kind: 'download', name: 'files.zip', status: requests.length === 1 ? 'preparing' : 'ready' } };
  });
  const result = await api.prepareFileDownload({ scope, entries: [{ type: 'directory', name: 'folder' }],
    control: new api.TransferControl(), onProgress() {} });
  assert.equal(requests.length, 2);
  assert.ok(result.url.includes(`/transfers/${id}/content?`));
  assert.ok(result.url.includes('path=%2Fdata'));
  assert.ok(!requests.some(options => options.responseType === 'blob' || options.operation.endsWith('/content')));
});

test('retrying a folder skips files that already completed before another file failed', async () => {
  const server = uploadServer(), records = {};
  let interrupt = true;
  const request = options => {
    if (options.operation.endsWith('/chunk') && options.operation.includes('2'.padStart(32, '0')) && interrupt) {
      return Promise.reject(Object.assign(new Error('Offline'), { status: 503 }));
    }
    return server.request(options);
  };
  let api = harness(request, records);
  const files = [new File(['abcd'], 'first'), new File(['efgh'], 'second')];
  await assert.rejects(api.uploadFileTransfers({ scope, files, control: new api.TransferControl(), onProgress() {} }));
  assert.equal(server.initializations, 2);
  interrupt = false;
  api = harness(request, records);
  await api.uploadFileTransfers({ scope, files, control: new api.TransferControl(), onProgress() {} });
  assert.equal(server.initializations, 2);
  assert.equal(Buffer.concat(server.chunks).toString(), 'abcdefgh');
});

test('pause during session initialization resumes the request without failing the upload', async () => {
  const server = uploadServer();
  let first = true, control;
  const api = harness(async options => {
    if (options.operation === 'transfers/uploads' && first) {
      first = false;
      control.pause();
      throw new Error('Aborted for pause');
    }
    return server.request(options);
  });
  control = new api.TransferControl();
  const result = api.uploadFileTransfers({ scope, files: [new File([], 'empty')], control, onProgress() {} });
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(control.paused, true);
  assert.equal(server.initializations, 0);
  control.resume();
  await result;
  assert.equal(server.initializations, 1);
});
