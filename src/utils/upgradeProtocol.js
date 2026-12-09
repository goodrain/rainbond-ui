// Keep the submitted targets as the source of truth throughout status polling.
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validUpgradeTargets(targets) {
  return isRecord(targets) && Object.keys(targets).length > 0 && Object.keys(targets).length <= 32 &&
    Object.keys(targets).every(name => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name) &&
      typeof targets[name] === 'string' && targets[name].length > 0 && targets[name].length <= 2048 &&
      targets[name] === targets[name].trim() && !/\s|:\/\/|[?#]/.test(targets[name]));
}

function text(value, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.slice(0, 4096) : fallback;
}

function unpack(response) {
  if (!isRecord(response)) return { payload: {}, failed: true, error: 'Upgrade response is unavailable.' };
  const envelope = isRecord(response.response_data) ? response.response_data : response;
  const payload = isRecord(envelope.data) ? envelope.data : response;
  const status = response.status_code || response._code || envelope.code;
  const failed = response.__onlineUpgradeRequestFailure === true || response.__rainbondRequestFailure === true ||
    (status !== undefined && !(Number(status) >= 200 && Number(status) < 300));
  return {
    payload,
    failed,
    error: text(response.error, text(envelope.msg_show, text(envelope.msg)))
  };
}

function indexedComponents(components) {
  if (!Array.isArray(components) || !components.length || components.some(item => !isRecord(item) || !text(item.name))) return null;
  const names = components.map(item => item.name);
  if (new Set(names).size !== names.length) return null;
  return components.reduce((result, item) => ({ ...result, [item.name]: item }), {});
}

function normalizeUpgradeSubmission(response, targets) {
  const { payload, failed, error } = unpack(response);
  const errors = [];
  if (!validUpgradeTargets(targets)) errors.push('Submitted upgrade targets are unavailable. Start a new upgrade request.');
  if (failed) errors.push(error || 'The upgrade request failed.');
  if (payload.success !== true) errors.push(error || 'The upgrade request was not accepted by all regions.');
  const seen = new Set();
  const regions = Array.isArray(payload.regions) ? payload.regions.map(item => {
    const region = isRecord(item) ? item : {};
    const regionName = text(region.region_name);
    const components = Array.isArray(region.components) ? region.components.filter(isRecord) : [];
    const indexed = indexedComponents(components);
    const names = validUpgradeTargets(targets) ? Object.keys(targets) : [];
    const details = components.filter(component => component.status !== 'Accepted').map(component =>
      `${text(component.name, 'component')}: ${text(component.message, 'Upgrade request failed.')}`);
    const completeReceipt = indexed && region.components.length === components.length && names.length > 0 && components.length === names.length && names.every(name =>
      indexed[name] && indexed[name].status === 'Accepted' && indexed[name].target_image === targets[name]);
    const success = region.success === true && !!regionName && !seen.has(regionName) && !!completeReceipt && !text(region.error);
    seen.add(regionName);
    const regionError = success ? '' : [text(region.error), ...details].filter(Boolean).join('; ') ||
      (!components.length ? 'Component acceptance evidence is unavailable. Update the region Core API before automatic verification.' : 'Component acceptance is incomplete or unverified.');
    if (!success) errors.push(`${regionName || 'Unknown region'}: ${regionError}`);
    return { ...region, region_name: regionName, success, components, error: regionError };
  }) : [];
  if (!regions.length) errors.push('No region returned an upgrade acceptance result.');
  return { success: errors.length === 0 && regions.every(region => region.success), regions, errors };
}

function canonicalImage(image) {
  if (typeof image !== 'string' || !image || /\s|:\/\//.test(image)) return '';
  const parts = image.split('@');
  if (parts.length > 2 || parts.length === 2 && !/^[a-z0-9+._-]+:[a-f0-9]+$/.test(parts[1])) return '';
  let repository = parts[0];
  const lastColon = repository.lastIndexOf(':');
  let tag = 'latest';
  if (lastColon > repository.lastIndexOf('/')) {
    tag = repository.slice(lastColon + 1);
    repository = repository.slice(0, lastColon);
  }
  if (!repository || !tag) return '';
  const segments = repository.split('/');
  const hasRegistry = segments.length > 1 && (/[.:]/.test(segments[0]) || segments[0] === 'localhost');
  let registry = hasRegistry ? segments.shift().toLowerCase() : 'docker.io';
  if (registry === 'index.docker.io') registry = 'docker.io';
  if (registry === 'docker.io' && segments.length === 1) segments.unshift('library');
  const name = `${registry}/${segments.join('/')}`;
  // A tag attached to the same immutable digest is not part of its identity.
  return parts.length === 2 ? `${name}@${parts[1]}` : `${name}:${tag}`;
}

function verifiedCompletion(component) {
  const target = canonicalImage(component.target_image);
  return component.status === 'Completed' && component.progress === 100 && !!target &&
    Number.isSafeInteger(component.generation) && component.generation > 0 &&
    Number.isSafeInteger(component.observed_generation) && component.observed_generation >= component.generation &&
    Array.isArray(component.pod_images) && component.pod_images.length > 0 && component.pod_images.every(pod =>
      isRecord(pod) && text(pod.pod_name) && text(pod.container_name) && canonicalImage(pod.image) === target &&
      canonicalImage(pod.runtime_image) === target && text(pod.image_id) && pod.ready === true);
}

function normalizeUpgradeStatus(response, targets) {
  const { payload, failed, error } = unpack(response);
  if (!validUpgradeTargets(targets) || failed) {
    return { success: false, completed: false, components: [], error: error || 'Unable to verify the submitted upgrade targets. Retry the status request.' };
  }
  const components = Array.isArray(payload.list) ? payload.list.filter(isRecord).map(component => ({ ...component })) : [];
  const indexed = indexedComponents(components);
  const names = Object.keys(targets);
  if (!indexed || components.length !== payload.list.length || names.some(name =>
    !indexed[name] || indexed[name].target_image !== targets[name]) || components.some(component =>
    !['Completed', 'Upgrading', 'Failed'].includes(component.status))) {
    return { success: false, completed: false, components, error: 'Upgrade status is incomplete or does not match the submitted targets.' };
  }
  let valid = true;
  components.forEach(component => {
    if (component.status === 'Completed' && !verifiedCompletion(component)) {
      component.status = 'Upgrading';
      component.progress = Math.min(Number(component.progress) || 0, 99);
      component.message = text(component.message, 'Waiting for target image, controller generation and running Pod evidence.');
      valid = false;
    } else if (component.status !== 'Completed') {
      component.message = text(component.message, component.status === 'Failed' ? 'Component upgrade failed.' : 'Component rollout is in progress.');
    }
  });
  const failedComponents = components.filter(component => component.status === 'Failed');
  const success = payload.success !== false && failedComponents.length === 0;
  return {
    success,
    completed: success && valid && names.every(name => indexed[name].status === 'Completed'),
    components,
    error: failedComponents.map(component => `${component.name}: ${component.message}`).join('; ') ||
      (!success ? error || 'The upgrade status request failed.' : !valid ? 'The target rollout is not yet verified.' : '')
  };
}

function updateUpgradeRegionSnapshot(snapshots, regionName, response, targets) {
  return { ...snapshots, [regionName]: normalizeUpgradeStatus(response, targets) };
}

function isUpgradeComplete(regionNames, snapshots, targets) {
  if (!validUpgradeTargets(targets) || !Array.isArray(regionNames) || !regionNames.length ||
    new Set(regionNames).size !== regionNames.length || !isRecord(snapshots)) return false;
  return regionNames.every(regionName => {
    if (!text(regionName) || !Object.prototype.hasOwnProperty.call(snapshots, regionName)) return false;
    const snapshot = snapshots[regionName];
    // Revalidate against the current task targets; an old completed snapshot cannot certify another upgrade.
    return snapshot.success === true && snapshot.completed === true && normalizeUpgradeStatus({
      list: snapshot.components, success: snapshot.success
    }, targets).completed;
  });
}

module.exports = {
  validUpgradeTargets,
  normalizeUpgradeSubmission,
  normalizeUpgradeStatus,
  updateUpgradeRegionSnapshot,
  isUpgradeComplete
};
