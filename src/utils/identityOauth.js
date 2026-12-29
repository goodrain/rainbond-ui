const identityTypes = ['auth0', 'feishu'];
const identityErrors = ['binding_required', 'identity_conflict', 'identity_unavailable', 'invalid_flow', 'authentication_failed'];

function isIdentityType(type) {
  return identityTypes.includes(type);
}

function callbackPath(type) {
  return isIdentityType(type) ? '/console/oauth/identity/callback' : '/console/oauth/redirect';
}

function callbackDomain(uri = '') {
  return uri.replace(/\/console\/oauth\/(?:identity\/callback|redirect)$/, '');
}

function providerLabel(type, customLabel) {
  if (type === 'auth0') return 'Auth0';
  if (type === 'feishu') return 'Feishu';
  if (type === 'custom') return customLabel || '自定义';
  return type;
}

function identityErrorCode(error) {
  const code = error && error.response && error.response.data && error.response.data.identity_error;
  return identityErrors.includes(code) ? code : 'authentication_failed';
}

function isValidHttpsOrigin(value) {
  if (typeof value !== 'string' || !value || /\s/.test(value)) {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      ['', '/'].includes(url.pathname)
    );
  } catch (error) {
    return false;
  }
}

function normalizeCustomEndpointPath(pathValue) {
  const trimmed = typeof pathValue === 'string' ? pathValue.trim() : '';
  if (!trimmed) {
    return '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `/${trimmed.replace(/^\/+/, '')}`;
}

function isValidCustomEndpointPath(value) {
  if (typeof value !== 'string' || !value.trim() || /\s/.test(value.trim())) {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed.startsWith('//') || trimmed.includes('#')) {
    return false;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      return !url.username && !url.password && Boolean(url.pathname) && url.pathname !== '/';
    } catch (error) {
      return false;
    }
  }
  const normalized = normalizeCustomEndpointPath(trimmed);
  return normalized.length > 1 && !normalized.startsWith('//');
}

function buildCustomEndpointUrl(homeUrl, pathValue) {
  const base = String(homeUrl || '').trim().replace(/\/+$/, '');
  const normalizedPath = normalizeCustomEndpointPath(pathValue);
  if (!normalizedPath) {
    return '';
  }
  if (/^https?:\/\//i.test(normalizedPath)) {
    return normalizedPath;
  }
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

function extractCustomEndpointPath(fullUrl, homeUrl, fallback = '') {
  const full = String(fullUrl || '').trim();
  if (!full) {
    return fallback;
  }
  const base = String(homeUrl || '').trim().replace(/\/+$/, '');
  if (base && full.startsWith(base)) {
    const rest = full.slice(base.length);
    if (!rest || rest === '/') {
      return fallback;
    }
    return rest.startsWith('/') ? rest : `/${rest}`;
  }
  try {
    const parsed = new URL(full);
    const extracted = `${parsed.pathname || ''}${parsed.search || ''}`;
    return extracted && extracted !== '/' ? extracted : fallback;
  } catch (error) {
    return full.startsWith('/') ? full : `/${full}`;
  }
}

function providerAuthorizeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch (error) {
    return null;
  }
}

function platformOAuthPayload(values) {
  const {
    redirect_domain,
    tenant_key,
    auth_path,
    access_token_path,
    api_path,
    ...rest
  } = values;
  const oauth_type = String(values.oauth_type || '').toLowerCase();
  const identity = isIdentityType(oauth_type);
  const homes = {
    github: 'https://github.com',
    aliyun: 'https://oauth.aliyun.com',
    dingtalk: 'https://oapi.dingtalk.com',
    feishu: 'https://open.feishu.cn'
  };
  const cleanHome = oauth_type === 'custom'
    ? String(values.home_url || '').trim().replace(/\/+$/, '')
    : (homes[oauth_type] || values.home_url);
  const payload = {
    ...rest,
    oauth_type,
    home_url: cleanHome,
    redirect_uri: String(redirect_domain || '').replace(/\/$/, '') + callbackPath(oauth_type),
    auto_create_user: (identity || oauth_type === 'gitlab' || oauth_type === 'custom') && values.auto_create_user === true,
    is_console: true,
    system: true
  };
  if (identity) {
    payload.is_git = false;
    payload.provider_config = oauth_type === 'feishu' ? { tenant_key: tenant_key || '' } : {};
    if (!payload.client_secret) delete payload.client_secret;
  } else if (oauth_type === 'custom') {
    payload.is_git = false;
    payload.auth_path = normalizeCustomEndpointPath(auth_path);
    payload.access_token_path = normalizeCustomEndpointPath(access_token_path);
    payload.api_path = normalizeCustomEndpointPath(api_path);
    payload.auth_url = buildCustomEndpointUrl(cleanHome, auth_path) || values.auth_url || '';
    payload.access_token_url = buildCustomEndpointUrl(cleanHome, access_token_path) || values.access_token_url || '';
    payload.api_url = buildCustomEndpointUrl(cleanHome, api_path) || values.api_url || '';
  }
  return payload;
}

function privateOAuthRecords(records = []) {
  return records
    .filter(item => !item.system && !isIdentityType(item.oauth_type) && item.oauth_type !== 'custom')
    .map(item => ({ ...item }));
}

module.exports = {
  isIdentityType,
  callbackPath,
  callbackDomain,
  providerLabel,
  identityErrorCode,
  isValidHttpsOrigin,
  normalizeCustomEndpointPath,
  isValidCustomEndpointPath,
  buildCustomEndpointUrl,
  extractCustomEndpointPath,
  providerAuthorizeUrl,
  platformOAuthPayload,
  privateOAuthRecords
};
