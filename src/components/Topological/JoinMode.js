import TopologyHost from './TopologyHost';
/* eslint-disable func-names */
import {
  Alert,
  Badge,
  Button,
  Divider,
  Form,
  Icon,
  Input,
  Modal,
  notification,
  Radio,
  Select,
  Tooltip
} from 'antd';
import { connect } from 'dva';
import { routerRedux, Link } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import apiconfig from '../../../config/api.config';
import ConfirmModal from '../ConfirmModal'
import globalUtil from '../../utils/global';
import roleUtil from '../../utils/role';
import dateUtil from '../../utils/date-util';
import regionUtil from '../../utils/region';
import teamUtil from '../../utils/team';
import userUtil from '../../utils/user';
import list from '@/models/list';
import styless from '../../components/CreateTeam/index.less';
import styles from './index.less'

const { buildTopologyWebConsolePath } = require('./topologyRouteHelpers');
const { subscribeTopologyClearSelection } = require('../../utils/topologyRefresh');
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
    buildInformationLoading: loading.effects['appControl/getBuildInformation']
  }),
  null,
  null,
  { withRef: true }
)
class Joinmode extends React.Component {
  state = {
    flag: false,
    appAlias: '',
    promptModal: null,
    closes: false,
    start: false,
    updated: false,
    actionIng: false,
    keyes: false,
    teamName: '',
    regionName: '',
    build: false
  }
  componentWillMount() { this.installTopologyCallbacks(); }
  componentDidMount() {
    this.unsubscribeTopologyClearSelection = subscribeTopologyClearSelection(() => {
      if (this.topologyFrame && this.topologyFrame.clearSelection) {
        this.topologyFrame.clearSelection();
      }
    });
  }
  componentDidUpdate(prevProps) {
    if (prevProps.group_id !== this.props.group_id) {
      this.installTopologyCallbacks();
      this.setState(({ keyes }) => ({ keyes: !keyes }));
    }
  }
  componentWillUnmount() {
    if (this.unsubscribeTopologyClearSelection) this.unsubscribeTopologyClearSelection();
    this.topologyFrame = null;
  }
  installTopologyCallbacks() {
    const that = this
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const { group_id: groupId, dispatch } = this.props;
    const topologicalAddress = `${apiconfig.baseUrl}/console/teams/${teamName}/regions/${regionName}/topological?group_id=${groupId}`;
    const topologicalVisitAddress = `${apiconfig.baseUrl}/console/teams/${teamName}/regions/${regionName}/topological`;
    const topoicalAppInfo = `${apiconfig.baseUrl}/console/teams/${teamName}/groups/${groupId}`;
    const bridge = this.topologyBridge = {};
    try {
      bridge.getNodeUrl = function () {
        return topologicalAddress;
      };
      bridge.getNodeVisitUrl = function () {
        return topologicalVisitAddress
      }
      bridge.getMonitor = function (fn, errcallback) {
        dispatch({
          type: 'application/groupMonitorData',
          payload: {
            team_name: teamName,
            group_id: groupId,
          },
          callback: data => {
            if (data && fn) {
              fn(data);
            }
          },
          handleError: (err) => {
            if (errcallback) {
              errcallback(err)
            }
          }
        });
        return topologicalAddress;
      };
      bridge.getAppName = function () {
        return topoicalAppInfo
      }
      bridge.getTenantName = function () {
        return teamName;
      };

      bridge.getRegion = function () {
        return regionName;
      };

      bridge.getGroupId = function () {
        return groupId;
      };
      // 拓扑图点击服务事件
      bridge.handleClickService = function (nodeDetails, isflag) {
        if (isflag) {
          dispatch(
            // 跳转应用
            routerRedux.push(
              `/team/${teamName}/region/${regionName}/apps/${nodeDetails.app_id}/overview`
            )
          );
        } else {
          dispatch(
            // 跳转组件
            routerRedux.push(
              `/team/${teamName}/region/${regionName}/components/${nodeDetails.service_alias}/overview`
            )
          );
        }
      };

      // 拓扑图点击依赖服务事件
      bridge.handleClickRelation = function (relation) {
        dispatch(
          routerRedux.push(
            `/team/${teamName}/region/${regionName}/components/${relation.service_alias}/overview`
          )
        );
      };
      // 拓扑图点击终端弹出事件
      bridge.handleClickTerminal = function (relation) {
        const terminalPath = buildTopologyWebConsolePath(teamName, regionName, relation && relation.service_alias);
        if (!terminalPath) {
          return;
        }
        that.setState({
          teamName: teamName,
          regionName: regionName,
          appAlias: relation.service_alias,
        }, () => {
          const link = document.getElementById('links');
          if (link) {
            link.click();
          }
        })
      };

      // 拓扑图点击构建事件
      bridge.handleClickBuild = function (relation, detailes) {
        if (relation == 'build') {
          that.setState({
            closes: false,
            start: false,
            updated: false,
            build: true,
            appAlias: detailes.service_alias,
            promptModal: 'build'
          })
        }
      }
      // 拓扑图点击更新事件
      bridge.handleClickUpdate = function (relation, detailes) {
        if (relation == 'update') {
          that.setState({
            closes: false,
            start: false,
            updated: true,
            appAlias: detailes.service_alias,
            promptModal: 'rolling'
          })
        }
      }
      // 拓扑图点击关闭事件
      bridge.handleClickCloses = function (relation, detailes) {
        if (relation == 'closes') {
          that.setState({
            closes: true,
            start: false,
            updated: false,
            appAlias: detailes.service_alias,
            promptModal: 'stop',
            keyes: !that.state.keyes
          })
        }
      }
      // 拓扑图点击启动事件
      bridge.handleClickStart = function (relation, detailes) {
        if (relation == 'start') {
          that.setState({
            start: true,
            closes: false,
            updated: false,
            appAlias: detailes.service_alias,
            promptModal: 'start',
            keyes: !that.state.keyes
          })
        }

      }
      // 拓扑图点击删除事件
      bridge.handleClickDelete = function (relation, detailes) {
        if (relation == 'deleteApp') {
          that.setState({
            flag: true,
            appAlias: detailes.service_alias
          })
        }

      }
    } catch (e) {
    }
  }
  // 删除
  cancelDeleteApp = (isOpen = true) => {
    this.setState({ flag: false });
  };
  handleDeleteApp = () => {
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const { group_id: groupId, dispatch } = this.props;
    const timestamp = new Date().getTime();

    dispatch({
      type: 'appControl/deleteApp',
      payload: {
        team_name: teamName,
        app_alias: this.state.appAlias
      },
      callback: () => {
        this.cancelDeleteApp(false);
        this.refreshFrame()
        dispatch({
          type: 'global/fetchGroups',
          payload: {
            team_name: teamName
          }
        });
        dispatch(
          routerRedux.replace(`/team/${teamName}/region/${regionName}/apps/${groupId}/overview?refresh=${timestamp}`)
        );
      }
    });
  };

  // 关闭
  handleOffHelpfulHints = () => {
    this.setState({
      promptModal: null,
      closes: false,
    });
  };
  saveRef = ref => {
    this.ref = ref;
  };
  getChildCom = () => {
    if (this.ref) {
      return this.ref.getWrappedInstance({});
    }
    return null;
  };
  handleOperation = state => {
    const { actionIng } = this.state;
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const { group_id: groupId, dispatch } = this.props;
    const timestamp = new Date().getTime();

    if (actionIng) {
      notification.warning({ message: formatMessage({ id: 'notification.warn.executing' }) });
      return;
    }
    const operationMap = {
      putReStart: formatMessage({ id: 'notification.success.operationRestart' }),
      putStart: formatMessage({ id: 'notification.success.operationStart' }),
      putStop: formatMessage({ id: 'notification.success.operationClose' }),
      putUpdateRolling: formatMessage({ id: 'notification.success.operationUpdata' }),
      putBuild: formatMessage({ id: 'notification.success.deployment' })
    };
    dispatch({
      type: `appControl/${state}`,
      payload: {
        team_name: teamName,
        app_alias: this.state.appAlias,
      },
      callback: res => {
        if (res) {
          notification.success({
            message: operationMap[state]
          });
        }
        this.handleOffHelpfulHints();
        dispatch(
          routerRedux.push(
            `/team/${teamName}/region/${regionName}/apps/${groupId}/overview?refresh=${timestamp}`
          )
        );
      }
    });
  };
  handleJumpAgain = () => {
    const { promptModal } = this.state;
    if (promptModal === 'build') {
      this.handleDeploy();
      return null;
    }
    const parameter =
      promptModal === 'stop'
        ? 'putStop'
        : promptModal === 'start'
          ? 'putStart'
          : promptModal === 'restart'
            ? 'putReStart'
            : promptModal === 'build'
              ? 'putBuild'
              : promptModal === 'rolling'
                ? 'putUpdateRolling'
                : '';
    this.handleOperation(parameter);
  };
  refreshFrame = () => {
    if (this.topologyFrame) this.topologyFrame.refresh();
  }
  //构建
  handleDeploy = () => {
    const { actionIng, appAlias } = this.state;
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    const { build_upgrade, dispatch } = this.props;
    if (actionIng) {
      notification.warning({ message: formatMessage({ id: 'notification.warn.executing' }) });
      return;
    }

    dispatch({
      type: 'appControl/putDeploy',
      payload: {
        team_name: teamName,
        app_alias: appAlias,
        group_version: '',
        is_upgrate: ''
      },
      callback: res => {
        if (res) {
          notification.success({ message: formatMessage({ id: 'notification.success.deployment' }) });
        }
        this.handleOffHelpfulHints();
        this.refreshFrame()
      }
    });
  };
  render() {
    const { deleteAppLoading, reStartLoading, stopLoading, startLoading, updateRollingLoading, flagHeight, iframeHeight } = this.props
    const { flag, promptModal, closes, start, updated, keyes, teamName, regionName, appAlias, build } = this.state
    const terminalPath = buildTopologyWebConsolePath(teamName, regionName, appAlias);
    const codeObj = {
      start: formatMessage({ id: 'topology.Topological.start' }),
      stop: formatMessage({ id: 'topology.Topological.stop' }),
      rolling: formatMessage({ id: 'topology.Topological.rolling' }),
      build: formatMessage({ id: 'topology.Topological.build' })
    };
    return (
      // eslint-disable-next-line jsx-a11y/iframe-has-title
      <div key={keyes} style={{ height: iframeHeight || 400, width: '100%' }}>
        {flag && (
          <ConfirmModal
            onOk={this.handleDeleteApp}
            onCancel={this.cancelDeleteApp}
            loading={deleteAppLoading}
            title={formatMessage({ id: 'confirmModal.component.delete.title' })}
            desc={formatMessage({ id: 'confirmModal.delete.component.desc' })}
            subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
          />
        )}
        {(closes || start || updated || build) && (
          <Modal
            title="友情提示"
            visible={promptModal}
            className={styless.TelescopicModal}
            onOk={this.handleJumpAgain}
            onCancel={this.handleOffHelpfulHints}
            confirmLoading={
              promptModal === 'stop'
                ? stopLoading
                : promptModal === 'start'
                  ? startLoading
                  : promptModal === 'rolling'
                    ? updateRollingLoading
                    : !promptModal
            }
          >
            <p style={{ textAlign: 'center' }}>
              {formatMessage({ id: 'topology.Topological.determine' })}{codeObj[promptModal]}{formatMessage({ id: 'topology.Topological.now' })}
            </p>
          </Modal>
        )}
        {terminalPath && (
          <Link id="links" to={terminalPath} target="_blank" />
        )}
        <TopologyHost
          ref={graph => { this.topologyFrame = graph; }}
          bridge={this.topologyBridge}
          mode="access"
          selectedServiceAlias={globalUtil.getSlidePanelComponentID()}
          key={keyes}
        />
      </div>
    );
  }
}

export default Joinmode;
