const { getPluginBaseId } = require('./pluginArchUtils');

function isIndependentAgentPlugin(plugin) {
  return !!plugin && getPluginBaseId(plugin.name || plugin.plugin_id) === 'rainbond-agent';
}

function isEnabledAgentPlugin(plugin) {
  return plugin && (plugin.enable_status === true || plugin.enable_status === 'true');
}

function selectAgentPlugin(plugins) {
  const installed = (Array.isArray(plugins) ? plugins : []).filter(plugin =>
    plugin && plugin.name && plugin.installed !== false &&
    isIndependentAgentPlugin(plugin)
  );
  return installed.find(isEnabledAgentPlugin) || installed[0] || null;
}

function safeAgentReturnPath(path) {
  const value = String(path || '').split('?')[0].split('#')[0];
  if (/^\/team\/[^/]+\/region\/[^/]+\/agent(\/|$)/.test(value)) {
    return '/redirect';
  }
  return /^\/(team|enterprise|explore|account)\/[\w\-/]+$/.test(value) ? value : '/redirect';
}

function buildAgentPagePath({
  regionName,
  teamName,
  appId,
  componentId,
  componentName,
  returnTo
} = {}) {
  const params = new URLSearchParams();
  const useTeamRoute = !!(teamName && regionName);
  if (!useTeamRoute && teamName) params.set('teamName', teamName);
  if (appId) params.set('appId', appId);
  if (componentId) params.set('componentId', componentId);
  if (componentName) params.set('componentName', componentName);
  if (returnTo) params.set('returnTo', safeAgentReturnPath(returnTo));
  const path = useTeamRoute
    ? `/team/${encodeURIComponent(teamName)}/region/${encodeURIComponent(regionName)}/agent`
    : regionName
    ? `/agent/${encodeURIComponent(regionName)}`
    : '/agent';
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function publicAgentUser(user = {}) {
  user = user || {};
  return {
    user_id: user.user_id,
    username: user.username || user.user_name || '',
    nick_name: user.nick_name || user.username || user.user_name || '',
    enterprise_id: user.enterprise_id || '',
    is_enterprise_admin: !!user.is_enterprise_admin,
  };
}

module.exports = { selectAgentPlugin, isEnabledAgentPlugin, isIndependentAgentPlugin, safeAgentReturnPath, buildAgentPagePath, publicAgentUser };
