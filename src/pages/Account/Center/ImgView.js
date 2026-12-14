import React, { Component } from 'react';
import { Button, Card, Icon } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import globalUtil from '../../../utils/global';
import userUtil from '../../../utils/user';

@connect(({ user, global }) => ({
  currentUser: user.currentUser,
  enterprise: global.enterprise
}))
export default class PrivateImageRepository extends Component {
  handleGoPlatform = () => {
    const { dispatch, currentUser, enterprise } = this.props;
    const eid =
      (enterprise && enterprise.enterprise_id) ||
      (currentUser && currentUser.enterprise_id);
    if (eid) {
      dispatch(routerRedux.push(`/enterprise/${eid}/setting?tab=general`));
    }
  };

  handleGoTeam = () => {
    const { dispatch } = this.props;
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    if (teamName && regionName) {
      dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/team?tab=registry`));
    }
  };

  render() {
    const { currentUser } = this.props;
    const isAdmin = userUtil.isCompanyAdmin(currentUser);
    const hasTeam = Boolean(globalUtil.getCurrTeamName() && globalUtil.getCurrRegionName());

    return (
      <Card bordered={false} style={{ borderRadius: 12 }}>
        <div style={{ padding: '24px 12px', textAlign: 'center' }}>
          <Icon type="database" style={{ fontSize: 32, color: '#0071e3', marginBottom: 12 }} />
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>
            镜像仓库已统一归口至「全局」与「团队」管理
          </h3>
          <p style={{ color: '#64748b', maxWidth: 480, margin: '0 auto 20px', lineHeight: 1.6 }}>
            为了减少重复配置并便于团队协作共享，个人中心不再单独维护镜像仓库：全平台共享仓库与默认构建仓库位于「平台设置 → 镜像仓库」，各团队专属私有仓库位于「团队设置 → 镜像仓库」。
          </p>
          <div style={{ display: 'inline-flex', gap: 12 }}>
            {isAdmin && (
              <Button type="primary" onClick={this.handleGoPlatform}>
                前往平台设置
              </Button>
            )}
            {hasTeam && (
              <Button onClick={this.handleGoTeam}>
                前往当前团队镜像仓库
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  }
}
