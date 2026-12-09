import React from 'react';
import ModernIcon from '../components/ModernIcon';

// Menu configurations (including older plugin entries) use these public keys, mapped to Lucide icons.
const menuIcons = {
  home: 'home',
  dashboard: 'overview',
  teams: 'team',
  users: 'user',
  clusters: 'cluster',
  shareAlt: 'apps',
  StorageMgtL: 'storage',
  resource: 'resources',
  agentConfig: 'agent',
  aiEngine: 'agent',
  market: 'market',
  gateway: 'gateway',
  plugin: 'plugin',
  extension: 'extension',
  database: 'database',
  setting: 'settings',
  bill: 'wallet',
  logs: 'logs',
  monitoringSvg: 'activity',
  'rainbond-observability': 'activity',
  'rainbond-enterprise-alarm': 'bell',
  'rainbond-enterprise-logs': 'logs',
  k8s: 'resources',
  kubenetes: 'resources',
  Pipeline: 'pipeline',
  version: 'version',
  backup: 'backup',
  add: 'plus',
  wizard: 'plus',
  code: 'code',
  image: 'component',
  yaml: 'fileText',
  outer: 'external',
  vm: 'vm',
  control: 'sliders',
  license: 'shield',
  limiting: 'sliders',
  api: 'link',
  publish: 'upload',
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
