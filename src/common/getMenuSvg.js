import React from 'react';
import ModernIcon from '../components/ModernIcon';

// Menu configurations (including older plugin entries) use these public keys.
const menuIcons = {
  dashboard: 'overview',
  teams: 'team',
  users: 'user',
  clusters: 'cluster',
  shareAlt: 'apps',
  StorageMgtL: 'resources',
  resource: 'resources',
  agentConfig: 'agent',
  aiEngine: 'agent',
  market: 'market',
  gateway: 'gateway',
  plugin: 'plugin',
  extension: 'plugin',
  setting: 'settings',
  bill: 'wallet',
  logs: 'logs',
  monitoringSvg: 'overview',
  'rainbond-observability': 'overview',
  'rainbond-enterprise-alarm': 'warning',
  'rainbond-enterprise-logs': 'logs',
  k8s: 'resources',
  kubenetes: 'resources',
  Pipeline: 'gateway',
  version: 'logs',
  backup: 'resources',
  add: 'plus',
  wizard: 'plus',
  code: 'terminal',
  image: 'component',
  yaml: 'logs',
  outer: 'external',
  vm: 'terminal',
  control: 'settings',
  license: 'logs',
  limiting: 'settings',
  api: 'gateway',
  publish: 'external',
  upgrade: 'refresh',
  gray: 'component',
  spring: 'apps'
};

export default {
  getSvg(type, size = 18) {
    return Object.prototype.hasOwnProperty.call(menuIcons, type)
      ? <ModernIcon name={menuIcons[type]} size={size} />
      : type;
  }
};
