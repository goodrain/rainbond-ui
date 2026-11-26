// Team and platform selectors submit their saved reference without resending form credentials.
export function imageRegistryAuth({ registry_auth_id, user_name, password }) {
  return registry_auth_id ? { registry_auth_id } : { user_name, password };
}
