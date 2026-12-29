const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  isExternalMarketEnabled,
  shouldShowLocalMarketEntry
} = require('./appMarketVisibility');

test('isExternalMarketEnabled honors disable_cloud_market and cloud_market.enable flags', () => {
  assert.equal(isExternalMarketEnabled({}, {}), true);
  assert.equal(isExternalMarketEnabled({ disable_cloud_market: false, cloud_market: { enable: true } }, {}), true);
  assert.equal(isExternalMarketEnabled({ disable_cloud_market: true }, {}), false);
  assert.equal(isExternalMarketEnabled({}, { disable_cloud_market: true }), false);
  assert.equal(isExternalMarketEnabled({ cloud_market: { enable: false } }, {}), false);
  assert.equal(isExternalMarketEnabled({}, { cloud_market: { enable: false } }), false);
});

test('shouldShowLocalMarketEntry keeps local market visible when external market is disabled or empty', () => {
  // External market disabled -> local component library must stay visible even if empty
  assert.equal(
    shouldShowLocalMarketEntry({
      externalMarketEnabled: false,
      hasLocalMarketApps: false,
      marketStoresCount: 0,
      loadingStores: false
    }),
    true
  );

  // External market enabled with active stores and empty local -> keep hiding empty local library
  assert.equal(
    shouldShowLocalMarketEntry({
      externalMarketEnabled: true,
      hasLocalMarketApps: false,
      marketStoresCount: 1,
      loadingStores: false
    }),
    false
  );

  // External market enabled with active stores and local apps -> show both
  assert.equal(
    shouldShowLocalMarketEntry({
      externalMarketEnabled: true,
      hasLocalMarketApps: true,
      marketStoresCount: 1,
      loadingStores: false
    }),
    true
  );

  // External market enabled but 0 active stores after load -> keep local library visible
  assert.equal(
    shouldShowLocalMarketEntry({
      externalMarketEnabled: true,
      hasLocalMarketApps: false,
      marketStoresCount: 0,
      loadingStores: false
    }),
    true
  );
});

test('Explore and OauthForm wire visibility and custom auto_create_user controls', () => {
  const exploreSource = fs.readFileSync(
    path.resolve(__dirname, '../pages/Explore/index.js'),
    'utf8'
  );
  assert.match(exploreSource, /isExternalMarketEnabled/);
  assert.match(exploreSource, /showExternalMarket\s*&&/);

  const oauthFormSource = fs.readFileSync(
    path.resolve(__dirname, '../components/OauthForm/index.js'),
    'utf8'
  );
  assert.match(oauthFormSource, /oauthType === 'gitlab' \|\| isCustom \|\| identity/);
  assert.match(oauthFormSource, /values\.oauth_type === 'custom'/);
});
