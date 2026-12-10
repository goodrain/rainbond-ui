import apiconfig from '../../config/api.config';
import request from '../utils/request';

const identifier = value => encodeURIComponent(String(value || ''));

export async function requestOfflineUpgrade({ region, method = 'get', resource, data, offset, attemptId }) {
  const headers = {};
  if (offset !== undefined) {
    headers['Content-Type'] = 'application/octet-stream';
    headers['Upload-Offset'] = String(offset);
  }
  if (attemptId) headers['Idempotency-Key'] = attemptId;
  const response = await request(
    `${apiconfig.baseUrl}/console/regions/${identifier(region)}/offline/${resource}`,
    {
      method, data, headers, showLoading: false, showMessage: false,
      skipSlowRequestTelemetry: offset !== undefined,
      handleError: error => { throw error; }
    }
  );
  if (!response || response._code >= 400 || typeof response.response_data !== 'object' || !response.response_data.data) {
    throw new Error('offline upgrade request unavailable');
  }
  return response;
}
