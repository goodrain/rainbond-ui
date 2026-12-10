/* eslint-disable import/extensions */
/* eslint-disable prettier/prettier */
import React, { PureComponent } from 'react';
import { connect } from 'dva';
import roleUtil from '@/utils/newRole';
import globalUtil from '@/utils/global';
import ConfigurationHeader from './Header';
import ConfigurationTable from './Table';
import ConfigurationDetails from './Details';
import { createEnterprise, createTeam } from '../../utils/breadcrumb';
/* eslint react/no-array-index-key: 0 */

@connect(({ teamControl, enterprise }) => ({
  currentTeam: teamControl.currentTeam,
  currentRegionName: teamControl.currentRegionName,
  currentEnterprise: enterprise.currentEnterprise,
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo
}))
export default class Configuration extends PureComponent {
  state = {
    detailId: null
  };

  render() {
    const {
      currentEnterprise,
      currentTeam,
      currentRegionName,
      match,
      embedded
    } = this.props;
    const { detailId } = this.state;
    const params = (match && match.params) || {};
    const teamName = this.props.teamName || params.teamName || globalUtil.getCurrTeamName();
    const regionName = this.props.regionName || params.regionName || globalUtil.getCurrRegionName();
    const appID = this.props.appID || params.appID || globalUtil.getAppID();
    const appConfigGroupPermissions = roleUtil.queryPermissionsInfo(
      this.props.currentTeamPermissionsInfo?.team,
      'app_config_group',
      `app_${appID}`
    );
    const parameter = {
      regionName,
      teamName,
      appID,
      appConfigGroupPermissions
    };
    let breadcrumbList = [];
    breadcrumbList = createTeam(
      createEnterprise(breadcrumbList, currentEnterprise),
      currentTeam,
      currentRegionName
    );
    if(!appConfigGroupPermissions.isAccess){
      return roleUtil.noPermission()
    }
    if (embedded) {
      if (detailId) {
        return (
          <ConfigurationDetails
            embedded
            teamName={teamName}
            regionName={regionName}
            appID={appID}
            detailId={detailId}
            onClose={() => this.setState({ detailId: null })}
          />
        );
      }
      return (
        <ConfigurationTable
          {...parameter}
          onOpenDetail={id => this.setState({ detailId: id })}
        />
      );
    }
    return (
      <ConfigurationHeader breadcrumbList={breadcrumbList}>
        <ConfigurationTable {...parameter} />
      </ConfigurationHeader>
    );
  }
}
