import axios from 'axios';
import cookie from '../utils/cookie';
import globalUtil from '../utils/global';
import { updateRenewedTokenFromResponse } from '../utils/token';
import type { CancelableRequest, LegacyRequestOptions } from '../components/Topological/types';

function isSameOrigin(url: string): boolean {
  if (typeof window === 'undefined' || !window.location) return true;
  try {
    return new URL(url, window.location.href).origin === window.location.origin;
  } catch (_) {
    return false;
  }
}

/**
 * Direct axios transport for topology polling and details queries.
 * Avoids global request.js error-swallowing (`handleError` resolving undefined)
 * and prevents normal unmount/scope-switch cancellations from spamming Sentry.
 */
export function requestTopology(options: LegacyRequestOptions): CancelableRequest {
  let cancelled = false;
  const cancellation = axios.CancelToken.source();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json; charset=utf-8'
  };

  const token = cookie.get('token');
  if (token && isSameOrigin(options.url)) {
    headers.Authorization = `GRJWT ${token}`;
  }

  const regionName = globalUtil.getCurrRegionName() || cookie.get('region_name');
  const teamName = globalUtil.getCurrTeamName() || cookie.get('team_name');
  if (regionName) headers.X_REGION_NAME = regionName;
  if (teamName) headers.X_TEAM_NAME = teamName;

  const promise = axios({
    url: options.url,
    method: (options.method || 'get') as any,
    data: options.data,
    timeout: options.timeout || 12000,
    withCredentials: true,
    headers,
    cancelToken: cancellation.token
  }).then(
    response => {
      if (cancelled) return undefined;
      updateRenewedTokenFromResponse(response);
      const payload = response && response.data !== undefined ? response.data : {};
      if (options.success) options.success(payload);
      return payload;
    },
    error => {
      if (cancelled || axios.isCancel(error)) {
        return undefined;
      }
      if (options.error) {
        options.error(error);
        return undefined;
      }
      throw error;
    }
  );

  return Object.assign(promise, {
    abort() {
      cancelled = true;
      cancellation.cancel('Topology request cancelled');
    }
  });
}
