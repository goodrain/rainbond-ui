import { showComponentUpgradeFeedback } from '../../../utils/componentUpgradeFeedback';
/* eslint-disable consistent-return */
/* eslint-disable react/no-array-index-key */
/* eslint-disable react/no-unused-state */
/* eslint-disable react/sort-comp */
/* eslint-disable camelcase */
/* eslint-disable react/jsx-indent */
/* eslint-disable no-nested-ternary */
/* eslint-disable react/no-multi-comp */
import {
  Alert,
  Badge,
  Button,
  Divider,
  Form,
  Icon,
  Input,
  Modal,
  notification,
  Radio,
  Select,
  Tooltip,
  Tag,
  Menu,
  Dropdown,
  Spin,
  Skeleton
} from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import PropTypes from 'prop-types';
import React, { Fragment, PureComponent } from 'react';
import { TransitionGroup, CSSTransition } from 'react-transition-group';
import ConfirmModal from '../../ConfirmModal';
import AgentAbnormalGuideModal from '../../AgentAbnormalGuideModal';
import styless from '../../CreateTeam/index.less';
import MarketAppDetailShow from '../../MarketAppDetailShow';
import VisitBtn from '../../VisitBtn';
import PageHeader from '../../ComponentPageHeader'
import { getComponentBuildPreflight, rollback } from '../../../services/app';
import appUtil from '../../../utils/app';
import appStatusUtil from '../../../utils/appStatus-util';
import globalUtil from '../../../utils/global';
import roleUtil from '../../../utils/newRole';
import userUtil from '../../../utils/user';
import ConnectionInformation from '../../../pages/Component/connectionInformation';
import EnvironmentConfiguration from '../../../pages/Component/environmentConfiguration';
import Expansion from '../../../pages/Component/expansion';
import { canShowExpansionTab } from '../../../pages/Component/expansionHelpers';
import styles from './components.less';
import Log from '../../../pages/Component/log';
import Members from '../../../pages/Component/members';
import Mnt from '../../../pages/Component/mnt';
import Monitor from '../../../pages/Component/monitor';
import Overview from '../../../pages/Component/overview';
import LogShow from '../../../pages/Component/component/LogShow';
import {
  isEligibleManualBuildService,
  parseBuildPreflightResult,
  parseDeploySubmissionResult
} from '../../../pages/Component/component/LogShow/buildFeedbackHelpers';
import advancedSettings from '../../../pages/Component/advancedSettings';
import port from '../../../pages/Component/port';
import relation from '../../../pages/Component/relation'
import ComponentPlugin from '../../../pages/Component/componentPlugin'
import ThirdPartyServices from '../../../pages/Component/ThirdPartyServices';
import PluginUtile from '../../../utils/pulginUtils'
import { ResumeContext } from "../../../pages/Component/funContext";
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { resolveDeployErrorNotification } from '@/pages/Component/deployError';
import DatabaseOverview from '../../../pages/Component/databaseOverview';
import DatabaseExpansion from '../../../pages/Component/databaseExpansion';
import DatabaseBackup from '../../../pages/Component/databaseBackup';
import { getComponentPluginTabName, getVisibleComponentPlugins } from '../../../pages/Component/componentPluginHelpers';
import {
  shouldShowGenericVisitAction,
  shouldShowWebTerminalAction
} from '../../../pages/Component/visitActionHelpers';
import { buildAppOverviewFallbackRoute } from './navigationHelpers';
import {
  canReuseGroupDetail,
  canUpdateComponent
} from './componentViewPerformance';
import { isRainbondInfoAgentEnabled } from '../../../utils/agentVisibility';
import VmComponentWorkspace from '../../../pages/Component/VmComponentWorkspace';
import { VM_WORKSPACE_TABS, normalizeVmComponentWorkspaceTab, getVmLegacyAdvancedSubTab } from '../../../pages/Component/vmComponentWorkspaceTabs';

const {
  shouldShowComponentAbnormalGuide,
} = require('../../../pages/Component/componentAbnormalGuide');
const {
  buildComponentGuideKey,
  canShowComponentGuide,
  markComponentGuideHandled,
  suppressAgentGuidesForLogin,
} = require('../../../utils/agentGuideSession');
const {
  getComponentPollingDelay,
  isUnavailableComponentStatus,
  createComponentPollingGuard
} = require('../../../pages/Component/componentPolling');

const FormItem = Form.Item;
const { Option } = Select;
const RadioGroup = Radio.Group;
const VM_EXPORT_ALLOWED_STATUSES = ['closed'];

@Form.create()
@connect(null, null, null, { withRef: true })
class MoveGroup extends PureComponent {
  onCancel = () => {
    this.props.onCancel();
  };
  handleSubmit = e => {
    e.preventDefault();
    const { form, currGroup } = this.props;
    form.validateFields((err, fieldsValue) => {
      if (err) return;
      if (fieldsValue.group_id === currGroup) {
        notification.warning({ message: formatMessage({ id: 'notification.warn.cannot_select' }) });
        return;
      }
      this.props.onOk(fieldsValue);
    });
  };

  render() {
    const { groups = [], currGroup, form, loading = false } = this.props;
    const { getFieldDecorator } = form;
    const initValue = currGroup.toString();
    return (
      <Modal
        title={<FormattedMessage id="componentOverview.MoveGroup.edit" />}
        visible
        className={styless.TelescopicModal}
        onOk={this.handleSubmit}
        onCancel={this.onCancel}
        confirmLoading={loading}
      >
        <Form onSubmit={this.handleSubmit}>
          <FormItem label="">
            {getFieldDecorator('group_id', {
              initialValue: initValue || '',
              rules: [
                {
                  required: true,
                  message: formatMessage({ id: 'componentOverview.MoveGroup.edit' })
                }
              ]
            })(
              <Select getPopupContainer={triggerNode => triggerNode.parentNode}>
                {groups &&
                  groups.length > 0 &&
                  groups.map(group => {
                    return (
                      <Option
                        key={group.group_id}
                        value={group.group_id.toString()}
                      >
                        {group.group_name}
                      </Option>
                    );
                  })}
              </Select>
            )}
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

/* 修改组件名称 */
@Form.create()
@connect(null, null, null, { withRef: true })
class EditName extends PureComponent {
  onCancel = () => {
    this.props.onCancel();
  };
  handleSubmit = e => {
    e.preventDefault();
    const { form } = this.props;
    form.validateFields((err, fieldsValue) => {
      if (err) return;
      this.props.onOk(fieldsValue);
    });
  };
  handleValiateNameSpace = (_, value, callback) => {
    if (!value) {
      return callback(new Error(`${formatMessage({ id: 'componentOverview.EditName.input_en_name' })}`));
    }
    if (value && value.length <= 32) {
      const Reg = /^[a-z]([-a-z0-9]*[a-z0-9])?$/;
      if (!Reg.test(value)) {
        return callback(
          new Error(
            `${formatMessage({ id: 'componentOverview.EditName.only' })}`
          )
        );
      }
      callback();
    }
    if (value.length > 32) {
      return callback(new Error(`${formatMessage({ id: 'componentOverview.EditName.Cannot' })}`));
    }
  };
  render() {
    const {
      title,
      name,
      loading = false,
      form,
      k8sComponentName,
      isEditEnglishName
    } = this.props;
    const isDisabled =
      isEditEnglishName === 'closed' || isEditEnglishName === 'undeploy';
    const { getFieldDecorator } = form;
    return (
      <Modal
        title={title || <FormattedMessage id='componentOverview.EditName.edit' />}
        visible
        className={styless.TelescopicModal}
        confirmLoading={loading}
        onOk={this.handleSubmit}
        onCancel={this.onCancel}
      >
        <Form onSubmit={this.handleSubmit}>
          <FormItem label={<FormattedMessage id="componentOverview.EditName.name" />}>
            {getFieldDecorator('service_cname', {
              initialValue: name || '',
              rules: [
                {
                  required: true,
                  message: formatMessage({ id: 'componentOverview.EditName.not_null' })
                },
                {
                  max: 24,
                  message: formatMessage({ id: 'componentOverview.EditName.max' })
                }
              ]
            })(
              <Input
                placeholder={
                  title ? formatMessage({ id: 'componentOverview.EditName.input_new_name' }) : formatMessage({ id: 'componentOverview.EditName.input_new_app_name' })
                }
              />
            )}
          </FormItem>
          {/* 集群组件名称 */}
          <FormItem
            label={<FormattedMessage id="componentOverview.EditName.en_name" />}
            extra={formatMessage({ id: 'componentOverview.EditName.close' })}
          >
            {getFieldDecorator('k8s_component_name', {
              initialValue: k8sComponentName || '',
              rules: [
                {
                  required: true,
                  validator: this.handleValiateNameSpace
                }
              ]
            })(<Input placeholder={formatMessage({ id: 'componentOverview.EditName.placeholder' })} disabled={!isDisabled} />)}
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

@Form.create()
@connect(
  ({ user, appControl, global, teamControl, enterprise, loading, kubeblocks, agent, application }) => ({
    currUser: user.currentUser,
    appDetail: appControl.appDetail,
    ports: appControl.ports,
    gatewayTrafficTabVisible: appControl.gatewayTrafficTabVisible,
    pods: appControl.pods,
    groups: global.groups,
    build_upgrade: appControl.build_upgrade,
    currentTeam: teamControl.currentTeam,
    currentRegionName: teamControl.currentRegionName,
    currentEnterprise: enterprise.currentEnterprise,
    rainbondInfo: global.rainbondInfo,
    agentVisible: !!(agent && agent.visible),
    deleteAppLoading: loading.effects['appControl/deleteApp'],
    reStartLoading: loading.effects['appControl/putReStart'],
    startLoading: loading.effects['appControl/putStart'],
    stopLoading: loading.effects['appControl/putStop'],
    moveGroupLoading: loading.effects['appControl/moveGroup'],
    editNameLoading: loading.effects['appControl/editName'],
    updateRollingLoading: loading.effects['appControl/putUpdateRolling'],
    deployLoading:
      loading.effects['appControl/putDeploy'] ||
      loading.effects['appControl/putUpgrade'],
    buildInformationLoading: loading.effects['appControl/getBuildInformation'],
    pluginList: teamControl.pluginsList,
    clusterDetail: kubeblocks.clusterDetail,
    pendingMutationRefreshKey: agent.pendingMutationRefreshKey,
    cachedGroupDetail: application.groupDetail,
  }),
  null,
  null,
  { withRef: true }
)
class Main extends PureComponent {
  static childContextTypes = {
    isActionIng: PropTypes.func,
    appRolback: PropTypes.func
  };
  constructor(arg) {
    super(arg);
    this.state = {
      actionIng: false,
      groupDetail: {},
      loadingDetail: true,
      status: {},
      showDeleteApp: false,
      showEditName: false,
      showMoveGroup: false,
      visibleBuild: null,
      BuildText: '',
      BuildList: [],
      showMarketAppDetail: null,
      showApp: {},
      BuildState: null,
      isShowThirdParty: false,
      promptModal: null,
      componentTimer: true,
      pageVisible: typeof document === 'undefined' || !document.hidden,
      tabsShow: false,
      routerSwitch: true,
      componentPermissions: this.props?.permissions || {},
      activeTab: '',
      isShowKubeBlocksComponent: false,
      deploySubmitting: false,
      prevComponentID: globalUtil.getSlidePanelComponentID() || '', // 用于追踪 componentID 变化
      abnormalGuideDismissed: false,
      submittedBuildTask: null,
      manualBuildModal: null,
      buildPreflightModal: null,
      showVersionsSignal: 0,
    };
    this.deployRequestPending = false;
    this.destroy = false;
    this.statusPollingGeneration = 0;
    this.statusPollFailures = 0;
    this.pollingEnabled = this.state.pageVisible;
    this.pollingGuard = createComponentPollingGuard(
      () => this.mounted && !this.destroy && this.pollingEnabled,
      () => this.getPollingIdentity()
    );
  }

  getChildContext() {
    return {
      isActionIng: res => {
        this.setState({ actionIng: res });
      },
      appRolback: data => {
        this.handleRollback(data);
      }
    };
  }
  componentDidMount() {
    this.mounted = true;
    this.pollingIdentity = this.getPollingIdentity();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.loadDetail();
  }

  componentDidUpdate(prevProps) {
    const pollingIdentity = this.getPollingIdentity();
    const identityChanged = pollingIdentity !== this.pollingIdentity;
    if (identityChanged) {
      this.pollingIdentity = pollingIdentity;
      this.resetStatusPolling();
    }
    const { location } = this.props;
    const prevLocation = prevProps.location;

    // 检测 location 变化
    if (location && prevLocation && location.search !== prevLocation.search) {
      const currentComponentID = globalUtil.getSlidePanelComponentID();
      const currentTab = globalUtil.getSlidePanelTab();
      const prevComponentID = this.state.prevComponentID;

      // 检测 componentID 变化，重新加载组件详情
      if (currentComponentID && currentComponentID !== prevComponentID) {
        this.resetStatusPolling();
        this.setState({
          prevComponentID: currentComponentID,
          routerSwitch: true,
          status: {},
          abnormalGuideDismissed: false,
          submittedBuildTask: null,
          manualBuildModal: null,
          buildPreflightModal: null,
          showVersionsSignal: 0
        }, () => {
          this.loadDetail();
        });
        return;
      }

      // 检测 tab 参数变化，更新 activeTab
      if (currentTab && (currentTab !== this.state.activeTab ||
        this.normalizeActiveTab(currentTab, this.props.appDetail, this.state.isShowThirdParty) !== currentTab)) {
        const normalizedTab = this.normalizeActiveTab(
          currentTab,
          this.props.appDetail,
          this.state.isShowThirdParty
        );

        if (normalizedTab !== currentTab) {
          const { dispatch } = this.props;
          const legacySubTab = this.props.appDetail?.service?.extend_method === 'vm' ? getVmLegacyAdvancedSubTab(currentTab) : '';
          dispatch(
            routerRedux.replace(
              `${this.fetchPrefixUrl()}apps/${globalUtil.getAppID()}/overview?type=components&componentID=${currentComponentID}&tab=${normalizedTab}${legacySubTab ? `&subTab=${legacySubTab}` : ''}`
            )
          );
          return;
        }

        this.setState({ activeTab: normalizedTab });
      }
    }
    if (identityChanged) {
      this.setState({
        submittedBuildTask: null,
        manualBuildModal: null,
        buildPreflightModal: null,
        showVersionsSignal: 0
      });
      this.loadDetail();
    }
  }

  componentWillUnmount() {
    this.destroy = true;
    this.mounted = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.closeComponentTimer();
    this.props.dispatch({ type: 'appControl/clearPods' });
    this.props.dispatch({ type: 'appControl/clearDetail' });
    this.props.dispatch({ type: 'kubeblocks/clearClusterDetail' });
    if (this.vmExportTimer) {
      clearTimeout(this.vmExportTimer);
      this.vmExportTimer = null;
    }
  }

  onDeleteApp = () => {
    this.setState({ showDeleteApp: true });
  }

  getStatus = isCycle => {
    const { dispatch } = this.props;
    const { isShowKubeBlocksComponent } = this.state;
    const { team_name, app_alias } = this.fetchParameter();

    if (!app_alias) {
      return;
    }
    const request = this.pollingGuard.begin('status');
    if (!request) return;
    const shouldCycle = isCycle || this.state.componentTimer;
    this.closeTimer();
    const pollingGeneration = this.statusPollingGeneration;

    dispatch({
      type: 'appControl/fetchComponentState',
      payload: {
        team_name,
        app_alias
      },
      callback: res => {
        if (pollingGeneration !== this.statusPollingGeneration || !request.complete()) {
          return;
        }
        if (res && res.status_code === 200) {
          this.statusPollFailures = isUnavailableComponentStatus(res.bean && res.bean.status)
            ? this.statusPollFailures + 1 : 0;
          this.setState({ status: res.bean }, () => {
            if (!request.isCurrent()) return;
            // 如果是 KubeBlocks 组件，同时刷新 KubeBlocks 相关数据
            if (isShowKubeBlocksComponent) {
              this.getKubeBlocksStatus();
            }

            if (shouldCycle) {
              this.handleTimers(
                'timer',
                () => {
                  this.getStatus(true);
                },
                getComponentPollingDelay({
                  status: res.bean && res.bean.status,
                  failureCount: this.statusPollFailures
                })
              );
            }
          });
        }
      },
      handleError: err => {
        if (pollingGeneration !== this.statusPollingGeneration || !request.complete()) {
          return;
        }
        this.statusPollFailures += 1;
        this.handleError(err);
        if (shouldCycle && err.status !== 404) {
          this.handleTimers(
            'timer',
            () => {
              this.getStatus(true);
            },
            getComponentPollingDelay({ failureCount: this.statusPollFailures })
          );
        }
      }
    });
  };

  // 获取 KubeBlocks 组件状态信息
  getKubeBlocksStatus = (serviceAlias = this.props.appDetail?.service?.service_alias) => {
    const { dispatch } = this.props;
    const { team_name, app_alias } = this.fetchParameter();

    if (!serviceAlias || serviceAlias !== app_alias) {
      return;
    }
    const request = this.pollingGuard.begin('kb-detail');
    if (!request) return;

    // 获取 KubeBlocks Cluster 详情
    dispatch({
      type: 'kubeblocks/getClusterDetail',
      shouldApply: request.isCurrent,
      payload: {
        team_name,
        service_alias: app_alias,
        polling: true
      },
      callback: () => {
        request.complete();
      },
      handleError: err => {
        if (request.complete()) this.handleError(err);
      }
    });
  };

  getChildCom = () => {
    if (this.ref) {
      return this.ref.getWrappedInstance({});
    }
    return null;
  };
  handleTeamPermissions = callback => {
    const { currUser } = this.props;
    const teamPermissions = userUtil.getTeamByTeamPermissions(
      currUser.teams,
      globalUtil.getCurrTeamName()
    );
    if (teamPermissions && teamPermissions.length !== 0) {
      callback();
    } else {
      this.closeComponentTimer();
    }
  };

  handleError = err => {
    const { componentTimer } = this.state;
    const { dispatch } = this.props;
    const { group_id } = this.fetchParameter();

    this.handleTeamPermissions(() => {
      if (!componentTimer) {
        return null;
      }
      if (err && err.status === 404) {
        this.closeComponentTimer();
        if (!this.destroy) {
          dispatch(
            routerRedux.push(`${this.fetchPrefixUrl()}apps/${group_id}`)
          );
        }
        return null;
      }
      if (err && err.data && err.data.msg_show) {
        notification.warning({
          message: formatMessage({ id: 'notification.warn.error' }),
          description: err.data.msg_show
        });
      }
    });
    return null;
  };
  handleTimers = (timerName, callback, times) => {
    if (!this.mounted || !this.pollingEnabled) {
      return null;
    }
    if (this[timerName]) {
      clearTimeout(this[timerName]);
    }
    const isCurrent = this.pollingGuard.checkpoint();
    this[timerName] = setTimeout(() => {
      this[timerName] = null;
      if (isCurrent()) callback();
    }, times);
  };

  normalizeActiveTab = (tab, appDetail, isShowThirdParty = false) => {
    const method = appDetail?.service?.extend_method;
    const defaultTab = isShowThirdParty
      ? 'thirdPartyServices'
      : method === 'kubeblocks_component'
        ? 'databaseOverview'
        : 'overview';

    if (!tab) {
      return defaultTab;
    }

    if (method === 'vm') return normalizeVmComponentWorkspaceTab(tab, globalUtil.getSlidePanelSubTab());

    if (method === 'kubeblocks_component' && tab === 'overview') {
      return 'databaseOverview';
    }

    return tab;
  };

  handleTabChange = key => {    
    const { dispatch } = this.props;
    const { app_alias } = this.fetchParameter();
    const refresh = globalUtil.getRefresh();
    const currentSubTab = globalUtil.getSlidePanelSubTab();
    const isVM = this.props.appDetail?.service?.extend_method === 'vm';
    const advancedSubTab = isVM && ['port', 'mnt'].includes(currentSubTab)
      ? '' : currentSubTab;
    const nextSubTab =
      key === 'advancedSettings'
        ? (advancedSubTab || (isVM ? 'log' : this.state.isShowKubeBlocksComponent ? 'port' : 'mnt'))
        : '';
    this.setState({
      activeTab: key
    }, () => {
      const query = [
        'type=components',
        `componentID=${encodeURIComponent(app_alias)}`,
        `tab=${encodeURIComponent(key)}`
      ];
      if (nextSubTab) {
        query.push(`subTab=${encodeURIComponent(nextSubTab)}`);
      }
      if (refresh) {
        query.push(`refresh=${encodeURIComponent(refresh)}`);
      }
      dispatch(
        routerRedux.push(`${this.fetchPrefixUrl()}apps/${globalUtil.getAppID()}/overview?${query.join('&')}`)
      );
    })
  };

  closeTimer = () => {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  };

  resetStatusPolling = () => {
    this.statusPollingGeneration += 1;
    this.statusPollFailures = 0;
    this.pollingGuard.invalidate();
    this.closeTimer();
  };

  getPollingIdentity = () => {
    const { team_name, app_alias } = this.fetchParameter();
    return JSON.stringify([team_name, globalUtil.getCurrRegionName(), app_alias]);
  };

  handleVisibilityChange = () => {
    const pageVisible = !document.hidden;
    this.pollingEnabled = pageVisible && this.state.componentTimer;
    // Detail loading uses statusPollingGeneration too; hiding only invalidates
    // polling responses so an in-flight initial detail can still finish.
    this.pollingGuard.invalidate();
    this.closeTimer();
    this.setState({ pageVisible }, () => {
      if (this.pollingEnabled) {
        this.statusPollFailures = 0;
        this.getStatus(true);
      }
    });
  };

  loadBuildState = (appDetail, val) => {
    const { team_name, serviceAlias } = this.fetchParameter();
    const { dispatch } = this.props;
    if (val) {
      this.setState({
        BuildState: null
      });
    }
    if (
      appDetail &&
      appDetail.service &&
      appDetail.service.service_source === 'market' &&
      appDetail.service.service_alias
    ) {
      dispatch({
        type: 'appControl/getBuildInformation',
        payload: {
          team_name,
          app_alias: appDetail.service.service_alias
        },
        callback: res => {
          if (res && res.status_code === 200) {
            this.setState({
              BuildState:
                res.list && res.list.length > 0 ? res.list.length : null
            });
          }
        }
      });
    }
  };
  fetchPrefixUrl = () => {
    const { team_name, region_name } = this.fetchParameter();
    return `/team/${team_name}/region/${region_name}/`;
  };
  fetchPortsForCurrentComponent = appAlias => {
    const { dispatch } = this.props;
    const { team_name } = this.fetchParameter();

    if (!appAlias) {
      return;
    }

    dispatch({
      type: 'appControl/fetchPorts',
      payload: {
        team_name,
        app_alias: appAlias,
        showLoading: false,
        showMessage: false
      }
    });
  };
  loadDetail = (val) => {    
    const { dispatch } = this.props;
    const {
      app_alias,
      team_name,
      group_id
    } = this.fetchParameter();
    const prefixUrl = this.fetchPrefixUrl();

    if (!app_alias) {
      return;
    }
    this.resetStatusPolling();
    const detailGeneration = this.statusPollingGeneration;

    dispatch({
      type: 'appControl/fetchDetail',
      payload: {
        team_name,
        app_alias
      },
      callback: appDetail => {
        if (detailGeneration !== this.statusPollingGeneration || this.destroy) {
          return;
        }
        this.fetchAppDetail(appDetail);
        this.fetchPortsForCurrentComponent(app_alias);
        const haveTabKey = globalUtil.getSlidePanelTab();
        const isShowThirdParty = appDetail.is_third ? appDetail.is_third : false;
        const initialTab = this.normalizeActiveTab(
          haveTabKey,
          appDetail,
          isShowThirdParty
        );
        if (val) {
          this.loadBuildState(appDetail, val);
        } else {
          this.loadBuildState(appDetail);
        }
        if (appDetail.service.service_source) {
          const isKBComponent = appDetail?.service?.extend_method === 'kubeblocks_component';
          this.setState({
            isShowThirdParty,
            tabsShow: true,
            isShowKubeBlocksComponent: isKBComponent
          }, () => {
            this.setState({
              routerSwitch: false,
              activeTab: initialTab
            });

            if (haveTabKey && haveTabKey !== initialTab) {
              const legacySubTab = appDetail?.service?.extend_method === 'vm' ? getVmLegacyAdvancedSubTab(haveTabKey) : '';
              dispatch(
                routerRedux.replace(
                  `${prefixUrl}apps/${globalUtil.getAppID()}/overview?type=components&componentID=${app_alias}&tab=${initialTab}${legacySubTab ? `&subTab=${legacySubTab}` : ''}`
                )
              );
            }

            if (isKBComponent) {
              this.getKubeBlocksStatus(appDetail.service.service_alias);
            }
          });
        }
        if (
          !appUtil.isCreateComplete(appDetail) &&
          !appUtil.isMarketApp(appDetail)
        ) {
          if (
            appDetail.service &&
            appDetail.service.create_status === 'complete'
          ) {
            this.getStatus(true);
            setTimeout(() => {
              this.setState({
                routerSwitch: false
              })
            }, 100)
          } else {
            this.setState({
              routerSwitch: false
            })
            if (group_id) {
              const fallbackRoute = buildAppOverviewFallbackRoute({
                prefixUrl,
                groupId: group_id
              });
              fallbackRoute &&
                dispatch(routerRedux.replace(fallbackRoute));
            }
          }
        } else {
          this.getStatus(true);
        }
      },
      handleError: data => {
        if (detailGeneration !== this.statusPollingGeneration || this.destroy) {
          return null;
        }
        const { componentTimer } = this.state;
        if (!componentTimer) {
          return null;
        }
        if (data.status === 404) {
          dispatch(routerRedux.push(`${prefixUrl}exception/404`));
        }
        return null;
      }
    });
  };
  fetchParameter = () => {
    const { appDetail, match } = this.props;
    const service = appDetail && appDetail.service;
    const componentID = globalUtil.getSlidePanelComponentID();

    return {
      app_alias: componentID,
      team_name: globalUtil.getCurrTeamName(),
      region_name: globalUtil.getCurrRegionName(),
      serviceAlias: service && service.service_alias,
      group_id: service && service.group_id,
      group_name: service && service.group_name,
      service_cname: service && service.service_cname,
      k8s_component_name: service && service.k8s_component_name
    };
  };
  // 应用详情
  fetchAppDetail = loadedAppDetail => {
    const { dispatch, appDetail, cachedGroupDetail } = this.props;
    const { team_name, region_name } = this.fetchParameter();
    const detail = loadedAppDetail || appDetail;
    const group_id = detail && detail.service && detail.service.group_id;
    const requestedGroupId = group_id || globalUtil.getAppID();

    if (canReuseGroupDetail(cachedGroupDetail, requestedGroupId)) {
      this.setState({
        groupDetail: cachedGroupDetail,
        loadingDetail: false
      });
      return;
    }

    dispatch({
      type: 'application/fetchGroupDetail',
      payload: {
        team_name,
        region_name,
        group_id: requestedGroupId
      },
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            groupDetail: res.bean,
            loadingDetail: false
          });
        }
      },
      handleError: res => {
        if (res && res.code === 404) {
          const fallbackRoute = buildAppOverviewFallbackRoute({
            prefixUrl: this.fetchPrefixUrl(),
            groupId: requestedGroupId
          });
          if (fallbackRoute) {
            dispatch(routerRedux.push(fallbackRoute));
          }
        }
      }
    });
  };


  handleshowDeployTips = showonoff => {
    this.setState({ showDeployTips: showonoff });
  };
  finishDeployRequest = () => {
    this.deployRequestPending = false;
    if (!this.destroy) {
      this.setState({ deploySubmitting: false });
    }
  };
  handleNavigateBuildConfig = actionKey => {
    const { dispatch, currentEnterprise, currUser } = this.props;
    const { app_alias } = this.fetchParameter();
    this.setState({ manualBuildModal: null });
    if (actionKey === 'check_registry') {
      const eid =
        (currentEnterprise && currentEnterprise.enterprise_id) ||
        (currUser && currUser.enterprise_id);
      if (eid && dispatch) {
        dispatch(routerRedux.push(`/enterprise/${eid}/setting`));
      }
      return;
    }
    this.setState({ activeTab: 'advancedSettings' }, () => {
      dispatch(
        routerRedux.push(
          `${this.fetchPrefixUrl()}apps/${globalUtil.getAppID()}/overview?type=components&componentID=${encodeURIComponent(app_alias)}&tab=advancedSettings&subTab=resource`
        )
      );
    });
  };

  handleNavigateVersions = () => {
    this.setState(prev => ({
      manualBuildModal: null,
      showVersionsSignal: (prev.showVersionsSignal || 0) + 1
    }));
    this.handleTabChange('overview');
  };

  handleDeploy = (groupVersion, options = {}) => {
    const { appDetail } = this.props;
    if (this.deployRequestPending || this.state.actionIng) {
      notification.warning({ message: formatMessage({ id: 'notification.warn.executing' }) });
      return;
    }
    const { team_name, app_alias } = this.fetchParameter();
    const isEligibleManual =
      !groupVersion && isEligibleManualBuildService(appDetail && appDetail.service);

    if (isEligibleManual && !options.skipPreflight) {
      this.deployRequestPending = true;
      this.setState({ deploySubmitting: true });
      Promise.resolve(
        getComponentBuildPreflight(
          { team_name, service_alias: app_alias },
          () => {}
        )
      )
        .then(res => {
          const preflight = parseBuildPreflightResult(res);
          if (preflight.hasIssues) {
            this.finishDeployRequest();
            this.setState({ buildPreflightModal: preflight });
            return;
          }
          this.executeDeploy(groupVersion, true);
        })
        .catch(() => {
          this.executeDeploy(groupVersion, true);
        });
      return;
    }
    this.executeDeploy(groupVersion, false);
  };

  executeDeploy = (groupVersion, alreadyPending = false) => {
    const { build_upgrade, dispatch, appDetail } = this.props;
    if (!alreadyPending && (this.deployRequestPending || this.state.actionIng)) {
      notification.warning({ message: formatMessage({ id: 'notification.warn.executing' }) });
      return;
    }
    this.deployRequestPending = true;
    this.setState({
      showDeployTips: false,
      showreStartTips: false,
      buildPreflightModal: null,
      deploySubmitting: true
    });
    const { team_name, app_alias } = this.fetchParameter();
    const isEligibleManual =
      !groupVersion && isEligibleManualBuildService(appDetail && appDetail.service);

    dispatch({
      type: groupVersion ? 'appControl/putUpgrade' : 'appControl/putDeploy',
      payload: {
        team_name,
        app_alias,
        group_version: groupVersion || '',
        is_upgrate: build_upgrade
      },
      callback: res => {
        if (res) {
          this.handleCancelBuild();
          this.loadBuildState(appDetail);
          const child = this.getChildCom();
          if (isEligibleManual) {
            const submission = parseDeploySubmissionResult(res);
            if (submission.status === 'accepted') {
              this.setState({
                submittedBuildTask: submission,
                manualBuildModal: {
                  eventId: submission.eventId,
                  upgradeRequested: submission.upgradeRequested
                }
              });
              notification.success({ message: formatMessage({ id: 'notification.success.deployment' }) });
            } else {
              this.setState({
                submittedBuildTask: submission,
                manualBuildModal: null
              });
              notification.warning({
                message: '提交结果待核对',
                description: '未收到本次构建事件编号，系统未自动重发，请先在操作记录中核实。'
              });
            }
            if (child && child.onAction) {
              child.onAction(res.bean);
            }
          } else {
            this.setState(({ status }) => ({
              status: { ...status, status: 'building' }
            }));
            notification.success({ message: formatMessage({ id: 'notification.success.deployment' }) });
            if (child && child.onLogPush) {
              child.onLogPush(true);
            }
            if (child && child.onAction) {
              child.onAction(res.bean);
            }
          }
        }
        this.handleOffHelpfulHints();
        this.finishDeployRequest();
      },
      handleError: err => {
        this.handleCancelBuild();
        const notice = resolveDeployErrorNotification(err, formatMessage);
        notification[notice.type]({ message: notice.message });
        this.handleOffHelpfulHints();
        this.finishDeployRequest();
      }
    });
  };
  handleRollback = datas => {
    if (this.state.actionIng) {
      notification.warning({ message: formatMessage({ id: 'notification.warn.executing' }) });
      return;
    }
    const { team_name, app_alias } = this.fetchParameter();

    rollback({
      team_name,
      app_alias,
      deploy_version: datas.build_version
        ? datas.build_version
        : datas.deploy_version
          ? datas.deploy_version
          : '',
      upgrade_or_rollback: datas.upgrade_or_rollback
        ? datas.upgrade_or_rollback
        : -1
    }).then(data => {
      if (data) {
        notification.success({
          message: datas.upgrade_or_rollback
            ? datas.upgrade_or_rollback == 1
              ? formatMessage({ id: 'notification.success.upgrade' })
              : formatMessage({ id: 'notification.success.rollback' })
            : formatMessage({ id: 'notification.success.rollback' })
        });
        const child = this.getChildCom();
        if (child && child.onAction) {
          child.onAction(data.bean);
        }
      }
    });
  };
  handleshowRestartTips = showonoff => {
    this.setState({ showreStartTips: showonoff });
  };

  saveRef = ref => {
    this.ref = ref;
  };
  handleDropClick = item => {
    if (item === 'deleteApp') {
      this.closeComponentTimer();
      this.onDeleteApp();
    }

    if (item === 'moveGroup') {
      this.showMoveGroup();
    }
    if (item === 'restart') {
      this.setState({
        promptModal: 'restart'
      });
    }
  };
  closeComponentTimer = () => {
    this.pollingEnabled = false;
    this.resetStatusPolling();
    if (!this.destroy) {
      this.setState({ componentTimer: false });
    }
  };
  openComponentTimer = () => {
    this.resetStatusPolling();
    this.pollingEnabled = this.state.pageVisible;
    this.setState({ componentTimer: true }, () => {
      this.getStatus(true);
    });
  };

  cancelDeleteApp = (isOpen = true) => {
    this.setState({ showDeleteApp: false });
    if (isOpen) {
      this.openComponentTimer();
    }
  };
  handleDeleteApp = () => {
    const { dispatch } = this.props;
    const { team_name, app_alias, group_id } = this.fetchParameter();
    const timestamp = new Date().getTime();

    dispatch({
      type: 'appControl/deleteApp',
      payload: {
        team_name,
        app_alias
      },
      callback: () => {
        this.closeComponentTimer();
        this.cancelDeleteApp(false);
        dispatch({
          type: 'global/fetchGroups',
          payload: {
            team_name
          }
        });
        dispatch(
          routerRedux.replace(`${this.fetchPrefixUrl()}apps/${group_id}/overview?refresh=${timestamp}`)
        );
      }
    });
  };
  showEditName = () => {
    this.setState({ showEditName: true });
  };
  hideEditName = () => {
    this.setState({ showEditName: false });
  };
  handleEditName = data => {
    const { team_name, serviceAlias, group_id } = this.fetchParameter();
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/editName',
      payload: {
        team_name,
        app_alias: serviceAlias,
        ...data
      },
      callback: () => {
        dispatch({
          type: 'application/editGroups',
          payload: {
            team_name,
            group_id
          },
          callback: res => {
            notification.success({ message: formatMessage({ id: 'notification.success.takeEffect' }) });
          }
        });
        this.handleUpDataHeader();
        this.loadDetail();
        this.hideEditName();
        const timestamp = new Date().getTime();
        setTimeout(() => {
          dispatch(
            routerRedux.push(
              `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview` + `?type=components&componentID=${serviceAlias}&tab=${this.state.activeTab}&refresh=${timestamp}`
            ))
        }, 50);
      }
    });
  };
  handleUpDataHeader = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/IsUpDataHeader',
      payload: { isUpData: true }
    });
  };
  showMoveGroup = () => {
    this.setState({ showMoveGroup: true });
  };
  hideMoveGroup = () => {
    this.setState({ showMoveGroup: false });
  };
  handleMoveGroup = data => {
    const { team_name, serviceAlias } = this.fetchParameter();
    const { dispatch } = this.props;
    dispatch({
      type: 'appControl/moveGroup',
      payload: {
        team_name,
        app_alias: serviceAlias,
        ...data
      },
      callback: () => {
        this.hideMoveGroup();
        this.loadDetail();
        dispatch({
          type: 'global/fetchGroups',
          payload: {
            team_name
          }
        });
        notification.success({ message: formatMessage({ id: 'notification.warn.restart' }) });
      }
    });
  };
  handleOperation = (state, callback) => {
    const { dispatch } = this.props;
    const { actionIng } = this.state;
    if (state === 'putUpdateRolling') {
      this.setState({
        showDeployTips: false,
        showreStartTips: false
      });
    } else if (state === 'putReStart') {
      this.setState({ showreStartTips: false });
    }
    if (actionIng) {
      notification.warning({ message: formatMessage({ id: 'notification.warn.executing' }) });
      return;
    }
    const operationMap = {
      putReStart: formatMessage({ id: 'notification.success.operationRestart' }),
      putStart: formatMessage({ id: 'notification.success.operationStart' }),
      putStop: formatMessage({ id: 'notification.success.operationClose' }),
      putUpdateRolling: formatMessage({ id: 'notification.success.operationUpdata' })
    };
    const { team_name, app_alias } = this.fetchParameter();
    if (state === 'putUpdateRolling') this.upgradeFeedbackSequence = (this.upgradeFeedbackSequence || 0) + 1;
    const feedbackSequence = this.upgradeFeedbackSequence;
    const operationIdentity = this.getPollingIdentity();

    dispatch({
      type: `appControl/${state}`,
      payload: {
        team_name,
        app_alias
      },
      callback: res => {
        if (state === 'putUpdateRolling' && (this.destroy || this.upgradeFeedbackSequence !== feedbackSequence || this.getPollingIdentity() !== operationIdentity)) return;
        if (res) {
          if (state === 'putUpdateRolling') {
            const identity = operationIdentity;
            showComponentUpgradeFeedback({
              dispatch, payload: { team_name, app_alias }, response: res,
              isCurrent: () => {
                return !this.destroy && this.upgradeFeedbackSequence === feedbackSequence && this.getPollingIdentity() === identity;
              },
              notification, formatMessage
            });
          } else {
            notification.success({ message: operationMap[state] });
          }
          const child = this.getChildCom();
          if (child && child.onAction) {
            child.onAction(res.bean);
          }
          if (callback) {
            callback();
          }
        }
        this.handleOffHelpfulHints();
      },
      handleError: err => {
        notification.error({ message: (err && err.data && err.data.msg_show) || formatMessage({ id: 'notification.warn.error' }) });
        this.handleOffHelpfulHints();
      }
    });
  };

  handleChecked = value => {
    const { dispatch } = this.props;
    const { team_name, app_alias } = this.fetchParameter();
    dispatch({
      type: 'appControl/changeApplicationState',
      payload: {
        build_upgrade: value,
        team_name,
        app_alias
      },
      callback: data => {
        if (data) {
          notification.info({ message: formatMessage({ id: 'notification.success.modified' }) });
        }
      }
    });
  };
  handleOkBuild = (key) => {
    const { dispatch } = this.props
    const { group_id } = this.fetchParameter();
    this.props.form.validateFields((err, fieldsValue) => {
      if (!err) {
        if (key === 'build') {
          this.handleDeploy(fieldsValue.group_version);
        } else if (key === 'upgrade') {
          dispatch(
            routerRedux.push(`${this.fetchPrefixUrl()}apps/${group_id}/version?panel=source-upgrade`)
          );
        }
      }
    });
  };
  handleVm = () => {
    const { appDetail, dispatch } = this.props;
    const { team_name, serviceAlias } = this.fetchParameter();
    const { status } = this.state;
    dispatch({
      type: 'appControl/vmPause',
      payload: {
        team_name,
        app_alias: serviceAlias,
        type: status.status == 'paused' ? 'unpause' : 'pause'
      },
      callback: res => {
        if (res && res.status_code === 200) {
          notification.success({ message: formatMessage({ id: 'Vm.createVm.handleSuccess' }) });
        }
      },
      handleError: err => {
        notification.warning({
          message: formatMessage({ id: 'notification.warn.error' }),
        });
      }
    });
  }

  getAbnormalGuideContext = activeTab => {
    const { currUser, currentEnterprise } = this.props;
    const {
      app_alias,
      team_name,
      region_name,
      serviceAlias,
      service_cname,
    } = this.fetchParameter();
    const componentAlias = serviceAlias || app_alias || '';
    const componentKey = buildComponentGuideKey({
      enterpriseId:
        (currentEnterprise && currentEnterprise.enterprise_id) ||
        (currUser && currUser.enterprise_id),
      teamName: team_name,
      regionName: region_name,
      componentAlias,
    });
    return {
      activeTab,
      componentKey,
      componentName: service_cname || componentAlias,
      userId: currUser && currUser.user_id,
    };
  };

  handleAgentTroubleshoot = activeTab => {
    const { dispatch } = this.props;
    const guide = this.getAbnormalGuideContext(activeTab);
    markComponentGuideHandled(guide.userId, guide.componentKey);
    this.setState({ abnormalGuideDismissed: true });
    dispatch({
      type: 'agent/requestOpen',
      payload: {
        source: 'component_abnormal',
        draft: formatMessage(
          { id: 'componentOverview.agent_abnormal_guide.draft' },
          { component: guide.componentName }
        ),
      },
    });
  };

  handleSuppressAgentGuide = activeTab => {
    const guide = this.getAbnormalGuideContext(activeTab);
    suppressAgentGuidesForLogin(guide.userId);
    this.setState({ abnormalGuideDismissed: true });
  };
  handleOpenBuild = () => {
    const { appDetail, dispatch } = this.props;
    const buildType = appDetail.service.service_source;
    const text = appDetail.rain_app_name;
    const { status } = this.state;
    const { team_name, serviceAlias } = this.fetchParameter();

    if (buildType === 'market' && status && status.status !== 'undeploy') {
      dispatch({
        type: 'appControl/getBuildInformation',
        payload: {
          team_name,
          app_alias: serviceAlias
        },
        callback: res => {
          if (res && res.status_code === 200) {
            this.setState({
              BuildList: res.list,
              visibleBuild: true,
              BuildText: text,
              BuildState:
                res.list && res.list.length > 0 ? res.list.length : null,
              showApp: {
                details: false,
                group_name: text
              }
            });
          }
        }
      });
    } else {
      this.handleOpenHelpfulHints('deploy');
    }
  };
  handleCancelBuild = () => {
    this.setState({
      visibleBuild: null,
      BuildText: ''
    });
  };
  hideMarketAppDetail = () => {
    this.setState({
      showMarketAppDetail: null
    });
  };
  hideMarketOpenAppDetail = () => {
    this.setState({
      showMarketAppDetail: true
    });
  };
  handleOpenHelpfulHints = promptModal => {
    this.setState({
      promptModal
    });
  };
  handleOffHelpfulHints = () => {
    this.setState({
      promptModal: null
    });
  };
  handleJumpAgain = () => {
    const { promptModal } = this.state;
    if (promptModal === 'deploy') {
      this.handleDeploy();
      return null;
    }
    const parameter =
      promptModal === 'stop'
        ? 'putStop'
        : promptModal === 'start'
          ? 'putStart'
          : promptModal === 'restart'
            ? 'putReStart'
            : promptModal === 'rolling'
              ? 'putUpdateRolling'
              : '';
    this.handleOperation(parameter);
  };
  toWebConsole = () => {
    const { dispatch } = this.props;
    const { serviceAlias } = this.fetchParameter();
    dispatch(
      routerRedux.replace(
        `${this.fetchPrefixUrl()}components/${serviceAlias}/webconsole`
      )
    );
  };
  renderTitle(name) {
    const {
      appDetail,
    } = this.props;
    const { status, groupDetail, loadingDetail } = this.state;
    const {  isRestart, isStop, isDelete, isEdit } = this.props.permissions;
    const comName = JSON.parse(window.sessionStorage.getItem('name')) || '-';
    const isHelm =
      groupDetail && groupDetail.app_type && groupDetail.app_type === 'helm';
    const arch = appDetail.service && appDetail.service.arch
    return (
      <Fragment>
        <div>
          <div className={styles.contentTitle}>
            {comName || '-'}
            {isEdit && (
              <Icon
                style={{
                  cursor: 'pointer',
                  marginRight: '12px'
                }}
                onClick={this.showEditName}
                type="edit"
              />
            )}
            <Tag>{arch}</Tag>
          </div>
        </div>
      </Fragment>
    );
  }
  checkPermissions() {
    const {
      appDetail,
      buildInformationLoading,
      permissions:{
        isAccess,
        isStart,
        isVisitWebTerminal,
        isConstruct,
        isUpdate,
        isRestart,
        isStop,
        isDelete,
        isEdit
      }
    } = this.props;
    const {
      status,
      isShowThirdParty,
      loadingDetail,
      isShowKubeBlocksComponent
    } = this.state;

    const method = appDetail?.service?.extend_method;
    const isHelm = this.state.groupDetail?.app_type === 'helm';
    const upDataText = isShowThirdParty ?
      <FormattedMessage id='componentOverview.header.right.update' /> :
      <FormattedMessage id='componentOverview.header.right.update.roll' />;
    const visitBtns = (
      <VisitBtn
        timers={this.state.componentTimer && this.state.pageVisible}
        btntype="primary"
        app_alias={globalUtil.getSlidePanelComponentID()}
      />
    );
    const showGenericVisitAction = shouldShowGenericVisitAction({
      method,
      canVisit: appStatusUtil.canVisit(status),
      isShowThirdParty,
      isAccess
    });
    const showWebTerminalAction = shouldShowWebTerminalAction({
      method,
      isVisitWebTerminal,
      isShowThirdParty,
      isShowKubeBlocksComponent
    });
    const allOperations = [
      {
        key: 'visit',
        show: showGenericVisitAction,
        type: 'component',
        component: visitBtns
      },
      {
        key: 'start',
        show: isStart && !appStatusUtil.canStop(status),
        type: 'button',
        text: <FormattedMessage id='componentOverview.header.right.start' />,
        icon: 'play-circle',
        disabled: !appStatusUtil.canStart(status),
        onClick: () => this.handleOpenHelpfulHints('start')
      },
      {
        key: 'build',
        show: method !== 'vm' && !isShowThirdParty && isConstruct && !isShowKubeBlocksComponent, // 数据库组件不显示构建按钮
        type: 'button',
        text: <FormattedMessage id='componentOverview.header.right.build' />,
        icon: 'build',
        loading: buildInformationLoading,
        onClick: this.handleOpenBuild,
        badge: this.state.BuildState && {
          status: 'success',
          text: <FormattedMessage id='componentOverview.isShowThirdParty.updata' />,
          tooltip: <FormattedMessage id='componentOverview.isShowThirdParty.New_version' />
        }
      },
      {
        key: 'webTerminal',
        show: showWebTerminalAction,
        type: 'link',
        text: <FormattedMessage id='componentOverview.header.right.web' />,
        path: `${this.fetchPrefixUrl()}components/${globalUtil.getSlidePanelComponentID()}/webconsole?apps=${globalUtil.getAppID()}`,
        target: '_blank'
      },
      {
        key: 'vm',
        show: method === 'vm' && ['running', 'paused'].includes(status?.status),
        type: 'button',
        text: status?.status === 'paused' ? "恢复" : '挂起',
        onClick: () => this.handleVm()
      },
      {
        key: 'update',
        show: method !== 'vm' && isUpdate && !isShowKubeBlocksComponent &&
          !['undeploy', 'closed', 'stopping', 'succeeded'].includes(status?.status),
        type: 'button',
        text: upDataText,
        onClick: () => this.handleOpenHelpfulHints('rolling')
      },
      {
        key: 'restart',
        show: (status?.status && !appDetail.is_third && isRestart && !appStatusUtil.canStart(status)) ||
          (isStop && status?.status === 'succeeded'),
        type: 'button',
        text: <FormattedMessage id='componentOverview.header.left.reset' />,
        disabled: !appStatusUtil.canRestart(status),
        onClick: () => this.handleDropClick('restart')
      },
      {
        key: 'stop',
        show: (status?.status && isStop && !appStatusUtil.canStart(status)) ||
          (isStop && status?.status && (status.status === 'upgrade' || status.status === 'succeeded')),
        type: 'button',
        text: <FormattedMessage id='componentOverview.header.left.turnoff' />,
        disabled: !appStatusUtil.canStop(status),
        onClick: () => this.handleOpenHelpfulHints('stop')
      },
      {
        key: 'moveGroup',
        show: status?.status && isEdit && !loadingDetail && !isHelm,
        type: 'button',
        text: <FormattedMessage id='componentOverview.header.left.edit' />,
        onClick: () => this.handleDropClick('moveGroup')
      },
      {
        key: 'delete',
        show: status?.status && isDelete && !(status.status === 'running' && appDetail?.service?.extend_method === 'cronjob'),
        type: 'button',
        text: <FormattedMessage id='componentOverview.header.left.delete' />,
        onClick: () => this.handleDropClick('deleteApp')
      },
    ];

    const availableOperations = allOperations.filter(op => op.show);

    return this.renderOperations(availableOperations);
  }

  renderOperations(operations) {
    let content = [];
    // 处理按钮逻辑
    if (operations.length <= 3) {
      // 如果按钮数量小于等于3，直接渲染按钮
      content = operations.map((op, index) => (
        op.type === 'button' ? (
          <Button
            type={index === 0 ? "primary" : "default"}
            key={op.key}
            data-testid={op.key ? `rbd-comp-action-${op.key}` : undefined}
            onClick={op.onClick}
            disabled={op.disabled}
            loading={op.loading}
            style={{ marginRight: 8 }}
          >
            {op.badge ? (
              <Tooltip title={op.badge.tooltip}>
                <Badge
                  className={styles.badge}
                  status={op.badge.status}
                  text=""
                  count={op.badge.text}
                  title={op.badge.text}
                />
              </Tooltip>
            ) : null}
            {op.icon && <Icon type={op.icon} style={{ marginRight: 4 }} />}
            {op.text}
          </Button>
        ) : op.type === 'link' ? (
          <Button>
            <Link
              key={op.key}
              to={op.path}
              target={op.target}
              style={{ marginRight: 8 }}
              className="ant-btn"
            >
              {op.icon && <Icon type={op.icon} style={{ marginRight: 4 }} />}
              {op.text}
            </Link>
          </Button>
        ) : (
          <span key={op.key} style={{ marginLeft: 8 }}>
            {op.component}
          </span>
        )
      ));
    } else {
      const mainButtons = operations.slice(0, 2);
      const dropdownButtons = operations.slice(2);
      const menu = (
        <Menu>
          {dropdownButtons.map(op => (
            op.type === 'link' ? (
              <Menu.Item key={op.key}>
                <Link to={op.path} target={op.target}>
                  {op.text}
                </Link>
              </Menu.Item>
            ) : (
              <Menu.Item
                key={op.key}
                onClick={op.onClick}
                disabled={op.disabled}
              >
                <span data-testid={op.key ? `rbd-comp-action-${op.key}` : undefined}>{op.text}</span>
              </Menu.Item>
            )
          ))}
        </Menu>
      );

      content = [
        ...mainButtons.map((op, index) => (
          op.type === 'button' ? (
            <Button
              type={index === 0 ? "primary" : "default"}
              key={op.key}
              data-testid={op.key ? `rbd-comp-action-${op.key}` : undefined}
              onClick={op.onClick}
              disabled={op.disabled}
              loading={op.loading}
              style={{ marginRight: 8 }}
            >
              {op.badge ? (
                <Tooltip title={op.badge.tooltip}>
                  <Badge
                    className={styles.badge}
                    status={op.badge.status}
                    text=""
                    count={op.badge.text}
                    title={op.badge.text}
                  />
                </Tooltip>
              ) : null}
              {op.icon && <Icon type={op.icon} style={{ marginRight: 4 }} />}
              {op.text}
            </Button>
          ) : op.type === 'link' ? (
            <Button>
              <Link
                key={op.key}
                to={op.path}
                target={op.target}
              >
                {op.icon && <Icon type={op.icon} style={{ marginRight: 4 }} />}
                {op.text}
              </Link>
            </Button>
          ) : (
            <span key={op.key} style={{ marginRight: 8 }}>
              {op.component}
            </span>
          )
        )),
        <Dropdown key="more" overlay={menu}>
          <Button data-testid="rbd-comp-more-btn">
            {formatMessage({ id: 'versionUpdata_6_2.more' })} <Icon type="down" />
          </Button>
        </Dropdown>
      ];
    }
    return content
  }

  render() {
    const {
      appDetail,
      currentEnterprise,
      currentTeam,
      currentRegionName,
      groups = [],
      form,
      deleteAppLoading,
      reStartLoading,
      startLoading,
      stopLoading,
      moveGroupLoading,
      editNameLoading,
      updateRollingLoading,
      deployLoading,
      buildInformationLoading,
      pluginList,
      ports,
      gatewayTrafficTabVisible,
      permissions,
      permissions: {
        isAccess,
        isStart,
        isVisitWebTerminal,
        isServiceMonitor,
        isConstruct,
        isUpdate,
        isTelescopic,
        isEnv,
        isRely,
        isStorage,
        isPort,
        isPlugin,
        isSource,
        isOtherSetting
      }
    } = this.props;
    const {
      BuildList,
      componentTimer,
      pageVisible,
      isShowThirdParty,
      status,
      promptModal,
      showDeleteApp,
      showEditName,
      showMoveGroup,
      groupDetail,
      tabsShow,
      routerSwitch,
      activeTab,
      isShowKubeBlocksComponent,
      deploySubmitting
    } = this.state;
    const { getFieldDecorator } = form;
    const pollingEnabled = componentTimer && pageVisible;
    const method = appDetail && appDetail.service && appDetail.service.extend_method
    const isShowUpdate = canUpdateComponent(isUpdate, status);
    const CompluginList = getVisibleComponentPlugins(
      PluginUtile.segregatePluginsByHierarchy(pluginList, 'Component'),
      appDetail,
      ports,
      gatewayTrafficTabVisible
    );
    const upDataText = isShowThirdParty ? <FormattedMessage id='componentOverview.header.right.update' /> : <FormattedMessage id='componentOverview.header.right.update.roll' />;
    const codeObj = {
      start: formatMessage({ id: 'componentOverview.header.right.start' }),
      restart: formatMessage({ id: 'componentOverview.header.left.reset' }),
      stop: formatMessage({ id: 'componentOverview.header.left.turnoff' }),
      deploy: formatMessage({ id: 'componentOverview.header.right.build' }),
      rolling: upDataText
    };
    if (routerSwitch) {
      return <div style={{
        width: '100%',
        height: '100%'
      }}>
        <PageHeader
          action={<Spin />}
          {...this.props.pageHeader}
          title='-'
          content={formatMessage({ id: 'versionUpdata_6_2.componentSettings.desc' })}
        />
        <div style={{ marginTop: 40 }}>
          <Skeleton active />
        </div>
        <div style={{ marginTop: 40 }}>
          <Skeleton active />
        </div>
        <div style={{ marginTop: 40 }}>
          <Skeleton active />
        </div>
      </div>;
    }
    if (appDetail && appDetail.service && appDetail.service.service_cname) {
      window.sessionStorage.setItem("name", JSON.stringify(appDetail.service.service_cname))
    }
    const {
      serviceAlias,
      app_alias: appAlias,
      group_id,
      group_name: appName,
      service_cname: componentName,
      k8s_component_name: k8sComponentName
    } = this.fetchParameter();
    const visitBtns = (
      <VisitBtn
        timers={pollingEnabled}
        btntype="primary"
        app_alias={appAlias}
      />
    );
    const action = status && status.status && this.checkPermissions();

    // 定义基础tabs配置
    const getBaseTabs = () => [
      {
        key: 'overview',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.overview' }),
        auth: true 
      },
      {
        key: 'log',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.log' }),
        auth: true
      }
    ];

    // 定义扩展tabs配置 
    const getExtendTabs = (method) => [
      {
        key: 'expansion',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.expansion' }),
        auth: ['isTelescopic'],
        condition: (appDetail) =>
          canShowExpansionTab(appDetail?.service?.extend_method) &&
          appDetail?.service?.extend_method !== 'kubeblocks_component'
      },
      {
        key: 'databaseExpansion',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.expansion' }),
        auth: ['isTelescopic'],
        condition: (appDetail) =>
          appDetail?.service?.extend_method === 'kubeblocks_component'
      },
      {
        key: 'databaseBackup',
        tab: formatMessage({ id: 'kubeblocks.database.backup.tab' }),
        auth: ['isStorage', 'isTelescopic'],
        condition: (appDetail) =>
          appDetail?.service?.extend_method === 'kubeblocks_component' && this.props.clusterDetail?.basic?.support_backup === true
      },
      {
        key: 'monitor',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.monitor' }),
        auth: ['isServiceMonitor'],
        condition: (appDetail) =>
          appDetail?.service?.extend_method !== 'vm'
      },
      {
        key: 'environmentConfiguration',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.environmentConfiguration' }),
        auth: ['isEnv'],
        condition: (appDetail) =>
          appDetail?.service?.extend_method !== 'kubeblocks_component'
      },
      {
        key: 'relation',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.relation' }),
        auth: ['isRely']
      },
      {
        key: 'advancedSettings',
        tab: formatMessage({ id: 'versionUpdata_6_2.advancedSettings' }),
        auth: ['isStorage','isPort','isPlugin','isSource','isOtherSetting']
      }
    ];

    // 定义第三方服务tabs
    const getThirdPartyTabs = (formatMessage) => [
      {
        key: 'thirdPartyServices',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.overview' })
      },
      {
        key: 'port',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.port' })
      },
      {
        key: 'connectionInformation',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.connectionInformation' })
      },
      {
        key: 'members',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.members' })
      }
    ];

    const getKubeBlocksBaseTabs = () => [
      {
        key: 'databaseOverview',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.overview' })
      },
      {
        key: 'log',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.log' }),
        auth: true
      }
    ];

    // 获取基础tabs
    const tabs = appDetail?.service?.extend_method === 'kubeblocks_component'
      ? getKubeBlocksBaseTabs()
      : getBaseTabs();

    // 添加扩展tabs(根据权限)
    if (!isShowThirdParty) {
      const extendTabs = getExtendTabs(method);
      extendTabs.forEach(tab => {
        // 检查权限和条件
        const hasPermission = !tab.auth || tab.auth.some(perm => permissions[perm]);
        if (
          hasPermission &&
          (!tab.condition || tab.condition(appDetail))
        ) {
          tabs.push(tab);
        }
      });
      
      // 添加插件tabs
      if (CompluginList?.length > 0) {
        CompluginList.forEach(item => {
          tabs.push({
            key: item.name,
            tab: getComponentPluginTabName(
              item,
              formatMessage({ id: 'componentOverview.body.tab.bar.monitor' }),
              formatMessage({ id: 'componentOverview.body.tab.bar.gatewayTraffic' })
            )
          });
        });
      }
    }

    // 最终的tabList
    const tabList = method === 'vm'
      ? VM_WORKSPACE_TABS.map(tab => ({ key: tab.key, tab: formatMessage({ id: tab.message }) }))
      : isShowThirdParty ? getThirdPartyTabs(formatMessage) : tabs;

    const overviewTabs = [
      {
        key: 'overview',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.overview' })
      },
      {
        key: 'port',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.port' })
      },
      {
        key: 'connectionInformation',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.connectionInformation' })
      },
      {
        key: 'members',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.members' })
      }
    ]
    const map = {
      thirdPartyServices: ThirdPartyServices,
      connectionInformation: ConnectionInformation,
      members: Members,
      overview: isShowThirdParty ? ThirdPartyServices : Overview,
      monitor: Monitor,
      log: Log,
      port: port,
      relation: relation,
      expansion: Expansion,
      environmentConfiguration: EnvironmentConfiguration,
      advancedSettings: advancedSettings,

      // KubeBlocks Component
      databaseOverview: DatabaseOverview,
      databaseExpansion: DatabaseExpansion,
      databaseBackup: DatabaseBackup,
    };
    if (CompluginList && CompluginList.length > 0) {
      CompluginList.forEach(item => {
        // rainbond-sourcescan 插件只在 service_source 为 source_code 时注册
        if (item.name === 'rainbond-sourcescan') {
          if (appDetail?.service?.service_source === 'source_code') {
            map[item.name] = ComponentPlugin;
          }
        } else {
          map[item.name] = ComponentPlugin;
        }
      })
    }
    if (method === 'vm') VM_WORKSPACE_TABS.forEach(tab => { map[tab.key] = VmComponentWorkspace; });
    const visibleTabList = method === 'vm' || tabsShow ? tabList : overviewTabs;
    const defaultTabKey = visibleTabList[0] && visibleTabList[0].key
      ? visibleTabList[0].key
      : 'overview';
    const currentActiveTab = visibleTabList.some(item => item.key === activeTab)
      ? activeTab
      : defaultTabKey;
    const Com = map[currentActiveTab];
    const abnormalGuide = this.getAbnormalGuideContext(currentActiveTab);
    const showAbnormalAgentGuide = shouldShowComponentAbnormalGuide({
      activeTab: currentActiveTab,
      status: status && status.status,
      agentEnabled: isRainbondInfoAgentEnabled(this.props.rainbondInfo),
      agentVisible: this.props.agentVisible,
      sessionAllows:
        !this.state.abnormalGuideDismissed &&
        canShowComponentGuide(abnormalGuide.userId, abnormalGuide.componentKey),
    });
    const refreshKey = globalUtil.getRefresh() || 'steady';
    const pendingMutationRefreshKey =
      this.props.pendingMutationRefreshKey || 'stable';
    const componentRenderKey = `${currentActiveTab}-${refreshKey}-${pendingMutationRefreshKey}`;
    const formItemLayout = {
      labelCol: {
        span: 1
      },
      wrapperCol: {
        span: 23
      }
    };
    const data = {
      appAlias: globalUtil.getSlidePanelComponentID(),
      regionName: globalUtil.getCurrRegionName(),
      teamName: globalUtil.getCurrTeamName(),
      type: currentActiveTab
    }
    
    return (
      <ResumeContext.Provider value={{ loadBuildState: this.loadDetail }}>
        <PageHeader
          action={action}
          {...this.props.pageHeader}
          title={this.renderTitle(componentName)}
          onTabChange={this.handleTabChange}
          tabActiveKey={currentActiveTab}
          tabList={visibleTabList}
          content={formatMessage({ id: 'versionUpdata_6_2.componentSettings.desc' })}
        />
        <AgentAbnormalGuideModal
          visible={showAbnormalAgentGuide}
          componentName={abnormalGuide.componentName}
          onTroubleshoot={() =>
            this.handleAgentTroubleshoot(currentActiveTab)
          }
          onSuppress={() => this.handleSuppressAgentGuide(currentActiveTab)}
        />
        {this.state.showMarketAppDetail && (
          <MarketAppDetailShow
            onOk={this.hideMarketAppDetail}
            onCancel={this.hideMarketAppDetail}
            app={this.state.showApp}
          />
        )}

        {promptModal && (
          <Modal
            title={<FormattedMessage id="componentOverview.promptModal.tips" />}
            visible={promptModal}
            className={styless.TelescopicModal}
            okButtonProps={{ 'data-testid': 'rbd-comp-action-confirm' }}
            onOk={this.handleJumpAgain}
            onCancel={this.handleOffHelpfulHints}
            confirmLoading={
              promptModal === 'restart'
                ? reStartLoading
                : promptModal === 'stop'
                  ? stopLoading
                  : promptModal === 'start'
                    ? startLoading
                    : promptModal === 'deploy'
                      ? deployLoading || deploySubmitting
                      : promptModal === 'rolling'
                        ? updateRollingLoading
                        : !promptModal
            }
          >
            <p style={{ textAlign: 'center' }}>
              <FormattedMessage id="componentOverview.promptModal.determine" />{codeObj[promptModal]}<FormattedMessage id="componentOverview.promptModal.Current" />
            </p>
          </Modal>
        )}
        <Modal
          title={[<span><FormattedMessage id="componentOverview.promptModal.Upgrade" /></span>]}
          className={styless.TelescopicModal}
          visible={this.state.visibleBuild}
          onOk={this.handleOkBuild}
          onCancel={this.handleCancelBuild}
          afterClose={() => {
            this.setState({ BuildList: [] });
          }}
          footer={
            BuildList && BuildList.length > 0 && isConstruct
              ? [
                <Button
                  onClick={() => {
                    this.handleCancelBuild();
                  }}
                >
                  <FormattedMessage id="componentOverview.promptModal.cancel" />
                </Button>,
                <Button
                  type="primary"
                  loading={deployLoading || deploySubmitting}
                  onClick={() => {
                    this.handleOkBuild('upgrade');
                  }}
                >
                  <FormattedMessage id="componentOverview.promptModal.build" />
                </Button>
              ]
              : isConstruct && [
                <Button
                  onClick={() => {
                    this.handleCancelBuild();
                  }}
                >
                  <FormattedMessage id="componentOverview.promptModal.cancel" />
                </Button>,
                <Button
                  type="primary"
                  loading={deployLoading || deploySubmitting}
                  onClick={() => {
                    this.handleOkBuild('build');
                  }}
                >
                  <FormattedMessage id="componentOverview.promptModal.Force_build" />
                </Button>
              ]
          }
        >
          <div>
            {BuildList && BuildList.length > 0 && isUpdate ? (
              <Form onSubmit={this.handleOkBuild}>
                <Alert
                  message={[
                    <span> <FormattedMessage id="componentOverview.promptModal.app" /></span>,
                    <a
                      onClick={() => {
                        this.hideMarketOpenAppDetail();
                      }}
                    >
                      {this.state.BuildText}
                    </a>,
                    <span><FormattedMessage id="componentOverview.promptModal.app_build" /></span>
                  ]}
                  type="success"
                  style={{ marginBottom: '5px' }}
                />
                <Form.Item {...formItemLayout} label="">
                  {getFieldDecorator('group_version', {
                    initialValue: BuildList[0],
                    rules: [{ required: true, message: formatMessage({ id: 'componentOverview.promptModal.choice' }) }]
                  })(
                    <RadioGroup>
                      {BuildList.map((item, index) => {
                        return (
                          <div>
                            <FormattedMessage id="componentOverview.promptModal.version" />&nbsp;
                            <Radio key={index} value={item}>
                              <a>{item}</a><FormattedMessage id="componentOverview.promptModal.updata" />
                            </Radio>
                          </div>
                        );
                      })}
                    </RadioGroup>
                  )}
                </Form.Item>
              </Form>
            ) : (
              <Alert
                message={<FormattedMessage id="componentOverview.promptModal.cloud" />}
                type="success"
                style={{ marginBottom: '5px' }}
              />
            )}
          </div>
        </Modal>
        <TransitionGroup
          style={{
            position: 'relative',
            width: '100%',
            height: 'calc(100% - 150px)',
            overflow: 'hidden'
          }}
        >
          <CSSTransition
            key={componentRenderKey}
            timeout={700}
            classNames="page-zoom"
            unmountOnExit
          >
            <div style={{
              width: '100%',
              height: '100%',
              overflow: 'auto',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none'
            }}>
              {Com ? (
                <Com
                  method={method}
                  groupDetail={groupDetail}
                  componentPermissions={permissions}
                  status={status}
                  ref={this.saveRef}
                  {...data}
                  {...this.props}
                  vmWorkspaceTab={method === 'vm' ? currentActiveTab : undefined}
                  vmWorkspacePlugins={method === 'vm' ? CompluginList : undefined}
                  pollingEnabled={pollingEnabled}
                  timers={pollingEnabled}
                  isSlidePanel={true}
                  submittedBuildTask={this.state.submittedBuildTask}
                  suppressAutoOpenLog={Boolean(this.state.manualBuildModal)}
                  showVersionsSignal={this.state.showVersionsSignal}
                  onConsumeShowVersions={() => this.setState({ showVersionsSignal: 0 })}
                  onNavigateBuildSource={this.handleNavigateBuildConfig}
                  onTriggerManualBuild={() => this.handleDeploy()}
                  isShowKubeBlocksComponent={this.state.isShowKubeBlocksComponent}
                  onshowDeployTips={msg => {
                    this.handleshowDeployTips(msg);
                  }}
                  onshowRestartTips={msg => {
                    this.handleshowRestartTips(msg);
                  }}
                  handleOperation={(msg, callback) => {
                    this.handleOperation(msg, callback);
                  }}
                  onChecked={this.handleChecked}
                  isShowUpdate={isShowUpdate}
                />
              ) : (
                <FormattedMessage id="componentOverview.promptModal.error" />
              )}
            </div>
          </CSSTransition>
        </TransitionGroup>


        {showDeleteApp && (
          <ConfirmModal
            onOk={this.handleDeleteApp}
            onCancel={this.cancelDeleteApp}
            loading={deleteAppLoading}
            title={<FormattedMessage id='confirmModal.assembly.delete.title' />}
            desc={<FormattedMessage id='confirmModal.assembly.delete.desc' />}
            subDesc={<FormattedMessage id='confirmModal.assembly.delete.subDesc' />}
          />
        )}
        {showEditName && (
          <EditName
            loading={editNameLoading}
            name={componentName}
            onOk={this.handleEditName}
            onCancel={this.hideEditName}
            title={<FormattedMessage id="componentOverview.EditName.title" />}
            k8sComponentName={k8sComponentName}
            isEditEnglishName={status.status}
          />
        )}
        {showMoveGroup && (
          <MoveGroup
            loading={moveGroupLoading}
            currGroup={group_id}
            groups={groups}
            onOk={this.handleMoveGroup}
            onCancel={this.hideMoveGroup}
          />
        )}
        {this.state.buildPreflightModal && (
          <Modal
            title="构建前配置提示"
            visible
            onCancel={() => this.setState({ buildPreflightModal: null })}
            footer={[
              <Button
                key="cancel"
                onClick={() => this.setState({ buildPreflightModal: null })}
              >
                取消
              </Button>,
              permissions && permissions.isSource !== false && (
                <Button
                  key="source"
                  onClick={() => {
                    this.setState({ buildPreflightModal: null });
                    this.handleNavigateBuildConfig('check_source');
                  }}
                >
                  检查构建源（高级 → 构建源）
                </Button>
              ),
              <Button
                key="proceed"
                type="primary"
                disabled={!this.state.buildPreflightModal.canProceed}
                onClick={() => this.handleDeploy('', { skipPreflight: true })}
              >
                继续构建
              </Button>
            ].filter(Boolean)}
          >
            {this.state.buildPreflightModal.items.map((item, idx) => (
              <Alert
                key={`${item.code || idx}`}
                type={item.level === 'error' ? 'error' : 'warning'}
                showIcon
                message={item.title}
                description={item.detail}
                style={{ marginBottom: idx < this.state.buildPreflightModal.items.length - 1 ? 10 : 0 }}
              />
            ))}
          </Modal>
        )}
        {this.state.manualBuildModal && (
          <LogShow
            title="构建过程"
            width="90%"
            EventID={this.state.manualBuildModal.eventId}
            showEventStream
            isBuildEvent
            buildContext={{
              teamName: globalUtil.getCurrTeamName(),
              serviceAlias: this.fetchParameter().app_alias,
              componentName:
                (appDetail && appDetail.service && appDetail.service.service_cname) ||
                this.fetchParameter().app_alias,
              serviceSource:
                appDetail && appDetail.service && appDetail.service.service_source,
              isSlidePanel: true,
              upgradeRequested: this.state.manualBuildModal.upgradeRequested,
              isHistorical: false,
              permissions: {
                isSource: permissions ? permissions.isSource !== false : true,
                isEnterpriseAdmin: Boolean(
                  this.props.currUser && this.props.currUser.is_enterprise_admin
                )
              },
              onNavigateConfig: this.handleNavigateBuildConfig,
              onNavigateVersions: this.handleNavigateVersions,
              onBuildStatusUpdate: bean => {
                if (
                  bean &&
                  this.state.submittedBuildTask &&
                  this.state.submittedBuildTask.eventId === bean.event_id
                ) {
                  this.setState(prev => ({
                    submittedBuildTask: {
                      ...prev.submittedBuildTask,
                      state: bean.state,
                      buildVersion: bean.build_version || prev.submittedBuildTask.buildVersion,
                      upgradeDispatchFailed: Boolean(bean.upgrade_dispatch_failed)
                    }
                  }));
                }
                if (bean && (bean.state === 'succeeded' || bean.state === 'failed')) {
                  const child = this.getChildCom();
                  if (child && child.onAction) {
                    child.onAction(bean);
                  }
                }
              }
            }}
            onOk={() => this.setState({ manualBuildModal: null })}
            onCancel={() => this.setState({ manualBuildModal: null })}
          />
        )}
      </ResumeContext.Provider>
    );
  }
}

@Form.create()
@connect(
  ({ teamControl, appControl }) => ({
    currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
    appDetail: appControl.appDetail,
  }),
  null,
  null,
  {
    pure: false,
    withRef: true
  }
)
export default class Index extends PureComponent {
  constructor(arg) {
    super(arg);
    this.id = '';
    this.state = {
      show: true,
    };
  }
  render() {
    return (
      <Main {...this.props} {...this.state} />
    )
  }
}
