import { Col, Form, message, Modal, Row, Table, Tooltip } from 'antd';
import { connect } from 'dva';
import moment from 'moment';
import React, { PureComponent } from 'react';
import globalUtil from '../../../../utils/global';
import handleAPIError from '../../../../utils/error';
import cookie from '../../../../utils/cookie';
import styles from '../../Index.less';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { getInstanceDisplayStatus } from './instanceStatusHelpers';

@connect()
@Form.create()
class Index extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      visible: false,
      instanceInfo: null,
      language: cookie.get('language') === 'zh-CN',
    };
  }

  showModal = podName => {
    const { isHelm = false } = this.props;
    if (this.props.resolveCurrentInstance && !isHelm) {
      this.props.resolveCurrentInstance(podName, current => this.fetchInstanceDetails(current, false));
    } else {
      this.fetchInstanceDetails(podName, isHelm);
    }
  };

  componentWillUnmount() {
    this.detailRequest = null;
  }

  fetchInstanceDetails = (podName, isHelm = false, retry = true) => {
    const { dispatch, appAlias } = this.props;
    const request = {};
    this.detailRequest = request;
    const actionType = isHelm ? 'appControl/fetchHelmInstanceDetails' : 'appControl/fetchInstanceDetails';

    dispatch({
      type: actionType,
      handleError: !isHelm && this.props.resolveCurrentInstance ? error => {
        if (this.detailRequest !== request) return;
        if (!error.response || error.response.status !== 404) {
          handleAPIError(error);
          return;
        }
        this.props.resolveCurrentInstance(podName, current => {
          if (this.detailRequest === request && retry && current !== podName) {
            this.fetchInstanceDetails(current, false, false);
          }
        });
      } : undefined,
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appAlias,
        pod_name: podName
      },
      callback: res => {
        if (res && this.detailRequest === request) {
          const isVisible = JSON.stringify(res.bean) === '{}';
          this.setState({
            instanceInfo: res.bean,
            visible: !isVisible
          });
          message.destroy();
          if (isVisible) {
            message.warning(<FormattedMessage id='notification.warn.notYet'/>);
          }
        }
      }
    });
  };
  handleOk = () => {
    this.setState({
      visible: false
    });
  };

  handleCancel = () => {
    this.setState({
      visible: false
    });
  };
  handleMore = () => {
    const { handleMore } = this.props;
    if (handleMore) {
      handleMore(false);
    }
  };

  containerState = state => {
    const { podType } = this.props;
    const states = state ? state.toLowerCase() : state;
    const isJobType = podType === 'job';

    switch (states) {
      case 'running':
        return <span style={{ color: '#39aa56' }}><FormattedMessage id='componentOverview.body.tab.overview.instance.operation'/></span>;
      case 'waiting':
        return <span style={{ color: '#39aa56' }}><FormattedMessage id='componentOverview.body.tab.overview.instance.waiting'/></span>;
      case 'terminated':
        return isJobType
          ? <span style={{ color: '#70b7fa' }}><FormattedMessage id='componentOverview.body.tab.overview.instance.completed'/></span>
          : <span style={{ color: 'rgb(205, 2, 0)' }}><FormattedMessage id='componentOverview.body.tab.overview.instance.terminated'/></span>;
      default:
        return <span>{state}</span>;
    }
  };

  schedulingBox = list => {
    return (
      <div className={styles.podChipGrid}>
        {list &&
          list.length > 0 &&
          list.map((item, idx) => {
            const { pod_status: podStatus, pod_name: podName } = item;
            const displayStatus = getInstanceDisplayStatus(podStatus);
            const stateColor = globalUtil.fetchStateColor(displayStatus);
            const shortPodName = podName
              ? podName.length > 22
                ? `…${podName.slice(-14)}`
                : podName
              : `pod-${idx + 1}`;
            return (
              <Tooltip
                key={podName || idx}
                title={
                  <div>
                    <div>{podName}</div>
                    <div>
                      <FormattedMessage id="componentOverview.body.tab.overview.instance.tooltip" />
                    </div>
                  </div>
                }
              >
                <button
                  type="button"
                  className={styles.podChip}
                  onClick={() => {
                    this.showModal(podName);
                  }}
                >
                  <span
                    className={styles.podChipDot}
                    style={{ backgroundColor: stateColor }}
                  />
                  <span className={styles.podChipStatus}>
                    {globalUtil.fetchStateText(displayStatus)}
                  </span>
                  <span className={styles.podChipName}>{shortPodName}</span>
                </button>
              </Tooltip>
            );
          })}
      </div>
    );
  };
  render() {
    const { new_pods: newPods, old_pods: oldPods, podType, status } = this.props;
    const { instanceInfo, visible, language } = this.state;
    const isOldPods = oldPods && oldPods.length > 0;
    return (
      <div>
        <Modal
          title={instanceInfo && instanceInfo.name}
          width="1000px"
          visible={visible}
          onOk={this.handleOk}
          onCancel={this.handleCancel}
          bodyStyle={{ height: '500px', overflow: 'auto' }}
          footer={null}
        >
          <div>
            {instanceInfo && JSON.stringify(instanceInfo) !== '{}' && (
              <div className={styles.instanceBox}>
                <div>
                  <ul className={language ? styles.instanceInfo : styles.en_instanceInfo }>
                    <li>
                      <span><FormattedMessage id='componentOverview.body.tab.overview.instance.node'/></span>
                      <Tooltip title={instanceInfo.node_ip}>
                        <span className="rbd-mono">{instanceInfo.node_ip || '-'}</span>
                      </Tooltip>
                    </li>
                    <li>
                      <span><FormattedMessage id='componentOverview.body.tab.overview.instance.time'/></span>
                      <span>
                        {moment(instanceInfo.start_time)
                          .locale('zh-cn')
                          .format('YYYY-MM-DD HH:mm:ss')}
                      </span>
                    </li>

                    <li>
                      <span><FormattedMessage id='componentOverview.body.tab.overview.instance.ip'/></span>
                      <Tooltip title={instanceInfo.ip}>
                        <span className="rbd-mono">{instanceInfo.ip || '-'}</span>
                      </Tooltip>
                    </li>

                    <li>
                      <span>{instanceInfo.version ? <FormattedMessage id='componentOverview.body.tab.overview.instance.edition'/> : ''}</span>
                      <span>{instanceInfo.version || ''}</span>
                    </li>
                    <li>
                      <span><FormattedMessage id='componentOverview.body.tab.overview.instance.state'/></span>
                      <span
                        style={{
                          color: globalUtil.fetchStateColor(
                            instanceInfo.status.type_str
                          )
                        }}
                      >
                        {globalUtil.fetchStateText(
                          instanceInfo.status.type_str
                        )}
                      </span>
                    </li>
                    <li>
                      <span><FormattedMessage id='componentOverview.body.tab.overview.instance.namespace'/></span>
                      <span className="rbd-mono">{instanceInfo.namespace || ''}</span>
                    </li>
                    {instanceInfo.status.reason && (
                      <li style={{ width: '100%' }}>
                        <span><FormattedMessage id='componentOverview.body.tab.overview.instance.reason'/></span>
                        <Tooltip title={instanceInfo.status.reason}>
                          <span>
                            {globalUtil.fetchInstanceReasons(
                              instanceInfo.status.reason
                            )}
                          </span>
                        </Tooltip>
                      </li>
                    )}

                    {instanceInfo.status.message && (
                      <li style={{ width: '100%' }}>
                        <span><FormattedMessage id='componentOverview.body.tab.overview.instance.explain'/></span>
                        <Tooltip title={instanceInfo.status.message}>
                          <span>{instanceInfo.status.message}</span>
                        </Tooltip>
                      </li>
                    )}
                    {instanceInfo.status.advice && (
                      <li style={{ width: '100%' }}>
                        <span><FormattedMessage id='componentOverview.body.tab.overview.instance.proposal'/></span>
                        <Tooltip title={instanceInfo.status.advice}>
                          <span>
                            {globalUtil.fetchInstanceAdvice(
                              instanceInfo.status.advice
                            )}
                          </span>
                        </Tooltip>
                      </li>
                    )}
                  </ul>
                </div>

                <div>
                  <div
                    className={styles.logpassed}
                    style={{
                      padding: '10px',
                      color: 'rgba(0, 0, 0, 0.85)',
                      fontSize: '14px'
                    }}
                  >
                    <FormattedMessage id='componentOverview.body.tab.overview.instance.container'/>
                  </div>

                  <div style={{ height: '15px', background: '#fff' }} />
                  <Table
                    rowKey={(record,index) => index}
                    dataSource={instanceInfo.containers}
                    columns={[
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.image'}),
                        dataIndex: 'image',
                        key: 'image',
                        width: '40%',
                        render: image => (
                          <Tooltip title={image}>
                            <span className={`${styles.wordText} rbd-mono`}>{image}</span>
                          </Tooltip>
                        )
                      },
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.memory'}),
                        dataIndex: 'limit_memory',
                        key: 'limit_memory',
                        width: '10%',
                        render: requestMemory => (
                          <Tooltip title={requestMemory || <FormattedMessage id='componentOverview.body.tab.overview.instance.Unlimited'/>}>
                            <span className={styles.wordText}>
                              {requestMemory || <FormattedMessage id='componentOverview.body.tab.overview.instance.Unlimited'/>}
                            </span>
                          </Tooltip>
                        )
                      },
                      {
                        title: 'CPU',
                        dataIndex: 'limit_cpu',
                        key: 'limit_cpu',
                        width: '10%',
                        render: val => (
                          <span className={styles.wordText}>
                            {val || <FormattedMessage id='componentOverview.body.tab.overview.instance.Unlimited'/>}
                          </span>
                        )
                      },
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.creation'}),
                        dataIndex: 'started',
                        key: 'started',
                        width: '20%',
                        render: started =>
                          moment(started)
                            .locale('zh-cn')
                            .format('YYYY-MM-DD HH:mm:ss')
                      },
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.Staue'}),
                        dataIndex: 'state',
                        key: 'state',
                        align: 'center',
                        width: '10%',

                        render: state => (
                          <span className={styles.wordText}>
                            {(state && this.containerState(state)) || '-'}
                          </span>
                        )
                      },
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.Explain'}),
                        dataIndex: 'reason',
                        key: 'reason',
                        width: '10%',
                        render: reason => (
                          <span className={styles.wordText}>
                            {reason || '-'}
                          </span>
                        )
                      }
                    ]}
                    pagination={{
                      hideOnSinglePage: true,
                      pageSize: 999,
                      current: 1
                    }}
                  />
                </div>

                <div>
                  <div style={{ height: '15px', background: '#fff' }} />
                  <div
                    className={styles.logpassed}
                    style={{
                      padding: '10px',
                      color: 'rgba(0, 0, 0, 0.85)',
                      fontSize: '14px'
                    }}
                  >
                    <FormattedMessage id='componentOverview.body.tab.overview.instance.event'/>
                  </div>
                  <div style={{ height: '15px', background: '#fff' }} />
                  <Table
                    dataSource={instanceInfo.events}
                    rowKey={(record,index) => index}
                    columns={[
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.type'}),
                        dataIndex: 'type',
                        key: 'type',
                        width: '10%',
                        render: type => (
                          <span className={styles.wordText}>{type}</span>
                        )
                      },
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.Reason'}),
                        dataIndex: 'reason',
                        key: 'reason',
                        width: '15%',
                        render: reason => (
                          <Tooltip title={reason}>
                            <span className={styles.wordText}>{reason}</span>
                          </Tooltip>
                        )
                      },
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.Time'}),
                        dataIndex: 'age',
                        key: 'age',
                        width: '25%',
                        render: age => (
                          <span className={styles.wordText}>{age}</span>
                        )
                      },
                      {
                        title:formatMessage({id:'componentOverview.body.tab.overview.instance.Explain'}),
                        dataIndex: 'message',
                        key: 'message',
                        width: '50%',
                        render: messages => (
                          <Tooltip title={messages}>
                            <span className={styles.wordText}>{messages}</span>
                          </Tooltip>
                        )
                      }
                    ]}
                    pagination={{
                      hideOnSinglePage: true,
                      pageSize: 999,
                      current: 1
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </Modal>
        <Row
          gutter={isOldPods ? 16 : 0}
          style={{
            margin: isOldPods ? '4px 0' : '0'
          }}
        >
          {isOldPods && (
            <Col
              xs={10}
              xm={10}
              md={10}
              lg={10}
              xl={10}
              style={{ background: 'transparent' }}
            >
              {oldPods &&
                this.schedulingBox(oldPods, oldPods && oldPods.length)}
            </Col>
          )}

          {isOldPods && (
            <Col xs={4} xm={4} md={4} lg={4} xl={4}>
              <div>
                <p style={{ margin: '8px 0', textAlign: 'center', fontSize: 12, color: '#64748b' }}>
                  <FormattedMessage id='componentOverview.body.tab.overview.instance.Updating'/> &#8680;
                </p>
              </div>
            </Col>
          )}

          <Col
            xs={isOldPods ? 10 : 24}
            xm={isOldPods ? 10 : 24}
            md={isOldPods ? 10 : 24}
            lg={isOldPods ? 10 : 24}
            xl={isOldPods ? 10 : 24}
            style={{ background: 'transparent' }}
          >
            {newPods && this.schedulingBox(newPods, oldPods && oldPods.length)}
          </Col>
        </Row>
        {!newPods && !oldPods && (
          <div className={this.props.inline ? styles.podInlineEmpty : styles.podBlockEmpty}>
            <FormattedMessage
              id={
                podType === 'vm' && status && ['starting', 'waiting', 'restoring'].includes(status.status)
                  ? 'componentOverview.body.tab.overview.instance.vmPreparing'
                  : 'componentOverview.body.tab.overview.instance.noRun'
              }
            />
          </div>
        )}
      </div>
    );
  }
}

export default Index;
