import { requestOnlineUpgrade } from '../services/onlineUpgrade';

export default {
  namespace: 'onlineUpgrade',
  state: {},
  effects: {
    *request({ payload, callback, onError }, { call }) {
      try {
        const response = yield call(requestOnlineUpgrade, payload);
        if (callback) callback(response);
      } catch (error) {
        if (onError) onError(error);
      }
    }
  }
};
