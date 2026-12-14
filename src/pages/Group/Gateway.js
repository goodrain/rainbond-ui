import { connect } from 'dva';
import { Button, Tabs } from 'antd';
import { routerRedux } from 'dva/router';
import React, { PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import UnifiedHttpGateway from '../../components/UnifiedHttpGateway';
import GatewayRouteTcp from '../../components/GatewayRouteTcp';
import GatewayRouteLoadBalancer from '../../components/GatewayRouteLoadBalancer';
import GatewayCertificate from '../NewGateway/GatewayCertificate';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import pageheaderSvg from '@/utils/pageHeaderSvg';
import {
  createApp,
  createEnterprise,
  createTeam
} from '../../utils/breadcrumb';
import globalUtil from '../../utils/global';
import roleUtil from '../../utils/newRole';

const { TabPane } = Tabs;

/* eslint react/no-array-index-key: 0 */

@connect(({ teamControl, enterprise, user, global }) => ({
  currentTeam: teamControl.currentTeam,
  currentRegionName: teamControl.currentRegionName,
  currentEnterprise: enterprise.currentEnterprise,
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
  currUser: user.currentUser,
  rainbondInfo: global.rainbondInfo
}))
export default class AppGatewayList extends PureComponent {
  constructor(props) {
    super(props);
    const groupId = this.getGroupId();
    const teamPerms = this.props.currentTeamPermissionsInfo && this.props.currentTeamPermissionsInfo.team;
    const routePermission = roleUtil.queryPermissionsInfo(teamPerms, 'app_route_manage', `app_${groupId}`);
    const certificatePermission = roleUtil.queryPermissionsInfo(teamPerms, 'app_certificate', `app_${groupId}`);
    const initialTab =
      (props.match && props.match.params && props.match.params.types) ||
      (routePermission.isAccess ? 'http' : certificatePermission.isAccess ? 'certificate' : 'http');

    this.state = {
      appDetail: {},
      tabKey: initialTab === 'route' ? 'http' : initialTab,
      l4SubTab: 'tcp',
      routePermission,
      certificatePermission
    };
  }

  componentDidMount() {
    this.fetchAppDetail();
  }

  componentDidUpdate(prevProps) {
    const prevRefreshKey = this.getRouteRefreshKey(prevProps.location);
    const nextRefreshKey = this.getRouteRefreshKey(this.props.location);
    if (prevRefreshKey !== nextRefreshKey && nextRefreshKey) {
      this.fetchAppDetail();
    }
  }

  getRouteRefreshKey = location => {
    const query = (location && location.query) || {};
    if (query.refresh) return query.refresh;
    const search = (location && location.search) || '';
    const queryString = search.indexOf('?') === 0 ? search.slice(1) : search;
    if (!queryString) return '';
    return new URLSearchParams(queryString).get('refresh') || '';
  };

  getGroupId = () => {
    const { params } = this.props.match;
    return params.appID;
  };

  fetchAppDetail = () => {
    const { dispatch, match } = this.props;
    const { teamName, regionName, appID } = match.params;
    dispatch({
      type: 'application/fetchGroupDetail',
      payload: {
        team_name: teamName,
        region_name: regionName,
        group_id: appID
      },
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({ appDetail: res.bean || {} });
        }
      },
      handleError: res => {
        if (res && res.code === 404) {
          this.props.dispatch(
            routerRedux.push(
              `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/index`
            )
          );
        }
      }
    });
  };

  handleTabChange = key => {
    this.setState({ tabKey: key });
  };

  renderContent = () => {
    const { appID } = this.props.match.params;
    const { currentUser, rainbondInfo } = this.props;
    const { tabKey, l4SubTab, appDetail, routePermission, certificatePermission } = this.state;
    const isEnterpriseAdmin = !!(currentUser && currentUser.is_enterprise_admin);
    const canAccessLoadBalancer = !(rainbondInfo && rainbondInfo.is_saas) || isEnterpriseAdmin;

    if (tabKey === 'http') {
      return (
        <UnifiedHttpGateway
          appID={appID}
          appDetail={appDetail}
          permission={routePermission}
        />
      );
    }

    if (tabKey === 'l4') {
      return (
        <Tabs
          activeKey={canAccessLoadBalancer || l4SubTab !== 'loadbalancer' ? l4SubTab : 'tcp'}
          onChange={key => this.setState({ l4SubTab: key })}
        >
          <TabPane tab="TCP / UDP (NodePort)" key="tcp">
            <GatewayRouteTcp
              type="tcp"
              appID={appID}
              permission={routePermission}
            />
          </TabPane>
          {canAccessLoadBalancer && (
            <TabPane tab="LoadBalancer" key="loadbalancer">
              <GatewayRouteLoadBalancer
                type="loadbalancer"
                appID={appID}
                permission={routePermission}
              />
            </TabPane>
          )}
        </Tabs>
      );
    }

    return (
      <GatewayCertificate
        appID={appID}
        permission={certificatePermission}
      />
    );
  };

  render() {
    const { currentTeam, currentEnterprise, currentRegionName } = this.props;
    const { appDetail, tabKey } = this.state;
    let breadcrumbList = [];
    breadcrumbList = createApp(
      createTeam(
        createEnterprise(breadcrumbList, currentEnterprise),
        currentTeam,
        currentRegionName
      ),
      currentTeam,
      currentRegionName,
      { appName: appDetail.group_name, appID: appDetail.group_id }
    );

    const tabList = [
      { key: 'http', tab: '域名访问' },
      { key: 'l4', tab: 'TCP / UDP 端口' },
      { key: 'certificate', tab: 'HTTPS 证书' }
    ];

    return (
      <PageHeaderLayout
        breadcrumbList={breadcrumbList}
        title={formatMessage({ id: 'appGateway.title', defaultMessage: '应用网关' })}
        content="管理应用的对外访问域名、端口与 HTTPS 证书。"
        titleSvg={pageheaderSvg.getSvg('gatewaySvg', 18)}
        tabActiveKey={tabKey}
        tabList={tabList}
        onTabChange={this.handleTabChange}
        extraContent={
          <Button
            onClick={() => {
              const { dispatch } = this.props;
              dispatch(
                routerRedux.push(
                  `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview`
                )
              );
            }}
            icon="home"
          >
            {formatMessage({ id: 'menu.app.dashboard' })}
          </Button>
        }
      >
        {this.renderContent()}
      </PageHeaderLayout>
    );
  }
}
