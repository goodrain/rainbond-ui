import apiconfig from '../../config/api.config';
import request from '../utils/request';

export function getDeletionPreview(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/user/${params.user_id}/deletion-preview`,
    { method: 'get', handleError, showMessage: false }
  );
}

export function getDeletionCandidates(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/user/${params.user_id}/deletion-candidates`,
    {
      method: 'get',
      params: { query: params.query, page: params.page, page_size: 30 },
      handleError,
      showMessage: false
    }
  );
}
