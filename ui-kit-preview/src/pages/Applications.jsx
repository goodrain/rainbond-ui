import { formatCPU, formatMemory } from '../lib.mjs';
import React, { PureComponent } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpRight,
  Box,
  Braces,
  Check,
  ChevronDown,
  CircleAlert,
  Code2,
  Database,
  Ellipsis,
  GitBranch,
  Grid2X2,
  LayoutList,
  Loader2,
  PackageOpen,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles
} from 'lucide-react';
import {
  AppIcon,
  ListSurface,
  Badge,
  Button,
  Dropdown,
  IconButton,
  MiniChart,
  SearchInput,
  StatusDot,
  Tabs
} from '../components/ui';
import { cx, filterApplications, statusMeta } from '../lib.mjs';

export class SourceJourney extends PureComponent {
  render() {
    return (
      <div className="journey" aria-label="来源、组件、访问流程预览">
        <div className="journey-orbit orbit-one" />
        <div className="journey-orbit orbit-two" />
        <svg viewBox="0 0 400 290" className="journey-lines" aria-hidden="true">
          <path d="M100 95 C100 165 220 90 220 157 S310 145 310 227" />
          <circle cx="100" cy="95" r="3" />
          <circle cx="220" cy="157" r="3" />
        </svg>
        <div className="journey-node source-node">
          <span className="journey-symbol">
            <GitBranch size={18} />
          </span>
          <div>
            <strong>连接来源</strong>
            <span>Git 仓库 / 容器镜像</span>
          </div>
          <Check size={13} className="text-success" />
        </div>
        <div className="journey-node component-node">
          <span className="journey-symbol">
            <Box size={18} />
          </span>
          <div>
            <strong>构建组件</strong>
            <span>从代码到运行中的服务</span>
          </div>
          <span className="journey-live" />
        </div>
        <div className="journey-node access-node">
          <span className="journey-symbol">
            <GlobeIcon />
          </span>
          <div>
            <strong>对外访问</strong>
            <span className="mono">your-app.example.com</span>
          </div>
          <ArrowUpRight size={14} />
        </div>
        <span className="journey-caption mono">YOUR NEXT DEPLOYMENT</span>
      </div>
    );
  }
}
const GlobeIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18" />
  </svg>
);
export class EmptyStart extends PureComponent {
  render() {
    return (
      <div className="empty-start">
        <section className="empty-hero">
          <div className="empty-copy">
            <span className="eyebrow">
              <span className="tiny-square" />
              从这里开始
            </span>
            <h2>
              每一个好想法，
              <br />
              都值得<span>运行起来。</span>
            </h2>
            <p>
              连接代码仓库或容器镜像，
              <br className="desktop-break" />让 Rainbond 处理构建、部署与运维。
            </p>
            <div className="empty-actions">
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => this.props.onDeploy()}
              >
                部署第一个应用
              </Button>
              <button
                type="button"
                className="text-link"
                onClick={this.props.onGuide}
              >
                了解工作台
                <ArrowUpRight size={13} />
              </button>
            </div>
            <span className="empty-footnote">
              <span className="status-dot" />
              默认集群已就绪，开始你的第一次部署
            </span>
          </div>
          <SourceJourney />
        </section>
        <div className="starting-points">
          <div className="section-caption">
            <span>选择你的起点</span>
            <span className="mono">01 / CONNECT</span>
          </div>
          <div className="start-options">
            {[
              {
                id: 'git',
                icon: GitBranch,
                title: '从源码开始',
                description: '连接 Git 仓库，持续交付每次更新'
              },
              {
                id: 'image',
                icon: Box,
                title: '使用容器镜像',
                description: '已有镜像？几步即可运行你的服务'
              },
              {
                id: 'market',
                icon: PackageOpen,
                title: '从应用模板开始',
                description: '快速搭建数据库、缓存与常用应用'
              }
            ].map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => this.props.onDeploy(item.id)}
              >
                <item.icon size={20} strokeWidth={1.5} />
                <strong>
                  {item.title}
                  <ArrowUpRight size={14} />
                </strong>
                <span>{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }
}
export default class Applications extends PureComponent {
  state = {
    query: '',
    filter: 'all',
    sort: 'updated',
    view: 'grid',
    scene: 'data'
  };
  render() {
    const {
      apps,
      selected,
      onSelect,
      onDeploy,
      onNavigate,
      onOperation,
      workspace
    } = this.props;
    const { query, filter, sort, view, scene } = this.state;
    const empty = scene === 'empty' || workspace.startsWith('新的');
    const list = empty
      ? []
      : filterApplications(apps, { query, status: filter, sort });
    const running = apps.filter((app) => app.status === 'RUNNING').length;
    const abnormal = apps.filter((app) => app.status === 'ABNORMAL').length;
    return (
      <div className="page applications-page">
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              WORKSPACE <span className="eyebrow-divider" /> 默认集群
            </div>
            <h1>
              应用管理{' '}
              <span className="title-count mono">
                {empty ? 0 : apps.length}
              </span>
            </h1>
            <p>让每一次构建，都成为下一次迭代的起点。</p>
          </div>
          <div className="heading-actions">
            <Dropdown
              label="预览场景"
              items={[
                {
                  label: '有应用',
                  checked: scene === 'data',
                  action: () => this.setState({ scene: 'data' })
                },
                {
                  label: '首次部署 · 空状态',
                  checked: scene === 'empty',
                  action: () => this.setState({ scene: 'empty' })
                },
                {
                  label: '加载中',
                  checked: scene === 'loading',
                  action: () => this.setState({ scene: 'loading' })
                },
                {
                  label: '请求失败',
                  checked: scene === 'error',
                  action: () => this.setState({ scene: 'error' })
                }
              ]}
            />
            <Button variant="primary" icon={Plus} onClick={() => onDeploy()}>
              新建应用
            </Button>
          </div>
        </div>
        {empty ? (
          <EmptyStart
            onDeploy={onDeploy}
            onGuide={() => onNavigate('components')}
          />
        ) : (
          <>
            <div className="workspace-summary">
              <div>
                <span className="status-dot" />
                <strong className="mono">{running}</strong>
                <span>运行中</span>
              </div>
              <span className="summary-divider" />
              <div>
                <span className="status-dot danger" />
                <strong className="mono">{abnormal}</strong>
                <span>需要关注</span>
              </div>
              <div className="summary-note">
                <span className="live-indicator" />
                样例资源状态
              </div>
            </div>
            <div className="quick-deploy">
              <span>快速部署</span>
              {[
                { id: 'git', icon: GitBranch, label: 'Git 仓库' },
                { id: 'image', icon: Box, label: '容器镜像' },
                { id: 'market', icon: PackageOpen, label: '应用模板' },
                { id: 'database', icon: Database, label: '数据库' }
              ].map((source) => (
                <button
                  type="button"
                  key={source.id}
                  onClick={() => onDeploy(source.id)}
                >
                  <source.icon size={14} />
                  {source.label}
                  <ArrowUpRight size={11} />
                </button>
              ))}
              <span className="quick-deploy-line" />
            </div>
            <div className="list-toolbar">
              <Tabs
                label="应用状态筛选"
                value={filter}
                onChange={(value) => this.setState({ filter: value })}
                items={[
                  { value: 'all', label: '全部应用', count: apps.length },
                  { value: 'RUNNING', label: '运行中', count: running },
                  { value: 'ABNORMAL', label: '异常', count: abnormal }
                ]}
              />
              <div className="list-controls">
                <SearchInput
                  value={query}
                  onChange={(event) =>
                    this.setState({ query: event.target.value })
                  }
                  onClear={() => this.setState({ query: '' })}
                />
                <Dropdown
                  label={sort === 'updated' ? '最近更新' : '名称排序'}
                  items={[
                    {
                      label: '最近更新',
                      checked: sort === 'updated',
                      action: () => this.setState({ sort: 'updated' })
                    },
                    {
                      label: '名称排序',
                      checked: sort === 'name',
                      action: () => this.setState({ sort: 'name' })
                    }
                  ]}
                />
                <div className="view-switch" aria-label="应用展示方式">
                  <IconButton
                    icon={Grid2X2}
                    label="网格视图"
                    aria-pressed={view === 'grid'}
                    onClick={() => this.setState({ view: 'grid' })}
                  />
                  <IconButton
                    icon={LayoutList}
                    label="列表视图"
                    aria-pressed={view === 'list'}
                    onClick={() => this.setState({ view: 'list' })}
                  />
                </div>
              </div>
            </div>
            {scene === 'loading' ? (
              <div className="app-grid">
                {Array.from({ length: 6 }, (_, i) => (
                  <div className="skeleton-card" key={i}>
                    <div className="skeleton size-10 rounded-lg" />
                    <div className="skeleton h-4 w-1/2" />
                    <div className="skeleton h-3 w-3/4" />
                    <div className="skeleton h-8 w-full mt-5" />
                  </div>
                ))}
              </div>
            ) : scene === 'error' ? (
              <div className="feedback-state">
                <CircleAlert size={27} />
                <h2>应用暂时未能加载</h2>
                <p>页面状态已保留，可以稍后重试。</p>
                <Button
                  icon={RefreshCw}
                  onClick={() => this.setState({ scene: 'data' })}
                >
                  重新加载
                </Button>
              </div>
            ) : !list.length ? (
              <div className="feedback-state">
                <Search size={26} />
                <h2>没有找到匹配的应用</h2>
                <p>试试其他关键词，或清除筛选条件。</p>
                <Button
                  onClick={() => this.setState({ query: '', filter: 'all' })}
                >
                  清除搜索与筛选
                </Button>
              </div>
            ) : view === 'grid' ? (
              <div className="app-grid">
                {list.map((app) => (
                  <article
                    key={app.group_id}
                    className={cx(
                      'application-card',
                      selected === app.group_id && 'selected'
                    )}
                    onClick={(event) => onSelect(app, event)}
                  >
                    <div className="card-top">
                      <AppIcon name={app.icon} />
                      <div className="card-top-end">
                        <StatusDot status={app.status} />
                        <div className="card-menu">
                          <Dropdown
                            iconOnly
                            label={`${app.group_name} 的操作`}
                            items={[
                              {
                                label: '查看应用详情',
                                action: () => onSelect(app)
                              },
                              {
                                label: '打开应用拓扑',
                                action: () => onNavigate('overview')
                              },
                              {
                                label:
                                  app.status === 'CLOSED'
                                    ? '启动应用（演示）'
                                    : '停止应用（演示）',
                                action: () => onOperation(app)
                              }
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="card-name"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(app, event);
                      }}
                    >
                      {app.group_name}
                    </button>
                    <p className="card-description">{app.note}</p>
                    <div className="card-resources">
                      <div>
                        <span>CPU</span>
                        <strong className="mono">
                          {formatCPU(app.used_cpu)}
                        </strong>
                      </div>
                      <div>
                        <span>内存</span>
                        <strong className="mono">
                          {formatMemory(app.used_mem)}
                        </strong>
                      </div>
                      <MiniChart
                        values={app.activity}
                        tone={statusMeta(app.status).tone}
                      />
                    </div>
                    <div className="card-footer">
                      <span>
                        <Box size={12} />
                        <span className="mono">{app.services_num}</span>个组件
                      </span>
                      <span className="mono">
                        {app.update_time.slice(5, 10)}
                        <span className="card-footer-time">
                          {' '}
                          · {app.update_time.slice(11, 16)}
                        </span>
                      </span>
                      <ArrowUpRight size={13} />
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <ListSurface label="工作空间应用列表">
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>应用名称</th>
                        <th>状态</th>
                        <th>CPU</th>
                        <th>内存</th>
                        <th className="secondary-column">更新时间</th>
                        <th>
                          <span className="sr-only">操作</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((app) => (
                        <tr
                          key={app.group_id}
                          data-selected={selected === app.group_id}
                          onClick={(event) => onSelect(app, event)}
                        >
                          <td>
                            <div className="table-name">
                              <AppIcon name={app.icon} small />
                              <div>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    onSelect(app, event);
                                  }}
                                >
                                  {app.group_name}
                                </button>
                                <span>{app.services_num} 个组件</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <StatusDot status={app.status} />
                          </td>
                          <td className="mono">{formatCPU(app.used_cpu)}</td>
                          <td className="mono">{formatMemory(app.used_mem)}</td>
                          <td className="mono muted secondary-column">
                            {app.update_time.slice(5, 10)}{' '}
                            {app.update_time.slice(11, 16)}
                          </td>
                          <td>
                            <div className="row-actions">
                              <IconButton
                                icon={ArrowUpRight}
                                label={`查看 ${app.group_name}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onSelect(app, event);
                                }}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ListSurface>
            )}
            <div className="list-bottom">
              <span>
                显示 <span className="mono">{list.length}</span> 个应用
              </span>
              <span className="flex items-center gap-1.5">
                <span className="tiny-square" />
                所有数据均为设计预览样例
              </span>
            </div>
            <div className="workspace-tip">
              <span className="tip-icon">
                <GitBranch size={16} />
              </span>
              <div>
                <strong>下一次更新，从一次提交开始。</strong>
                <span>连接源码仓库，让构建与交付成为日常。</span>
              </div>
              <button type="button" onClick={() => onDeploy('git')}>
                连接仓库
                <ArrowRight size={14} />
              </button>
            </div>
          </>
        )}
      </div>
    );
  }
}
