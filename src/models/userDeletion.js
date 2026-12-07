import { deleteEnterpriseUsers } from '../services/api';
import { getDeletionCandidates, getDeletionPreview } from '../services/userDeletion';

export default {
  namespace: 'userDeletion',
  state: {},
  effects: {
    *preview({ payload, callback, handleError }, { call }) {
      const response = yield call(getDeletionPreview, payload, handleError);
      if (response && callback) callback(response);
    },
    *candidates({ payload, callback, handleError }, { call }) {
      const response = yield call(getDeletionCandidates, payload, handleError);
      if (response && callback) callback(response);
    },
    *deleteUser({ payload, callback, handleError }, { call }) {
      const response = yield call(deleteEnterpriseUsers, payload, handleError);
      if (response && callback) callback(response);
    }
  }
};
