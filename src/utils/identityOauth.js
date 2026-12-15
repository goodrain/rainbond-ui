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

function providerLabel(type) {
  return type === 'auth0' ? 'Auth0' : type === 'feishu' ? 'Feishu' : type;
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

function providerAuthorizeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch (error) {
    return null;
  }
}

function platformOAuthPayload(values) {
  const { redirect_domain, tenant_key, ...rest } = values;
  const oauth_type = String(values.oauth_type || '').toLowerCase();
  const identity = isIdentityType(oauth_type);
  const homes = {
    github: 'https://github.com',
    aliyun: 'https://oauth.aliyun.com',
    dingtalk: 'https://oapi.dingtalk.com',
    feishu: 'https://open.feishu.cn'
  };
  const payload = {
    ...rest,
    oauth_type,
    home_url: homes[oauth_type] || values.home_url,
    redirect_uri: String(redirect_domain || '').replace(/\/$/, '') + callbackPath(oauth_type),
    auto_create_user: (identity || oauth_type === 'gitlab') && values.auto_create_user === true,
    is_console: true,
    system: true
  };
  if (identity) {
    payload.is_git = false;
    payload.provider_config = oauth_type === 'feishu' ? { tenant_key: tenant_key || '' } : {};
    if (!payload.client_secret) delete payload.client_secret;
  }
  return payload;
}

function privateOAuthRecords(records = []) {
  return records.filter(item => !item.system && !isIdentityType(item.oauth_type)).map(item => ({ ...item }));
}

module.exports = {
  isIdentityType, callbackPath, callbackDomain, providerLabel, identityErrorCode,
  isValidHttpsOrigin, providerAuthorizeUrl, platformOAuthPayload, privateOAuthRecords
};
