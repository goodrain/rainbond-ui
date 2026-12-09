import { Layout } from 'antd';
import classNames from 'classnames';
import { connect } from 'dva';
import { Link, Redirect, routerRedux } from 'dva/router';
import { enquireScreen } from 'enquire-js';
import CustomFooter from './CustomFooter';
import { stringify } from 'querystring';
import React, { Fragment, PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import { ContainerQuery } from 'react-container-query';
import DocumentTitle from 'react-document-title';
import logo from '../../public/logo-icon.png';
import { getMenuData as getTeamWorkspaceMenuData } from '../common/teamMenu';
import GlobalHeader from '../components/GlobalHeader';
import GlobalRouter from '../components/GlobalRouter';
import PageLoading from '../components/PageLoading';
import Authorized from '../utils/Authorized';
import globalUtil from '../utils/global';
import rainbondUtil from '../utils/rainbond';
import userUtil from '../utils/user';
import Context from './MenuContext';
import styles from './EnterpriseLayout.less'

const { Content } = Layout;
let isMobile;
enquireScreen(b => {
  isMobile = b;
});
class AccountLayout extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      ready: false,
      isMobiles: isMobile,
      enterpriseList: []
    };
  }
  componentDidMount() {
    this.getEnterpriseList();
  }

  // get enterprise list
  getEnterpriseList = () => {
    const { dispatch } = this.props;
    // 获取最新的用户信息
    dispatch({ type: 'user/fetchCurrent' });
    dispatch({
      type: 'global/fetchEnterpriseList',
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState(
            {
              enterpriseList: res.list,
              ready: true
            },
            () => {
              this.fetchEnterpriseInfo();
            }
          );
        }
      }
    });
  };

  getContext() {
    const { location } = this.props;
    return {
      location
    };
  }
  handleMenuCollapse = collapsed => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/changeLayoutCollapsed',
      payload: collapsed
    });
  };

  fetchEnterpriseInfo = () => {
    const { dispatch, currentUser } = this.props;
    if (currentUser && currentUser.enterprise_id) {
      // this.fetchEnterpriseService(currentUser.enterprise_id);
      dispatch({
        type: 'global/fetchEnterpriseInfo',
        payload: {
          enterprise_id: currentUser.enterprise_id
        }
      });
    }
  };
  fetchEnterpriseService = eid => {
    const { dispatch } = this.props;
    dispatch({
      type: 'order/fetchEnterpriseService',
      payload: {
        enterprise_id: eid
      }
    });
  };
  getLoginRole = (currUser) => {
    const { dispatch } = this.props;
    const { teams } = currUser
    if (teams && teams.length > 0) {
      const { team_name, region } = teams[0]
      const { team_region_name } = region[0]
      if (team_name && team_region_name) {
        return`/team/${team_name}/region/${team_region_name}/index`
      }
    } else {
      if (currUser?.is_enterprise_admin) {
        return `/enterprise/${currUser?.enterprise_id}/index`
      } else {
        return `/account/center/personal`
      }
    }
  }
  onJumpPersonal = () => {
    const { 
      enterprise,
      dispatch,
      currentUser
    } = this.props
    const eid = enterprise && enterprise.enterprise_id;
    const link =this.getLoginRole(currentUser)
    dispatch(routerRedux.replace(link))
  }
  render() {
    const {
      children,
      currentUser,
      rainbondInfo,
      collapsed,
      enterprise,
      location
    } = this.props;

    const { enterpriseList, isMobiles, ready } = this.state;
    const eid = enterprise && enterprise.enterprise_id;
    const fetchLogo = rainbondUtil.fetchLogo(rainbondInfo, enterprise) || logo;
    if (!ready || !enterprise) {
      return <PageLoading />;
    }
    const queryString = stringify({
      redirect: window.location.href
    });
    if (!currentUser || !rainbondInfo || enterpriseList.length === 0) {
      return <Redirect to={`/user/login?${queryString}`} />;
    }

    const query = {
      'screen-xs': {
        maxWidth: 575
      },
      'screen-sm': {
        minWidth: 576,
        maxWidth: 767
      },
      'screen-md': {
        minWidth: 768,
        maxWidth: 991
      },
      'screen-lg': {
        minWidth: 992,
        maxWidth: 1199
      },
      'screen-xl': {
        minWidth: 1200
      }
    };
    const fallbackTeam = currentUser?.teams?.[0];
    const activeTeamName =
      globalUtil.getCurrTeamName() || (fallbackTeam && fallbackTeam.team_name) || '';
    const activeTeamObj =
      (activeTeamName && userUtil.getTeamByTeamName(currentUser, activeTeamName)) ||
      fallbackTeam;
    const activeRegionName =
      globalUtil.getCurrRegionName() ||
      (activeTeamObj && activeTeamObj.region && activeTeamObj.region[0] && activeTeamObj.region[0].team_region_name) ||
      '';
    const workspaceMenuData = getTeamWorkspaceMenuData(
      activeTeamName,
      activeRegionName,
      activeTeamObj && activeTeamObj.tenant_actions,
      this.props.pluginsList || [],
      enterprise,
      {
        eid,
        currentUser,
        rainbondInfo
      }
    );
    const layout = () => {
      return (
        <Layout
          style={{
            flexDirection: 'row',
            height: '100vh',
            width: '100%',
            overflow: 'hidden',
            background: 'var(--rbd-shell-bg, #ffffff)'
          }}
        >
          <GlobalRouter
            navMode="workspace"
            logo={fetchLogo}
            currentEnterprise={enterprise}
            enterpriseList={enterpriseList}
            title={
              rainbondInfo &&
              rainbondInfo.title &&
              rainbondInfo.title.enable &&
              rainbondInfo.title.value
            }
            currentUser={currentUser}
            Authorized={Authorized}
            menuData={workspaceMenuData}
            showMenu={true}
            pathname={location.pathname}
            location={location}
            isMobile={isMobiles}
            collapsed={collapsed}
            onCollapse={this.handleMenuCollapse}
          />
          <Layout
            style={{
              flexDirection: 'column',
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              height: '100vh',
              overflow: 'hidden',
              background: 'var(--rbd-shell-bg, #ffffff)'
            }}
          >
            <GlobalHeader
              variant="railway"
              hideLogo
              showBreadcrumb={false}
              logo={fetchLogo}
              isPubCloud={
                rainbondInfo &&
                rainbondInfo.is_public &&
                rainbondInfo.is_public.enable
              }
              eid={eid}
              currentUser={currentUser}
              collapsed={collapsed}
              onCollapse={this.handleMenuCollapse}
              isMobile={isMobiles}
            />
            <Content
              key="account-content"
              className="rbd-inset-canvas"
            >
              <div
                className="rbd-page-fade-in"
                style={{
                  maxWidth: 1200,
                  margin: '0 auto',
                  padding: '24px 32px 0'
                }}
              >
                <Authorized
                  logined
                  authority={['admin', 'user']}
                  noMatch={<Redirect to="/user/login" />}
                >
                  {children}
                  <CustomFooter />
                </Authorized>
              </div>
            </Content>
          </Layout>
        </Layout>
      );
    };
    const SiteTitle = rainbondUtil.fetchSiteTitle(rainbondInfo);

    return (
      <Fragment>
        <DocumentTitle title={SiteTitle}>
          <ContainerQuery query={query}>
            {params => (
              <Context.Provider value={this.getContext()}>
                <div className={classNames(params)}>{layout()}</div>
              </Context.Provider>
            )}
          </ContainerQuery>
        </DocumentTitle>
      </Fragment>
    );
  }
}

export default connect(({ user, global, teamControl }) => ({
  currentUser: user.currentUser,
  rainbondInfo: global.rainbondInfo,
  collapsed: global.collapsed,
  enterprise: global.enterprise,
  pluginsList: teamControl && teamControl.pluginsList
}))(AccountLayout);
