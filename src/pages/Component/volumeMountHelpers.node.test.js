const assert = require('assert');
const {
  buildUnifiedVolumeMountRows,
  countUnifiedVolumeMountCategories,
  filterUnifiedVolumeMountRows
} = require('./volumeMountHelpers');

const rows = buildUnifiedVolumeMountRows({
  storageVolumes: [
    { ID: 1, volume_name: 'data', volume_path: '/var/lib/data', volume_type: 'share-file', volume_capacity: 10 }
  ],
  configVolumes: [
    { ID: 2, volume_name: 'nginx-conf', volume_path: '/etc/nginx/nginx.conf', volume_type: 'config-file', mode: '0644' }
  ],
  sharedStorageMounts: [
    { dep_vol_id: 3, dep_vol_name: 'shared-assets', local_vol_path: '/assets', dep_vol_type: 'share-file' }
  ],
  sharedConfigMounts: [
    { dep_vol_id: 4, dep_vol_name: 'common-env', local_vol_path: '/etc/common.yml', dep_vol_type: 'config-file' }
  ]
});

assert.strictEqual(rows.length, 4);
assert.deepStrictEqual(
  rows.map(r => r.kind),
  ['storage', 'config', 'shared_storage', 'shared_config']
);
assert.deepStrictEqual(
  rows.map(r => r.mountPath),
  ['/var/lib/data', '/etc/nginx/nginx.conf', '/assets', '/etc/common.yml']
);

const counts = countUnifiedVolumeMountCategories(rows);
assert.deepStrictEqual(counts, { all: 4, storage: 1, config: 1, shared: 2 });

assert.strictEqual(filterUnifiedVolumeMountRows(rows, 'all').length, 4);
assert.strictEqual(filterUnifiedVolumeMountRows(rows, 'storage').length, 1);
assert.strictEqual(filterUnifiedVolumeMountRows(rows, 'config').length, 1);
assert.strictEqual(filterUnifiedVolumeMountRows(rows, 'shared').length, 2);

console.log('volumeMountHelpers tests passed');
