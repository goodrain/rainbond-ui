/* eslint-disable jsx-a11y/alt-text */
import ModernIcon from '../ModernIcon';
import { Input, Layout } from 'antd';
import { connect } from 'dva';
import { Link } from 'dva/router';
import React, { PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import ConfirmModal from '../ConfirmModal';
import CollectionView from './CollectionView';
import styles from './index.less';

const { Sider } = Layout;
const { Search } = Input;

@connect(({ global, user, loading }) => ({
  rainbondInfo: global.rainbondInfo,
  collectionList: user.collectionList,
  viewLoading: loading.effects['user/addCollectionView']
}))
export default class SiderMenu extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      collectionVisible: false,
      delcollectionVisible: false,
      collectionInfo: false,
      page: 1,
      page_size: 10,
      name: '',
      userTeamList: [],
      isSearch: false,
      eid: ''
    };
  }

  componentDidMount() {
    this.getUserTeams();
  }

  getUserTeams = () => {
    const { dispatch, currentEnterprise } = this.props;
    const { page, page_size: pageSize, name } = this.state;
    this.setState({ eid: currentEnterprise.enterprise_id });
    dispatch({
      type: 'global/fetchMyTeams',
      payload: {
        enterprise_id: currentEnterprise.enterprise_id,
        page,
        page_size: pageSize,
        name
      },
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            userTeamList: res.list
          });
        }
      }
    });
  };

  // conversion Path 转化路径
  conversionPath = path => {
    if (path && path.indexOf('http') === 0) {
      return path;
    }
    return `/${path || ''}`.replace(/\/+/g, '/');
  };

  handleOpenChange = openKeys => {
    // const lastOpenKey = openKeys[openKeys.length - 1]; const isMainMenu =
    // this.props.menuData.some(   item => lastOpenKey && (item.key === lastOpenKey
    // || item.path === lastOpenKey) );
    this.setState({
      // eslint-disable-next-line react/no-unused-state
      openKeys: [...openKeys]
    });
  };

  handleOpenCollectionVisible = () => {
    this.setState({
      collectionVisible: true
    });
  };
  handleCloseCollectionVisible = () => {
    this.setState({
      collectionVisible: false
    });
  };

  handleOpenDelCollectionVisible = collectionInfo => {
    this.setState({
      delcollectionVisible: true,
      collectionInfo
    });
  };
  handleCloseDelCollectionVisible = () => {
    this.setState({
      delcollectionVisible: false,
      collectionInfo: false
    });
  };

  fetchCollectionViewInfo = () => {
    const { dispatch, currentEnterprise } = this.props;
    dispatch({
      type: 'user/fetchCollectionViewInfo',
      payload: {
        enterprise_id: currentEnterprise.enterprise_id
      }
    });
  };

  putCollectionViewInfo = () => {
    const { dispatch, currentEnterprise } = this.props;
    dispatch({
      type: 'user/putCollectionViewInfo',
      payload: {
        enterprise_id: currentEnterprise.enterprise_id
      }
    });
  };

  deleteCollectionViewInfo = () => {
    const { dispatch, currentEnterprise } = this.props;
    const { collectionInfo } = this.state;
    dispatch({
      type: 'user/deleteCollectionViewInfo',
      payload: {
        favorite_id: collectionInfo && collectionInfo.favorite_id,
        enterprise_id: currentEnterprise.enterprise_id
      },
      callback: res => {
        if (res) {
          this.fetchCollectionViewInfo();
          this.handleCloseDelCollectionVisible();
        }
      }
    });
  };

  handleCollectionView = values => {
    const { dispatch, location, currentEnterprise } = this.props;
    dispatch({
      type: 'user/addCollectionView',
      payload: {
        enterprise_id: currentEnterprise.enterprise_id,
        name: values.name,
        url: location.pathname
      },
      callback: res => {
        if (res) {
          this.fetchCollectionViewInfo();
          this.handleCloseCollectionVisible();
        }
      }
    });
  };

  handleOnSearchTeam = name => {
    this.setState(
      {
        name
      },
      () => {
        this.getUserTeams();
      }
    );
  };

  handleIsShowSearch = () => {
    this.setState({
      isSearch: !this.state.isSearch
    });
  };

  render() {
    const {
      collapsed,
      onCollapse,
      enterpriseList,
      currentEnterprise,
      currentTeam,
      collectionList,
      logo,
      viewLoading
    } = this.props;
    const {
      collectionVisible,
      delcollectionVisible,
      userTeamList,
      isSearch,
      eid
    } = this.state;
    if (eid !== '' && currentEnterprise.enterprise_id != eid) {
      this.getUserTeams();
    }
    const userTeam = userTeamList && userTeamList.length > 0 && userTeamList;
    return (
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        breakpoint="md"
        onCollapse={onCollapse}
        width={0}
        collapsedWidth={300}
        style={{ height: collapsed ? '100%' : '0px' }}
        className={styles.sider}
      >
        <div className={styles.siderLeft}>
          {collectionVisible && (
            <CollectionView
              title={formatMessage({ id: 'sidecar.collection.add' })}
              visible={collectionVisible}
              loading={viewLoading}
              onOk={this.handleCollectionView}
              onCancel={this.handleCloseCollectionVisible}
            />
          )}

          {delcollectionVisible && (
            <ConfirmModal
              title={formatMessage({ id: 'confirmModal.collect_view.delete.title' })}
              subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
              desc={formatMessage({ id: 'confirmModal.delete.collect_view.desc' })}
              onOk={this.deleteCollectionViewInfo}
              onCancel={this.handleCloseDelCollectionVisible}
            />
          )}
          <div className={styles.logo}>
            <img src={logo} />
          </div>
          <div className={styles.gtitle} key="gtitle">
            <div className={styles.viewTit}>
              <FormattedMessage id="sidecar.title" />
            </div>
          </div>
          <div className={styles.viewContent}>
            <div className={styles.tit}>
              <FormattedMessage id="sidecar.collection" />
              <button type="button" className={styles.iconButton} onClick={this.handleOpenCollectionVisible}
                aria-label={formatMessage({ id: 'sidecar.collection.add' })}>
                <ModernIcon name="plus" />
              </button>
            </div>
            {collectionList.map(item => {
              if (item.url) {
                return (
                  <Link key={item.url} to={item.url}>
                    <div className={styles.con}>
                      {item.name}
                      <ModernIcon
                        className={styles.addCollection}
                        name="trash"
                        title={formatMessage({ id: 'confirmModal.collect_view.delete.title' })}
                        onClick={e => {
                          e.preventDefault();
                          this.handleOpenDelCollectionVisible(item);
                        }}
                      />
                    </div>
                  </Link>
                );
              }
            })}

            <div className={styles.tit}>
              <FormattedMessage id="sidecar.enterprise" />
            </div>
            {enterpriseList.map(item => {
              return (
                <Link
                  key={item.enterprise_id}
                  to={`/enterprise/${item.enterprise_id}/index`}
                >
                  <div className={styles.con}>
                    {item.enterprise_alias}
                    {item.enterprise_id == currentEnterprise.enterprise_id && (
                      <ModernIcon
                        title={formatMessage({
                          id: 'sidecar.currentEnterprise'
                        })}
                        className={styles.checkIcon}
                        name="check"
                      />
                    )}
                  </div>
                </Link>
              );
            })}

            <div className={styles.tit}>
              <FormattedMessage id="sidecar.team" />
              <button type="button" className={styles.iconButton} onClick={this.handleIsShowSearch}
                aria-label={formatMessage({ id: 'sidecar.searchTeam' })}>
                <ModernIcon name="search" />
              </button>
            </div>
            {isSearch && (
              <Search
                placeholder={formatMessage({ id: 'sidecar.searchTeam' })}
                onSearch={this.handleOnSearchTeam}
                className={styles.searchTeam}
              />
            )}
            {userTeam &&
              userTeam.map(item => {
                const {
                  region,
                  team_name: teamName,
                  team_alias: teamAlias
                } = item;
                return (
                  <Link
                    key={teamName}
                    to={`/team/${teamName}/region/${region}/index`}
                  >
                    <div className={styles.con}>
                      {teamAlias}
                      {currentTeam && teamName == currentTeam.team_name && (
                        <ModernIcon
                          title={formatMessage({ id: 'sidecar.currentTeam' })}
                          className={styles.checkIcon}
                          name="check"
                        />
                      )}
                    </div>
                  </Link>
                );
              })}
          </div>
        </div>
      </Sider>
    );
  }
}
