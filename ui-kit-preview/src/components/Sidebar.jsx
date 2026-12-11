import React, { PureComponent } from 'react';
import {
  Check,
  ChevronsUpDown,
  Component,
  Globe2,
  History,
  Layers2,
  Network,
  PanelLeftClose,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Terminal,
  X
} from 'lucide-react';
import { IconButton } from './ui';
import { cx } from '../lib.mjs';

export default class Sidebar extends PureComponent {
  state = { workspaceMenuOpen: false };

  render() {
    const {
      page,
      activeTool,
      onNavigate,
      onDeploy,
      open,
      onClose,
      onToggleSidebar,
      onSearch,
      onAI,
      onSettings,
      workspace,
      onWorkspace
    } = this.props;
    const { workspaceMenuOpen } = this.state;

    const groups = [
      {
        label: '主要',
        items: [
          {
            id: 'apps',
            label: '应用管理',
            icon: Layers2,
            action: () => onNavigate('apps'),
            active: page === 'apps' && !activeTool
          },
          {
            id: 'deploy',
            label: '部署工作台',
            icon: Terminal,
            action: () => onNavigate('deploy'),
            active: page === 'deploy' && !activeTool
          },
          {
            id: 'ai',
            label: 'AI 智能体',
            icon: Sparkles,
            action: onAI,
            active: activeTool === 'ai'
          }
        ]
      },
      {
        label: '应用',
        items: [
          {
            id: 'overview',
            label: '应用拓扑',
            icon: Network,
            action: () => onNavigate('overview'),
            active: page === 'overview' && !activeTool
          },
          {
            id: 'gateway',
            label: '域名与访问',
            icon: Globe2,
            action: () => onNavigate('gateway'),
            active: page === 'gateway' && !activeTool
          },
          {
            id: 'versions',
            label: '应用版本',
            icon: History,
            action: () => onNavigate('versions'),
            active: page === 'versions' && !activeTool
          }
        ]
      },
      {
        label: '系统',
        items: [
          {
            id: 'components',
            label: '组件与规范',
            icon: Component,
            action: () => onNavigate('components'),
            active: page === 'components' && !activeTool
          },
          {
            id: 'settings',
            label: '界面与偏好',
            icon: Settings2,
            action: onSettings,
            active: activeTool === 'settings'
          }
        ]
      }
    ];

    const workspaces = [
      { name: 'admin 工作空间', cluster: '默认集群 · 在线' },
      { name: '新的工作空间', cluster: '默认集群 · 在线' }
    ];

    return (
      <>
        {open && (
          <button
            type="button"
            className="nav-backdrop"
            aria-label="收起导航菜单"
            onClick={onClose}
          />
        )}
        <aside
          className={cx('sidebar sidebar-clean', open && 'is-open')}
          aria-label="主导航"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              if (workspaceMenuOpen) this.setState({ workspaceMenuOpen: false });
              else onClose();
            }
          }}
        >
          {/* 1. 极简工整头部：品牌 + 搜索 / 收起侧栏 */}
          <div className="sb-header">
            <button
              type="button"
              className="sb-brand"
              onClick={() => onNavigate('apps')}
            >
              <img src="/rainbond-mark.png" alt="" />
              <span>Rainbond</span>
            </button>
            <div className="sb-header-actions">
              <button
                type="button"
                className="sb-icon-btn"
                title="搜索或跳转 (⌘K)"
                aria-label="搜索或跳转"
                onClick={onSearch}
              >
                <Search size={15} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                className="sb-icon-btn sb-collapse-btn"
                title="收起侧栏 (⌘\)"
                aria-label="收起侧栏"
                onClick={onToggleSidebar}
              >
                <PanelLeftClose size={15} strokeWidth={1.8} />
              </button>
              <IconButton
                icon={X}
                label="关闭导航菜单"
                className="mobile-close"
                onClick={onClose}
              />
            </div>
          </div>

          {/* 2. 严格对齐的分组导航 */}
          <nav className="sb-nav">
            {groups.map((group) => (
              <div className="sb-group" key={group.label}>
                <p className="sb-group-label">{group.label}</p>
                {group.items.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={cx('sb-item', item.active && 'active')}
                    aria-current={item.active ? 'page' : undefined}
                    onClick={item.action}
                  >
                    <item.icon size={16} strokeWidth={item.active ? 2 : 1.75} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>

          {/* 3. 底部固定区：主操作按钮 + 合一的工作空间/账户切换 */}
          <div className="sb-footer">
            <button
              type="button"
              className="sb-primary-cta"
              onClick={onDeploy}
            >
              <Plus size={16} strokeWidth={2} />
              <span>新建应用</span>
            </button>

            <div className="sb-account-wrap">
              <span className="sb-account-label">工作空间</span>
              {workspaceMenuOpen && (
                <div className="sb-ws-popover" role="menu">
                  {workspaces.map((ws) => {
                    const selected = workspace === ws.name;
                    return (
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        key={ws.name}
                        className={cx('sb-ws-option', selected && 'active')}
                        onClick={() => {
                          this.setState({ workspaceMenuOpen: false });
                          onWorkspace(ws.name);
                        }}
                      >
                        <div>
                          <strong>{ws.name}</strong>
                          <span>{ws.cluster}</span>
                        </div>
                        {selected && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                className="sb-account-btn"
                aria-expanded={workspaceMenuOpen}
                onClick={() =>
                  this.setState({ workspaceMenuOpen: !workspaceMenuOpen })
                }
              >
                <span className="sb-avatar">A</span>
                <span className="sb-account-info">
                  <strong>{workspace}</strong>
                  <span>
                    <i className="status-dot" />
                    默认集群
                  </span>
                </span>
                <ChevronsUpDown size={14} className="sb-chevron" />
              </button>
            </div>
          </div>
        </aside>
      </>
    );
  }
}
