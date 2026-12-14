import React, { Component } from 'react';
import { Button, Card, Icon } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import globalUtil from '../../../utils/global';
import userUtil from '../../../utils/user';

@connect(({ user, global }) => ({
  currUser: user.currentUser,
  enterprise: global.enterprise
}))
class BindingView extends Component {
  handleGoPlatform = () => {
    const { dispatch, currUser, enterprise } = this.props;
    const eid =
      (enterprise && enterprise.enterprise_id) ||
      (currUser && currUser.enterprise_id);
    if (eid) {
      dispatch(routerRedux.push(`/enterprise/${eid}/setting?tab=general`));
    }
  };

  handleGoTeam = () => {
    const { dispatch } = this.props;
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    if (teamName && regionName) {
      dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/team?tab=git`));
    }
  };

  render() {
    const { currUser } = this.props;
    const isAdmin = userUtil.isCompanyAdmin(currUser);
    const hasTeam = Boolean(globalUtil.getCurrTeamName() && globalUtil.getCurrRegionName());

    return (
      <Card bordered={false} style={{ borderRadius: 12 }}>
        <div style={{ padding: '24px 12px', textAlign: 'center' }}>
          <Icon type="branches" style={{ fontSize: 32, color: '#0071e3', marginBottom: 12 }} />
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>
            Git 仓库已直接对接，不再需要 OAuth 账号绑定
          </h3>
          <p style={{ color: '#64748b', maxWidth: 480, margin: '0 auto 20px', lineHeight: 1.6 }}>
            全平台共享的 Git 代码仓库请前往「平台设置 → Git 代码仓库」维护，各团队专属仓库请前往「团队设置 → Git 仓库」管理。
          </p>
          <div style={{ display: 'inline-flex', gap: 12 }}>
            {isAdmin && (
              <Button type="primary" onClick={this.handleGoPlatform}>
                前往平台设置
              </Button>
            )}
            {hasTeam && (
              <Button onClick={this.handleGoTeam}>
                前往当前团队 Git 仓库
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  }
}

export default BindingView;
