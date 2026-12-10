import React, { Component } from 'react';
import { Spin, Card, Button, Icon, Select, Table, Tag, Badge, Alert, message } from 'antd';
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
const DEMO_TEAM_DATABASE_PLUGIN_ID = 'demo-database';
const DEMO_TEAM_VM_PLUGIN_ID = 'demo-vm';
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

    const prevPluginId = prevProps.match && prevProps.match.params && prevProps.match.params.pluginId;
    const currentPluginId = this.props.match && this.props.match.params && this.props.match.params.pluginId;
    if (!this.props.isCom && prevPluginId !== currentPluginId) {
      this.isLoading = false;
      this.importingPlugin = null;
      this.setState({ loading: true, error: false, errInfo: '' }, () => {
        this.getPluginsList();
      });
      return;
    }

    if (prevRegionName !== currentRegionName) {
      this.isLoading = false; // 允许重新加载
      this.getPluginsList();
      return; // 避免同时执行tab切换逻辑
    }

    if (prevShowSelect !== currentShowSelect) {
      this.setState({ showSelect: currentShowSelect });
    }
    
    // 当tab参数或pluginId属性变化时，重新加载对应的插件
    if (
      this.props.isCom &&
      (
        (prevTab !== currentTab && currentTab && prevTab) ||
        (prevProps.pluginId !== this.props.pluginId && this.props.pluginId)
      )
    ) {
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

  importPlugin = (meta, regionName) => {
    // 防止重复导入同一个插件
    if (this.importingPlugin === meta.name) {
      return;
    }
    
    this.importingPlugin = meta.name;
    this.setState({ pluginLoading: true }); // 设置加载状态
    
    importAppPagePlugin(meta, regionName, 'enterprise').then(res => {
      this.importingPlugin = null;
      this.setState({ app: res, pluginLoading: false })
    }).catch(err => {
      this.importingPlugin = null;
      this.setState({
        errInfo: err?.response?.data?.message || err?.message || "An unexpected error occurred.",
        pluginLoading: false,
        error: true
      })
    })
  }
  getPluginsList = () => {
    if (this.isLoading) {
      return;
    }
    this.isLoading = true;
    const type = PluginUtil.getCurrentViewPosition(window.location.href, this.props.viewPosition);
    type === 'Platform' ? this.loadEnterpriseClusters() : this.loadPluginList();
  };

  loadEnterpriseClusters = () => {
    const urlParams = new URLSearchParams(window.location.search || window.location.hash.split('?')[1]);
    const region_name = urlParams.get('regionName');
    const regionName = Global.getCurrRegionName() || this.props?.match?.params?.regionID || region_name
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
      pluginId = this.props.pluginId || Global.getSlidePanelTab()
    } else {
      pluginId = match.params.pluginId
    }
    if (pluginId === DEMO_TEAM_DATABASE_PLUGIN_ID || pluginId === DEMO_TEAM_VM_PLUGIN_ID) {
      this.isLoading = false;
      const isVm = pluginId === DEMO_TEAM_VM_PLUGIN_ID;
      this.setState({
        plugins: {
          name: pluginId,
          display_name: isVm ? '虚拟机' : '数据库',
          description: isVm
            ? '团队级（Namespace）虚拟机管理演示插件：每个团队独立管理各自命名空间下的虚拟机实例。'
            : '团队级（Namespace）数据库托管服务演示插件：每个团队独立管理各自命名空间下的数据库实例。',
          plugin_views: ['Team'],
          plugin_type: 'DemoPreview'
        },
        loading: false,
        pluginLoading: false,
        error: false
      });
      return;
    }
    const enterpriseId = Global.getCurrEnterpriseId() || user?.enterprise_id;
    const currentRegionName = regionName || Global.getCurrRegionName();
    dispatch({
      type: 'global/getPluginList',
      payload: { enterprise_id: enterpriseId, region_name: currentRegionName },
      callback: (res) => {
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
              this.importPlugin(plugin, currentRegionName);
            }, 50);
          }
        }
      },
      handleError: () => {
        this.isLoading = false; // 重置加载标志
        this.setState({ plugins: {}, loading: false });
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
  renderDemoDatabasePlugin = () => {
    const { match } = this.props;
    const teamName = (match && match.params && match.params.teamName) || Global.getCurrTeamName() || 'default';
    const regionName = (match && match.params && match.params.regionName) || Global.getCurrRegionName() || 'default';

    const mockInstances = [
      {
        key: 'mysql-main',
        name: `${teamName}-mysql-prod`,
        engine: 'MySQL 8.0',
        mode: '高可用（主从）',
        spec: '2C / 4GB · 100GB',
        endpoint: `mysql.${teamName}.svc.cluster.local:3306`,
        status: 'running'
      },
      {
        key: 'pg-analytics',
        name: `${teamName}-postgres`,
        engine: 'PostgreSQL 16',
        mode: '单节点',
        spec: '1C / 2GB · 50GB',
        endpoint: `pg.${teamName}.svc.cluster.local:5432`,
        status: 'running'
      },
      {
        key: 'redis-cache',
        name: `${teamName}-redis-cache`,
        engine: 'Redis 7.2',
        mode: '哨兵模式',
        spec: '1C / 1GB · 20GB',
        endpoint: `redis.${teamName}.svc.cluster.local:6379`,
        status: 'running'
      }
    ];

    const columns = [
      {
        title: '实例名称',
        dataIndex: 'name',
        key: 'name',
        render: text => <span style={{ fontWeight: 500 }}>{text}</span>
      },
      {
        title: '引擎版本',
        dataIndex: 'engine',
        key: 'engine',
        render: text => <Tag color="blue">{text}</Tag>
      },
      {
        title: '部署架构',
        dataIndex: 'mode',
        key: 'mode'
      },
      {
        title: '规格 / 存储',
        dataIndex: 'spec',
        key: 'spec'
      },
      {
        title: '集群内连接地址（Namespace 隔离）',
        dataIndex: 'endpoint',
        key: 'endpoint',
        render: text => <code>{text}</code>
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        render: () => <Badge status="success" text="运行中" />
      }
    ];

    return (
      <div>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={`当前为「团队级插件」模拟预览（Namespace: ${teamName} · 集群: ${regionName}）`}
          description="切换顶栏团队（Namespace）时，本页上下文会随之切换；此类插件归属团队视图（Team），与设置里的「平台级插件」和应用详情内的「应用级插件」互相隔离。"
        />
        <Card
          title="团队数据库实例"
          extra={
            <Button
              type="primary"
              icon="plus"
              onClick={() => message.info(`演示入口：将在团队 ${teamName}（集群 ${regionName}）下新建数据库实例`)}
            >
              新建数据库
            </Button>
          }
        >
          <Table
            columns={columns}
            dataSource={mockInstances}
            pagination={false}
          />
        </Card>
      </div>
    );
  };

  renderDemoVmPlugin = () => {
    const { match } = this.props;
    const teamName = (match && match.params && match.params.teamName) || Global.getCurrTeamName() || 'default';
    const regionName = (match && match.params && match.params.regionName) || Global.getCurrRegionName() || 'default';

    const mockVms = [
      {
        key: 'vm-ubuntu',
        name: `${teamName}-ubuntu-app`,
        os: 'Ubuntu 22.04 LTS',
        spec: '4 vCPU / 8GB · 80GB',
        ip: '10.42.1.18',
        status: 'running'
      },
      {
        key: 'vm-centos',
        name: `${teamName}-legacy-erp`,
        os: 'CentOS 7.9',
        spec: '2 vCPU / 4GB · 120GB',
        ip: '10.42.1.24',
        status: 'running'
      }
    ];

    const columns = [
      {
        title: '虚拟机名称',
        dataIndex: 'name',
        key: 'name',
        render: text => <span style={{ fontWeight: 500 }}>{text}</span>
      },
      {
        title: '镜像系统',
        dataIndex: 'os',
        key: 'os',
        render: text => <Tag color="geekblue">{text}</Tag>
      },
      {
        title: '配置规格',
        dataIndex: 'spec',
        key: 'spec'
      },
      {
        title: '内网 IP（Namespace 隔离）',
        dataIndex: 'ip',
        key: 'ip',
        render: text => <code>{text}</code>
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        render: () => <Badge status="success" text="运行中" />
      },
      {
        title: '操作',
        key: 'action',
        render: (_, record) => (
          <Button
            size="small"
            onClick={() => message.info(`演示入口：打开虚拟机 ${record.name} 的 VNC 控制台`)}
          >
            VNC 控制台
          </Button>
        )
      }
    ];

    return (
      <div>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={`当前为「团队级插件」模拟预览（Namespace: ${teamName} · 集群: ${regionName}）`}
          description="切换顶栏团队（Namespace）时，本页上下文会随之切换；此类插件归属团队视图（Team），与设置里的「平台级插件」和应用二级 Tab 内的「应用级插件」互相隔离。"
        />
        <Card
          title="团队虚拟机实例"
          extra={
            <Button
              type="primary"
              icon="plus"
              onClick={() => message.info(`演示入口：将在团队 ${teamName}（集群 ${regionName}）下新建虚拟机`)}
            >
              新建虚拟机
            </Button>
          }
        >
          <Table
            columns={columns}
            dataSource={mockVms}
            pagination={false}
          />
        </Card>
      </div>
    );
  };

  render() {
    const { plugins, loading, regionName } = this.state;
    const { isCom = false, viewPosition, match } = this.props;
    const currentPluginId = !isCom && match && match.params && match.params.pluginId;
    const isDemoDatabasePlugin = currentPluginId === DEMO_TEAM_DATABASE_PLUGIN_ID;
    const isDemoVmPlugin = currentPluginId === DEMO_TEAM_VM_PLUGIN_ID;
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
              {isDemoDatabasePlugin
                ? this.renderDemoDatabasePlugin()
                : isDemoVmPlugin
                  ? this.renderDemoVmPlugin()
                  : <RbdPluginsCom {...this.props} {...this.state} key={regionName} viewPosition={viewPosition} />}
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
