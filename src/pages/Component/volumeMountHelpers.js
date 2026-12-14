function buildUnifiedVolumeMountRows({
  storageVolumes = [],
  configVolumes = [],
  sharedStorageMounts = [],
  sharedConfigMounts = []
} = {}) {
  const rows = [];

  (storageVolumes || []).forEach((item, index) => {
    rows.push({
      rowKey: `storage-${item.ID || item.volume_name || index}`,
      kind: 'storage',
      category: 'storage',
      mountPath: item.volume_path || '-',
      name: item.volume_name || '-',
      volumeType: item.volume_type || '',
      raw: item
    });
  });

  (configVolumes || []).forEach((item, index) => {
    rows.push({
      rowKey: `config-${item.ID || item.volume_name || index}`,
      kind: 'config',
      category: 'config',
      mountPath: item.volume_path || '-',
      name: item.volume_name || '-',
      volumeType: item.volume_type || 'config-file',
      raw: item
    });
  });

  (sharedStorageMounts || []).forEach((item, index) => {
    rows.push({
      rowKey: `shared-storage-${item.dep_vol_id || item.local_vol_path || index}`,
      kind: 'shared_storage',
      category: 'shared',
      mountPath: item.local_vol_path || '-',
      name: item.dep_vol_name || '-',
      volumeType: item.dep_vol_type || '',
      raw: item
    });
  });

  (sharedConfigMounts || []).forEach((item, index) => {
    rows.push({
      rowKey: `shared-config-${item.dep_vol_id || item.local_vol_path || index}`,
      kind: 'shared_config',
      category: 'shared',
      mountPath: item.local_vol_path || '-',
      name: item.dep_vol_name || '-',
      volumeType: item.dep_vol_type || 'config-file',
      raw: item
    });
  });

  return rows;
}

function filterUnifiedVolumeMountRows(rows = [], filter = 'all') {
  if (!filter || filter === 'all') {
    return rows;
  }
  return rows.filter(row => row.category === filter);
}

function countUnifiedVolumeMountCategories(rows = []) {
  const counts = { all: 0, storage: 0, config: 0, shared: 0 };
  (rows || []).forEach(row => {
    counts.all += 1;
    if (row.category && Object.prototype.hasOwnProperty.call(counts, row.category)) {
      counts[row.category] += 1;
    }
  });
  return counts;
}

module.exports = {
  buildUnifiedVolumeMountRows,
  countUnifiedVolumeMountCategories,
  filterUnifiedVolumeMountRows
};
