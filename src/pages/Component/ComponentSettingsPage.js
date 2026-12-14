/* eslint-disable no-nested-ternary */
import {
  Alert,
  Badge,
  Button,
  Form,
  Icon,
  Modal,
  notification,
  Popconfirm,
  Radio,
  Spin,
  Switch,
  Tag,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import React, { Fragment, PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import CodeBuildConfig from '../../components/CodeBuildConfig';
import MarketAppDetailShow from '../../components/MarketAppDetailShow';
import NoPermTip from '../../components/NoPermTip';
import { getKubernetes } from '../../services/app';
import appProbeUtil from '../../utils/appProbe-util';
import appStatusUtil from '../../utils/appStatus-util';
import appUtil from '../../utils/app';
import handleAPIError from '../../utils/error';
import globalUtil from '../../utils/global';
import { ResumeContext } from './funContext';
import Kubernetes from './kubernets';
import { shouldShowCodeBuildConfig } from './resourceHelpers';
import AutoDeploy from './setting/auto-deploy';
import ChangeBuildSource from './setting/edit-buildsource';
import EditHealthCheck from './setting/edit-health-check';
import Strategy from './strategy';
import styles from './ComponentSettingsPage.less';

const RadioGroup = Radio.Group;

@connect(
  ({ user, appControl, global }) => ({
    currUser: user.currentUser,
    startProbe: appControl.startProbe,
    ports: appControl.ports,
    baseInfo: appControl.baseInfo,
    appDetail: appControl.appDetail,
    rainbondInfo: global.rainbondInfo
  }),
  null,
  null,
  { withRef: true }
)
@Form.create()
export default class ComponentSettingsPage extends PureComponent {
  static contextType = ResumeContext;

  constructor(props) {
    super(props);
    this.unmounted = false;
    this.state = {
      buildSource: null,
      buildSourceLoading: false,
      buildSourceTimeout: false,
      runtimeInfo: '',
      k8sAttrNames: [],
      showChangeBuildSource: false,
      expandAutoDeploy: false,
      expandBuildParams: false,
      expandKubernetes: false,
      showMarketAppDetail: false,
      showApp: {},
      editStartHealth: null,
      probeSaving: false,
      visibleDeployTypeModal: false,
      deployTypeChanged: false,
      showDetectModal: false,
      detectStatus: '',
      detectServiceInfo: '',
      detectErrors: '',
      detectCheckUuid: '',
      codeLang: '',
      dockerfilePath: ''
    };
  }

  componentDidMount() {
    this.loadAllData();
  }

  componentDidUpdate(prevProps) {
    if (prevProps.appAlias !== this.props.appAlias && this.props.appAlias) {
      this.loadAllData();
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  loadAllData = () => {
    const { componentPermissions = {}, method, appDetail } = this.props;
    const currentMethod =
      method || (appDetail && appDetail.service && appDetail.service.extend_method);

    this.fetchBaseInfo();
    if (componentPermissions.isOtherSetting) {
      this.fetchStartProbe();
      this.fetchPorts();
      if (currentMethod !== 'vm') {
        this.fetchKubernetesSummary();
      }
    }
    if (componentPermissions.isSource && currentMethod !== 'vm') {
      this.loadBuildSourceInfo();
      this.getRuntimeInfo();
    }
  };

  getServiceAlias = () => {
    const { appAlias, appDetail } = this.props;
    return appAlias || (appDetail && appDetail.service && appDetail.service.service_alias) || '';
  };

  fetchBaseInfo = () => {
    const serviceAlias = this.getServiceAlias();
    if (!serviceAlias) return;
    this.props.dispatch({
      type: 'appControl/fetchBaseInfo',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: serviceAlias
      },
      handleError: err => handleAPIError(err)
    });
  };

  fetchPorts = () => {
    const serviceAlias = this.getServiceAlias();
    if (!serviceAlias) return;
    this.props.dispatch({
      type: 'appControl/fetchPorts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: serviceAlias
      },
      handleError: err => handleAPIError(err)
    });
  };

  fetchStartProbe = () => {
    const serviceAlias = this.getServiceAlias();
    if (!serviceAlias) return;
    this.props.dispatch({
      type: 'appControl/fetchStartProbe',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: serviceAlias
      },
      handleError: err => handleAPIError(err)
    });
  };

  loadBuildSourceInfo = () => {
    const serviceAlias = this.getServiceAlias();
    if (!serviceAlias) return;
    this.setState({ buildSourceLoading: true, buildSourceTimeout: false });
    this.props.dispatch({
      type: 'appControl/getAppBuidSource',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: serviceAlias
      },
      callback: data => {
        if (this.unmounted) return;
        this.setState({
          buildSourceLoading: false,
          buildSource: (data && data.bean) || null
        });
      },
      handleError: err => {
        if (this.unmounted) return;
        const isTimeout = Boolean(err && (err.code === 'ECONNABORTED' || err.status === 504));
        handleAPIError(err);
        this.setState({
          buildSourceLoading: false,
          buildSourceTimeout: isTimeout
        });
      }
    });
  };

  getRuntimeInfo = () => {
    const serviceAlias = this.getServiceAlias();
    if (!serviceAlias) return;
    this.props.dispatch({
      type: 'appControl/getRuntimeBuildInfo',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: serviceAlias
      },
      callback: data => {
        if (!this.unmounted && data) {
          this.setState({ runtimeInfo: data.bean || {} });
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  fetchKubernetesSummary = () => {
    const serviceAlias = this.getServiceAlias();
    if (!serviceAlias) return;
    getKubernetes({
      team_name: globalUtil.getCurrTeamName(),
      service_alias: serviceAlias
    })
      .then(res => {
        if (!this.unmounted && res && Array.isArray(res.list)) {
          const names = res.list
            .map(item => item && item.name)
            .filter(Boolean);
          this.setState({ k8sAttrNames: names });
        }
      })
      .catch(() => {
        // Keep summary silent on non-fatal permission/network issues
      });
  };

  handleBuildSourceChanged = () => {
    this.setState({ showChangeBuildSource: false });
    this.loadBuildSourceInfo();
    this.getRuntimeInfo();
    if (this.context && typeof this.context.loadBuildState === 'function') {
      this.context.loadBuildState(true);
    }
  };

  handleEditRuntime = build_env_dict => {
    const serviceAlias = this.getServiceAlias();
    this.props.dispatch({
      type: 'appControl/editRuntimeBuildInfo',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: serviceAlias,
        build_env_dict
      },
      callback: res => {
        if (res && res.status_code === 200) {
          notification.success({ message: formatMessage({ id: 'notification.success.modified' }) });
          this.getRuntimeInfo();
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleAutoUpgradeToggle = checked => {
    const { onChecked } = this.props;
    if (onChecked) {
      onChecked(checked);
      setTimeout(() => {
        if (!this.unmounted) {
          this.fetchBaseInfo();
        }
      }, 800);
    }
  };

  // --- Language re-detect ---
  startLanguageDetect = () => {
    const serviceAlias = this.getServiceAlias();
    this.setState({ showDetectModal: true, detectStatus: 'checking', detectErrors: '' });
    this.props.dispatch({
      type: 'appControl/putLanguage',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: serviceAlias
      },
      callback: res => {
        if (this.unmounted) return;
        const status = res?.bean?.create_status;
        this.setState(
          {
            detectStatus: status || 'checking',
            detectCheckUuid: res?.bean?.check_uuid || ''
          },
          () => {
            if (status === 'failure') {
              notification.warning({
                message: formatMessage({ id: 'notification.warn.update_language' })
              });
            } else {
              this.pollLanguageDetect();
            }
          }
        );
      },
      handleError: err => {
        handleAPIError(err);
        if (!this.unmounted) {
          this.setState({ detectStatus: 'failure' });
        }
      }
    });
  };

  pollLanguageDetect = () => {
    const serviceAlias = this.getServiceAlias();
    const { detectCheckUuid } = this.state;
    this.props.dispatch({
      type: 'appControl/getLanguage',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        service_alias: serviceAlias,
        check_uuid: detectCheckUuid
      },
      callback: res => {
        if (this.unmounted) return;
        if (res && res.status_code === 200) {
          const checkStatus = res.bean?.check_status;
          if (checkStatus !== 'success' && checkStatus !== 'failure') {
            setTimeout(() => {
              if (!this.unmounted && this.state.showDetectModal) {
                this.pollLanguageDetect();
              }
            }, 3000);
          } else {
            let codeLang = '';
            let dockerfilePath = '';
            if (Array.isArray(res.bean?.service_info)) {
              res.bean.service_info.forEach(item => {
                if (item.type === 'language' && checkStatus !== 'failure') {
                  codeLang = (item.value || '').split(',')[0] || '';
                }
                if (item.type === 'dockerfiles' && checkStatus !== 'failure' && item.value?.length > 0) {
                  dockerfilePath = item.value[0];
                }
              });
            }
            this.loadBuildSourceInfo();
            this.setState({
              detectStatus: checkStatus,
              detectServiceInfo: res.bean?.service_info || [],
              detectErrors: res.bean?.error_infos || [],
              codeLang,
              dockerfilePath
            });
          }
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  confirmDetectedLanguage = () => {
    const serviceAlias = this.getServiceAlias();
    const { codeLang, dockerfilePath } = this.state;
    this.props.dispatch({
      type: 'createApp/updateCustomLanguage',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_id: serviceAlias,
        lang: codeLang,
        dockerfile_path: dockerfilePath
      },
      callback: () => {
        this.loadBuildSourceInfo();
        this.setState({ showDetectModal: false, detectStatus: '' });
      },
      handleError: err => handleAPIError(err)
    });
  };

  // --- Deploy type ---
  openDeployTypeModal = () => {
    if (appStatusUtil.canVisit(this.props.status)) {
      notification.warning({
        message: formatMessage({ id: 'notification.warn.assembly_close' })
      });
      return;
    }
    this.setState({ visibleDeployTypeModal: true, deployTypeChanged: false });
  };

  handleDeployTypeSubmit = () => {
    const { dispatch, form } = this.props;
    const serviceAlias = this.getServiceAlias();
    form.validateFields((err, values) => {
      if (err) return;
      dispatch({
        type: 'appControl/updateComponentDeployType',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: serviceAlias,
          extend_method: values.extend_method
        },
        callback: data => {
          if (data) {
            notification.success({
              message: data.msg_show || formatMessage({ id: 'notification.success.modified' })
            });
            this.setState(
              { visibleDeployTypeModal: false, deployTypeChanged: false },
              () => {
                this.fetchBaseInfo();
                dispatch({
                  type: 'appControl/fetchDetail',
                  payload: {
                    team_name: globalUtil.getCurrTeamName(),
                    app_alias: serviceAlias
                  }
                });
              }
            );
          }
        },
        handleError: error => handleAPIError(error)
      });
    });
  };

  // --- Health probe ---
  handleProbeToggle = isUsed => {
    const { dispatch, startProbe } = this.props;
    const serviceAlias = this.getServiceAlias();
    dispatch({
      type: 'appControl/editStartProbe',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: serviceAlias,
        ...startProbe,
        is_used: isUsed
      },
      callback: res => {
        if (res?.status_code === 200) {
          this.fetchStartProbe();
          notification.success({
            message: formatMessage({
              id: isUsed
                ? 'notification.success.assembly_start'
                : 'notification.success.assembly_disable'
            })
          });
        }
      },
      handleError: err => handleAPIError(err)
    });
  };

  handleEditHealth = vals => {
    const { dispatch, startProbe } = this.props;
    const { editStartHealth } = this.state;
    const serviceAlias = this.getServiceAlias();
    this.setState({ probeSaving: true });

    if (appProbeUtil.isStartProbeUsed(editStartHealth)) {
      dispatch({
        type: 'appControl/editStartProbe',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: serviceAlias,
          ...vals,
          old_mode: startProbe.mode
        },
        callback: res => {
          if (res?.status_code === 200) {
            this.setState({ editStartHealth: null, probeSaving: false });
            this.fetchStartProbe();
            notification.success({
              message: formatMessage({ id: 'notification.success.assembly_edit' })
            });
          }
        },
        handleError: err => {
          this.setState({ probeSaving: false });
          handleAPIError(err);
        }
      });
    } else {
      dispatch({
        type: 'appControl/addStartProbe',
        payload: {
          team_name: globalUtil.getCurrTeamName(),
          app_alias: serviceAlias,
          ...vals
        },
        callback: res => {
          if (res?.status_code === 200) {
            this.setState({ editStartHealth: null, probeSaving: false });
            this.fetchStartProbe();
            notification.success({ message: formatMessage({ id: 'notification.success.add' }) });
            notification.info({ message: formatMessage({ id: 'notification.hint.need_updata' }) });
          }
        },
        handleError: err => {
          this.setState({ probeSaving: false });
          handleAPIError(err);
        }
      });
    }
  };

  renderSourceStrip = () => {
    const { appDetail } = this.props;
    const { buildSource, buildSourceLoading, buildSourceTimeout } = this.state;
    const arch = appDetail?.service?.arch;

    if (buildSourceLoading) {
      return (
        <div className={styles.sourceBox} style={{ justifyContent: 'center', padding: '24px 16px' }}>
          <Spin size="small" tip={formatMessage({ id: 'componentOverview.body.Resource.loading' })} />
        </div>
      );
    }

    if (buildSourceTimeout) {
      return (
        <div style={{ margin: '16px 0' }}>
          <Alert
            type="warning"
            showIcon
            message={formatMessage({ id: 'componentOverview.body.Resource.timeout.title' })}
            description={formatMessage({ id: 'componentOverview.body.Resource.timeout.desc' })}
            action={
              <Button size="small" onClick={this.loadBuildSourceInfo}>
                {formatMessage({ id: 'componentOverview.body.Resource.timeout.retry' })}
              </Button>
            }
          />
        </div>
      );
    }

    if (!buildSource) {
      return null;
    }

    const sourceTypeLabel = appUtil.getCreateTypeCNByBuildSource(buildSource);
    const isImage = appUtil.isImageAppByBuildSource(buildSource);
    const isCode = appUtil.isCodeAppByBuildSource(buildSource);
    const isMarket = appUtil.isMarketAppByBuildSource(buildSource);
    const isUpload = appUtil.isUploadFilesAppSource(buildSource);

    let primaryTarget = '-';
    if (isImage) {
      primaryTarget = buildSource.image || '-';
    } else if (isCode) {
      primaryTarget = buildSource.git_url || '-';
    } else if (isMarket) {
      primaryTarget = `${buildSource.rain_app_name || '-'} ${buildSource.version ? `(${buildSource.version})` : ''}`;
    } else if (isUpload) {
      primaryTarget = buildSource.package_name || '-';
    }

    return (
      <div className={styles.sourceBox}>
        <div className={styles.sourceMain}>
          <div className={styles.sourceMetaRow}>
            <Tag color="blue" style={{ marginRight: 0 }}>
              {sourceTypeLabel}
            </Tag>
            {arch ? <Tag style={{ marginRight: 0 }}>{arch}</Tag> : null}
            {isCode && buildSource.code_version ? (
              <Tag color="geekblue" style={{ marginRight: 0 }}>
                <Icon type="branches" style={{ marginRight: 4 }} />
                {buildSource.code_version}
              </Tag>
            ) : null}
            {(isCode || isUpload) && buildSource.language ? (
              <Tag color="cyan" style={{ marginRight: 0 }}>
                {buildSource.language}
              </Tag>
            ) : null}
          </div>

          <div className={styles.sourceTarget}>
            {isCode && buildSource.git_url ? (
              <a href={buildSource.git_url} target="_blank" rel="noopener noreferrer">
                {primaryTarget}
              </a>
            ) : (
              primaryTarget
            )}
          </div>

          <div className={styles.sourceSubLine}>
            {isImage && buildSource.cmd ? (
              <span>
                {formatMessage({ id: 'componentOverview.body.settings.startCmd' })}:{' '}
                <span className={styles.monoCode}>{buildSource.cmd}</span>
              </span>
            ) : null}
            {isCode && buildSource.dockerfile ? (
              <span>
                Dockerfile: <span className={styles.monoCode}>{buildSource.dockerfile}</span>
              </span>
            ) : null}
          </div>
        </div>

        <div className={styles.sourceActions}>
          {(isCode || isUpload) && (
            <Button size="small" onClick={this.startLanguageDetect}>
              <FormattedMessage id="componentOverview.body.Resource.Retest" />
            </Button>
          )}
          {isMarket && buildSource.app_detail_url && (
            <Button
              size="small"
              onClick={() =>
                this.setState({
                  showMarketAppDetail: true,
                  showApp: {
                    app_name: buildSource.rain_app_name,
                    version: buildSource.version,
                    details: buildSource.details
                  }
                })
              }
            >
              {formatMessage({ id: 'componentOverview.body.settings.viewTemplate' })}
            </Button>
          )}
        </div>
      </div>
    );
  };

  render() {
    const {
      componentPermissions = {},
      appDetail,
      baseInfo = {},
      startProbe = {},
      ports = [],
      currUser,
      rainbondInfo,
      method,
      form
    } = this.props;
    const { isSource, isOtherSetting } = componentPermissions;
    const {
      buildSource,
      runtimeInfo,
      k8sAttrNames,
      showChangeBuildSource,
      expandAutoDeploy,
      expandBuildParams,
      expandKubernetes,
      showMarketAppDetail,
      showApp,
      editStartHealth,
      probeSaving,
      visibleDeployTypeModal,
      deployTypeChanged,
      showDetectModal,
      detectStatus,
      detectServiceInfo,
      detectErrors
    } = this.state;

    if (!isSource && !isOtherSetting) {
      return <NoPermTip />;
    }

    const currentMethod =
      method || (appDetail && appDetail.service && appDetail.service.extend_method);
    const isVM = currentMethod === 'vm';
    const showBuildSection = Boolean(isSource && !isVM);
    const showRuntimeSection = Boolean(isOtherSetting);
    const showKubernetesSection = Boolean(
      isOtherSetting &&
        !isVM &&
        (currUser?.is_enterprise_admin || !rainbondInfo?.security_restrictions?.enable)
    );
    const languageType = (buildSource && buildSource.language) || '';
    const canShowBuildParams = shouldShowCodeBuildConfig({
      buildSource,
      languageType,
      runtimeInfo
    });

    const extendMethod = baseInfo.extend_method || currentMethod || 'stateless_multiple';
    const hasProbe = Boolean(startProbe && Object.keys(startProbe).length > 0 && appProbeUtil.isStartProbeUsed(startProbe));
    const probeEnabled = hasProbe && appProbeUtil.isStartProbeStart(startProbe);
    const serviceAlias = this.getServiceAlias();
    const { getFieldDecorator } = form;

    return (
      <Fragment>
        <div className={styles.settingsRoot}>
          {showBuildSection && (
            <section className={styles.sectionGroup}>
              <div className={styles.groupHeader}>
                <div className={styles.groupTitleWrap}>
                  <span className={styles.groupAccent} />
                  <h3 className={styles.groupTitle}>
                    {formatMessage({ id: 'componentOverview.body.settings.buildDeliveryTitle' })}
                  </h3>
                </div>
                <Button
                  size="small"
                  icon="form"
                  onClick={() => this.setState({ showChangeBuildSource: true })}
                >
                  <FormattedMessage id="componentOverview.body.Resource.change" />
                </Button>
              </div>

              <div className={styles.sectionCard}>
                <div className={styles.sectionBody}>
                {this.renderSourceStrip()}

                {typeof baseInfo.build_upgrade === 'boolean' && (
                  <div className={styles.settingRow}>
                    <div className={styles.settingInfo}>
                      <div className={styles.settingLabel}>
                        <FormattedMessage id="componentOverview.body.setting.upgrade" />
                        <Tooltip title={formatMessage({ id: 'componentOverview.body.settings.autoUpgradeDesc' })}>
                          <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                        </Tooltip>
                      </div>
                    </div>
                    <div className={styles.settingControl}>
                      <Switch
                        checked={baseInfo.build_upgrade}
                        onChange={this.handleAutoUpgradeToggle}
                      />
                    </div>
                  </div>
                )}

                {buildSource && (
                  <Fragment>
                    <div className={styles.settingRow}>
                      <div className={styles.settingInfo}>
                        <div className={styles.settingLabel}>
                          <span>{formatMessage({ id: 'componentOverview.body.settings.autoDeploy' })}</span>
                          <Tooltip title={formatMessage({ id: 'componentOverview.body.settings.autoDeployDesc' })}>
                            <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                          </Tooltip>
                        </div>
                      </div>
                      <div className={styles.settingControl}>
                        <Button
                          size="small"
                          onClick={() =>
                            this.setState(prev => ({ expandAutoDeploy: !prev.expandAutoDeploy }))
                          }
                        >
                          {formatMessage({
                            id: expandAutoDeploy
                              ? 'componentOverview.body.settings.collapse'
                              : 'componentOverview.body.settings.configure'
                          })}{' '}
                          <Icon type={expandAutoDeploy ? 'up' : 'down'} />
                        </Button>
                      </div>
                    </div>
                    {expandAutoDeploy && (
                      <div className={styles.inlinePanel}>
                        <AutoDeploy
                          app={appDetail}
                          service_source={appUtil.getCreateTypeCNByBuildSource(buildSource)}
                        />
                      </div>
                    )}
                  </Fragment>
                )}

                {canShowBuildParams && (
                  <Fragment>
                    <div className={styles.settingRow}>
                      <div className={styles.settingInfo}>
                        <div className={styles.settingLabel}>
                          <span>{formatMessage({ id: 'componentOverview.body.settings.buildParams' })}</span>
                          <Tooltip title={formatMessage({ id: 'componentOverview.body.settings.buildParamsDesc' })}>
                            <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                          </Tooltip>
                        </div>
                      </div>
                      <div className={styles.settingControl}>
                        <Button
                          size="small"
                          onClick={() =>
                            this.setState(prev => ({ expandBuildParams: !prev.expandBuildParams }))
                          }
                        >
                          {formatMessage({
                            id: expandBuildParams
                              ? 'componentOverview.body.settings.collapse'
                              : 'componentOverview.body.settings.configure'
                          })}{' '}
                          <Icon type={expandBuildParams ? 'up' : 'down'} />
                        </Button>
                      </div>
                    </div>
                    {expandBuildParams && (
                      <div className={styles.inlinePanel}>
                        <CodeBuildConfig
                          appDetail={appDetail}
                          buildSource={buildSource}
                          onSubmit={this.handleEditRuntime}
                          language={languageType}
                          runtimeInfo={runtimeInfo}
                        />
                      </div>
                    )}
                  </Fragment>
                )}
                </div>
              </div>
            </section>
          )}

          {showRuntimeSection && (
            <section className={styles.sectionGroup}>
              <div className={styles.groupHeader}>
                <div className={styles.groupTitleWrap}>
                  <span className={styles.groupAccent} />
                  <h3 className={styles.groupTitle}>
                    {formatMessage({ id: 'componentOverview.body.settings.runtimeHealthTitle' })}
                  </h3>
                </div>
              </div>

              <div className={styles.sectionCard}>
                <div className={styles.sectionBody}>
                  <div className={`${styles.settingRow} ${styles.settingRowFirst}`}>
                    <div className={styles.settingInfo}>
                      <div className={styles.settingLabel}>
                        <span>
                          <FormattedMessage id="componentOverview.body.setting.type" />
                        </span>
                        <Tooltip title={formatMessage({ id: 'componentOverview.body.settings.deployTypeDesc' })}>
                          <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                        </Tooltip>
                        <Tag color="geekblue" style={{ marginRight: 0 }}>
                          {isVM
                            ? formatMessage({ id: 'Vm.createVm.vm' })
                            : globalUtil.getComponentType(extendMethod)}
                        </Tag>
                        {baseInfo.create_time ? (
                          <span style={{ fontSize: 12, fontWeight: 400, color: '#94a3b8' }}>
                            {baseInfo.create_time}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className={styles.settingControl}>
                      {!isVM && (
                        <Button size="small" onClick={this.openDeployTypeModal}>
                          <FormattedMessage id="componentOverview.body.setting.change" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className={styles.settingRow}>
                    <div className={styles.settingInfo}>
                      <div className={styles.settingLabel}>
                        <span>
                          <FormattedMessage id="componentOverview.body.setting.health" />
                        </span>
                        <Tooltip title={formatMessage({ id: 'componentOverview.body.settings.probeEmptyDesc' })}>
                          <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                        </Tooltip>
                        {hasProbe ? (
                          <Badge
                            status={probeEnabled ? 'success' : 'default'}
                            text={formatMessage({
                              id: probeEnabled
                                ? 'componentOverview.body.setting.Enabled'
                                : 'componentOverview.body.setting.disabled'
                            })}
                          />
                        ) : (
                          <Tag style={{ marginRight: 0 }}>
                            <FormattedMessage id="componentOverview.body.setting.Not_set" />
                          </Tag>
                        )}
                      </div>
                      {hasProbe && (
                        <div className={styles.probeSummary}>
                          {startProbe.scheme ? (
                            <span className={styles.monoCode}>
                              {String(startProbe.scheme).toUpperCase()}
                              {startProbe.port ? ` :${startProbe.port}` : ''}
                              {startProbe.path ? startProbe.path : ''}
                            </span>
                          ) : null}
                          <span>
                            {startProbe.mode === 'readiness'
                              ? formatMessage({ id: 'componentOverview.body.setting.OfflineOffline' })
                              : startProbe.mode === 'liveness'
                                ? formatMessage({ id: 'componentOverview.body.setting.restart' })
                                : ''}
                          </span>
                        </div>
                      )}
                    </div>

                  <div className={styles.settingControl}>
                    {hasProbe && (
                      <Switch
                        size="small"
                        checked={probeEnabled}
                        onChange={this.handleProbeToggle}
                      />
                    )}
                    <Button
                      size="small"
                      type={hasProbe ? 'default' : 'primary'}
                      ghost={!hasProbe}
                      data-testid="rbd-probe-set-btn"
                      onClick={() => this.setState({ editStartHealth: startProbe || {} })}
                    >
                      {hasProbe ? (
                        <FormattedMessage id="componentOverview.body.setting.edit" />
                      ) : (
                        <FormattedMessage id="componentOverview.body.setting.set" />
                      )}
                    </Button>
                  </div>
                </div>
                </div>
              </div>
            </section>
          )}

          {(currentMethod === 'job' || currentMethod === 'cronjob') && (
            <Strategy extend_method={currentMethod} service_alias={serviceAlias} />
          )}

          {showKubernetesSection && (
            <section className={styles.sectionGroup}>
              <div className={styles.groupHeader}>
                <div>
                  <div className={styles.groupTitleWrap}>
                    <span className={styles.groupAccent} />
                    <h3 className={styles.groupTitle}>
                      {formatMessage({ id: 'componentOverview.body.settings.advancedGroupTitle' })}
                    </h3>
                  </div>
                </div>
              </div>

              <div className={styles.sectionCard}>
                <div className={styles.sectionBody}>
                <div className={`${styles.settingRow} ${styles.settingRowFirst}`}>
                  <div className={styles.settingInfo}>
                    <div className={styles.settingLabel}>
                      <span>{formatMessage({ id: 'componentOverview.body.settings.kubernetesShort' })}</span>
                      <Tooltip title={formatMessage({ id: 'componentOverview.body.settings.k8sDesc' })}>
                        <Icon type="question-circle" style={{ color: '#94a3b8', fontSize: 13 }} />
                      </Tooltip>
                      {k8sAttrNames.length > 0 && (
                        <Tag color="blue" style={{ marginRight: 0 }}>
                          {formatMessage(
                            { id: 'componentOverview.body.settings.k8sConfiguredCount' },
                            { count: k8sAttrNames.length }
                          )}
                        </Tag>
                      )}
                    </div>
                    {k8sAttrNames.length > 0 && (
                      <div className={styles.attrChips}>
                        {k8sAttrNames.map(name => (
                          <span key={name} className={styles.attrChip}>
                            {name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className={styles.settingControl}>
                    <Button
                      size="small"
                      onClick={() =>
                        this.setState(
                          prev => ({ expandKubernetes: !prev.expandKubernetes }),
                          () => {
                            if (!this.state.expandKubernetes) {
                              this.fetchKubernetesSummary();
                            }
                          }
                        )
                      }
                    >
                      {formatMessage({
                        id: expandKubernetes
                          ? 'componentOverview.body.settings.collapse'
                          : 'componentOverview.body.settings.manageAttrs'
                      })}{' '}
                      <Icon type={expandKubernetes ? 'up' : 'down'} />
                    </Button>
                  </div>
                </div>
                {expandKubernetes && (
                  <div className={styles.inlinePanel}>
                    <Kubernetes
                      embedded
                      service_alias={serviceAlias}
                      extend_method={currentMethod}
                      onAttributesChange={names => this.setState({ k8sAttrNames: names || [] })}
                    />
                  </div>
                )}
                </div>
              </div>
            </section>
          )}
        </div>

        {showChangeBuildSource && (
          <ChangeBuildSource
            onOk={this.handleBuildSourceChanged}
            buildSource={buildSource}
            appAlias={serviceAlias}
            archInfo={appDetail?.service?.arch}
            title={<FormattedMessage id="componentOverview.body.Resource.Change_component_build_source" />}
            onCancel={() => this.setState({ showChangeBuildSource: false })}
          />
        )}

        {editStartHealth && (
          <EditHealthCheck
            ports={ports}
            onOk={this.handleEditHealth}
            title={<FormattedMessage id="componentOverview.body.setting.health" />}
            data={editStartHealth}
            onCancel={() => this.setState({ editStartHealth: null, probeSaving: false })}
            loading={probeSaving}
          />
        )}

        {showMarketAppDetail && (
          <MarketAppDetailShow
            onOk={() => this.setState({ showMarketAppDetail: false, showApp: {} })}
            onCancel={() => this.setState({ showMarketAppDetail: false, showApp: {} })}
            app={showApp}
          />
        )}

        {visibleDeployTypeModal && (
          <Modal
            title={<FormattedMessage id="componentOverview.body.setting.deployment" />}
            visible={visibleDeployTypeModal}
            width={600}
            onCancel={() => this.setState({ visibleDeployTypeModal: false, deployTypeChanged: false })}
            footer={
              deployTypeChanged
                ? [
                    <Popconfirm
                      key="confirm"
                      title={<FormattedMessage id="componentOverview.body.setting.Modify" />}
                      onConfirm={this.handleDeployTypeSubmit}
                      onCancel={() =>
                        this.setState({ visibleDeployTypeModal: false, deployTypeChanged: false })
                      }
                      okText="Yes"
                      cancelText="No"
                    >
                      <Button type="primary">
                        <FormattedMessage id="componentOverview.body.setting.determine" />
                      </Button>
                    </Popconfirm>,
                    <Button
                      key="cancel"
                      onClick={() =>
                        this.setState({ visibleDeployTypeModal: false, deployTypeChanged: false })
                      }
                    >
                      <FormattedMessage id="componentOverview.body.setting.cancel" />
                    </Button>
                  ]
                : [
                    <Button
                      key="ok"
                      type="primary"
                      onClick={() =>
                        this.setState({ visibleDeployTypeModal: false, deployTypeChanged: false })
                      }
                    >
                      <FormattedMessage id="componentOverview.body.setting.determine" />
                    </Button>,
                    <Button
                      key="cancel"
                      onClick={() =>
                        this.setState({ visibleDeployTypeModal: false, deployTypeChanged: false })
                      }
                    >
                      <FormattedMessage id="componentOverview.body.setting.cancel" />
                    </Button>
                  ]
            }
          >
            <Form.Item>
              {getFieldDecorator('extend_method', {
                initialValue: extendMethod,
                rules: [
                  {
                    required: true,
                    message: formatMessage({ id: 'componentOverview.body.setting.select' })
                  }
                ]
              })(
                <RadioGroup
                  onChange={e => this.setState({ deployTypeChanged: e.target.value !== extendMethod })}
                >
                  {globalUtil.getSupportComponentTyps(false).map(item => (
                    <div key={item.type}>
                      <Radio style={{ display: 'block', height: '30px', lineHeight: '30px' }} value={item.type}>
                        {item.name}
                      </Radio>
                      <p style={{ color: '#999999', paddingLeft: '26px' }}>{item.desc}</p>
                    </div>
                  ))}
                </RadioGroup>
              )}
            </Form.Item>
          </Modal>
        )}

        {showDetectModal && (
          <Modal
            centered
            visible={showDetectModal}
            title={<FormattedMessage id="componentOverview.body.Resource.Retest" />}
            onCancel={() => this.setState({ showDetectModal: false, detectStatus: '' })}
            footer={
              detectStatus === 'success'
                ? [
                    <Button
                      key="cancel"
                      onClick={() => this.setState({ showDetectModal: false, detectStatus: '' })}
                    >
                      <FormattedMessage id="componentOverview.body.Resource.close" />
                    </Button>,
                    <Button key="confirm" type="primary" onClick={this.confirmDetectedLanguage}>
                      <FormattedMessage id="componentOverview.body.Resource.confirm" />
                    </Button>
                  ]
                : [
                    <Button
                      key="close"
                      onClick={() => this.setState({ showDetectModal: false, detectStatus: '' })}
                    >
                      <FormattedMessage id="componentOverview.body.Resource.close" />
                    </Button>
                  ]
            }
          >
            {detectStatus === 'checking' || detectStatus === 'complete' ? (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <Spin />
                <p style={{ marginTop: 12 }}>
                  <FormattedMessage id="componentOverview.body.Resource.Testing" />
                </p>
              </div>
            ) : detectStatus === 'success' ? (
              <div>
                <p style={{ textAlign: 'center', color: '#28cb75', fontSize: 32 }}>
                  <Icon type="check-circle-o" />
                </p>
                {Array.isArray(detectServiceInfo) &&
                  detectServiceInfo.map((item, idx) => (
                    <p key={idx} style={{ textAlign: 'center' }}>
                      {item.key}: {Array.isArray(item.value) ? item.value.join(', ') : item.value}
                    </p>
                  ))}
              </div>
            ) : (
              <div>
                <p style={{ textAlign: 'center', color: '#f5222d', fontSize: 32 }}>
                  <Icon type="close-circle-o" />
                </p>
                {Array.isArray(detectErrors) &&
                  detectErrors.map((item, idx) => (
                    <p key={idx} style={{ textAlign: 'center' }}>
                      {item.error_info || ''} {item.solve_advice || ''}
                    </p>
                  ))}
              </div>
            )}
          </Modal>
        )}
      </Fragment>
    );
  }
}
