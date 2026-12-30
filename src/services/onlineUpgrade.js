import apiconfig from '../../config/api.config';
import request from '../utils/request';
import { validOnlineUpgradeTargets, validateUpgradePlan } from '../utils/upgradeProtocol';

function failureResponse(error) {
  const response = error && error.response;
  const status = response && Number(response.status) || 0;
  return {
    __onlineUpgradeRequestFailure: true,
    _code: status,
    status_code: status,
    response_data: response && response.data || {},
    error: status ? 'The upgrade request failed. Review the region and component results.' : 'The upgrade service is unavailable. Retry the request.'
  };
}

// The shared helper invokes handleError and may resolve undefined. Capture the
// response body here so a partial HTTP 502 result remains reviewable by this page.
// Bound request timeout so half-open sockets during rbd-app-ui restarts fail fast into reconnect.
async function onlineRequest(path, options = {}) {
  let failure;
  try {
    const response = await request(`${apiconfig.baseUrl}${path}`, {
      timeout: 15000,
      ...options,
      showMessage: false,
      showLoading: false,
      handleError: error => { failure = failureResponse(error); }
    });
    return failure || response || failureResponse();
  } catch (_) {
    return failure || failureResponse();
  }
}

function previewFailure(response, errors) {
  return {
    ...failureResponse(),
    failure_phase: 'preview',
    upgrade_request_phase: 'preview',
    _code: response && response._code || 0,
    status_code: response && response.status_code || 0,
    response_data: response && response.response_data || {},
    error: 'A complete versioned regional upgrade plan could not be verified. Update Console and region Core before retrying.',
    plan_errors: errors
  };
}

export async function getOnlineUpgradePlan(targets, expectedRegionNames) {
  if (!validOnlineUpgradeTargets(targets) || !Array.isArray(expectedRegionNames) || !expectedRegionNames.length ||
    expectedRegionNames.some(name => typeof name !== 'string' || !/^[A-Za-z0-9_-]+$/.test(name)) ||
    new Set(expectedRegionNames).size !== expectedRegionNames.length) return previewFailure();
  const response = await onlineRequest('/console/update', {
    method: 'get', params: { planning: 'true', targets: JSON.stringify(targets) }
  });
  const envelope = response.response_data;
  const payload = envelope && envelope.data || response.data || response;
  const validated = validateUpgradePlan(payload, targets, expectedRegionNames);
  const status = response.status_code || response._code || response.code;
  const successfulPreview = validated.success && payload.success === true && payload.regions.every(region =>
    region.success === true && region.phase === 'planned' && !region.error);
  if (response.__onlineUpgradeRequestFailure || response.__rainbondRequestFailure ||
    status !== undefined && !(Number(status) >= 200 && Number(status) < 300) || !successfulPreview) {
    return previewFailure(response, validated.errors);
  }
  return { ...response, upgrade_request_phase: 'preview' };
}

export async function submitOnlineUpgrade(targets, expectedRegionNames, version = '') {
  const preview = await getOnlineUpgradePlan(targets, expectedRegionNames);
  if (preview.__onlineUpgradeRequestFailure) return preview;
  // The Console independently revalidates the plan; retain the original flat map.
  const headers = version ? { 'X-Upgrade-Version': version } : undefined;
  return onlineRequest('/console/update', { method: 'post', data: JSON.stringify(targets), headers, timeout: 60000 });
}

export async function retryFailedOnlineUpgrade(targets, version = '', regions = [], recordId = '', batchId = '') {
  if (!validOnlineUpgradeTargets(targets)) return failureResponse();
  const normalizedRegions = Array.isArray(regions)
    ? Array.from(new Set(regions.filter(name => typeof name === 'string' && /^[A-Za-z0-9_-]+$/.test(name))))
    : [];
  const normalizedRecordId = typeof recordId === 'string' ? recordId.trim() : '';
  const normalizedBatchId = typeof batchId === 'string' ? batchId.trim() : '';
  const headers = {
    'X-Upgrade-Retry-Failed': 'true',
    ...(version ? { 'X-Upgrade-Version': version } : {}),
    ...(normalizedRecordId ? { 'X-Upgrade-Record-Id': normalizedRecordId } : {}),
    ...(normalizedBatchId ? { 'X-Upgrade-Batch-Id': normalizedBatchId } : {}),
    ...(normalizedRegions.length ? { 'X-Upgrade-Retry-Regions': normalizedRegions.join(',') } : {})
  };
  return onlineRequest('/console/update?retry_failed_only=true', {
    method: 'post',
    data: JSON.stringify(targets),
    headers,
    timeout: 60000
  });
}

export function rollbackOnlineUpgrade(regions = [], recordId = '') {
  const payload = {
    ...(Array.isArray(regions) && regions.length ? { regions } : {}),
    ...(recordId ? { record_id: recordId } : {})
  };
  return onlineRequest('/console/update/rollback', {
    method: 'post',
    data: JSON.stringify(payload),
    timeout: 60000
  });
}

export function getOnlineUpgradeRecord() {
  return onlineRequest('/console/update/record', { method: 'get' });
}

export function updateOnlineUpgradeRecord(action, recordId = '') {
  if (!['complete', 'dismiss', 'abort', 'auto_rolled_back', 'rollback_complete'].includes(action)) {
    return Promise.resolve(failureResponse());
  }
  return onlineRequest('/console/update/record', {
    method: 'post',
    data: JSON.stringify({ action, record_id: recordId || '' })
  });
}

export function getOnlineUpgradeStatus(regionName, targets) {
  if (typeof regionName !== 'string' || !regionName || !validOnlineUpgradeTargets(targets)) return Promise.resolve(failureResponse());
  return onlineRequest(`/console/update/regions/${encodeURIComponent(regionName)}/status`, {
    method: 'get', params: { targets: JSON.stringify(targets) }
  });
}

export function getOnlineUpgradeVersions() {
  return onlineRequest('/console/update/versions', { method: 'get' });
}

export function getOnlineUpgradeVersion(version) {
  if (typeof version !== 'string' || !version) return Promise.resolve(failureResponse());
  return onlineRequest(`/console/update/versions/${encodeURIComponent(version)}`, { method: 'get' });
}

export function getOnlineUpgradeImages(version) {
  if (typeof version !== 'string' || !version) return Promise.resolve(failureResponse());
  return onlineRequest(`/console/update/versions/${encodeURIComponent(version)}/images`, { method: 'get' });
}

export function requestOnlineUpgrade({ operation, version, region, regions, targets, expectedRegionNames, action, recordId, batchId } = {}) {
  switch (operation) {
    case 'versions': return getOnlineUpgradeVersions();
    case 'details': return getOnlineUpgradeVersion(version);
    case 'images': return getOnlineUpgradeImages(version);
    case 'plan': return getOnlineUpgradePlan(targets, expectedRegionNames);
    case 'start': return submitOnlineUpgrade(targets, expectedRegionNames, version);
    case 'retryFailed': return retryFailedOnlineUpgrade(targets, version, regions, recordId, batchId);
    case 'rollback': return rollbackOnlineUpgrade(regions, recordId);
    case 'status': return getOnlineUpgradeStatus(region, targets);
    case 'record': return getOnlineUpgradeRecord();
    case 'recordUpdate': return updateOnlineUpgradeRecord(action, recordId);
    default: return Promise.resolve(failureResponse());
  }
}
