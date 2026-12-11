import React, { PureComponent } from 'react';
import { Avatar, Dropdown, Icon, notification, Tooltip } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import { FormattedMessage, setLocale } from 'umi';
import { formatMessage } from '@/utils/intl';
import userIcon from '../../../public/images/default_Avatar.png';
import cookie from '../../utils/cookie';
import globalUtil from '../../utils/global';
import rainbondUtil from '../../utils/rainbond';
import { shouldFetchUserBalanceForPlugins } from '../../utils/pluginArchUtils';
import { buildPortalSsoUrl } from '../../utils/portal';
import ModernIcon from '../ModernIcon';
import styles from './index.less';

@connect(({ user, global, teamControl }) => ({
  currentUser: user.currentUser,
  rainbondInfo: global.rainbondInfo,
  pluginsList: teamControl.pluginsList
}))
export default class SidebarUserMenu extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      language: cookie.get('language') !== 'en-US'
    };
  }

  handleAction = key => {
    const { dispatch, rainbondInfo, currentUser } = this.props;
    const { language } = this.state;

    if (key === 'userCenter') {
      dispatch(routerRedux.push('/account/center/personal'));
      return;
    }

    if (key === 'bill') {
      const portalSite = rainbondInfo?.portal_site;
      const teamName = globalUtil.getCurrTeamName() || currentUser?.teams?.[0]?.team_name;
      const regionName = globalUtil.getCurrRegionName() || currentUser?.teams?.[0]?.region?.[0]?.team_region_name;
      if (portalSite) {
        const ssoUrl = buildPortalSsoUrl(portalSite, 'account-center');
        if (ssoUrl) {
          window.open(ssoUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      }
      if (teamName && regionName) {
        dispatch(routerRedux.push(`/team/${teamName}/region/${regionName}/plugins/rainbond-bill`));
      }
      return;
    }

    if (key === 'helpDocs') {
      const docsUrl =
        (rainbondInfo?.document?.enable &&
          `${rainbondInfo?.document?.value?.platform_url}${
            language ? 'docs/tutorial/via-rainbond-deploy-sourceandmiddleware' : 'en/docs/tutorial/via-rainbond-deploy-sourceandmiddleware'
          }`) ||
        (language ? 'https://www.rainbond.com/docs/' : 'https://www.rainbond.com/en/docs/');
      window.open(docsUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    if (key === 'customerService') {
      const customerServiceQrcode = rainbondInfo?.customer_service_qrcode?.value || '';
      notification.info({
        message: formatMessage({ id: 'CustomerFloat.wechat', defaultMessage: '联系客服' }),
        description: (
          <div style={{ textAlign: 'center' }}>
            {customerServiceQrcode ? (
              <img style={{ width: 120, height: 120 }} src={customerServiceQrcode} alt="客服" />
            ) : (
              <div
                style={{
                  width: 120,
                  height: 120,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: '#f5f5f5',
                  borderRadius: 6
                }}
              >
                <Icon type="qrcode" style={{ fontSize: 36, color: '#ccc' }} />
              </div>
            )}
            <p style={{ margin: '8px 0 0', fontSize: 12, color: '#666' }}>
              {formatMessage({ id: 'CustomerFloat.wechat_desc', defaultMessage: '扫码联系客服' })}
            </p>
          </div>
        ),
        duration: 0
      });
      return;
    }

    if (key === 'language') {
      const nextLang = language ? 'en-US' : 'zh-CN';
      cookie.set('language', nextLang);
      setLocale(nextLang, true);
      this.setState({ language: nextLang === 'zh-CN' });
      return;
    }

    if (key === 'logout') {
      dispatch({ type: 'user/logout' });
    }
  };

  renderDropdownMenu = () => {
    const { currentUser, rainbondInfo, pluginsList } = this.props;
    const { language } = this.state;
    const showBill = shouldFetchUserBalanceForPlugins(pluginsList || []);
    const platformUrl = rainbondUtil.documentPlatform_url(rainbondInfo);

    return (
      <div className={styles.userPopover}>
        <div className={styles.userPopoverHeader}>
          <Avatar size={36} className={styles.userPopoverAvatar} src={currentUser?.logo || userIcon}>
            {currentUser?.nick_name?.charAt(0) || currentUser?.user_name?.charAt(0)}
          </Avatar>
          <div className={styles.userPopoverInfo}>
            <div className={styles.userPopoverName}>
              {currentUser?.nick_name || currentUser?.user_name}
            </div>
            {currentUser?.email ? (
              <div className={styles.userPopoverEmail}>{currentUser.email}</div>
            ) : null}
          </div>
        </div>

        <div className={styles.userPopoverList}>
          <div className={styles.userPopoverItem} onClick={() => this.handleAction('userCenter')}>
            <ModernIcon name="user" size={15} className={styles.userPopoverIcon} />
            <span className={styles.userPopoverText}>
              <FormattedMessage id="GlobalHeader.core" />
            </span>
          </div>

          {showBill && (
            <div className={styles.userPopoverItem} onClick={() => this.handleAction('bill')}>
              <ModernIcon name="wallet" size={15} className={styles.userPopoverIcon} />
              <span className={styles.userPopoverText}>
                <FormattedMessage id="GlobalHeader.account" />
              </span>
            </div>
          )}

          {platformUrl && (
            <div className={styles.userPopoverItem} onClick={() => this.handleAction('helpDocs')}>
              <ModernIcon name="bookOpen" size={15} className={styles.userPopoverIcon} />
              <span className={styles.userPopoverText}>
                <FormattedMessage id="GlobalHeader.help" />
              </span>
            </div>
          )}

          {showBill && (
            <div className={styles.userPopoverItem} onClick={() => this.handleAction('customerService')}>
              <ModernIcon name="headphones" size={15} className={styles.userPopoverIcon} />
              <span className={styles.userPopoverText}>
                <FormattedMessage id="CustomerFloat.wechat" defaultMessage="联系客服" />
              </span>
            </div>
          )}

          <div className={styles.userPopoverItem} onClick={() => this.handleAction('language')}>
            <ModernIcon name="globe" size={15} className={styles.userPopoverIcon} />
            <span className={styles.userPopoverText}>
              <FormattedMessage id="GlobalHeader.language" defaultMessage="语言" />
            </span>
            <span className={styles.userPopoverLang}>{language ? '中文' : 'EN'}</span>
          </div>
        </div>

        {!rainbondUtil.logoutEnable(rainbondInfo) && (
          <div className={styles.userPopoverFooter}>
            <div className={styles.userPopoverLogout} onClick={() => this.handleAction('logout')}>
              <ModernIcon name="logout" size={15} className={styles.userPopoverIcon} />
              <span className={styles.userPopoverText}>
                <FormattedMessage id="GlobalHeader.exit" />
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  render() {
    const { currentUser, collapsed, isActive } = this.props;
    if (!currentUser) {
      return null;
    }

    const displayName = currentUser.nick_name || currentUser.user_name || '';
    const subText =
      currentUser.email ||
      (currentUser.is_enterprise_admin ? '平台管理员' : '工作空间成员');
    const trigger = (
      <div
        className={`${styles.userTrigger} ${collapsed ? styles.userTriggerCollapsed : ''} ${
          isActive ? styles.userTriggerActive : ''
        }`}
      >
        <Avatar
          size={collapsed ? 32 : 36}
          className={styles.userTriggerAvatar}
          src={currentUser.logo || userIcon}
        >
          {displayName.charAt(0)}
        </Avatar>
        {!collapsed && (
          <>
            <div className={styles.userTriggerMeta}>
              <div className={styles.userTriggerName}>{displayName}</div>
              {subText ? (
                <div className={styles.userTriggerSub}>{subText}</div>
              ) : null}
            </div>
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              className={styles.userTriggerChevron}
              aria-hidden="true"
            >
              <path
                d="M5.25 6.25L8 3.5L10.75 6.25M5.25 9.75L8 12.5L10.75 9.75"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </>
        )}
      </div>
    );

    return (
      <Dropdown
        overlay={this.renderDropdownMenu()}
        trigger={['click']}
        placement={collapsed ? 'topLeft' : 'topLeft'}
      >
        {collapsed ? (
          <Tooltip title={displayName} placement="right">
            {trigger}
          </Tooltip>
        ) : (
          trigger
        )}
      </Dropdown>
    );
  }
}
