import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import React, { PureComponent } from 'react';
import { TransitionGroup, CSSTransition } from 'react-transition-group';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import userUtil from '../../utils/user';
import pageheaderSvg from '@/utils/pageHeaderSvg';
import Infrastructure from './infrastructure';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import Management from './management';
import rainbondUtil from '../../utils/rainbond';
import pluginUtile from '../../utils/pulginUtils';
import global from '@/utils/global';
import UpdateVersion from './updateVersion';
import EnterprisePluginsPage from '../../components/EnterprisePluginsPage';
import {
  resolveEnterpriseSettingTab,
  resolveGeneralSettingSubTab
} from '../../common/enterpriseMenu';
import defaultLogo from '../../../public/logo-icon.png';
import styles from './index.less';

@connect(({ user, list, loading, global, index, region }) => ({
  user: user.currentUser,
  list,
  loading: loading.models.list,
  rainbondInfo: global.rainbondInfo,
  enterprise: global.enterprise,
  isRegist: global.isRegist,
  oauthLongin: loading.effects['global/creatOauth'],
  certificateLongin: loading.effects['global/putCertificateType'],
  objectStorageLongin: loading.effects['global/editCloudBackup'],
  overviewInfo: index.overviewInfo,
  pluginsList: global.pluginsList,
  cluster_info: region.cluster_info
}))
export default class EnterpriseSetting extends PureComponent {
  constructor(props) {
    super(props);
    const { user } = this.props;
    const adminer = userUtil.isCompanyAdmin(user);
    this.state = {
      adminer,
      showEnterprisePlugin: false,
      region_name: ''
    };
  }

  componentWillMount() {
    const { adminer } = this.state;
    const { dispatch } = this.props;
    if (!adminer) {
      dispatch(routerRedux.push('/'));
      return;
    }
    this.isShowEnterprisePlugin();
  }

  componentDidUpdate(prevProps) {
    if (
      prevProps.cluster_info !== this.props.cluster_info &&
      !this.state.showEnterprisePlugin
    ) {
      this.isShowEnterprisePlugin();
    }
  }

  isShowEnterprisePlugin = () => {
    const { dispatch, cluster_info } = this.props;
    const clusters = Array.isArray(cluster_info) ? cluster_info : [];
    clusters.forEach(item => {
      dispatch({
        type: 'global/getPluginList',
        payload: { enterprise_id: global.getCurrEnterpriseId(), region_name: item.region_name },
        callback: res => {
          if (res && res.list) {
            const showEnterprisePlugin = pluginUtile.isInstallEnterprisePlugin(res.list);
            if (showEnterprisePlugin) {
              this.setState({
                showEnterprisePlugin: true,
                region_name: item.region_name
              });
            }
          }
        },
        handleError: () => {}
      });
    });
  };

  handleGeneralSubTabChange = subKey => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    const { region_name } = this.state;
    const enterpriseId = eid || global.getCurrEnterpriseId();
    if (subKey === 'individuation') {
      const regionQuery = region_name ? `&regionName=${encodeURIComponent(region_name)}` : '';
      dispatch(
        routerRedux.push(`/enterprise/${enterpriseId}/setting?tab=general&sub=individuation${regionQuery}`)
      );
      return;
    }
    dispatch(routerRedux.push(`/enterprise/${enterpriseId}/setting?tab=general`));
  };

  handlePlatformBasicInfo = () => {
    const { rainbondInfo, enterprise } = this.props;
    let infos = {};
    if (rainbondInfo) {
      const fetchLogo = (rainbondInfo?.disable_logo
        ? rainbondInfo.logo.value
        : rainbondUtil.fetchLogo(rainbondInfo, enterprise)) || defaultLogo;
      const fetchFavicon = rainbondInfo?.disable_logo
        ? rainbondInfo.favicon.value
        : rainbondUtil.fetchFavicon(rainbondInfo);
      const title =
        (rainbondInfo && rainbondInfo.title && rainbondInfo.title.value) ||
        (rainbondInfo.diy_customer == 'rainbond' ? '云原生应用管理平台' : '煤科云PaaS平台');
      const enterpriseTitle =
        (enterprise && enterprise.enterprise_alias) ||
        (rainbondInfo && rainbondInfo.enterprise_alias);
      const doc_url = rainbondUtil.documentPlatform_url(enterprise);
      const officialDemo = rainbondUtil.officialDemoEnable(enterprise);
      const footer = (rainbondInfo.footer && rainbondInfo.footer.value) || '';
      const showSecurityRestrictions = rainbondInfo?.security_restrictions?.enable;
      const login_image = rainbondInfo?.login_image?.value || '';
      infos = {
        logo: fetchLogo,
        title,
        doc_url,
        officialDemo,
        enterprise_alias: enterpriseTitle,
        favicon: fetchFavicon,
        footer,
        showSecurityRestrictions,
        login_image,
        rainbondInfo
      };
    }
    return infos;
  };

  getHeaderMeta = activeKey => {
    switch (activeKey) {
      case 'management':
        return {
          title: <FormattedMessage id="enterpriseSetting.TabPane.enterpriseAdmin" />,
          content: ''
        };
      case 'updateversion':
        return {
          title: <FormattedMessage id="enterpriseSetting.TabPane.updateVersion" />,
          content: ''
        };
      case 'general':
      default:
        return {
          title: formatMessage({ id: 'menu.platformSettings.general', defaultMessage: '常规设置' }),
          content: <FormattedMessage id="enterpriseSetting.PageHeaderLayout.content" />
        };
    }
  };

  renderGeneralContent = generalSubTab => {
    const { showEnterprisePlugin, region_name } = this.state;
    const {
      match: {
        params: { eid }
      },
      objectStorageLongin
    } = this.props;
    const platformBasicInfo = this.handlePlatformBasicInfo();
    const effectiveSubTab = showEnterprisePlugin ? generalSubTab : 'infrastructure';

    return (
      <div className={styles.generalPanel}>
        {showEnterprisePlugin && (
          <div className={styles.generalSubTabs} role="tablist" aria-orientation="horizontal">
            <button
              type="button"
              role="tab"
              aria-selected={effectiveSubTab === 'infrastructure'}
              aria-pressed={effectiveSubTab === 'infrastructure'}
              onClick={() => this.handleGeneralSubTabChange('infrastructure')}
            >
              <FormattedMessage id="enterpriseSetting.TabPane.basicsSetting" />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectiveSubTab === 'individuation'}
              aria-pressed={effectiveSubTab === 'individuation'}
              onClick={() => this.handleGeneralSubTabChange('individuation')}
            >
              <FormattedMessage id="enterpriseSetting.TabPane.individuation" />
            </button>
          </div>
        )}

        {effectiveSubTab === 'individuation' ? (
          <EnterprisePluginsPage
            key="Customization"
            type="Customization"
            regionName={region_name}
            componentData={{ eid, loading: objectStorageLongin, data: platformBasicInfo }}
          />
        ) : (
          <Infrastructure
            {...this.props}
            showEnterprisePlugin={showEnterprisePlugin}
            enterprisePluginRegion={region_name}
            platformBasicInfo={platformBasicInfo}
            objectStorageLongin={objectStorageLongin}
          />
        )}
      </div>
    );
  };

  render() {
    const { adminer } = this.state;
    const { location } = this.props;
    const activeKey = resolveEnterpriseSettingTab(location);
    const generalSubTab = resolveGeneralSettingSubTab(location);
    const { title, content } = this.getHeaderMeta(activeKey);

    const renderContent = () => {
      switch (activeKey) {
        case 'general':
          return this.renderGeneralContent(generalSubTab);
        case 'management':
          return adminer ? <Management {...this.props} /> : null;
        case 'updateversion':
          return <UpdateVersion {...this.props} />;
        default:
          return null;
      }
    };

    const transitionKey = activeKey === 'general' ? `general-${generalSubTab}` : activeKey;

    return (
      <PageHeaderLayout
        title={title}
        content={content}
        titleSvg={pageheaderSvg.getPageHeaderSvg('setting', 18)}
        isContent={Boolean(content)}
      >
        <div className={styles.settingsMainPanel}>
          <TransitionGroup
            style={{
              position: 'relative',
              overflow: 'hidden',
              minHeight: 400
            }}
          >
            <CSSTransition
              key={transitionKey}
              timeout={200}
              classNames="page-zoom"
              unmountOnExit
            >
              <div style={{ width: '100%' }}>
                {renderContent()}
              </div>
            </CSSTransition>
          </TransitionGroup>
        </div>
      </PageHeaderLayout>
    );
  }
}
