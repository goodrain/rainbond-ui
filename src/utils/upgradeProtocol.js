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

const platformPlanningRoles = ['rbd-api', 'rbd-worker', 'rbd-chaos'];
const optionalUI = 'rbd-app-ui';
const planningRoles = [...platformPlanningRoles, optionalUI];
const validNamespace = namespace => typeof namespace === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(namespace);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function validOnlineUpgradeTargets(targets) {
  return validUpgradeTargets(targets) && Object.keys(targets).every(name => [...planningRoles, 'rbd-mq'].includes(name));
}

function validRegionNames(names) {
  return Array.isArray(names) && names.length > 0 && names.every(name =>
    typeof name === 'string' && /^[A-Za-z0-9_-]+$/.test(name)) && new Set(names).size === names.length;
}

function sameRegions(actual, expected) {
  return validRegionNames(actual) && validRegionNames(expected) && actual.length === expected.length &&
    actual.every(name => expected.includes(name));
}

// Validate a complete, versioned plan both on receipt and on persistence restore.
// Only the explicitly declared external UI may differ from the original request.
function validateUpgradePlan(plan, originalTargets, expectedRegionNames) {
  const errors = [];
  if (!validOnlineUpgradeTargets(originalTargets)) errors.push('Online targets must be a nonempty selection of rbd-api, rbd-worker, rbd-chaos, rbd-app-ui and rbd-mq.');
  if (!validRegionNames(expectedRegionNames)) errors.push('The trusted complete expected region list is required.');
  if (!isRecord(plan) || plan.plan_version !== 1) errors.push('Upgrade plan version 1 is required. Update Console and region Core before retrying.');
  if (!isRecord(plan) || !sameRegions(plan.expected_regions, expectedRegionNames)) errors.push('The server upgrade plan does not match the trusted expected regions.');
  const rawRegions = isRecord(plan) && Array.isArray(plan.regions) ? plan.regions : [];
  if (!sameRegions(rawRegions.map(region => isRecord(region) ? region.region_name : undefined), expectedRegionNames)) {
    errors.push('The upgrade plan must contain every expected region exactly once, without extra regions.');
  }
  const regions = rawRegions.map(raw => {
    const region = isRecord(raw) ? raw : {};
    const regionName = text(region.region_name, 'Unknown region');
    if (!validNamespace(region.namespace)) errors.push(`${regionName}: The configured observation namespace is required.`);
    const actual = region.targets;
    const omissions = region.omitted_components;
    const validOmissions = Array.isArray(omissions) && (omissions.length === 0 || omissions.length === 1 &&
      isRecord(omissions[0]) && Object.keys(omissions[0]).length === 2 && omissions[0].name === optionalUI &&
      omissions[0].reason === 'not_managed_in_region' && validOnlineUpgradeTargets(originalTargets) && own(originalTargets, optionalUI));
    if (!validOmissions) errors.push(`${regionName}: Only an explicit rbd-app-ui not_managed_in_region omission is supported.`);
    const omitUI = validOmissions && omissions.length === 1;
    const expectedTargets = validOnlineUpgradeTargets(originalTargets) ? Object.keys(originalTargets).filter(name => !omitUI || name !== optionalUI) : [];
    if (validOnlineUpgradeTargets(originalTargets) && expectedTargets.length === 0) {
      errors.push(`${regionName}: NO_APPLICABLE_TARGETS: The requested UI is not managed in this region; no component can be upgraded.`);
    }
    if (!validOnlineUpgradeTargets(actual) || Object.keys(actual).length !== expectedTargets.length ||
      expectedTargets.some(name => !own(actual, name) || actual[name] !== originalTargets[name])) {
      errors.push(`${regionName}: Actual targets must preserve every requested image exactly; only the declared external UI may be omitted.`);
    }
    return {
      region_name: typeof region.region_name === 'string' ? region.region_name : '',
      namespace: region.namespace,
      targets: isRecord(actual) ? { ...actual } : {},
      omitted_components: Array.isArray(omissions) ? omissions.map(item => isRecord(item) ? { ...item } : item) : []
    };
  });
  const success = errors.length === 0;
  return {
    success, regions, errors,
    plan: success ? { plan_version: 1, expected_regions: [...expectedRegionNames], regions } : null
  };
}

function normalizeUpgradeSubmission(response, originalTargets, expectedRegionNames) {
  const { payload, failed, error } = unpack(response);
  const validated = validateUpgradePlan(payload, originalTargets, expectedRegionNames);
  const errors = [...validated.errors];
  const submitted = Array.isArray(payload.regions) && payload.regions.length > 0 &&
    payload.regions.every(region => isRecord(region) && region.phase === 'submit') &&
    response && response.upgrade_request_phase !== 'preview' && response.failure_phase !== 'preview';
  if (!submitted) errors.push('An actual submission receipt with phase submit is required; a preview cannot confirm an upgrade.');
  if (failed) errors.push(error || 'The upgrade request failed.');
  if (payload.success !== true) errors.push(error || 'The upgrade request was not accepted by all regions.');
  const regions = Array.isArray(payload.regions) ? payload.regions.map((raw, index) => {
    const region = isRecord(raw) ? raw : {};
    const plan = validated.regions[index];
    const regionName = text(region.region_name, 'Unknown region');
    const components = Array.isArray(region.components) ? region.components.filter(isRecord) : [];
    const indexed = indexedComponents(components);
    const actualTargets = plan && plan.targets;
    const names = validOnlineUpgradeTargets(actualTargets) ? Object.keys(actualTargets) : [];
    const details = components.filter(component => component.status !== 'Accepted').map(component =>
      `${text(component.name, 'component')}: ${text(component.message, 'Upgrade request failed.')}`);
    const completeReceipt = submitted && validated.success && indexed && region.components.length === components.length &&
      names.length > 0 && components.length === names.length && names.every(name =>
        indexed[name] && indexed[name].status === 'Accepted' && indexed[name].target_image === actualTargets[name]);
    const success = region.success === true && !!completeReceipt && !text(region.error);
    const regionError = success ? '' : [text(region.error), ...details].filter(Boolean).join('; ') ||
      (!components.length ? 'Component acceptance evidence is unavailable. Update the region Core API before automatic verification.' : 'Component acceptance or the regional upgrade plan is incomplete or unverified.');
    if (!success) errors.push(`${regionName}: ${regionError}`);
    return { ...region, ...(plan || {}), success, components, error: regionError };
  }) : [];
  if (!regions.length) errors.push('No region returned an upgrade acceptance result.');
  return { success: errors.length === 0 && regions.every(region => region.success), regions, errors, plan: submitted ? validated.plan : null };
}

const digestLengths = { sha256: 64, sha384: 96, sha512: 128 };
const knownRuntimePrefix = /^(?:docker-pullable|docker|containerd|cri-o|crio):\/\//;

function canonicalDigest(value) {
  if (typeof value !== 'string' || value !== value.trim()) return '';
  const match = /^(sha256|sha384|sha512):([a-f0-9]+)$/.exec(value);
  return match && match[2].length === digestLengths[match[1]] ? value : '';
}

function namedImage(value) {
  if (typeof value !== 'string' || !value || /\s|:\/\/|[?#]/.test(value)) return null;
  const parts = value.split('@');
  const digest = parts.length === 2 ? canonicalDigest(parts[1]) : '';
  if (parts.length > 2 || parts.length === 2 && !digest) return null;
  let repository = parts[0];
  const lastColon = repository.lastIndexOf(':');
  let tag = 'latest';
  if (lastColon > repository.lastIndexOf('/')) {
    tag = repository.slice(lastColon + 1);
    repository = repository.slice(0, lastColon);
  }
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(tag)) return null;
  const segments = repository.split('/');
  const first = segments[0];
  const hasRegistry = segments.length > 1 && (/[.:]/.test(first) || first === 'localhost' || first !== first.toLowerCase());
  let registry = hasRegistry ? segments.shift().toLowerCase() : 'docker.io';
  if (registry === 'index.docker.io') registry = 'docker.io';
  if (!/^(?:\[[a-f0-9:]+\]|[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)(?::[0-9]+)?$/.test(registry) ||
    segments.some(segment => !/^[a-z0-9]+(?:(?:[._]|__|[-]+)[a-z0-9]+)*$/.test(segment))) return null;
  if (registry === 'docker.io' && segments.length === 1) segments.unshift('library');
  const name = `${registry}/${segments.join('/')}`;
  return { repository: name, digest, canonical: digest ? `${name}@${digest}` : `${name}:${tag}` };
}

function runtimeImageID(value) {
  if (typeof value !== 'string' || !value || value !== value.trim()) return null;
  const unprefixed = value.replace(knownRuntimePrefix, '');
  const digest = canonicalDigest(unprefixed);
  if (digest) return { digest };
  // An image name or mutable tag alone is not an image ID.
  if (!unprefixed.includes('@')) return null;
  return namedImage(unprefixed);
}

function runtimeImageMatchesTarget(runtimeImage, imageID, target) {
  const identity = runtimeImageID(imageID);
  if (!identity || identity.repository && identity.repository !== target.repository) return false;
  // Detect the CRI configuration digest before Docker reference parsing, which
  // otherwise treats sha256:<hex> as an image named sha256 with a tag.
  if (canonicalDigest(runtimeImage)) {
    // No registry resolution or index/child inference: only the named pull ID
    // with this exact target digest can prove a pinned future-target rollout.
    return !!target.digest && identity.repository === target.repository && identity.digest === target.digest;
  }
  if (typeof runtimeImage === 'string' && /^(?:sha[0-9]+|md5):/i.test(runtimeImage)) return false;
  const runtime = namedImage(runtimeImage);
  return !!runtime && runtime.canonical === target.canonical;
}

function verifiedCompletion(component) {
  const target = namedImage(component.target_image);
  return component.status === 'Completed' && component.progress === 100 && !!target &&
    Number.isSafeInteger(component.generation) && component.generation > 0 &&
    Number.isSafeInteger(component.observed_generation) && component.observed_generation >= component.generation &&
    Array.isArray(component.pod_images) && component.pod_images.length > 0 && component.pod_images.every(pod => {
      const image = isRecord(pod) && namedImage(pod.image);
      return image && text(pod.pod_name) && text(pod.container_name) && image.canonical === target.canonical &&
        runtimeImageMatchesTarget(pod.runtime_image, pod.image_id, target) && pod.ready === true;
    });
}

function copyPlanning(planning) {
  if (!isRecord(planning)) return undefined;
  return { ...planning, components: Array.isArray(planning.components) ? planning.components.map(component =>
    isRecord(component) ? { ...component } : component) : planning.components };
}

function validatePollPlanning(planning, actualTargets, regionPlan) {
  const failed = { success: false, components: {}, error: 'Fresh regional topology does not match the upgrade plan. Refresh the plan before retrying.' };
  if (!isRecord(regionPlan) || !validNamespace(regionPlan.namespace) || !validOnlineUpgradeTargets(regionPlan.targets) ||
    Object.keys(regionPlan.targets).length !== Object.keys(actualTargets).length ||
    Object.keys(actualTargets).some(name => regionPlan.targets[name] !== actualTargets[name])) return failed;
  const omissions = regionPlan.omitted_components;
  if (!Array.isArray(omissions) || !(omissions.length === 0 || omissions.length === 1 && isRecord(omissions[0]) &&
    Object.keys(omissions[0]).length === 2 && omissions[0].name === optionalUI && omissions[0].reason === 'not_managed_in_region' &&
    !own(actualTargets, optionalUI))) return failed;
  const expectedRoles = [...planningRoles, ...(own(actualTargets, 'rbd-mq') ? ['rbd-mq'] : [])];
  if (!isRecord(planning) || planning.protocol_version !== 1 || planning.namespace !== regionPlan.namespace ||
    !Array.isArray(planning.components) || planning.components.length !== expectedRoles.length ||
    planning.components.some(component => !isRecord(component) || Object.keys(component).length !== 4 || !expectedRoles.includes(component.name) ||
      ['cr_present', 'workload_present', 'ready'].some(key => typeof component[key] !== 'boolean'))) return failed;
  const indexed = indexedComponents(planning.components);
  if (!indexed || expectedRoles.some(name => !indexed[name]) || Object.keys(actualTargets).some(name => !indexed[name])) return failed;
  if (omissions.length && (indexed[optionalUI].cr_present || indexed[optionalUI].workload_present || indexed[optionalUI].ready)) return failed;
  if (Object.keys(actualTargets).some(name => !indexed[name].cr_present || !indexed[name].workload_present)) return failed;
  return { success: true, components: indexed, error: '' };
}

function normalizeUpgradeStatus(response, actualTargets, regionPlan) {
  const { payload, failed, error } = unpack(response);
  const targetPlanning = copyPlanning(payload.target_planning);
  if (!validOnlineUpgradeTargets(actualTargets) || failed) {
    return { success: false, completed: false, components: [], target_planning: targetPlanning,
      error: error || 'Unable to verify the submitted upgrade targets. Retry the status request.' };
  }
  const topology = regionPlan === undefined ? null : validatePollPlanning(targetPlanning, actualTargets, regionPlan);
  if (topology && !topology.success) {
    return { success: false, completed: false, components: [], target_planning: targetPlanning, error: topology.error };
  }
  const components = Array.isArray(payload.list) ? payload.list.filter(isRecord).map(component => ({ ...component })) : [];
  const indexed = indexedComponents(components);
  const names = Object.keys(actualTargets);
  if (!indexed || components.length !== payload.list.length || components.length !== names.length || names.some(name =>
    !indexed[name] || indexed[name].target_image !== actualTargets[name]) || components.some(component =>
    !['Completed', 'Upgrading', 'Failed'].includes(component.status))) {
    return { success: false, completed: false, components, target_planning: targetPlanning,
      error: 'Upgrade status is incomplete or does not match the submitted targets.' };
  }
  let valid = true;
  components.forEach(component => {
    const topologyReady = !topology || topology.components[component.name].ready === true;
    if (component.status === 'Completed' && (!verifiedCompletion(component) || !topologyReady)) {
      component.status = 'Upgrading';
      component.progress = Math.min(Number(component.progress) || 0, 99);
      component.message = !topologyReady ? 'Waiting for fresh regional component readiness evidence.' :
        text(component.message, 'Waiting for target image, controller generation and running Pod evidence.');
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
    target_planning: targetPlanning,
    error: failedComponents.map(component => `${component.name}: ${component.message}`).join('; ') ||
      (!success ? error || 'The upgrade status request failed.' : !valid ? 'The target rollout is not yet verified.' : '')
  };
}

function updateUpgradeRegionSnapshot(snapshots, regionName, response, actualTargets, regionPlan) {
  const result = regionPlan !== undefined && (!isRecord(regionPlan) || regionPlan.region_name !== regionName) ?
    { success: false, completed: false, components: [], error: 'The status region does not match its upgrade plan.' } :
    normalizeUpgradeStatus(response, actualTargets, regionPlan);
  return { ...snapshots, [regionName]: result };
}

function isUpgradeComplete(expectedRegionNames, snapshots, originalTargets, plan) {
  if (!validOnlineUpgradeTargets(originalTargets) || !validRegionNames(expectedRegionNames) || !isRecord(snapshots) ||
    !sameRegions(Object.keys(snapshots), expectedRegionNames)) return false;
  const validated = plan === undefined ? null : validateUpgradePlan(plan, originalTargets, expectedRegionNames);
  if (validated && !validated.success) return false;
  return expectedRegionNames.every(regionName => {
    const snapshot = snapshots[regionName];
    if (!isRecord(snapshot)) return false;
    const regionPlan = validated ? validated.regions.find(region => region.region_name === regionName) : undefined;
    const actualTargets = regionPlan ? regionPlan.targets : originalTargets;
    // Restoring a semantic plan cannot restore proof: current poll snapshots must
    // carry the matching namespace/topology and the actual target Pod evidence.
    return snapshot.success === true && snapshot.completed === true && normalizeUpgradeStatus({
      list: snapshot.components, success: snapshot.success, target_planning: snapshot.target_planning
    }, actualTargets, regionPlan).completed;
  });
}

module.exports = {
  validUpgradeTargets,
  validOnlineUpgradeTargets,
  validateUpgradePlan,
  normalizeUpgradeSubmission,
  normalizeUpgradeStatus,
  updateUpgradeRegionSnapshot,
  isUpgradeComplete
};
