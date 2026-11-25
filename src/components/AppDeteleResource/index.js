/* eslint-disable prettier/prettier */
import React, { PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import { Alert, Button, Modal, Table, Row, Col, Icon, Tag, Badge, Tooltip, notification } from 'antd';
import { UpOutlined, DownOutlined, FrownOutlined } from '@ant-design/icons';
import globalUtil from '../../utils/global';
import appUtil from '../../utils/app';
import styles from './index.less'
@connect(
    ({ loading, user }) => ({
        batchDeleteLoading: loading.effects['appControl/putBatchDelete'],
        currentUser: user.currentUser
    }),
    null,
    null,
    {
        pure: false
    }
)

export default class AppDeteleResource extends PureComponent {
    constructor(props) {
        super(props);
        this.state = {

        };
    }

    handleDeleteResource = () => {
        const { dispatch, onCancel, group_id, team_name, regionName, onSuccess, skipRedirect, infoList, currentUser } = this.props;
        const impact = (infoList && infoList.crd_deletion_impact) || {};
        const isEnterpriseAdmin = !!(currentUser && currentUser.is_enterprise_admin);
        dispatch({
          type: 'application/deleteGroupAllResource',
          payload: {
            team_name,
            group_id,
            cascade_crd: !!(impact.requires_cascade && isEnterpriseAdmin),
            deletion_revision: infoList.deletion_revision
          },
          callback: res => {
            if (res && res.status_code === 200) {
              notification.success({ message: formatMessage({id:'notification.success.delete'}) });
              onCancel()
              if (onSuccess) {
                onSuccess(res);
              }
              if (!skipRedirect) {
                dispatch({ type: 'application/clearGroupDetail' });
                dispatch({
                  type: 'global/fetchGroups',
                  payload: { team_name }
                });
                dispatch(routerRedux.replace(`/team/${team_name}/region/${regionName}/index`));
              }
            }
          }
        });
      };
    handleExpandIcon = (props) => {
        if (
            (props.record.services_info && props.record.services_info.length > 0) ||
            (props.record.config_groups && props.record.config_groups.length > 0) ||
            (props.record.k8s_resources && props.record.k8s_resources.length > 0) ||
            (props.record.domains && props.record.domains.length > 0) ||
            (props.record.app_share_records && props.record.app_share_records.length > 0)
        ) {
            if (props.expanded) {//有数据-展开时候图标
                return (
                    <a
                        style={{ marginright: '0px' }}
                        onClick={(e) => {
                            props.onExpand(props.record, e);
                        }}
                    >
                        {formatMessage({id:'button.fold'})}
                    </a>
                );
            } else {//有数据-未展开时候图标
                return (
                    <a
                        style={{ marginRight: '0px' }}
                        onClick={(e) => {
                            props.onExpand(props.record, e);
                        }}
                    >
                        {formatMessage({id:'button.more'})}
                    </a>
                );
            }
        }
    }
    render() {
        const { onCancel, onOk, infoList, isflag, desc, subDesc, goBack, onDelete, loading, currentUser } = this.props;
        const { } = this.state;
        const impact = (infoList && infoList.crd_deletion_impact) || {};
        const crdNames = (impact.crds || []).map(item => item.name).filter(Boolean).join(', ');
        const crdCount = impact.crd_count || (impact.crds || []).length;
        const isEnterpriseAdmin = !!(currentUser && currentUser.is_enterprise_admin);
        const cascadeDisabled = !!(impact.inspection_error || (impact.requires_cascade && !isEnterpriseAdmin));
        const confirmDesc = impact.inspection_error
            ? formatMessage({id:'appOverview.app.delete.crdImpactUnavailable'}, { reason: impact.inspection_error })
            : impact.has_crd
            ? formatMessage({id:'appOverview.app.delete.crdImpact'}, {
                crdNames: crdNames || '-',
                crCount: impact.cr_count || 0,
                otherAppCount: impact.other_app_count || 0,
                unownedCount: impact.unowned_cr_count || 0
            })
            : desc;
        let confirmSubDesc = subDesc;
        if (impact.requires_cascade) {
            confirmSubDesc = isEnterpriseAdmin
                ? formatMessage({id:'appOverview.app.delete.crdCascadeWarning'})
                : formatMessage({id:'appOverview.app.delete.crdAdminRequired'});
        }
        const deletionWaitHint = impact.has_crd
            ? loading
                ? formatMessage({id:'appOverview.app.delete.crdDeleting'}, {
                    crdCount,
                    crCount: impact.cr_count || 0
                })
                : formatMessage({id:'appOverview.app.delete.crdWaitHint'})
            : null;
        const columns = [
            {
                dataIndex: 'name',
                key: 'name',
                width: '30%',
                render: (text, record) => {
                    if (record.services_info) {
                        return (
                            <div>
                                {record.name}
                                <span className={styles.tableNameSpan}>{record.services_info.length}</span>
                            </div>
                        )
                    } else if (record.config_groups) {
                        return (
                            <div>
                                {record.name}
                                <span className={styles.tableNameSpan}>{record.config_groups.length}</span>
                            </div>
                        )
                    } else if (record.k8s_resources) {
                        return (
                            <div>
                                {record.name}
                                <span className={styles.tableNameSpan}>{record.k8s_resources.length}</span>
                            </div>
                        )
                    } else if (record.domains) {
                        return (
                            <div>
                                {record.name}
                                <span className={styles.tableNameSpan}>{record.domains.length}</span>
                            </div>
                        )
                    } else if (record.app_share_records) {
                        const records = record.app_share_records.length > 0 && record.app_share_records.filter(i=>i.name && i.name.trim())
                        return (
                            <div>
                                {record.name}
                                <span className={styles.tableNameSpan}>{records.length}</span>
                            </div>
                        )
                    }
                }
            },
            {
                title: '',
                dataIndex: '',
                width: '5%',
                align: 'center'
            }
        ]
        const data = []
        if(infoList){
            Object.keys(infoList).map((item)=>{
                if(item == 'services_info' && infoList[item].length > 0){
                    data.push({
                        name: formatMessage({id:'appOverview.app.delete.table.th.service'}),
                        services_info: infoList[item] || []
                    })
                }else if(item == 'config_groups' && infoList[item].length > 0){
                    data.push({
                        name: formatMessage({id:'appOverview.app.delete.table.th.configGroups'}),
                        config_groups: infoList[item] || []
                    })
                }else if(item == 'k8s_resources' && infoList[item].length > 0){
                    data.push({
                        name: formatMessage({id:'appOverview.app.delete.table.th.k8s'}),
                        k8s_resources: infoList[item] || []
                    })
                }else if(item == 'domains' && infoList[item].length > 0){
                    data.push({
                        name: formatMessage({id:'appOverview.app.delete.table.th.domains'}),
                        domains: infoList[item] || []
                    })
                }else if(item == 'app_share_records' && infoList[item].length > 0){
                    data.push({
                        name: formatMessage({id:'appOverview.app.delete.table.th.shareRecords'}),
                        app_share_records: infoList[item] || []
                    })
                }
            })
        }
        return (
            <Modal
                title={formatMessage({id:'appOverview.app.delete.title'})}
                bodyStyle={{ minHeight: isflag ? '240px' : '500px', maxHeight: '70vh', overflowY: 'auto' }}
                visible
                width={600}
                closable={!loading}
                maskClosable={!loading}
                onCancel={loading ? undefined : onCancel}
                footer={!isflag ? [
                    <Button onClick={onCancel}> <FormattedMessage id='button.cancel'/> </Button>,
                    <Button
                      type="primary"
                      disabled={!infoList?.deletion_revision}
                      onClick={onDelete}
                    >
                      {formatMessage({id:'button.delete'})}
                    </Button>
                ] : [
                    <Button disabled={loading} onClick={onCancel}> <FormattedMessage id='button.cancel'/> </Button>,
                    <Button disabled={loading} onClick={goBack}> {formatMessage({id:'button.last_step'})} </Button>,
                    <Button
                      type="primary"
                      loading={loading}
                      disabled={!infoList?.deletion_revision || cascadeDisabled || loading}
                      onClick={this.handleDeleteResource}
                    >
                      {loading
                          ? formatMessage({id:'appOverview.app.delete.deletingButton'})
                          : formatMessage({id:'button.confirm'})}
                    </Button>
                ]}
            >
                {isflag ? (
                    <div>
                        {deletionWaitHint && (
                            <Alert
                                showIcon
                                type={loading ? 'info' : 'warning'}
                                message={deletionWaitHint}
                            />
                        )}
                        <div className={styles.content}>
                            <div className={styles.inner}>
                                <span className={styles.icon}>
                                    <Icon type="exclamation-circle-o" />
                                </span>
                                <div className={styles.desc}>
                                    <p>{confirmDesc}</p>
                                    <p>{confirmSubDesc}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <Table
                        dataSource={data}
                        rowKey={(record,index) => index}
                        showHeader={false}
                        pagination={false}
                        expandIconColumnIndex={1}
                        expandIconAsCell={false}
                        expandIcon={this.handleExpandIcon}
                        expandedRowRender={record => {
                            if (record.services_info && record.services_info.length > 0) {
                                return <>
                                    <div className={styles.titleDesc}>
                                        <div className={styles.componentName}>{formatMessage({id:'appOverview.app.delete.table.td.serviceName'})}</div>
                                        <div className={styles.storageName}>{formatMessage({id:'appOverview.app.delete.table.td.storageName'})}</div>
                                    </div>
                                    {record.services_info.map((item) => {
                                        return (
                                            <div className={styles.tableBox}>
                                                <div className={styles.storageContent}>
                                                    <div className={styles.serviceName}>
                                                        <p style={{ margin: 0 }}>
                                                            {item.status && <Badge status={appUtil.appStatusToBadgeStatus(item.status)} />}
                                                            {item.service_name}
                                                            {item.is_related && <Tooltip title={formatMessage({id:'appOverview.app.delete.table.td.related'})}> <span style={{ color: '#8b8b8b' }}>（{formatMessage({id:'appOverview.app.delete.table.td.related'})}）</span></Tooltip>}
                                                        </p>
                                                    </div>
                                                    <div className={styles.volumeName}>
                                                        {item.volume.length > 0 ? item.volume.map((v) => {
                                                            return (
                                                                <Tag className={styles.tags} color="blue">{v}</Tag>
                                                            )
                                                        }) : '-'}
                                                    </div>
                                                </div>

                                            </div>
                                        )
                                    })}
                                </>
                            } else if (record.config_groups && record.config_groups.length > 0) {
                                return <>
                                    <div className={styles.titleDesc}>
                                        <div className={styles.componentName}>{formatMessage({id:'appOverview.app.delete.table.td.appConfigGroups'})}</div>
                                    </div>
                                    <div className={styles.configGroups}>
                                        {record.config_groups.map((item) => {
                                            return (
                                                <Tag className={styles.tags} color="blue">{item}</Tag>
                                            )
                                        })}
                                    </div>
                                </>
                            } else if (record.k8s_resources && record.k8s_resources.length > 0) {
                                return <>
                                    <div className={styles.titleDesc}>
                                        <div className={styles.componentName}>{formatMessage({id:'appOverview.app.delete.table.td.k8s'})}</div>
                                    </div>
                                    <div className={styles.k8sResources}>
                                        {record.k8s_resources.map((item) => {
                                            return (
                                                <Tag className={styles.tags} color="blue">{item.name}（{item.type}）</Tag>
                                            )
                                        })}
                                    </div>
                                </>
                            } else if (record.domains && record.domains.length > 0) {
                                return <>
                                    <div className={styles.titleDesc}>
                                        <div className={styles.componentName}>{formatMessage({id:'appOverview.app.delete.table.td.domain'})}</div>
                                    </div>
                                    <div className={styles.k8sResources}>
                                        {record.domains.map((item) => {
                                            return (
                                                <Tag className={styles.tags} color="blue">{item}</Tag>
                                            )
                                        })}
                                    </div>
                                </>
                            } else if (record.app_share_records && record.app_share_records.length > 0) {
                                return <>
                                    <div className={styles.titleDesc}>
                                        <div className={styles.componentName}>{formatMessage({id:'appOverview.app.delete.table.td.shareRecords'})}</div>
                                    </div>
                                    <div className={styles.k8sResources}>
                                        {record.app_share_records.map((item) => {
                                            return (item != null && item != '') && (
                                                <Tag className={styles.tags} color="blue">{item.name}（{item.version}）</Tag>
                                            )
                                        })}
                                    </div>
                                </>
                            } else {
                                return <>

                                </>
                            }
                        }}
                        columns={columns}
                    />
                )}
            </Modal>
        );
    }
}
