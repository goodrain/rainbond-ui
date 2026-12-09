import React from 'react';
import ModernIcon from '../components/ModernIcon';
import global from './global';

const PLATFORM_PLUGIN_ICON_KEY_BY_NAME = {
  'rainbond-observability': 'observation',
  'rainbond-enterprise-base': 'basics',
  'rainbond-enterprise-alarm': 'alert',
  'rainbond-gpu': 'gpu',
  pipeline: 'pipeline',
  'rainbond-pipeline': 'pipeline',
  'rainbond-enterprise-logs': 'logs',
  'rainbond-recovery': 'security',
  'rainbond-bill': 'bill',
  'rainbond-sourcescan': 'scan',
  'rainbond-source-scan': 'scan',
  'source-scan': 'scan'
};

function getPlatformPluginName(plugin = {}) {
  return plugin.name || plugin.plugin_id || plugin.plugin_name || '';
}

export function getPlatformPluginIconKey(plugin = {}) {
  return plugin.icon || PLATFORM_PLUGIN_ICON_KEY_BY_NAME[getPlatformPluginName(plugin)];
}

function renderDefaultPluginIcon(size, color) {
  return <ModernIcon name="plugin" size={size || 24} color={color} />;
}

export function renderPlatformPluginIcon(plugin = {}, options = {}) {
  const {
    size = 44,
    color = global.getPublicColor(),
    fallback = true
  } = options;

  if (plugin.logo) {
    return <img src={plugin.logo} alt="" />;
  }

  const iconKey = getPlatformPluginIconKey(plugin);
  if (iconKey) {
    const iconNode = global.fetchSvg(iconKey, color, size);
    if (React.isValidElement(iconNode)) {
      return iconNode;
    }
  }

  return fallback ? renderDefaultPluginIcon(size, color) : null;
}
