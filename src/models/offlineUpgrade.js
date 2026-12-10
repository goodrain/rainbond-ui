import { requestOfflineUpgrade } from '../services/offlineUpgrade';

export default {
  namespace: 'offlineUpgrade',
  state: {},
  effects: {
    *request({ payload, callback, onError }, { call }) {
      try {
        const response = yield call(requestOfflineUpgrade, payload);
        if (callback) callback(response);
      } catch (error) {
        if (onError) onError(error);
      }
    }
  }
};
