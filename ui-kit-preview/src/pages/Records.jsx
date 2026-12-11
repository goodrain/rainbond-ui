import React, { PureComponent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  FileClock,
  GitCompareArrows,
  Globe2,
  History,
  LockKeyhole,
  Plus,
  Search,
  ShieldCheck
} from 'lucide-react';
import {
  AppIcon,
  Badge,
  Button,
  IconButton,
  SearchInput,
  StatusDot,
  Tabs
} from '../components/ui';
import { routes, versions } from '../data';

export class Gateway extends PureComponent {
  state = { query: '', type: 'http' };
  render() {
    const list = routes.filter((item) =>
      item.domain_name.includes(this.state.query.trim())
    );
    return (
      <div className="page record-page">
        <div className="page-heading">
          <div>
            <div className="eyebrow">RAINHOME-PHASE1 / NETWORKING</div>
            <h1>域名与访问</h1>
            <p>将组件连接到外部世界，管理每一条访问路径。</p>
          </div>
          <Button variant="primary" icon={Plus} onClick={this.props.onAdd}>
            添加访问规则
          </Button>
        </div>
        <div className="record-intro">
          <Globe2 size={20} strokeWidth={1.4} />
          <div>
            <strong>从一个域名，到你的服务。</strong>
            <p>路由、端口与证书在同一处管理。</p>
          </div>
          <span className="mono">03 ROUTES</span>
        </div>
        <div className="list-toolbar">
          <Tabs
            value={this.state.type}
            onChange={(type) => this.setState({ type })}
            label="访问规则类型"
            items={[
              { label: 'HTTP / HTTPS', value: 'http', count: 3 },
              { label: 'TCP / UDP', value: 'tcp', count: 0 }
            ]}
          />
          <SearchInput
            label="搜索域名"
            placeholder="搜索域名…"
            value={this.state.query}
            onChange={(event) => this.setState({ query: event.target.value })}
            onClear={() => this.setState({ query: '' })}
          />
        </div>
        {this.state.type === 'http' ? (
          <div className="route-list">
            {list.map((route) => (
              <button
                type="button"
                className="route-row"
                data-selected={this.props.selected === route.id}
                key={route.id}
                onClick={(event) => this.props.onSelect(route, event)}
              >
                <span className="route-symbol">
                  <Globe2 size={19} strokeWidth={1.5} />
                </span>
                <div className="route-primary">
                  <strong className="mono">
                    {route.domain_name}
                    <span>{route.domain_path}</span>
                  </strong>
                  <span>
                    <AppIcon
                      name={route.service_id === 'web' ? 'globe' : 'terminal'}
                      small
                    />
                    {route.service_cname}
                    <ArrowRight size={12} />
                    <span className="mono">:{route.container_port}</span>
                  </span>
                </div>
                <div className="route-security">
                  {route.protocol === 'HTTPS' ? (
                    <LockKeyhole size={13} />
                  ) : (
                    <Globe2 size={13} />
                  )}
                  <span className="mono">{route.protocol}</span>
                </div>
                <StatusDot status={route.status} />
                <ChevronRight size={14} />
              </button>
            ))}
            {!list.length && (
              <div className="feedback-state">
                <Search size={24} />
                <h2>没有匹配的域名</h2>
                <Button onClick={() => this.setState({ query: '' })}>
                  清除搜索
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="feedback-state">
            <Globe2 size={28} />
            <h2>还没有 TCP / UDP 规则</h2>
            <p>为数据库或其他非 HTTP 服务配置端口访问。</p>
            <Button icon={Plus} onClick={this.props.onAdd}>
              添加访问规则
            </Button>
          </div>
        )}
        <div className="quiet-info">
          <ShieldCheck size={16} />
          <span>
            HTTPS 规则可配置自动签发证书；点击规则在右侧查看完整配置。
          </span>
        </div>
      </div>
    );
  }
}
export class Versions extends PureComponent {
  state = { tab: 'snapshots' };
  render() {
    return (
      <div className="page record-page">
        <div className="page-heading">
          <div>
            <div className="eyebrow">RAINHOME-PHASE1 / VERSIONS</div>
            <h1>应用版本</h1>
            <p>每一次迭代都有迹可循，随时回到稳定的起点。</p>
          </div>
          <Button
            variant="primary"
            icon={Plus}
            onClick={() =>
              this.props.onNotice(
                '已打开快照配置示例；此预览不会创建真实快照。'
              )
            }
          >
            创建快照
          </Button>
        </div>
        <div className="current-version">
          <span className="version-symbol">
            <History size={22} strokeWidth={1.5} />
          </span>
          <div>
            <div className="flex items-center gap-3">
              <strong className="mono">v1.4.0</strong>
              <Badge tone="success">当前版本</Badge>
            </div>
            <p>更新 API 服务与前端镜像</p>
          </div>
          <div className="current-version-meta">
            <span className="mono">2026-12-09 10:28</span>
            <span>由 admin 创建 · 4 个组件</span>
          </div>
        </div>
        <div className="list-toolbar">
          <Tabs
            label="版本记录类型"
            value={this.state.tab}
            onChange={(tab) => this.setState({ tab })}
            items={[
              { label: '快照记录', value: 'snapshots', count: 5 },
              { label: '回滚记录', value: 'rollbacks', count: 0 }
            ]}
          />
          <span className="toolbar-note">选择版本，查看差异与操作</span>
        </div>
        {this.state.tab === 'snapshots' ? (
          <div className="version-list">
            {versions.map((version, index) => (
              <button
                type="button"
                className="version-row"
                data-selected={this.props.selected === version.version_id}
                key={version.version_id}
                onClick={(event) => this.props.onSelect(version, event)}
              >
                <div className="timeline-track">
                  <span
                    className={
                      index === 0 ? 'timeline-dot current' : 'timeline-dot'
                    }
                  />
                  {index < versions.length - 1 && <i />}
                </div>
                <div className="version-main">
                  <div>
                    <strong className="mono">{version.version}</strong>
                    {version.current && <Badge tone="success">当前</Badge>}
                  </div>
                  <span>{version.note}</span>
                  <div className="version-mobile-meta mono">
                    {version.create_time}
                  </div>
                </div>
                <div className="version-component-count mono">
                  {version.components}
                  <span> 个组件</span>
                </div>
                <div className="version-meta">
                  <span className="mono">{version.create_time}</span>
                  <span>{version.operator}</span>
                </div>
                <GitCompareArrows size={16} />
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        ) : (
          <div className="feedback-state">
            <History size={28} />
            <h2>还没有回滚记录</h2>
            <p>执行回滚后，操作结果会记录在这里。</p>
          </div>
        )}
        <div className="quiet-info">
          <FileClock size={16} />
          <span>快照保留组件配置与部署版本。选择记录后，在右侧查看详情。</span>
        </div>
      </div>
    );
  }
}
