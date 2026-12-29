const AGENT_HOST_REGION_KEY_PREFIX = 'rainbond_ui_agent_host_region_v1';
const memoryHostRegionCache = new Map();

function canUseSessionStorage() {
  return typeof window !== 'undefined' && !!window.sessionStorage;
}

function normalizeText(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

function getStorageKey(enterpriseId) {
  return `${AGENT_HOST_REGION_KEY_PREFIX}:${enterpriseId}`;
}

function getCachedAgentHostRegion(enterpriseId) {
  const eid = normalizeText(enterpriseId);
  if (!eid) {
    return '';
  }
  if (memoryHostRegionCache.has(eid)) {
    return memoryHostRegionCache.get(eid) || '';
  }
  if (!canUseSessionStorage()) {
    return '';
  }
  try {
    const stored = normalizeText(window.sessionStorage.getItem(getStorageKey(eid)));
    if (stored) {
      memoryHostRegionCache.set(eid, stored);
      return stored;
    }
  } catch (_) {
    // ignore storage errors
  }
  return '';
}

function setCachedAgentHostRegion(enterpriseId, regionName) {
  const eid = normalizeText(enterpriseId);
  const region = normalizeText(regionName);
  if (!eid || !region) {
    return;
  }
  memoryHostRegionCache.set(eid, region);
  if (!canUseSessionStorage()) {
    return;
  }
  try {
    window.sessionStorage.setItem(getStorageKey(eid), region);
  } catch (_) {
    // ignore storage errors
  }
}

function clearCachedAgentHostRegion(enterpriseId) {
  const eid = normalizeText(enterpriseId);
  if (!eid) {
    return;
  }
  memoryHostRegionCache.delete(eid);
  if (!canUseSessionStorage()) {
    return;
  }
  try {
    window.sessionStorage.removeItem(getStorageKey(eid));
  } catch (_) {
    // ignore storage errors
  }
}

function pickAgentHostRegion(hostRegions, currentRegion) {
  const normalizedRegions = (Array.isArray(hostRegions) ? hostRegions : [])
    .map(normalizeText)
    .filter(Boolean);
  if (!normalizedRegions.length) {
    return '';
  }
  const current = normalizeText(currentRegion);
  if (current && normalizedRegions.includes(current)) {
    return current;
  }
  return normalizedRegions[0];
}

function resolveAgentPluginHostRegion(options = {}) {
  const cached = getCachedAgentHostRegion(options.enterpriseId);
  if (cached) {
    return cached;
  }
  return normalizeText(options.currentRegion) || normalizeText(options.fallbackRegion) || 'rainbond';
}

function resolveCopilotApiRegion(options = {}) {
  const current = normalizeText(options.currentRegion);
  if (current) {
    return current;
  }
  const cached = getCachedAgentHostRegion(options.enterpriseId);
  if (cached) {
    return cached;
  }
  return normalizeText(options.cookieRegion);
}

function _resetAgentHostRegionCacheForTest() {
  memoryHostRegionCache.clear();
}

module.exports = {
  getCachedAgentHostRegion,
  setCachedAgentHostRegion,
  clearCachedAgentHostRegion,
  pickAgentHostRegion,
  resolveAgentPluginHostRegion,
  resolveCopilotApiRegion,
  _resetAgentHostRegionCacheForTest
};
