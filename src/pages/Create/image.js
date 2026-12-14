import React, { PureComponent } from 'react';
import { connect } from 'dva';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { routerRedux } from 'dva/router';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import { Icon, Button, notification } from 'antd';
import ImageName from './image-name';
import ImageCmd from './image-cmd';
import ImageCompose from './image-compose';
import ImageNameDemo from './ImageName-Demo'
import roleUtil from '../../utils/newRole';
import pageheaderSvg from '@/utils/pageHeaderSvg';
import globalUtil from '../../utils/global';
import ImgRepostory from '../../components/ImgRepostory';
import AddOrEditImageRegistry from '../../components/AddOrEditImageRegistry';
import rainbondUtil from '../../utils/rainbond';
import { getImageRegistryTypeLabel, getImageRegistryScopeLabel } from '../../utils/imageRegistry';
import {
  addRegistry as addMockImageRegistry,
  listAvailableRegistries as listMockAvailableRegistries,
  subscribeImageRegistryMock
} from '../../utils/imageRegistryMock';


import { createEnterprise, createTeam } from '../../utils/breadcrumb';

@connect(
  ({ teamControl, enterprise, global, region, user }) => ({
    rainbondInfo: global.rainbondInfo,
    currentTeam: teamControl.currentTeam,
    currentRegionName: teamControl.currentRegionName,
    currentEnterprise: enterprise.currentEnterprise,
    currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo,
    cluster_info: region.cluster_info,
    currentUser: user.currentUser
  }),
  null,
  null,
  { pure: false }
)
export default class Main extends PureComponent {
  constructor(props) {
    super(props)
    this.state = {
      archInfo: [],
      teamAppCreatePermission: roleUtil.queryPermissionsInfo(this.props.currentTeamPermissionsInfo && this.props.currentTeamPermissionsInfo.team, 'team_app_create'),
      imageList: [],
      clusters: [],
      imageHubLoading: false,
    }
  }
  componentWillMount() {
    this.handleArchCpuInfo()
    this.getImageHub()
    this.loadClusters()
  }
  componentDidMount() {
    this.unsubscribeRegistry = subscribeImageRegistryMock(this.getImageHub);
  }
  componentWillUnmount() {
    if (this.unsubscribeRegistry) {
      this.unsubscribeRegistry();
    }
  }
  handleArchCpuInfo = () => {
    const { dispatch } = this.props;
    dispatch({
      type: 'index/fetchArchOverview',
      payload: {
        region_name: globalUtil.getCurrRegionName(),
        team_name: globalUtil.getCurrTeamName()
      },
      callback: res => {
        if (res && res.bean) {
          this.setState({
            archInfo: res.list
          })
        }
      }
    });
  }
  getImageHub = () => {
    this.setState({
      imageList: listMockAvailableRegistries(globalUtil.getCurrTeamName())
    });
  }
  loadClusters = () => {
    const {
      dispatch,
      currentUser
    } = this.props;
    dispatch({
      type: 'region/fetchEnterpriseClusters',
      payload: {
        enterprise_id: currentUser?.enterprise_id
      },
      callback: res => {
        if (res && res.list) {
          const clusters = [];
          res.list.map((item, index) => {
            item.key = `cluster${index}`;
            clusters.push(item);
            return item;
          });

          this.setState({ clusters });
        } else {
          this.setState({ clusters: [] });
        }
      }
    });
  };
  handleTabChange = key => {
    if (key === 'add') {
      this.setState({
        visible: true
      })
    } else {
      const { dispatch } = this.props;
      const group_id = (globalUtil.getAppID() || this.props.location.query?.group_id || '')
      dispatch(
        routerRedux.push(
          `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/create/image/${key}?group_id=${group_id}`
        )
      );
    }
  };
  handleAddImageHub = (values) => {
    try {
      addMockImageRegistry({
        ...values,
        scope: 'team',
        team_name: globalUtil.getCurrTeamName()
      });
      notification.success({
        message: '已添加至当前团队镜像仓库（Mock）'
      });
      this.getImageHub();
      this.setState({
        imageHubLoading: false,
        visible: false
      });
    } catch (err) {
      notification.warning({
        message: (err && err.message) || '添加镜像仓库失败'
      });
      this.setState({
        imageHubLoading: false
      });
    }
  }
  handelClone = () => {
    this.setState({
      visible: false
    })
  }
  render() {
    const {
      currentEnterprise,
      currentTeam,
      currentRegionName,
      match,
      rainbondInfo
    } = this.props;
    const { imageList, clusters, imageHubLoading } = this.state;
    const map = {
      custom: ImageName,
      Dockercompose: ImageCompose,
      ImageNameDemo: ImageNameDemo,
    };

    const tabList = [
      {
        key: 'custom',
        tab: formatMessage({ id: 'teamAdd.create.image.tabImage' }),
      },
      {
        key: 'Dockercompose',
        tab: 'Docker Compose',
      }
    ];

    if (imageList && imageList.length > 0) {
      imageList.forEach(item => {
        map[item.secret_id] = ImgRepostory
        tabList.push({
          key: item.secret_id,
          tab: `${getImageRegistryScopeLabel(item.scope)} · ${getImageRegistryTypeLabel(item.hub_type)} (${item.secret_id})`
        })
      })
    }
    if (rainbondUtil.officialDemoEnable(rainbondInfo)) {
      tabList.push({
        key: 'ImageNameDemo',
        tab: formatMessage({ id: 'teamAdd.create.code.demo' }),
      },)
    }
    tabList.push({
      key: 'add',
      tab: <Icon type="plus" style={{
        display: 'flex',
        padding: '12px 0px 5px',
        marginRight: '0 !important'
      }} />
    })

    const { archInfo, teamAppCreatePermission: { isAccess } } = this.state
    if (!isAccess) {
      return roleUtil.noPermission()
    }
    let { type } = match.params;
    type = type.split('?')[0];
    if (!type) {
      type = 'custom';
    }
    const Com = map[type];
    const group_id = (globalUtil.getAppID() || this.props.location.query?.group_id || '')
    const isAppOverview = this.props.location?.query?.type || '';

    return (
      <PageHeaderLayout
        title={formatMessage({ id: 'versionUpdata_6_1.createComponent' })}
        onTabChange={this.handleTabChange}
        content={formatMessage({ id: 'versionUpdata_6_1.createComponent.content' })}
        tabActiveKey={type}
        tabList={tabList}
        titleSvg={pageheaderSvg.getSvg('dockerSvg', 18)}
        extraContent={
          <Button onClick={() => {
            const { dispatch } = this.props;
            dispatch(
              routerRedux.push(`/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/create/wizard?group_id=${group_id}&type=${isAppOverview}`)
            );
          }} type="default">
            <Icon type="rollback" />{formatMessage({ id: 'button.return' })}
          </Button>
        }
      >
        {Com ? <Com archInfo={archInfo} imgRepostoryList={imageList} {...this.props} key={type} /> : <FormattedMessage id="teamAdd.create.error" />}
        {this.state.visible && (
          <AddOrEditImageRegistry
            loading={imageHubLoading}
            imageList={imageList}
            clusters={clusters}
            scopeMode="team"
            defaultScope="team"
            teamAlias={currentTeam && currentTeam.team_alias}
            onOk={this.handleAddImageHub}
            onCancel={this.handelClone}
          />
        )}
      </PageHeaderLayout>
    );
  }
}
