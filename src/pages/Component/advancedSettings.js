import React, { Component } from 'react'
import { connect } from 'dva'
import { routerRedux } from 'dva/router';
import { formatMessage } from '@/utils/intl';
import { Menu, Row } from 'antd';
import { TransitionGroup, CSSTransition } from 'react-transition-group';
import mnt from './mnt'
import port from './port'
import plugin from './plugin'
import resource from './resource'
import setting from './setting'
import parameter from './parameter'
import globalUtil from '../../utils/global';

@connect(
  ({ user, appControl, global, teamControl, enterprise, loading }) => ({
    currUser: user.currentUser,
    appDetail: appControl.appDetail,
    pods: appControl.pods,
    groups: global.groups,
    build_upgrade: appControl.build_upgrade,
    currentTeam: teamControl.currentTeam,
    currentRegionName: teamControl.currentRegionName,
    currentEnterprise: enterprise.currentEnterprise,
    deleteAppLoading: loading.effects['appControl/deleteApp'],
    reStartLoading: loading.effects['appControl/putReStart'],
    startLoading: loading.effects['appControl/putStart'],
    stopLoading: loading.effects['appControl/putStop'],
    moveGroupLoading: loading.effects['appControl/moveGroup'],
    editNameLoading: loading.effects['appControl/editName'],
    updateRollingLoading: loading.effects['appControl/putUpdateRolling'],
    deployLoading:
      loading.effects[('appControl/putDeploy', 'appControl/putUpgrade')],
    buildInformationLoading: loading.effects['appControl/getBuildInformation'],
    pluginList: teamControl.pluginsList
  }),
  null,
  null,
  { withRef: true }
)

export default class advancedSettings extends Component {
  constructor(props) {
    super(props)
    const method = props?.method || (props?.appDetail && props.appDetail.service && props.appDetail.service.extend_method)
    const routeSubTab = globalUtil.getSlidePanelSubTab();
    this.state = {
      activeTab: [routeSubTab || (method === 'kubeblocks_component' ? 'port' : 'mnt')]
    }
  }
  buildSubTabRoute = (subTab) => {
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const appId = globalUtil.getAppID();
    const componentID = globalUtil.getSlidePanelComponentID();
    const refresh = globalUtil.getRefresh();
    if (!teamName || !regionName || !appId || !componentID || !subTab) {
      return '';
    }
    const query = [
      'type=components',
      `componentID=${encodeURIComponent(componentID)}`,
      'tab=advancedSettings',
      `subTab=${encodeURIComponent(subTab)}`
    ];
    if (refresh) {
      query.push(`refresh=${encodeURIComponent(refresh)}`);
    }
    return `/team/${teamName}/region/${regionName}/apps/${appId}/overview?${query.join('&')}`;
  }
  changeMenu = (key) => {    
    const nextSubTab = key && key.selectedKeys && key.selectedKeys[0];
    this.setState({
      activeTab: key?.selectedKeys
    });
    const route = this.buildSubTabRoute(nextSubTab);
    if (route && this.props.dispatch) {
      this.props.dispatch(routerRedux.push(route));
    }
  }
  componentDidUpdate() {
    const routeSubTab = globalUtil.getSlidePanelSubTab();
    if (routeSubTab && this.state.activeTab[0] !== routeSubTab) {
      this.setState({ activeTab: [routeSubTab] });
    }
  }
  render() {
    const {
      appDetail,
      permissions,
      permissions: {
        isRely,
        isStorage,
        isPort,
        isPlugin,
        isSource,
        isOtherSetting
      }
    } = this.props;
    const { activeTab } = this.state;
    const method = appDetail && appDetail.service && appDetail.service.extend_method
    const tabs = [];
    const getExtendTabs = (method) => [
      {
        key: 'mnt',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.mnt' }),
        auth: ['isStorage'],
        condition: () => method !== 'kubeblocks_component'
      },
      {
        key: 'port',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.port' }),
        auth: ['isPort']
      },
      {
        key: 'plugin',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.plugin' }),
        auth: ['isPlugin'],
        condition: () => method !== 'vm' && method !== 'kubeblocks_component'
      },
      {
        key: 'resource',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.resource' }),
        auth: ['isSource'],
        condition: () => method !== 'vm' && method !== 'kubeblocks_component'
      },
      {
        key: 'setting',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.setting' }),
        auth: ['isOtherSetting'],
        condition: () => method !== 'kubeblocks_component'
      },
      {
        key: 'parameter',
        tab: formatMessage({ id: 'componentOverview.body.tab.bar.parameter' }),
        auth: ['isOtherSetting'],
        condition: () => method === 'kubeblocks_component'
      }
    ];
    const extendTabs = getExtendTabs(method);
    extendTabs.forEach(tab => {
      const hasPermission = !tab.auth || tab.auth.some(perm => permissions[perm]);
      if (
        hasPermission &&
        (!tab.condition || tab.condition(appDetail))
      ) {
        tabs.push(tab);
      }
    });
    const map = {
      mnt: mnt,
      port: port,
      plugin: plugin,
      resource: resource,
      setting: setting,
      parameter: parameter
    };
    const Com = map[activeTab[0]];
    const refreshKey = globalUtil.getRefresh() || 'steady';
    const pendingMutationRefreshKey =
      this.props.pendingMutationRefreshKey || 'stable';
    const advancedRenderKey = `${activeTab[0]}-${refreshKey}-${pendingMutationRefreshKey}`;
    return (
      <div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: 4,
            marginBottom: 18,
            borderRadius: 10,
            background: '#f1f3f5'
          }}
          role="tablist"
          aria-label="高级设置分组"
        >
          {tabs.map(tab => {
            const isActive = activeTab && activeTab[0] === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => this.changeMenu({ selectedKeys: [tab.key] })}
                style={{
                  height: 30,
                  padding: '0 14px',
                  border: 0,
                  borderRadius: 7,
                  background: isActive ? '#ffffff' : 'transparent',
                  color: isActive ? '#0f172a' : '#4b5563',
                  fontSize: 13,
                  fontWeight: isActive ? 600 : 500,
                  cursor: 'pointer',
                  boxShadow: isActive ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                  transition: 'background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease'
                }}
              >
                {tab.tab}
              </button>
            );
          })}
        </div>
        <TransitionGroup
          style={{
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          {Com && (
            <CSSTransition
              key={advancedRenderKey}
              timeout={700}
              classNames="page-zoom"
              unmountOnExit
            >
              <div>
                <Com {...this.props} />
              </div>
            </CSSTransition>
          )}
        </TransitionGroup>
      </div>
    )
  }
}
