import apiconfig from '../../config/api.config';
import request from '../utils/request';

export const fileManagerBase = ({ teamName, regionName, appAlias }) => `${apiconfig.baseUrl}/console/regions/${encodeURIComponent(regionName)}/teams/${encodeURIComponent(teamName)}/apps/${encodeURIComponent(appAlias)}/file-proxy/v2/file-operate`;

export async function fileManagerRequest({ teamName, regionName, appAlias, operation, params = {}, files, cancelToken, onUploadProgress }) {
  const base = fileManagerBase({ teamName, regionName, appAlias });
  const options = {
    showLoading: false, showMessage: false, noModels: true, cancelToken, onUploadProgress,
    handleError: error => { throw error; },
  };
  let endpoint = operation;
  if (operation === 'list' || operation === 'download' || /^transfers\/[a-f0-9]{32}$/.test(operation)) {
    options.method = 'get';
    options.params = { ...params };
    if (operation === 'download') {
      endpoint = `download/${encodeURIComponent(params.name)}`;
      delete options.params.name;
    }
  } else {
    options.method = 'post';
    const data = files ? new FormData() : new URLSearchParams();
    Object.keys(params).forEach(key => {
      const values = Array.isArray(params[key]) ? params[key] : [params[key]];
      values.forEach(value => data.append(key, value));
    });
    if (files) {
      // Authorize chunk requests before the backend reads their multipart body.
      if (operation.endsWith('/chunk')) options.params = { ...params };
      files.forEach(file => data.append('files', file, file.webkitRelativePath || file.name || 'chunk'));
      options.data = data;
      options.headers = { 'Content-Type': undefined };
    } else {
      options.data = data.toString();
      options.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    }
  }
  if (operation === 'archive' || operation === 'download') options.responseType = 'blob';
  try {
    const result = await request(`${base}/${endpoint}`, options);
    if (!result) throw new Error('File operation failed');
    // The component proxy preserves the Region response envelope.
    return result.response_data;
  } catch (error) {
    let data = error.response && error.response.data;
    if (data instanceof Blob) {
      try { data = JSON.parse(await data.text()); } catch (_) { data = null; }
    }
    const failure = new Error((data && (data.msg_show || data.msg || data.message)) || error.message);
    failure.status = error.response && error.response.status;
    throw failure;
  }
}
