import { Layout } from 'antd';
import { connect } from 'dva';
import { Redirect, routerRedux } from 'dva/router';
import { stringify } from 'querystring';
import React, { PureComponent } from 'react';
import { TransitionGroup, CSSTransition } from 'react-transition-group';
import logo from '../../public/logo-icon.png';
import { getMenuData as getTeamWorkspaceMenuData } from '../common/teamMenu';
import GlobalHeader from '../components/GlobalHeader';
import GlobalRouter from '../components/GlobalRouter';
import PageLoading from '../components/PageLoading';
import Authorized from '../utils/Authorized';
import globalUtil from '../utils/global';
import rainbondUtil from '../utils/rainbond';
import userUtil from '../utils/user';
import { BackTopIcon } from '../pages/Explore/icons';
import styles from './ExploreLayout.less';

const { Content } = Layout;

class ExploreLayout extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      ready: false,
      enterpriseInfo: null,
      showBackTop: false
    };
    this.contentRef = React.createRef();
  }

  componentDidMount() {
    this.loadData();
    window.addEventListener('scroll', this.handleScroll);
  }

  componentDidUpdate(prevProps) {
    // 页面切换时滚动到顶部
    if (prevProps.location.pathname !== this.props.location.pathname) {
      if (this.contentRef.current) {
        this.contentRef.current.scrollTop = 0;
      }
      window.scrollTo(0, 0);
    }
  }

  componentWillUnmount() {
    window.removeEventListener('scroll', this.handleScroll);
  }

  handleScroll = () => {
    const contentEl = this.contentRef.current;
    const scrollTop = contentEl
      ? contentEl.scrollTop
      : window.pageYOffset || document.documentElement.scrollTop;
    const windowHeight = window.innerHeight;
    this.setState({
      showBackTop: scrollTop > windowHeight
    });
  };

  scrollToTop = () => {
    if (this.contentRef.current) {
      this.contentRef.current.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    } else {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    }
  };

  loadData = () => {
    const { dispatch, currentUser } = this.props;
    const {
      match: {
        params: { eid }
      }
    } = this.props;

    if (!currentUser) {
      dispatch(routerRedux.push('/user/login'));
      return;
    }

    // 获取企业信息
    dispatch({
      type: 'global/fetchEnterpriseInfo',
      payload: { enterprise_id: eid },
      callback: info => {
        if (info && info.bean) {
          this.setState({
            enterpriseInfo: info.bean,
            ready: true
          });
        }
      }
    });
  };

  handleMenuCollapse = collapsed => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/changeLayoutCollapsed',
      payload: collapsed
    });
  };

  render() {
    const {
      currentUser,
      children,
      rainbondInfo,
      enterprise,
      collapsed,
      location,
      pluginsList,
      match: {
        params: { eid }
      }
    } = this.props;
    const { ready, showBackTop, enterpriseInfo } = this.state;

    const queryString = stringify({
      redirect: window.location.href
    });

    if (!ready) {
      return <PageLoading />;
    }

    if (!currentUser || !rainbondInfo) {
      return <Redirect to={`/user/login?${queryString}`} />;
    }

    const fetchLogo = rainbondUtil.fetchLogo(rainbondInfo, enterprise) || logo;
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
    const menuData = getTeamWorkspaceMenuData(
      activeTeamName,
      activeRegionName,
      activeTeamObj && activeTeamObj.tenant_actions,
      pluginsList || [],
      enterprise || enterpriseInfo,
      {
        eid,
        currentUser,
        rainbondInfo
      }
    );

    return (
      <Layout className={styles.exploreLayout}>
        <GlobalRouter
          navMode="workspace"
          logo={fetchLogo}
          currentEnterprise={enterpriseInfo || enterprise}
          title={
            rainbondInfo &&
            rainbondInfo.title &&
            rainbondInfo.title.enable &&
            rainbondInfo.title.value
          }
          currentUser={currentUser}
          Authorized={Authorized}
          menuData={menuData}
          showMenu={true}
          pathname={location.pathname}
          location={location}
          collapsed={collapsed}
          onCollapse={this.handleMenuCollapse}
        />
        <div className={styles.exploreBody}>
          <GlobalHeader
            variant="railway"
            hideLogo
            showBreadcrumb={false}
            eid={eid}
            logo={fetchLogo}
            currentUser={currentUser}
            collapsed={collapsed}
            onCollapse={this.handleMenuCollapse}
          />
          <div
            ref={this.contentRef}
            className={`rbd-inset-canvas ${styles.contentScroll}`}
            onScroll={this.handleScroll}
          >
            <Content className={styles.content}>
              <Authorized
                logined
                authority={['admin', 'user']}
                noMatch={<Redirect to="/user/login" />}
              >
                {children}
              </Authorized>
            </Content>
          </div>
        </div>

        {/* 回到顶部按钮 */}
        {showBackTop && (
          <div className={styles.backTop} onClick={this.scrollToTop}>
            <BackTopIcon className={styles.backTopIcon} />
          </div>
        )}
      </Layout>
    );
  }
}

export default connect(({ user, global, teamControl }) => ({
  currentUser: user.currentUser,
  rainbondInfo: global.rainbondInfo,
  enterprise: global.enterprise,
  collapsed: global.collapsed,
  pluginsList: teamControl && teamControl.pluginsList
}))(ExploreLayout);
