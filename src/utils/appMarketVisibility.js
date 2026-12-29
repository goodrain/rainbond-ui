function isExternalMarketEnabled(rainbondInfo, enterprise) {
  if (rainbondInfo && rainbondInfo.disable_cloud_market === true) {
    return false;
  }
  if (enterprise && enterprise.disable_cloud_market === true) {
    return false;
  }
  if (
    rainbondInfo &&
    rainbondInfo.cloud_market &&
    rainbondInfo.cloud_market.enable === false
  ) {
    return false;
  }
  if (
    enterprise &&
    enterprise.cloud_market &&
    enterprise.cloud_market.enable === false
  ) {
    return false;
  }
  return true;
}

function shouldShowLocalMarketEntry(options = {}) {
  const {
    externalMarketEnabled = true,
    hasLocalMarketApps = false,
    marketStoresCount = 0,
    loadingStores = false
  } = options;
  if (hasLocalMarketApps) {
    return true;
  }
  if (!externalMarketEnabled) {
    return true;
  }
  if (!loadingStores && marketStoresCount === 0) {
    return true;
  }
  return false;
}

module.exports = {
  isExternalMarketEnabled,
  shouldShowLocalMarketEntry
};
