const semanticVersion = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function isValidMinimumRainbondVersion(value) {
  if (value == null || value === '') return true;
  if (typeof value !== 'string' || value.length > 128) return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  const normalized = trimmed.replace(/^v/, '');
  const match = semanticVersion.exec(normalized);
  return Boolean(match && !(match[4] || '').split('.').some(part => /^0[0-9]+$/.test(part)));
}

module.exports = { isValidMinimumRainbondVersion };
