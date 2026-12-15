const normalizeCnbPolicyVersion = (policyKey, version) => {
  const value = String(version || '').trim();
  if (!value) {
    return '';
  }

  if (policyKey === 'java') {
    if (value.startsWith('1.')) {
      return value.slice(2).split('.', 1)[0];
    }
    return value.split('.', 1)[0];
  }

  if (policyKey === 'python') {
    const normalized = value.startsWith('python-') ? value.slice('python-'.length) : value;
    const parts = normalized.split('.');
    return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : normalized;
  }

  if (policyKey === 'golang') {
    const normalized = value.startsWith('go') ? value.slice(2) : value;
    const parts = normalized.split('.');
    return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : normalized;
  }

  if (policyKey === 'php' || policyKey === 'dotnet') {
    const parts = value.split('.');
    return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : value;
  }

  return value;
};

const extractCnbMajorVersion = version => {
  const match = String(version || '').trim().match(/^(\d+)(?:\.|$)/);
  return match ? match[1] : '';
};

const resolveCnbPolicyVersion = (policyKey, versions = [], currentValue = '', defaultValue = '', runtimePolicy = {}) => {
  const visibleVersions = Array.isArray(versions) ? versions.filter(Boolean) : [];
  const normalizedCurrent = normalizeCnbPolicyVersion(policyKey, currentValue);
  // Keep supported selections; retired selections prefer same-major Node.js updates
  // before falling back to this environment's declared default.
  const availableVersions = Array.isArray(runtimePolicy.available_versions) ? runtimePolicy.available_versions : runtimePolicy.visible_versions || visibleVersions;
  if (normalizedCurrent && availableVersions.includes(normalizedCurrent)) {
    return normalizedCurrent;
  }

  if (runtimePolicy.runtime_state && runtimePolicy.runtime_state !== 'verified' ||
      runtimePolicy.version_source === 'default' && runtimePolicy.runtime_state !== 'verified') {
    return '';
  }

  if (policyKey === 'nodejs' && normalizedCurrent) {
    const currentMajor = extractCnbMajorVersion(normalizedCurrent);
    if (currentMajor) {
      const sameMajorVersions = visibleVersions.filter(
        version => extractCnbMajorVersion(version) === currentMajor
      );
      if (sameMajorVersions.length) {
        const normalizedDefault = normalizeCnbPolicyVersion(policyKey, defaultValue);
        if (normalizedDefault && sameMajorVersions.includes(normalizedDefault)) {
          return normalizedDefault;
        }
        return sameMajorVersions[sameMajorVersions.length - 1];
      }
    }
  }

  const normalizedDefault = normalizeCnbPolicyVersion(policyKey, defaultValue);
  if (normalizedDefault && visibleVersions.includes(normalizedDefault)) {
    return normalizedDefault;
  }

  return '';
};

const needsCnbDefaultSelection = (policyKey, runtimePolicy = {}, savedVersion = '', value = '', userSelected = false) => {
  const available = runtimePolicy.available_versions || runtimePolicy.visible_versions || [];
  const saved = normalizeCnbPolicyVersion(policyKey, savedVersion);
  const current = normalizeCnbPolicyVersion(policyKey, value);
  if (userSelected && available.includes(current)) return false;
  return !saved || !available.includes(saved) || current !== saved;
};

const getCnbSelectableVersions = (runtimePolicy = {}) => {
  const visible = Array.isArray(runtimePolicy.visible_versions) ? runtimePolicy.visible_versions : [];
  const available = Array.isArray(runtimePolicy.available_versions) ? runtimePolicy.available_versions : visible;
  const allowed = Array.isArray(runtimePolicy.allowed_versions) ? runtimePolicy.allowed_versions : visible;
  return visible.filter(version => available.includes(version) && allowed.includes(version));
};

const isCnbPolicyVersionSupported = (policyKey, versions = [], value = '') => {
  const normalized = normalizeCnbPolicyVersion(policyKey, value);
  return Boolean(normalized && Array.isArray(versions) && versions.includes(normalized));
};

const normalizeCnbArchitecture = value => {
  const architecture = String(value || '').trim().toLowerCase();
  return { x86_64: 'amd64', x64: 'amd64', aarch64: 'arm64' }[architecture] || architecture;
};

const getCnbArchitectureState = (runtimePolicy = {}, architecture = '') => {
  const known = Object.prototype.hasOwnProperty.call(runtimePolicy, 'supported_architectures');
  const supportedArchitectures = Array.isArray(runtimePolicy.supported_architectures)
    ? runtimePolicy.supported_architectures.map(normalizeCnbArchitecture).filter(value => value === 'amd64' || value === 'arm64')
    : [];
  const targetArchitecture = normalizeCnbArchitecture(architecture || runtimePolicy.target_architecture);
  return {
    supportedArchitectures,
    targetArchitecture,
    known,
    unsupported: known && (!supportedArchitectures.length || Boolean(targetArchitecture) && !supportedArchitectures.includes(targetArchitecture))
  };
};

const createCnbArchitectureValidator = (runtimePolicy, architecture, message) => (rule, value, callback) => {
  callback(getCnbArchitectureState(runtimePolicy, architecture).unsupported ? message : undefined);
};

const createCnbPolicyVersionValidator = (policyKey, versions, message) => (rule, value, callback) => {
  callback(isCnbPolicyVersionSupported(policyKey, versions, value) ? undefined : message);
};

module.exports = {
  needsCnbDefaultSelection,
  getCnbSelectableVersions,
  normalizeCnbPolicyVersion,
  resolveCnbPolicyVersion,
  isCnbPolicyVersionSupported,
  createCnbPolicyVersionValidator,
  getCnbArchitectureState,
  createCnbArchitectureValidator
};
