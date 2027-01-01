const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadChunkUploader() {
  const filePath = path.join(__dirname, 'ChunkUploader.js');
  const raw = fs.readFileSync(filePath, 'utf8');
  const transformed = raw
    .replace(/import\s+axios\s+from\s+'axios';\n/, '')
    .replace(/import\s+\{[\s\S]*?\}\s+from\s+'\.\.\/services\/createApp';\n/, '')
    .replace(/export\s+default\s+ChunkUploader;\s*$/, 'module.exports = ChunkUploader;');
  const sandbox = {
    module: { exports: {} },
    console,
    setTimeout,
    clearTimeout,
    axios: { CancelToken: { source: () => ({ token: {}, cancel: () => {} }) } },
    initChunkUpload: () => {},
    uploadChunk: () => {},
    completeChunkUpload: () => {},
    getChunkUploadStatus: () => {},
    cancelChunkUpload: () => {}
  };
  vm.runInNewContext(transformed, sandbox, { filename: filePath });
  return sandbox.module.exports;
}

function makeFakeFile(sizeBytes, name = 'qa-large.zip') {
  return {
    name,
    size: sizeBytes,
    slice(start, end) {
      return { start, end, size: end - start };
    }
  };
}

test('pause aborts in-flight chunks, never calls complete, and resume finishes cleanly', async () => {
  const ChunkUploader = loadChunkUploader();
  const uploadedOnServer = new Set();
  let completeCalls = 0;
  let canceledTokens = 0;
  const inflightResolvers = [];

  const api = {
    async initChunkUpload() {
      return { response_data: { bean: { session_id: 'sess-1', total_chunks: 4, uploaded_chunks: [], chunk_size: 10 } } };
    },
    async uploadChunk({ chunk_index, cancelToken }) {
      if (chunk_index === 0) {
        uploadedOnServer.add(0);
        return { response_data: { bean: { ok: true } } };
      }
      if (cancelToken && cancelToken.aborted) {
        return undefined;
      }
      return new Promise(resolve => {
        const entry = { chunk_index, resolve, cancelToken };
        inflightResolvers.push(entry);
        if (cancelToken) {
          cancelToken.onCancel = () => {
            canceledTokens += 1;
            resolve(undefined);
          };
        }
      });
    },
    async getChunkUploadStatus() {
      return {
        response_data: {
          bean: { session_id: 'sess-1', total_chunks: 4, uploaded_chunks: Array.from(uploadedOnServer) }
        }
      };
    },
    async completeChunkUpload() {
      completeCalls += 1;
      return { response_data: { bean: { file_path: '/tmp/qa-large.zip' } } };
    },
    async cancelChunkUpload() {
      return { response_data: { bean: { canceled: true } } };
    }
  };

  const createCancelToken = () => {
    const token = { aborted: false, onCancel: null };
    return {
      token,
      cancel() {
        token.aborted = true;
        if (token.onCancel) token.onCancel();
      }
    };
  };

  const uploader = new ChunkUploader(makeFakeFile(40), 'evt-1', {
    uploadUrl: '/upload',
    chunkSize: 10,
    concurrency: 2,
    api,
    createCancelToken
  });

  const progresses = [];
  const uploadPromise = uploader.upload(p => {
    progresses.push(p);
    if (progresses.length === 1) {
      uploader.pause();
    }
  });

  const firstResult = await uploadPromise;
  assert.equal(firstResult, null);
  assert.equal(uploader.isPaused, true);
  assert.equal(completeCalls, 0);
  assert.ok(canceledTokens >= 1, 'expected in-flight chunk request to be canceled on pause');
  assert.ok(progresses.every(p => p < 100), 'progress must not hit 100 while paused');

  // Switch API to resolve remaining chunks normally and resume
  api.uploadChunk = async ({ chunk_index }) => {
    uploadedOnServer.add(chunk_index);
    return { response_data: { bean: { ok: true } } };
  };

  const resumeProgresses = [];
  const resumeResult = await uploader.resume(p => resumeProgresses.push(p));
  assert.equal(resumeResult, '/tmp/qa-large.zip');
  assert.equal(completeCalls, 1);
  assert.equal(resumeProgresses[resumeProgresses.length - 1], 100);
});

test('cancel aborts upload without calling complete', async () => {
  const ChunkUploader = loadChunkUploader();
  let completeCalls = 0;
  let cancelCalls = 0;

  const api = {
    async initChunkUpload() {
      return { response_data: { bean: { session_id: 'sess-2', total_chunks: 3, uploaded_chunks: [], chunk_size: 10 } } };
    },
    async uploadChunk({ cancelToken }) {
      return new Promise(resolve => {
        if (cancelToken) {
          cancelToken.onCancel = () => resolve(undefined);
        }
      });
    },
    async completeChunkUpload() {
      completeCalls += 1;
      return { response_data: { bean: { file_path: '/tmp/bad.zip' } } };
    },
    async cancelChunkUpload() {
      cancelCalls += 1;
      return { response_data: { bean: { ok: true } } };
    }
  };

  const createCancelToken = () => {
    const token = { aborted: false, onCancel: null };
    return {
      token,
      cancel() {
        token.aborted = true;
        if (token.onCancel) token.onCancel();
      }
    };
  };

  const uploader = new ChunkUploader(makeFakeFile(30), 'evt-2', {
    uploadUrl: '/upload',
    chunkSize: 10,
    concurrency: 2,
    api,
    createCancelToken
  });

  const uploadPromise = uploader.upload(() => {});
  await new Promise(r => setTimeout(r, 10));
  await uploader.cancel();
  const result = await uploadPromise;

  assert.equal(result, null);
  assert.equal(uploader.isCanceled, true);
  assert.equal(completeCalls, 0);
  assert.equal(cancelCalls, 1);
});
