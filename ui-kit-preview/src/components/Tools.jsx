import React, { PureComponent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  Command,
  Component,
  CornerDownLeft,
  Globe2,
  History,
  LayoutGrid,
  Monitor,
  Search,
  Send,
  Sparkles
} from 'lucide-react';
import { AppIcon, Badge, Button, Field, Tabs } from './ui';
import { applications } from '../data';
import { cx } from '../lib.mjs';

export class SearchWorkspace extends PureComponent {
  state = { query: '', index: 0 };
  input = React.createRef();
  componentDidMount() {
    this.input.current?.focus();
  }
  getItems() {
    const pages = [
      { label: '应用管理', detail: '工作空间', icon: LayoutGrid, page: 'apps' },
      {
        label: '应用拓扑',
        detail: 'Rainhome-Phase1',
        icon: Box,
        page: 'overview'
      },
      {
        label: '域名与访问',
        detail: '路由与证书',
        icon: Globe2,
        page: 'gateway'
      },
      {
        label: '应用版本',
        detail: '快照与记录',
        icon: History,
        page: 'versions'
      },
      {
        label: '组件与规范',
        detail: '设计系统',
        icon: Component,
        page: 'components'
      }
    ];
    return [
      ...pages,
      ...applications.map((app) => ({
        label: app.group_name,
        detail: '应用',
        app,
        icon: Box
      }))
    ].filter((item) =>
      `${item.label} ${item.detail}`
        .toLowerCase()
        .includes(this.state.query.trim().toLowerCase())
    );
  }
  render() {
    const items = this.getItems();
    const execute = (item) =>
      item.app
        ? this.props.onSelect(item.app)
        : this.props.onNavigate(item.page);
    return (
      <div className="tool-content">
        <div className="tool-intro">
          <span className="tool-glyph">
            <Search size={23} />
          </span>
          <h2>找到下一步。</h2>
          <p>搜索应用，或跳转到工作区。</p>
        </div>
        <div className="command-input">
          <Search size={16} />
          <input
            ref={this.input}
            placeholder="搜索应用或页面…"
            aria-label="搜索工作区"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-activedescendant={
              items.length
                ? `search-result-${Math.min(this.state.index, items.length - 1)}`
                : undefined
            }
            value={this.state.query}
            onChange={(event) =>
              this.setState({ query: event.target.value, index: 0 })
            }
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                this.setState({
                  index:
                    (this.state.index +
                      (event.key === 'ArrowDown'
                        ? 1
                        : Math.max(1, items.length) - 1)) %
                    Math.max(1, items.length)
                });
              }
              if (event.key === 'Enter' && items[this.state.index])
                execute(items[this.state.index]);
            }}
          />
          <kbd>⌘ K</kbd>
        </div>
        <div
          className="search-results"
          id="search-results"
          role="listbox"
          aria-label="搜索结果"
        >
          {items.map((item, index) => (
            <button
              type="button"
              key={item.label}
              id={`search-result-${index}`}
              role="option"
              aria-selected={this.state.index === index}
              className={cx(this.state.index === index && 'active')}
              onMouseEnter={() => this.setState({ index })}
              onClick={() => execute(item)}
            >
              <span>
                <item.icon size={17} />
              </span>
              <div>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </div>
              <CornerDownLeft size={13} />
            </button>
          ))}
          {!items.length && (
            <div className="feedback-state">
              <Search size={24} />
              <h3>没有匹配结果</h3>
              <p>试试应用名称或页面关键词。</p>
            </div>
          )}
        </div>
        <div className="search-hints">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd>选择
          </span>
          <span>
            <kbd>↵</kbd>打开
          </span>
          <span>
            <kbd>Esc</kbd>返回
          </span>
        </div>
      </div>
    );
  }
}
export class AIWorkspace extends PureComponent {
  state = { value: '', messages: [] };
  send = (provided) => {
    const value = (provided || this.state.value).trim();
    if (!value) return;
    this.setState((state) => ({
      value: '',
      messages: [
        ...state.messages,
        { role: 'user', text: value },
        {
          role: 'assistant',
          text: `已关联当前工作区${this.props.context ? `「${this.props.context}」` : ''}。这里展示助手的对话与上下文承接；接入真实模型后，可在此分析状态、解释日志并辅助配置。`
        }
      ]
    }));
  };
  render() {
    return (
      <div className="ai-workspace">
        <div className="ai-messages">
          {!this.state.messages.length ? (
            <div className="ai-welcome">
              <span className="ai-orbit">
                <Sparkles size={27} strokeWidth={1.2} />
              </span>
              <span className="eyebrow">YOUR BUILDING PARTNER</span>
              <h2>
                让想法，
                <br />
                再向前一步。
              </h2>
              <p>
                在当前上下文里理解应用、
                <br />
                梳理配置，找到下一步。
              </p>
              <Badge>交互示例 · 未连接模型</Badge>
              <div className="ai-prompts">
                {[
                  '帮我理解这个应用的组件关系',
                  '部署前需要检查哪些配置？',
                  '如何查看异常组件的日志？'
                ].map((item) => (
                  <button
                    type="button"
                    key={item}
                    onClick={() => this.send(item)}
                  >
                    <span>{item}</span>
                    <ArrowUpRight size={13} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            this.state.messages.map((message, index) => (
              <div className={cx('ai-message', message.role)} key={index}>
                {message.role === 'assistant' && <Sparkles size={15} />}
                <p>{message.text}</p>
              </div>
            ))
          )}
        </div>
        <div className="ai-composer">
          <span className="ai-context">
            <Box size={12} />
            {this.props.context || 'admin 工作空间'}
          </span>
          <label htmlFor="ai-question" className="sr-only">
            向 AI 助手提问
          </label>
          <textarea
            id="ai-question"
            value={this.state.value}
            onChange={(event) => this.setState({ value: event.target.value })}
            placeholder="描述你的问题或想法…"
            rows={3}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                this.send();
              }
            }}
          />
          <div>
            <span>上下文始终跟随当前对象</span>
            <button
              type="button"
              aria-label="发送示例问题"
              disabled={!this.state.value.trim()}
              onClick={() => this.send()}
            >
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }
}
export class SettingsWorkspace extends PureComponent {
  render() {
    const { platform, onPlatform, density, onDensity } = this.props;
    return (
      <div className="tool-content settings-content">
        <span className="tool-glyph">
          <Monitor size={23} />
        </span>
        <h2>在你的屏幕上，刚刚好。</h2>
        <p className="panel-description">
          切换宿主模式，检查窗口安全区与工作区密度。
        </p>
        <div className="form-section">
          <h3>窗口环境</h3>
          <Tabs
            segmented
            value={platform}
            onChange={onPlatform}
            items={[
              { value: 'web', label: '浏览器' },
              { value: 'mac', label: 'macOS' },
              { value: 'windows', label: 'Windows' }
            ]}
          />
          <p className="field-help">
            桌面模式为窗口安全区与拖拽区域的视觉模拟。
          </p>
        </div>
        <div className="form-section">
          <h3>显示密度</h3>
          <Tabs
            segmented
            value={density}
            onChange={onDensity}
            items={[
              { value: 'comfortable', label: '舒适' },
              { value: 'compact', label: '紧凑' }
            ]}
          />
        </div>
        <div className="settings-facts">
          <span>主题</span>
          <strong>明亮白色</strong>
          <span>技术数字</span>
          <strong className="mono">JetBrains Mono</strong>
          <span>交互原则</span>
          <strong>页内优先 · 右侧承接</strong>
        </div>
      </div>
    );
  }
}
