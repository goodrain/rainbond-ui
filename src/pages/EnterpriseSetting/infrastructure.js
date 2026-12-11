/* eslint-disable camelcase */
/* eslint-disable no-nested-ternary */
/* eslint-disable no-unused-expressions */
import { Icon, Modal, notification, Spin, Switch } from 'antd';
import { connect } from 'dva';
import React, { Fragment, PureComponent } from 'react';
import ConfirmModal from '../../components/ConfirmModal';
import ImageHubForm from '../../components/ImageHubForm';
import ImageWarehouse from './imageWarehouse';
import SmsConfigForm from '../../components/SmsConfigForm';
import ScrollerX from '../../components/ScrollerX';
import rainbondUtil from '../../utils/rainbond';
import styles from './index.less';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import EnterprisePluginsPage from '../../components/EnterprisePluginsPage';
import OauthTable from './oauthTable';

@connect(({ loading, global }) => ({
  rainbondInfo: global.rainbondInfo,
  enterprise: global.enterprise,
  isRegist: global.isRegist,
  oauthLongin: loading.effects['global/creatOauth'],
  imageHubLongin: loading.effects['global/editImageHub'],
  smsConfigLoading: loading.effects['global/updateSmsConfig'],
  resourceViewUpdating: loading.effects['global/updatePlatformSettings'],
}))
class Infrastructure extends PureComponent {
  constructor(props) {
    super(props);
    const { enterprise } = this.props;
    this.state = {
      enterpriseAdminLoading: false,
      showDeleteDomain: false,
      closeImageHub: false,
      openImageHub: false,
      israinbondTird: rainbondUtil.OauthEnterpriseEnable(enterprise),
      isEnableAppstoreImageHub: rainbondUtil.isEnableAppstoreImageHub(enterprise),
      AppstoreImageHubValue: rainbondUtil.fetchAppstoreImageHub(enterprise),
      openSmsConfig: false,
      openGlobalImageHub: false,
      openPackageUpload: false,
      openOverMark: false,
      globalImageHubList: [],
      globalImageHubLoading: false,
      pendingEnableGlobalImageHub: false,
      smsConfig: null
    };
  }
  componentDidMount() {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/getIsRegist'
    });
    this.fetchGlobalImageHub();
    this.fetchPlatformSettings();
    this.syncLegacyPluginModalFromLocation();
  }

  componentDidUpdate(prevProps) {
    if (
      prevProps.showEnterprisePlugin !== this.props.showEnterprisePlugin ||
      (prevProps.location && prevProps.location.search) !== (this.props.location && this.props.location.search)
    ) {
      this.syncLegacyPluginModalFromLocation();
    }
  }

  syncLegacyPluginModalFromLocation = () => {
    const { showEnterprisePlugin, location } = this.props;
    if (!showEnterprisePlugin || !location) {
      return;
    }
    const queryTab =
      (location.query && location.query.tab) ||
      (location.search ? new URLSearchParams(location.search).get('tab') : '');
    const normalizedTab = String(queryTab || '').trim().toLowerCase();
    if (normalizedTab === 'upload' && !this.state.openPackageUpload) {
      this.setState({ openPackageUpload: true });
    } else if (normalizedTab === 'overmark' && !this.state.openOverMark) {
      this.setState({ openOverMark: true });
    }
  };

  onRegistChange = checked => {
    this.props.dispatch({
      type: 'global/putIsRegist',
      payload: {
        isRegist: checked
      }
    });
  };

  handlChooseeOpen = () => {
    const { israinbondTird } = this.state;
    israinbondTird ? this.handleOpenDomain() : this.handelIsOpen(true);
  };

  handleOpenDomain = () => {
    this.setState({
      showDeleteDomain: true
    });
  };

  handelIsOpen = enable => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/editOauth',
      payload: {
        arr: { enable, value: null }
      },
      callback: res => {
        if (res && res.status_code === 200) {
          notification.success({
            message: enable ? formatMessage({id:'notification.success.Oauth2'}) : formatMessage({id:'notification.success.close'})
          });
          this.fetchEnterpriseInfo();
        }
      }
    });
  };

  handelIsOpenImageHub = (enable, value) => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    const { AppstoreImageHubValue, isEnableAppstoreImageHub } = this.state;
    const params = value || AppstoreImageHubValue || {};
    dispatch({
      type: 'global/editImageHub',
      payload: {
        enterprise_id: eid,
        enable,
        hub_url: params.hub_url,
        namespace: params.namespace,
        hub_user: params.hub_user,
        hub_password: params.hub_password
      },

      callback: res => {
        if (res && res.status_code === 200) {
          notification.success({
            message: !isEnableAppstoreImageHub
              ? formatMessage({id:'notification.success.opened_successfully'})
              : enable && value
              ? formatMessage({id:'notification.success.change'})
              : formatMessage({id:'notification.success.close'})
          });
          this.fetchEnterpriseInfo();
          this.handelCloseImageHub();
        }
      }
    });
  };
  fetchEnterpriseInfo = () => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'global/fetchEnterpriseInfo',
      payload: {
        enterprise_id: eid
      },
      callback: info => {
        if (info) {
          this.setState({
            israinbondTird: rainbondUtil.OauthEnterpriseEnable(info.bean),
            isEnableAppstoreImageHub: rainbondUtil.isEnableAppstoreImageHub(info.bean),
            AppstoreImageHubValue: rainbondUtil.fetchAppstoreImageHub(info.bean)
          });
        }
      }
    });
    dispatch({ type: 'user/fetchCurrent' });
    this.handelClone();
  };

  handelClone = () => {
    this.setState({
      showDeleteDomain: false
    });
  };
  handelOpenCloseImageHub = () => {
    this.setState({ closeImageHub: true });
  };
  handelOpenImageHub = () => {
    this.setState({ openImageHub: true });
  };
  handelCloseImageHub = () => {
    this.setState({ closeImageHub: false, openImageHub: false });
  };
  handelOpenGlobalImageHub = () => {
    this.setState({ openGlobalImageHub: true });
  };
  handelCloseGlobalImageHub = () => {
    this.setState({ openGlobalImageHub: false, pendingEnableGlobalImageHub: false });
    this.fetchGlobalImageHub();
  };
  handelOpenSmsConfig = () => {
    this.setState({ openSmsConfig: true });
  };
  handelCloseSmsConfig = () => {
    this.setState({ openSmsConfig: false });
  };
  // 获取短信配置
  fetchSmsConfig = () => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'global/getSmsConfig',
      payload: {
        enterprise_id: eid
      },
      callback: (res) => {
        this.setState({
          smsConfig: res.bean
        })
      }
    })
  }

  fetchGlobalImageHub = callback => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    this.setState({ globalImageHubLoading: true });
    dispatch({
      type: 'global/fetchEnterpriseImageHub',
      payload: {
        enterprise_id: eid
      },
      callback: res => {
        const list = res && res.list ? res.list : [];
        this.setState({
          globalImageHubList: list,
          globalImageHubLoading: false
        }, () => {
          if (callback) {
            callback(list);
          }
        });
      },
      handleError: () => {
        this.setState({ globalImageHubLoading: false });
      }
    });
  };

  fetchPlatformSettings = () => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'global/fetchPlatformSettings',
      payload: { eid }
    });
  };

  handelIsOpenGlobalImageHub = enable => {
    const { globalImageHubList } = this.state;
    if (enable && (!globalImageHubList || !globalImageHubList.length)) {
      this.setState({
        openGlobalImageHub: true,
        pendingEnableGlobalImageHub: true
      });
      return;
    }
    this.updateGlobalImageHubStatus(enable);
  };

  updateGlobalImageHubStatus = enable => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'global/updatePlatformSettings',
      payload: { eid, enable_global_image_registry: enable },
      callback: () => {
        notification.success({
          message: enable
            ? formatMessage({ id: 'notification.success.opened_successfully' })
            : formatMessage({ id: 'notification.success.close' })
        });
      }
    });
  };

  handleGlobalImageHubChange = action => {
    const { pendingEnableGlobalImageHub } = this.state;
    const { enterprise } = this.props;
    this.fetchGlobalImageHub(list => {
      if (action === 'add' && pendingEnableGlobalImageHub && list.length) {
        this.setState({ pendingEnableGlobalImageHub: false });
        this.updateGlobalImageHubStatus(true);
      }
      if (action === 'delete' && !list.length && enterprise && enterprise.enable_global_image_registry) {
        this.updateGlobalImageHubStatus(false);
      }
    });
  };

  onResourceViewChange = checked => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'global/updatePlatformSettings',
      payload: { eid, enable_team_resource_view: checked },
      callback: () => {
        notification.success({
          message: checked
            ? formatMessage({ id: 'notification.success.opened_successfully' })
            : formatMessage({ id: 'notification.success.close' })
        });
      }
    });
  };

  onExternalTelemetryChange = checked => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'global/updatePlatformSettings',
      payload: { eid, enable_external_telemetry: checked },
      callback: () => {
        notification.success({
          message: checked
            ? formatMessage({ id: 'notification.success.opened_successfully' })
            : formatMessage({ id: 'notification.success.close' })
        });
      }
    });
  };

  // 更新短信配置
  handelIsOpenSmsConfig = (enable, value) => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'global/updateSmsConfig',
      payload: {
        enterprise_id: eid,
        sms_config: {
          enable,
          value
        }
      },
      callback: (res) => {
        if (res && res.status_code === 200) {
          this.fetchSmsConfig()
          this.handelCloseSmsConfig()
          notification.success({
            message: res.msg_show
          })
        }
      }
    })
  }
  render() {
    const {
      oauthLongin,
      imageHubLongin,
      rainbondInfo,
      enterprise,
      smsConfigLoading,
      resourceViewUpdating,
      showEnterprisePlugin,
      enterprisePluginRegion,
      platformBasicInfo,
      objectStorageLongin,
      match: {
        params: { eid }
      }
    } = this.props;
    const isSaas = rainbondInfo && rainbondInfo.is_saas || false;
    const enableTeamResourceView = !!(enterprise && enterprise.enable_team_resource_view);
    const enableExternalTelemetry = !(enterprise && enterprise.enable_external_telemetry === false);
    const {
      enterpriseAdminLoading,
      showDeleteDomain,
      israinbondTird,
      isEnableAppstoreImageHub,
      AppstoreImageHubValue,
      openOauthTable,
      openImageHub,
      closeImageHub,
      openSmsConfig,
      openGlobalImageHub,
      openPackageUpload,
      openOverMark,
      globalImageHubList,
      globalImageHubLoading,
      smsConfig
    } = this.state;
    const isEnableGlobalImageHub = !!(enterprise && enterprise.enable_global_image_registry);
    const hasGlobalImageHubConfig = !!(globalImageHubList && globalImageHubList.length);
    const renderSettingRow = ({ title, desc, action, checked, onChange, loading }) => (
      <div className={styles.settingRow}>
        <div className={styles.settingRowMeta}>
          <div className={styles.settingRowTitle}>{title}</div>
          <div className={styles.settingRowDesc}>{desc}</div>
        </div>
        <div className={styles.settingRowActions}>
          {action}
          <Switch
            onChange={onChange}
            checked={Boolean(checked)}
            loading={loading}
          />
        </div>
      </div>
    );

    const settingGroups = (
      <div className={styles.settingGroupsStack}>
        {/* 分组一：用户与认证 */}
        <section className={styles.settingGroupCard}>
          <div className={styles.settingGroupHeader}>
            <span className={styles.settingGroupIcon}>
              <Icon type="safety-certificate" />
            </span>
            <div className={styles.settingGroupHeading}>
              <h3 className={styles.settingGroupTitle}>用户与认证</h3>
              <p className={styles.settingGroupDesc}>
                管理平台账号注册策略与第三方 OAuth 身份集成。
              </p>
            </div>
          </div>
          <div className={styles.settingGroupBody}>
            {renderSettingRow({
              title: <FormattedMessage id="enterpriseSetting.basicsSetting.login.title" />,
              desc: <FormattedMessage id="enterpriseSetting.basicsSetting.login.content" />,
              checked: this.props.isRegist,
              onChange: this.onRegistChange
            })}
            {renderSettingRow({
              title: <FormattedMessage id="enterpriseSetting.basicsSetting.serve.title" />,
              desc: <FormattedMessage id="enterpriseSetting.basicsSetting.serve.content" />,
              checked: israinbondTird,
              onChange: this.handlChooseeOpen,
              action: israinbondTird ? (
                <button
                  type="button"
                  className={styles.settingConfigBtn}
                  onClick={() => {
                    this.setState({ openOauthTable: true });
                  }}
                >
                  <FormattedMessage id="enterpriseSetting.basicsSetting.checkTheConfiguration" />
                </button>
              ) : null
            })}
          </div>
        </section>

        {/* 分组二：镜像仓库 */}
        <section className={styles.settingGroupCard}>
          <div className={styles.settingGroupHeader}>
            <span className={styles.settingGroupIcon}>
              <Icon type="database" />
            </span>
            <div className={styles.settingGroupHeading}>
              <h3 className={styles.settingGroupTitle}>镜像仓库</h3>
              <p className={styles.settingGroupDesc}>
                配置组件库应用模版存储与全局容器镜像仓库连接。
              </p>
            </div>
          </div>
          <div className={styles.settingGroupBody}>
            {renderSettingRow({
              title: <FormattedMessage id="enterpriseSetting.basicsSetting.mirroring.title" />,
              desc: <FormattedMessage id="enterpriseSetting.basicsSetting.mirroring.content" />,
              checked: isEnableAppstoreImageHub,
              onChange: () => {
                isEnableAppstoreImageHub
                  ? this.handelOpenCloseImageHub()
                  : this.handelOpenImageHub();
              },
              action: isEnableAppstoreImageHub ? (
                <button
                  type="button"
                  className={styles.settingConfigBtn}
                  onClick={this.handelOpenImageHub}
                >
                  <FormattedMessage id="enterpriseSetting.basicsSetting.checkTheConfiguration" />
                </button>
              ) : null
            })}
            {renderSettingRow({
              title: <FormattedMessage id="enterpriseSetting.basicsSetting.globalImageRegistry.title" />,
              desc: <FormattedMessage id="enterpriseSetting.basicsSetting.globalImageRegistry.content" />,
              checked: isEnableGlobalImageHub,
              loading: resourceViewUpdating || globalImageHubLoading,
              onChange: this.handelIsOpenGlobalImageHub,
              action:
                isEnableGlobalImageHub || hasGlobalImageHubConfig ? (
                  <button
                    type="button"
                    className={styles.settingConfigBtn}
                    onClick={this.handelOpenGlobalImageHub}
                  >
                    <FormattedMessage id="enterpriseSetting.basicsSetting.checkTheConfiguration" />
                  </button>
                ) : null
            })}
          </div>
        </section>

        {/* 分组三：平台功能与遥测 */}
        <section className={styles.settingGroupCard}>
          <div className={styles.settingGroupHeader}>
            <span className={styles.settingGroupIcon}>
              <Icon type="control" />
            </span>
            <div className={styles.settingGroupHeading}>
              <h3 className={styles.settingGroupTitle}>平台功能与遥测</h3>
              <p className={styles.settingGroupDesc}>
                控制团队工作区高级入口展示与运行质量诊断上报。
              </p>
            </div>
          </div>
          <div className={styles.settingGroupBody}>
            {renderSettingRow({
              title: '团队 K8S 原生资源',
              desc: '开启后，团队视图侧边菜单将显示"K8S 原生资源"入口，团队成员可查看该团队的资源使用情况。',
              checked: enableTeamResourceView,
              loading: resourceViewUpdating,
              onChange: this.onResourceViewChange
            })}
            {renderSettingRow({
              title: <FormattedMessage id="enterpriseSetting.basicsSetting.externalTelemetry.title" />,
              desc: <FormattedMessage id="enterpriseSetting.basicsSetting.externalTelemetry.content" />,
              checked: enableExternalTelemetry,
              loading: resourceViewUpdating,
              onChange: this.onExternalTelemetryChange
            })}
          </div>
        </section>
        {/* 分组四：构建与资源策略（企业插件启用时展示） */}
        {showEnterprisePlugin && (
          <section className={styles.settingGroupCard}>
            <div className={styles.settingGroupHeader}>
              <span className={styles.settingGroupIcon}>
                <Icon type="sliders" />
              </span>
              <div className={styles.settingGroupHeading}>
                <h3 className={styles.settingGroupTitle}>
                  <FormattedMessage
                    id="enterpriseSetting.basicsSetting.section.enterprise"
                    defaultMessage="构建与资源策略"
                  />
                </h3>
                <p className={styles.settingGroupDesc}>
                  管理离线构建语言环境与集群计算资源超分比例策略。
                </p>
              </div>
            </div>
            <div className={styles.settingGroupBody}>
              <div className={styles.settingRow}>
                <div className={styles.settingRowMeta}>
                  <div className={styles.settingRowTitle}>
                    <FormattedMessage id="enterpriseSetting.TabPane.upload" />
                  </div>
                  <div className={styles.settingRowDesc}>
                    <FormattedMessage
                      id="enterpriseSetting.basicsSetting.upload.content"
                      defaultMessage="管理源码构建所需的离线语言运行环境与依赖包，支持上传与版本维护。"
                    />
                  </div>
                </div>
                <div className={styles.settingRowActions}>
                  <button
                    type="button"
                    className={styles.settingConfigBtn}
                    onClick={() => this.setState({ openPackageUpload: true })}
                  >
                    <FormattedMessage id="enterpriseSetting.basicsSetting.checkTheConfiguration" />
                  </button>
                </div>
              </div>
              <div className={styles.settingRow}>
                <div className={styles.settingRowMeta}>
                  <div className={styles.settingRowTitle}>
                    <FormattedMessage id="menu.platformSettings.overMark" defaultMessage="超分比例" />
                  </div>
                  <div className={styles.settingRowDesc}>
                    <FormattedMessage
                      id="enterpriseSetting.basicsSetting.overMark.content"
                      defaultMessage="配置平台计算资源的 CPU 与内存超分比例策略，优化集群资源利用率。"
                    />
                  </div>
                </div>
                <div className={styles.settingRowActions}>
                  <button
                    type="button"
                    className={styles.settingConfigBtn}
                    onClick={() => this.setState({ openOverMark: true })}
                  >
                    <FormattedMessage id="enterpriseSetting.basicsSetting.checkTheConfiguration" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    );
    return (
      <Fragment>
        {openSmsConfig && (
          <SmsConfigForm
            eid={eid}
            onCancel={this.handelCloseSmsConfig}
            data={smsConfig?.sms_config.value}
            loading={smsConfigLoading}
            onOk={values => {
              this.handelIsOpenSmsConfig(true, values);
            }}
          />
        )}
        {openImageHub && (
          <ImageHubForm
            eid={eid}
            title={
              !isEnableAppstoreImageHub
                ? formatMessage({id:'enterpriseSetting.basicsSetting.mirroring.modal.title'})
                : formatMessage({id:'enterpriseSetting.basicsSetting.mirroring.modal.comp_title'})
            }
            loading={imageHubLongin}
            onCancel={this.handelCloseImageHub}
            data={AppstoreImageHubValue}
            onOk={values => {
              this.handelIsOpenImageHub(true, values);
            }}
          />
        )}
        {openGlobalImageHub && (
          <Modal
            title={formatMessage({ id: 'enterpriseSetting.basicsSetting.globalImageRegistry.title' })}
            visible
            width={960}
            footer={null}
            onCancel={this.handelCloseGlobalImageHub}
            destroyOnClose
          >
            <ImageWarehouse
              mode="enterprise"
              enterpriseId={eid}
              onChange={this.handleGlobalImageHubChange}
            />
          </Modal>
        )}
        {(closeImageHub || showDeleteDomain) && (
          <ConfirmModal
            loading={closeImageHub ? imageHubLongin : oauthLongin}
            title={formatMessage({ id: 'confirmModal.close.delete.title' })}
            desc={
              closeImageHub
                ? formatMessage({ id: 'confirmModal.delete.component_ibrary_mirror.desc' })
                : formatMessage({ id: 'confirmModal.delete.Oauth.desc' })
            }
            onOk={() => {
              closeImageHub
                ? this.handelIsOpenImageHub(false)
                : this.handelIsOpen(false);
            }}
            onCancel={() => {
              closeImageHub
                ? this.handelCloseImageHub()
                : this.handelClone();
            }}
          />
        )}
        {openOauthTable && (
          <OauthTable
            eid={eid}
            onOk={() => {
              this.setState({ openOauthTable: false });
            }}
            onCancel={() => {
              this.setState({ openOauthTable: false });
            }}
          />
        )}
        {openPackageUpload && showEnterprisePlugin && (
          <Modal
            title={formatMessage({ id: 'enterpriseSetting.TabPane.upload', defaultMessage: '组件语言版本' })}
            visible
            width={960}
            footer={null}
            onCancel={() => this.setState({ openPackageUpload: false })}
            destroyOnClose
          >
            <EnterprisePluginsPage
              type="PackageUpload"
              key="PackageUpload"
              regionName={enterprisePluginRegion}
            />
          </Modal>
        )}
        {openOverMark && showEnterprisePlugin && (
          <Modal
            title={formatMessage({ id: 'menu.platformSettings.overMark', defaultMessage: '超分比例' })}
            visible
            width={960}
            footer={null}
            onCancel={() => this.setState({ openOverMark: false })}
            destroyOnClose
          >
            <EnterprisePluginsPage
              key="OverMark"
              type="OverMark"
              regionName={enterprisePluginRegion}
              componentData={{ eid, loading: objectStorageLongin, data: platformBasicInfo }}
            />
          </Modal>
        )}
        {enterpriseAdminLoading ? (
          <div className={styles.example}>
            <Spin />
          </div>
        ) : (
          settingGroups
        )}
      </Fragment>
    );
  }
}

// eslint-disable-next-line react/no-multi-comp
@connect(({ global }) => ({
  enterprise: global.enterprise
}))
export default class Index extends PureComponent {
  render() {
    const { enterprise } = this.props;
    if (enterprise) {
      return (
        <ScrollerX sm={640}>
          <Infrastructure {...this.props} />
        </ScrollerX>
      );
    }
    return null;
  }
}
