import axios from 'axios';
import md5 from 'js-md5';
import { fileManagerBase, fileManagerRequest } from './fileManager';

const CHUNK_BYTES = 8 * 1024 * 1024;
const PREFIX = 'rainbond-file-upload:';
const fallbackRecords = new Map();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const cancelled = () => Object.assign(new Error('Transfer cancelled'), { code: 'TRANSFER_CANCELLED' });

// The DVA effect owns the running operation. This handle only controls its
// lifetime; component state never contains file contents or download blobs.
export class TransferControl {
  paused = false;
  cancelled = false;
  abort = null;
  wake = null;

  pause() { this.paused = true; if (this.abort) this.abort(); }
  resume() { this.paused = false; if (this.wake) this.wake(); }
  cancel() { this.cancelled = true; if (this.abort) this.abort(); this.resume(); }
  async checkpoint() {
    if (this.cancelled) throw cancelled();
    if (this.paused) await new Promise(resolve => { this.wake = resolve; });
    this.wake = null;
    if (this.cancelled) throw cancelled();
  }
}

function readRecord(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') || fallbackRecords.get(key); }
  catch (_) { return fallbackRecords.get(key); }
}
function saveRecord(key, session) {
  const record = { id: session.id, expires: session.expires_at };
  fallbackRecords.set(key, record);
  try {
    Object.keys(localStorage).filter(name => name.startsWith(PREFIX)).forEach(name => {
      const value = JSON.parse(localStorage.getItem(name) || 'null');
      if (!value || new Date(value.expires).getTime() < Date.now()) localStorage.removeItem(name);
    });
    localStorage.setItem(key, JSON.stringify(record));
  } catch (_) { /* A disabled storage area still supports in-page resume. */ }
}
function removeRecord(key) {
  fallbackRecords.delete(key);
  try { localStorage.removeItem(key); } catch (_) { /* Storage can be disabled. */ }
}

function readSlice(blob) {
  if (blob.arrayBuffer) return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}
async function fingerprint(file, control, onProgress) {
  const hash = md5.create();
  for (let offset = 0; offset < file.size; offset += CHUNK_BYTES) {
    await control.checkpoint();
    hash.update(await readSlice(file.slice(offset, offset + CHUNK_BYTES)));
    onProgress(Math.min(offset + CHUNK_BYTES, file.size));
    // Yield between chunks so hashing a large file cannot freeze the controls.
    await delay(0);
  }
  return hash.hex();
}
function bean(response) {
  if (!response || !response.bean || !response.bean.id) throw new Error('Invalid transfer response');
  return response.bean;
}
async function send(scope, operation, params, control, files, onUploadProgress) {
  for (;;) {
    await control.checkpoint();
    const source = axios.CancelToken.source();
    control.abort = () => source.cancel();
    try {
      return await fileManagerRequest({ ...scope, operation, params, files, cancelToken: source.token, onUploadProgress });
    } catch (error) {
      if (control.cancelled) throw cancelled();
      if (!control.paused) throw error;
      // Initialization, chunks and completion are idempotent. A pause can abort
      // any of them, including the small request between hashing and upload.
    } finally { control.abort = null; }
  }
}

const retryable = error => !error.status || error.status === 409 || error.status === 429 || error.status >= 500;

// Native navigation sends only the existing login cookie. Task IDs carry no
// authority: Console rechecks permissions and Region binds every read to owner.
export function nativeDownloadURL(scope, id) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid transfer ID');
  const query = new URLSearchParams();
  Object.keys(scope.params).forEach(key => query.append(key, scope.params[key]));
  return `${fileManagerBase(scope)}/transfers/${id}/content?${query.toString()}`;
}
export async function prepareFileDownload({ scope, entries, control, onProgress }) {
  const single = entries.length === 1 && entries[0].type === 'file';
  const session = bean(await send(scope, 'transfers/downloads',
    { ...scope.params, ...(single ? { name: entries[0].name } : { names: entries.map(entry => entry.name) }) }, control));
  let status = session;
  let failures = 0;
  while (status.status === 'preparing') {
    await control.checkpoint();
    onProgress({ phase: 'preparing', name: status.name });
    await delay(1000);
    try {
      status = bean(await send(scope, `transfers/${session.id}`, scope.params, control));
      failures = 0;
    } catch (error) {
      if (control.cancelled) throw cancelled();
      if (!retryable(error) || ++failures > 3) throw error;
    }
  }
  if (status.status !== 'ready') throw new Error(status.error || 'Unable to prepare download');
  await control.checkpoint();
  return { url: nativeDownloadURL(scope, session.id), name: status.name, expires: status.expires_at };
}

export async function uploadFileTransfers({ scope, files, control, onProgress }) {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  let finished = 0;
  const results = [];
  const completedKeys = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const name = file.webkitRelativePath || file.name;
    const report = extra => onProgress({ name, index: index + 1, count: files.length, total,
      bytes: finished, fileSize: file.size, ...extra });
    report({ phase: 'hashing', hashed: 0 });
    const digest = await fingerprint(file, control, hashed => report({ phase: 'hashing', hashed }));
    await control.checkpoint();
    const key = PREFIX + md5(JSON.stringify([scope, name, digest]));
    let session;
    const record = readRecord(key);
    if (record && new Date(record.expires).getTime() > Date.now()) {
      try {
        session = bean(await send(scope, `transfers/${record.id}`, scope.params, control));
        if (session.kind !== 'upload' || session.fingerprint !== digest || session.name !== name || session.size !== file.size ||
          !['uploading', 'completed'].includes(session.status)) session = null;
      } catch (error) { if (error.status !== 404) throw error; }
    }
    if (!session) {
      removeRecord(key);
      session = bean(await send(scope, 'transfers/uploads', { ...scope.params, name, size: file.size, fingerprint: digest }, control));
      saveRecord(key, session);
    }
    try {
      let failures = 0;
      while (session.offset < file.size) {
        await control.checkpoint();
        const offset = session.offset;
        const chunk = file.slice(offset, offset + session.chunk_size);
        const checksum = md5(await readSlice(chunk));
        report({ phase: 'uploading', bytes: finished + offset });
        try {
          const next = bean(await send(scope, `transfers/${session.id}/chunk`, { ...scope.params, offset, checksum }, control, [chunk],
            event => report({ phase: 'uploading', bytes: finished + offset + Math.min(event.loaded, chunk.size) })));
          if (next.offset <= offset || next.offset > file.size) throw new Error('Invalid acknowledged offset');
          session = next;
          failures = 0;
        } catch (error) {
          if (control.cancelled) throw cancelled();
          if (!control.paused && (!retryable(error) || ++failures > 3)) throw error;
          await control.checkpoint();
          await delay(Math.min(failures * 1000, 3000));
          // A lost response may hide an acknowledged chunk. Ask the server
          // before resending so progress always follows its durable offset.
          session = bean(await send(scope, `transfers/${session.id}`, scope.params, control));
        }
      }
      await control.checkpoint();
      report({ phase: 'finishing', bytes: finished + file.size });
      if (session.status !== 'completed') {
        for (let attempt = 0; ; attempt += 1) {
          try {
            session = bean(await send(scope, `transfers/${session.id}/complete`, scope.params, control));
            break;
          } catch (error) {
            if (control.cancelled) throw cancelled();
            if (!control.paused && (!retryable(error) || attempt >= 3)) throw error;
            await control.checkpoint();
            await delay(1000);
          }
        }
      }
      if (session.status !== 'completed') throw new Error('Upload was not completed');
      completedKeys.push(key);
      finished += file.size;
      report({ phase: 'completed', bytes: finished });
      results.push({ name, success: true });
    } catch (error) {
      // Keep the durable session after interruption. Re-selecting the same file
      // verifies its full fingerprint and continues from the last acknowledgement.
      if (control.cancelled) throw cancelled();
      error.fileName = name;
      throw error;
    }
  }
  completedKeys.forEach(removeRecord);
  return results;
}
