import React, { PureComponent } from 'react';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import CreationFlow from '@/components/CreateComponentModal';
import roleUtil from '@/utils/newRole';
import globalUtil from '@/utils/global';
import StudioCanvas from './StudioCanvas';
import { categories } from './navigation';
import styles from './index.less';

const keepPageOpen = () => {};

@connect(({ application, teamControl }) => ({
  group: application.groupDetail,
  permissions: teamControl.currentTeamPermissionsInfo?.team
}))
export default class CreateStudio extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      customAppName: ''
    };
  }

  navigate = (tab, sub) => {
    const { dispatch, location } = this.props;
    const params = new URLSearchParams((location && location.search) || '');
    params.set('tab', tab);
    if (sub) params.set('sub', sub);
    else params.delete('sub');
    dispatch(routerRedux.push(`${location.pathname}?${params.toString()}`));
  };

  leave = () => {
    const { dispatch, match } = this.props;
    const params = (match && match.params) || {};
    const teamName = params.teamName || globalUtil.getCurrTeamName();
    const regionName = params.regionName || globalUtil.getCurrRegionName();
    const id = params.appID || globalUtil.getAppID();
    dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/${id ? `apps/${id}/overview` : 'index'}`));
  };

  handleCustomAppNameChange = value => {
    this.setState({ customAppName: value });
  };

  render() {
    const { location, match, group, permissions } = this.props;
    const { customAppName } = this.state;
    const params = new URLSearchParams((location && location.search) || '');
    const id = (match && match.params && match.params.appID) || globalUtil.getAppID();
    const canCreate = id
      ? Array.isArray(permissions?.sub_models) && roleUtil.queryPermissionsInfo(permissions, 'app_overview', `app_${id}`).isCreate
      : roleUtil.queryPermissionsInfo(permissions, 'team_app_create').isAccess;
    if (!canCreate) return roleUtil.noPermission();

    const requested = params.get('tab');
    const tab = categories.some(([key]) => key === requested) ? requested : (id ? 'code' : 'market');
    const sub = params.get('sub');
    const appName = id && (String(group?.group_id || group?.ID) === String(id) ? group.group_name : id);

    const studio = {
      tab,
      sub,
      navigate: this.navigate,
      leave: this.leave,
      appName,
      customAppName,
      onCustomAppNameChange: this.handleCustomAppNameChange
    };

    const flowKey = (location && location.pathname) || 'studio';

    return (
      <div className={styles.pageShell}>
        <CreationFlow
          key={flowKey}
          visible
          studio={studio}
          Canvas={StudioCanvas}
          onCancel={keepPageOpen}
        />
      </div>
    );
  }
}
