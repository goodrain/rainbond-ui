import { createAgentChatBridge } from '../../services/agentChatBridge';
import React, { Component } from 'react';
import { Button, Icon } from 'antd';
import { formatMessage } from '@/utils/intl';
import { publicAgentUser } from '../../utils/agentPagePolicy';
import { createAgentUserReader } from '../../services/agentPage';
import styles from './index.less';

// A DOM boundary for the existing Agent plugin's management and chat pages.
// Its React components are always rendered by the plugin's own ReactDOM.
export default class AgentPluginMount extends Component {
  state = { failed: false };

  componentDidMount() {
    this.active = true;
    this.mount();
  }

  componentDidUpdate(previous) {
    if (
      previous.app !== this.props.app ||
      this.scope(previous) !== this.scope(this.props)
    ) {
      this.mount();
    } else if (this.instance) {
      try {
        this.instance.update(this.options());
      } catch (error) {
        this.dispose();
        this.setState({ failed: true });
      }
    }
  }

  componentWillUnmount() {
    this.active = false;
    this.generation += 1;
    this.dispose();
  }

  scope = (props) => {
    const info = (props.legacyProps && props.legacyProps.baseInfo) || {};
    return JSON.stringify([
      props.page,
      props.pluginName,
      info.region_name,
      info.team_name,
      info.app_id,
      info.currentUser && info.currentUser.user_id,
      info.currentUser && info.currentUser.enterprise_id
    ]);
  };

  options = () => {
    const legacyProps = this.props.legacyProps || {};
    const info = legacyProps.baseInfo || {};
    const user = publicAgentUser(info.currentUser);
    const scope = this.scope(this.props);
    const generation = this.generation;
    if (
      this.props.page === 'other' &&
      this.chatBridgeGeneration !== generation
    ) {
      this.chatBridgeGeneration = generation;
      this.chatBridge = createAgentChatBridge({
        regionName: info.region_name,
        pluginName: this.props.pluginName,
        readUser: () =>
          ((this.props.legacyProps || {}).baseInfo || {}).currentUser,
        isActive: () =>
          this.active &&
          this.generation === generation &&
          scope === this.scope(this.props)
      });
    }
    const canNavigate = typeof legacyProps.jumpRouter === 'function';
    const canOpenSettings =
      this.props.page === 'other' &&
      canNavigate &&
      user.is_enterprise_admin &&
      user.enterprise_id &&
      info.region_name &&
      this.props.pluginName;
    return {
      page: this.props.page || 'root',
      legacyProps,
      context: {
        user,
        enterpriseId: user.enterprise_id,
        teamName: info.team_name || '',
        regionName: info.region_name || '',
        pluginName: this.props.pluginName || '',
        appId: info.app_id || '',
        locale: info.currentLocale === 'en' ? 'en-US' : 'zh-CN',
        theme: { primaryColor: info.colorPrimary }
      },
      bridge: {
        actions: {
          ...(canNavigate
            ? { back: () => legacyProps.jumpRouter('/redirect') }
            : {}),
          ...(canOpenSettings
            ? {
                openSettings: () =>
                  legacyProps.jumpRouter(
                    `/enterprise/${encodeURIComponent(
                      user.enterprise_id
                    )}/plugins/${encodeURIComponent(
                      info.region_name
                    )}/${encodeURIComponent(
                      this.props.pluginName
                    )}?regionName=${encodeURIComponent(info.region_name)}`
                  )
              }
            : {})
        },
        capabilities: { agentChat: 2 },
        api: {
          ...(this.chatBridge || {}),
          getCurrentUser: createAgentUserReader(
            () => ((this.props.legacyProps || {}).baseInfo || {}).currentUser,
            () =>
              this.active &&
              this.generation === generation &&
              scope === this.scope(this.props)
          )
        }
      }
    };
  };

  dispose = () => {
    const instance = this.instance;
    this.instance = null;
    try {
      if (instance) instance.unmount();
    } catch (error) {
      // Do not block the host's navigation if plugin cleanup fails.
    } finally {
      if (this.slot) this.slot.textContent = '';
    }
  };

  mount = async () => {
    const generation = (this.generation || 0) + 1;
    this.generation = generation;
    const scope = this.scope(this.props);
    const isCurrent = () =>
      this.active &&
      generation === this.generation &&
      scope === this.scope(this.props);
    this.dispose();
    this.setState({ failed: false });
    try {
      const app = this.props.app;
      if (!app || app.protocolVersion !== 1 || typeof app.mount !== 'function')
        throw new Error('Invalid Agent application');
      if (
        app.pages !== undefined &&
        (!Array.isArray(app.pages) ||
          !app.pages.includes(this.props.page || 'root'))
      ) {
        throw new Error('Unsupported Agent page');
      }
      const container = document.createElement('div');
      container.style.minHeight = '640px';
      this.slot.appendChild(container);
      const instance = await app.mount(container, this.options());
      if (
        !instance ||
        typeof instance.update !== 'function' ||
        typeof instance.unmount !== 'function'
      ) {
        if (instance && typeof instance.unmount === 'function')
          instance.unmount();
        throw new Error('Invalid Agent lifecycle');
      }
      if (!isCurrent()) {
        instance.unmount();
        container.remove();
        return;
      }
      this.instance = instance;
    } catch (error) {
      if (!isCurrent()) return;
      this.dispose();
      this.setState({ failed: true });
    }
  };

  render() {
    return (
      <div className={styles.root}>
        <div
          ref={(node) => {
            this.slot = node;
          }}
        />
        {this.state.failed && (
          <div className={styles.error} role="alert">
            <Icon type="info-circle" />
            <p>{formatMessage({ id: 'agentPage.upgrade.description' })}</p>
            <Button onClick={this.props.onRetry || this.mount}>
              {formatMessage({ id: 'agentPage.retry' })}
            </Button>
          </div>
        )}
      </div>
    );
  }
}
