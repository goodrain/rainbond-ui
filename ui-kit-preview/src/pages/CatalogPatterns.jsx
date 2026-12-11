import React, { PureComponent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  GitBranch,
  Globe2,
  Layers2,
  Plus,
  Settings2,
  ShieldCheck
} from 'lucide-react';
import {
  Badge,
  Button,
  Field,
  IconButton,
  StatusDot,
  Tabs
} from '../components/ui';
import {
  ChoiceGroup,
  InlineAlert,
  SpecRule,
  Toggle
} from '../components/catalog';
import { DataExamples } from './CatalogExamples';

export class SurfacePatterns extends PureComponent {
  render() {
    return (
      <div className="surface-standard">
        <div
          className="surface-composition"
          aria-label="画布与白色内容表面示例"
        >
          <span className="composition-layer-label mono">L0 · CANVAS</span>
          <div className="surface-sample">
            <div className="surface-sample-heading">
              <span>
                <Box size={16} />
                应用组件 <Badge>2</Badge>
              </span>
              <span className="mono">L1 · SURFACE</span>
            </div>
            <div className="surface-sample-content">
              <div>
                <span>
                  <span className="status-dot" />
                  api-service
                </span>
                <span className="mono">500 m</span>
              </div>
              <div>
                <span>
                  <span className="status-dot" />
                  postgresql
                </span>
                <span className="mono">1.00 GB</span>
              </div>
            </div>
            <div className="surface-sample-field">
              <span>组件名称</span>
              <div>
                api-service<span className="mono">L2 · CONTROL</span>
              </div>
            </div>
          </div>
          <p>灰白画布承托内容；白色表面界定工作范围；细线组织内部。</p>
        </div>
        <div className="surface-contract">
          <h3>表面有层次，边框有职责。</h3>
          <dl>
            <div>
              <dt>页面画布</dt>
              <dd>
                <i className="canvas-chip" />
                <code>#F5F6F8</code>
              </dd>
            </div>
            <div>
              <dt>业务表面</dt>
              <dd>
                <i className="surface-chip" />
                <code>#FFFFFF</code>
              </dd>
            </div>
            <div>
              <dt>控件 / 表头浅底</dt>
              <dd>
                <i className="muted-chip" />
                <code>#F1F3F5</code>
              </dd>
            </div>
            <div>
              <dt>内容分隔线</dt>
              <dd>
                <code>1px · #EEF0F3</code>
              </dd>
            </div>
            <div>
              <dt>交互边界</dt>
              <dd>
                <code>1px · #DCE0E6</code>
              </dd>
            </div>
          </dl>
          <ul>
            <li>同一个任务只设一个主要内容表面。</li>
            <li>表面内靠分组与留白，避免反复套卡片。</li>
            <li>列表外边界可见，内部保留轻量行线。</li>
            <li>浮层才使用轻阴影；常规内容不靠阴影堆层级。</li>
          </ul>
        </div>
      </div>
    );
  }
}
const events = [
  {
    id: 1,
    day: '今天',
    title: '更新了组件配置',
    object: 'api-service',
    time: '10:42:08',
    detail: '内存配额调整为 512 MB，容器端口 8080。'
  },
  {
    id: 2,
    day: '今天',
    title: '构建完成',
    object: 'web-frontend',
    time: '10:41:38',
    detail: '构建产物已生成，健康检查通过。'
  },
  {
    id: 3,
    day: '昨天',
    title: '创建应用快照',
    object: 'Rainhome-Phase1',
    time: '16:28:10',
    detail: '快照 v1.4.0，包含 4 个组件。'
  }
];
export class ListPatterns extends PureComponent {
  state = {
    type: 'resources',
    event: null,
    expanded: null,
    autoBuild: true,
    connected: false,
    repository: 'https://github.com/example/project'
  };
  render() {
    const { type, expanded } = this.state;
    return (
      <>
        <div className="pattern-choice-heading">
          <ChoiceGroup
            label="列表内容组织方式"
            value={type}
            onChange={(value) => this.setState({ type: value })}
            items={[
              { value: 'resources', label: '资源列表' },
              { value: 'activity', label: '活动时间线' },
              { value: 'configuration', label: '配置条目' }
            ]}
          />
          <span className="muted">按阅读任务选择结构</span>
        </div>
        {type === 'resources' ? (
          <DataExamples onInspect={this.props.onInspect} />
        ) : type === 'activity' ? (
          <div className="pattern-surface activity-surface">
            <div className="pattern-surface-header">
              <span>
                <Layers2 size={16} />
                <strong>最近活动</strong>
              </span>
              <Badge>操作记录 · 样例</Badge>
            </div>
            {['今天', '昨天'].map((day) => (
              <div className="activity-day" key={day}>
                <h4>{day}</h4>
                {events
                  .filter((event) => event.day === day)
                  .map((event) => (
                    <div key={event.id}>
                      <button
                        type="button"
                        className="event-row"
                        aria-expanded={this.state.event === event.id}
                        onClick={() =>
                          this.setState({
                            event:
                              this.state.event === event.id ? null : event.id
                          })
                        }
                      >
                        <span className="event-avatar">A</span>
                        <div>
                          <strong>
                            admin <span>{event.title}</span>
                          </strong>
                          <span>{event.object}</span>
                        </div>
                        <time className="mono">{event.time}</time>
                        <ChevronRight size={14} />
                      </button>
                      {this.state.event === event.id && (
                        <div className="event-inline-detail">
                          <span className="status-dot" />
                          {event.detail}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="pattern-surface configuration-surface">
            <div className="pattern-surface-header">
              <span>
                <Settings2 size={16} />
                <strong>构建与连接</strong>
              </span>
              <Badge>配置条目 · 样例</Badge>
            </div>
            <div className="configuration-row">
              <span className="configuration-icon">
                <GitBranch size={18} />
              </span>
              <div>
                <strong>源码仓库</strong>
                <p>
                  {this.state.connected
                    ? '已配置样例仓库'
                    : '配置仓库地址与构建来源'}
                </p>
              </div>
              <Badge tone={this.state.connected ? 'success' : undefined}>
                {this.state.connected ? '已配置' : '未配置'}
              </Badge>
              <Button
                size="sm"
                onClick={() =>
                  this.setState({
                    expanded: expanded === 'repo' ? null : 'repo'
                  })
                }
              >
                {this.state.connected ? '编辑' : '配置'}
              </Button>
            </div>
            {expanded === 'repo' && (
              <div className="configuration-inline">
                <Field id="pattern-repository" label="仓库地址">
                  <input
                    id="pattern-repository"
                    className="mono"
                    value={this.state.repository}
                    onChange={(event) =>
                      this.setState({ repository: event.target.value })
                    }
                  />
                </Field>
                <div className="catalog-control-row">
                  <Button
                    size="sm"
                    onClick={() => this.setState({ expanded: null })}
                  >
                    取消
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!/^https?:\/\/.+/.test(this.state.repository)}
                    onClick={() =>
                      this.setState({ connected: true, expanded: null })
                    }
                  >
                    保存示例
                  </Button>
                  <span>仅保存在当前示例，不连接外部服务。</span>
                </div>
              </div>
            )}
            <div className="configuration-row">
              <span className="configuration-icon">
                <Box size={18} />
              </span>
              <div>
                <strong>自动构建</strong>
                <p>代码更新后触发构建，状态与描述同时可见。</p>
              </div>
              <Toggle
                label="配置条目自动构建"
                checked={this.state.autoBuild}
                onChange={(value) => this.setState({ autoBuild: value })}
              />
            </div>
            <div className="configuration-row">
              <span className="configuration-icon">
                <ShieldCheck size={18} />
              </span>
              <div>
                <strong>健康检查</strong>
                <p>
                  HTTP /health · 容器端口 <span className="mono">8080</span>
                </p>
              </div>
              <Badge tone="success">已启用</Badge>
              <IconButton
                icon={ChevronDown}
                label="展开健康检查配置说明"
                onClick={() =>
                  this.setState({
                    expanded: expanded === 'health' ? null : 'health'
                  })
                }
              />
            </div>
            {expanded === 'health' && (
              <div className="configuration-inline">
                <p>相关字段在条目下方展开；复杂配置由右侧对象工作区承接。</p>
                <dl className="facts">
                  <div>
                    <dt>检查路径</dt>
                    <dd className="mono">/health</dd>
                  </div>
                  <div>
                    <dt>检查间隔</dt>
                    <dd className="mono">10 s</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        )}
        <div className="pattern-rule-grid">
          <div>
            <strong>资源列表</strong>
            <p>名称、状态、配额横向比较，支持排序与批量操作。</p>
          </div>
          <div>
            <strong>活动时间线</strong>
            <p>按时间分组，事件为主，操作者、对象和时间辅助解释。</p>
          </div>
          <div>
            <strong>配置条目</strong>
            <p>名称、说明、当前值、操作入口固定对齐；进阶字段渐进展开。</p>
          </div>
        </div>
      </>
    );
  }
}
const emptyCases = {
  first: {
    icon: Box,
    title: '部署你的第一个应用',
    description: '选择已有源码、容器镜像或应用模板，开始第一次交付。',
    action: '选择部署来源',
    secondary: '查看部署步骤'
  },
  connection: {
    icon: GitBranch,
    title: '先配置源码来源',
    description: '当前来源尚未配置，完成连接后再选择仓库与构建参数。',
    action: '配置源码来源',
    secondary: '改用容器镜像'
  },
  permission: {
    icon: ShieldCheck,
    title: '当前角色没有创建权限',
    description: '你仍可查看可访问的应用。创建操作需要工作空间管理员授予权限。',
    action: '查看权限说明',
    secondary: '返回可访问内容'
  },
  cluster: {
    icon: CircleAlert,
    title: '先选择可用的集群',
    description: '当前没有可用于部署的目标集群，先完成集群配置或切换工作空间。',
    action: '查看集群配置',
    secondary: '切换工作空间'
  }
};
export class EmptyPatterns extends PureComponent {
  state = { kind: 'first', next: false };
  render() {
    const { kind, next } = this.state;
    const current = emptyCases[kind];
    const Icon = current.icon;
    return (
      <div className="empty-patterns">
        <ChoiceGroup
          label="起步状态场景"
          value={kind}
          onChange={(value) => this.setState({ kind: value, next: false })}
          items={[
            { value: 'first', label: '首次使用' },
            { value: 'connection', label: '缺少来源连接' },
            { value: 'permission', label: '缺少权限' },
            { value: 'cluster', label: '没有可用集群' }
          ]}
        />
        <div className="pattern-empty-frame">
          <div className="pattern-empty-content">
            <span className="pattern-empty-icon">
              <Icon size={25} strokeWidth={1.5} />
            </span>
            <h3>{current.title}</h3>
            <p>{current.description}</p>
            <div className="catalog-control-row">
              <Button
                variant="primary"
                icon={kind === 'first' ? Plus : ArrowRight}
                onClick={() => this.setState({ next: true })}
              >
                {current.action}
              </Button>
              <button
                type="button"
                className="text-link"
                onClick={() =>
                  this.props.onNotice(
                    `${current.secondary}：此处展示对应入口，实际操作沿用现有业务。`
                  )
                }
              >
                {current.secondary}
                <ArrowUpRight size={12} />
              </button>
            </div>
            {next && (
              <div className="empty-next-step">
                {kind === 'first' ? (
                  <>
                    <strong>选择一个起点</strong>
                    <div className="source-choice-example">
                      <button
                        type="button"
                        onClick={() =>
                          this.props.onNotice(
                            '源码部署将进入现有来源配置流程。'
                          )
                        }
                      >
                        <GitBranch size={15} />
                        源码仓库
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          this.props.onNotice(
                            '镜像部署将进入现有镜像配置流程。'
                          )
                        }
                      >
                        <Box size={15} />
                        容器镜像
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          this.props.onNotice(
                            '模板安装将进入现有应用市场流程。'
                          )
                        }
                      >
                        <Layers2 size={15} />
                        应用模板
                      </button>
                    </div>
                  </>
                ) : (
                  <InlineAlert
                    tone={kind === 'permission' ? 'warning' : 'info'}
                    title="对应的前置条件处理"
                  >
                    {kind === 'connection'
                      ? '在当前工作区承接来源配置，完成后返回原部署位置。'
                      : kind === 'permission'
                        ? '展示真实权限说明与已有的申请或管理员联系入口，不提供无权限的创建操作。'
                        : '进入已有集群管理或切换入口，保留原部署上下文。'}
                  </InlineAlert>
                )}
              </div>
            )}
          </div>
          <aside className="pattern-empty-assistance">
            <span className="section-label">下一步如何继续</span>
            {['确认来源与权限', '配置组件与资源', '部署后查看访问路径'].map(
              (label, index) => (
                <div key={label}>
                  <span className="mono">0{index + 1}</span>
                  {label}
                </div>
              )
            )}
          </aside>
        </div>
        <SpecRule>
          首次使用显示下一步；缺少条件解释具体障碍；筛选无结果提供清除；请求失败保留输入并允许重试。不要用同一个「暂无数据」覆盖所有情况。
        </SpecRule>
      </div>
    );
  }
}
export class ContextPatterns extends PureComponent {
  state = { role: 'detail', view: 'overview', selected: true };
  render() {
    const { role, view, selected } = this.state;
    return (
      <>
        <ChoiceGroup
          label="右侧区域职责"
          value={role}
          onChange={(value) => this.setState({ role: value })}
          items={[
            { value: 'summary', label: '辅助概要' },
            { value: 'detail', label: '对象详情' },
            { value: 'deployment', label: '部署摘要' },
            { value: 'settings', label: '设置分类' }
          ]}
        />
        <div className="context-pattern">
          <div className="context-pattern-main">
            <span className="eyebrow">主内容区保持上下文</span>
            <h3>
              {role === 'deployment'
                ? '组件配置'
                : role === 'settings'
                  ? '来源连接'
                  : role === 'summary'
                    ? '应用管理'
                    : '应用组件'}
            </h3>
            <p>右侧区域随当前任务变化，不固定堆放相同的说明卡片。</p>
            <div className="context-main-row">
              <Box size={17} />
              <div>
                <strong>api-service</strong>
                <span className="mono">500 m / 512 MB</span>
              </div>
              <Button
                size="sm"
                onClick={() => this.setState({ selected: !selected })}
              >
                {selected ? '取消选中' : '选中组件'}
              </Button>
            </div>
            {!selected && role === 'detail' && (
              <p className="context-no-selection">
                未选中对象且无概要数据，右侧自然收起。
              </p>
            )}
            <div className="context-main-line" />
            <div className="context-main-line short" />
          </div>
          {(role !== 'detail' || selected) && (
            <aside className="context-pattern-side" aria-label="右侧职责示例">
              {role === 'summary' ? (
                <>
                  <div className="pattern-surface-header">
                    <strong>工作空间概要</strong>
                    <Badge>真实数据才显示</Badge>
                  </div>
                  <dl className="facts">
                    <div>
                      <dt>运行中的应用</dt>
                      <dd className="mono">6</dd>
                    </div>
                    <div>
                      <dt>需要关注</dt>
                      <dd className="mono">1</dd>
                    </div>
                  </dl>
                  <p className="panel-description">
                    概要提供判断依据，不重复主区操作。
                  </p>
                </>
              ) : role === 'detail' ? (
                <>
                  <div className="pattern-surface-header">
                    <strong>api-service</strong>
                    <StatusDot status="RUNNING" />
                  </div>
                  <Tabs
                    variant="secondary"
                    label="对象详情局部视图示例"
                    value={view}
                    onChange={(value) => this.setState({ view: value })}
                    items={[
                      { value: 'overview', label: '概览' },
                      { value: 'config', label: '配置' }
                    ]}
                  />
                  {view === 'overview' ? (
                    <dl className="facts">
                      <div>
                        <dt>CPU</dt>
                        <dd className="mono">500 m</dd>
                      </div>
                      <div>
                        <dt>内存</dt>
                        <dd className="mono">512 MB</dd>
                      </div>
                    </dl>
                  ) : (
                    <Field id="pattern-component-port" label="容器端口">
                      <input
                        id="pattern-component-port"
                        defaultValue="8080"
                        className="mono"
                        type="number"
                        min="1"
                        max="65535"
                      />
                    </Field>
                  )}
                  <p className="panel-description">
                    固定对象头部，配置在当前上下文内切换。
                  </p>
                </>
              ) : role === 'deployment' ? (
                <>
                  <div className="pattern-surface-header">
                    <strong>部署摘要</strong>
                    <Badge>待提交</Badge>
                  </div>
                  <dl className="facts">
                    <div>
                      <dt>来源</dt>
                      <dd>容器镜像</dd>
                    </div>
                    <div>
                      <dt>目标集群</dt>
                      <dd>默认集群</dd>
                    </div>
                    <div>
                      <dt>内存</dt>
                      <dd className="mono">512 MB</dd>
                    </div>
                  </dl>
                  <div className="context-check">
                    <Check size={13} />
                    来源与目标已确认
                  </div>
                </>
              ) : (
                <>
                  <div className="pattern-surface-header">
                    <strong>设置分类</strong>
                  </div>
                  {['常规', '源码与构建', '域名与访问'].map((label, index) => (
                    <button
                      type="button"
                      className={`context-settings-item ${index === 0 ? 'active' : ''}`}
                      key={label}
                      onClick={() =>
                        this.props.onNotice(
                          `${label}：分类导航保留入口与权限，不当作对象详情 Tabs。`
                        )
                      }
                    >
                      <Settings2 size={14} />
                      {label}
                    </button>
                  ))}
                  <p className="panel-description">
                    分类导航负责定位配置；对象工作区负责查看和编辑，两者不混用。
                  </p>
                </>
              )}
            </aside>
          )}
        </div>
        <SpecRule>
          右侧是共享的工作位置，不是固定的一列卡片。只有当前任务需要时展开；对象详情、部署摘要、设置分类采用各自的内容结构。
        </SpecRule>
      </>
    );
  }
}
