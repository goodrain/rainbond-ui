import React, { PureComponent } from 'react';
import ModernIcon from '../ModernIcon';
import { Modal } from 'antd';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import { formatMessage, getLocale } from '@/utils/intl';
import memoizeOne from 'memoize-one';
import roleUtil from '../../utils/newRole';
import { isAgentRouteHidden } from '../../utils/agentContext';
import { isRainbondInfoAgentEnabled } from '../../utils/agentVisibility';
import globalUtil from '../../utils/global';
import { buildCommandItems, filterCommandItems, groupCommandItems, nextIndex, isPaletteShortcut } from './helpers';
import styles from './index.less';

@connect(({ user, global, agent, teamControl }) => ({
  visible: !!global.commandPaletteOpen,
  rainbondInfo: global.rainbondInfo,
  agentVisible: !!(agent && agent.visible),
  permissions: teamControl && teamControl.currentTeamPermissionsInfo,
  groupsScope: global.groupsScope,
  currentUser: user.currentUser,
  enterprise: global.enterprise,
  groups: global.groups
}))
class CommandPalette extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      query: '',
      activeIndex: 0
    };
    this.inputRef = React.createRef();
    this.itemRefs = {};
  }

  componentDidMount() {
    window.addEventListener('keydown', this.handleGlobalKeyDown);
  }

  componentDidUpdate(prevProps) {
    if (this.props.visible && prevProps.pathname !== this.props.pathname) {
      this.setVisible(false);
    } else if (!prevProps.visible && this.props.visible) {
      this.setState({ query: '', activeIndex: 0 });
      this.focusFrame = requestAnimationFrame(() => this.inputRef.current && this.inputRef.current.focus());
    }
  }

  componentWillUnmount() {
    window.removeEventListener('keydown', this.handleGlobalKeyDown);
    if (this.focusFrame != null) cancelAnimationFrame(this.focusFrame);
    if (this.props.visible) this.setVisible(false);
  }

  setVisible = visible => this.props.dispatch({ type: 'global/setCommandPaletteOpen', payload: visible });

  handleGlobalKeyDown = event => {
    if (isPaletteShortcut(event)) {
      event.preventDefault();
      this.setVisible(!this.props.visible);
    }
  };

  buildItems = memoizeOne((currentUser, enterprise, groups, currentTeamName, currentRegionName, permissions, showAgent, locale) =>
    buildCommandItems({
      currentUser, enterprise, groups, currentTeamName, currentRegionName, showAgent,
      canCreate: permissions && roleUtil.queryPermissionsInfo(permissions.team, 'team_app_create').isAccess,
      t: (id, defaultMessage) => formatMessage({ id, defaultMessage })
    })
  );

  getFilteredItems = () => {
    const { currentUser, enterprise, groups, groupsScope, permissions, rainbondInfo, agentVisible } = this.props;
    const team = globalUtil.getCurrTeamName();
    const region = globalUtil.getCurrRegionName();
    const currentGroups = groupsScope && groupsScope.team === team && groupsScope.region === region ? groups : null;
    const items = this.buildItems(currentUser, enterprise, currentGroups, team, region, permissions,
      isRainbondInfoAgentEnabled(rainbondInfo) && !agentVisible && !isAgentRouteHidden(),
      getLocale());
    return filterCommandItems(items, this.state.query);
  };

  scrollActiveItemIntoView = index => {
    const node = this.itemRefs[index];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  };

  handleInputChange = event => {
    this.setState({
      query: event.target.value,
      activeIndex: 0
    });
  };

  handleInputKeyDown = event => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const filtered = this.getFilteredItems();
    if (!filtered.length) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const { key } = event;
      this.setState(prev => ({ activeIndex: nextIndex(prev.activeIndex, key, filtered.length) }),
        () => this.scrollActiveItemIntoView(this.state.activeIndex));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = filtered[Math.min(this.state.activeIndex, filtered.length - 1)];
      if (selected) {
        this.executeItem(selected);
      }
    }
  };

  executeItem = item => {
    const { dispatch } = this.props;
    this.setVisible(false);
    if (item.action === 'openAgent') {
      dispatch({ type: 'agent/requestOpen', payload: { source: 'command_palette' } });
      return;
    }
    if (item.path) {
      dispatch(routerRedux.push(item.path));
    }
  };

  render() {
    const { visible } = this.props;
    const { query, activeIndex } = this.state;
    const filteredItems = visible ? this.getFilteredItems() : [];
    const groupedItems = groupCommandItems(filteredItems);
    this.itemRefs = {};
    let flatIndex = 0;

    return (
      <Modal
        visible={visible}
        onCancel={() => this.setVisible(false)}
        footer={null}
        closable={false}
        width={560}
        centered
        bodyStyle={{ padding: 0 }}
        wrapClassName={styles.paletteModal}
        destroyOnClose
      >
        <div className={styles.paletteContainer}>
          <div className={styles.searchBar}>
            <ModernIcon name="search" size={18} className={styles.searchIcon} />
            <input
              ref={this.inputRef}
              type="text"
              role="combobox"
              aria-label={formatMessage({ id: 'header.command.trigger' })}
              aria-expanded={visible}
              aria-controls="rbd-command-options"
              aria-activedescendant={filteredItems.length ? `rbd-command-${Math.min(activeIndex, filteredItems.length - 1)}` : undefined}
              className={styles.searchInput}
              value={query}
              onChange={this.handleInputChange}
              onKeyDown={this.handleInputKeyDown}
              placeholder={formatMessage({
                id: 'header.command.placeholder',
                defaultMessage: '搜索团队、应用或快速跳转页面...'
              })}
            />

          </div>

          <div className={styles.results} role="listbox" id="rbd-command-options">
            {groupedItems.length === 0 ? (
              <div className={styles.empty}>
                {formatMessage({
                  id: 'header.command.empty',
                  defaultMessage: '未找到匹配的团队、应用或页面'
                })}
              </div>
            ) : (
              groupedItems.map(group => (
                <div key={group.key} className={styles.group}>
                  <div className={styles.groupLabel}>{group.label}</div>
                  {group.items.map(item => {
                    const currentIndex = flatIndex;
                    flatIndex += 1;
                    const isActive = currentIndex === Math.min(activeIndex, filteredItems.length - 1);
                    return (
                      <div
                        role="option"
                        aria-selected={isActive}
                        id={`rbd-command-${currentIndex}`}
                        key={item.id}
                        ref={node => {
                          this.itemRefs[currentIndex] = node;
                        }}
                        className={`${styles.item} ${isActive ? styles.itemActive : ''}`}
                        onMouseEnter={() => this.setState({ activeIndex: currentIndex })}
                        onClick={() => this.executeItem(item)}
                      >
                        <span className={styles.itemIcon}>
                          <ModernIcon name={item.icon} />
                        </span>
                        <div className={styles.itemMain}>
                          <span className={styles.itemTitle}>{item.title}</span>
                          {item.subtitle ? (
                            <span className={styles.itemSubtitle}>{item.subtitle}</span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <div className={styles.footer}>
            <div className={styles.footerHints}>
              <span className={styles.footerHint}>
                <kbd className={styles.kbd}>↑</kbd>
                <kbd className={styles.kbd}>↓</kbd>
                <span>
                  {formatMessage({
                    id: 'header.command.hint.navigate',
                    defaultMessage: '选择'
                  })}
                </span>
              </span>
              <span className={styles.footerHint}>
                <kbd className={styles.kbd}>↵</kbd>
                <span>
                  {formatMessage({
                    id: 'header.command.hint.open',
                    defaultMessage: '跳转'
                  })}
                </span>
              </span>
            </div>
            <span className={styles.footerHint}>
              <kbd className={styles.kbd}>ESC</kbd>
              {formatMessage({ id: 'header.command.hint.close' })}
            </span>
          </div>
        </div>
      </Modal>
    );
  }
}

export default CommandPalette;
