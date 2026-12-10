import React, { PureComponent } from 'react';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import userUtil from '../../utils/user';

/**
 * 兼容旧路由 `/enterprise/:eid/users`，统一重定向至合并后的「团队与用户」页面用户管理 Tab。
 */
@connect(({ user }) => ({
  user: user.currentUser
}))
export default class EnterpriseUsersRedirect extends PureComponent {
  componentDidMount() {
    const {
      dispatch,
      user,
      match: {
        params: { eid }
      }
    } = this.props;
    if (!userUtil.isCompanyAdmin(user)) {
      dispatch(routerRedux.replace('/'));
      return;
    }
    dispatch(routerRedux.replace(`/enterprise/${eid}/teams?tab=users`));
  }

  render() {
    return null;
  }
}
