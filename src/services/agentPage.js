import { getAgentAccess } from './agentAccess';
import { getPluginList } from './api';
import { getUserInfo } from './user';
import { isSuccessfulPluginResponse } from '../utils/pluginInitialization';
import { publicAgentUser } from '../utils/agentPagePolicy';

// The common request utility can resolve undefined after handling an error.
// Convert that into an explicit failure so a page never remains in loading.
export async function getAgentPageAccess() {
  const response = await getAgentAccess();
  if (!isSuccessfulPluginResponse(response, false) || !response.bean ||
      typeof response.bean.can_open_agent !== 'boolean') {
    throw new Error('Agent access request failed');
  }
  return response.bean;
}

export async function getInstalledAgentPagePlugins(enterpriseId, regionName) {
  const response = await getPluginList({ enterprise_id: enterpriseId, region_name: regionName });
  if (!isSuccessfulPluginResponse(response)) throw new Error('Plugin list request failed');
  return response.list;
}

function userIdentity(user) {
  if (!user || user.user_id === undefined || user.user_id === null || !user.enterprise_id) return '';
  return JSON.stringify([String(user.user_id), String(user.enterprise_id)]);
}

// Explicit bridge calls use the host's authenticated service, never a copied
// token. Capture identity on invocation and check again before returning data.
export function createAgentUserReader(readHostUser, isActive) {
  return async () => {
    const identity = userIdentity(readHostUser());
    if (!identity || !isActive()) throw new Error('The current user context is no longer available');
    let response;
    try {
      response = await getUserInfo();
    } catch (error) {
      // Do not expose an HTTP client's request/config (which can contain auth)
      // through the plugin's rejected promise.
      throw new Error('Could not refresh the current user');
    }
    if (!isActive() || userIdentity(readHostUser()) !== identity) {
      throw new Error('The current user context has changed');
    }
    if (!isSuccessfulPluginResponse(response, false) || userIdentity(response.bean) !== identity) {
      throw new Error('Could not refresh the current user');
    }
    return publicAgentUser(response.bean);
  };
}
