import React, { PureComponent } from 'react';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import CreateComponentModal from '../../components/CreateComponentModal';
import globalUtil from '../../utils/global';
import roleUtil from '../../utils/newRole';
import { requestedVmTargetGroup, vmCreationEntryDestination, vmEntryQuery, vmCreationEntryPermissions } from './vmCreationEntry';

@connect(({ teamControl }) => ({
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo
}))
export default class Index extends PureComponent {
  navigatingTo = '';

  componentDidMount() { this.openRequestedApplication(); }
  componentDidUpdate() { this.openRequestedApplication(); }

  target = () => requestedVmTargetGroup(this.props, globalUtil.getAppID());

  canCreate = () => {
    const target = this.target();
    const permission = vmCreationEntryPermissions(roleUtil, this.props.currentTeamPermissionsInfo?.team, target);
    return target ? permission.canCreateInApplication : permission.canCreateApplication;
  };

  sourceType = () => {
    const source = this.props.sourceType || vmEntryQuery(this.props.location).source_type;
    return ['url', 'upload', 'existing'].includes(source) ? source : 'url';
  };

  needsApplicationNavigation = () => this.target() && this.target() !== String(globalUtil.getAppID() || '');

  openRequestedApplication = () => {
    if (!this.canCreate() || !this.needsApplicationNavigation()) return;
    const destination = vmCreationEntryDestination({
      team: globalUtil.getCurrTeamName(), region: globalUtil.getCurrRegionName()
    }, this.target(), this.sourceType());
    const key = JSON.stringify(destination);
    if (!destination || key === this.navigatingTo) return;
    this.navigatingTo = key;
    this.props.dispatch(routerRedux.replace(destination));
  };

  cancel = () => {
    const close = this.props.onCancel || this.props.onClose;
    if (close) close();
    else this.props.dispatch(routerRedux.replace({
      pathname: `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/create/wizard`,
      query: this.target() ? { group_id: this.target() } : {}
    }));
  };

  render() {
    if (!this.canCreate()) return roleUtil.noPermission();
    if (this.needsApplicationNavigation()) return null;
    return <CreateComponentModal visible initialVmForm initialVmSource={this.sourceType()} onCancel={this.cancel} />;
  }
}
