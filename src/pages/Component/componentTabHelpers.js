const ADVANCED_SUBTAB_MAP = {
  mnt: 'environmentConfiguration',
  storage: 'environmentConfiguration',
  port: 'port',
  relation: 'relation',
  resource: 'setting',
  source: 'setting',
  setting: 'setting',
  parameter: 'parameter',
  plugin: 'overview'
};

function getDefaultComponentTab(appDetail, isShowThirdParty = false) {
  const method = appDetail && appDetail.service && appDetail.service.extend_method;
  if (isShowThirdParty) {
    return 'thirdPartyServices';
  }
  if (method === 'kubeblocks_component') {
    return 'databaseOverview';
  }
  return 'overview';
}

function normalizeComponentTabTarget(tab, subTab = '', appDetail = {}, isShowThirdParty = false) {
  const method = appDetail && appDetail.service && appDetail.service.extend_method;
  const defaultTab = getDefaultComponentTab(appDetail, isShowThirdParty);

  if (!tab) {
    return { tab: defaultTab, section: '' };
  }

  if (isShowThirdParty) {
    if (tab === 'overview') {
      return { tab: 'thirdPartyServices', section: '' };
    }
    return { tab, section: '' };
  }

  if (method === 'kubeblocks_component') {
    if (
      tab === 'overview' ||
      tab === 'monitor' ||
      tab === 'plugin' ||
      tab === 'mnt' ||
      tab === 'environmentConfiguration' ||
      tab === 'resource'
    ) {
      return { tab: 'databaseOverview', section: '' };
    }
    if (tab === 'expansion') {
      return { tab: 'databaseExpansion', section: '' };
    }
    if (tab === 'network') {
      return { tab: 'port', section: '' };
    }
    if (tab === 'advancedSettings') {
      if (subTab === 'port') {
        return { tab: 'port', section: '' };
      }
      if (subTab === 'relation') {
        return { tab: 'relation', section: '' };
      }
      return { tab: 'parameter', section: '' };
    }
    return { tab, section: '' };
  }

  if (tab === 'monitor' || tab === 'plugin') {
    return { tab: 'overview', section: '' };
  }

  if (tab === 'mnt' || tab === 'configuration') {
    return { tab: 'environmentConfiguration', section: '' };
  }

  if (tab === 'network') {
    return { tab: 'port', section: '' };
  }

  if (tab === 'resource') {
    return { tab: 'setting', section: '' };
  }

  if (tab === 'advancedSettings') {
    if (subTab && ADVANCED_SUBTAB_MAP[subTab]) {
      return { tab: ADVANCED_SUBTAB_MAP[subTab], section: '' };
    }
    return { tab: 'setting', section: '' };
  }

  return { tab, section: '' };
}

module.exports = {
  getDefaultComponentTab,
  normalizeComponentTabTarget
};
