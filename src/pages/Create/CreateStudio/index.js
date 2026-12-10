import React, { PureComponent } from 'react';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import CreationFlow from '@/components/CreateComponentModal';
import roleUtil from '@/utils/newRole';
import globalUtil from '@/utils/global';
import StudioCanvas from './StudioCanvas';
import { categories } from './navigation';

const keepPageOpen = () => {};

@connect(({ application, teamControl }) => ({
  group: application.groupDetail,
  permissions: teamControl.currentTeamPermissionsInfo?.team
}))
export default class CreateStudio extends PureComponent {
  navigate = (tab, sub) => {
    const { dispatch, location } = this.props;
    const params = new URLSearchParams(location.search);
    params.set('tab', tab);
    if (sub) params.set('sub', sub);
    else params.delete('sub');
    dispatch(routerRedux.push(`${location.pathname}?${params.toString()}`));
  };

  leave = () => {
    const { dispatch, match: { params: { teamName, regionName } } } = this.props;
    const id = globalUtil.getAppID();
    dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/${id ? `apps/${id}/overview` : 'index'}`));
  };

  render() {
    const { location, group, permissions } = this.props;
    const params = new URLSearchParams(location.search);
    const id = globalUtil.getAppID();
    const canCreate = id
      ? Array.isArray(permissions?.sub_models) && roleUtil.queryPermissionsInfo(permissions, 'app_overview', `app_${id}`).isCreate
      : roleUtil.queryPermissionsInfo(permissions, 'team_app_create').isAccess;
    if (!canCreate) return roleUtil.noPermission();
    const requested = params.get('tab');
    const tab = categories.some(([key]) => key === requested) ? requested : (id ? 'code' : 'market');
    const studio = {
      tab, sub: params.get('sub'), navigate: this.navigate, leave: this.leave,
      appName: id && (String(group?.group_id || group?.ID) === id ? group.group_name : id)
    };
    return <CreationFlow key={location.pathname} visible studio={studio} Canvas={StudioCanvas} onCancel={keepPageOpen} />;
  }
}
