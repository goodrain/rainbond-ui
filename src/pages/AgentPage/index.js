import { createAgentChatBridge } from '../../services/agentChatBridge';
import React, { Component } from 'react';
import { Button, Icon, Spin } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import { formatMessage } from '@/utils/intl';
import { SystemJS } from '../../utils/importPlugins';
import { createAgentAppLoader } from '../../utils/agentAppLoader';
import {
  selectAgentPlugin,
  isEnabledAgentPlugin,
  publicAgentUser,
  safeAgentReturnPath
} from '../../utils/agentPagePolicy';
import { isRainbondInfoAgentEnabled } from '../../utils/agentVisibility';
import {
  getAgentPageAccess,
  getInstalledAgentPagePlugins,
  createAgentUserReader
} from '../../services/agentPage';
import globalUtil from '../../utils/global';
import cookie from '../../utils/cookie';
import styles from './index.less';

const loadAgentApp = createAgentAppLoader(SystemJS);
const text = (key) => formatMessage({ id: `agentPage.${key}` });

@connect(({ user, global, agent }) => ({
  currentUser: user.currentUser,
  rainbondInfo: global.rainbondInfo,
  initialDraft: agent && agent.draft
}))
export default class AgentPage extends Component {
  state = { status: 'loading', plugin: null };

  componentDidMount() {
    this.active = true;
    this.initialDraft = this.props.initialDraft || '';
    this.props.dispatch({ type: 'agent/hide' });
    this.load();
  }

  componentDidUpdate(prevProps) {
    if (this.scopeKey(prevProps) !== this.scopeKey(this.props)) {
      if (
        (prevProps.currentUser || {}).user_id !==
        (this.props.currentUser || {}).user_id
      ) {
        this.initialDraft = '';
      }
      this.load();
    } else if (this.instance) {
      try {
        this.instance.update(this.options());
      } catch (error) {
        this.disposeInstance();
        this.setState({ status: 'failed' });
      }
    }
  }

  componentWillUnmount() {
    this.active = false;
    this.generation += 1;
    this.disposeInstance();
  }

  query = (props = this.props) =>
    new URLSearchParams((props.location && props.location.search) || '');

  regionName = (props = this.props) => {
    const user = props.currentUser || {};
    return (
      (props.match && props.match.params && props.match.params.regionName) ||
      cookie.get('region_name') ||
      (user.teams &&
        user.teams[0] &&
        user.teams[0].region &&
        user.teams[0].region[0] &&
        user.teams[0].region[0].team_region_name) ||
      ''
    );
  };

  scopeKey = (props) =>
    JSON.stringify([
      props.currentUser && props.currentUser.user_id,
      props.currentUser && props.currentUser.enterprise_id,
      this.regionName(props),
      isRainbondInfoAgentEnabled(props.rainbondInfo)
    ]);

  buildContext = () => {
    const user = publicAgentUser(this.props.currentUser);
    const query = this.query();
    return {
      user,
      enterpriseId: user.enterprise_id,
      regionName: this.regionName(),
      teamName: query.get('teamName') || '',
      appId: query.get('appId') || '',
      sessionId: query.get('sessionId') || '',
      locale: cookie.get('language') || 'zh-CN',
      theme: { primaryColor: globalUtil.getPublicColor('primary-color') },
      initialDraft: this.initialDraft || ''
    };
  };

  options = () => {
    const scope = this.scopeKey(this.props);
    const generation = this.generation;
    if (!this.chatBridge || this.chatBridgeGeneration !== generation) {
      this.chatBridgeGeneration = generation;
      const plugin = this.agentInstallation || this.state.plugin;
      this.chatBridge =
        plugin &&
        createAgentChatBridge({
          regionName: this.regionName(),
          pluginName: plugin.name,
          readUser: () => this.props.currentUser,
          isActive: () =>
            this.active &&
            this.generation === generation &&
            scope === this.scopeKey(this.props),
          onSelect: (value) => {
            const query = this.query();
            ['teamName', 'appId', 'sessionId'].forEach((key) => {
              if (value[key]) query.set(key, value[key]);
              else query.delete(key);
            });
            this.props.dispatch(
              routerRedux.replace(
                `/agent/${encodeURIComponent(
                  this.regionName()
                )}?${query.toString()}`
              )
            );
          }
        });
    }
    return {
      page: 'other',
      context: this.buildContext(),
      bridge: {
        actions: {
          back: this.back,
          ...(this.props.currentUser &&
          this.props.currentUser.is_enterprise_admin &&
          this.state.plugin &&
          this.state.plugin.name
            ? { openSettings: this.openSettings }
            : {})
        },
        capabilities: { agentChat: 2 },
        api: {
          ...(this.chatBridge || {}),
          getCurrentUser: createAgentUserReader(
            () => this.props.currentUser,
            () =>
              this.active &&
              this.generation === generation &&
              scope === this.scopeKey(this.props)
          )
        }
      }
    };
  };

  navigate = (path) => this.props.dispatch(routerRedux.push(path));
  back = () => this.navigate(safeAgentReturnPath(this.query().get('returnTo')));
  openExtension = () =>
    this.navigate(
      `/enterprise/${encodeURIComponent(
        this.buildContext().enterpriseId
      )}/extension`
    );
  openSettings = () => {
    if (
      !this.props.currentUser ||
      !this.props.currentUser.is_enterprise_admin ||
      !this.state.plugin
    )
      return;
    const { enterpriseId, regionName } = this.buildContext();
    this.navigate(
      `/enterprise/${encodeURIComponent(
        enterpriseId
      )}/plugins/${encodeURIComponent(regionName)}/${encodeURIComponent(
        this.state.plugin.name
      )}?regionName=${encodeURIComponent(regionName)}`
    );
  };

  disposeInstance = () => {
    const instance = this.instance;
    this.instance = null;
    try {
      if (instance) instance.unmount();
    } catch (error) {
      // A broken plugin cleanup must not prevent navigation or a fresh load.
    } finally {
      if (this.slot) this.slot.textContent = '';
    }
  };

  load = async (reload = false) => {
    const generation = (this.generation || 0) + 1;
    this.generation = generation;
    const scope = this.scopeKey(this.props);
    const isCurrent = () =>
      this.active &&
      this.generation === generation &&
      scope === this.scopeKey(this.props);
    this.disposeInstance();
    this.setState({ status: 'loading', plugin: null });
    try {
      const { enterpriseId, regionName } = this.buildContext();
      if (!isRainbondInfoAgentEnabled(this.props.rainbondInfo)) {
        this.setState({ status: 'hidden' });
        return;
      }
      if (!enterpriseId || !regionName) {
        this.setState({ status: 'noRegion' });
        return;
      }
      const access = await getAgentPageAccess();
      if (!isCurrent()) return;
      if (!access.can_open_agent) {
        this.setState({ status: 'denied' });
        return;
      }
      const plugins = await getInstalledAgentPagePlugins(
        enterpriseId,
        regionName
      );
      if (!isCurrent()) return;
      const plugin = selectAgentPlugin(plugins);
      if (!plugin) {
        this.setState({ status: 'missing' });
        return;
      }
      this.agentInstallation = plugin;
      this.setState({ plugin });
      if (!isEnabledAgentPlugin(plugin)) {
        this.setState({ status: 'disabled' });
        return;
      }
      if (plugin.plugin_type !== 'JSInject') {
        this.setState({ status: 'upgrade' });
        return;
      }
      const app = await loadAgentApp(plugin, regionName, {
        reload: reload ? Date.now() : undefined
      });
      if (!isCurrent()) return;
      const container = document.createElement('div');
      container.style.height = '100%';
      this.slot.appendChild(container);
      const instance = await app.mount(container, this.options());
      if (
        !instance ||
        typeof instance.update !== 'function' ||
        typeof instance.unmount !== 'function'
      ) {
        if (instance && typeof instance.unmount === 'function')
          instance.unmount();
        const error = new Error('Invalid application lifecycle');
        error.code = 'AGENT_APP_UPGRADE_REQUIRED';
        throw error;
      }
      if (!isCurrent()) {
        instance.unmount();
        container.remove();
        return;
      }
      this.instance = instance;
      this.setState({ status: 'ready' });
      this.props.dispatch({ type: 'agent/saveDraft', payload: '' });
    } catch (error) {
      if (!isCurrent()) return;
      this.disposeInstance();
      this.setState({
        status:
          error && error.code === 'AGENT_APP_UPGRADE_REQUIRED'
            ? 'upgrade'
            : 'failed'
      });
    }
  };

  render() {
    const { status } = this.state;
    const admin =
      this.props.currentUser && this.props.currentUser.is_enterprise_admin;
    const installationState = ['missing', 'disabled', 'upgrade'].includes(
      status
    );
    return (
      <main className={styles.page} aria-label={text('title')}>
        <div
          className={styles.slot}
          ref={(node) => {
            this.slot = node;
          }}
          aria-hidden={status !== 'ready'}
        />
        {status !== 'ready' && (
          <section className={styles.status} role="status" aria-live="polite">
            {status === 'loading' ? (
              <Spin size="large" />
            ) : (
              <Icon
                className={styles.statusIcon}
                type={installationState ? 'appstore' : 'info-circle'}
              />
            )}
            <h1>{text(`${status}.title`)}</h1>
            <p>{text(`${status}.description`)}</p>
            {installationState && !admin && <p>{text('contactAdmin')}</p>}
            <div className={styles.actions}>
              <Button onClick={this.back}>{text('back')}</Button>
              {installationState && admin && (
                <Button type="primary" onClick={this.openExtension}>
                  {text('extension')}
                </Button>
              )}
              {['failed', 'upgrade', 'missing', 'disabled'].includes(
                status
              ) && (
                <Button onClick={() => this.load(true)}>{text('retry')}</Button>
              )}
            </div>
          </section>
        )}
      </main>
    );
  }
}
