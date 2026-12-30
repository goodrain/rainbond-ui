import { showComponentUpgradeFeedback } from '../../utils/componentUpgradeFeedback';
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
  Tag
} from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import PropTypes from 'prop-types';
import React, { Fragment, PureComponent } from 'react';
import ConfirmModal from '../../components/ConfirmModal';
import AgentAbnormalGuideModal from '../../components/AgentAbnormalGuideModal';
import styless from '../../components/CreateTeam/index.less';
import MarketAppDetailShow from '../../components/MarketAppDetailShow';
import VisitBtn from '../../components/VisitBtn';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import { getComponentBuildPreflight, rollback } from '../../services/app';
import appUtil from '../../utils/app';
import appStatusUtil from '../../utils/appStatus-util';
import ScrollerX from '../../components/ScrollerX';
import {
  createApp,
  createComponent,
  createEnterprise,
  createTeam
} from '../../utils/breadcrumb';
import globalUtil from '../../utils/global';
import roleUtil from '../../utils/newRole';
import userUtil from '../../utils/user';
import ConnectionInformation from './connectionInformation';
import DatabaseExpansion from './databaseExpansion';
import EnvironmentConfiguration from './environmentConfiguration';
import Expansion from './expansion';
import { canShowExpansionTab } from './expansionHelpers';
import styles from './Index.less';
import Log from './log';
import Members from './members';
import Mnt from './mnt';
import Monitor from './monitor';
import Overview from './overview';
import LogShow from './component/LogShow';
import {
  isEligibleManualBuildService,
  parseBuildPreflightResult,
  parseDeploySubmissionResult
} from './component/LogShow/buildFeedbackHelpers';
import Plugin from './plugin';
import Port from './port';
import Relation from './relation';
import Resource from './resource';
import Setting from './setting';
import ComponentPlugin from './componentPlugin'
import ThirdPartyServices from './ThirdPartyServices';
import PluginUtile from '../../utils/pulginUtils'
import { ResumeContext } from "./funContext";
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { resolveDeployErrorNotification } from './deployError';
import { getComponentPluginTabName, getVisibleComponentPlugins } from './componentPluginHelpers';
import { shouldShowGenericVisitAction, shouldShowWebTerminalAction } from './visitActionHelpers';
import { isRainbondInfoAgentEnabled } from '../../utils/agentVisibility';

const {
  shouldShowComponentAbnormalGuide,
} = require('./componentAbnormalGuide');
const {
  buildComponentGuideKey,
  canShowComponentGuide,
  markComponentGuideHandled,
  suppressAgentGuidesForLogin,
} = require('../../utils/agentGuideSession');
const {
  getComponentPollingDelay,
  isUnavailableComponentStatus,
  createComponentPollingGuard
} = require('./componentPolling');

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
  ({ user, appControl, global, teamControl, enterprise, agent, loading }) => ({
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
    pluginList: teamControl.pluginsList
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
      deploySubmitting: false,
      componentPermissions: this.props?.componentPermissions || {},
      abnormalGuideDismissed: false,
      submittedBuildTask: null,
      manualBuildModal: null,
      buildPreflightModal: null,
      showVersionsSignal: 0
    };
    this.deployRequestPending = false;
    this.destroy = false;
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
    this.handleTimers('timer', () => this.getStatus(true), 5000);
  }
  componentDidUpdate() {
    const identity = this.getPollingIdentity();
    if (identity !== this.pollingIdentity) {
      this.pollingIdentity = identity;
      this.pollingGuard.invalidate();
      this.closeTimer();
      this.statusPollFailures = 0;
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
    if (this.vmExportTimer) {
      clearTimeout(this.vmExportTimer);
      this.vmExportTimer = null;
    }
    this.destroy = true;
  }

  onDeleteApp = () => {
    this.setState({ showDeleteApp: true });
  };
  handlePermissions = (appDetail) => {
    const { currentTeamPermissionsInfo } = this.props;
    if (currentTeamPermissionsInfo && appDetail) {
      this.setState({
        componentPermissions: roleUtil.queryPermissionsInfo(currentTeamPermissionsInfo?.team, 'app_overview', `app_${appDetail?.service?.group_id}`)
      })
    }
  };

  getStatus = isCycle => {
    const { dispatch } = this.props;
    const { componentTimer, pageVisible } = this.state;
    const { team_name, app_alias } = this.fetchParameter();

    if (!app_alias || !componentTimer || !pageVisible) {
      return;
    }
    const request = this.pollingGuard.begin('status');
    if (!request) return;
    const shouldCycle = isCycle || componentTimer;
    this.closeTimer();

    dispatch({
      type: 'appControl/fetchComponentState',
      payload: {
        team_name,
        app_alias
      },
      callback: res => {
        if (!request.complete()) return;
        if (res && res.status_code === 200) {
          this.statusPollFailures = isUnavailableComponentStatus(res.bean && res.bean.status)
            ? this.statusPollFailures + 1 : 0;
          this.setState({ status: res.bean }, () => {
            if (shouldCycle && request.isCurrent()) {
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
        if (!request.complete()) return;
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

  handleVisibilityChange = () => {
    const pageVisible = !document.hidden;
    this.pollingEnabled = pageVisible && this.state.componentTimer;
    this.pollingGuard.invalidate();
    this.closeTimer();
    this.setState({ pageVisible }, () => {
      if (pageVisible && this.state.componentTimer) {
        this.statusPollFailures = 0;
        this.getStatus(true);
      }
    });
  };

  getPollingIdentity = () => {
    const { team_name, app_alias } = this.fetchParameter();
    return JSON.stringify([team_name, globalUtil.getCurrRegionName(), app_alias]);
  };

  handleTabChange = key => {
    const { dispatch } = this.props;
    const { app_alias } = this.fetchParameter();

    dispatch(
      routerRedux.push(`${this.fetchPrefixUrl()}apps/${globalUtil.getAppID()}?type=components&componentID=${app_alias}&tab=${key}`)
    );
  };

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
      componentAlias,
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

  closeTimer = () => {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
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
      group_id,
      serviceAlias
    } = this.fetchParameter();
    const prefixUrl = this.fetchPrefixUrl();

    if (!app_alias) {
      return;
    }

    dispatch({
      type: 'appControl/fetchDetail',
      payload: {
        team_name,
        app_alias
      },
      callback: appDetail => {
        this.handlePermissions(appDetail);
        this.fetchAppDetail();
        this.fetchPortsForCurrentComponent(app_alias);
        if (val) {
          this.loadBuildState(appDetail, val);
        } else {
          this.loadBuildState(appDetail);
        }
        if (appDetail.service.service_source) {
          this.setState({
            isShowThirdParty: appDetail.is_third ? appDetail.is_third : false,
            tabsShow: true,
          }, () => {
            this.setState({
              routerSwitch: false
            })
          });
        }
        if (
          !appUtil.isCreateComplete(appDetail) &&
          !appUtil.isMarketApp(appDetail) &&
          appDetail.service.extend_method !== 'kubeblocks_component'
        ) {
          if (
            appDetail.service &&
            appDetail.service.create_status === 'complete'
          ) {
            this.getStatus(false);
            setTimeout(() => {
              this.setState({
                routerSwitch: false
              })
            }, 100)
          } else if (!appUtil.isCreateFromCompose(appDetail)) {
            this.setState({
              routerSwitch: false
            })
            serviceAlias &&
              dispatch(
                routerRedux.replace(
                  `${prefixUrl}create/create-check/${serviceAlias}`
                )
              );
          } else {
            dispatch(
              routerRedux.replace(
                `${prefixUrl}create/create-compose-check/${group_id}/${appDetail.service.compose_id}`
              )
            );
          }
        } else {
          this.getStatus(false);
        }
      },
      handleError: data => {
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
    return {
      app_alias: match && match.params && match.params.appAlias,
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
  fetchAppDetail = () => {
    const { dispatch, appDetail } = this.props;
    const { team_name, region_name } = this.fetchParameter();
    const group_id = appDetail && appDetail.service && appDetail.service.group_id;
    dispatch({
      type: 'application/fetchGroupDetail',
      payload: {
        team_name,
        region_name,
        group_id: group_id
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
          dispatch(routerRedux.push(`${this.fetchPrefixUrl()}apps`));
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
    this.handleTabChange('resource');
  };

  handleNavigateVersions = () => {
    this.setState(prev => ({
      manualBuildModal: null,
      showVersionsSignal: prev.showVersionsSignal + 1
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
        is_upgrate: build_upgrade,
        service_source: appDetail && appDetail.service && appDetail.service.service_source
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
    this.pollingGuard.invalidate();
    if (!this.destroy) this.setState({ componentTimer: false });
    this.closeTimer();
  };
  openComponentTimer = () => {
    this.pollingGuard.invalidate();
    this.statusPollFailures = 0;
    this.pollingEnabled = this.state.pageVisible;
    this.setState({ componentTimer: true }, () => {
      if (this.state.pageVisible) {
        this.getStatus(true);
      }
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
          routerRedux.replace(`${this.fetchPrefixUrl()}apps/${group_id}`)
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
  handleOperation = state => {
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
        }
        this.handleOffHelpfulHints();
      },
      handleError: err => {
        notification.error({ message: err.data.msg_show });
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
    const { status, groupDetail, loadingDetail, componentPermissions, componentPermissions: { isRestart, isStop, isDelete, isEdit } } = this.state;
    const comName = JSON.parse(window.sessionStorage.getItem('name')) || '-';
    const isHelm =
      groupDetail && groupDetail.app_type && groupDetail.app_type === 'helm';
    const arch = appDetail.service && appDetail.service.arch
    return (
      <Fragment>
        <div style={{ display: 'flex' }}>
          <div style={{ marginTop: '3px' }}>
            {globalUtil.fetchSvg('component')}
          </div>
          <div style={{ marginLeft: '14px' }}>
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
            <div className={styles.content_Box}>
              {status && status.status && !appDetail.is_third && isRestart && !appStatusUtil.canStart(status) ? (
                <a
                  style={{
                    cursor: !appStatusUtil.canRestart(status)
                      ? 'no-drop'
                      : 'pointer'
                  }}
                  onClick={() => {
                    if (appStatusUtil.canRestart(status)) {
                      this.handleDropClick('restart');
                    }
                  }}
                >
                  {/* 重启 */}
                  <FormattedMessage id='componentOverview.header.left.reset' />
                </a>
              ) : isStop &&
                status &&
                status.status &&
                status.status === 'succeeded' ? (
                <a
                  onClick={() => {
                    this.handleDropClick('restart');
                  }}
                >
                  {/* 重启 */}
                  <FormattedMessage id='componentOverview.header.left.reset' />
                </a>
              ) : null}
              {status && status.status && !appDetail.is_third && isRestart && <Divider type="vertical" />}

              {status && status.status && isStop && !appStatusUtil.canStart(status) ? (
                <span>
                  <a
                    style={{
                      cursor: !appStatusUtil.canStop(status)
                        ? 'no-drop'
                        : 'pointer'
                    }}
                    onClick={() => {
                      if (appStatusUtil.canStop(status)) {
                        this.handleOpenHelpfulHints('stop');
                      }
                    }}
                  >
                    {/* 关闭 */}
                    <FormattedMessage id='componentOverview.header.left.turnoff' />
                  </a>
                  <Divider type="vertical" />
                </span>
              ) : isStop &&
                status &&
                status.status &&
                status.status === 'upgrade' ||
                status.status === 'succeeded' ? (
                <span>
                  <a
                    onClick={() => {
                      this.handleOpenHelpfulHints('stop');
                    }}
                  >
                    {/* 关闭 */}
                    <FormattedMessage id='componentOverview.header.left.turnoff' />
                  </a>
                  <Divider type="vertical" />
                </span>
              ) : null}

              {status && status.status && isEdit && !loadingDetail && !isHelm && (
                <a
                  onClick={() => {
                    this.handleDropClick('moveGroup');
                  }}
                  style={{
                    cursor: 'pointer'
                  }}
                >
                  {/* 修改所属应用 */}
                  <FormattedMessage id='componentOverview.header.left.edit' />
                </a>
              )}
              {status && status.status && isEdit && !loadingDetail && !isHelm && (
                <Divider type="vertical" />
              )}
              {status && status.status && isDelete && (
                (status.status === 'running' && appDetail?.service?.extend_method === 'cronjob') ?
                  <></>
                  :
                  <a
                    onClick={() => {
                      this.handleDropClick('deleteApp');
                    }}
                    style={{
                      cursor: 'pointer'
                    }}
                  >
                    {/* 删除 */}
                    <FormattedMessage id='componentOverview.header.left.delete' />
                  </a>
              )}
            </div>
          </div>
        </div>
      </Fragment>
    );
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
      gatewayTrafficTabVisible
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
      componentPermissions: {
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
        isOtherSetting,
      },
      componentPermissions,
      deploySubmitting,
    } = this.state;
    const { getFieldDecorator } = form;
    const pollingEnabled = componentTimer && pageVisible;
    const method = appDetail && appDetail.service && appDetail.service.extend_method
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
      return null;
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
        pollingEnabled={pollingEnabled}
        timers={pollingEnabled}
        btntype="primary"
        app_alias={appAlias}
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
      isShowKubeBlocksComponent: false
    });
    const action = (
      status && status.status &&
      <div>
        {isStart && !appStatusUtil.canStop(status) && (
          <Button
            disabled={!appStatusUtil.canStart(status)}
            onClick={() => {
              this.handleOpenHelpfulHints('start');
            }}
          >
            {/* 启动 */}
            <FormattedMessage id='componentOverview.header.right.start' />
          </Button>
        )}
        {
          method == 'vm' && ['running', 'paused'].includes(status.status) && (
            <Button onClick={this.handleVm}>{status.status == 'paused' ? "恢复" : '挂起'}</Button>
          )
        }
        {showWebTerminalAction &&
          <Button>
            <Link
              to={`${this.fetchPrefixUrl()}components/${serviceAlias}/webconsole`}
              target="_blank"
            >
              {/* Web终端 */}
              <FormattedMessage id='componentOverview.header.right.web' />
            </Link>
          </Button>
        }
        {method != 'vm' ? (
          isShowThirdParty ? (
            ''
          ) : this.state.BuildState && isConstruct ? (
            <Tooltip title={<FormattedMessage id='componentOverview.isShowThirdParty.New_version' />}>
              <Button
                onClick={this.handleOpenBuild}
                loading={buildInformationLoading}
              >
                <Badge
                  className={styles.badge}
                  status="success"
                  text=""
                  count={<FormattedMessage id='componentOverview.isShowThirdParty.updata' />}
                  title={<FormattedMessage id='componentOverview.isShowThirdParty.updata' />}
                />
                {/* 构建 */}
                <FormattedMessage id='componentOverview.header.right.build' />
              </Button>
            </Tooltip>
          ) : status && status.status === 'undeploy' && isConstruct ? (
            <Button
              onClick={this.handleOpenBuild}
              loading={buildInformationLoading}
            >
              {/* 构建 */}
              <FormattedMessage id='componentOverview.header.right.build' />
            </Button>
          ) : (
            isConstruct && (
              <Button
                onClick={this.handleOpenBuild}
                loading={buildInformationLoading}
              >
                {/* 构建 */}
                <FormattedMessage id='componentOverview.header.right.build' />
              </Button>
            )
          )
        ) : (
          ""
        )}
        {method != 'vm' ? (
          status.status === 'undeploy' ||
            status.status === 'closed' ||
            status.status === 'stopping' ||
            status.status === 'succeeded'
            ? ''
            : isUpdate && (
              <Button
                onClick={() => {
                  this.handleOpenHelpfulHints('rolling');
                }}
              >
                {upDataText}
              </Button>
            )
        ) : (
          ""
        )}
        {showGenericVisitAction && visitBtns}
      </div>
    );
    const tabs = [
      {
        key: 'overview',
        // tab: '总览',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.overview' })

      },
      {
        key: 'log',
        // tab: '日志',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.log' })
      }
    ];

    if (isTelescopic &&
      appDetail &&
      appDetail.service &&
      canShowExpansionTab(appDetail.service.extend_method)) {
      tabs.push({
        key: 'expansion',
        // tab: '伸缩',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.expansion' })
      });
    }
    if (isServiceMonitor && method != 'vm') {
      tabs.push({
        key: 'monitor',
        // tab: '监控',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.monitor' })
      });
    }

    if (isEnv) {
      tabs.push({
        key: 'environmentConfiguration',
        // tab: '环境配置',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.environmentConfiguration' })
      });
    }

    if (isRely) {
      tabs.push({
        key: 'relation',
        // tab: '依赖',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.relation' })
      });
    }

    if (isStorage) {
      tabs.push({
        key: 'mnt',
        // tab: '存储',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.mnt' })
      });
    }

    if (isPort) {
      tabs.push({
        key: 'port',
        // tab: '端口',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.port' })
      });
    }

    if (isPlugin && method != 'vm') {
      tabs.push({
        key: 'plugin',
        // tab: '插件',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.plugin' })
      });
    }

    if (isSource && method != 'vm') {
      tabs.push({
        key: 'resource',
        // tab: '构建源',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.resource' })
      });
    }

    if (isOtherSetting) {
      tabs.push({
        key: 'setting',
        // tab: '其他设置',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.setting' })
      });
    }
    if (CompluginList && CompluginList.length > 0) {
      CompluginList.forEach(item => {
        tabs.push({
          key: item.name,
          tab: getComponentPluginTabName(
            item,
            formatMessage({ id: 'componentOverview.body.tab.bar.monitor' }),
            formatMessage({ id: 'componentOverview.body.tab.bar.gatewayTraffic' })
          )
        });
      })
    }
    const tabList = isShowThirdParty
      ? [
        {
          key: 'thirdPartyServices',
          // tab: '总览',
          tab: formatMessage({ id: 'componentOverview.body.tab.bar.overview' })
        },
        {
          key: 'port',
          // tab: '端口',
          tab: formatMessage({ id: 'componentOverview.body.tab.bar.port' })
        },
        {
          key: 'connectionInformation',
          // tab: '连接信息',
          tab: formatMessage({ id: 'componentOverview.body.tab.bar.connectionInformation' })
        },
        {
          key: 'members',
          // tab: '更多设置',
          tab: formatMessage({ id: 'componentOverview.body.tab.bar.members' })
        }
      ]
      : tabs;
    const overviewTabs = [
      {
        key: 'overview',
        // tab: '总览',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.overview' })
      },
      {
        key: 'port',
        // tab: '端口',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.port' })
      },
      {
        key: 'connectionInformation',
        // tab: '连接信息',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.connectionInformation' })
      },
      {
        key: 'members',
        // tab: '更多设置',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.members' })
      }
    ]
    // const { service_source, language } = this.state;
    const map = {
      thirdPartyServices: ThirdPartyServices,
      connectionInformation: ConnectionInformation,
      members: Members,
      overview: isShowThirdParty ? ThirdPartyServices : Overview,
      monitor: Monitor,
      log: Log,
      expansion: method === 'kubeblocks_component' ? DatabaseExpansion : Expansion,
      environmentConfiguration: EnvironmentConfiguration,
      relation: Relation,
      mnt: Mnt,
      port: Port,
      plugin: Plugin,
      resource: Resource,
      setting: Setting,
    };
    if (CompluginList && CompluginList.length > 0) {
      CompluginList.forEach(item => {
        map[item.name] = ComponentPlugin
      })
    }
    let { type } = this.props.match.params;
    const visibleTabList = tabsShow ? tabList : overviewTabs;
    const defaultTabKey = visibleTabList[0] && visibleTabList[0].key
      ? visibleTabList[0].key
      : isShowThirdParty
        ? 'thirdPartyServices'
        : 'overview';

    if (!type) {
      type = defaultTabKey;
    }
    if (!visibleTabList.some(item => item.key === type)) {
      type = defaultTabKey;
    }
    const Com = map[type];
    const abnormalGuide = this.getAbnormalGuideContext(type);
    const showAbnormalAgentGuide = shouldShowComponentAbnormalGuide({
      activeTab: type,
      status: status && status.status,
      agentEnabled: isRainbondInfoAgentEnabled(this.props.rainbondInfo),
      agentVisible: this.props.agentVisible,
      sessionAllows:
        !this.state.abnormalGuideDismissed &&
        canShowComponentGuide(abnormalGuide.userId, abnormalGuide.componentKey),
    });
    const formItemLayout = {
      labelCol: {
        span: 1
      },
      wrapperCol: {
        span: 23
      }
    };
    let breadcrumbList = [];
    breadcrumbList = createComponent(
      createApp(
        createTeam(
          createEnterprise(breadcrumbList, currentEnterprise),
          currentTeam,
          currentRegionName
        ),
        currentTeam,
        currentRegionName,
        {
          appName,
          appID: group_id
        }
      ),
      currentTeam,
      currentRegionName,
      {
        componentName,
        componentID: serviceAlias
      }
    );
    return (
      <ResumeContext.Provider value={{ loadBuildState: this.loadDetail }}>
        <PageHeaderLayout
          breadcrumbList={breadcrumbList}
          action={action}
          title={this.renderTitle(componentName)}
          onTabChange={this.handleTabChange}
          tabActiveKey={type}
          tabList={visibleTabList}
        >
          <AgentAbnormalGuideModal
            visible={showAbnormalAgentGuide}
            componentName={abnormalGuide.componentName}
            onTroubleshoot={() => this.handleAgentTroubleshoot(type)}
            onSuppress={() => this.handleSuppressAgentGuide(type)}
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

          {Com ? (
            <Com
              method={method}
              groupDetail={groupDetail}
              // appPermissions={appPermissions}
              componentPermissions={componentPermissions}
              status={status}
              ref={this.saveRef}
              {...this.props.match.params}
              {...this.props}
              pollingEnabled={pollingEnabled}
              timers={pollingEnabled}
              isSlidePanel={false}
              submittedBuildTask={this.state.submittedBuildTask}
              suppressAutoOpenLog={Boolean(this.state.manualBuildModal)}
              showVersionsSignal={this.state.showVersionsSignal}
              onConsumeShowVersions={() => this.setState({ showVersionsSignal: 0 })}
              onNavigateBuildSource={this.handleNavigateBuildConfig}
              onTriggerManualBuild={() => this.handleDeploy()}
              onshowDeployTips={msg => {
                this.handleshowDeployTips(msg);
              }}
              onshowRestartTips={msg => {
                this.handleshowRestartTips(msg);
              }}
              onChecked={this.handleChecked}
            />
          ) : (
            <FormattedMessage id="componentOverview.promptModal.error" />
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
                componentPermissions && componentPermissions.isSource !== false && (
                  <Button
                    key="source"
                    onClick={() => {
                      this.setState({ buildPreflightModal: null });
                      this.handleNavigateBuildConfig('check_source');
                    }}
                  >
                    检查构建源（构建源）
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
                isSlidePanel: false,
                upgradeRequested: this.state.manualBuildModal.upgradeRequested,
                isHistorical: false,
                permissions: {
                  isSource: componentPermissions ? componentPermissions.isSource !== false : true,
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
        </PageHeaderLayout>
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
  getAlias = () => {
    return this.props.match.params.appAlias;
  };
  componentDidMount() {

  }
  flash = () => {
    this.setState(
      {
        show: false
      },
      () => {
        this.setState({ show: true });
      }
    );
  };
  render() {
    if (this.id !== this.getAlias()) {
      this.id = this.getAlias();
      this.flash();
    }
    if (!this.state.show) {
      return null;
    }
    return (
      <ScrollerX sm={1040}>
        <Main {...this.props} {...this.state}  />
      </ScrollerX>
    )
  }
}
