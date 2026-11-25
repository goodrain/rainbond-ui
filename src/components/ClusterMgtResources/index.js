import React, { Component } from 'react';
import { Skeleton } from 'antd';
import { formatMessage } from '@/utils/intl';
import { connect } from 'dva';
import Charts from '../ClusterEcharts/Echarts'
import styles from './index.less'

@connect()

class Index extends Component {
    render() {
        const { rowClusterInfo, showInfo, titleIcon, titleText } = this.props;
        const {
            all_nodes,
            node_ready,
            total_cpu,
            total_memory,
            used_cpu,
            used_memory,
            run_pod_number
        } = rowClusterInfo
        const cpuKnown = used_cpu != null && total_cpu > 0;
        const memoryKnown = used_memory != null && total_memory > 0;
        const cpuUsed = cpuKnown ? Number((used_cpu * 100 / total_cpu).toFixed(2)) : null;
        const memoryUsed = memoryKnown ? Number((used_memory * 100 / total_memory).toFixed(2)) : null;
        const gib = mib => mib == null ? '-' : Number((mib / 1024).toFixed(2));
        const cpuRemaining = cpuKnown ? Number(Math.max(total_cpu - used_cpu, 0).toFixed(2)) : '-';
        const memoryRemaining = memoryKnown ? gib(Math.max(total_memory - used_memory, 0)) : '-';
        return (
            <>
                <div className={styles.cardContainer}>
                    <div className={styles.cardHeader}>
                        <div className={styles.cardTitleStyle}>
                            <span>{titleIcon}</span>
                            <span>{titleText}</span>
                        </div>
                    </div>
                    <div className={styles.cardBody}>
                        {rowClusterInfo && Object.keys(rowClusterInfo).length > 0 && showInfo ?
                            <div className={styles.clusterMetrics}>
                                <div className={styles.clusterMetricItem}>
                                    <div className={styles.clusterMetricTitle}>{formatMessage({id:'enterpriseColony.mgt.cluster.assignedCpu'})}</div>
                                    <div className={styles.clusterMetricValue}>
                                        <span>{used_cpu ?? '-'}</span>
                                        <em>/{total_cpu ?? '-'} Core</em>
                                    </div>
                                    <div className={styles.clusterMetricDesc}>
                                        {formatMessage({ id: 'enterpriseOverview.overview.remaining' })}
                                        <span>{cpuRemaining}</span>
                                        Core
                                    </div>
                                    <div className={styles.clusterGaugeFloat}>
                                        {cpuKnown && <Charts chartType="progressGauge" keys={'mgtCpuGauge'} unit="%" svalue={cpuUsed} usedValue={cpuUsed} swidth='140px' sheight='140px' />}
                                    </div>
                                </div>
                                <div className={styles.clusterMetricItem}>
                                    <div className={styles.clusterMetricTitle}>{formatMessage({id:'enterpriseColony.mgt.cluster.assignedMemory'})}</div>
                                    <div className={styles.clusterMetricValue}>
                                        <span>{gib(used_memory)}</span>
                                        <em>/{gib(total_memory)} GB</em>
                                    </div>
                                    <div className={styles.clusterMetricDesc}>
                                        {formatMessage({ id: 'enterpriseOverview.overview.remaining' })}
                                        <span>{memoryRemaining}</span>
                                        GB
                                    </div>
                                    <div className={styles.clusterGaugeFloat}>
                                        {memoryKnown && <Charts chartType="progressGauge" keys={'mgtMemoryGauge'} unit="%" svalue={memoryUsed} usedValue={memoryUsed} swidth='140px' sheight='140px' />}
                                    </div>
                                </div>
                                <div className={styles.clusterMetricItem}>
                                    <div className={styles.clusterMetricTitle}>{formatMessage({id:'enterpriseColony.mgt.cluster.node'})}</div>
                                    <div className={styles.clusterMetricValue}>
                                        <span>{node_ready ?? '-'}</span>
                                        <em>/{all_nodes ?? '-'}</em>
                                    </div>
                                    <div className={styles.clusterMetricDesc}>Node</div>
                                </div>
                                <div className={styles.clusterMetricItem}>
                                    <div className={styles.clusterMetricTitle}>{formatMessage({id:'enterpriseColony.mgt.cluster.pods'})}</div>
                                    <div className={styles.clusterMetricValue}>
                                        <span>{run_pod_number ?? '-'}</span>
                                    </div>
                                    <div className={styles.clusterMetricDesc}>Pod</div>
                                </div>
                            </div>
                            :
                            <Skeleton active />
                        }
                    </div>
                </div>
            </>
        );
    }
}

export default Index;
