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

module.exports = { expectedUpgradeRegions, matchesExpectedUpgradeRegions };
