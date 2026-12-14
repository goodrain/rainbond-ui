import React from 'react';
import classNames from 'classnames';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { clickCloseDetails } from '../store/actions';
import { getStatusColor } from '../utils/color-utils';
import {
  appStatusCN,
  componentStatusCN,
  getNodeList,
  showDetailContent
} from '../utils/node-details-utils';

function buildPermissionMap(userPermission, teamName) {
  const teams = Array.isArray(userPermission) ? userPermission : [];
  if (!teamName || teams.length === 0) return {};
  const matched = teams.filter(item => item && item.team_name === teamName);
  const subModels = (
    matched.length > 0 &&
    matched[0].tenant_actions &&
    matched[0].tenant_actions.team &&
    matched[0].tenant_actions.team.sub_models
  ) || [];
  const perms = {};
  subModels.forEach(item => {
    if (item && item.component && Array.isArray(item.component.perms)) {
      item.component.perms.forEach(entry => {
        if (entry && typeof entry === 'object') {
          Object.assign(perms, entry);
        }
      });
    }
  });
  return perms;
}

class NodeDetails extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props) {
    super(props);
    this.state = { shows: false };
    this.handleClickClose = this.handleClickClose.bind(this);
  }

  getBridge() {
    return this.context && this.context.bridge;
  }

  handleClickClose(ev) {
    ev.preventDefault();
    this.props.clickCloseDetails(this.props.nodeId);
  }

  handleClickService(nodeDetails, isFlag) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickService) bridge.handleClickService(nodeDetails, isFlag);
  }

  handleClickRelation(relation) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickRelation) bridge.handleClickRelation(relation);
  }

  handleClickTerminal(nodeDetails) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickTerminal) bridge.handleClickTerminal(nodeDetails);
  }

  handleClickUpdate(action, nodeDetails) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickUpdate) bridge.handleClickUpdate(action, nodeDetails);
  }

  handleClickBuild(action, nodeDetails) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickBuild) bridge.handleClickBuild(action, nodeDetails);
  }

  handleClickCloses(action, nodeDetails) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickCloses) bridge.handleClickCloses(action, nodeDetails);
  }

  handleClickStart(action, nodeDetails) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickStart) bridge.handleClickStart(action, nodeDetails);
  }

  handleClickDelete(action, nodeDetails) {
    const bridge = this.getBridge();
    if (bridge && bridge.handleClickDelete) bridge.handleClickDelete(action, nodeDetails);
  }

  getOperatorData() {
    const list = (this.props.operatorInfo && this.props.operatorInfo.data) || [];
    return list.find(item => item && item.label === this.props.label) || null;
  }

  renderTools() {
    return (
      <div className="node-details-tools-wrapper">
        <div className="node-details-tools">
          <span title="Close details" className="fa fa-close" onClick={this.handleClickClose} />
        </div>
      </div>
    );
  }

  renderLoading() {
    const node = this.props.nodes.get(this.props.nodeId);
    const label = node ? node.get('label') : this.props.label;
    const status = node ? node.get('cur_status') : '';
    const spinnerClassName = classNames('fa fa-circle-o-notch', { 'fa-spin': this.props.mounted });
    return (
      <div className="node-details">
        {this.renderTools()}
        <div className="node-details-header" style={{ backgroundColor: getStatusColor(status) }}>
          <div className="node-details-header-wrapper">
            <h2 className="node-details-header-label">
              <span className="node-details-text truncate">{label}</span>
            </h2>
            <div className="node-details-relatives truncate">Loading...</div>
          </div>
        </div>
        <div className="node-details-content">
          <div className="node-details-content-loading">
            <span className={spinnerClassName} />
          </div>
        </div>
      </div>
    );
  }

  renderNotAvailable() {
    const operatorData = this.getOperatorData();
    const tools = this.renderTools();
    if (operatorData) {
      return (
        <div className="node-details">
          {tools}
          <div
            className="node-details-header node-details-header-notavailable"
            style={{ backgroundColor: getStatusColor('operator') }}
          >
            <div className="node-details-header-wrapper">
              <h2 className="node-details-header-label">{this.props.label}</h2>
            </div>
          </div>
          <div className="node-details-content">
            <div className="node-details-content-section">
              <div className="node-details-content-section-header" style={{ fontSize: '15px' }}>基本信息</div>
              <div style={{ width: '100%' }}>
                <div style={{ display: 'flex' }}>
                  <div style={{ textAlign: 'right', width: '40%' }}>资源类型：</div>
                  <div style={{ textAlign: 'left', width: '60%' }}>{operatorData.kind}</div>
                </div>
                <div style={{ display: 'flex' }}>
                  <div style={{ textAlign: 'right', width: '40%' }}>内存：</div>
                  <div style={{ textAlign: 'left', width: '60%' }}>{`${operatorData.component_memory}MB`}</div>
                </div>
                <div style={{ display: 'flex' }}>
                  <div style={{ textAlign: 'right', width: '40%' }}>CPU：</div>
                  <div style={{ textAlign: 'left', width: '60%' }}>{`${operatorData.component_cpu}m`}</div>
                </div>
                <div style={{ display: 'flex' }}>
                  <div style={{ textAlign: 'right', width: '40%' }}>磁盘：</div>
                  <div style={{ textAlign: 'left', width: '60%' }}>{`${operatorData.component_disk}MB`}</div>
                </div>
                <div style={{ display: 'flex' }}>
                  <div style={{ textAlign: 'right', width: '40%' }}>运行时间：</div>
                  <div style={{ textAlign: 'left', width: '60%' }}>{operatorData.runtime}</div>
                </div>
                <div style={{ display: 'flex' }}>
                  <div style={{ textAlign: 'right', width: '40%' }}>运行实例数量：</div>
                  <div style={{ textAlign: 'left', width: '60%' }}>{operatorData.readyReplicas}</div>
                </div>
              </div>
            </div>
            <div className="node-details-content-section">
              <div className="node-details-content-section-header" style={{ fontSize: '15px' }}>实例状态</div>
              <div className="operator-pod">
                {(operatorData.pod || []).map(item => (
                  <div key={item.name} className="operator-pod-box">
                    <div className="operator-pod-status" style={{ background: getStatusColor(item.status) }} />
                    <p
                      style={{
                        width: '80%',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                        marginTop: '0px'
                      }}
                      title={item.name}
                    >
                      {item.name}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="node-details">
        {tools}
        <div className="node-details-header node-details-header-notavailable">
          <div className="node-details-header-wrapper">
            <h2 className="node-details-header-label">{this.props.label}</h2>
            <div className="node-details-relatives truncate">n/a</div>
          </div>
        </div>
        <div className="node-details-content">
          <p className="node-details-content-info">
            <strong>{this.props.label}</strong> is currently unavailable.
          </p>
        </div>
      </div>
    );
  }

  renderDetails() {
    const {
      details,
      nodes,
      podDetails,
      diskDetail,
      visitInfo,
      podsList,
      appInfo,
      appModuleInfo,
      appVisitInfo,
      newAppInfo,
      userPermission,
      tenantName
    } = this.props;
    const { shows } = this.state;
    const nodeDetails = details || {};
    const nodeImm = nodes.get(this.props.id);
    const nodeInfo = nodeImm ? nodeImm.toJS() : { label: this.props.label };

    const instanceDetail = Array.isArray(podDetails) ? podDetails : [];
    const instancePods = Array.isArray(podsList) ? podsList : [];
    const visit = (visitInfo && visitInfo.access_urls) || [];
    const disks = (diskDetail && diskDetail.disk && Math.round(diskDetail.disk)) || 0;
    const appInfoObj = Array.isArray(appInfo) ? (appInfo[0] || {}) : (appInfo || {});
    const appModuleObj = appModuleInfo || {};
    const appVisitList = Array.isArray(appVisitInfo) ? appVisitInfo : [];
    const appModuleList = Array.isArray(newAppInfo) ? newAppInfo : [];

    const appCpu = ((appInfoObj.cpu || 0) / 1000).toFixed(2);
    const appMemoryUnit = (appInfoObj.memory || 0) > 1024 ? 'GB' : 'MB';
    const appMemory = (appInfoObj.memory || 0) > 1024 ? (appInfoObj.memory / 1024).toFixed(2) : (appInfoObj.memory || 0);
    const appDiskUnit = (appInfoObj.disk || 0) >= 1048576 ? 'GB' : (appInfoObj.disk || 0) > 1024 ? 'MB' : 'KB';
    const appDiskValue = (appInfoObj.disk || 0) >= 1048576
      ? (appInfoObj.disk / 1024 / 1024).toFixed(2)
      : (appInfoObj.disk || 0) > 1024
        ? (appInfoObj.disk / 1024).toFixed(2)
        : (appInfoObj.disk || 0);
    const appState = appStatusCN(appInfoObj.status);

    const portList = nodeDetails.port_list || {};
    const nodeList = getNodeList(nodeDetails);
    const relationList = nodeDetails.relation_list || {};
    const show = showDetailContent(nodeDetails);
    const containerMemory = nodeDetails.container_memory;
    const permissionObj = buildPermissionMap(userPermission, tenantName);

    const isFlag = Boolean(nodeInfo.is_flag);
    const isHelm = nodeInfo.cur_status === 'helm';
    const instanceCount = instancePods.filter(item => item && item.pod_status === 'RUNNING').length;
    const appComponents = appModuleList.filter(item => item && item.app_id === nodeDetails.app_id);

    const elapsedSec = nodeDetails.start_time
      ? Math.max(0, Math.floor((Date.now() - new Date(nodeDetails.start_time).getTime()) / 1000))
      : 0;
    const days = Math.floor(elapsedSec / 86400);
    const hours = Math.floor((elapsedSec % 86400) / 3600);
    const minutes = Math.floor((elapsedSec % 3600) / 60);
    const seconds = elapsedSec % 60;

    return (
      <div className="node-details">
        {this.renderTools()}
        <div
          className="node-details-header"
          style={{ backgroundColor: isHelm ? getStatusColor('helm') : getStatusColor(nodeDetails.cur_status) }}
        >
          <div className="node-details-header-wrapper" style={{ padding: '16px 36px 0px 36px' }}>
            <h2 className="node-details-header-label" title={nodeInfo.label}>
              {nodeDetails.id === 'The Internet' ? (
                <span className="node-details-text truncate">{nodeInfo.label}</span>
              ) : (
                <a onClick={() => this.handleClickService(nodeDetails, isFlag)}>
                  <span className="node-details-text truncate">{nodeInfo.label}</span>
                  <span style={{ verticalAlign: 'middle' }} className="fa fa-angle-right" />
                </a>
              )}
            </h2>

            {nodeDetails.id === 'The Internet' || nodeDetails.cur_status === 'operator' ? null : (
              nodeDetails.cur_status === 'third_party' && !isHelm ? (
                <div className="node-details-header-relatives">
                  <table style={{ width: '100%' }}>
                    <tbody>
                      <tr><td style={{ width: '100%', textAlign: 'center' }}>第三方服务</td></tr>
                    </tbody>
                  </table>
                </div>
              ) : nodeDetails.cur_status === 'third_party' && isHelm ? (
                <div className="node-details-header-relatives">
                  <table style={{ width: '100%' }}>
                    <tbody>
                      <tr><td style={{ width: '100%', textAlign: 'center' }}>Helm应用</td></tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="node-details-header-relatives" style={{ width: '121%', paddingTop: '6px', marginLeft: '-36px' }}>
                  {isFlag ? (
                    <table style={{ width: '100%', padding: '5px 0px', background: 'rgba(255,255,255,0.2)' }}>
                      <tbody>
                        <tr style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '0px 34px' }}>
                          <td style={{ cursor: 'pointer', position: 'relative', marginRight: '40px' }}>
                            <div
                              onMouseOver={() => this.setState({ shows: true })}
                              title="访问"
                              style={{ fontSize: '20px' }}
                              className="iconfont icon-icon_web"
                            />
                            {shows && (
                              <div
                                onMouseLeave={() => this.setState({ shows: false })}
                                style={{ position: 'absolute', left: '-20%', top: '85%', paddingTop: '15px', zIndex: 10 }}
                              >
                                <div style={{ width: '360px', background: '#fff', padding: '0px 10px', fontSize: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', borderRadius: '4px', maxHeight: '200px', overflow: 'auto' }}>
                                  {appVisitList.map((item, idx) => {
                                    const first = item && item.access_info && item.access_info[0];
                                    if (!first || !first.access_urls || !first.access_urls[0]) return null;
                                    return (
                                      <a
                                        key={`${first.service_cname}-${idx}`}
                                        style={{ color: 'rgba(0,0,0,.65)', lineHeight: '30px', textDecoration: 'underline', display: 'block' }}
                                        href={first.access_urls[0]}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        {first.service_cname}
                                      </a>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  ) : (
                    <table style={{ width: '100%', padding: '5px 0px', background: 'rgba(255,255,255,0.2)' }}>
                      <tbody>
                        <tr style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '0px 34px' }}>
                          {nodeDetails.cur_status === 'running' && visit.length > 0 && Object.keys(portList).length > 0 && (
                            <td style={{ cursor: 'pointer', position: 'relative', marginRight: '40px' }}>
                              <div
                                onMouseOver={() => this.setState({ shows: true })}
                                title="访问"
                                style={{ fontSize: '20px' }}
                                className="iconfont icon-icon_web"
                              />
                              {shows && (
                                <div
                                  onMouseLeave={() => this.setState({ shows: false })}
                                  style={{ position: 'absolute', left: '-20%', top: '85%', paddingTop: '15px', zIndex: 10 }}
                                >
                                  <div style={{ width: '360px', background: '#fff', padding: '0px 10px', fontSize: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', borderRadius: '4px', maxHeight: '200px', overflow: 'auto' }}>
                                    {Object.keys(portList).map(key => {
                                      const portItem = portList[key];
                                      return (
                                        <div key={key}>
                                          {portItem.outer_url && (
                                            <a
                                              style={{ color: 'rgba(0,0,0,.65)', lineHeight: '30px', textDecoration: 'underline', display: 'block' }}
                                              href={portItem.protocol === 'stream' ? undefined : `${portItem.protocol}://${portItem.outer_url}`}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                            >
                                              {portItem.outer_url.split(':')[0]}
                                            </a>
                                          )}
                                          {(portItem.domain_list || []).map(domain => (
                                            <a
                                              key={domain}
                                              style={{ color: 'rgba(0,0,0,.65)', lineHeight: '30px', textDecoration: 'underline', display: 'block' }}
                                              href={domain}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                            >
                                              {domain}
                                            </a>
                                          ))}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </td>
                          )}
                          {nodeDetails.cur_status !== 'undeploy' && permissionObj.visit_web_terminal && (
                            <td style={{ cursor: 'pointer', marginRight: '40px' }}>
                              <a
                                onClick={() => this.handleClickTerminal(nodeDetails)}
                                title="终端"
                                style={{ fontSize: '20px', fontWeight: '600' }}
                                className="iconfont icon-terminalzhongduan"
                              />
                            </td>
                          )}
                          {(nodeDetails.cur_status === 'undeploy' || nodeDetails.cur_status === 'closed') && permissionObj.construct ? (
                            <td style={{ cursor: 'pointer', marginRight: '40px' }} title="构建">
                              <a
                                onClick={() => this.handleClickBuild('build', nodeDetails)}
                                style={{ fontSize: '20px', fontWeight: '600' }}
                                className="iconfont icon-dabaoxiazai"
                              />
                            </td>
                          ) : permissionObj.update ? (
                            <td style={{ cursor: 'pointer', marginRight: '40px' }} title="更新">
                              <a
                                onClick={() => this.handleClickUpdate('update', nodeDetails)}
                                style={{ fontSize: '20px', fontWeight: '600' }}
                                className="iconfont icon-shuaxin"
                              />
                            </td>
                          ) : null}
                          {nodeDetails.cur_status === 'closed' && permissionObj.start ? (
                            <td style={{ cursor: 'pointer', marginRight: '40px' }} title="启动">
                              <a
                                onClick={() => this.handleClickStart('start', nodeDetails)}
                                style={{ fontSize: '20px', fontWeight: '600' }}
                                className="iconfont icon-qidong1"
                              />
                            </td>
                          ) : permissionObj.stop && nodeDetails.cur_status !== 'undeploy' ? (
                            <td style={{ cursor: 'pointer', marginRight: '40px' }} title="关闭">
                              <a
                                onClick={() => this.handleClickCloses('closes', nodeDetails)}
                                style={{ fontSize: '20px', fontWeight: '600' }}
                                className="iconfont icon-guanbi"
                              />
                            </td>
                          ) : null}
                          {permissionObj.delete && (
                            <td style={{ cursor: 'pointer' }} title="删除">
                              <a
                                onClick={() => this.handleClickDelete('deleteApp', nodeDetails)}
                                style={{ fontSize: '20px' }}
                                className="iconfont icon-shanchu2"
                              />
                            </td>
                          )}
                        </tr>
                      </tbody>
                    </table>
                  )}
                </div>
              )
            )}
          </div>
        </div>

        <div className="node-details-content">
          {!isFlag ? (
            <>
              {nodeDetails.id !== 'The Internet' && nodeDetails.cur_status !== 'third_party' && nodeDetails.cur_status !== 'operator' && (
                <div className="node-details-content-section">
                  <div className="node-details-content-section-header" style={{ fontSize: '15px' }}>基本信息</div>
                  <div style={{ width: '100%' }}>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>运行状态：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{nodeDetails.status_cn || '部分实例异常'}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>内存：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{`${nodeDetails.total_memory || 0}MB`}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>CPU：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{nodeDetails.container_cpu ? `${nodeDetails.container_cpu}m` : '不限制'}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>磁盘：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{`${disks}MB`}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>运行时间：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>
                        {!nodeDetails.start_time ? '当前状态无运行时间' : `${days}天${hours}小时${minutes}分钟${seconds}秒`}
                      </div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>版本号：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>
                        {!nodeDetails.deploy_version || nodeDetails.deploy_version === 'undefined' ? '当前状态无版本号' : nodeDetails.deploy_version}
                      </div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>运行实例数量：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{instanceCount}</div>
                    </div>
                  </div>
                </div>
              )}

              {nodeDetails.id !== 'The Internet' && nodeDetails.cur_status !== 'third_party' && nodeDetails.cur_status !== 'closed' && nodeDetails.cur_status !== 'undeploy' && instanceDetail.length > 0 && (
                <div className="node-details-content-section">
                  <div className="node-details-content-section-header" style={{ fontSize: '15px' }}>实例中的容器</div>
                  <table style={{ tableLayout: 'fixed', width: '100%' }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left', width: '40%' }}>镜像名称</th>
                        <th style={{ width: '25%', textAlign: 'center' }}>状态</th>
                        <th style={{ width: '35%', textAlign: 'center' }}>说明</th>
                      </tr>
                    </thead>
                    <tbody>
                      {instanceDetail.map((item, idx) => (
                        <tr key={`${item.image}-${idx}`}>
                          <td className="node-details-info-field-value truncate" style={{ textAlign: 'left' }} title={item.image}>{item.image}</td>
                          <td style={{ textAlign: 'center' }}>{item.state === 'Running' ? '运行中' : item.state === 'Waiting' ? '等待中' : '---'}</td>
                          <td className="node-details-info-field-value truncate" title={item.reason} style={{ textAlign: 'center' }}>{item.reason || '---'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {show && nodeList.length > 0 && (
                <div className="node-details-content-section">
                  <table style={{ width: '100%', tableLayout: 'fixed' }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left' }}>服务</th>
                        <th style={{ width: '80px', textAlign: 'right' }}>端口</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nodeList.map((node, nIdx) => {
                        const portMap = node.port_map || {};
                        return Object.keys(portMap).map(key => {
                          const portItem = portMap[key];
                          return (
                            <React.Fragment key={`${nIdx}-${key}`}>
                              {portItem.outer_url && (
                                <tr>
                                  <td style={{ textAlign: 'left', textDecoration: 'underline', cursor: 'pointer' }}>
                                    <a style={{ color: '#3c3c5a' }} href={`${portItem.protocol}://${portItem.outer_url}`} target="_blank" rel="noopener noreferrer">
                                      {portItem.outer_url.split(':')[0]}
                                    </a>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>{portItem.outer_url.split(':')[1]}</td>
                                </tr>
                              )}
                              {(portItem.domain_list || []).map(domain => (
                                <tr key={domain}>
                                  <td style={{ textAlign: 'left', textDecoration: 'underline', cursor: 'pointer' }}>
                                    <a style={{ color: '#3c3c5a' }} href={domain} target="_blank" rel="noopener noreferrer">{domain}</a>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>80</td>
                                </tr>
                              ))}
                              {portItem.is_inner_service && (
                                <tr>
                                  <td style={{ textAlign: 'left' }}>{node.service_cname}</td>
                                  <td style={{ textAlign: 'right' }}>{portItem.mapping_port}</td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        });
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {show && Object.keys(portList).length > 0 && (
                <div className="node-details-content-section">
                  <table style={{ width: '100%', tableLayout: 'fixed' }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left' }}>服务</th>
                        <th style={{ width: '80px', textAlign: 'right' }}>端口</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.keys(portList).map(key => {
                        const portItem = portList[key];
                        return (
                          <React.Fragment key={key}>
                            {portItem.outer_url && (
                              <tr>
                                <td style={{ textAlign: 'left', textDecoration: portItem.protocol === 'stream' ? 'none' : 'underline' }}>
                                  <a
                                    style={{ color: '#3c3c5a' }}
                                    href={portItem.protocol === 'stream' ? undefined : `${portItem.protocol}://${portItem.outer_url}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    {portItem.outer_url.split(':')[0]}
                                  </a>
                                </td>
                                <td style={{ textAlign: 'right' }}>{portItem.outer_url.split(':')[1]}</td>
                              </tr>
                            )}
                            {(portItem.domain_list || []).map(domain => (
                              <tr key={domain}>
                                <td style={{ textAlign: 'left', textDecoration: 'underline' }}>
                                  <a style={{ color: '#3c3c5a' }} href={domain} target="_blank" rel="noopener noreferrer">{domain}</a>
                                </td>
                                <td style={{ textAlign: 'right' }}>80</td>
                              </tr>
                            ))}
                            {portItem.is_inner_service && (
                              <tr>
                                <td style={{ textAlign: 'left' }}>{nodeDetails.service_cname}</td>
                                <td style={{ textAlign: 'right' }}>{portItem.mapping_port}</td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <>
              {nodeDetails.id !== 'The Internet' && nodeDetails.cur_status !== 'third_party' && nodeDetails.cur_status !== 'operator' && (
                <div className="node-details-content-section">
                  <div className="node-details-content-section-header" style={{ fontSize: '15px' }}>基本信息</div>
                  <div style={{ width: '100%' }}>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>运行状态：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appState}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>内存：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{`${appMemory}${appMemoryUnit}`}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>CPU：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{`${appCpu}Core`}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>磁盘：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{`${appDiskValue}${appDiskUnit}`}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>组件数量：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appModuleObj.service_num}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>创建时间：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appModuleObj.create_time}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>更新时间：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appModuleObj.update_time}</div>
                    </div>
                  </div>
                </div>
              )}

              {nodeDetails.id !== 'The Internet' && nodeDetails.cur_status !== 'operator' && isHelm && (
                <div className="node-details-content-section">
                  <div className="node-details-content-section-header" style={{ fontSize: '15px' }}>基本信息</div>
                  <div style={{ width: '100%' }}>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>运行状态：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appModuleObj.status === 'deployed' ? '已部署' : '运行中'}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>内存：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{`${appInfoObj.memory || 0}MB`}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>CPU：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appModuleObj.cpu ? `${appCpu}Core` : '不限制'}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>服务数量：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appModuleObj.service_num}</div>
                    </div>
                    <div style={{ display: 'flex' }}>
                      <div style={{ textAlign: 'right', width: '40%' }}>版本号：</div>
                      <div style={{ textAlign: 'left', width: '60%' }}>{appModuleObj.version}</div>
                    </div>
                  </div>
                </div>
              )}

              {appComponents.length > 0 && nodeDetails.cur_status !== 'closed' && nodeDetails.cur_status !== 'undeploy' && (
                <div className="node-details-content-section">
                  <div className="node-details-content-section-header" style={{ fontSize: '15px' }}>应用的组件</div>
                  <table style={{ tableLayout: 'fixed', width: '100%' }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center', width: '33%' }}>组件名</th>
                        <th style={{ width: '33%', textAlign: 'center' }}>内存</th>
                        <th style={{ width: '33%', textAlign: 'center' }}>状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {appComponents.map(item => (
                        <tr key={item.id || item.service_cname}>
                          <td
                            onClick={() => this.handleClickRelation(item)}
                            className="node-details-info-field-value truncate"
                            style={{ textAlign: 'center', textDecoration: 'underline', cursor: 'pointer' }}
                            title={item.service_cname}
                          >
                            {item.service_cname}
                          </td>
                          <td style={{ textAlign: 'center' }}>{`${item.component_memory || 0}MB`}</td>
                          <td className="node-details-info-field-value truncate" style={{ textAlign: 'center' }}>
                            {componentStatusCN(item)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {show && Object.keys(relationList).length > 0 && (
            <div className="node-details-content-section">
              <table style={{ width: '100%', tableLayout: 'fixed' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>依赖服务</th>
                    <th style={{ width: '80px', textAlign: 'right' }}>端口</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(relationList).map(key =>
                    (relationList[key] || []).map((item, idx) => (
                      <tr key={`${key}-${idx}`}>
                        <td
                          onClick={() => this.handleClickRelation(item)}
                          style={{ textAlign: 'left', textDecoration: 'underline', cursor: 'pointer' }}
                        >
                          {item.service_cname}
                        </td>
                        <td style={{ textAlign: 'right' }}>{item.mapping_port}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {show && (nodeDetails.pod_list || []).length > 0 && (
            <div className="node-details-content-section">
              <table style={{ width: '100%', tableLayout: 'fixed' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>实例</th>
                    <th style={{ width: '80px', textAlign: 'right' }}>使用内存</th>
                  </tr>
                </thead>
                <tbody>
                  {(nodeDetails.pod_list || []).map((value, idx) => (
                    <tr key={`${value.pod_name}-${idx}`}>
                      <td style={{ textAlign: 'left' }}>{value.pod_name}</td>
                      <td style={{ textAlign: 'right' }}>{`${containerMemory || 0}M`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  render() {
    if (this.props.notFound) {
      return this.renderNotAvailable();
    }
    if (this.props.details) {
      return this.renderDetails();
    }
    return this.renderLoading();
  }
}

export default connectTopology(
  state => ({
    nodes: state.get('nodes'),
    selectedNodeId: state.get('selectedNodeId'),
    podDetails: state.get('podDetails'),
    diskDetail: state.get('diskDetail'),
    visitInfo: state.get('visitInfo'),
    podsList: state.get('podsList'),
    appInfo: state.get('appInfo'),
    appModuleInfo: state.get('appModuleInfo'),
    appVisitInfo: state.get('appVisitInfo'),
    newAppInfo: state.get('newAppInfo'),
    userPermission: state.get('userPermission'),
    tenantName: state.get('tenantName'),
    operatorInfo: state.get('operatorInfo')
  }),
  { clickCloseDetails }
)(NodeDetails);
