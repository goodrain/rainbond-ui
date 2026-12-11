import React, { PureComponent } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Keyboard,
  Layers,
  LayoutTemplate,
  ListFilter,
  Monitor,
  MousePointerClick,
  PanelLeft,
  PanelRight,
  Sliders,
  Sparkles,
  X,
  XCircle
} from 'lucide-react';
import { Badge, Button, StatusDot, Tabs } from '../components/ui';
import { SpecRule } from '../components/catalog';

const TYPE_LEVELS = [
  {
    role: '展示标题 Display',
    token: '--text-3xl',
    spec: '36px / 650 / 1.25',
    className: 'ds-type-display',
    sample: '白色建立空间，层级引导操作',
    usage: '仅用于规范页、首屏空状态或品牌级引导'
  },
  {
    role: '页面标题 Page Title',
    token: '--text-2xl',
    spec: '28px / 650 / 1.30',
    className: 'ds-type-page',
    sample: '应用管理 · Kubernetes 原生资源',
    usage: '每个业务页仅一个 H1，与顶部上下文区分'
  },
  {
    role: '区块标题 Section',
    token: '--text-lg',
    spec: '18px / 650 / 1.40',
    className: 'ds-type-section',
    sample: '运行配置与组件依赖关系',
    usage: '页面分区标题、右侧工作区对象名称'
  },
  {
    role: '卡片/分组标题 Card',
    token: '--text-md',
    spec: '16px / 600 / 1.45',
    className: 'ds-type-card',
    sample: '资源配额与健康检查策略',
    usage: '列表容器标题、表单分组、空状态标题'
  },
  {
    role: '正文 Body',
    token: '--text-base',
    spec: '14.5px / 400 / 1.65',
    className: 'ds-type-body',
    sample: '直接从源码仓库、容器镜像或应用模板交付业务，保持配置上下文连续。',
    usage: '页面说明、空状态正文、帮助描述'
  },
  {
    role: '控件与列表文字 Control',
    token: '--text-sm',
    spec: '13.5px / 500 / 1.50',
    className: 'ds-type-control',
    sample: '部署新应用 · order-api · 默认工作空间',
    usage: '按钮、输入框、左侧导航、表格主列文字'
  },
  {
    role: '辅助与等宽数值 Mono',
    token: '--text-xs',
    spec: '12px / 500 / 1.45',
    className: 'ds-type-mono mono',
    sample: '500 m · 1.00 GB · :8080 · v1.4.2 · 2026-12-11 10:42',
    usage: '全站最低字号（严禁 <12px）；表头、徽标、技术指标'
  }
];

const SPACING_TOKENS = [
  { token: '--space-1', px: 4, use: '微间距：图标与徽标、紧邻标签' },
  { token: '--space-2', px: 8, use: '控件间距：按钮组、工具栏元素、行内项' },
  { token: '--space-3', px: 12, use: '紧凑分组：表单 Label 与输入、卡片内行距' },
  { token: '--space-4', px: 16, use: '标准间距：表单项间距、工具栏内边距' },
  { token: '--space-5', px: 20, use: '面板边距：右侧工作区内边距、弹层内边距' },
  { token: '--space-6', px: 24, use: '区块节奏：白底卡片内边距、区块间垂直留白' },
  { token: '--space-8', px: 32, use: '页面边距：主内容区左右留白（page-px）' },
  { token: '--space-10', px: 40, use: '底部呼吸：页面滚动区底部留白' }
];

const RADIUS_TOKENS = [
  {
    token: '--radius-xs',
    value: '4px',
    name: '微标 / 标签',
    usage: 'Badge、快捷键 kbd、行内代码标签'
  },
  {
    token: '--radius-sm',
    value: '6px',
    name: '交互控件',
    usage: '所有 Button、Input、Select、Nav 选中态'
  },
  {
    token: '--radius-md',
    value: '8px',
    name: '常规容器',
    usage: '内联提示、代码块、分组框、子卡片'
  },
  {
    token: '--radius-lg',
    value: '10px',
    name: '主列表 / 浮层',
    usage: 'ResourceSurface 表格容器、Dropdown、Popover'
  },
  {
    token: '--radius-xl',
    value: '12px',
    name: '大区块表面',
    usage: '页面级独立白底卡片、空状态起步区'
  },
  {
    token: '--radius-pill',
    value: '999px',
    name: '胶囊筛选 / 开关',
    usage: 'Switch 开关、可清除筛选 Chip、状态圆点'
  }
];

const STANDARD_PATTERNS = [
  {
    id: 'PageHeader',
    name: 'PageHeader · 标准页头',
    metrics: 'margin-bottom: 24px · H1 28px/650 · 主按钮唯一',
    purpose: '统一每个业务页面的标题、一行可选说明和右侧操作区，消灭重复标题与多余返回按钮。',
    rules: [
      '整页同一时刻只放 1 个石墨黑主按钮（Primary），其余用次级按钮或文字操作。',
      '不再在页头堆砌 4 个大色块指标卡；概要指标收敛为单行等宽文字。'
    ]
  },
  {
    id: 'FilterToolbar',
    name: 'FilterToolbar · 检索与批量条',
    metrics: 'padding: 14px 18px · gap: 10px · 控件高 32px/36px',
    purpose: '收纳搜索框、状态筛选、协议/类型切换、Grid/List 视图切换和刷新按钮，与列表融为一体。',
    rules: [
      '固定放在 ResourceSurface 顶部工具栏内，不散落在白底页面外部。',
      '勾选多行后在工具栏下方展开浅蓝批量操作条，保持原筛选与滚动位置。'
    ]
  },
  {
    id: 'ResourceSurface',
    name: 'ResourceSurface · 统一列表容器',
    metrics: 'border: 1px #CBD5E1 · radius: 10px · 行高 52px',
    purpose: '用一个清晰边界收拢工具栏、浅灰表头、数据行和底部分页，解决“全白发飘”问题。',
    rules: [
      '表头使用 #F1F5F9 浅底 + 12px/600 文字，禁止粗黑框和竖向网格线。',
      '技术数值（CPU/内存/端口/时间）统一等宽右对齐或固定列宽；选中行左侧 2px 蓝标。'
    ]
  },
  {
    id: 'DetailWorkspace',
    name: 'DetailWorkspace · 右侧工作区',
    metrics: '宽 420–520px · padding: 20px · 独立滚动',
    purpose: '承接对象详情、编辑配置、日志查看、搜索和 AI 助手，替代 80% 居中大弹窗。',
    rules: [
      '三段式固定结构：固定对象头部（名称+状态+关闭）+ 独立滚动体 + 固定底部操作栏。',
      '无选中对象且无真实概要时自然收起；窄屏临时切入主区，关闭后恢复滚动与焦点。'
    ]
  },
  {
    id: 'FormSection',
    name: 'FormSection · 分组表单区',
    metrics: '单列为主 · 项间距 16px · 分组细线 1px #E5E7EB',
    purpose: '用于镜像、源码、路由、配额和团队设置表单，避免“每个字段套一层卡片”。',
    rules: [
      '仅紧密关联的短字段（如端口+协议、数值+单位）并排；高级配置默认折叠。',
      '仅真实修改后激活保存条；未保存离开时在面板内拦截确认，报错精准定位字段。'
    ]
  },
  {
    id: 'StateBlock',
    name: 'StateBlock · 六态统一反馈',
    metrics: 'radius: 12px · padding: 32px · 明确下一步',
    purpose: '严格区分加载骨架屏、首次空数据、前置条件缺失、筛选无结果、无权限、请求失败。',
    rules: [
      '禁止把接口失败、筛选无结果和首次使用都画成同一张“暂无数据”占位图。',
      '每个空/错态必须保留当前上下文并给出真实可执行的下一步动作。'
    ]
  },
  {
    id: 'StatusMetric',
    name: 'StatusDot & MetricValue · 状态与技术值',
    metrics: '圆点 7px · 13.5px/500 · Mono tabular-nums',
    purpose: '统一运行中/启动中/异常/已关闭状态表达与 CPU、内存、端口、版本号排印。',
    rules: [
      '状态必须“圆点 + 文字”同时出现，不能只靠颜色区分，也禁止粗硬彩色卡片顶条。',
      '数值与单位保留空格（如 1.00 GB、500 m），单位适当降低视觉权重便于扫读。'
    ]
  },
  {
    id: 'InlineConfirm',
    name: 'InlineConfirm · 就近危险确认',
    metrics: '浅红底 #FEF2F2 · 1px #FECACA · 明确对象与后果',
    purpose: '删除应用、卸载 Helm、回滚版本、退出团队等操作直接在当前行或面板内二次确认。',
    rules: [
      '必须写明受影响对象名称与不可逆后果，提交中锁定按钮防重复触发。',
      '替代打断上下文的居中 Confirm Modal，按 Esc 或取消立即回到原位。'
    ]
  }
];

const ARCHETYPES = [
  {
    id: 'resource-list',
    code: 'A',
    name: '资源管理型',
    tagline: '适用于需要高频检索、筛选、状态扫读与批量运维的资源列表页',
    modules: ['应用管理列表', 'K8S 原生资源（6 大类）', '域名与访问路由', '团队成员与插件列表'],
    components: ['PageHeader', 'L1 下划线 Tabs（按需）', 'ResourceSurface（含 FilterToolbar + 分页）', 'DetailWorkspace（按需展开）'],
    forbidden: '禁止无边界白底裸表、禁止每行堆 4 个带框按钮、禁止点击行跳出居中大弹窗',
    layout: 'list'
  },
  {
    id: 'object-workbench',
    code: 'B',
    name: '对象工作台型',
    tagline: '适用于围绕单一应用或组件展开拓扑、日志、监控与配置调优的深度工作区',
    modules: ['应用总览 / 拓扑画布', '组件详情工作区', 'Helm Release 详情', '存储与网络拓扑'],
    components: ['满幅主画布 / 内容区', 'DetailWorkspace（右侧常驻或选中展开）', 'L2 分段器（概览/日志/配置/监控）', 'InlineConfirm'],
    forbidden: '禁止在顶部再横铺一条应用二级导航栏、禁止右侧面板绝对定位遮挡画布节点',
    layout: 'workbench'
  },
  {
    id: 'creation-studio',
    code: 'C',
    name: '创建编排型',
    tagline: '适用于多来源部署与多步骤配置，保持“已选来源 + 配置表单 + 实时摘要”同屏可见',
    modules: ['CreateStudio 创建工作台', '源码 / 镜像 / 软件包部署', 'YAML / Helm / Compose 编排', '市场模板安装'],
    components: ['PageHeader（含返回路径）', 'Stepper 步骤条', 'FormSection（左侧表单）', 'DetailWorkspace（右侧部署摘要与前置校验）'],
    forbidden: '禁止用居中大弹窗承载长创建表单、禁止把 10+ 种部署来源平铺成杂乱图标墙',
    layout: 'studio'
  },
  {
    id: 'timeline-logs',
    code: 'D',
    name: '时间线日志型',
    tagline: '适用于按时间顺序阅读变更、快照、构建与审计事件，突出“发生了什么”而非密集列宽',
    modules: ['应用版本与快照记录', '组件操作记录', '构建与部署历史', '企业审计日志'],
    components: ['PageHeader', 'FilterToolbar（事件/来源筛选）', '按日分组 ActivityTimeline', 'DetailWorkspace（右侧差异 Diff 与回滚操作）'],
    forbidden: '禁止把事件流硬塞进配额表格、禁止每条记录右侧挂一排 5 个实心按钮',
    layout: 'timeline'
  },
  {
    id: 'settings-config',
    code: 'E',
    name: '设置配置型',
    tagline: '适用于低频高危的系统配置与开关管理，清晰区分“分类导航”与“单列编辑表面”',
    modules: ['团队设置与配额', '企业平台设置', 'Git 源码仓库 / 镜像仓库凭据', '告警与通知渠道'],
    components: ['PageHeader', '局部配置分类导航', '白色单列 FormSection / ConfigEntryList', '固定底部保存栏 + 未保存拦截'],
    forbidden: '禁止每个表单字段套独立卡片、禁止把设置分类导航与对象详情 Tabs 混用',
    layout: 'settings'
  },
  {
    id: 'catalog-market',
    code: 'F',
    name: '市场目录型',
    tagline: '适用于可浏览、可对比、可一键安装的模板与组件商店，强调卡片比例统一与信息克制',
    modules: ['内部组件库 / 应用市场', '开源应用商店', '云原生中间件模板', 'AI 模型与插件市场'],
    components: ['PageHeader', '紧凑分类筛选 + FilterChips', '统一比例卡片网格（repeat auto-fill）', 'DetailWorkspace / 页内安装配置'],
    forbidden: '禁止高饱和营销横幅挤压首屏、禁止卡片高度参差不齐与信息堆砌',
    layout: 'market'
  }
];

const DO_DONT_ITEMS = [
  {
    title: '表面层次：浅灰画布托白面',
    doTitle: '标准做法',
    doText: '主背景统一 #F6F7F9，业务列表/表单放在 #FFFFFF 表面 + 1px 细边框，内部靠留白与细线分组。',
    dontTitle: '禁止写法',
    dontText: '白底页面直接裸铺无边框白表格，或在卡片里再套三层灰底小卡片与重阴影。'
  },
  {
    title: '按钮权重：一屏唯一主动作',
    doTitle: '标准做法',
    doText: '整屏同一时刻仅 1 个石墨黑主按钮（#0F172A），次级操作用白底细边或幽灵按钮，行内操作克制收拢。',
    dontTitle: '禁止写法',
    dontText: '页头放 3 个亮蓝实心按钮，表格每行再挂一排 4 个彩色边框按钮争夺视线。'
  },
  {
    title: '交互承接：No-Modal-First',
    doTitle: '标准做法',
    doText: '详情查看、参数配置、搜索与 AI 助手统一在右侧工作区完成；危险删除采用行内/面板内二次确认。',
    dontTitle: '禁止写法',
    dontText: '点详情弹居中大 Modal，点编辑再弹第二层 Modal，删数据再弹第三层 Confirm 框。'
  },
  {
    title: '字号与边距：全量走 Token',
    doTitle: '标准做法',
    doText: '正文 14.5px、控件 13.5px/500、辅助最低 12px，技术数值强制等宽；边距严格按 4px 网格 Token 取值。',
    dontTitle: '禁止写法',
    dontText: '随手写 font-size: 10px/11px 细灰字，或在不同页面里分别写死 padding: 15px / 22px / 30px。'
  }
];

export class TypographyScaleSpec extends PureComponent {
  render() {
    return (
      <div className="ds-type-table">
        {TYPE_LEVELS.map((item) => (
          <div className="ds-type-row" key={item.token}>
            <div className="ds-type-meta">
              <strong>{item.role}</strong>
              <button
                type="button"
                className="ds-token-chip mono"
                onClick={() => this.props.onCopy(`var(${item.token})`)}
                title={`点击复制 var(${item.token})`}
              >
                {item.token}
                <Copy size={12} />
              </button>
              <span className="ds-type-numbers mono">{item.spec}</span>
            </div>
            <div className="ds-type-preview">
              <div className={item.className}>{item.sample}</div>
              <p className="ds-type-usage">{item.usage}</p>
            </div>
          </div>
        ))}
      </div>
    );
  }
}

export class SpacingScaleBlock extends PureComponent {
  render() {
    return (
      <div className="ds-two-col-wide">
        <div>
          <div className="ds-spacing-list">
            {SPACING_TOKENS.map((item) => (
              <button
                type="button"
                key={item.token}
                className="ds-spacing-row"
                onClick={() => this.props.onCopy(`var(${item.token})`)}
              >
                <code className="mono">{item.token}</code>
                <span className="ds-spacing-px mono">{item.px}px</span>
                <span className="ds-spacing-bar-wrap">
                  <span
                    className="ds-spacing-bar"
                    style={{ width: `${item.px * 2.4}px` }}
                  />
                </span>
                <span className="ds-spacing-use">{item.use}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="ds-margin-blueprint">
          <div className="ds-bp-tag mono">
            page-py: 24px · page-px: 28px · card-gap: 16px
          </div>
          <div className="ds-bp-canvas">
            <div className="ds-bp-header">
              <span>PageHeader</span>
              <code className="mono">margin-bottom: 20px</code>
            </div>
            <div className="ds-bp-gap mono">16px 浅灰画布缝隙</div>
            <div className="ds-bp-split">
              <div className="ds-bp-surface">
                <strong>悬浮白卡（One Card = One Concept）</strong>
                <div className="ds-bp-inner">
                  <span>padding: 22px 24px</span>
                  <span>radius: 16px</span>
                  <span>row-h: 52px</span>
                </div>
              </div>
              <div className="ds-bp-panel">
                <strong>右侧悬浮栏</strong>
                <span className="mono">导航 216px</span>
                <span className="mono">详情 420px</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

export class RadiusDisciplineBlock extends PureComponent {
  render() {
    return (
      <div className="ds-radius-grid">
        {RADIUS_TOKENS.map((item) => (
          <button
            type="button"
            key={item.token}
            className="ds-radius-card"
            onClick={() => this.props.onCopy(`var(${item.token})`)}
          >
            <span
              className="ds-radius-preview"
              style={{ borderRadius: item.value }}
            >
              <span className="mono">{item.value}</span>
            </span>
            <strong>{item.name}</strong>
            <code className="mono">{item.token}</code>
            <p>{item.usage}</p>
          </button>
        ))}
      </div>
    );
  }
}

export class ElevationDisciplineBlock extends PureComponent {
  render() {
    return (
      <div className="ds-elevation-grid">
        <div className="ds-elev-card ds-elev-flat">
          <div className="ds-elev-head">
            <strong>Level 0 · 内容分隔</strong>
            <code className="mono">1px #EEF0F3</code>
          </div>
          <p>用于列表行分隔、表单分组线、卡头底线，零阴影。</p>
        </div>
        <div className="ds-elev-card ds-elev-surface">
          <div className="ds-elev-head">
            <strong>Level 1 · 悬浮纯白岛</strong>
            <code className="mono">var(--shadow-surface)</code>
          </div>
          <p>16px 圆角白卡落在 #F5F6F8 浅灰画布上，仅叠加极轻轮廓深度。</p>
        </div>
        <div className="ds-elev-card ds-elev-float">
          <div className="ds-elev-head">
            <strong>Level 2 · 浮层菜单 / 弹泡</strong>
            <code className="mono">var(--shadow-float)</code>
          </div>
          <p>仅 Dropdown、Popover、右键菜单与 Toast 允许使用弥散浮起阴影。</p>
        </div>
      </div>
    );
  }
}

export class DoDontBlock extends PureComponent {
  render() {
    return (
      <div className="ds-dodont-grid">
        {DO_DONT_ITEMS.map((item) => (
          <div className="ds-dodont-card" key={item.title}>
            <h4>{item.title}</h4>
            <div className="ds-do-row">
              <CheckCircle2 size={16} />
              <div>
                <strong>{item.doTitle}</strong>
                <p>{item.doText}</p>
              </div>
            </div>
            <div className="ds-dont-row">
              <XCircle size={16} />
              <div>
                <strong>{item.dontTitle}</strong>
                <p>{item.dontText}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }
}

export class DesktopHostPicker extends PureComponent {
  render() {
    const { platform, onPlatform } = this.props;
    const hostCards = [
      {
        id: 'mac',
        label: 'macOS 桌面端',
        desc: '左侧 78px 红绿灯安全区',
        kind: 'mac'
      },
      {
        id: 'windows',
        label: 'Windows 桌面端',
        desc: '右上 138px 窗口控制区',
        kind: 'windows'
      },
      {
        id: 'web',
        label: 'Web 浏览器',
        desc: '自动隐藏原生标题栏',
        kind: 'web'
      }
    ];
    return (
      <div className="ds-thumb-grid" role="radiogroup" aria-label="窗口宿主选择">
        {hostCards.map((card) => {
          const active = platform === card.id;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={active}
              key={card.id}
              className={`ds-thumb-card ${active ? 'is-active' : ''}`}
              onClick={() => onPlatform(card.id)}
            >
              <div className={`ds-thumb-stage is-${card.kind}`}>
                <div className="ds-thumb-top">
                  {card.kind === 'mac' && (
                    <span className="ds-thumb-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  <span className="ds-thumb-bar" />
                  {card.kind === 'windows' && (
                    <span className="ds-thumb-win">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </div>
                <div className="ds-thumb-body">
                  <span className="ds-thumb-nav" />
                  <span className="ds-thumb-main">
                    <i />
                    <i />
                  </span>
                  <span className="ds-thumb-rail" />
                </div>
              </div>
              <div className="ds-thumb-foot">
                <div>
                  <strong>{card.label}</strong>
                  <span>{card.desc}</span>
                </div>
                {active && (
                  <span className="ds-thumb-check">
                    <Check size={14} />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  }
}

export class DesktopAnatomyBlock extends PureComponent {
  render() {
    return (
      <div className="ds-desktop-anatomy" style={{ marginBottom: 0 }}>
        <div className="ds-da-bar">
          <span className="ds-da-zone mono">macOS 78px / 折叠与前进后退</span>
          <span className="ds-da-drag mono">-webkit-app-region: drag · 38px</span>
          <span className="ds-da-zone mono">Windows 138px</span>
        </div>
        <div className="ds-da-body">
          <div className="ds-da-col">
            <strong>悬浮左栏岛 · 236px</strong>
            <span>16px 圆角白卡 · 独立滚动</span>
            <span>⌘\ 一键收起释放空间</span>
          </div>
          <div className="ds-da-col">
            <strong>浅灰画布模块流</strong>
            <span>#F5F6F8 承托独立圆角白块</span>
            <span>100dvh 锁定 · 6px 极细滚动条</span>
          </div>
          <div className="ds-da-col">
            <strong>右侧悬浮栏 / 详情岛</strong>
            <span>默认 216px 分类导航卡</span>
            <span>详情模式可拖拽 360–680px</span>
          </div>
        </div>
        <div className="ds-da-status mono">
          <span>底部状态栏 · 28px · 集群态 / 宿主与密度切换</span>
          <span>⌘K · ⌘\ · ⌘/</span>
        </div>
      </div>
    );
  }
}

export class DesktopShortcutsBlock extends PureComponent {
  render() {
    const shortcuts = [
      ['⌘ K / Ctrl+K', '打开命令面板（快速搜索与页面跳转）'],
      ['⌘ \\ / Ctrl+\\', '一键折叠 / 展开左侧悬浮主导航'],
      ['⌘ [  /  ⌘ ]', '桌面端页面历史后退 / 前进'],
      ['⌘ / / Ctrl+/', '打开全局快捷键速查面板'],
      ['Esc', '逐层关闭浮层、工具面板或对象工作区']
    ];
    return (
      <div className="ds-shortcut-table">
        {shortcuts.map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <kbd className="mono">{key}</kbd>
          </div>
        ))}
      </div>
    );
  }
}

export class DesktopContextBlock extends PureComponent {
  state = { contextOpen: false };
  render() {
    const { contextOpen } = this.state;
    const { onNotice, onCopy } = this.props;
    return (
      <div
        className="ds-native-demo-box"
        onContextMenu={(event) => {
          event.preventDefault();
          this.setState({ contextOpen: true });
        }}
      >
        <div className="ds-native-row">
          <div>
            <strong>commerce-core · 生产应用</strong>
            <span className="ds-type-usage" style={{ display: 'block', marginTop: 2 }}>
              右键点击此区域或点击右侧按钮，体验桌面右键菜单与系统浏览器外链
            </span>
          </div>
          <div className="ds-mini-actions">
            <Button
              size="sm"
              icon={MousePointerClick}
              onClick={() => this.setState({ contextOpen: !contextOpen })}
            >
              {contextOpen ? '收起菜单' : '触发右键菜单'}
            </Button>
            <Button
              size="sm"
              icon={ArrowUpRight}
              onClick={() =>
                onNotice('桌面端外链契约：调用系统默认浏览器打开外部访问地址。')
              }
            >
              系统浏览器打开
            </Button>
          </div>
        </div>
        {contextOpen && (
          <div className="ds-native-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                this.setState({ contextOpen: false });
                onNotice('已通过系统默认浏览器唤起：https://commerce.rainbond.io');
              }}
            >
              <span>在系统默认浏览器打开 ↗</span>
              <kbd className="mono">⌘ O</kbd>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                this.setState({ contextOpen: false });
                onCopy('https://commerce.rainbond.io');
              }}
            >
              <span>复制访问地址</span>
              <kbd className="mono">⌘ C</kbd>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                this.setState({ contextOpen: false });
                onNotice('已在右侧工作区打开实时运行日志。');
              }}
            >
              <span>在右侧查看运行日志</span>
              <kbd className="mono">⌘ L</kbd>
            </button>
            <hr />
            <button
              type="button"
              role="menuitem"
              className="is-danger"
              onClick={() => {
                this.setState({ contextOpen: false });
                onNotice('危险操作将在当前行或右侧面板内二次确认，不弹居中确认框。');
              }}
            >
              <span>停止并下线应用…</span>
              <kbd className="mono">⌫</kbd>
            </button>
          </div>
        )}
      </div>
    );
  }
}

export class SpacingRadiusElevationSpec extends PureComponent {
  render() {
    return (
      <div className="ds-foundation-stack">
        <div className="ds-two-col-wide">
          <div>
            <h3 className="ds-subhead">间距标尺（4px 基准网格）</h3>
            <p className="ds-subdesc">
              页面内外边距、区块节奏与控件间距全部锁死在以下 8 档 Token，禁止自由发明奇偶像素。
            </p>
            <div className="ds-spacing-list">
              {SPACING_TOKENS.map((item) => (
                <button
                  type="button"
                  key={item.token}
                  className="ds-spacing-row"
                  onClick={() => this.props.onCopy(`var(${item.token})`)}
                >
                  <code className="mono">{item.token}</code>
                  <span className="ds-spacing-px mono">{item.px}px</span>
                  <span className="ds-spacing-bar-wrap">
                    <span
                      className="ds-spacing-bar"
                      style={{ width: `${item.px * 2.8}px` }}
                    />
                  </span>
                  <span className="ds-spacing-use">{item.use}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <h3 className="ds-subhead">页面语义边距解剖</h3>
            <p className="ds-subdesc">
              任何业务页面打开后，外边距、区块间距与内部留白保持完全一致的空间节奏。
            </p>
            <div className="ds-margin-blueprint">
              <div className="ds-bp-tag mono">
                page-py: 28px · page-px: 32px
              </div>
              <div className="ds-bp-canvas">
                <div className="ds-bp-header">
                  <span>PageHeader</span>
                  <code className="mono">margin-bottom: 24px</code>
                </div>
                <div className="ds-bp-gap mono">section-gap: 24px</div>
                <div className="ds-bp-split">
                  <div className="ds-bp-surface">
                    <strong>主业务表面（White Surface）</strong>
                    <div className="ds-bp-inner">
                      <span>card-p: 24px</span>
                      <span>toolbar-gap: 8px</span>
                      <span>row-h: 52px</span>
                    </div>
                  </div>
                  <div className="ds-bp-panel">
                    <strong>右侧工作区</strong>
                    <span className="mono">w: 420px</span>
                    <span className="mono">panel-p: 20px</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="ds-divider-block">
          <h3 className="ds-subhead">圆角映射纪律（Radius Discipline）</h3>
          <p className="ds-subdesc">
            外层容器圆角必须大于内部控件圆角（外大内小），点击任意卡片复制 CSS 变量。
          </p>
          <div className="ds-radius-grid">
            {RADIUS_TOKENS.map((item) => (
              <button
                type="button"
                key={item.token}
                className="ds-radius-card"
                onClick={() => this.props.onCopy(`var(${item.token})`)}
              >
                <span
                  className="ds-radius-preview"
                  style={{ borderRadius: item.value }}
                >
                  <span className="mono">{item.value}</span>
                </span>
                <strong>{item.name}</strong>
                <code className="mono">{item.token}</code>
                <p>{item.usage}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="ds-divider-block">
          <h3 className="ds-subhead">边框与阴影层级（Elevation）</h3>
          <div className="ds-elevation-grid">
            <div className="ds-elev-card ds-elev-flat">
              <div className="ds-elev-head">
                <strong>Level 0 · 内容分隔</strong>
                <code className="mono">1px solid var(--line)</code>
              </div>
              <p>用于列表行分隔、表单分组线、面板头部底线，零阴影。</p>
            </div>
            <div className="ds-elev-card ds-elev-surface">
              <div className="ds-elev-head">
                <strong>Level 1 · 主业务表面</strong>
                <code className="mono">var(--shadow-surface)</code>
              </div>
              <p>白底表面落在 #F6F7F9 画布上，仅叠加 1px 轮廓与极微弱表面深度。</p>
            </div>
            <div className="ds-elev-card ds-elev-float">
              <div className="ds-elev-head">
                <strong>Level 2 · 浮层菜单 / 弹泡</strong>
                <code className="mono">var(--shadow-float)</code>
              </div>
              <p>仅 Dropdown、Popover、Context Menu、Toast 允许使用弥散浮起阴影。</p>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

export class CloudNativeMicroWidgets extends PureComponent {
  state = {
    step: 1,
    chips: [
      { id: 'status', label: '状态: 运行中' },
      { id: 'ns', label: '命名空间: prod-core' },
      { id: 'type', label: '类型: Deployment' }
    ],
    cpuPreset: 500,
    memPreset: 1024,
    showToken: false
  };

  render() {
    const { step, chips, cpuPreset, memPreset, showToken } = this.state;
    const cpuPercent = Math.min(100, Math.round((cpuPreset / 2000) * 100));
    const memPercent = Math.min(100, Math.round((memPreset / 4096) * 100));
    const steps = ['选择部署来源', '配置运行参数', '核对依赖与端口', '启动构建交付'];

    return (
      <div className="ds-widgets-grid">
        <div className="ds-widget-card">
          <div className="ds-widget-head">
            <strong>面包屑与分步进度（Breadcrumb & Stepper）</strong>
            <Badge>导航补缺</Badge>
          </div>
          <nav className="ds-breadcrumb" aria-label="面包屑示例">
            <span>admin 工作空间</span>
            <ChevronRight size={14} />
            <span>应用管理</span>
            <ChevronRight size={14} />
            <strong>commerce-core</strong>
          </nav>
          <div className="ds-stepper" role="list">
            {steps.map((label, idx) => {
              const done = idx < step;
              const current = idx === step;
              return (
                <button
                  type="button"
                  key={label}
                  className={`ds-step ${done ? 'is-done' : ''} ${current ? 'is-current' : ''}`}
                  onClick={() => this.setState({ step: idx })}
                >
                  <span className="ds-step-dot mono">
                    {done ? <Check size={12} /> : idx + 1}
                  </span>
                  <span className="ds-step-label">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="ds-widget-card">
          <div className="ds-widget-head">
            <strong>一键复制与密文字段（Copyable Field）</strong>
            <Badge>云原生高频</Badge>
          </div>
          <div className="ds-copy-stack">
            <div className="ds-copy-field">
              <span className="ds-copy-label">访问域名</span>
              <code className="mono">https://api.commerce.rainbond.io/v1</code>
              <button
                type="button"
                className="ds-copy-btn"
                onClick={() =>
                  this.props.onCopy('https://api.commerce.rainbond.io/v1')
                }
              >
                <Copy size={14} />
                复制
              </button>
            </div>
            <div className="ds-copy-field">
              <span className="ds-copy-label">API 密钥</span>
              <code className="mono">
                {showToken
                  ? 'rbd_live_9f82c1a4e07b42d9a1c3'
                  : 'rbd_live_••••••••••••••••••••'}
              </code>
              <div className="ds-copy-actions">
                <button
                  type="button"
                  className="ds-copy-btn"
                  onClick={() => this.setState({ showToken: !showToken })}
                >
                  {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className="ds-copy-btn"
                  onClick={() =>
                    this.props.onCopy('rbd_live_9f82c1a4e07b42d9a1c3')
                  }
                >
                  <Copy size={14} />
                  复制
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="ds-widget-card">
          <div className="ds-widget-head">
            <strong>可清除筛选胶囊（Filter Chips）</strong>
            <Badge>列表筛选</Badge>
          </div>
          <p className="ds-widget-desc">
            激活多条件筛选时在工具栏下方集中展示，支持单项移除或一键清空。
          </p>
          <div className="ds-chips-row">
            {chips.map((chip) => (
              <span className="ds-filter-chip" key={chip.id}>
                {chip.label}
                <button
                  type="button"
                  aria-label={`移除 ${chip.label}`}
                  onClick={() =>
                    this.setState({
                      chips: chips.filter((item) => item.id !== chip.id)
                    })
                  }
                >
                  <X size={13} />
                </button>
              </span>
            ))}
            {chips.length > 0 ? (
              <button
                type="button"
                className="ds-chip-reset"
                onClick={() => this.setState({ chips: [] })}
              >
                清除全部
              </button>
            ) : (
              <button
                type="button"
                className="ds-chip-reset"
                onClick={() =>
                  this.setState({
                    chips: [
                      { id: 'status', label: '状态: 运行中' },
                      { id: 'ns', label: '命名空间: prod-core' },
                      { id: 'type', label: '类型: Deployment' }
                    ]
                  })
                }
              >
                恢复示例筛选
              </button>
            )}
          </div>
        </div>

        <div className="ds-widget-card">
          <div className="ds-widget-head">
            <strong>资源配额预设与用量条（Quota & Usage）</strong>
            <Badge>等宽指标</Badge>
          </div>
          <div className="ds-quota-group">
            <div className="ds-quota-row">
              <span>CPU 配额</span>
              <div className="ds-quota-presets">
                {[250, 500, 1000, 2000].map((v) => (
                  <button
                    type="button"
                    key={v}
                    className={cpuPreset === v ? 'active' : ''}
                    onClick={() => this.setState({ cpuPreset: v })}
                  >
                    <span className="mono">
                      {v >= 1000 ? `${v / 1000}C` : `${v}m`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="ds-usage-bar">
              <div>
                <span>当前分配占比</span>
                <strong className="mono">
                  {cpuPreset >= 1000
                    ? `${(cpuPreset / 1000).toFixed(2)} cores`
                    : `${cpuPreset} m`}{' '}
                  / 2.00 cores
                </strong>
              </div>
              <div className="ds-usage-track">
                <span style={{ width: `${cpuPercent}%` }} />
              </div>
            </div>
            <div className="ds-quota-row">
              <span>内存配额</span>
              <div className="ds-quota-presets">
                {[512, 1024, 2048, 4096].map((v) => (
                  <button
                    type="button"
                    key={v}
                    className={memPreset === v ? 'active' : ''}
                    onClick={() => this.setState({ memPreset: v })}
                  >
                    <span className="mono">
                      {v >= 1024 ? `${v / 1024}G` : `${v}M`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="ds-usage-bar">
              <div>
                <span>当前内存配额</span>
                <strong className="mono">
                  {memPreset >= 1024
                    ? `${(memPreset / 1024).toFixed(2)} GB`
                    : `${memPreset} MB`}{' '}
                  / 4.00 GB
                </strong>
              </div>
              <div className="ds-usage-track is-success">
                <span style={{ width: `${memPercent}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

export class StandardPatternsSpec extends PureComponent {
  state = { activeId: 'PageHeader' };

  render() {
    const active =
      STANDARD_PATTERNS.find((item) => item.id === this.state.activeId) ||
      STANDARD_PATTERNS[0];

    return (
      <div className="ds-patterns-shell">
        <div className="ds-pattern-list" role="tablist" aria-label="8 大标准模式组件">
          {STANDARD_PATTERNS.map((item, idx) => (
            <button
              type="button"
              role="tab"
              aria-selected={active.id === item.id}
              key={item.id}
              className={`ds-pattern-nav ${active.id === item.id ? 'active' : ''}`}
              onClick={() => this.setState({ activeId: item.id })}
            >
              <span className="ds-pattern-idx mono">
                0{idx + 1}
              </span>
              <span>
                <strong>{item.id}</strong>
                <small>{item.name.split(' · ')[1]}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="ds-pattern-detail">
          <div className="ds-pattern-detail-head">
            <div>
              <h3>{active.name}</h3>
              <p>{active.purpose}</p>
            </div>
            <button
              type="button"
              className="ds-token-chip mono"
              onClick={() =>
                this.props.onCopy(
                  `import { ${active.id} } from '@/components/DesignSystem';`
                )
              }
            >
              复制引入路径
              <Copy size={12} />
            </button>
          </div>
          <div className="ds-pattern-metric-strip mono">{active.metrics}</div>
          <div className="ds-pattern-live-box">
            {active.id === 'PageHeader' && (
              <div className="ds-mini-page-header">
                <div>
                  <div className="ds-mini-eyebrow mono">TEAM / DEFAULT</div>
                  <h4>Kubernetes 原生资源</h4>
                  <p>统一管理当前集群下的 Helm 应用、工作负载、网络与存储资源。</p>
                </div>
                <div className="ds-mini-actions">
                  <Button size="sm">导入 YAML</Button>
                  <Button size="sm" variant="primary">
                    新建资源
                  </Button>
                </div>
              </div>
            )}
            {active.id === 'FilterToolbar' && (
              <div className="ds-mini-toolbar">
                <span className="ds-mini-input">搜索名称、镜像或命名空间…</span>
                <span className="ds-mini-select">状态：全部</span>
                <span className="ds-mini-seg">网格 | 列表</span>
              </div>
            )}
            {active.id === 'ResourceSurface' && (
              <div className="ds-mini-table">
                <div className="ds-mini-th mono">
                  <span>资源名称</span>
                  <span>状态</span>
                  <span>CPU / 内存</span>
                  <span>更新时间</span>
                </div>
                <div className="ds-mini-tr">
                  <strong>order-api</strong>
                  <StatusDot status="RUNNING" />
                  <span className="mono">500 m · 1.00 GB</span>
                  <span className="mono">3 分钟前</span>
                </div>
                <div className="ds-mini-tr is-selected">
                  <strong>billing-worker</strong>
                  <StatusDot status="STARTING" />
                  <span className="mono">250 m · 512 MB</span>
                  <span className="mono">刚刚</span>
                </div>
              </div>
            )}
            {active.id === 'DetailWorkspace' && (
              <div className="ds-mini-drawer">
                <div className="ds-mini-drawer-top">
                  <strong>order-api</strong>
                  <StatusDot status="RUNNING" />
                  <span className="mono">×</span>
                </div>
                <div className="ds-mini-drawer-body">
                  独立滚动区 · 概览 / 日志 / 环境变量 / 伸缩配置
                </div>
                <div className="ds-mini-drawer-foot">
                  <Button size="sm">取消</Button>
                  <Button size="sm" variant="primary">
                    保存更改
                  </Button>
                </div>
              </div>
            )}
            {active.id === 'FormSection' && (
              <div className="ds-mini-form">
                <div className="ds-mini-field">
                  <label>组件名称 *</label>
                  <div className="ds-mini-input">order-api</div>
                </div>
                <div className="ds-mini-field-row">
                  <div className="ds-mini-field">
                    <label>容器端口</label>
                    <div className="ds-mini-input mono">8080</div>
                  </div>
                  <div className="ds-mini-field">
                    <label>协议</label>
                    <div className="ds-mini-input mono">HTTP</div>
                  </div>
                </div>
              </div>
            )}
            {active.id === 'StateBlock' && (
              <div className="ds-mini-states">
                <Badge>加载骨架屏</Badge>
                <Badge>首次空数据</Badge>
                <Badge>缺少前置源</Badge>
                <Badge>筛选无结果</Badge>
                <Badge>权限不足</Badge>
                <Badge>请求失败重试</Badge>
              </div>
            )}
            {active.id === 'StatusMetric' && (
              <div className="ds-mini-status-row">
                <StatusDot status="RUNNING" />
                <StatusDot status="STARTING" />
                <StatusDot status="ABNORMAL" />
                <StatusDot status="CLOSED" />
                <span className="ds-mini-metric mono">
                  1.50 <small>cores</small> · 2.00 <small>GB</small> · :8080
                </span>
              </div>
            )}
            {active.id === 'InlineConfirm' && (
              <div className="ds-mini-confirm">
                <div>
                  <strong>确认删除 order-api？</strong>
                  <span>删除后将立即停止 2 个运行实例且无法恢复。</span>
                </div>
                <div className="ds-mini-actions">
                  <Button size="sm">取消</Button>
                  <Button size="sm" variant="danger">
                    确认删除
                  </Button>
                </div>
              </div>
            )}
          </div>
          <ul className="ds-rule-bullets">
            {active.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }
}

export class PageArchetypesSpec extends PureComponent {
  state = { activeId: 'resource-list' };

  render() {
    const active =
      ARCHETYPES.find((item) => item.id === this.state.activeId) ||
      ARCHETYPES[0];

    return (
      <div className="ds-archetype-stack">
        <div className="ds-archetype-tabs" role="tablist" aria-label="六类页面原型">
          {ARCHETYPES.map((item) => (
            <button
              type="button"
              role="tab"
              aria-selected={active.id === item.id}
              key={item.id}
              className={`ds-archetype-tab ${active.id === item.id ? 'active' : ''}`}
              onClick={() => this.setState({ activeId: item.id })}
            >
              <span className="mono">{item.code}</span>
              <strong>{item.name}</strong>
            </button>
          ))}
        </div>

        <div className="ds-archetype-card">
          <div className="ds-archetype-info">
            <div className="ds-archetype-title-row">
              <span className="ds-archetype-badge mono">
                原型 {active.code}
              </span>
              <h3>{active.name}</h3>
            </div>
            <p className="ds-archetype-tagline">{active.tagline}</p>

            <div className="ds-archetype-meta-block">
              <h4>适用 Rainbond 模块（必须套用此原型）</h4>
              <div className="ds-module-pills">
                {active.modules.map((mod) => (
                  <span className="ds-module-pill" key={mod}>
                    {mod}
                  </span>
                ))}
              </div>
            </div>

            <div className="ds-archetype-meta-block">
              <h4>标准件组合清单</h4>
              <ul className="ds-rule-bullets">
                {active.components.map((comp) => (
                  <li key={comp}>{comp}</li>
                ))}
              </ul>
            </div>

            <div className="ds-forbidden-box">
              <AlertTriangle size={16} />
              <div>
                <strong>本原型明确禁止</strong>
                <p>{active.forbidden}</p>
              </div>
            </div>
          </div>

          <div className="ds-archetype-wireframe" aria-label={`${active.name}布局蓝图`}>
            <div className="ds-wf-nav">
              <span className="mono">236px</span>
              <i />
              <i />
              <i />
            </div>
            <div className={`ds-wf-body wf-${active.layout}`}>
              {active.layout === 'list' && (
                <>
                  <div className="ds-wf-block is-header">
                    PageHeader + 唯一主按钮
                  </div>
                  <div className="ds-wf-block is-tabs">
                    L1 下划线 Tabs（40px）
                  </div>
                  <div className="ds-wf-block is-surface">
                    <span>FilterToolbar（搜索 + 筛选）</span>
                    <div className="ds-wf-rows">
                      <i />
                      <i />
                      <i />
                    </div>
                    <span>Pagination Footer</span>
                  </div>
                </>
              )}
              {active.layout === 'workbench' && (
                <div className="ds-wf-split">
                  <div className="ds-wf-canvas-box">
                    满幅拓扑画布 / 对象主区
                    <small>节点居中 · 缩放平移不重建</small>
                  </div>
                  <div className="ds-wf-side-box">
                    <strong>DetailWorkspace</strong>
                    <span>视图切换 · 日志 · 配置</span>
                    <small>420px 独立滚动</small>
                  </div>
                </div>
              )}
              {active.layout === 'studio' && (
                <>
                  <div className="ds-wf-block is-header">
                    PageHeader + Stepper 步骤条
                  </div>
                  <div className="ds-wf-split">
                    <div className="ds-wf-block is-surface">
                      左侧来源选择 + FormSection 表单
                    </div>
                    <div className="ds-wf-side-box">
                      <strong>部署摘要</strong>
                      <span>目标集群 · 配额 · 前置校验</span>
                    </div>
                  </div>
                </>
              )}
              {active.layout === 'timeline' && (
                <>
                  <div className="ds-wf-block is-header">
                    PageHeader + 创建快照
                  </div>
                  <div className="ds-wf-split">
                    <div className="ds-wf-block is-surface">
                      <span>按日分组时间线（今天 / 昨天）</span>
                      <div className="ds-wf-rows">
                        <i />
                        <i />
                        <i />
                      </div>
                    </div>
                    <div className="ds-wf-side-box">
                      <strong>差异与回滚</strong>
                      <span>组件 Diff + 行内确认</span>
                    </div>
                  </div>
                </>
              )}
              {active.layout === 'settings' && (
                <>
                  <div className="ds-wf-block is-header">
                    PageHeader · 团队与平台设置
                  </div>
                  <div className="ds-wf-split is-settings">
                    <div className="ds-wf-side-box">
                      <strong>设置分类</strong>
                      <span>成员 · 配额 · 仓库 · 告警</span>
                    </div>
                    <div className="ds-wf-block is-surface">
                      白色单列 FormSection + 固定底部保存栏
                    </div>
                  </div>
                </>
              )}
              {active.layout === 'market' && (
                <>
                  <div className="ds-wf-block is-header">
                    PageHeader + 检索与分类 FilterChips
                  </div>
                  <div className="ds-wf-grid-cards">
                    <div />
                    <div />
                    <div />
                    <div />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="ds-divider-block">
          <h3 className="ds-subhead">设计红线：正反例对照（Do / Don&apos;t）</h3>
          <div className="ds-dodont-grid">
            {DO_DONT_ITEMS.map((item) => (
              <div className="ds-dodont-card" key={item.title}>
                <h4>{item.title}</h4>
                <div className="ds-do-row">
                  <CheckCircle2 size={16} />
                  <div>
                    <strong>{item.doTitle}</strong>
                    <p>{item.doText}</p>
                  </div>
                </div>
                <div className="ds-dont-row">
                  <XCircle size={16} />
                  <div>
                    <strong>{item.dontTitle}</strong>
                    <p>{item.dontText}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <SpecRule>
          落地规则：以后在主项目新增或重构任意页面，先按上面 6 类原型对号入座，再直接拼装 8 大标准模式组件，严禁在页面 CSS 中硬编码未定义的色值、字号、边距和阴影。
        </SpecRule>
      </div>
    );
  }
}

export class DesktopNativeSpec extends PureComponent {
  state = {
    contextOpen: false,
    openPref: false,
    openBridge: false
  };

  render() {
    const {
      platform,
      density,
      sidebarCollapsed,
      onPlatform,
      onDensity,
      onToggleSidebar,
      onOpenShortcuts,
      onNotice,
      onCopy
    } = this.props;
    const { contextOpen, openPref, openBridge } = this.state;

    const hostCards = [
      {
        id: 'mac',
        label: 'macOS 桌面端',
        desc: '左侧 78px 红绿灯安全区 + 悬浮岛',
        kind: 'mac'
      },
      {
        id: 'windows',
        label: 'Windows 桌面端',
        desc: '右上 138px 窗口控制 + 悬浮岛',
        kind: 'windows'
      },
      {
        id: 'web',
        label: 'Web 浏览器',
        desc: '自动隐藏原生标题栏，零多余占位',
        kind: 'web'
      }
    ];

    const shortcuts = [
      ['⌘ K / Ctrl+K', '打开命令面板（快速搜索与页面跳转）'],
      ['⌘ \\ / Ctrl+\\', '一键折叠 / 展开左侧悬浮主导航'],
      ['⌘ [  /  ⌘ ]', '桌面端页面历史后退 / 前进'],
      ['⌘ / / Ctrl+/', '打开全局快捷键速查面板'],
      ['Esc', '逐层关闭浮层、工具面板或对象工作区']
    ];

    return (
      <div className="ds-desktop-spec-wrap">
        {/* OpenShip 风格视觉缩略图选择卡：宿主模式 + 显示密度 */}
        <div className="ds-visual-picker-head">
          <div>
            <h3 className="ds-subhead">窗口宿主与外观模式（实时切换体验）</h3>
            <p className="ds-subdesc">
              采用视觉缩略图选择卡，点击下方卡片可实时切换当前外层窗口形态（顶部标题区、安全区与底部状态栏同步生效）。
            </p>
          </div>
          <div className="ds-density-inline">
            <Tabs
              segmented
              label="显示密度"
              value={density}
              onChange={onDensity}
              items={[
                { value: 'comfortable', label: '舒适密度' },
                { value: 'compact', label: '紧凑密度' }
              ]}
            />
          </div>
        </div>

        <div className="ds-thumb-grid" role="radiogroup" aria-label="窗口宿主选择">
          {hostCards.map((card) => {
            const active = platform === card.id;
            return (
              <button
                type="button"
                role="radio"
                aria-checked={active}
                key={card.id}
                className={`ds-thumb-card ${active ? 'is-active' : ''}`}
                onClick={() => onPlatform(card.id)}
              >
                <div className={`ds-thumb-stage is-${card.kind}`}>
                  <div className="ds-thumb-top">
                    {card.kind === 'mac' && (
                      <span className="ds-thumb-dots">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                    <span className="ds-thumb-bar" />
                    {card.kind === 'windows' && (
                      <span className="ds-thumb-win">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                  </div>
                  <div className="ds-thumb-body">
                    <span className="ds-thumb-nav" />
                    <span className="ds-thumb-main">
                      <i />
                      <i />
                    </span>
                    <span className="ds-thumb-rail" />
                  </div>
                </div>
                <div className="ds-thumb-foot">
                  <div>
                    <strong>{card.label}</strong>
                    <span>{card.desc}</span>
                  </div>
                  {active && (
                    <span className="ds-thumb-check">
                      <Check size={15} />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* 桌面端三区悬浮岛解剖图 */}
        <div className="ds-desktop-anatomy">
          <div className="ds-da-bar">
            <span className="ds-da-zone mono">
              macOS 78px 安全区 / 折叠 &amp; 前进后退 (no-drag)
            </span>
            <span className="ds-da-drag mono">
              -webkit-app-region: drag（无边框拖拽区 · 38px）
            </span>
            <span className="ds-da-zone mono">Windows 138px 控件区</span>
          </div>
          <div className="ds-da-body">
            <div className="ds-da-col">
              <strong>悬浮左栏岛 · 236px</strong>
              <span>16px 圆角白卡 · 独立滚动</span>
              <span>支持 ⌘\ 一键收起释放空间</span>
            </div>
            <div className="ds-da-col">
              <strong>浅灰画布模块流 · 1fr</strong>
              <span>#F5F6F8 承托 16px 圆角纯白块</span>
              <span>100dvh 锁定 · 6px 极细滚动条</span>
            </div>
            <div className="ds-da-col">
              <strong>悬浮右栏 / 详情岛</strong>
              <span>默认承载悬浮分类导航（224px）</span>
              <span>选中对象切换为可拖拽工作区（360–680px）</span>
            </div>
          </div>
          <div className="ds-da-status mono">
            <span>底部桌面状态栏 · 28px · 集群状态 / 宿主与密度切换</span>
            <span>⌘K 命令 · ⌘\ 侧栏 · ⌘/ 快捷键</span>
          </div>
        </div>

        {/* OpenShip 风格可折叠设置块示例 */}
        <div className="ds-accordion-stack">
          <div className="ds-accordion-card">
            <button
              type="button"
              className="ds-accordion-trigger"
              aria-expanded={openPref}
              onClick={() => this.setState({ openPref: !openPref })}
            >
              <span className="ds-island-icon">
                <Sliders size={17} />
              </span>
              <div>
                <strong>可折叠配置块标准（OpenShip 风格）</strong>
                <span>低频设置默认折叠，点击平滑展开内容区，保持页面呼吸感。</span>
              </div>
              <ChevronDown
                size={18}
                className={`ds-acc-chevron ${openPref ? 'is-open' : ''}`}
              />
            </button>
            {openPref && (
              <div className="ds-accordion-body">
                <div className="ds-acc-row">
                  <div>
                    <strong>侧栏折叠状态</strong>
                    <p>桌面端窄窗或大拓扑画布下，可一键收起左侧导航岛。</p>
                  </div>
                  <Button size="sm" icon={PanelLeft} onClick={onToggleSidebar}>
                    {sidebarCollapsed ? '展开左侧栏' : '收起左侧栏'}
                  </Button>
                </div>
                <div className="ds-acc-row">
                  <div>
                    <strong>快捷键速查面板</strong>
                    <p>随时按 ⌘/ 呼出全局键盘快捷键清单，支持 Esc 关闭。</p>
                  </div>
                  <Button size="sm" icon={Keyboard} onClick={onOpenShortcuts}>
                    打开快捷键速查
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="ds-accordion-card">
            <button
              type="button"
              className="ds-accordion-trigger"
              aria-expanded={openBridge}
              onClick={() => this.setState({ openBridge: !openBridge })}
            >
              <span className="ds-island-icon">
                <Globe size={17} />
              </span>
              <div>
                <strong>桌面宿主桥接与选择纪律（Electron / Tauri）</strong>
                <span>外链唤起系统默认浏览器、文本选择隔离与原生细滚动条契约。</span>
              </div>
              <ChevronDown
                size={18}
                className={`ds-acc-chevron ${openBridge ? 'is-open' : ''}`}
              />
            </button>
            {openBridge && (
              <div className="ds-accordion-body">
                <ul className="ds-rule-bullets">
                  <li>
                    <strong>文本选择隔离</strong>：顶栏、侧栏、按钮、Tabs、表头强制{' '}
                    <code className="mono">user-select: none</code>；日志、YAML、域名、镜像名与输入框强制{' '}
                    <code className="mono">user-select: text</code>。
                  </li>
                  <li>
                    <strong>外链唤起默认浏览器</strong>：应用访问域名与文档链接在桌面端通过宿主{' '}
                    <code className="mono">shell.openExternal</code> 打开，绝不劫持客户端主窗口。
                  </li>
                  <li>
                    <strong>6px 原生细滚动条</strong>：全站统一半透明极细圆角滚动条，消除 Windows 默认粗灰滚动条对现代感的破坏。
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* 右键菜单演练 + 快捷键标准表 */}
        <div className="ds-desktop-grid">
          <div className="ds-desktop-card">
            <h3>桌面端自定义右键菜单 &amp; 外链行为</h3>
            <p>
              列表行、应用卡片与拓扑节点统一支持桌面右键菜单（带等宽快捷键提示），外链访问明确标注唤起系统浏览器。
            </p>
            <div
              className="ds-native-demo-box"
              onContextMenu={(event) => {
                event.preventDefault();
                this.setState({ contextOpen: true });
              }}
            >
              <div className="ds-native-row">
                <div>
                  <strong>commerce-core · 生产应用</strong>
                  <span className="ds-type-usage" style={{ display: 'block', marginTop: 2 }}>
                    在此区域点击鼠标右键，或点击右侧按钮体验桌面右键菜单
                  </span>
                </div>
                <Button
                  size="sm"
                  icon={MousePointerClick}
                  onClick={() => this.setState({ contextOpen: !contextOpen })}
                >
                  {contextOpen ? '收起菜单' : '触发右键菜单'}
                </Button>
              </div>
              {contextOpen && (
                <div className="ds-native-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      this.setState({ contextOpen: false });
                      onNotice('已通过系统默认浏览器唤起：https://commerce.rainbond.io');
                    }}
                  >
                    <span>在系统默认浏览器打开 ↗</span>
                    <kbd className="mono">⌘ O</kbd>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      this.setState({ contextOpen: false });
                      onCopy('https://commerce.rainbond.io');
                    }}
                  >
                    <span>复制访问地址</span>
                    <kbd className="mono">⌘ C</kbd>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      this.setState({ contextOpen: false });
                      onNotice('已在右侧工作区打开实时运行日志。');
                    }}
                  >
                    <span>在右侧查看运行日志</span>
                    <kbd className="mono">⌘ L</kbd>
                  </button>
                  <hr />
                  <button
                    type="button"
                    role="menuitem"
                    className="is-danger"
                    onClick={() => {
                      this.setState({ contextOpen: false });
                      onNotice('危险操作将在当前行或右侧面板内二次确认，不弹居中确认框。');
                    }}
                  >
                    <span>停止并下线应用…</span>
                    <kbd className="mono">⌫</kbd>
                  </button>
                </div>
              )}
              <div className="ds-native-row">
                <Button
                  size="sm"
                  icon={ArrowUpRight}
                  onClick={() =>
                    onNotice('桌面端外链契约：调用系统默认浏览器打开外部访问地址。')
                  }
                >
                  系统浏览器打开外部访问
                </Button>
              </div>
            </div>
          </div>

          <div className="ds-desktop-card">
            <h3>全局桌面快捷键标准（Keyboard-First）</h3>
            <p>
              桌面端不依赖浏览器前进后退栏，通过统一键盘快捷键和右侧拖拽分栏提供高效开发体验。
            </p>
            <div className="ds-shortcut-table">
              {shortcuts.map(([key, label]) => (
                <div key={key}>
                  <span>{label}</span>
                  <kbd className="mono">{key}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }
}
