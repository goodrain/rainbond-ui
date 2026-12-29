const assert = require('assert');
const {
  callbackPath, callbackDomain, platformOAuthPayload, privateOAuthRecords,
  identityErrorCode, isValidHttpsOrigin, providerAuthorizeUrl, providerLabel,
  isValidCustomEndpointPath, buildCustomEndpointUrl, extractCustomEndpointPath
} = require('./identityOauth');

const base = {
  name: 'Enterprise login', oauth_type: 'auth0', client_id: '$CLIENT_ID',
  redirect_domain: 'https://console.example.com/', home_url: 'https://tenant.auth0.com',
  client_secret: '', auto_create_user: true
};
const auth0 = platformOAuthPayload(base);
assert.strictEqual(auth0.redirect_uri, 'https://console.example.com/console/oauth/identity/callback');
assert.strictEqual(auth0.auto_create_user, true);
assert.strictEqual(auth0.system, true);
assert.strictEqual(auth0.is_git, false);
assert.strictEqual('client_secret' in auth0, false, 'blank secret must preserve the stored credential');
assert.deepStrictEqual(auth0.provider_config, {});
assert.strictEqual(platformOAuthPayload({ ...base, client_secret: '$NEW_SECRET' }).client_secret, '$NEW_SECRET');
const feishu = platformOAuthPayload({ ...base, oauth_type: 'feishu', tenant_key: 'allowed-enterprise' });
assert.strictEqual(feishu.home_url, 'https://open.feishu.cn');
assert.deepStrictEqual(feishu.provider_config, { tenant_key: 'allowed-enterprise' });
assert.strictEqual('tenant_key' in feishu, false);
assert.strictEqual(callbackDomain(feishu.redirect_uri), 'https://console.example.com');
assert.strictEqual(callbackDomain('https://console.example.com/console/oauth/redirect'), 'https://console.example.com');
assert.strictEqual(callbackPath('gitlab'), '/console/oauth/redirect');
assert.strictEqual(platformOAuthPayload({ ...base, oauth_type: 'gitlab' }).auto_create_user, true);
assert.strictEqual(platformOAuthPayload({ ...base, oauth_type: 'github' }).auto_create_user, false);

const privateGit = { service_id: 3, oauth_type: 'gitlab', system: false };
const rows = [{ service_id: 1, oauth_type: 'auth0' }, { service_id: 2, oauth_type: 'feishu', system: true },
  privateGit, { service_id: 4, oauth_type: 'gitlab', system: true }];
assert.deepStrictEqual(privateOAuthRecords(rows), [privateGit], 'personal changes must not resend managed identity services');
assert.notStrictEqual(privateOAuthRecords(rows)[0], privateGit, 'private edits must not mutate fetched records');

for (const code of ['binding_required', 'identity_conflict', 'identity_unavailable', 'invalid_flow', 'authentication_failed']) {
  assert.strictEqual(identityErrorCode({ response: { data: { identity_error: code } } }), code);
}
assert.strictEqual(identityErrorCode({ response: { data: { identity_error: '<untrusted>' } } }), 'authentication_failed');
assert.strictEqual(identityErrorCode(), 'authentication_failed');
assert.strictEqual(providerAuthorizeUrl('javascript:alert(1)'), null);
assert.strictEqual(providerAuthorizeUrl('https://user:password@example.com/authorize'), null);
assert.strictEqual(providerAuthorizeUrl('http://example.com/authorize'), null);
assert.strictEqual(providerAuthorizeUrl('https://tenant.auth0.com/authorize?state=placeholder'), 'https://tenant.auth0.com/authorize?state=placeholder');
assert.strictEqual(isValidHttpsOrigin('https://tenant.auth0.com'), true);
assert.strictEqual(isValidHttpsOrigin('https://tenant.auth0.com/'), true);
assert.strictEqual(isValidHttpsOrigin('https://10.254.62.195:8443'), true);
assert.strictEqual(isValidHttpsOrigin('http://10.254.62.195:7070'), false);
assert.strictEqual(isValidHttpsOrigin('tenant.auth0.com'), false);
assert.strictEqual(isValidHttpsOrigin('https://tenant.auth0.com/authorize'), false);
assert.strictEqual(isValidHttpsOrigin('https://user:pass@tenant.auth0.com'), false);
assert.strictEqual(isValidHttpsOrigin('https://tenant.auth0.com?a=1'), false);
assert.strictEqual(isValidHttpsOrigin('https://tenant.auth0.com#frag'), false);
assert.strictEqual(isValidHttpsOrigin(' https://tenant.auth0.com '), false);
assert.strictEqual(isValidHttpsOrigin(''), false);

// Custom OAuth service URL + path tests
assert.strictEqual(providerLabel('custom'), '自定义');
assert.strictEqual(providerLabel('custom', 'Custom'), 'Custom');
assert.strictEqual(callbackPath('custom'), '/console/oauth/redirect');
assert.strictEqual(isValidCustomEndpointPath('/esc-sso/oauth2.0/authorize'), true);
assert.strictEqual(isValidCustomEndpointPath('esc-sso/oauth2.0/authorize'), true);
assert.strictEqual(isValidCustomEndpointPath('/'), false);
assert.strictEqual(isValidCustomEndpointPath('//evil.com/auth'), false);
assert.strictEqual(isValidCustomEndpointPath(''), false);
assert.strictEqual(
  buildCustomEndpointUrl('https://iam.qiuer.net/', '/esc-sso/oauth2.0/authorize'),
  'https://iam.qiuer.net/esc-sso/oauth2.0/authorize'
);
assert.strictEqual(
  extractCustomEndpointPath('https://iam.qiuer.net/esc-sso/oauth2.0/authorize', 'https://iam.qiuer.net', '/oauth/authorize'),
  '/esc-sso/oauth2.0/authorize'
);
const customPayload = platformOAuthPayload({
  name: '竹云SSO',
  oauth_type: 'custom',
  home_url: 'https://iam.qiuer.net/',
  auth_path: '/esc-sso/oauth2.0/authorize',
  access_token_path: '/esc-sso/oauth2.0/accessToken',
  api_path: '/esc-sso/oauth2.0/profile',
  client_id: 'f7318ccc55954e4cd578',
  client_secret: 'sec-1',
  redirect_domain: 'https://rainbond-lab.gtjaqh.cloud/'
});
assert.strictEqual(customPayload.home_url, 'https://iam.qiuer.net');
assert.strictEqual(customPayload.auth_path, '/esc-sso/oauth2.0/authorize');
assert.strictEqual(customPayload.auth_url, 'https://iam.qiuer.net/esc-sso/oauth2.0/authorize');
assert.strictEqual(customPayload.access_token_url, 'https://iam.qiuer.net/esc-sso/oauth2.0/accessToken');
assert.strictEqual(customPayload.api_url, 'https://iam.qiuer.net/esc-sso/oauth2.0/profile');
assert.strictEqual(customPayload.redirect_uri, 'https://rainbond-lab.gtjaqh.cloud/console/oauth/redirect');
assert.strictEqual(customPayload.is_git, false);
assert.strictEqual(customPayload.auto_create_user, false);

const customAutoCreatePayload = platformOAuthPayload({
  name: '竹云SSO',
  oauth_type: 'custom',
  home_url: 'https://iam.qiuer.net/',
  auth_path: '/esc-sso/oauth2.0/authorize',
  access_token_path: '/esc-sso/oauth2.0/accessToken',
  api_path: '/esc-sso/oauth2.0/profile',
  client_id: 'f7318ccc55954e4cd578',
  client_secret: 'sec-1',
  redirect_domain: 'https://rainbond-lab.gtjaqh.cloud/',
  auto_create_user: true
});
assert.strictEqual(customAutoCreatePayload.auto_create_user, true);
console.log('identity OAuth payload, privacy and error contract tests passed');
