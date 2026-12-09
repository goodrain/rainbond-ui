import apiconfig from '../../config/api.config';
import request from '../utils/request';
import { validUpgradeTargets } from '../utils/upgradeProtocol';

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
async function onlineRequest(path, options = {}) {
  let failure;
  try {
    const response = await request(`${apiconfig.baseUrl}${path}`, {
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

export function submitOnlineUpgrade(targets) {
  if (!validUpgradeTargets(targets)) return Promise.resolve(failureResponse());
  return onlineRequest('/console/update', { method: 'post', data: JSON.stringify(targets) });
}

export function getOnlineUpgradeStatus(regionName, targets) {
  if (typeof regionName !== 'string' || !regionName || !validUpgradeTargets(targets)) return Promise.resolve(failureResponse());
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

export function requestOnlineUpgrade({ operation, version, region, targets } = {}) {
  switch (operation) {
    case 'versions': return getOnlineUpgradeVersions();
    case 'details': return getOnlineUpgradeVersion(version);
    case 'images': return getOnlineUpgradeImages(version);
    case 'start': return submitOnlineUpgrade(targets);
    case 'status': return getOnlineUpgradeStatus(region, targets);
    default: return Promise.resolve(failureResponse());
  }
}
