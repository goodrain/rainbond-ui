// Keep the decision shown on the page and in the confirmation dialog in sync.
// A deferred download check is different from a missing availability guarantee.
const checksOf = region => Array.isArray(region?.preflight?.checks)
  ? region.preflight.checks.filter(Boolean) : [];

function regionBlocked(region) {
  return region?.success !== true || region.preflight?.ready === false ||
    region.preflight_status === 'fail' || region.preflight?.status === 'fail' ||
    checksOf(region).some(check => check.status === 'fail');
}

function regionUnknown(region) {
  const status = region?.preflight_status || region?.preflight?.status;
  return status !== 'pass' || region?.preflight?.status === 'unknown' ||
    checksOf(region).some(check => check.status !== 'pass' && check.status !== 'fail');
}

const reasons = {
  NODE_DISK_PRESSURE: 'diskFull',
  DATABASE_DISK_LOW: 'diskFull',
  CLUSTER_NODES_NOT_READY: 'noNodes',
  DATABASE_NOT_WRITABLE: 'databaseReadOnly',
  OPERATOR_NOT_READY: 'updaterOffline',
  UPGRADE_PLANNING_READ_FAILED: 'clusterOffline',
  UPGRADE_COMPONENT_UNAVAILABLE: 'componentOffline'
};

function blockedReason(region) {
  const check = checksOf(region).find(item => item.status === 'fail');
  const code = region.preflight_code || check?.code || region.preflight?.code;
  if (Object.prototype.hasOwnProperty.call(reasons, code)) return reasons[code];
  if (/DiskPressure|NODE_DISK_PRESSURE/i.test(region.error)) return 'diskFull';
  return 'clusterFailed';
}

function describePreview(preview) {
  if (!preview) return { title: 'preflightRunning', tone: 'pending' };
  const regions = (preview.regions || []).filter(Boolean);
  if (!preview.canUpgrade) {
    // Other regions are often marked aborted when one region fails. Show the actual cause first.
    const failures = regions.filter(region => regionBlocked(region) &&
      region.preflight_code !== 'UPGRADE_PLANNING_ABORTED');
    const first = failures.find(region => blockedReason(region) !== 'clusterFailed') || failures[0];
    return {
      title: 'preflightBlocked', tone: 'blocked',
      reason: first ? blockedReason(first) : preview.reason || 'checkUnavailable',
      region: first?.region_name
    };
  }
  const warnings = [];
  regions.filter(regionUnknown).forEach(region => {
    const pending = checksOf(region).filter(check => check.status !== 'pass');
    if (region.preflight_status === 'legacy_core_no_preflight') warnings.push('oldChecks');
    else if (!pending.length) warnings.push('unknownChecks');
    pending.forEach(check => {
      if (check.code === 'IMAGE_PULL_NOT_PREPULLED' && check.name === 'target_images') return;
      if (check.code === 'LEGACY_OPERATOR_LIMITED_PROTECTION') warnings.push('limitedProtection');
      else if (check.code === 'LEGACY_CORE_PREFLIGHT_UNAVAILABLE') warnings.push('oldChecks');
      else warnings.push('unknownChecks');
    });
  });
  if (warnings.length) {
    const reason = warnings.includes('limitedProtection') ? 'limitedProtection' : warnings[0];
    const title = reason === 'limitedProtection' ? 'consoleRisk' : 'preflightCaution';
    return { title, tone: 'warning', reason, more: warnings.some(item => item !== reason) };
  }
  return { title: 'preflightPassed', tone: 'ready',
    reason: regions.some(regionUnknown) ? 'deferredCheck' : 'upgradeImpact' };
}

module.exports = { checksOf, regionBlocked, regionUnknown, describePreview };
