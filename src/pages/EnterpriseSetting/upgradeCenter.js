import React, { PureComponent } from 'react';
import { Tabs } from 'antd';
import { formatMessage } from '@/utils/intl';
import OnlineUpgrade from './onlineUpgrade';
import OfflineUpgrade from './offlineUpgrade';

export default class UpgradeCenter extends PureComponent {
  render() {
    return (
      <Tabs defaultActiveKey="online" destroyInactiveTabPane>
        <Tabs.TabPane tab={formatMessage({ id: 'offlineUpgrade.online' })} key="online">
          <OnlineUpgrade {...this.props} />
        </Tabs.TabPane>
        <Tabs.TabPane tab={formatMessage({ id: 'offlineUpgrade.platform' })} key="platform">
          <OfflineUpgrade {...this.props} kind="platform" />
        </Tabs.TabPane>
        <Tabs.TabPane tab={formatMessage({ id: 'offlineUpgrade.environment' })} key="environment">
          <OfflineUpgrade {...this.props} kind="build-environment" />
        </Tabs.TabPane>
      </Tabs>
    );
  }
}
