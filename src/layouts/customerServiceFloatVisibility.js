function shouldShowCustomerServiceFloat(options) {
  const settings = options || {};
  const pluginsLoaded = !!settings.pluginsLoaded;
  const showEnterprisebase = !!settings.showEnterprisebase;
  const isSaas = !!settings.isSaas;
  const agentVisible = !!settings.agentVisible;
  const isAgentRoute = !!settings.isAgentRoute;

  if (agentVisible || isAgentRoute) {
    return false;
  }

  if (!pluginsLoaded) {
    return false;
  }

  if (showEnterprisebase && !isSaas) {
    return false;
  }

  return true;
}

module.exports = {
  shouldShowCustomerServiceFloat,
};
