import React, { PureComponent } from 'react';
import {
  ArrowUpRight,
  Bell,
  Blocks,
  Copy,
  FileCode2,
  FormInput,
  Keyboard,
  Layers,
  LayoutGrid,
  LayoutPanelLeft,
  ListTree,
  Monitor,
  MousePointerClick,
  Palette,
  PanelRight,
  Ruler,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  TerminalSquare,
  Type
} from 'lucide-react';
import { Badge, Button, StatusDot, Tabs } from '../components/ui';
import { InlineAlert, SpecSection } from '../components/catalog';
import CatalogNavigation from './CatalogNavigation';
import {
  SurfacePatterns,
  ListPatterns,
  EmptyPatterns,
  ContextPatterns
} from './CatalogPatterns';
import {
  TypographyScaleSpec,
  SpacingScaleBlock,
  RadiusDisciplineBlock,
  ElevationDisciplineBlock,
  CloudNativeMicroWidgets,
  StandardPatternsSpec,
  PageArchetypesSpec,
  DoDontBlock,
  DesktopHostPicker,
  DesktopAnatomyBlock,
  DesktopShortcutsBlock,
  DesktopContextBlock
} from './CatalogSystemSpec';
import '../styles/catalog-patterns.css';
import '../styles/catalog-system.css';
import {
  ControlExamples,
  FeedbackExamples,
  FormExamples,
  OverlayExamples
} from './CatalogExamples';

const CATEGORIES = [
  {
    id: 'desktop',
    label: '外观与桌面端',
    icon: Monitor,
    title: '外观与桌面端',
    desc: '选择宿主窗口模式、显示密度与桌面原生交互契约，更改会立即生效。'
  },
  {
    id: 'colors',
    label: '色彩与表面',
    icon: Palette,
    title: '色彩与表面',
    desc: '冷灰画布承托悬浮纯白模块块，90% 中性色配合唯一石墨黑主操作。'
  },
  {
    id: 'typography',
    label: '字体与间距',
    icon: Type,
    title: '字体、间距与圆角',
    desc: '正文 14.5px、全站最低 12px，严格按 4px 间距网格与外大内小圆角映射。'
  },
  {
    id: 'navigation',
    label: '分层导航',
    icon: ListTree,
    title: '导航与多层级 Tabs',
    desc: '明确一级下划线、二级灰底分段器与三级轻量切换的职责边界。'
  },
  {
    id: 'controls',
    label: '基础控件',
    icon: SlidersHorizontal,
    title: '基础控件与云原生微件',
    desc: '统一按钮、输入框、开关、步骤条、配额预设与一键复制字段。'
  },
  {
    id: 'data',
    label: '表单与列表',
    icon: Layers,
    title: '表单编辑与三类内容列表',
    desc: '按内容语义区分资源表格、活动时间线与配置条目，统一保存与未保存拦截。'
  },
  {
    id: 'patterns',
    label: '8 大标准件',
    icon: Blocks,
    title: '高频重复模块标准件',
    desc: '把跨页面重复出现的 8 个复合模块固化为唯一标准组件，消除手写散装样式。'
  },
  {
    id: 'archetypes',
    label: '6 类页面原型',
    icon: LayoutGrid,
    title: '页面原型与设计红线',
    desc: '所有 Rainbond 业务页面先按 6 类原型对号入座，确保全站风格完全统一。'
  },
  {
    id: 'workspace',
    label: '反馈与工作区',
    icon: PanelRight,
    title: '反馈状态与右侧工作区',
    desc: '统一六类状态反馈、行内确认、可拖拽右侧工作区与云原生技术内容。'
  }
];

export default class Components extends PureComponent {
  state = {
    category: 'desktop',
    panelSize: 'wide',
    codeTab: 'yaml'
  };

  inspect = (data) => this.props.onExamplePanel(data);

  selectCategory = (id) => {
    this.setState({ category: id });
    document.querySelector('.main-workspace')?.scrollTo({ top: 0 });
  };

  render() {
    const { category, panelSize, codeTab } = this.state;
    const current =
      CATEGORIES.find((item) => item.id === category) || CATEGORIES[0];

    const swatches = [
      { label: '冷灰画布', variable: '--canvas-bg', value: '#F5F6F8' },
      { label: '悬浮白面', variable: '--canvas', value: '#FFFFFF' },
      { label: '极轻分隔线', variable: '--line', value: '#EEF0F3' },
      { label: '主操作 / 墨色', variable: '--ink', value: '#0F172A' },
      { label: 'Rainbond 蓝', variable: '--accent', value: '#155AEF' },
      { label: '运行正常', variable: '--success', value: '#15803D' }
    ];

    return (
      <div className="page components-page catalog-page ds-rail-layout">
        <div className="ds-rail-main">
          <header className="ds-page-head">
            <div>
              <h1>{current.title}</h1>
              <p>{current.desc}</p>
            </div>
            <Badge>Design System 1.0</Badge>
          </header>

          {/* 窄屏顶部快速切换 */}
          <nav className="ds-mobile-rail" aria-label="规范分类导航">
            {CATEGORIES.map((item) => (
              <button
                type="button"
                key={item.id}
                className={category === item.id ? 'active' : ''}
                onClick={() => this.selectCategory(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* ── 01 外观与桌面端（OpenShip 节奏：2张展开主卡 + 2张清爽折叠卡） ── */}
          {category === 'desktop' && (
            <>
              <SpecSection
                icon={Monitor}
                title="窗口宿主与外观"
                note="选择桌面端或浏览器宿主模式，顶栏安全区与状态栏会立即同步生效。"
                action={
                  <Tabs
                    segmented
                    label="显示密度"
                    value={this.props.density}
                    onChange={this.props.onDensity}
                    items={[
                      { value: 'comfortable', label: '舒适' },
                      { value: 'compact', label: '紧凑' }
                    ]}
                  />
                }
              >
                <DesktopHostPicker
                  platform={this.props.platform}
                  onPlatform={this.props.onPlatform}
                />
              </SpecSection>

              <SpecSection
                icon={LayoutPanelLeft}
                title="悬浮岛三区架构"
                note="锁定 100dvh 视口与 6px 极细滚动条，左侧导航、主模块流与右侧工作区各自独立滚动。"
              >
                <DesktopAnatomyBlock />
              </SpecSection>

              <SpecSection
                icon={Keyboard}
                title="桌面端快捷键与窗口操作"
                note="无浏览器地址栏环境下的键盘导航、侧栏折叠（⌘\）与历史前进后退。"
                collapsible
                defaultOpen={false}
              >
                <DesktopShortcutsBlock />
              </SpecSection>

              <SpecSection
                icon={MousePointerClick}
                title="右键菜单、文本选择与系统外链"
                note="列表与卡片支持自定义右键菜单，外链唤起系统默认浏览器，不劫持客户端窗口。"
                collapsible
                defaultOpen={false}
              >
                <DesktopContextBlock
                  onNotice={this.props.onNotice}
                  onCopy={this.props.onCopy}
                />
              </SpecSection>
            </>
          )}

          {/* ── 02 色彩与表面 ── */}
          {category === 'colors' && (
            <>
              <SpecSection
                icon={Palette}
                title="核心色板与 Token"
                note="点击任意色块复制色值；全站 90% 保持中性色，仅在主操作与聚焦态使用强调色。"
              >
                <div className="swatch-grid">
                  {swatches.map((item) => (
                    <button
                      type="button"
                      className="swatch"
                      key={item.label}
                      onClick={() => this.props.onCopy(item.value)}
                      aria-label={`复制${item.label} ${item.value}`}
                    >
                      <span
                        className="swatch-color"
                        style={{ background: `var(${item.variable})` }}
                      />
                      <span>
                        <strong>{item.label}</strong>
                        <code>{item.value}</code>
                      </span>
                      <Copy size={13} />
                    </button>
                  ))}
                </div>
              </SpecSection>

              <SpecSection
                icon={Layers}
                title="三层表面层级"
                note="冷灰画布托起纯白业务表面，内部依靠留白与极淡分隔线建立层次。"
              >
                <SurfacePatterns />
              </SpecSection>

              <SpecSection
                icon={Sparkles}
                title="状态语义与使用边界"
                note="状态色只表达运行语义，必须由圆点与文字共同呈现。"
                collapsible
                defaultOpen={false}
              >
                <div className="status-examples" style={{ marginTop: 0 }}>
                  {['RUNNING', 'STARTING', 'ABNORMAL', 'CLOSED'].map((status) => (
                    <StatusDot status={status} key={status} />
                  ))}
                  <Badge>状态点 + 文字</Badge>
                  <Badge>禁止粗硬彩色顶条</Badge>
                </div>
              </SpecSection>
            </>
          )}

          {/* ── 03 字体、间距与圆角 ── */}
          {category === 'typography' && (
            <>
              <SpecSection
                icon={Type}
                title="字阶与等宽排印"
                note="拉开标题、正文与辅助文字的字重和明度反差；全站严禁小于 12px 的细弱小字。"
              >
                <TypographyScaleSpec onCopy={this.props.onCopy} />
              </SpecSection>

              <SpecSection
                icon={Ruler}
                title="4px 间距网格与页面边距"
                note="所有页面边距、卡片间距与控件间距必须命中以下 8 档标尺，点击可复制变量。"
              >
                <SpacingScaleBlock onCopy={this.props.onCopy} />
              </SpecSection>

              <SpecSection
                icon={LayoutGrid}
                title="圆角映射纪律"
                note="外层容器圆角严格大于内部控件圆角（外大内小），点击复制对应 Token。"
                collapsible
                defaultOpen={false}
              >
                <RadiusDisciplineBlock onCopy={this.props.onCopy} />
              </SpecSection>

              <SpecSection
                icon={Layers}
                title="边框与阴影层级"
                note="常规业务块零重阴影，仅浮层菜单与弹泡允许弥散阴影。"
                collapsible
                defaultOpen={false}
              >
                <ElevationDisciplineBlock />
              </SpecSection>
            </>
          )}

          {/* ── 04 分层导航 ── */}
          {category === 'navigation' && (
            <SpecSection
              icon={ListTree}
              title="多层级 Tabs 与键盘导航"
              note="一级下划线用于页面分区，二级灰底分段器用于局部视图，三级轻量切换用于细分过滤。"
            >
              <CatalogNavigation />
            </SpecSection>
          )}

          {/* ── 05 基础控件与微件 ── */}
          {category === 'controls' && (
            <>
              <SpecSection
                icon={SlidersHorizontal}
                title="按钮、输入与选择控件"
                note="统一 36px 常规高度（紧凑态 32px），清晰覆盖默认、悬停、聚焦、禁用与加载态。"
              >
                <ControlExamples
                  onNotice={this.props.onNotice}
                  onInspect={() => this.inspect()}
                />
              </SpecSection>

              <SpecSection
                icon={Sparkles}
                title="云原生高频微件"
                note="补全 Rainbond 业务高频使用的面包屑、步骤条、一键复制密文、筛选胶囊与配额预设。"
              >
                <CloudNativeMicroWidgets onCopy={this.props.onCopy} />
              </SpecSection>
            </>
          )}

          {/* ── 06 表单与三类列表 ── */}
          {category === 'data' && (
            <>
              <SpecSection
                icon={Layers}
                title="三类标准内容列表"
                note="资源表格便于配额对比，活动时间线按日阅读事件，配置条目围绕当前值与操作展开。"
              >
                <ListPatterns onInspect={this.inspect} />
              </SpecSection>

              <SpecSection
                icon={FormInput}
                title="表单分组、校验与保存边界"
                note="单列分组 + 固定底部保存栏；仅真实修改时激活未保存拦截，报错精准定位字段。"
              >
                <FormExamples />
              </SpecSection>
            </>
          )}

          {/* ── 07 8 大标准件 ── */}
          {category === 'patterns' && (
            <SpecSection
              icon={Blocks}
              title="高频重复模块标准件（8 大 Patterns）"
              note="未来主项目开发直接引入这 8 个标准复合组件，不再在每个业务页重复手写 CSS。"
            >
              <StandardPatternsSpec onCopy={this.props.onCopy} />
            </SpecSection>
          )}

          {/* ── 08 6 类页面原型与设计红线 ── */}
          {category === 'archetypes' && (
            <>
              <SpecSection
                icon={LayoutGrid}
                title="六类页面原型与 Rainbond 模块映射"
                note="点击切换 6 类原型，查看每个业务模块必须使用的标准结构与禁止事项。"
              >
                <PageArchetypesSpec />
              </SpecSection>

              <SpecSection
                icon={ShieldAlert}
                title="设计红线：正反例对照（Do / Don't）"
                note="开发与代码评审时的硬性视觉检查标准。"
                collapsible
                defaultOpen={false}
              >
                <DoDontBlock />
              </SpecSection>
            </>
          )}

          {/* ── 09 反馈与右侧工作区 ── */}
          {category === 'workspace' && (
            <>
              <SpecSection
                icon={Bell}
                title="空状态与六类反馈态"
                note="严格区分加载、首次空数据、缺前置条件、无搜索结果、无权限与请求失败。"
              >
                <EmptyPatterns onNotice={this.props.onNotice} />
              </SpecSection>

              <SpecSection
                icon={PanelRight}
                title="右侧工作区与响应式契约"
                note="选中对象展开可拖拽右侧工作区（360–680px），关闭后精准恢复筛选、滚动与焦点。"
                action={
                  <Button
                    size="sm"
                    icon={ArrowUpRight}
                    onClick={() => this.inspect()}
                  >
                    体验右侧面板
                  </Button>
                }
              >
                <ContextPatterns onNotice={this.props.onNotice} />
                <InlineAlert tone="info" title="右侧拖拽调宽">
                  点击右上角「体验右侧面板」后，拖动右侧白色工作区左边缘可自由调节宽度，双击恢复 420px。
                </InlineAlert>
              </SpecSection>

              <SpecSection
                icon={TerminalSquare}
                title="轻量浮层、行内确认与技术内容"
                note="Tooltip、Popover、行内危险确认，以及 YAML / 日志 / 版本差异展示规范。"
                collapsible
                defaultOpen={false}
              >
                <OverlayExamples
                  onNotice={this.props.onNotice}
                  onCopy={this.props.onCopy}
                  onInspect={() => this.inspect()}
                />
                <div className="ds-divider-block">
                  <Tabs
                    variant="secondary"
                    label="技术内容示例"
                    value={codeTab}
                    onChange={(next) => this.setState({ codeTab: next })}
                    items={[
                      { value: 'yaml', label: 'YAML' },
                      { value: 'logs', label: '日志' },
                      { value: 'diff', label: '版本差异' }
                    ]}
                  />
                  <pre className="catalog-code mono">
                    {codeTab === 'yaml'
                      ? 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: java-demo'
                      : codeTab === 'logs'
                        ? '10:42:02  Listening on :8080\n10:42:08  Health check passed'
                        : '− example/api:1.3.2\n+ example/api:1.4.0'}
                  </pre>
                  <div className="catalog-control-row" style={{ marginTop: 12 }}>
                    <Button
                      size="sm"
                      icon={FileCode2}
                      onClick={() => this.props.onNavigate('versions')}
                    >
                      查看业务页面组合示例
                    </Button>
                    <Button
                      size="sm"
                      icon={Search}
                      onClick={this.props.onSearch}
                    >
                      打开右侧搜索
                    </Button>
                  </div>
                </div>
              </SpecSection>

              <SpecSection
                icon={LayoutPanelLeft}
                title="加载态与状态反馈对照"
                note="骨架屏、空态、错误重试与权限提示的并列检查。"
                collapsible
                defaultOpen={false}
              >
                <FeedbackExamples onNotice={this.props.onNotice} />
              </SpecSection>
            </>
          )}
        </div>

        {/* OpenShip 同款右侧悬浮圆角分类导航卡（点击切换内容，一屏清爽不堆砌） */}
        <aside className="ds-floating-rail" aria-label="规范分类导航">
          <nav className="ds-floating-rail-card">
            {CATEGORIES.map(({ id, label, icon: Icon }) => {
              const active = category === id;
              return (
                <button
                  type="button"
                  key={id}
                  className={`ds-rail-item ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => this.selectCategory(id)}
                >
                  <Icon size={16} strokeWidth={active ? 2 : 1.7} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </aside>
      </div>
    );
  }
}
