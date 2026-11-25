import React, { Component } from 'react'
import { Spin, notification, Button } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import AppShareInstall from '@/components/AppShareInstall';
import Exception from '@/components/Exception';
import { Link } from 'dva/router';
import newRole from '@/utils/newRole';
import { fetchMarkets } from '@/services/market';
import { preflightInstallApp } from '@/services/createApp';
import handleAPIError from '@/utils/error';
import { newMarketInstallKey } from '@/utils/marketInstallPreflight';
import handleApplicationCreationError from '@/utils/applicationCreationError';
@connect(({ user }) => ({
  currUser: user.currentUser,
}))
export default class MarketPlaceInstallApp extends Component {
  constructor(props) {
    super(props);
    this.state = {
      appInfo: false,
      isShare: false,
      loading: true
    };
  }
  componentDidMount() {
    this.loadApp();
  }

  componentDidUpdate(prev) {
    if (prev.currUser?.enterprise_id !== this.props.currUser?.enterprise_id ||
        prev.match.params.appId !== this.props.match.params.appId) {
      this.loadApp();
    }
  }

  loadApp = async () => {
    const { currUser, match, location } = this.props;
    if (!currUser?.enterprise_id) return;
    const appId = match.params.appId;
    this.setState({ loading: true });
    const result = await fetchMarkets({
      enterprise_id: currUser.enterprise_id,
      name: 'RainbondMarket',
      query: location.query?.app_name || '',
      page: 1,
      pageSize: 100,
    });
    if (this.props.match.params.appId === appId) {
      const appInfo = result?.list?.find(app => app.app_id === appId);
      this.setState({ appInfo, loading: false, catalogError: !result });
    }
  };

  // 安装应用
  installApp = (teamName, regionName, values) => {
    const { appInfo } = this.state;
    const { dispatch, currUser } = this.props;
    return dispatch({
      type: 'application/addGroup',
      payload: {
        region_name: regionName,
        team_name: teamName,
        group_name: values.group_name,
        k8s_app: values.k8s_app,
        note: '',
      },
      callback: (res) => {
        if(res && res.group_id){
          newRole.refreshPermissionsInfo()
          this.createdGroup = { name: values.group_name, id: res.group_id };
          return this.installShareApp(teamName, regionName, values, res.group_id)
        }
      },
      handleError: err => {
        this.setState({
          isShare: false
        })
        handleApplicationCreationError(err);
      }
    })
  }
  

  // 安装通过分享链接的应用
  installShareApp = (teamName, regionName, values, group_id) => {
    const { appInfo } = this.state;
    const { dispatch, currUser } = this.props;
    return dispatch({
      type: 'createApp/installApp',
      payload: {
        region_name: regionName,
        team_name: teamName,
        group_id: group_id,
        app_id: appInfo.app_id,
        is_deploy: true,
        app_version: values.version,
        install_from_cloud: true,
        marketName: 'RainbondMarket',
        request_key: this.requestKey,
      },
      callback: () => {
        this.submitting = false;
        // 刷新左侧按钮
        this.setState({
          isShare: false
        })
        dispatch(
          routerRedux.push(
            `/team/${teamName}/region/${regionName}/apps/${group_id}/overview`
          )
          );
      },
      handleError: err => {
        handleAPIError(err);
        this.setState({
          isShare: false
        })
      }
      });
  }
  /**
   * 安装通过分享链接的应用。
   * 使用提供的表单值和区域名称安装应用，设置cookie，并向服务器发送安装请求。
   * 成功后清除分享状态，更新页面路由至应用概览页。
   * 
   * @param {Object} values - 表单提交的值，包含团队名、区域名、组ID等。
   * @param {string} regionName - 应用将被安装的区域名称。
   */
  handleInstallApp = async values => {
    if (this.submitting) return;
    const team = this.props.currUser.teams?.[0];
    const teamName = team?.team_name;
    const regionName = team?.region?.[0]?.team_region_name;
    if (!teamName || !regionName) {
      notification.warning({message: '请先接入 Kubernetes 集群'});
      return;
    }
    this.submitting = true;
    this.setState({isShare: true});
    const newGroup = values.install_type === 'new';
    const groupId = newGroup ? (this.createdGroup?.name === values.group_name ? this.createdGroup.id : undefined) : values.group_id;
    const intent = JSON.stringify([teamName, regionName, newGroup ? values.group_name : groupId, values.version]);
    if (this.intent !== intent) {
      this.intent = intent;
      this.requestKey = newMarketInstallKey();
    }
    try {
      const ready = await preflightInstallApp({
        team_name: teamName, region_name: regionName, group_id: groupId,
        app_id: this.state.appInfo.app_id, app_version: values.version,
        marketName: 'RainbondMarket', install_from_cloud: true, is_deploy: true,
      }, handleAPIError);
      if (!ready) { this.setState({isShare:false}); return; }
      if (newGroup && !groupId) await this.installApp(teamName, regionName, values);
      else await this.installShareApp(teamName, regionName, values, groupId);
    } finally {
      this.submitting = false;
    }
  };

  render() {
    const { currUser } = this.props;
    const { appInfo, isShare, loading, catalogError } = this.state;
    const eid = currUser.enterprise_id;
    const teams = currUser.teams;
    const teamName = this.props.currUser?.teams?.[0]?.team_name;
    const regionName = this.props.currUser?.teams?.[0]?.region[0]?.team_region_name;
    const appName = appInfo?.app_name || this.props?.location?.query?.app_name;

    if (loading) {
      return (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Spin />
        </div>
      );
    }

    if (appInfo) {
      return (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <AppShareInstall
            eid={eid}
            appInfo={appInfo}
            isShare={isShare}
            teamName={teamName}
            appName={appName}
            regionName={regionName}
            onOk={this.handleInstallApp}
          />
        </div>
      );
    }

    return (
      <Exception
        type="404"
        title={catalogError ? "应用商店暂时无法访问" : "未找到应用"}
        desc={
          <p style={{ color: '#666' }}>
            抱歉，未找到与"{appName}"相关的应用信息
          </p>
        }
        actions={
          <Link to="/">
            <Button type="primary">返回首页</Button>
          </Link>
        }
      />
    );
  }
}
