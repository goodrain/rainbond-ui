import React, { Component } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Keyboard,
  Menu,
  Minus,
  PanelLeft,
  Search,
  Sparkles,
  Square,
  X
} from 'lucide-react';
import Sidebar from './components/Sidebar';
import Inspector from './components/Inspector';
import {
  AIWorkspace,
  SearchWorkspace,
  SettingsWorkspace
} from './components/Tools';
import {
  IconButton,
  InlineConfirm,
  PanelHeader
} from './components/ui';
import Applications from './pages/Applications';
import Topology from './pages/Topology';
import { Gateway, Versions } from './pages/Records';
import Deploy from './pages/Deploy';
import Components from './pages/Components';
import { applications } from './data';
import { cx } from './lib.mjs';

const pages = [
  'apps',
  'overview',
  'gateway',
  'versions',
  'deploy',
  'components'
];

const SHORTCUTS = [
  ['⌘ K', '快速搜索与页面跳转'],
  ['⌘ \\', '折叠 / 展开左侧导航栏'],
  ['⌘ [  /  ⌘ ]', '桌面端页面历史后退 / 前进'],
  ['⌘ /', '打开 / 关闭快捷键速查面板'],
  ['↑  ↓  ↵', '列表与命令面板键盘选择'],
  ['Esc', '逐层关闭浮层、工具面板或对象详情']
];

export default class App extends Component {
  initialPage = pages.includes(location.hash.slice(2))
    ? location.hash.slice(2)
    : 'components';

  state = {
    page: this.initialPage,
    historyStack: [this.initialPage],
    historyIndex: 0,
    apps: applications,
    panel: null,
    tool: null,
    navOpen: false,
    sidebarCollapsed: false,
    panelWidth: 420,
    resizing: false,
    shortcutsOpen: false,
    workspace: 'admin 工作空间',
    platform: 'mac',
    density: 'comfortable',
    dirty: false,
    pending: null,
    deploySource: null,
    toast: null
  };

  panelRoot = React.createRef();
  menuButton = React.createRef();
  returnFocus = null;
  toastTimer = null;

  componentDidMount() {
    document.addEventListener('keydown', this.keyboard);
    window.addEventListener('beforeunload', this.beforeUnload);
    window.addEventListener('mousemove', this.onResizeMove);
    window.addEventListener('mouseup', this.onResizeEnd);
  }
  componentDidUpdate(previousProps, previousState) {
    if (previousState.page !== this.state.page)
      document.querySelector('.main-workspace')?.scrollTo({ top: 0 });
  }
  componentWillUnmount() {
    document.removeEventListener('keydown', this.keyboard);
    window.removeEventListener('beforeunload', this.beforeUnload);
    window.removeEventListener('mousemove', this.onResizeMove);
    window.removeEventListener('mouseup', this.onResizeEnd);
    clearTimeout(this.toastTimer);
  }
  beforeUnload = (event) => {
    if (this.state.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  };
  onResizeStart = (event) => {
    event.preventDefault();
    this.setState({ resizing: true });
  };
  onResizeMove = (event) => {
    if (!this.state.resizing) return;
    const width = Math.max(
      360,
      Math.min(680, Math.round(window.innerWidth - event.clientX))
    );
    this.setState({ panelWidth: width });
  };
  onResizeEnd = () => {
    if (this.state.resizing) this.setState({ resizing: false });
  };
  keyboard = (event) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (this.state.tool === 'search') this.closePanel();
      else this.openTool('search');
      return;
    }
    if (mod && event.key === '\\') {
      event.preventDefault();
      this.setState((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
      return;
    }
    if (mod && event.key === '/') {
      event.preventDefault();
      this.setState((s) => ({ shortcutsOpen: !s.shortcutsOpen }));
      return;
    }
    if (mod && event.key === '[') {
      event.preventDefault();
      this.goHistory(-1);
      return;
    }
    if (mod && event.key === ']') {
      event.preventDefault();
      this.goHistory(1);
      return;
    }
    if (event.key === 'Escape') {
      if (this.state.shortcutsOpen) this.setState({ shortcutsOpen: false });
      else if (this.state.pending) this.setState({ pending: null });
      else if (this.state.navOpen) this.closeNav();
      else if (this.state.panel || this.state.tool) this.closePanel();
    }
  };
  goHistory = (delta) => {
    const nextIndex = this.state.historyIndex + delta;
    if (nextIndex < 0 || nextIndex >= this.state.historyStack.length) return;
    const target = this.state.historyStack[nextIndex];
    this.request(() => {
      this.setState({
        page: target,
        historyIndex: nextIndex,
        panel: null,
        tool: null,
        dirty: false
      });
      history.replaceState(null, '', `#/${target}`);
    });
  };
  request = (action, { keepDraft = false, message } = {}) => {
    if (this.state.dirty)
      this.setState({ pending: { action, keepDraft, message } });
    else action();
  };
  confirm = () => {
    const pending = this.state.pending;
    if (!pending) return;
    this.setState(
      { pending: null, dirty: pending.keepDraft ? this.state.dirty : false },
      pending.action
    );
  };
  focusPanel = () => {
    requestAnimationFrame(() =>
      this.panelRoot.current
        ?.querySelector('button')
        ?.focus({ preventScroll: true })
    );
  };
  navigate = (page) =>
    this.request(() => {
      this.setState((state) => {
        const sliced = state.historyStack.slice(0, state.historyIndex + 1);
        const same = sliced[sliced.length - 1] === page;
        const historyStack = same ? sliced : [...sliced, page];
        return {
          page,
          historyStack,
          historyIndex: historyStack.length - 1,
          panel: null,
          tool: null,
          navOpen: false,
          dirty: false
        };
      });
      history.replaceState(null, '', `#/${page}`);
    });
  deploy = (source) =>
    this.request(() => {
      this.setState((state) => {
        const sliced = state.historyStack.slice(0, state.historyIndex + 1);
        const historyStack =
          sliced[sliced.length - 1] === 'deploy' ? sliced : [...sliced, 'deploy'];
        return {
          page: 'deploy',
          historyStack,
          historyIndex: historyStack.length - 1,
          deploySource: source || null,
          panel: null,
          tool: null,
          dirty: false,
          navOpen: false
        };
      });
      history.replaceState(null, '', '#/deploy');
    });
  select = (kind, data, event) =>
    this.request(() => {
      const target = event?.currentTarget;
      this.returnFocus =
        target?.tagName === 'BUTTON' ? target : target?.querySelector('button');
      this.setState(
        { panel: { kind, data }, tool: null, dirty: false },
        this.focusPanel
      );
    });
  openTool = (tool) =>
    this.request(
      () => {
        this.setState({ tool, navOpen: false }, () => {
          if (tool !== 'search') this.focusPanel();
        });
      },
      {
        keepDraft: true,
        message: '切换到辅助工作区后，当前对象与编辑草稿会保留。'
      }
    );
  closePanel = () => {
    if (this.state.tool) {
      this.setState({ tool: null }, () => {
        if (this.state.panel) this.focusPanel();
        else this.restoreFocus();
      });
      return;
    }
    this.request(() =>
      this.setState({ panel: null, dirty: false }, this.restoreFocus)
    );
  };
  restoreFocus = () =>
    requestAnimationFrame(() => {
      if (this.returnFocus?.isConnected)
        this.returnFocus.focus({ preventScroll: true });
    });
  closeNav = () =>
    this.setState({ navOpen: false }, () => this.menuButton.current?.focus());
  notice = (text) => {
    clearTimeout(this.toastTimer);
    this.setState({ toast: text });
    this.toastTimer = setTimeout(() => this.setState({ toast: null }), 4200);
  };
  copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      this.notice('已复制到剪贴板。');
    } catch {
      this.notice('浏览器未允许复制，可直接选中对应文本。');
    }
  };
  runtime = (app) => {
    this.setState((state) => ({
      apps: state.apps.map((item) =>
        item.group_id === app.group_id
          ? { ...item, status: app.status === 'CLOSED' ? 'RUNNING' : 'CLOSED' }
          : item
      )
    }));
    this.notice('应用状态已在样例中更新，未提交到运行环境。');
  };
  render() {
    const {
      page,
      historyStack,
      historyIndex,
      apps,
      panel,
      tool,
      navOpen,
      sidebarCollapsed,
      panelWidth,
      resizing,
      shortcutsOpen,
      workspace,
      platform,
      density,
      pending,
      toast,
      deploySource
    } = this.state;
    const hasPanel = !!(panel || tool || pending);
    const isDesktop = platform === 'mac' || platform === 'windows';
    const canBack = historyIndex > 0;
    const canForward = historyIndex < historyStack.length - 1;
    const rightTitle =
      tool === 'search'
        ? '搜索与跳转'
        : tool === 'ai'
          ? 'AI 助手'
          : tool === 'settings'
            ? '界面与桌面适配'
            : panel?.kind === 'route'
              ? '访问规则'
              : panel?.kind === 'version'
                ? '版本工作区'
                : panel?.kind === 'component'
                  ? '组件工作区'
                  : '应用工作区';
    return (
      <div
        className={cx(
          'desktop-app-frame',
          isDesktop && 'is-desktop-host',
          resizing && 'is-resizing'
        )}
        data-platform={platform}
        data-density={density}
        style={{ '--panel-width': `${panelWidth}px` }}
      >
        {isDesktop && (
          <header className="desktop-titlebar" aria-label="桌面端无边框窗口标题区">
            <div className="desktop-titlebar-left">
              {platform === 'mac' && (
                <div className="desktop-traffic-lights" aria-label="macOS 窗口控制安全区">
                  <i />
                  <i />
                  <i />
                </div>
              )}
              <button
                type="button"
                className="desktop-tb-btn"
                title={sidebarCollapsed ? '展开侧栏 (⌘\\)' : '收起侧栏 (⌘\\)'}
                aria-label={sidebarCollapsed ? '展开左侧导航栏' : '收起左侧导航栏'}
                onClick={() =>
                  this.setState({ sidebarCollapsed: !sidebarCollapsed })
                }
              >
                <PanelLeft size={15} />
              </button>
              <div className="desktop-history-group">
                <button
                  type="button"
                  className="desktop-tb-btn"
                  disabled={!canBack}
                  title="后退 (⌘[)"
                  aria-label="历史后退"
                  onClick={() => this.goHistory(-1)}
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  type="button"
                  className="desktop-tb-btn"
                  disabled={!canForward}
                  title="前进 (⌘])"
                  aria-label="历史前进"
                  onClick={() => this.goHistory(1)}
                >
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
            <div className="desktop-titlebar-drag">
              <span className="desktop-window-title">
                Rainbond Desktop · {workspace}
              </span>
            </div>
            <div className="desktop-titlebar-right">
              <button
                type="button"
                className="desktop-tb-pill"
                onClick={() => this.openTool('search')}
              >
                <Search size={13} />
                <span>命令面板</span>
                <kbd className="mono">⌘K</kbd>
              </button>
              {platform === 'windows' && (
                <div
                  className="desktop-win-controls"
                  aria-label="Windows 窗口控制安全区"
                >
                  <span>
                    <Minus size={13} />
                  </span>
                  <span>
                    <Square size={11} />
                  </span>
                  <span className="is-close">
                    <X size={14} />
                  </span>
                </div>
              )}
            </div>
          </header>
        )}

        <div
          className={cx(
            'workbench-shell',
            hasPanel && 'has-inspector',
            navOpen && 'nav-is-open',
            sidebarCollapsed && 'sidebar-collapsed'
          )}
        >
          <Sidebar
            page={page}
            open={navOpen}
            collapsed={sidebarCollapsed}
            onClose={this.closeNav}
            onToggleSidebar={() =>
              this.setState({ sidebarCollapsed: !sidebarCollapsed })
            }
            onNavigate={this.navigate}
            onDeploy={() => this.deploy()}
            onSearch={() => this.openTool('search')}
            onAI={() => this.openTool('ai')}
            onSettings={() => this.openTool('settings')}
            activeTool={tool}
            workspace={workspace}
            onWorkspace={(value) =>
              this.request(() =>
                this.setState({
                  workspace: value,
                  panel: null,
                  tool: null,
                  page: 'apps'
                })
              )
            }
          />
          <main className="main-workspace">
            <button
              type="button"
              className="mobile-nav-toggle"
              aria-label="打开工作空间导航"
              aria-expanded={navOpen}
              ref={this.menuButton}
              onClick={() =>
                this.setState({ navOpen: true }, () =>
                  requestAnimationFrame(() =>
                    document
                      .querySelector('.sidebar.is-open .mobile-close')
                      ?.focus()
                  )
                )
              }
            >
              <Menu size={16} />
              导航
            </button>
            <div className="page-host" hidden={page !== 'apps'}>
              <Applications
                apps={apps}
                workspace={workspace}
                selected={
                  panel?.kind === 'application' ? panel.data.group_id : null
                }
                onSelect={(app, event) => this.select('application', app, event)}
                onDeploy={this.deploy}
                onNavigate={this.navigate}
                onOperation={this.runtime}
              />
            </div>
            {page === 'overview' && (
              <Topology
                selected={
                  panel?.kind === 'component' ? panel.data.service_alias : null
                }
                onSelect={(component, event) =>
                  this.select('component', component, event)
                }
                onDeploy={() => this.deploy()}
                onApplication={() => this.select('application', applications[1])}
              />
            )}
            {page === 'gateway' && (
              <Gateway
                selected={panel?.data?.id}
                onSelect={(route, event) => this.select('route', route, event)}
                onAdd={() => {
                  this.select('route', {
                    id: 'new-route',
                    domain_name: 'new-app.example.com',
                    domain_path: '/',
                    service_cname: 'web-frontend',
                    service_id: 'web',
                    container_port: 80,
                    protocol: 'HTTPS',
                    status: 'CLOSED',
                    certificate: '未配置'
                  });
                  this.notice('已打开访问规则示例，可切换到配置编辑。');
                }}
              />
            )}
            {page === 'versions' && (
              <Versions
                selected={panel?.data?.version_id}
                onSelect={(version, event) =>
                  this.select('version', version, event)
                }
                onNotice={this.notice}
              />
            )}
            {page === 'deploy' && (
              <Deploy
                source={deploySource}
                onSource={(source) => this.setState({ deploySource: source })}
                onDirty={(value) => this.setState({ dirty: value })}
                onReselect={(action) =>
                  this.request(() => {
                    this.setState({ deploySource: null, dirty: false });
                    action();
                  })
                }
                onExit={() => this.navigate('apps')}
                onComplete={() => {
                  this.navigate('apps');
                  this.notice('部署预览已完成，没有创建或修改真实应用。');
                }}
              />
            )}
            {page === 'components' && (
              <Components
                platform={platform}
                density={density}
                sidebarCollapsed={sidebarCollapsed}
                onPlatform={(value) => this.setState({ platform: value })}
                onDensity={(value) => this.setState({ density: value })}
                onToggleSidebar={() =>
                  this.setState({ sidebarCollapsed: !sidebarCollapsed })
                }
                onOpenShortcuts={() => this.setState({ shortcutsOpen: true })}
                onNavigate={this.navigate}
                onNotice={this.notice}
                onCopy={this.copy}
                onSearch={() => this.openTool('search')}
                onExamplePanel={(app) =>
                  this.select('application', app || applications[0])
                }
              />
            )}
          </main>
          {hasPanel && (
            <aside
              ref={this.panelRoot}
              className="right-workspace"
              aria-label={rightTitle}
            >
              <div
                className="panel-resize-handle"
                role="separator"
                aria-orientation="vertical"
                aria-label="拖拽调整右侧工作区宽度（双击恢复默认）"
                title="左右拖拽调整面板宽度 · 双击恢复 420px"
                onMouseDown={this.onResizeStart}
                onDoubleClick={() => this.setState({ panelWidth: 420 })}
              />
              <PanelHeader title={rightTitle} onClose={this.closePanel}>
                {panel && !tool && (
                  <>
                    <IconButton
                      icon={Search}
                      label="在右侧搜索"
                      onClick={() => this.openTool('search')}
                    />
                    <IconButton
                      icon={Sparkles}
                      label="在右侧打开 AI 助手"
                      onClick={() => this.openTool('ai')}
                    />
                  </>
                )}
                {tool && panel && (
                  <IconButton
                    icon={ArrowLeft}
                    label="返回对象详情"
                    onClick={() => this.setState({ tool: null })}
                  />
                )}
              </PanelHeader>
              {pending && (
                <div className="pending-wrapper">
                  <InlineConfirm
                    message={pending.message}
                    confirmLabel={
                      pending.keepDraft ? '保留草稿并继续' : '放弃并继续'
                    }
                    onCancel={() => this.setState({ pending: null })}
                    onConfirm={this.confirm}
                  />
                </div>
              )}
              {panel && (
                <div className="object-workspace" hidden={!!tool}>
                  <Inspector
                    panel={panel}
                    onNavigate={this.navigate}
                    onDirty={(value) => this.setState({ dirty: value })}
                    onNotice={this.notice}
                    onCopy={this.copy}
                    onTab={(action) =>
                      this.request(action, {
                        keepDraft: true,
                        message: '切换视图会保留当前编辑草稿。'
                      })
                    }
                    onDiscard={(action) => this.request(action)}
                  />
                </div>
              )}
              {tool === 'search' && (
                <SearchWorkspace
                  onNavigate={this.navigate}
                  onSelect={(app) =>
                    this.request(() => {
                      this.setState({
                        page: 'apps',
                        panel: { kind: 'application', data: app },
                        tool: null,
                        dirty: false
                      });
                      history.replaceState(null, '', '#/apps');
                    })
                  }
                />
              )}
              {tool === 'ai' && (
                <AIWorkspace
                  context={
                    panel?.data.group_name ||
                    panel?.data.service_cname ||
                    panel?.data.domain_name ||
                    panel?.data.version
                  }
                />
              )}
              {tool === 'settings' && (
                <SettingsWorkspace
                  platform={platform}
                  onPlatform={(value) => this.setState({ platform: value })}
                  density={density}
                  onDensity={(value) => this.setState({ density: value })}
                />
              )}
            </aside>
          )}
        </div>

        <footer className="desktop-statusbar" aria-label="桌面端状态栏">
          <div className="statusbar-left">
            <span className="statusbar-cluster">
              <span className="status-dot" />
              默认集群 · 已连接
            </span>
            <span className="statusbar-sep" />
            <div className="statusbar-switcher" role="group" aria-label="宿主模式切换">
              {[
                ['mac', 'macOS'],
                ['windows', 'Windows'],
                ['web', 'Web']
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={platform === value ? 'active' : ''}
                  onClick={() => this.setState({ platform: value })}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="statusbar-sep" />
            <div className="statusbar-switcher" role="group" aria-label="显示密度切换">
              {[
                ['comfortable', '舒适'],
                ['compact', '紧凑']
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={density === value ? 'active' : ''}
                  onClick={() => this.setState({ density: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="statusbar-right">
            <button
              type="button"
              className="statusbar-action"
              onClick={() => this.setState({ sidebarCollapsed: !sidebarCollapsed })}
            >
              <kbd className="mono">⌘\</kbd>
              <span>{sidebarCollapsed ? '展开侧栏' : '收起侧栏'}</span>
            </button>
            <button
              type="button"
              className="statusbar-action"
              onClick={() => this.setState({ shortcutsOpen: !shortcutsOpen })}
            >
              <Keyboard size={13} />
              <kbd className="mono">⌘/</kbd>
              <span>快捷键</span>
            </button>
            <span className="statusbar-version mono">DS 1.0</span>
          </div>
        </footer>

        {shortcutsOpen && (
          <div
            className="shortcuts-popover"
            role="dialog"
            aria-label="桌面端全局快捷键"
          >
            <div className="shortcuts-head">
              <strong>桌面端快捷键速查</strong>
              <button
                type="button"
                aria-label="关闭快捷键速查"
                onClick={() => this.setState({ shortcutsOpen: false })}
              >
                <X size={14} />
              </button>
            </div>
            <dl className="shortcuts-list">
              {SHORTCUTS.map(([keys, desc]) => (
                <div key={keys}>
                  <dt>{desc}</dt>
                  <dd>
                    <kbd className="mono">{keys}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {toast && (
          <div className="toast" role="status">
            <span>
              <Check size={14} />
            </span>
            {toast}
            <button
              type="button"
              aria-label="关闭提示"
              onClick={() => this.setState({ toast: null })}
            >
              <X size={13} />
            </button>
          </div>
        )}
      </div>
    );
  }
}
