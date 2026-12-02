const { isIndependentAgentPlugin } = require('./agentPagePolicy');

function incompatibleAgentApp() {
  const error = new Error('The installed plugin does not provide agentApp protocol 1');
  error.code = 'AGENT_APP_UPGRADE_REQUIRED';
  return error;
}

// This loader returns an independent application, never a React 16 component.
// Keep the dependency injectable so the SystemJS 0.20 boundary can be verified.
function createAgentAppLoader(system) {
  return async function loadAgentApp(meta, regionName, options = {}) {
    if (!isIndependentAgentPlugin(meta)) {
      const error = new Error('Unsupported Agent plugin identity');
      error.code = 'AGENT_PLUGIN_NOT_SUPPORTED';
      throw error;
    }
    const revision = meta.version || meta.plugin_version || meta.updated || 'installed';
    const query = new URLSearchParams({ agentApp: '1', revision: String(revision) });
    if (options.reload) query.set('reload', String(options.reload));
    const path = `/console/regions/${encodeURIComponent(regionName)}/static/plugins/${encodeURIComponent(meta.name)}?${query}`;
    const moduleId = await system.resolve(path);
    // An AMD factory with an arrow function is not auto-detected by SystemJS 0.20.
    system.config({ meta: { [moduleId]: { format: 'amd' } } });
    if (options.reload) system.registry.delete(moduleId);
    let timeout;
    try {
      const exports = await Promise.race([
        system.import(moduleId),
        new Promise((resolve, reject) => {
          timeout = setTimeout(() => reject(new Error('Agent module load timed out')), 30000);
        }),
      ]);
      const app = exports && exports.agentApp;
      if (!app || app.protocolVersion !== 1 || typeof app.mount !== 'function' ||
          (app.pages !== undefined && (!Array.isArray(app.pages) || !app.pages.includes(options.page || 'other')))) {
        throw incompatibleAgentApp();
      }
      return app;
    } catch (error) {
      system.registry.delete(moduleId);
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  };
}

module.exports = { createAgentAppLoader };
