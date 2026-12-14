import React, { Component } from 'react';
import { Tabs, Icon } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import PageHeader from '../../ComponentPageHeader';
import globalUtil from '@/utils/global';
import { formatMessage } from '@/utils/intl';
import UnifiedHttpGateway from '../../UnifiedHttpGateway';
import GatewayRouteTcp from '../../GatewayRouteTcp';
import GatewayRouteLoadBalancer from '../../GatewayRouteLoadBalancer';
import GatewayCertificate from '../../../pages/NewGateway/GatewayCertificate';
import roleUtil from '@/utils/newRole';
import styles from './gateway.less';

const { TabPane } = Tabs;

function parseGatewayQuery() {
  try {
    const hash = window.location.hash || '';
    const qStr = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
    const params = new URLSearchParams(qStr);
    return {
      gwTab: params.get('gwTab') || '',
      component: params.get('component') || '',
      componentName: params.get('componentName') || '',
      port: params.get('port') || '',
      fromComponent: params.get('fromComponent') || ''
    };
  } catch (e) {
    return { gwTab: '', component: '', componentName: '', port: '', fromComponent: '' };
  }
}

@connect(({ user, teamControl, global }) => ({
  currUser: user.currentUser,
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
  rainbondInfo: global.rainbondInfo
}))
export default class Gateway extends Component {
  constructor(props) {
    super(props);
    const resolvedPermissions = this.resolvePermissions(props);
    const query = parseGatewayQuery();
    this.state = {
      tabKey: query.gwTab || this.getInitialTabKey(resolvedPermissions),
      l4SubTab: 'tcp',
      queryContext: query
    };
  }

  componentDidUpdate(prevProps) {
    const nextQuery = parseGatewayQuery();
    const prev = this.state.queryContext;
    if (
      nextQuery.gwTab !== prev.gwTab ||
      nextQuery.component !== prev.component ||
      nextQuery.port !== prev.port ||
      nextQuery.fromComponent !== prev.fromComponent
    ) {
      this.setState(state => ({
        tabKey: nextQuery.gwTab || state.tabKey,
        queryContext: nextQuery
      }));
    }
  }

  mergePermission = (teamPerm = {}, appPerm = {}) => {
    if (appPerm && appPerm.isAccess) {
      return appPerm;
    }
    return teamPerm || {};
  };

  resolvePermissions = (props = this.props) => {
    const teamPerms = props.permissions || {};
    const teamActions = props.currentTeamPermissionsInfo && props.currentTeamPermissionsInfo.team;
    const appID = globalUtil.getAppID();
    const appScope = appID ? `app_${appID}` : undefined;
    const appRoutePerm = teamActions
      ? roleUtil.queryPermissionsInfo(teamActions, 'app_route_manage', appScope)
      : {};
    const appCertPerm = teamActions
      ? roleUtil.queryPermissionsInfo(teamActions, 'app_certificate', appScope)
      : {};
    return {
      routePermission: this.mergePermission(teamPerms.routePermission, appRoutePerm),
      certificatePermission: this.mergePermission(teamPerms.certificatePermission, appCertPerm)
    };
  };

  getInitialTabKey = permissions => {
    const { routePermission, certificatePermission } = permissions;
    if (routePermission && routePermission.isAccess) return 'http';
    if (certificatePermission && certificatePermission.isAccess) return 'certificate';
    return 'http';
  };

  handleTabChange = key => {
    this.setState({ tabKey: key });
  };

  handleBackToComponent = () => {
    const { dispatch } = this.props;
    const { queryContext } = this.state;
    const team = globalUtil.getCurrTeamName();
    const region = globalUtil.getCurrRegionName();
    const appID = globalUtil.getAppID();
    if (!queryContext.fromComponent) return;
    dispatch(
      routerRedux.push(
        `/team/${team}/region/${region}/apps/${appID}/overview?type=components&componentID=${queryContext.fromComponent}&tab=port`
      )
    );
  };

  handleClearFocus = () => {
    const { dispatch } = this.props;
    const team = globalUtil.getCurrTeamName();
    const region = globalUtil.getCurrRegionName();
    const appID = globalUtil.getAppID();
    this.setState({
      queryContext: { gwTab: this.state.tabKey, component: '', componentName: '', port: '', fromComponent: '' }
    });
    dispatch(
      routerRedux.replace(
        `/team/${team}/region/${region}/apps/${appID}/overview?type=gateway`
      )
    );
  };

  handleTabList = permissions => {
    const { routePermission, certificatePermission } = permissions;
    const arr = [];
    if (routePermission && routePermission.isAccess) {
      arr.push(
        { key: 'http', tab: '域名访问' },
        { key: 'l4', tab: 'TCP / UDP 端口' }
      );
    }
    if (certificatePermission && certificatePermission.isAccess) {
      arr.push({ key: 'certificate', tab: 'HTTPS 证书' });
    }
    return arr;
  };

  renderContent = permissions => {
    const { tabKey, l4SubTab, queryContext } = this.state;
    const { currUser, rainbondInfo } = this.props;
    const { routePermission, certificatePermission } = permissions;
    const appID = globalUtil.getAppID();
    const isEnterpriseAdmin = !!(currUser && currUser.is_enterprise_admin);
    const canAccessLoadBalancer = !(rainbondInfo && rainbondInfo.is_saas) || isEnterpriseAdmin;

    if (tabKey === 'http') {
      return (
        <UnifiedHttpGateway
          appID={appID}
          permission={routePermission}
          focusComponent={queryContext.component}
          focusComponentName={queryContext.componentName}
          focusPort={queryContext.port ? Number(queryContext.port) : undefined}
          onClearFocus={this.handleClearFocus}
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
            <GatewayRouteTcp type="tcp" appID={appID} permission={routePermission} />
          </TabPane>
          {canAccessLoadBalancer && (
            <TabPane tab="LoadBalancer" key="loadbalancer">
              <GatewayRouteLoadBalancer type="loadbalancer" appID={appID} permission={routePermission} />
            </TabPane>
          )}
        </Tabs>
      );
    }

    if (tabKey === 'certificate') {
      return <GatewayCertificate permission={certificatePermission} appID={appID} />;
    }

    return null;
  };

  render() {
    const { tabKey, queryContext } = this.state;
    const permissions = this.resolvePermissions();
    const { routePermission, certificatePermission } = permissions;
    if (
      !(routePermission && routePermission.isAccess) &&
      !(certificatePermission && certificatePermission.isAccess)
    ) {
      return roleUtil.noPermission();
    }

    return (
      <div className={styles.container}>
        {queryContext.fromComponent && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 24px',
              background: '#f8f9fb',
              borderBottom: '1px solid #eef0f3',
              fontSize: 13
            }}
          >
            <a
              onClick={this.handleBackToComponent}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#111827', fontWeight: 500 }}
            >
              <Icon type="left" style={{ fontSize: 11 }} />
              <span>返回组件「{queryContext.componentName || queryContext.fromComponent}」端口</span>
            </a>
            {queryContext.port && (
              <span style={{ fontSize: 12, color: '#6b7280' }}>
                当前定位端口：{queryContext.port}
              </span>
            )}
          </div>
        )}
        <PageHeader
          {...this.props.pageHeader}
          tabList={this.handleTabList(permissions)}
          onTabChange={this.handleTabChange}
          tabActiveKey={tabKey}
          content="管理应用的对外访问域名、端口与 HTTPS 证书。"
          title={formatMessage({ id: 'teamGateway.strategy.title', defaultMessage: '应用网关' })}
        />
        <div className={styles.content}>
          {this.renderContent(permissions)}
        </div>
      </div>
    );
  }
}
