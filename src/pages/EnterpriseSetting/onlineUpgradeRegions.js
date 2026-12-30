// Capture the configured cluster identities before submitting any update.
function expectedUpgradeRegions(clusters) {
  if (!Array.isArray(clusters) || !clusters.length) return [];
  const names = clusters.map(cluster => cluster && cluster.region_name);
  if (names.some(name => typeof name !== 'string' || !name || name !== name.trim()) || new Set(names).size !== names.length) return [];
  return names;
}

function matchesExpectedUpgradeRegions(expected, receipts) {
  if (!Array.isArray(expected)) return false;
  const expectedNames = expectedUpgradeRegions(expected.map(region_name => ({ region_name })));
  const receivedNames = expectedUpgradeRegions(receipts);
  return expectedNames.length > 0 && receivedNames.length === expectedNames.length
    && expectedNames.every(name => receivedNames.includes(name));
}

function sameUpgradeTargets(left, right) {
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) || Array.isArray(right)) return false;
  const names = Object.keys(left);
  return names.length > 0 && names.length === Object.keys(right).length
    && names.every(name => Object.prototype.hasOwnProperty.call(right, name) && left[name] === right[name]);
}

// Equality only; the shared protocol validator owns all plan authorization rules.
function sameUpgradePlans(left, right) {
  if (!left || !right || left.plan_version !== right.plan_version
    || !matchesExpectedUpgradeRegions(left.expected_regions, right.regions)
    || !matchesExpectedUpgradeRegions(right.expected_regions, left.regions)) return false;
  return left.regions.every(region => {
    const other = right.regions.find(item => item.region_name === region.region_name);
    return region.namespace === other.namespace && sameUpgradeTargets(region.targets, other.targets)
      && Array.isArray(region.omitted_components) && Array.isArray(other.omitted_components)
      && region.omitted_components.length === other.omitted_components.length
      && region.omitted_components.every(item => other.omitted_components.some(value => value.name === item.name && value.reason === item.reason));
  });
}

// Frozen pre-plan records can only resume their complete original target map.
// Cached phase and cached rollout observations are never acceptance evidence.
function acceptedLegacyUpgrade(value, targets, names) {
  return value && !Object.prototype.hasOwnProperty.call(value, 'plan')
    && !Object.prototype.hasOwnProperty.call(value, 'submissionReceipt')
    && value.submissionFailed === false && matchesExpectedUpgradeRegions(names, value.regions)
    && value.regions.every(region => region.success === true && sameUpgradeTargets(region.targets, targets)
      && (region.omitted_components === undefined || Array.isArray(region.omitted_components) && region.omitted_components.length === 0));
}

// The shared request wrapper contains envelope.data.response_data === envelope.
// Persist protocol fields, never that wrapper graph or cached rollout evidence.
function projectUpgradeReceipt(response) {
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const scalar = value => value === null || ['string', 'number', 'boolean'].includes(typeof value) ? value : null;
  const pick = (value, keys) => Object.fromEntries(keys.filter(key => value && Object.prototype.hasOwnProperty.call(value, key))
    .map(key => [key, scalar(value[key])]));
  const envelope = record(response && response.response_data) ? response.response_data : response;
  const payload = record(envelope && envelope.data) ? envelope.data : response;
  const projected = pick(response, ['_code', 'status_code', 'code', '__onlineUpgradeRequestFailure', '__rainbondRequestFailure',
    'failure_phase', 'upgrade_request_phase', 'error']);
  const data = pick(payload, ['success', 'plan_version']);
  data.expected_regions = Array.isArray(payload && payload.expected_regions) ? payload.expected_regions.map(scalar) : null;
  data.regions = Array.isArray(payload && payload.regions) ? payload.regions.map(region => {
    if (!record(region)) return null;
    const result = pick(region, ['region_name', 'namespace', 'phase', 'success', 'error', 'preflight_code', 'http_status',
      'upgrade_id', 'watchdog_status', 'watchdog_job']);
    result.targets = record(region.targets) ? Object.fromEntries(Object.entries(region.targets).map(([name, image]) => [name, scalar(image)])) : null;
    if (record(region.previous_targets)) {
      result.previous_targets = Object.fromEntries(Object.entries(region.previous_targets).map(([name, image]) => [name, scalar(image)]));
    }
    result.omitted_components = Array.isArray(region.omitted_components) ? region.omitted_components.map(item =>
      record(item) && Object.keys(item).length === 2 ? pick(item, ['name', 'reason']) : null) : null;
    result.components = Array.isArray(region.components) ? region.components.map(item => record(item)
      ? pick(item, ['name', 'target_image', 'previous_image', 'status', 'message', 'generation']) : null) : null;
    return result;
  }) : null;
  projected.response_data = { ...pick(envelope, ['code', 'msg', 'msg_show']), data };
  return projected;
}

module.exports = { expectedUpgradeRegions, matchesExpectedUpgradeRegions, sameUpgradeTargets, sameUpgradePlans, acceptedLegacyUpgrade,
  projectUpgradeReceipt };
