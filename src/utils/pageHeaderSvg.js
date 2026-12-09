import React from 'react';
import ModernIcon from '../components/ModernIcon';
import global from './global';

const SVG_ICON_MAP = {
  addSvg: 'code',
  database: 'database',
  storeSvg: 'share2',
  temaSvg: 'team',
  clusterSvg: 'cluster',
  userSvg: 'pieChart',
  logSvg: 'logs',
  settingSvg: 'settings',
  dockerSvg: 'container',
  yamlSvg: 'download',
  thirdSvg: 'network',
  gatewaySvg: 'gateway',
  certificateSvg: 'shieldCheck',
  apiSvg: 'link',
  appStoreSvg: 'market',
  publishSvg: 'send',
  backupSvg: 'backup',
  upgradeSvg: 'arrowUpCircle',
  k8sSvg: 'resources',
  dynamicSvg: 'megaphone',
  extensionSvg: 'extension',
  chipSvg: 'cpu',
  infoSvg: 'info',
  listSvg: 'list',
  examineSvg: 'activity',
  ClusterSvg: 'cluster',
  labelSvg: 'tag',
  stainSvg: 'alertCircle',
  helpSvg: 'help',
  monitoringSvg: 'activity',
  xunjian: 'scanSearch',
  gray: 'split',
  tongji: 'pieChart',
  appIcon: 'apps',
  audit: 'shieldCheck',
  runTime: 'clock',
  fenpei: 'hardDrive',
  zhanyong: 'storage',
  banben: 'version',
  dizhi: 'mapPin',
  jingxiang: 'container',
  jingxiangTga: 'tag',
  code: 'code',
  msg: 'messageSquare',
  fenzhi: 'pipeline',
  MD5: 'hash',
  fileName: 'fileText',
  upLoad: 'upload',
  appoverview: 'home',
  model: 'workflow',
  add: 'plusCircle',
  apphome: 'apps',
  component: 'component'
};

const PAGE_HEADER_ICON_MAP = {
  StorageMgtL: 'storage',
  agentConfig: 'botMessageSquare',
  shareAlt: 'share2',
  teams: 'team',
  clusters: 'cluster',
  users: 'user',
  logs: 'logs',
  extension: 'extension',
  setting: 'settings',
  code: 'code',
  market: 'market',
  image: 'container',
  yaml: 'fileCode',
  outer: 'puzzle',
  vm: 'vm',
  api: 'link',
  publish: 'send',
  upgrade: 'arrowUpCircle',
  kubenetes: 'resources',
  import: 'upload',
  component: 'component',
  check: 'checkCircle',
  environment: 'sliders',
  advanced: 'sliders',
  center: 'apps',
  database: 'database',
  k8s: 'resources'
};

const pageheaderSvg = {
  getSvg(type, size, svgColor) {
    const iconName = SVG_ICON_MAP[type];
    if (!iconName) {
      return type;
    }
    const color =
      type === 'helpSvg' && !svgColor
        ? '#707070'
        : svgColor
          ? global.getPublicColor(svgColor)
          : global.getPublicColor();
    const resolvedSize = type === 'extensionSvg' && !size ? 24 : size || 18;
    return <ModernIcon name={iconName} size={resolvedSize} color={color} />;
  },

  getPageHeaderSvg(type, size, svgColor) {
    const iconName = PAGE_HEADER_ICON_MAP[type];
    if (!iconName) {
      return type;
    }
    const color = svgColor ? global.getPublicColor(svgColor) : global.getPublicColor();
    return <ModernIcon name={iconName} size={size || 18} color={color} />;
  }
};

export default pageheaderSvg;
