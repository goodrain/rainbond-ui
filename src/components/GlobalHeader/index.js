import rainbondUtil from '@/utils/rainbond';
import {
  Avatar,
  Dropdown,
  Icon,
  Layout,
  Modal,
  notification,
  Spin,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { setLocale, FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { routerRedux } from 'dva/router';
import React, { PureComponent } from 'react';
import ScrollerX from '../ScrollerX';
import userIcon from '../../../public/images/default_Avatar.png';
import defaultLogo from '../../../public/logo-icon.png';
import ChangePassword from '../ChangePassword';
import ModernIcon from '../ModernIcon';
import ProductServiceDrawer from '../ProductServiceDrawer';
import styles from './index.less';
import cookie from '../../utils/cookie';
import globalUtil from '../../utils/global';
import { isAgentRouteHidden } from '../../utils/agentContext';
import { isPluginBaseId, shouldFetchUserBalanceForPlugins } from '../../utils/pluginArchUtils';
import { isRainbondInfoAgentEnabled } from '../../utils/agentVisibility';
import { buildPortalSsoUrl } from '../../utils/portal';
import { cacheCopilotPluginNameFromList } from '../../services/agent';
import * as agentLauncherAction from './agentLauncherAction';
import { isSuccessfulPluginResponse } from '../../utils/pluginInitialization';

const { resolveAgentLauncherAction, resolveAgentPlatformPolicy } = agentLauncherAction;

const { Header } = Layout;
const AGENT_ENTERPRISE_EDITION_URL = 'https://rainbond.feishu.cn/share/base/shrcnv2iqnRsNJM6Y3hN5VhTJvg';

class GlobalHeader extends PureComponent {
  constructor(props) {
    super(props);
    const { enterprise, currentUser } = this.props;
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const eid = enterprise?.enterprise_id;
    this.state = {
      showChangePassword: false,
      language: cookie.get('language') === 'zh-CN',
      showBill: false,
      isTeamView: this.checkIsTeamView(),
      balance: null,
      balanceStatus: '',
      showProductDrawer: false,
      // 视图切换器状态
      isTeamViewForSwitcher: !!(teamName && regionName),
      isAdmin: !!(currentUser?.is_enterprise_admin && eid),
      agentPluginStatus: 'pending',
      checkingAgentAccess: false,
      // 滑块位置
      sliderStyle: { left: 3, width: 0 }
    };
    // 选项 refs
    this.switcherRefs = [
      React.createRef(),
      React.createRef(),
      React.createRef()
    ];
    // 防抖定时器
    this.sliderDebounceTimer = null;
    // 记录上次激活的索引
    this.lastActiveIndex = null;
    this.lastPluginListKey = null;
    this.lastAgentAccessKey = null;
    this.lastAgentPluginFetchKey = null;
    this.agentPluginFetchInFlight = false;
    this.agentPluginFetchGeneration = 0;
    this.agentPluginRequest = null;
    this.agentUpdateTimer = null;
  }

  componentDidMount() {
    this.unmounted = false;
    this.syncPluginStatusFromProps();
    this.fetchAgentPluginStatus();
    this.initializeLanguage();
    this.updateSliderPosition();
  }

  componentWillUnmount() {
    this.unmounted = true;
    this.agentPluginFetchGeneration += 1;
    this.agentPluginRequest = null;
    this.agentPluginFetchInFlight = false;
    // 清除防抖定时器
    if (this.sliderDebounceTimer) {
      clearTimeout(this.sliderDebounceTimer);
    }
    if (this.agentUpdateTimer) {
      clearTimeout(this.agentUpdateTimer);
    }
  }

  componentDidUpdate(prevProps) {
    const newIsTeamView = this.checkIsTeamView();
    if (this.state.isTeamView !== newIsTeamView) {
      this.setState({ isTeamView: newIsTeamView });
    }

    // 更新视图切换器状态
    const { currentUser, enterprise } = this.props;
    const { isAdmin } = this.state;
    const eid = enterprise?.enterprise_id;
    const newIsAdmin = !!(currentUser?.is_enterprise_admin && eid);

    const pluginContextChanged = prevProps.currentUser !== currentUser ||
      this.getEnterpriseId(prevProps) !== this.getEnterpriseId() ||
      prevProps.pluginInitializationScope !== this.props.pluginInitializationScope;
    if (pluginContextChanged) {
      this.lastPluginListKey = null;
      this.lastAgentAccessKey = null;
      this.lastAgentPluginFetchKey = null;
      this.agentPluginFetchGeneration += 1;
      this.agentPluginRequest = null;
      this.agentPluginFetchInFlight = false;
      if (this.agentUpdateTimer) clearTimeout(this.agentUpdateTimer);
      this.agentUpdateTimer = null;
      this.setState({ agentPluginStatus: 'pending', showBill: false, balance: null, balanceStatus: '' });
      this.props.dispatch({
        type: 'agent/saveEntryGate',
        payload: { pluginStatus: 'pending', access: null, accessLoaded: false, accessCacheKey: '' }
      });
    }

    // 权限变化（包括撤销管理员）后，不保留上一个用户的入口状态。
    if (isAdmin !== newIsAdmin) {
      this.setState({ isAdmin: newIsAdmin });
    }

    // 更新 isTeamViewForSwitcher
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const newIsTeamViewForSwitcher = !!(teamName && regionName);
    if (this.state.isTeamViewForSwitcher !== newIsTeamViewForSwitcher) {
      this.setState({ isTeamViewForSwitcher: newIsTeamViewForSwitcher });
    }

    // 更新滑块位置
    this.updateSliderPosition();

    if (!pluginContextChanged && (
      prevProps.pluginsList !== this.props.pluginsList ||
      prevProps.pluginsLoaded !== this.props.pluginsLoaded ||
      prevProps.currentUser !== this.props.currentUser
    )) {
      this.syncPluginStatusFromProps();
    }

    if (prevProps.currentUser !== currentUser ||
        this.getAgentPluginFetchKey(prevProps) !== this.getAgentPluginFetchKey()) {
      this.fetchAgentPluginStatus({ force: pluginContextChanged && this.checkIsTeamView() });
    }

    const previousRequestId = prevProps.agentEntryRequest
      ? prevProps.agentEntryRequest.id
      : 0;
    const nextRequest = this.props.agentEntryRequest || {};
    if (nextRequest.id && nextRequest.id !== previousRequestId) {
      if (nextRequest.draft) {
        this.props.dispatch({
          type: 'agent/saveDraft',
          payload: nextRequest.draft
        });
      }
      this.props.dispatch({ type: 'agent/clearEntryRequest' });
      this.openAgentDrawer();
    }
  }

  /**
   * 检查是否在团队视图
   */
  checkIsTeamView = () => {
    const currentTeam = globalUtil.getCurrTeamName();
    const currentRegion = globalUtil.getCurrRegionName();
    return currentTeam !== '' && currentRegion !== '';
  };

  /**
   * 获取当前激活的视图索引
   */
  getActiveViewIndex = () => {
    const currentPath = window.location.hash || window.location.pathname;
    if (currentPath.includes('/team/')) return 0;
    if (currentPath.includes('/explore/')) return 1;
    if (currentPath.includes('/enterprise/')) return 2;
    return 0; // 默认工作空间
  };

  /**
   * 更新滑块位置（带防抖）
   */
  updateSliderPosition = () => {
    // 清除之前的定时器
    if (this.sliderDebounceTimer) {
      clearTimeout(this.sliderDebounceTimer);
    }

    this.sliderDebounceTimer = setTimeout(() => {
      const activeIndex = this.getActiveViewIndex();

      // 如果激活索引没变，不更新
      if (this.lastActiveIndex === activeIndex) {
        return;
      }

      const activeRef = this.switcherRefs[activeIndex];

      if (activeRef?.current) {
        const { offsetLeft, offsetWidth } = activeRef.current;
        this.lastActiveIndex = activeIndex;
        this.setState({
          sliderStyle: {
            left: offsetLeft,
            width: offsetWidth
          }
        });
      }
    }, 100);
  };

  /**
   * 获取当前团队和区域信息
   */
  getCurrentTeamAndRegion = () => {
    const { currentUser } = this.props;
    const regionName = globalUtil.getCurrRegionName() || currentUser?.teams?.[0]?.region?.[0]?.team_region_name;
    const teamName = globalUtil.getCurrTeamName() || currentUser?.teams?.[0]?.team_name;
    return { regionName, teamName };
  };

  getEnterpriseId = (props = this.props) => {
    const { currentUser, enterprise, eid } = props;
    return (
      eid ||
      enterprise?.enterprise_id ||
      currentUser?.enterprise_id ||
      globalUtil.getCurrEnterpriseId() ||
      ''
    );
  };

  getAgentPluginFetchKey = (props = this.props) => {
    const enterpriseId = this.getEnterpriseId(props);
    return JSON.stringify([
      enterpriseId || '',
      props.pluginInitializationScope || '',
      props.pluginInitializationVersion || 0
    ]);
  };

  getFallbackPluginRegionName = () => {
    const { currentUser } = this.props;
    return globalUtil.getCurrRegionName() || currentUser?.teams?.[0]?.region?.[0]?.team_region_name || '';
  };

  isInstalledPlugin = (plugin, baseId) => {
    // baseId is the plugin's logical base name (e.g. "rainbond-agent");
    // physical SKUs may carry an -ARM64 / -AMD64 suffix and we treat both
    // shapes as the same plugin for installed-status checks.
    if (!plugin) {
      return false;
    }
    if (!isPluginBaseId(plugin, baseId)) {
      return false;
    }
    if (Object.prototype.hasOwnProperty.call(plugin, 'installed')) {
      return plugin.installed === true;
    }
    return true;
  };

  syncPluginStatusFromList = (pluginsList, pluginsLoaded) => {
    if (!pluginsLoaded) {
      return;
    }

    const pluginList = Array.isArray(pluginsList) ? pluginsList : [];
    const pluginListKey = pluginList
      .map(item => `${item.name || ''}:${item.plugin_id || ''}:${item.enable_status || item.status || ''}:${item.installed}`)
      .join('|');
    if (this.lastPluginListKey === pluginListKey) {
      this.loadAgentAccessState();
      return;
    }
    this.lastPluginListKey = pluginListKey;

    cacheCopilotPluginNameFromList(pluginList);
    const hasAgentPlugin = pluginList.some(item => this.isInstalledPlugin(item, 'rainbond-agent'));
    const hasBillPlugin = shouldFetchUserBalanceForPlugins(pluginList);
    this.props.dispatch({
      type: 'agent/saveEntryGate',
      payload: {
        pluginStatus: hasAgentPlugin ? 'installed' : 'missing',
        ...(hasAgentPlugin
          ? {}
          : {
            access: null,
            accessLoaded: false,
            accessCacheKey: ''
          })
      }
    });
    const enterpriseId = this.getEnterpriseId();
    const regionName = globalUtil.getCurrRegionName();
    if (hasAgentPlugin && enterpriseId && regionName) {
      this.scheduleAgentUpdate(enterpriseId, [regionName]);
    }

    this.setState(
      {
        agentPluginStatus: hasAgentPlugin ? 'installed' : 'missing',
        showBill: hasBillPlugin
      },
      () => {
        this.loadAgentAccessState();
        if (hasBillPlugin) {
          this.fetchBalance();
        }
      }
    );
  };

  syncPluginStatusFromProps = () => {
    if (this.props.loadEnterprisePlugins) return;
    const { pluginsList, pluginsLoaded } = this.props;
    this.syncPluginStatusFromList(pluginsList, pluginsLoaded);
  };

  scheduleAgentUpdate = (enterpriseId, regionNames) => {
    if (this.agentUpdateTimer) {
      clearTimeout(this.agentUpdateTimer);
    }
    this.agentUpdateTimer = setTimeout(() => {
      this.agentUpdateTimer = null;
      this.props.dispatch({
        type: 'agent/fetchAgentUpdate',
        payload: {
          enterprise_id: enterpriseId,
          region_names: regionNames
        }
      });
    }, 1000);
  };

  fetchAgentPluginStatus = ({ force = false, callback } = {}) => {
    const { dispatch, loadEnterprisePlugins } = this.props;

    if (this.checkIsTeamView() && !force) {
      if (callback) {
        callback(this.state.agentPluginStatus);
      }
      return;
    }

    const enterpriseId = this.getEnterpriseId();
    const fetchKey = this.getAgentPluginFetchKey();

    if (!enterpriseId) {
      if (callback) {
        callback(this.state.agentPluginStatus);
      }
      return;
    }

    const previousRequest = this.agentPluginRequest;
    if (!force && previousRequest && previousRequest.key === fetchKey) {
      if (callback) previousRequest.callbacks.push(callback);
      return;
    }
    if (!force && this.lastAgentPluginFetchKey === fetchKey) {
      if (callback) {
        callback(this.state.agentPluginStatus);
      }
      return;
    }

    const generation = this.agentPluginFetchGeneration + 1;
    this.lastAgentPluginFetchKey = null;
    this.agentPluginFetchGeneration = generation;
    const request = {
      key: fetchKey,
      callbacks: previousRequest && previousRequest.key === fetchKey ? previousRequest.callbacks.slice() : []
    };
    if (callback) request.callbacks.push(callback);
    this.agentPluginRequest = request;
    this.agentPluginFetchInFlight = true;
    const isCurrent = () => !this.unmounted && generation === this.agentPluginFetchGeneration &&
      fetchKey === this.getAgentPluginFetchKey();
    const complete = status => {
      if (!isCurrent()) return;
      this.agentPluginFetchInFlight = false;
      this.agentPluginRequest = null;
      request.callbacks.forEach(consumer => {
        if (!isCurrent()) return;
        try {
          consumer(status);
        } catch (error) {
          // One consumer's UI failure must not strand the remaining callers.
        }
      });
    };

    const loadByRegions = (regionNames, canConfirmEmpty = true) => {
      if (!isCurrent()) return;
      const uniqueRegionNames = Array.from(new Set(regionNames.filter(Boolean)));
      if (!uniqueRegionNames.length) {
        if (canConfirmEmpty) {
          this.lastAgentPluginFetchKey = fetchKey;
          this.syncPluginStatusFromList([], true);
        }
        complete(canConfirmEmpty ? 'missing' : this.state.agentPluginStatus);
        return;
      }

      let pending = uniqueRegionNames.length;
      let successCount = 0;
      let pluginList = [];

      const finish = () => {
        if (!isCurrent()) return;
        pending -= 1;
        if (pending > 0) {
          return;
        }

        this.scheduleAgentUpdate(enterpriseId, uniqueRegionNames);
        const allSucceeded = canConfirmEmpty && successCount === uniqueRegionNames.length;
        const hasAgentPlugin = pluginList.some(item => this.isInstalledPlugin(item, 'rainbond-agent'));
        if (allSucceeded || hasAgentPlugin) {
          if (allSucceeded) this.lastAgentPluginFetchKey = fetchKey;
          cacheCopilotPluginNameFromList(pluginList);
          this.syncPluginStatusFromList(pluginList, true);
          const nextStatus = hasAgentPlugin ? 'installed' : 'missing';
          complete(nextStatus);
          return;
        }

        complete(this.state.agentPluginStatus);
      };

      uniqueRegionNames.forEach(regionName => {
        let settled = false;
        const receive = res => {
          if (settled || !isCurrent()) return;
          settled = true;
          if (isSuccessfulPluginResponse(res)) {
            successCount += 1;
            pluginList = pluginList.concat(res.list);
          }
          finish();
        };
        const fail = () => {
          if (settled || !isCurrent()) return;
          settled = true;
          finish();
        };
        if (loadEnterprisePlugins) {
          loadEnterprisePlugins(regionName, { enterpriseId, force }).then(receive, fail);
          return;
        }
        const result = dispatch({
          type: 'global/getPluginList',
          payload: {
            enterprise_id: enterpriseId,
            region_name: regionName
          },
          shouldApply: isCurrent,
          callback: receive,
          handleError: fail
        });
        if (result && typeof result.then === 'function') result.then(fail, fail);
      });
    };

    let regionsSettled = false;
    const receiveRegions = res => {
      if (regionsSettled || !isCurrent()) return;
      regionsSettled = true;
      const valid = isSuccessfulPluginResponse(res);
      if (valid && res.list.length === 0) {
        loadByRegions([], true);
        return;
      }
      const regionNames = (valid ? res.list : [])
        .map(item => item && item.region_name)
        .filter(name => typeof name === 'string' && name.trim());
      const completeDiscovery = valid && regionNames.length === res.list.length;
      const fallbackRegionName = this.getFallbackPluginRegionName();
      loadByRegions(regionNames.length ? regionNames : [fallbackRegionName], Boolean(completeDiscovery));
    };
    const failRegions = () => {
      if (regionsSettled || !isCurrent()) return;
      regionsSettled = true;
      loadByRegions([this.getFallbackPluginRegionName()], false);
    };
    const result = dispatch({
      type: 'region/fetchEnterpriseClusters',
      payload: {
        enterprise_id: enterpriseId,
        check_status: 'no'
      },
      shouldApply: isCurrent,
      callback: receiveRegions,
      handleError: failRegions
    });
    if (result && typeof result.then === 'function') result.then(failRegions, failRegions);
  };

  loadAgentAccessState = () => {
    const { currentUser, dispatch } = this.props;
    const { agentPluginStatus } = this.state;
    if (agentPluginStatus !== 'installed' || !currentUser) {
      return;
    }

    const accessKey = `${currentUser.user_id || ''}:${currentUser.enterprise_id || ''}:${agentPluginStatus}`;
    if (this.lastAgentAccessKey === accessKey) {
      return;
    }
    this.lastAgentAccessKey = accessKey;

    dispatch({ type: 'agent/checkAccess' });
  };

  /**
   * 初始化语言设置
   */
  initializeLanguage = () => {
    if (!cookie.get('language')) {
      const browserLang = navigator.systemLanguage || navigator.language;
      const isZh = browserLang.toLowerCase().includes('zh') || !browserLang.toLowerCase().includes('en');
      const language = isZh ? 'zh-CN' : 'en-US';
      cookie.set('language', language);
      setLocale(language);
      this.setState({ language: isZh });
    }
  };

  /**
   * 获取账户余额
   */
  fetchBalance = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/getUserBalance',
      payload: {},
      callback: (res) => {
        this.setState({
          balance: res?.response_data?.balance / 1000000,
          balanceStatus: res?.response_data?.status
        });
      }
    });
  };

  /**
   * 获取用户默认导航路径
   */
  getLoginRole = (currUser) => {
    const { teams } = currUser || {};
    if (teams && teams.length > 0) {
      const { team_name, region } = teams[0];
      const { team_region_name } = region?.[0] || {};
      if (team_name && team_region_name) {
        return `/team/${globalUtil.getCurrTeamName() || team_name}/region/${globalUtil.getCurrRegionName() || team_region_name}/index`;
      }
    }
    if (currUser?.is_enterprise_admin) {
      return `/enterprise/${currUser?.enterprise_id}/index`;
    }
    return '/';
  };

  /**
   * Logo 点击跳转
   */
  onLogoClick = () => {
    const { dispatch, currentUser } = this.props;
    const link = this.getLoginRole(currentUser);
    dispatch(routerRedux.replace(link));
  };

  /**
   * 菜单点击处理
   */
  handleMenuClick = ({ key }) => {
    const { dispatch, rainbondInfo } = this.props;
    const { language } = this.state;

    switch (key) {
      case 'userCenter':
        dispatch(routerRedux.push('/account/center/personal'));
        break;
      case 'bill':
        this.handleBalanceBill();
        break;
      case 'helpDocs':
        this.handleHelpDocs();
        break;
      case 'customerService':
        this.handleCustomerService();
        break;
      case 'language':
        this.handleMenuCN(language ? 'en-US' : 'zh-CN');
        break;
      case 'logout':
        window.sessionStorage.removeItem('Pipeline');
        dispatch({ type: 'user/logout' });
        break;
      default:
        break;
    }
  };

  /**
   * 门户导航处理
   */
  handlePortalNavigation = (key) => {
    const { rainbondInfo } = this.props;
    const portalSite = rainbondInfo?.portal_site;
    const token = cookie.get('token');

    if (portalSite && token) {
      const url = buildPortalSsoUrl(portalSite, token, key);
      window.location.href = url;
    }
  };

  /**
   * 语言切换
   */
  handleMenuCN = (val) => {
    cookie.set('language', val);
    setLocale(val, true);
    this.setState({ language: val === 'zh-CN' });
  };

  /**
   * 显示修改密码弹窗
   */
  showChangePass = () => {
    this.setState({ showChangePassword: true });
  };

  /**
   * 取消修改密码
   */
  cancelChangePass = () => {
    this.setState({ showChangePassword: false });
  };

  /**
   * 修改密码
   */
  handleChangePass = (vals) => {
    this.props.dispatch({
      type: 'user/changePass',
      payload: vals,
      callback: () => {
        notification.success({
          message: formatMessage({ id: 'GlobalHeader.success' })
        });
      }
    });
  };

  /**
   * 跳转到账单页面
   */
  handleBalanceBill = () => {
    const { dispatch, rainbondInfo } = this.props;
    const { regionName, teamName } = this.getCurrentTeamAndRegion();
    const portalSite = rainbondInfo?.portal_site;

    if (portalSite) {
      this.handlePortalNavigation('account-center');
    } else {
      dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/plugins/rainbond-bill`));
    }
  };

  /**
   * 打开帮助文档
   */
  handleHelpDocs = () => {
    const { rainbondInfo } = this.props;
    const { language } = this.state;
    const docsUrl = (rainbondInfo?.document?.enable &&
      `${rainbondInfo?.document?.value?.platform_url}${language ? 'docs/tutorial/via-rainbond-deploy-sourceandmiddleware' : 'en/docs/tutorial/via-rainbond-deploy-sourceandmiddleware'}`) ||
      (language ? 'https://www.rainbond.com/docs/' : 'https://www.rainbond.com/en/docs/');
    window.open(docsUrl, '_blank');
  };

  /**
   * 显示客服信息
   */
  handleCustomerService = () => {
    const { rainbondInfo } = this.props;
    const customerServiceQrcode = rainbondInfo?.customer_service_qrcode?.value || '';

    notification.info({
      message: formatMessage({ id: 'CustomerFloat.wechat', defaultMessage: '联系客服' }),
      description: (
        <div style={{ textAlign: 'center' }}>
          {customerServiceQrcode ? (
            <img
              style={{ width: '120px', height: '120px' }}
              src={customerServiceQrcode}
              alt="客服"
            />
          ) : (
            <div style={{
              width: '120px',
              height: '120px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#f5f5f5',
              borderRadius: '4px'
            }}>
              <Icon type="qrcode" style={{ fontSize: 36, color: '#ccc' }} />
            </div>
          )}
          <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#666' }}>
            {formatMessage({ id: 'CustomerFloat.wechat_desc', defaultMessage: '扫码联系客服' })}
          </p>
        </div>
      ),
      duration: 0
    });
  };

  /**
   * 切换产品抽屉
   */
  toggleProductDrawer = () => {
    this.setState({ showProductDrawer: !this.state.showProductDrawer });
  };

  /**
   * 关闭产品抽屉
   */
  closeProductDrawer = () => {
    this.setState({ showProductDrawer: false });
  };

  getEnterpriseExtensionPath = () => {
    const { currentUser, enterprise, eid } = this.props;
    const enterpriseId =
      currentUser?.enterprise_id ||
      enterprise?.enterprise_id ||
      globalUtil.getCurrEnterpriseId() ||
      eid;

    return enterpriseId ? `/enterprise/${enterpriseId}/extension` : '';
  };

  getAgentPluginPath = () => {
    const { currentUser, enterprise, eid } = this.props;
    const enterpriseId =
      currentUser?.enterprise_id ||
      enterprise?.enterprise_id ||
      globalUtil.getCurrEnterpriseId() ||
      eid;
    const regionName = this.getFallbackPluginRegionName() || 'rainbond';

    return enterpriseId ? `/enterprise/${enterpriseId}/plugins/${regionName}/rainbond-agent` : '';
  };

  handleMissingAgentApiKey = () => {
    const { dispatch, currentUser } = this.props;
    const agentPluginPath = this.getAgentPluginPath();

    if (!currentUser?.is_enterprise_admin) {
      Modal.warning({
        title: formatMessage({
          id: 'GlobalHeader.agent.config.missing.title',
          defaultMessage: 'AI助手配置未完成'
        }),
        content: formatMessage({
          id: 'GlobalHeader.agent.config.missing.contact_admin',
          defaultMessage: '当前企业已安装 AI 助手插件，但尚未配置接口密钥，请联系企业管理员完成配置。'
        }),
        okText: formatMessage({
          id: 'GlobalHeader.agent.access.ok',
          defaultMessage: '知道了'
        })
      });
      return;
    }

    Modal.confirm({
      title: formatMessage({
        id: 'GlobalHeader.agent.config.missing.title',
        defaultMessage: 'AI助手配置未完成'
      }),
      content: formatMessage({
        id: 'GlobalHeader.agent.config.missing.content',
        defaultMessage: '当前企业已安装 AI 助手插件，但尚未配置接口密钥。请先完成 AI 助手配置后再使用。'
      }),
      okText: formatMessage({
        id: 'GlobalHeader.agent.config.missing.ok',
        defaultMessage: '去配置'
      }),
      cancelText: formatMessage({
        id: 'GlobalHeader.agent.install.cancel',
        defaultMessage: '取消'
      }),
      onOk: () => {
        if (agentPluginPath) {
          dispatch(routerRedux.push(agentPluginPath));
        }
      }
    });
  };

  showOpenSourceUpgradeModal = () => {
    Modal.confirm({
      title: formatMessage({
        id: 'GlobalHeader.agent.access.title',
        defaultMessage: 'AI 助手暂未对当前账号开放'
      }),
      content: formatMessage({
        id: 'GlobalHeader.agent.access.open_source_upgrade',
        defaultMessage: 'AI 助手是 Rainbond 的可选增强插件。当前社区版默认开放首位企业管理员体验；如需团队成员共同使用，可开通企业版插件权限。Rainbond 核心能力仍保持开源可用。'
      }),
      okText: formatMessage({
        id: 'GlobalHeader.agent.access.enterprise',
        defaultMessage: '了解企业版'
      }),
      cancelText: formatMessage({
        id: 'GlobalHeader.agent.access.cancel',
        defaultMessage: '我知道了'
      }),
      onOk: () => {
        window.open(AGENT_ENTERPRISE_EDITION_URL, '_blank', 'noopener,noreferrer');
      }
    });
  };

  fetchAgentConfig = ({ onConfigured, onMissing, onError }) => {
    const { dispatch, currentUser } = this.props;
    dispatch({
      type: 'global/fetchAgentLlmConfig',
      payload: { eid: currentUser?.enterprise_id || globalUtil.getCurrEnterpriseId() },
      callback: res => {
        const config = (res && res.bean) || {};
        if (!config.openai_api_key_set) {
          dispatch({
            type: 'agent/saveEntryGate',
            payload: { configStatus: 'missing' }
          });
          if (onMissing) {
            onMissing(config);
          }
          return;
        }
        dispatch({
          type: 'agent/saveEntryGate',
          payload: { configStatus: 'configured' }
        });
        if (onConfigured) {
          onConfigured(config);
        }
      },
      handleError: () => {
        dispatch({
          type: 'agent/saveEntryGate',
          payload: { configStatus: 'error' }
        });
        if (onError) {
          onError();
        }
      }
    });
  };

  continueAgentOpenForAdmin = (skipPluginRefresh = false) => {
    const { dispatch, currentUser } = this.props;
    const { agentPluginStatus } = this.state;

    if (!skipPluginRefresh && agentPluginStatus !== 'installed') {
      this.fetchAgentPluginStatus({
        force: true,
        callback: status => {
          this.setState(
            {
              agentPluginStatus: status || this.state.agentPluginStatus
            },
            () => this.continueAgentOpenForAdmin(true)
          );
        }
      });
      return;
    }

    const action = resolveAgentLauncherAction({
      pluginStatus: agentPluginStatus,
      isEnterpriseAdmin: !!currentUser?.is_enterprise_admin
    });

    if (action === 'install') {
      this.setState({ checkingAgentAccess: false });
      const extensionPath = this.getEnterpriseExtensionPath();
      Modal.confirm({
        title: formatMessage({
          id: 'GlobalHeader.agent.install.title',
          defaultMessage: 'AI助手插件未安装'
        }),
        content: formatMessage({
          id: 'GlobalHeader.agent.install.content',
          defaultMessage: '当前企业还没有安装 rainbond-agent 插件，是否前往扩展中心安装？'
        }),
        okText: formatMessage({
          id: 'GlobalHeader.agent.install.ok',
          defaultMessage: '去安装'
        }),
        cancelText: formatMessage({
          id: 'GlobalHeader.agent.install.cancel',
          defaultMessage: '取消'
        }),
        onOk: () => {
          if (extensionPath) {
            dispatch(routerRedux.push(extensionPath));
          }
        }
      });
      return;
    }

    if (action === 'contact_admin') {
      this.setState({ checkingAgentAccess: false });
      notification.warning({
        message: formatMessage({
          id: 'GlobalHeader.agent.contact_admin',
          defaultMessage: '当前企业未安装 AI 助手插件，请联系企业管理员安装。'
        })
      });
      return;
    }

    if (action === 'error' || action === 'pending') {
      this.setState({ checkingAgentAccess: false });
      notification.warning({
        message: formatMessage({
          id: action === 'error'
            ? 'GlobalHeader.agent.load_error'
            : 'GlobalHeader.agent.loading',
          defaultMessage:
            action === 'error'
              ? 'AI 助手插件状态获取失败，请稍后重试。'
              : '正在检查 AI 助手插件状态，请稍后重试。'
        })
      });
      return;
    }

    this.fetchAgentConfig({
      onConfigured: () => {
        dispatch({
          type: 'agent/show'
        });
        this.setState({ checkingAgentAccess: false });
      },
      onMissing: () => {
        this.setState({ checkingAgentAccess: false });
        this.handleMissingAgentApiKey();
      },
      onError: () => {
        this.setState({ checkingAgentAccess: false });
        notification.warning({
          message: formatMessage({
            id: 'GlobalHeader.agent.config.load_error',
            defaultMessage: 'AI 助手配置获取失败，请稍后重试。'
          })
        });
      }
    });
  };

  continueAgentOpenForEnterpriseUser = () => {
    const { dispatch } = this.props;
    this.fetchAgentConfig({
      onConfigured: () => {
        dispatch({
          type: 'agent/show'
        });
        this.setState({ checkingAgentAccess: false });
      },
      onMissing: () => {
        this.setState({ checkingAgentAccess: false });
        this.handleMissingAgentApiKey();
      },
      onError: () => {
        this.setState({ checkingAgentAccess: false });
        notification.warning({
          message: formatMessage({
            id: 'GlobalHeader.agent.config.load_error',
            defaultMessage: 'AI 助手配置获取失败，请稍后重试。'
          })
        });
      }
    });
  };

  openAgentDrawer = () => {
    const { dispatch, currentUser } = this.props;
    const { checkingAgentAccess } = this.state;
    if (checkingAgentAccess) {
      return;
    }

    this.setState({ checkingAgentAccess: true });
    dispatch({
      type: 'agent/checkAccess',
      callback: (response, error) => {
        if (error) {
          notification.warning({
            message: formatMessage({
              id: 'GlobalHeader.agent.access.load_error',
              defaultMessage: 'AI 助手权限检查失败，请稍后重试。'
            })
          });
          this.setState({ checkingAgentAccess: false });
          return;
        }

        const access = response && response.bean;

        const policy = resolveAgentPlatformPolicy({
          isEnterpriseAdmin: !!currentUser?.is_enterprise_admin,
          access
        });

        if (policy === 'open_source_upgrade') {
          this.setState({ checkingAgentAccess: false });
          this.showOpenSourceUpgradeModal();
          return;
        }

        if (policy === 'config_only') {
          this.continueAgentOpenForEnterpriseUser();
          return;
        }

        this.continueAgentOpenForAdmin();
      }
    });
  };

  handleShellLogoClick = () => {
    const { dispatch, currentUser } = this.props;
    const teamName = globalUtil.getCurrTeamName() || currentUser?.teams?.[0]?.team_name;
    const regionName =
      globalUtil.getCurrRegionName() ||
      currentUser?.teams?.[0]?.region?.[0]?.team_region_name;
    if (teamName && regionName) {
      dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/index`));
      return;
    }
    this.onLogoClick();
  };

  requestAgentOpen = () => {
    this.props.dispatch({
      type: 'agent/requestOpen',
      payload: { source: 'global_header' }
    });
  };

  renderCommandTrigger = () => {
    const isMac = /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || '');
    return (
      <button
        type="button"
        className={styles.commandTrigger}
        onClick={() => this.props.dispatch({ type: 'global/setCommandPaletteOpen', payload: true })}
        title={formatMessage({
          id: 'header.command.placeholder',
          defaultMessage: '搜索团队、应用或快速跳转页面...'
        })}
      >
        <ModernIcon name="search" className={styles.commandTriggerIcon} />
        <span className={styles.commandTriggerText}>
          {formatMessage({
            id: 'header.command.trigger',
            defaultMessage: '搜索或跳转...'
          })}
        </span>
        <kbd className={styles.commandTriggerKbd}>
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
    );
  };

  /**
   * 切换到工作空间
   */
  handleSwitchToWorkspace = () => {
    const { dispatch, currentUser } = this.props;
    const teamName = globalUtil.getCurrTeamName() || currentUser?.teams?.[0]?.team_name;
    const regionName = globalUtil.getCurrRegionName() || currentUser?.teams?.[0]?.region?.[0]?.team_region_name;


    if (teamName && regionName) {
      const path = `/team/${teamName}/region/${regionName}/index`;
      dispatch(routerRedux.push(path));
    } else {
      console.error('无法切换到工作空间: 缺少 teamName 或 regionName');
    }
  };

  /**
   * 切换到平台管理
   */
  handleSwitchToPlatform = () => {
    const { dispatch, currentUser } = this.props;
    const eid = currentUser?.enterprise_id;


    if (eid) {
      const path = `/enterprise/${eid}/index`;
      dispatch(routerRedux.push(path));
    } else {
      console.error('无法切换到平台管理: 缺少 enterprise_id');
    }
  };

  /**
   * 切换到探索视图
   */
  handleSwitchToExplore = () => {
    const { dispatch, currentUser } = this.props;
    const eid = currentUser?.enterprise_id;
    const teamName = globalUtil.getCurrTeamName();

    if (eid) {
      let path = `/explore/${eid}/index`;
      // 如果在工作空间视图下，携带 teamName 参数
      if (teamName) {
        path = `${path}?teamName=${teamName}`;
      }
      dispatch(routerRedux.push(path));
    }
  };

  /**
   * 渲染视图切换器
   */
  renderViewSwitcher = () => {
    const { sliderStyle, showBill } = this.state;
    const { currentUser } = this.props;
    // 直接基于 URL 判断当前视图（支持 hash 路由）
    const currentPath = window.location.hash || window.location.pathname;
    const isExplore = currentPath.includes('/explore/');
    const isTeam = currentPath.includes('/team/');
    const isPlatform = currentPath.includes('/enterprise/');

    return (
      <div className={styles.viewSwitcher}>
        <div className={styles.switcherInner}>
          <div
            ref={this.switcherRefs[0]}
            className={`${styles.switcherItem} ${isTeam ? styles.active : ''}`}
            onClick={this.handleSwitchToWorkspace}
          >
            <ModernIcon
              name="apps"
              className={styles.switcherIcon}
            />
            <span className={styles.switcherText}>
              {formatMessage({ id: 'menu.switcher.workspace', defaultMessage: '工作空间' })}
            </span>
          </div>
          <div
            ref={this.switcherRefs[1]}
            className={`${styles.switcherItem} ${isExplore ? styles.active : ''}`}
            onClick={this.handleSwitchToExplore}
          >
            <ModernIcon
              name="market"
              className={styles.switcherIcon}
            />
            <span className={styles.switcherText}>
              {formatMessage({ id: 'menu.switcher.appmarket', defaultMessage: '应用市场' })}
            </span>
          </div>
          {currentUser.is_enterprise_admin && (
            <div
              ref={this.switcherRefs[2]}
              className={`${styles.switcherItem} ${isPlatform ? styles.active : ''}`}
              onClick={this.handleSwitchToPlatform}
            >
              <ModernIcon
                name="settings"
                className={styles.switcherIcon}
              />
              <span className={styles.switcherText}>
                {formatMessage({ id: 'menu.switcher.platform', defaultMessage: '平台管理' })}
              </span>
            </div>)
          }
          <div
            className={styles.switcherSlider}
            style={{
              left: sliderStyle.left,
              width: sliderStyle.width
            }}
          />
        </div>
      </div>
    );
  };

  /**
   * 渲染用户菜单
   */
  renderUserMenu = () => {
    const { rainbondInfo, currentUser } = this.props;
    const { language, showBill } = this.state;
    const platformUrl = rainbondUtil.documentPlatform_url(rainbondInfo);

    return (
      <div className={styles.userDropdown}>
        {/* 用户信息头部 */}
        <div className={styles.userHeader}>
          <Avatar
            size={40}
            className={styles.userAvatar}
            src={currentUser?.logo || userIcon}
          >
            {currentUser?.nick_name?.charAt(0) || currentUser?.user_name?.charAt(0)}
          </Avatar>
          <div className={styles.userInfo}>
            <div className={styles.userName}>{currentUser?.nick_name || currentUser?.user_name}</div>
            <div className={styles.userEmail}>{currentUser?.email || ''}</div>
          </div>
        </div>

        {/* 菜单项 */}
        <div className={styles.menuList}>
          <div className={styles.menuItem} onClick={() => this.handleMenuClick({ key: 'userCenter' })}>
            <ModernIcon name="user" className={styles.menuIcon} />
            <span className={styles.menuText}>
              <FormattedMessage id="GlobalHeader.core" />
            </span>
          </div>

          {showBill && (
            <div className={styles.menuItem} onClick={() => this.handleMenuClick({ key: 'bill' })}>
              <ModernIcon name="wallet" className={styles.menuIcon} />
              <span className={styles.menuText}>
                <FormattedMessage id="GlobalHeader.account" />
              </span>
            </div>
          )}

          {platformUrl && (
            <div className={styles.menuItem} onClick={() => this.handleMenuClick({ key: 'helpDocs' })}>
              <ModernIcon name="help" className={styles.menuIcon} />
              <span className={styles.menuText}>
                <FormattedMessage id="GlobalHeader.help" />
              </span>
            </div>
          )}

          {showBill && (
            <div className={styles.menuItem} onClick={() => this.handleMenuClick({ key: 'customerService' })}>
              <ModernIcon name="help" className={styles.menuIcon} />
              <span className={styles.menuText}>
                <FormattedMessage id="CustomerFloat.wechat" defaultMessage="联系客服" />
              </span>
            </div>
          )}

          <div className={styles.menuItemLanguage} onClick={() => this.handleMenuClick({ key: 'language' })}>
            <ModernIcon name="globe" className={styles.menuIcon} />
            <span className={styles.menuText}>
              <FormattedMessage id="GlobalHeader.language" defaultMessage="语言" />
            </span>
            <span className={styles.languageValue}>{language ? '中文' : 'English'}</span>
            <ModernIcon name="chevron" size={12} style={{ transform: 'rotate(-90deg)' }} className={styles.menuArrow} />
          </div>
        </div>

        {/* 退出登录 - 独立区域 */}
        {!rainbondUtil.logoutEnable(rainbondInfo) && (
          <div className={styles.menuFooter}>
            <div className={styles.menuItemLogout} onClick={() => this.handleMenuClick({ key: 'logout' })}>
              <ModernIcon name="logout" className={styles.menuIcon} />
              <span className={styles.menuText}>
                <FormattedMessage id="GlobalHeader.exit" />
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  render() {
    const {
      currentUser,
      customHeader,
      rainbondInfo,
      collapsed,
      logo,
      enterprise,
      agentVisible,
      agentUpdate,
      variant = 'floating',
      showBreadcrumb = false,
      hideLogo = false
    } = this.props;
    const {
      language,
      isTeamView,
      showBill,
      balance,
      balanceStatus,
      showChangePassword,
      showProductDrawer
    } = this.state;
    const { agentEntryGate } = this.props;
    const agentAccess = agentEntryGate && agentEntryGate.access;

    // 获取 Logo
    const fetchLogo = logo || rainbondUtil.fetchLogo(rainbondInfo, enterprise) || defaultLogo;

    if (!currentUser) {
      return null;
    }

    const portalSite = rainbondInfo?.portal_site;
    const hasCustomHeader = Boolean(customHeader);
    const showFullLogo = !hasCustomHeader;
    const showAppMarket = rainbondUtil.isShowAppMarket(rainbondInfo);
    const showAgentLauncher =
      isRainbondInfoAgentEnabled(rainbondInfo) &&
      !agentVisible &&
      !isAgentRouteHidden();
    const showAgentEnterpriseBadge = !!(
      agentAccess &&
      (
        agentAccess.has_enterprise_base === false ||
        agentAccess.is_open_source ||
        agentAccess.edition === 'open_source'
      )
    );
    // AI 助手有可升级版本时显示红点；与"企"角标互斥（开源受限态下不提示更新）。
    const showAgentUpdateDot = !!(
      agentUpdate &&
      agentUpdate.upgradeable &&
      !showAgentEnterpriseBadge
    );

    const modals = (
      <>
        {showChangePassword && (
          <ChangePassword
            onOk={this.handleChangePass}
            onCancel={this.cancelChangePass}
          />
        )}

        <ProductServiceDrawer
          visible={showProductDrawer}
          onClose={this.closeProductDrawer}
        />


      </>
    );

    // Railway 风格 48px 无底线极简一体顶栏：左上角单枚固定 Logo（仅拓扑图旁展示面包屑），右上角轻盈 AI 助手
    if (variant !== 'classic') {
      const hasBreadcrumbContent = Boolean(showBreadcrumb && customHeader);
      const logoButton = (
        <button
          type="button"
          className={styles.shellLogoBtn}
          onClick={this.handleShellLogoClick}
          aria-label={formatMessage({ id: 'menu.sidebar.backToTeam', defaultMessage: '返回团队' })}
        >
          <img src={fetchLogo} alt="logo" />
        </button>
      );

      return (
        <>
          <header className={styles.railwayHeader}>
            <div className={styles.railwayLeft}>
              {!hideLogo && (
                <div className={styles.shellLogoSlot}>
                  {showBreadcrumb ? (
                    <Tooltip
                      title={formatMessage({ id: 'menu.sidebar.backToTeam', defaultMessage: '返回团队' })}
                      placement="bottomLeft"
                    >
                      {logoButton}
                    </Tooltip>
                  ) : (
                    logoButton
                  )}
                </div>
              )}

              {hasBreadcrumbContent && (
                <div className={styles.railwayBreadcrumb}>
                  {customHeader()}
                </div>
              )}
            </div>

            <div className={styles.railwayRight}>
              {this.renderCommandTrigger()}

              {showBill && balance != null && (
                <div
                  onClick={this.handleBalanceBill}
                  className={styles.railwayBalance}
                  style={{ color: balanceStatus !== 'NORMAL' ? '#e5484d' : undefined }}
                >
                  <span>{formatMessage({ id: 'GlobalHeader.balance' })}</span>
                  <strong>¥{balance.toFixed(2)}</strong>
                </div>
              )}

              {showAgentLauncher && (
                <button
                  type="button"
                  className={`${styles.railwayAgentBtn} ${showAgentEnterpriseBadge ? styles.railwayAgentBtnRestricted : ''}`}
                  onClick={this.requestAgentOpen}
                >
                  {showAgentEnterpriseBadge && (
                    <span className={styles.agentEntryBadge}>企</span>
                  )}
                  {showAgentUpdateDot && (
                    <span
                      className={styles.agentEntryUpdateDot}
                      title={formatMessage({
                        id: 'GlobalHeader.agent.update.dot',
                        defaultMessage: 'AI 助手有新版本可更新'
                      })}
                    />
                  )}
                  <span className={styles.railwayAgentIcon}>
                    <ModernIcon name="agent" />
                  </span>
                  <span className={styles.railwayAgentText}>AI 助手</span>
                </button>
              )}
            </div>
          </header>
          {modals}
        </>
      );
    }

    // 经典顶栏模式（组件详情页保持原样不变）
    return (
      <ScrollerX sm={900}>
        <Header className={styles.header}>
          <div className={styles.left}>
            {showBill && portalSite && (
              <div
                className={styles.productIcon}
                onClick={this.toggleProductDrawer}
              >
                <ModernIcon name="apps" />
              </div>
            )}
            <div
              className={`${styles.logoWrapper} ${hasCustomHeader ? styles.logoCompact : ''} ${!isTeamView ? styles.logoEnterprise : ''}`}
              onClick={this.onLogoClick}
            >
              <img src={fetchLogo} alt="logo" />
              {showFullLogo && (
                <span className={styles.enterpriseName}>
                  {(rainbondInfo?.title?.enable && rainbondInfo?.title?.value) || 'Rainbond'}
                </span>
              )}
            </div>
            {customHeader && customHeader()}
          </div>

          <div className={styles.right}>
            {showAppMarket && showBill && (
              <a
                className={styles.platform}
                style={{ color: '#333', fontSize: '14px', fontWeight: '600' }}
                href="https://hub.grapps.cn/marketplace"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ModernIcon name="market" style={{ marginRight: 6 }} />
                <FormattedMessage id="GlobalHeader.market" />
              </a>
            )}

            <div className={styles.iconContainer}>
              {this.renderCommandTrigger()}

              {showBill && balance != null && (
                <div
                  onClick={this.handleBalanceBill}
                  className={styles.balance}
                  style={{ color: balanceStatus !== 'NORMAL' ? '#f50' : '#333' }}
                >
                  <div className={styles.balanceTitle}>
                    {formatMessage({ id: 'GlobalHeader.balance' })}
                  </div>
                  <div className={styles.balanceNum}>¥{balance.toFixed(2)}</div>
                </div>
              )}

              {showAgentLauncher && (
                <button
                  type="button"
                  className={`${styles.agentEntry} ${showAgentEnterpriseBadge ? styles.agentEntryRestricted : ''}`}
                  onClick={this.requestAgentOpen}
                >
                  {showAgentEnterpriseBadge && (
                    <span className={styles.agentEntryBadge}>企</span>
                  )}
                  {showAgentUpdateDot && (
                    <span
                      className={styles.agentEntryUpdateDot}
                      title={formatMessage({
                        id: 'GlobalHeader.agent.update.dot',
                        defaultMessage: 'AI 助手有新版本可更新'
                      })}
                    />
                  )}
                  <span className={styles.agentEntryIcon}>
                    <ModernIcon name="agent" />
                  </span>
                  <span className={styles.agentEntryText}>AI助手</span>
                </button>
              )}

              {currentUser ? (
                <Dropdown overlay={this.renderUserMenu()} placement="bottomRight">
                  <span className={`${styles.action} ${styles.account}`}>
                    <Avatar
                      size="default"
                      className={styles.avatar}
                      src={currentUser?.logo || userIcon}
                    />
                  </span>
                </Dropdown>
              ) : (
                <Spin size="small" style={{ marginLeft: 8 }} />
              )}
            </div>
          </div>

          {modals}
        </Header>
      </ScrollerX>
    );
  }
}

export default connect(({ user, global, agent, teamControl }) => ({
  rainbondInfo: global.rainbondInfo,
  currentUser: user.currentUser,
  enterprise: global.enterprise,
  collapsed: global.collapsed,
  agentVisible: !!(agent && agent.visible),
  agentUpdate: (agent && agent.agentUpdate) || null,
  agentEntryGate: (agent && agent.entryGate) || null,
  agentEntryRequest: (agent && agent.entryRequest) || null,
  pluginsList: teamControl.pluginsList,
  pluginsLoaded: teamControl.pluginsLoaded
}))(GlobalHeader);
