import React, { Component } from 'react';
import { Spin, Card, Button } from 'antd';
import Result from '../Result';
import { connect } from 'dva';
import PluginsUtiles from '../../utils/pulginUtils'
import { formatMessage } from '@/utils/intl';
import { routerRedux } from 'dva/router';
import Global from '../../utils/global'
import cookie from "@/utils/cookie";
import styles from './index.less';
import AgentPluginMount from '../AgentPluginMount';
import { isIndependentAgentPlugin } from '../../utils/agentPagePolicy';
@connect(({ user, region, global, index, appControl, application, teamControl }) => ({
  currentUser: user.currentUser,
  currentTeam: teamControl.currentTeam,
  cluster_info: region.cluster_info,
  pluginsList: global.pluginsList,
  overviewInfo: index.overviewInfo,
  appDetail: application.groupDetail && Object.keys(application.groupDetail).length ? application.groupDetail : appControl.appDetail
}))

export default class index extends Component {
  constructor(props) {
    super(props);
    this.state = {
    };
  }
  // 判断是否为多视图插件
  getPluginRenderComponent = () => {
    const { app, plugins, viewPosition } = this.props;
    return PluginsUtiles.getPluginRenderComponent(
      app,
      window.location.href,
      plugins && plugins.plugin_views,
      viewPosition
    );
  }
  jumpRouter = (url) => {
    this.props.dispatch(
      routerRedux.push(
        url
      )
    );
  };

  getPluginNamespace = () => {
    const currentTeamNamespace = this.props?.currentTeam?.namespace;
    if (currentTeamNamespace) {
      return currentTeamNamespace;
    }

    const currentTeamName = Global.getCurrTeamName();
    const teams = this.props?.currentUser?.teams || [];
    const currentTeam = teams.find((item) => item.team_name === currentTeamName);
    return currentTeam?.namespace || '';
  };

  // 渲染插件
  rbdPluginsRender = () => {
    const { pluginLoading, error, errInfo, dispatch } = this.props;
    const AppPagePlugin = this.getPluginRenderComponent()
    const service = this.props.appDetail && this.props.appDetail.service || {};
    const componentID = service.service_id ||
      this.props.componentID ||
      this.props.componentId ||
      this.props.component_id ||
      this.props.service_id ||
      this.props.serviceAlias ||
      this.props.service_alias ||
      (typeof Global.getSlidePanelComponentID === 'function' ? Global.getSlidePanelComponentID() : '') ||
      Global.getComponentID();
    const serviceAlias = service.service_alias ||
      this.props.serviceAlias ||
      this.props.service_alias ||
      (typeof Global.getSlidePanelComponentID === 'function' ? Global.getSlidePanelComponentID() : '') ||
      componentID;
    const appID = this.props.appID || this.props.appId || this.props.app_id || this.props.group_id || Global.getAppID();
    const teamName = this.props.teamName || this.props.team_name || Global.getCurrTeamName();
    const regionName = this.props.regionName || this.props.region_name || Global.getCurrRegionName();
    const pageProps = {
      dispatch,
      formatMessage,
      globalUtile: Global,
      jumpRouter: this.jumpRouter,
      baseInfo: {
        colorPrimary: Global.getPublicColor('primary-color'),
        currentLocale: cookie.get('language') === 'zh-CN' ? 'zh' : 'en',
        cluster_info: this.props.cluster_info,
        currentTeam: this.props.currentTeam,
        namespace: this.props.currentTeam && this.props.currentTeam.namespace,
        currentUser: this.props.currentUser,
        token: cookie.get('token'),
        pluginsList: this.props.pluginsList,
        overviewInfo: this.props.overviewInfo,
        appDetail: this.props.appDetail,
        componentID,
        component_id: componentID,
        service_id: componentID,
        service_alias: serviceAlias,
        appID,
        app_id: appID,
        team_name: teamName,
        // 插件所在 region（宿主加载该插件时使用的 region）。插件后端 API 路径
        // /console/regions/{region_name}/backend/plugins/... 需要它，不能靠插件
        // 自己从 URL 解析（插件路由 URL 未必含 region 段）。
        region_name: regionName,
      },
    };
    const { plugins, app, viewPosition } = this.props;
    const currentView = PluginsUtiles.getCurrentViewPosition(window.location.href, viewPosition);
    const views = (plugins && plugins.plugin_views) || [];
    const agentPageAllowed = !views.length || views.includes(currentView);
    const independentAgent = isIndependentAgentPlugin(plugins) && agentPageAllowed;
    const agentPage = independentAgent
      ? (currentView === 'Platform' ? 'root' : 'other')
      : (PluginsUtiles.isCurrentPluginMultiView(window.location.href, views, viewPosition) === 'root' ? 'root' : 'other');
    return pluginLoading ? (
      <div style={{ width: '100%', height: 500, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <Spin size="large" />
      </div>
    ) : (
      error ? (
        <Card style={{ marginTop: 20 }}>
          <Result
            type="error"
            title='加载失败'
            description={`错误信息：${errInfo}`}
            actions={
              <Button onClick={this.props.retryPlugin || (() => window.location.reload())}>{formatMessage({ id: 'agentPage.retry' })}</Button>
            }
            style={{
              marginTop: 48,
              marginBottom: 16
            }}
          />
        </Card>
      ) : (
        independentAgent ?
          <AgentPluginMount app={app} page={agentPage} pluginName={plugins.name} legacyProps={pageProps} onRetry={this.props.retryPlugin} />
          : AppPagePlugin ?
          <AppPagePlugin {...pageProps} />
          :
          <Card style={{ marginTop: 20 }}>
            <Result
              type="error"
              title='插件未安装'
              description={`请检查插件安装版本是否与平台版本兼容`}
            />
          </Card>
      )
    );

  }
  // 渲染iframe
  iframeRender = () => {
    const { app, plugins, pluginLoading, error, errInfo } = this.props;
    const iframeParams = PluginsUtiles.getIframeParams(plugins?.name)    
    return <div style={{ height: '100vh' }}>
      <iframe
        src={`${plugins?.backend}${iframeParams}`}
        style={{ width: '100%', height: '100%' }}
        id={plugins?.name}
        sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
        scrolling="auto"
        frameBorder="no"
        border="0"
        marginWidth="0"
        marginHeight="0"
      />
    </div>

  }
  render() {
    const { plugins, error } = this.props;
    return (
      <>
        {
          error || plugins?.plugin_type === 'JSInject'
            ?
            (
              this.rbdPluginsRender()
            ) : (
              this.iframeRender()
            )
        }
      </>
    )
  }
}
