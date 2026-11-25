import React, { Component } from 'react';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { Button } from 'antd';
import Result from '../../components/Result';
import globalUtil from '../../utils/global';
import rainbondUtil from '../../utils/rainbond';
import styles from './RegisterResult.less';
@connect(({ user, global }) => ({
  register: user.register,
  rainbondInfo: global.rainbondInfo,
  currUser: user.currentUser,
}))

export default class Register extends Component {
  constructor(props) {
    super(props)
    this.state = {
      eid: '',
      is_admin: 0,
      regionName: null,
      currUser: {}
    }
  }
  componentDidMount() {
    const { dispatch, rainbondInfo } = this.props
    const firstRegist = !rainbondUtil.fetchIsFirstRegist(rainbondInfo);
    if (firstRegist) {
      dispatch({
        type: 'global/fetchInitCluster',
        payload: {},
        callback: res => {
          if (res && res.bean && res.bean.default_region) {
            globalUtil.putClusterSizeLog(res.bean.enterprise_id);
            this.setState({
              regionName: res.bean.default_region.region_name
            })
          }
        },
        handleError: () => {
        }
      })
    }
    this.getEnterpriseList()
    this.fetchUserInfo()
  }
  fetchUserInfo = () => {
    this.props.dispatch({
      type: 'user/fetchCurrent',
      callback: res => {
        if (res) {
          this.setState({
            currUser: res.bean
          })
        }
      },
    });
  }
  // 获取企业列表
  getEnterpriseList = () => {
    const { dispatch } = this.props;

    dispatch({
      type: 'global/fetchEnterpriseList',
      callback: res => {
        if (res.list.length > 0) {
          this.setState({
            eid: res.list[0].enterprise_id
          }, () => {
            const { eid } = this.state
          })
        }
      },
      handleError: () => {
      }
    });
  };
  loadUser = (eid) => {
    const { dispatch } = this.props;
    dispatch({
      type: 'global/fetchEnterpriseUsers',
      payload: {
        enterprise_id: eid,
        page: 1,
        page_size: 10,
        name: ''
      },
      callback: res => {
        if (res) {
          const is_admin = res.list.length
          this.setState({
            is_admin
          })
        }
      }
    });
  };
  getLoginRole = (currUser) => {
    const { dispatch } = this.props;
    const { teams } = currUser
    if (teams && teams.length > 0 && teams[0].region && teams[0].region.length > 0) {
      const { team_name, region } = teams[0]
      const { team_region_name } = region[0]
      if (team_name && team_region_name) {
        return `/team/${team_name}/region/${team_region_name}/index`
      }
    } else {
      if (currUser?.is_enterprise_admin) {
        return `/enterprise/${currUser?.enterprise_id}/clusters`
      } else {
        return `/account/center/personal`
      }
    }
  }
  onRouterLink = (eid, firstRegist, regionName) => {
    const { dispatch } = this.props;
    const redirect = window.localStorage.getItem('redirect');
    const redirectUrl = decodeURIComponent(redirect);
    if (firstRegist) {
      if (regionName) {
        if (redirectUrl && redirect && redirect.includes('marketplace/install')) {
          const url = new URL(redirectUrl);
          const result = url.hash.replace(/^#/, '');
          dispatch(routerRedux.replace(result))
          window.localStorage.removeItem('redirect');
        } else {
          dispatch(routerRedux.replace(`/team/default/region/${regionName}/index`))
        }
      } else {
        dispatch(routerRedux.replace(eid ? `/enterprise/${eid}/clusters` : '/'))
      }
    } else {
      if (redirectUrl && redirect && redirect.includes('marketplace/install')) {
        const url = new URL(redirectUrl);
        const result = url.hash.replace(/^#/, '');
        dispatch(routerRedux.replace(result))
        window.localStorage.removeItem('redirect');
      } else {
        dispatch(routerRedux.replace(this.getLoginRole(this.state.currUser)))
      }
    }
  }
  render() {
    const { location, user, rainbondInfo } = this.props
    const { eid, is_admin, regionName } = this.state
    const firstRegist = !rainbondUtil.fetchIsFirstRegist(rainbondInfo);
    const isSaas = rainbondInfo?.is_saas || false;
    const actions = (
      <div className={styles.actions}>
        <Button type='primary' size="large" onClick={() => { this.onRouterLink(eid, firstRegist, regionName) }}>{isSaas ? '开始免费试用' : <FormattedMessage id="login.RegisterResult.back" />}</Button>
      </div>
    );
    return (
      <Result
        className={styles.registerResult}
        type="success"
        title={
          <div className={styles.title}>
            <FormattedMessage id="login.RegisterResult.your" />{location.state ? location.state.account : 'xxx'} <FormattedMessage id="login.RegisterResult.success" />
          </div>
        }
        description=""
        cloudDesc={isSaas ? "点击下方按钮, 去安装应用吧!" : ''}
        actions={actions}
        style={{ margin: '50px 0' }}
      />
    )
  }

}
