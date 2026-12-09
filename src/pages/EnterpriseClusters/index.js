import ModernStatusPill from '../../components/ModernStatusPill';
/* eslint-disable camelcase */
/* eslint-disable no-param-reassign */
/* eslint-disable react/sort-comp */
/* eslint-disable no-underscore-dangle */
import NewbieGuiding from '@/components/NewbieGuiding';
import {
  Alert,
  Button,
  Empty,
  Icon,
  Modal,
  notification,
  Progress,
  Radio,
  Spin,
  Table,
  Tag,
  Tooltip,
  Menu,
  Dropdown
} from 'antd';
import { connect } from 'dva';
import { Link, routerRedux } from 'dva/router';
import React, { PureComponent } from 'react';
import EditClusterInfo from '../../components/Cluster/EditClusterInfo';
import ConfirmModal from '../../components/ConfirmModal';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import globalUtil from '../../utils/global';
import rainbondUtil from '../../utils/rainbond';
import userUtil from '../../utils/user';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import pageheaderSvg from '@/utils/pageHeaderSvg';
import ModernIcon from '../../components/ModernIcon';
import cloud from '../../utils/cloud';
import styles from "./index.less"

const { confirm } = Modal;

@connect(({ user, list, loading, global, index }) => ({
  user: user.currentUser,
  list,
  clusterLoading: loading.effects['region/fetchEnterpriseClusters'],
  rainbondInfo: global.rainbondInfo,
  enterprise: global.enterprise,
  isRegist: global.isRegist,
  oauthLongin: loading.effects['global/creatOauth'],
  delclusterLongin: loading.effects['region/deleteEnterpriseCluster'],
  overviewInfo: index.overviewInfo,
  novices: global.novices
}))
export default class EnterpriseClusters extends PureComponent {
  constructor(props) {
    super(props);
    const { user, enterprise } = this.props;
    const adminer = userUtil.isCompanyAdmin(user);
    this.state = {
      adminer,
      clusters: null,
      editClusterShow: false,
      regionInfo: false,
      text: '',
      delVisible: false,
      guideStep: 1,
      jumpSwitch: true,
      handleType: '',
      isAddClusters: false,
      clusterLoadings: true,
      licenseInfo: null,
      isNeedAuthz: false,
      tableViewportWidth: 0,
      viewMode: 'card'
    };
    this.tableContainerNode = null;
    this.tableResizeObserver = null;
  }
  componentWillMount() {
    const { adminer } = this.state;
    const { dispatch } = this.props;
    if (!adminer) {
      dispatch(routerRedux.push(`/`));
    }
  }
  componentDidMount() {
    this.loadClusters();
    this.handleGetEnterpriseAuthorization();
  }

  componentWillUnmount() {
    if (typeof ResizeObserver === 'undefined') {
      window.removeEventListener('resize', this.handleTableContainerWindowResize);
    }
    if (this.tableResizeObserver) {
      this.tableResizeObserver.disconnect();
      this.tableResizeObserver = null;
    }
    this.tableContainerNode = null;
  }

  setTableContainerNode = node => {
    if (this.tableContainerNode === node) {
      return;
    }

    if (this.tableResizeObserver && this.tableContainerNode) {
      this.tableResizeObserver.unobserve(this.tableContainerNode);
    }

    this.tableContainerNode = node;

    if (!node) {
      return;
    }

    this.updateTableViewportWidth(node.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', this.handleTableContainerWindowResize);
      return;
    }

    if (!this.tableResizeObserver) {
      this.tableResizeObserver = new ResizeObserver(entries => {
        const entry = entries && entries[0];
        if (entry) {
          this.updateTableViewportWidth(entry.contentRect.width);
        }
      });
    }

    this.tableResizeObserver.observe(node);
  };

  handleTableContainerWindowResize = () => {
    if (this.tableContainerNode) {
      this.updateTableViewportWidth(this.tableContainerNode.getBoundingClientRect().width);
    }
  };

  updateTableViewportWidth = width => {
    const nextWidth = Math.round(width || 0);
    if (!nextWidth || nextWidth === this.state.tableViewportWidth) {
      return;
    }

    this.setState({
      tableViewportWidth: nextWidth
    });
  };
  // 获取企业授权信息
  handleGetEnterpriseAuthorization = () => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'region/getEnterpriseLicense',
      payload: {
        enterprise_id: eid
      },
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            licenseInfo: res.bean,
          });
        }
      },
      handleError: error => {
        if (error?.response?.data?.code === 400) {
          this.setState({
            licenseInfo: null,
          });
        }
      }
    });
  };
  handleMandatoryDelete = () => {
    const th = this;
    confirm({
      title: formatMessage({ id: 'enterpriseColony.mgt.cluster.delect' }),
      content: formatMessage({ id: 'enterpriseColony.mgt.cluster.restore' }),
      okText: formatMessage({ id: 'button.determine' }),
      cancelText: formatMessage({ id: 'button.cancel' }),
      onOk() {
        th.handleDelete(true);
        return new Promise((resolve, reject) => {
          setTimeout(Math.random() > 0.5 ? resolve : reject, 1000);
        }).catch(() => {});
      }
    });
  };
  handleDelete = (force = false) => {
    const { regionInfo, handleType } = this.state;
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    if (handleType === 'delete') {
      dispatch({
        type: 'region/deleteEnterpriseCluster',
        payload: {
          region_id: regionInfo.region_id,
          enterprise_id: eid,
          force
        },
        callback: res => {
          if (res && res._condition === 200) {
            this.loadClusters();
            notification.success({ message: formatMessage({ id: 'notification.success.delete' }) });
          }
          this.cancelClusters();
        },
        handleError: res => {
          if (res && res.data && res.data.code === 10050) {
            this.setState({
              delVisible: false
            });
            this.handleMandatoryDelete();
          }
        }
      });
    } else {
      dispatch({
        type: 'cloud/deleteKubernetesCluster',
        payload: {
          enterprise_id: eid,
          clusterID: regionInfo.provider_cluster_id,
        },
        callback: (res) => {
          if (res && res.response_data && res.response_data.code && res.response_data.code === 200) {
            this.loadClusters();
            notification.success({ message: res.response_data.msg })
          }
          this.cancelClusters();
        },
        handleError: res => {
          cloud.handleCloudAPIError(res);
          this.cancelClusters();
        }
      });
    }
  };

  loadClusters = () => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'region/fetchEnterpriseClusters',
      payload: {
        enterprise_id: eid
      },
      callback: res => {
        if (res && res.list && res.list.length > 0) {
          const clusters = [];
          res.list.map((item, index) => {
            const { region_name, enterprise_id } = item
            item.key = `cluster${index}`;
            dispatch({
              type: 'teamControl/fetchPluginUrl',
              payload: {
                enterprise_id: enterprise_id,
                region_name: region_name
              },
              callback: data => {
                if (data && data.bean) {
                  this.setState({
                    isNeedAuthz: data.bean.need_authz
                  })
                }
              }
            })
            if (!item.resource_proxy_status) {
              notification.warning({
                message: formatMessage({ id: 'utils.request.warning' }),
                description:
                  `${item.region_alias}${formatMessage({ id: 'notification.warn.proxy' })}`,
              });
            }
            clusters.push(item);
            return item;
          });
          this.setState({ clusters, clusterLoadings: false });
          globalUtil.putClusterInfoLog(eid, res.list);
        } else {
          this.setState({ clusters: [], clusterLoadings: false });
        }
      }
    });
  };

  cancelEditClusters = () => {
    this.loadClusters();
    this.setState({
      editClusterShow: false,
      text: '',
      regionInfo: false
    });
  };

  handleEdit = item => {
    this.loadPutCluster(item.region_id);
  };

  delUser = (regionInfo, type) => {
    this.setState({
      delVisible: true,
      regionInfo,
      handleType: type,
    });
  };
  cancelClusters = () => {
    this.setState({
      delVisible: false,
      regionInfo: false
    });
  };

  handlUnit = num => {
    if (num) {
      return (num / 1024).toFixed(2) / 1;
    }
    return 0;
  };

  loadPutCluster = regionID => {
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    dispatch({
      type: 'region/fetchEnterpriseCluster',
      payload: {
        enterprise_id: eid,
        region_id: regionID
      },
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            regionInfo: res.bean,
            editClusterShow: true,
            text: formatMessage({ id: 'enterpriseColony.button.edit' })
          });
        }
      }
    });
  };

  handleIsAddClusters = isAddClusters => {
    this.setState({
      isAddClusters
    });
  };
  handleNewbieGuiding = info => {
    const { nextStep } = info;
    const {
      dispatch,
      match: {
        params: { eid }
      }
    } = this.props;
    return (
      <NewbieGuiding
        {...info}
        totals={14}
        handleClose={() => {
          this.handleGuideStep('close');
        }}
        handleNext={() => {
          if (nextStep) {
            this.handleGuideStep(nextStep);
            dispatch(routerRedux.push(`/enterprise/${eid}/addCluster`));
          }
        }}
      />
    );
  };
  handleGuideStep = guideStep => {
    this.setState({
      guideStep
    });
  };
  // 行点击事件
  onClickRow = (record) => {
    return {
      onClick: () => {
        const { jumpSwitch } = this.state;
        const {
          dispatch,
          match: {
            params: { eid }
          }
        } = this.props;
        if (jumpSwitch) {
          dispatch(routerRedux.push(`/enterprise/${eid}/clusters/ClustersMGT/${record.region_id}`));
        }
      },
    };
  }
  menuMouseEnter = () => {
    this.setState({
      jumpSwitch: false
    })
  }
  menuMouseLeave = () => {
    this.setState({
      jumpSwitch: true
    })
  }
  getClusterStatusMeta = data => {
    const states = {
      '0': ['starting', 'edit'],
      '1': ['running', 'run'],
      '2': ['closed', 'down'],
      '3': ['warning', 'maintain'],
      '5': ['abnormal', 'abnormal']
    };
    const [status, label] = data && data.health_status === 'failure'
      ? ['error', 'err']
      : states[data && data.status] || ['warning', 'unknown'];
    return { status, label };
  };

  getUsagePercent = (used, total) => {
    const u = Number(used);
    const t = Number(total);
    if (!t || Number.isNaN(u) || Number.isNaN(t) || t <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round((u / t) * 100)));
  };

  getProgressStrokeColor = percent => {
    if (percent >= 90) return '#FC481B';
    if (percent >= 75) return '#FF8D3C';
    return '#155aef';
  };

  getProviderLabel = provider => {
    switch (provider) {
      case 'ack':
        return 'ACK';
      case 'rke':
        return formatMessage({ id: 'enterpriseColony.table.rke', defaultMessage: '主机自建' });
      case 'tke':
        return 'TKE';
      case 'helm':
        return formatMessage({ id: 'enterpriseColony.table.helm', defaultMessage: 'Helm 对接' });
      default:
        return formatMessage({ id: 'enterpriseColony.table.other', defaultMessage: '直接对接' });
    }
  };

  renderClusterCards = () => {
    const {
      dispatch,
      clusterLoading,
      match: {
        params: { eid }
      }
    } = this.props;
    const { clusters } = this.state;
    const list = Array.isArray(clusters) ? clusters : [];

    if (clusterLoading && list.length === 0) {
      return (
        <div className={styles.emptyWrap}>
          <Spin />
        </div>
      );
    }

    if (list.length === 0) {
      return (
        <div className={styles.emptyWrap}>
          <Empty description="暂无已接入的服务器或集群，点击右上角「添加集群」快速接入" />
        </div>
      );
    }

    const healthyCount = list.filter(
      item => item.status === '1' && item.health_status !== 'failure'
    ).length;
    const totalCpu = list.reduce((sum, item) => sum + (Number(item.total_cpu) || 0), 0);
    const usedCpu = list.reduce((sum, item) => sum + (Number(item.used_cpu) || 0), 0);
    const totalMem = list.reduce((sum, item) => sum + (Number(item.total_memory) || 0), 0);
    const usedMem = list.reduce((sum, item) => sum + (Number(item.used_memory) || 0), 0);

    return (
      <div>
        <div className={styles.summaryStrip}>
          <div className={styles.summaryItem}>
            <div className={styles.summaryLabel}>运行状态</div>
            <div className={styles.summaryValue}>
              {healthyCount} / {list.length}
            </div>
            <div className={styles.summarySub}>健康运行中的集群数</div>
          </div>
          <div className={styles.summaryItem}>
            <div className={styles.summaryLabel}>CPU 总使用量</div>
            <div className={styles.summaryValue}>
              {usedCpu.toFixed(1)} / {totalCpu.toFixed(1)} Core
            </div>
            <div className={styles.summarySub}>
              整体使用率 {this.getUsagePercent(usedCpu, totalCpu)}%
            </div>
          </div>
          <div className={styles.summaryItem}>
            <div className={styles.summaryLabel}>内存总使用量</div>
            <div className={styles.summaryValue}>
              {this.handlUnit(usedMem)} / {this.handlUnit(totalMem)}
            </div>
            <div className={styles.summarySub}>
              整体使用率 {this.getUsagePercent(usedMem, totalMem)}%
            </div>
          </div>
        </div>

        <div className={styles.clusterGrid}>
          {list.map(item => {
            const { status, label } = this.getClusterStatusMeta(item);
            const cpuPercent = this.getUsagePercent(item.used_cpu, item.total_cpu);
            const memPercent = this.getUsagePercent(item.used_memory, item.total_memory);
            return (
              <div
                key={item.region_id || item.region_name}
                className={styles.clusterCard}
                onClick={() =>
                  dispatch(routerRedux.push(`/enterprise/${eid}/clusters/ClustersMGT/${item.region_id}`))
                }
              >
                <div className={styles.clusterCardHeader}>
                  <div className={styles.clusterTitleGroup}>
                    <div className={styles.clusterTitleRow}>
                      <span className={styles.clusterName}>{item.region_alias || item.region_name}</span>
                      <ModernStatusPill status={status}>
                        <FormattedMessage id={`enterpriseColony.table.state.${label}`} />
                      </ModernStatusPill>
                    </div>
                    <div className={styles.clusterMeta}>
                      <span>ID: {item.region_name}</span>
                      <Tag style={{ marginRight: 0 }}>{this.getProviderLabel(item.provider)}</Tag>
                    </div>
                  </div>
                  <div
                    className={styles.clusterActions}
                    onClick={e => e.stopPropagation()}
                  >
                    <Tooltip title={formatMessage({ id: 'enterpriseColony.table.handle.edit' })}>
                      <Button
                        size="small"
                        icon="setting"
                        onClick={() => this.handleEdit(item)}
                      />
                    </Tooltip>
                    {item.scope != 'default' && (
                      <Tooltip title={formatMessage({ id: 'enterpriseColony.table.handle.delete' })}>
                        <Button
                          size="small"
                          type="danger"
                          ghost
                          icon="delete"
                          onClick={() => this.delUser(item, 'delete')}
                        />
                      </Tooltip>
                    )}
                  </div>
                </div>

                <div className={styles.metricRow}>
                  <div className={styles.metricHeader}>
                    <span className={styles.metricLabel}>CPU</span>
                    <span>
                      {item.used_cpu ?? '-'} / {item.total_cpu ?? '-'} Core ({cpuPercent}%)
                    </span>
                  </div>
                  <Progress
                    percent={cpuPercent}
                    showInfo={false}
                    size="small"
                    strokeColor={this.getProgressStrokeColor(cpuPercent)}
                  />
                </div>

                <div className={styles.metricRow}>
                  <div className={styles.metricHeader}>
                    <span className={styles.metricLabel}>内存</span>
                    <span>
                      {item.used_memory == null ? '-' : this.handlUnit(item.used_memory)} /{' '}
                      {item.total_memory == null ? '-' : this.handlUnit(item.total_memory)} ({memPercent}%)
                    </span>
                  </div>
                  <Progress
                    percent={memPercent}
                    showInfo={false}
                    size="small"
                    strokeColor={this.getProgressStrokeColor(memPercent)}
                  />
                </div>

                <div className={styles.clusterCardFooter}>
                  <span className={styles.clusterVersion}>
                    版本：{item.rbd_version || '-'}
                  </span>
                  <div
                    className={styles.clusterFooterBtns}
                    onClick={e => e.stopPropagation()}
                  >
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      onClick={() =>
                        dispatch(
                          routerRedux.push(`/enterprise/${eid}/clusters/ClustersMGT/${item.region_id}`)
                        )
                      }
                    >
                      节点与详情 <Icon type="right" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  render() {
    const {
      delclusterLongin,
      match: {
        params: { eid }
      },
      clusterLoading
    } = this.props;
    const {
      clusters,
      text,
      regionInfo,
      delVisible,
      guideStep,
      handleType,
      isAddClusters,
      licenseInfo,
      clusterLoadings,
      isNeedAuthz,
      tableViewportWidth,
      viewMode
    } = this.state;
    const region_nums = (licenseInfo && licenseInfo.cluster_limit) || 0;
    const isAdd = region_nums === -1 ? false : region_nums <= (clusters && clusters.length);
    const moreSvg = () => (
      <ModernIcon name="ellipsisVertical" size={20} color="#999999" />
    );
    const columns = [
      {
        // title: '名称',
        title: <span>{formatMessage({ id: 'table.tr.name' })}{<Tooltip placement="top" title={formatMessage({ id: 'enterpriseColony.mgt.cluster.intomgt' })}><span className={styles.nameStyle}>{pageheaderSvg.getSvg('helpSvg', 18)}</span></Tooltip>}</span>,
        dataIndex: 'region_alias',
        align: 'center',
        width: 180,
        fixed: 'left',
        render: (val, row) => {
          return (
            <Link to={`/enterprise/${eid}/clusters/ClustersMGT/${row.region_id}`} className={styles.linkStyle}>
              {val}
            </Link>
          );
        }
      },
      {
        // title: '安装方式',
        title: formatMessage({ id: 'table.tr.wayToInstall' }),
        dataIndex: 'provider',
        align: 'center',
        width: 120,
        render: item => {
          switch (item) {
            case 'ack':
              return (
                <span style={{ marginRight: '8px' }} key={item}>
                  ACK
                </span>
              );
            case 'custom':
              return (
                <span style={{ marginRight: '8px' }} key={item}>
                  {/* 自建Kubernetes */}
                  <FormattedMessage id='enterpriseColony.table.custom' />
                </span>
              );
            case 'rke':
              return (
                <Tooltip title={<FormattedMessage id='enterpriseColony.table.rke.tooltip' />}>
                  <span style={{ marginRight: '8px' }} key={item}>
                    {/* 基于主机自建 */}
                    <FormattedMessage id='enterpriseColony.table.rke' />
                  </span>
                </Tooltip>
              );
            case 'tke':
              return (
                <span style={{ marginRight: '8px' }} key={item}>
                  TKE
                </span>
              );
            case 'helm':
              return (
                <span style={{ marginRight: '8px' }} key={item}>
                  {/* Helm对接 */}
                  <FormattedMessage id='enterpriseColony.table.helm' />
                </span>
              );
            default:
              return (
                <span style={{ marginRight: '8px' }} key={item}>
                  {/* 直接对接 */}
                  <FormattedMessage id='enterpriseColony.table.other' />
                </span>
              );
          }
        }
      },
      {
        // title: '内存(GB)',
        title: formatMessage({ id: 'table.tr.memory' }),
        dataIndex: 'total_memory',
        align: 'center',
        width: 120,
        render: (_, item) => {
          return (
            <span
            >
              {item.used_memory == null ? '-' : this.handlUnit(item.used_memory)}/
              {item.total_memory == null ? '-' : this.handlUnit(item.total_memory)}
            </span>
          );
        }
      },
      {
        // title: '内存(GB)',
        title: 'CPU(Core)',
        dataIndex: 'total_cpu',
        align: 'center',
        width: 110,
        render: (_, item) => {
          return (
            <span>{item.used_cpu ?? '-'}/{item.total_cpu ?? '-'}</span>
          );
        }
      },
      {
        // title: '版本',
        title: formatMessage({ id: 'table.tr.versions' }),
        dataIndex: 'rbd_version',
        align: 'center',
        render: val => {
          if (val.length == 0) {
            return "-"
          } else {
            return val
          }
        }
      },
      {
        // title: '状态',
        title: formatMessage({ id: 'table.tr.status' }),
        dataIndex: 'status',
        align: 'center',
        width: 120,
        render: (val, data) => {
          const states = {
            '0': ['starting', 'edit'],
            '1': ['running', 'run'],
            '2': ['closed', 'down'],
            '3': ['warning', 'maintain'],
            '5': ['abnormal', 'abnormal']
          };
          const [status, label] = data.health_status === 'failure'
            ? ['error', 'err']
            : states[val] || ['warning', 'unknown'];
          return (
            <ModernStatusPill status={status}>
              <FormattedMessage id={`enterpriseColony.table.state.${label}`} />
            </ModernStatusPill>
          );
        }
      },
      {
        // title: '操作',
        title: formatMessage({ id: 'table.tr.handle' }),
        dataIndex: 'method',
        className: 'rbd-table-actions',
        align: 'center',
        width: 90,
        fixed: 'right',
        render: (_, item) => {
          const mlist = [
            <a
              onClick={() => {
                this.handleEdit(item);
              }}
            >
              <FormattedMessage id='enterpriseColony.table.handle.edit' />
              {/* 编辑 */}
            </a>
          ];
          if (item.scope != 'default') {
            mlist.push(
              <a onClick={() => { this.delUser(item, 'delete'); }}>
                <FormattedMessage id='enterpriseColony.table.handle.delete' />
                {/* 删除 */}
              </a>
            );
          }
          const MenuList = (
            <Menu
              onMouseEnter={this.menuMouseEnter}
              onMouseLeave={this.menuMouseLeave}
            >
              {mlist.map(item => {
                return <Menu.Item>
                  {item}
                </Menu.Item>
              })}
            </Menu>
          )
          return <Dropdown
            overlay={MenuList}
            placement="bottomLeft"
          >
            <Icon component={moreSvg} style={{ width: '100%' }} />
          </Dropdown>;
        }
      }
    ];

    return (
      <PageHeaderLayout
        title={<FormattedMessage id='enterpriseColony.PageHeaderLayout.title' />}
        content={<FormattedMessage id='enterpriseColony.PageHeaderLayout.content' />}
        titleSvg={pageheaderSvg.getPageHeaderSvg('clusters', 20)}
      >
        {/* 第一行：视图切换与操作按钮 */}
        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            <Radio.Group
              value={viewMode}
              onChange={e => this.setState({ viewMode: e.target.value })}
              size="default"
            >
              <Radio.Button value="card">
                <Icon type="appstore" style={{ marginRight: 5 }} />
                状态卡片
              </Radio.Button>
              <Radio.Button value="table">
                <Icon type="bars" style={{ marginRight: 5 }} />
                列表视图
              </Radio.Button>
            </Radio.Group>
          </div>
          <div className={styles.toolbarRight}>
            <div
              style={{
                display: 'inline-block',
                textAlign: 'center'
              }}
              onMouseLeave={() => {
                this.handleIsAddClusters(false);
              }}
              onMouseEnter={() => {
                this.handleIsAddClusters(isNeedAuthz && isAdd);
              }}
            >
              <Tooltip
                title={`当前集群数量达到授权的最大值（授权最大集群数），请联系好雨商务获取更多授权`}
                visible={isAddClusters}
              >
                <Link to={`/enterprise/${eid}/addCluster`}>
                  <Button type="primary" disabled={isNeedAuthz && (isAdd || clusterLoadings)} icon="plus" >
                    <FormattedMessage id='enterpriseColony.button.text' />
                  </Button>
                </Link>
              </Tooltip>
            </div>
            <Button
              onClick={() => {
                this.loadClusters();
              }}
            >
              <Icon type="reload" />
            </Button>
          </div>
          {guideStep === 1 &&
            this.props.novices &&
            rainbondUtil.handleNewbie(this.props.novices, 'addCluster') &&
            clusters &&
            clusters.length === 0 &&
            this.handleNewbieGuiding({
              tit: formatMessage({ id: 'enterpriseColony.guideStep.title' }),
              desc: formatMessage({ id: 'enterpriseColony.guideStep.desc' }),
              nextStep: 2,
              configName: 'addCluster',
              isSuccess: false,
              conPosition: { right: '100px', bottom: '-180px' },
              svgPosition: { right: '170px', marginTop: '-11px' }
            })}
        </div>
        {/* 第二行：状态卡片视图 / 传统列表视图 */}
        {viewMode === 'card' ? (
          this.renderClusterCards()
        ) : (
          <>
            <Alert
              style={{ marginBottom: '16px' }}
              message={<FormattedMessage id='enterpriseColony.alert.message' />}
            />
            <div ref={this.setTableContainerNode}>
              <Table
                key={`enterprise-clusters-table-${tableViewportWidth}`}
                rowKey={(record, index) => index}
                loading={clusterLoading}
                dataSource={clusters}
                columns={columns}
                pagination={false}
                onRow={this.onClickRow}
                rowClassName={styles.rowStyle}
                scroll={{ x: 1040, y: 420 }}
              />
            </div>
          </>
        )}
        {/* 模态框 */}
        {delVisible && (
          <ConfirmModal
            loading={delclusterLongin}
            title={handleType === 'delete' ? formatMessage({ id: 'confirmModal.cluster.delete.title' }) : formatMessage({ id: 'confirmModal.cluster.unload.title' })}
            subDesc={formatMessage({ id: 'confirmModal.delete.strategy.subDesc' })}
            desc={handleType === 'delete' ? formatMessage({ id: 'confirmModal.delete.cluster.desc' }) : formatMessage({ id: 'confirmModal.unload.cluster.desc' })}
            onOk={() => this.handleDelete(false)}
            onCancel={this.cancelClusters}
          />
        )}
        {this.state.editClusterShow && (
          <EditClusterInfo
            regionInfo={regionInfo}
            title={text}
            eid={eid}
            onOk={this.cancelEditClusters}
            onCancel={this.cancelEditClusters}
          />
        )}
      </PageHeaderLayout>
    );
  }
}
