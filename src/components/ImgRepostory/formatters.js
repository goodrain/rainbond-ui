const pad2 = (value) => String(value).padStart(2, '0');

function formatRegistryDate(value, withTime = false) {
  if (value === null || value === undefined) {
    return '';
  }
  const normalized = typeof value === 'string' ? value.trim() : value;
  if (normalized === '') {
    return '';
  }
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  if (!withTime) {
    return `${year}-${month}-${day}`;
  }
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

function getImageLastPushValue(item) {
  if (!item || typeof item !== 'object') {
    return '';
  }
  return item.updated_at || item.created_at || '';
}

function formatImageSize(size) {
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '-';
  }
  const KB = 1024;
  const MB = KB * 1024;
  const GB = MB * 1024;
  if (bytes < MB) {
    return `${(bytes / KB).toFixed(1)} KB`;
  }
  if (bytes < GB) {
    return `${(bytes / MB).toFixed(1)} MB`;
  }
  return `${(bytes / GB).toFixed(2)} GB`;
}

function formatImagePlatform(os, architecture) {
  const parts = [os, architecture]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);
  return parts.length > 0 ? parts.join('/') : '-';
}

function formatPullCount(pullCount) {
  const count = Number(pullCount);
  if (!Number.isFinite(count) || count <= 0) {
    return '';
  }
  return count < 100 ? String(Math.floor(count)) : '99+';
}

module.exports = {
  formatRegistryDate,
  getImageLastPushValue,
  formatImageSize,
  formatImagePlatform,
  formatPullCount,
};
