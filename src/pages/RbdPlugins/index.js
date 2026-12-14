import React, { Component } from 'react';
import { Spin, Card, Button, Icon, Select } from 'antd';
import { connect } from 'dva';
import { importAppPagePlugin } from '../../utils/importPlugins';
import { getRainbondInfo } from '../../services/api';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import RbdPluginsCom from '../../components/RBDPluginsCom'
import Global from '@/utils/global';
import PluginUtil from '../../utils/pulginUtils';
import { renderPlatformPluginIcon } from '../../utils/platformPluginIcon';
import { getPluginBaseId } from '../../utils/pluginArchUtils';
import { routerRedux } from 'dva/router';
import { formatMessage } from '@/utils/intl';
import styles from './index.less';

const { Option } = Select;
const GATEWAY_MONITORING_PLUGIN_ID = 'rainbond-observability';
@connect(({ user, region }) => ({
  user: user.currentUser,
  cluster_info: region.cluster_info,
}))
export default class Index extends Component {
  constructor(props) {
    super(props);
    this.state = {
      app: {},
      plugins: {},
      loading: true,
      pluginLoading: true,
      error: false,
      errInfo: '',
      showSelect: null,
      regionName: null,
    };
    this.isLoading = false; // 防止重复加载的标志
    this.importingPlugin = null; // 当前正在导入的插件名称
  }

  componentDidMount() {
    this.mounted = true;
    // 对于isCom模式，延迟加载以确保URL参数正确更新
    if (this.props.isCom) {
      setTimeout(() => {
        this.getPluginsList();
      }, 100);
    } else {
      this.getPluginsList();
    }
    
    const urlParams = new URLSearchParams(window.location.search || window.location.hash?.split('?')[1]);
    const showSelect = urlParams.get('showSelect');
    this.setState({ showSelect });
  }
  
  componentWillUnmount() {
    this.mounted = false;
    this.importGeneration = (this.importGeneration || 0) + 1;
    this.listGeneration = (this.listGeneration || 0) + 1;
    // 清理可能的定时器和异步操作
    this.isLoading = false;
    this.importingPlugin = null;
  }

  componentDidUpdate(prevProps) {
    if (!prevProps.location || !this.props.location) return;

    const prevSearch = prevProps.location.search || prevProps.location.hash?.split('?')[1] || '';
    const currentSearch = this.props.location.search || this.props.location.hash?.split('?')[1] || '';

    const prevUrlParams = new URLSearchParams(prevSearch);
    const currentUrlParams = new URLSearchParams(currentSearch);

    const prevRegionName = prevUrlParams.get('regionName');
    const currentRegionName = currentUrlParams.get('regionName');
    const prevShowSelect = prevUrlParams.get('showSelect');
    const currentShowSelect = currentUrlParams.get('showSelect');
    
    // 监听tab参数变化
    const prevTab = prevUrlParams.get('tab');
    const currentTab = currentUrlParams.get('tab');

    if (prevRegionName !== currentRegionName ||
        prevProps.match?.params?.regionID !== this.props.match?.params?.regionID ||
        prevProps.match?.params?.pluginId !== this.props.match?.params?.pluginId) {
      this.isLoading = false; // 允许重新加载
      this.getPluginsList();
      return; // 避免同时执行tab切换逻辑
    }

    if (prevShowSelect !== currentShowSelect) {
      this.setState({ showSelect: currentShowSelect });
    }
    
    // 当tab参数变化时，重新加载对应的插件
    if (prevTab !== currentTab && this.props.isCom && currentTab && prevTab) {
      // 清理状态，避免上一个插件的状态影响新插件
      this.setState({
        app: {},
        plugins: {},
        loading: true,
        pluginLoading: true,
        error: false,
        errInfo: '',
      });
      
      // 重置标志
      this.isLoading = false;
      this.importingPlugin = null;
      
      this.getPluginsList();
    }
  }

  importPlugin = (meta, regionName, reload = false) => {
    const importKey = `${regionName}/${meta.name}`;
    if (!this.mounted || (!reload && this.importingPlugin === importKey)) return;
    const generation = (this.importGeneration || 0) + 1;
    this.importGeneration = generation;
    this.importingPlugin = importKey;
    this.setState({ app: {}, pluginLoading: true, error: false, errInfo: '' });
    const isCurrent = () => this.mounted && generation === this.importGeneration;
    importAppPagePlugin(meta, regionName, 'enterprise', { reload: reload ? Date.now() : undefined }).then(res => {
      if (!isCurrent()) return;
      this.importingPlugin = null;
      this.setState({ app: res, pluginLoading: false });
    }).catch(err => {
      if (!isCurrent()) return;
      this.importingPlugin = null;
      this.setState({
        errInfo: err && err.code === 'AGENT_APP_UPGRADE_REQUIRED'
          ? formatMessage({ id: 'agentPage.upgrade.description' })
          : (err?.response?.data?.message || err?.message || 'An unexpected error occurred.'),
        pluginLoading: false,
        error: true,
      });
    });
  };

  retryPlugin = () => {
    if (this.state.plugins && this.state.plugins.name) {
      this.importPlugin(this.state.plugins, this.state.regionName || Global.getCurrRegionName(), true);
    } else {
      this.isLoading = false;
      this.getPluginsList();
    }
  };

  getPluginsList = () => {
    if (!this.mounted || this.isLoading) {
      return;
    }
    this.isLoading = true;
    const type = PluginUtil.getCurrentViewPosition(window.location.href, this.props.viewPosition);
    type === 'Platform' ? this.loadEnterpriseClusters() : this.loadPluginList();
  };

  loadEnterpriseClusters = () => {
    const urlParams = new URLSearchParams(window.location.search || window.location.hash.split('?')[1]);
    const region_name = urlParams.get('regionName');
    const regionName = this.props?.match?.params?.regionID || region_name || Global.getCurrRegionName();
    this.setState({ regionName });
    this.loadPluginList(regionName);
  };

  loadPluginList = (regionName) => {
    const {
      dispatch,
      match,
      isCom,
      user,
      cluster_info
    } = this.props;
    let pluginId = ''
    if (isCom) {
      pluginId = Global.getSlidePanelTab()
    } else {
      pluginId = match.params.pluginId
    }
    const enterpriseId = Global.getCurrEnterpriseId() || user?.enterprise_id;
    const currentRegionName = regionName || Global.getCurrRegionName();
    const generation = (this.listGeneration || 0) + 1;
    this.listGeneration = generation;
    this.importGeneration = (this.importGeneration || 0) + 1;
    this.importingPlugin = null;
    this.setState({ loading: true, app: {}, regionName: currentRegionName });
    const isCurrent = () => this.mounted && generation === this.listGeneration;
    dispatch({
      type: 'global/getPluginList',
      payload: { enterprise_id: enterpriseId, region_name: currentRegionName },
      callback: (res) => {
        if (!isCurrent()) return;
        this.isLoading = false; // 重置加载标志
        if (res && res.list) {
          const plugin = res.list.find((item) =>
            item.name === pluginId ||
            getPluginBaseId(item.name) === pluginId ||
            getPluginBaseId(item.plugin_id) === pluginId
          ) || {};
          // 先设置插件信息
          this.setState({ plugins: plugin, loading: false });
          // 对于JSInject类型的插件，延迟调用importPlugin避免重复渲染
          if (plugin.plugin_type === 'JSInject') {
            setTimeout(() => {
              if (isCurrent()) this.importPlugin(plugin, currentRegionName);
            }, 50);
          }
        } else {
          this.setState({ loading: false, pluginLoading: false, plugins: {}, error: true,
            errInfo: formatMessage({ id: 'agentPage.failed.description' }) });
        }
      },
      handleError: () => {
        if (!isCurrent()) return;
        this.isLoading = false; // 重置加载标志
        this.setState({ plugins: {}, loading: false, pluginLoading: false, error: true,
          errInfo: formatMessage({ id: 'agentPage.failed.description' }) });
      },
    });
  };
  getPluginRegions = () => {
    const { location } = this.props;
    const search = location?.search || location?.hash?.split('?')[1] || window.location.search || window.location.hash?.split('?')[1] || '';
    const pluginRegions = new URLSearchParams(search).get('pluginRegions');
    return pluginRegions ? pluginRegions.split(',').filter(Boolean) : [];
  }
  getSelectableClusters = () => {
    const { cluster_info } = this.props;
    const clusters = Array.isArray(cluster_info) ? cluster_info : [];
    const pluginRegions = this.getPluginRegions();
    if (pluginRegions.length === 0) {
      return clusters;
    }
    return clusters.filter(cluster => pluginRegions.includes(cluster.region_name));
  }
  handleChange = (value) => {
    const { dispatch, location, match } = this.props;
    const pluginId = match.params.pluginId;
    const search = location?.search || location?.hash?.split('?')[1] || '';
    const params = new URLSearchParams(search);
    params.set('regionName', value);
    params.set('showSelect', 'true');
    dispatch(routerRedux.push(`/enterprise/${Global.getCurrEnterpriseId()}/plugins/${pluginId}?${params.toString()}`));
  }
  getPluginTitle = (plugin = {}) => {
    if (getPluginBaseId(plugin.name || plugin.plugin_id) === GATEWAY_MONITORING_PLUGIN_ID) {
      return formatMessage({ id: 'menu.enterprise.monitoring', defaultMessage: '监控中心' });
    }
    return plugin?.display_name;
  }
  render() {
    const { plugins, loading, regionName } = this.state;
    const { isCom = false, viewPosition } = this.props
    return (
      <>
        {!loading ? (
          isCom ?
            <RbdPluginsCom {...this.props} {...this.state} viewPosition={viewPosition} />
            :
            <PageHeaderLayout
              title={this.getPluginTitle(plugins)}
              content={plugins?.description}
              pluginSVg={renderPlatformPluginIcon(plugins, { size: 20 })}
              extraContent={
                this.state.showSelect ?
                  <>
                    <span style={{ marginRight: 6 }}>选择集群：</span>
                    <Select value={regionName} style={{ width: 120 }} onChange={this.handleChange}>
                      {
                        this.getSelectableClusters().map(item => (
                          <Option key={item.region_name} value={item.region_name}>{item.region_alias}</Option>
                        ))
                      }
                    </Select>
                  </> :
                  <>
                    {
                      Global.getCurrTeamName() &&
                      <Button onClick={() => {
                        const { dispatch } = this.props;
                        dispatch(
                          routerRedux.push({
                            pathname: `/team/${Global.getCurrTeamName()}/region/${Global.getCurrRegionName()}/index`,
                          })
                        );
                      }} type="default">
                        <Icon type="home" />{formatMessage({ id: 'versionUpdata_6_1.home' })}
                      </Button>
                    }
                  </>
              }
            >
              <RbdPluginsCom {...this.props} {...this.state} key={regionName} viewPosition={viewPosition} retryPlugin={this.retryPlugin} />
            </PageHeaderLayout>
        ) : (
          <div style={{ width: '100%', height: 500, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <Spin size="large" />
          </div>
        )}
      </>
    );
  }
}
