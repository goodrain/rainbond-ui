import { Tabs, Card, Spin, Empty, Alert } from 'antd';
import AppPubSubSocket from '../../utils/appPubSubSocket';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import ReactDOM from "react-dom"
import React, { PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import PageHeaderLayout from '../../layouts/PageHeaderLayout';
import userUtil from '../../utils/user';
import dateUtil from '../../utils/date-util';
import global from '../../utils/global';
import pageheaderSvg from '@/utils/pageHeaderSvg';
import PluginCapacity from './pluginCapacity'
import styles from './index.less'
const { TabPane } = Tabs;

@connect(({ user, list, loading, global, index }) => ({
    user: user.currentUser,
    list,
    loading: loading.models.list,
    rainbondInfo: global.rainbondInfo,
    enterprise: global.enterprise,
    isRegist: global.isRegist,
    oauthLongin: loading.effects['global/creatOauth'],
    certificateLongin: loading.effects['global/putCertificateType'],
    overviewInfo: index.overviewInfo
}))
export default class index extends PureComponent {
    constructor(props) {
        super(props);
        this.state = {
            activeKey: '',
            ClustersList: [],
            clustersLoading: true,  
        };
        this.socket = null;
    }
    componentDidMount() {
        this.handleLoadEnterpriseClusters()
    }

    componentDidUpdate(prevProps, prevState) {
        const prevSearch = (prevProps.location && prevProps.location.search) || '';
        const currentSearch = (this.props.location && this.props.location.search) || '';
        if (prevSearch !== currentSearch && this.state.ClustersList.length > 0) {
            const activeKey = this.getTargetRegionName(this.state.ClustersList);
            if (activeKey && activeKey !== this.state.activeKey) {
                this.setState({ activeKey });
            }
        }
    }

    getTargetRegionName = (clusters = []) => {
        const { location } = this.props;
        const params = new URLSearchParams((location && location.search) || '');
        const regionNameFromQuery = params.get('regionName');
        const currentRegionName = global.getCurrRegionName();

        if (regionNameFromQuery && clusters.some(item => item.region_name === regionNameFromQuery)) {
            return regionNameFromQuery;
        }

        if (currentRegionName && clusters.some(item => item.region_name === currentRegionName)) {
            return currentRegionName;
        }

        return clusters[0]?.region_name || '';
    }

    syncRegionQuery = (regionName, replace = false) => {
        const { dispatch, location, user } = this.props;
        const enterpriseId = user?.enterprise_id || global.getCurrEnterpriseId();
        if (!enterpriseId || !regionName) {
            return;
        }
        const currentSearch = (location && location.search) || '';
        const params = new URLSearchParams(currentSearch);
        if (params.get('regionName') === regionName) {
            return;
        }
        params.set('regionName', regionName);
        dispatch(
            (replace ? routerRedux.replace : routerRedux.push)(
                `/enterprise/${enterpriseId}/extension?${params.toString()}`
            )
        );
    }

    onChange = key => {
        this.setState({ activeKey: key });
        this.syncRegionQuery(key);
    };
    callback = (key) => {

    }
    getFallbackUserClusters = () => {
        const { user } = this.props;
        const teams = (user && Array.isArray(user.teams) && user.teams) || [];
        const seen = new Set();
        const clusters = [];
        teams.forEach(team => {
            const regions = (team && Array.isArray(team.region) && team.region) || [];
            regions.forEach(region => {
                const regionName = region && region.team_region_name;
                if (regionName && !seen.has(regionName)) {
                    seen.add(regionName);
                    clusters.push({
                        region_name: regionName,
                        region_alias: region.team_region_alias || regionName
                    });
                }
            });
        });
        return clusters;
    };

    // 获取企业的集群信息（非管理员失败或为空时自动回退至用户已授权集群）
    handleLoadEnterpriseClusters = () => {
        const { dispatch } = this.props;
        const eid = global.getCurrEnterpriseId();
        const applyClusters = rawClusters => {
            const clusters =
                Array.isArray(rawClusters) && rawClusters.length > 0
                    ? rawClusters
                    : this.getFallbackUserClusters();
            const activeKey = this.getTargetRegionName(clusters);
            this.setState(
                {
                    ClustersList: clusters,
                    activeKey,
                    clustersLoading: false
                },
                () => {
                    if (activeKey) {
                        this.syncRegionQuery(activeKey, true);
                    }
                }
            );
        };

        dispatch({
            type: 'region/fetchEnterpriseClusters',
            payload: {
                enterprise_id: eid
            },
            callback: res => {
                if (res && res.status_code == 200) {
                    applyClusters(res.list || []);
                } else {
                    applyClusters([]);
                }
            },
            handleError: () => {
                applyClusters([]);
            }
        });
    };

    render() {
        const { activeKey, ClustersList, clustersLoading } = this.state;
        const { user } = this.props;
        const isAdmin = userUtil.isCompanyAdmin(user);
        return (
            <PageHeaderLayout
                title={formatMessage({id: 'extensionEnterprise.title'})}
                content={formatMessage({id: 'extensionEnterprise.desc'})}
                titleSvg={pageheaderSvg.getPageHeaderSvg('extension',18)}
                isContent={true} 
            >
                <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message={
                        isAdmin
                            ? '插件按作用域自动分发：团队级插件显示在左侧「插件」区，应用级插件显示在应用顶部二级 Tab，平台级插件收纳在左下角「设置 → 平台插件」'
                            : '当前为团队成员视角：可浏览当前空间可用集群的扩展插件；集群级插件的安装与卸载需联系企业管理员操作'
                    }
                />
                {!clustersLoading && ClustersList.length > 0 ? (
                    <Tabs onChange={this.onChange} activeKey={activeKey} destroyInactiveTabPane className={styles.setTabs} type="card">
                        {ClustersList.map((item) => {
                            const { region_alias, region_name } = item
                            return <TabPane tab={region_alias} key={region_name}>
                                        <PluginCapacity type={true} isAdmin={isAdmin} regionName={region_name} regionAlias={region_alias}/>
                                    </TabPane>
                        })}
                    </Tabs>
                ):(
                    <div className={styles.spin}>
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
                    </div>   
                )}
                {clustersLoading && 
                    <div className={styles.spin}>
                        <Spin />
                    </div>  
                }
            </PageHeaderLayout>
        );
    }
}
