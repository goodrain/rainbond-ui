import React, { Component } from 'react'
import PageHeader from '../../ComponentPageHeader'
import globalUtil from '@/utils/global';
import { Spin } from 'antd';
import { connect } from 'dva';
import { formatMessage } from '@/utils/intl';
import TolerantGateway from '@/components/TolerantGateway';
import GatewayApi from '../../GatewayApi';
import GatewayCertificate from '../../../pages/NewGateway/GatewayCertificate';
import GatewayRoute from '../../../pages/NewGateway/GatewayRoute';
import GatewayService from '../../../pages/NewGateway/GatewayService';
import roleUtil from '@/utils/newRole';
import styles from './gateway.less';

@connect(({ user, teamControl }) => ({
  currUser: user.currentUser,
  currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
  pluginsList: teamControl.pluginsList
}))
export default class Gateway extends Component {
  constructor(props) {
    super(props);
    const resolvedPermissions = this.resolvePermissions(props);
    this.state = {
      tabKey: this.getInitialTabKey(resolvedPermissions),
      tabKeys: 'default',
      gatewayShow: this.hasGatewayPlugin(props.pluginsList),
      gatewayLoading: Array.isArray(props.pluginsList) && props.pluginsList.length > 0,
      batchGateway: false,
      batchGatewayLoading: false,
      open: false
    };
  }
  componentDidMount() {
    this.handleBatchGateWay();
    if (!this.state.gatewayLoading) {
      this.fetchGatewayPlugin();
    }
  }
  componentDidUpdate(prevProps) {
    if (prevProps.pluginsList !== this.props.pluginsList && Array.isArray(this.props.pluginsList)) {
      const hasPlugin = this.hasGatewayPlugin(this.props.pluginsList);
      if (hasPlugin !== this.state.gatewayShow || !this.state.gatewayLoading) {
        this.setState({
          gatewayShow: hasPlugin,
          gatewayLoading: true
        });
      }
    }
  }
  hasGatewayPlugin = pluginsList => {
    if (!Array.isArray(pluginsList)) return false;
    return pluginsList.some(item => item && item.name === 'rainbond-gateway-base');
  };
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
    const appServicePerm = teamActions
      ? roleUtil.queryPermissionsInfo(teamActions, 'app_target_services', appScope)
      : {};
    const appCertPerm = teamActions
      ? roleUtil.queryPermissionsInfo(teamActions, 'app_certificate', appScope)
      : {};
    return {
      routePermission: this.mergePermission(teamPerms.routePermission, appRoutePerm),
      argetServicesPermission: this.mergePermission(teamPerms.argetServicesPermission, appServicePerm),
      certificatePermission: this.mergePermission(teamPerms.certificatePermission, appCertPerm)
    };
  };
  getInitialTabKey = (permissions) => {
    const { routePermission, argetServicesPermission, certificatePermission } = permissions;
    if (routePermission && routePermission.isAccess) return 'route';
    if (argetServicesPermission && argetServicesPermission.isAccess) return 'service';
    if (certificatePermission && certificatePermission.isAccess) return 'certificate';
    return 'route';
  };
  fetchGatewayPlugin = () => {
    const { dispatch, currUser } = this.props;
    const enterpriseId = currUser && currUser.enterprise_id;
    const regionName = globalUtil.getCurrRegionName();
    if (!dispatch || !enterpriseId || !regionName) {
      this.setState({ gatewayLoading: true });
      return;
    }
    dispatch({
      type: 'teamControl/fetchPluginUrl',
      payload: {
        enterprise_id: enterpriseId,
        region_name: regionName
      },
      callback: res => {
        const hasPlugin = this.hasGatewayPlugin(res && res.list);
        this.setState({
          gatewayShow: hasPlugin,
          gatewayLoading: true
        });
      },
      handleError: () => {
        this.setState({
          gatewayLoading: true
        });
      }
    });
  };
  handleBatchGateWay = () => {
    const { dispatch, currUser } = this.props;
    const regionName = globalUtil.getCurrRegionName();

    dispatch({
      type: 'gateWay/getBatchGateWay',
      payload: {
        enterprise_id: currUser && currUser.enterprise_id,
        region_name: regionName
      },
      callback: res => {
        this.setState({
          batchGateway: !!(res?.list?.length),
          batchGatewayLoading: true
        });
      },
      handleError: () => {
        this.setState({
          batchGatewayLoading: true
        });
      }
    });
  };
  handleTabChange = (key, open = false) => {
    const { batchGateway, gatewayShow } = this.state;
    if (batchGateway && gatewayShow) {
      this.setState({ tabKeys: key, open });
    } else {
      this.setState({ tabKey: key, open });
    }
  };
  renderContent = (permissions) => {
    const { open, batchGateway, gatewayShow, tabKeys, tabKey } = this.state;
    const { routePermission, certificatePermission, argetServicesPermission } = permissions;
    const appID = globalUtil.getAppID();
    if (batchGateway && gatewayShow) {
      if (tabKeys === 'default') {
        return <TolerantGateway open={open} tabKey={tabKey} appID={appID} />;
      }
      return <GatewayApi appID={appID} />;
    }
    const contentMap = {
      certificate: <GatewayCertificate open={open} permission={certificatePermission} appID={appID} />,
      route: <GatewayRoute open={open} onTabChange={this.handleTabChange} permission={routePermission} appID={appID} />,
      service: <GatewayService open={open} permission={argetServicesPermission} appID={appID} />
    };

    return contentMap[tabKey] || null;
  };
  handleTabList = (permissions, isGateway) => {
    if (isGateway) {
      return [
        {
          key: 'default',
          tab: formatMessage({ id: 'teamGateway.control.table.default' }),
        },
        {
          key: 'GatewayApi',
          tab: formatMessage({ id: 'teamGateway.control.table.GatewayApi' }),
        }
      ];
    }
    const { routePermission, argetServicesPermission, certificatePermission } = permissions;
    const arr = [];
    if (routePermission && routePermission.isAccess) {
      arr.push({
        key: 'route',
        tab: formatMessage({ id: 'teamNewGateway.NewGateway.index.management' }),
      });
    }
    if (argetServicesPermission && argetServicesPermission.isAccess) {
      arr.push({
        key: 'service',
        tab: formatMessage({ id: 'teamNewGateway.NewGateway.index.Services' }),
      });
    }
    if (certificatePermission && certificatePermission.isAccess) {
      arr.push({
        key: 'certificate',
        tab: formatMessage({ id: 'teamNewGateway.NewGateway.index.certificate' }),
      });
    }
    return arr;
  };

  render() {
    const { batchGatewayLoading, gatewayLoading, batchGateway, gatewayShow, tabKeys, tabKey } = this.state;
    const permissions = this.resolvePermissions();
    const { routePermission, argetServicesPermission, certificatePermission } = permissions;
    if (
      !(routePermission && routePermission.isAccess) &&
      !(argetServicesPermission && argetServicesPermission.isAccess) &&
      !(certificatePermission && certificatePermission.isAccess)
    ) {
      return roleUtil.noPermission();
    }
    const isGateway = batchGateway && gatewayShow;
    return (
      <>
        {batchGatewayLoading && gatewayLoading ? (
          <div className={styles.container}>
            <PageHeader
              {...this.props.pageHeader}
              tabList={this.handleTabList(permissions, isGateway)}
              onTabChange={this.handleTabChange}
              tabActiveKey={isGateway ? tabKeys : tabKey}
              content={formatMessage({ id: 'versionUpdata_6_2.gateway.desc' })}
              title={formatMessage({ id: 'teamGateway.strategy.title' })}
            />
            <div className={styles.content}>
              {this.renderContent(permissions)}
            </div>
          </div>
        ) : (
          <div className={styles.loadingContainer}>
            <Spin size="large" />
          </div>
        )}
      </>
    );
  }
}
