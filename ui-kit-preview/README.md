# Rainbond Workbench — UI 组件与页面预览

在现有仓库内独立运行的 React + Vite + Tailwind CSS 展示应用。当前是中文、白色主题的交互原型，使用明确标记的样例数据，不请求生产接口，不执行真实创建、保存、回滚或 AI 调用。

```bash
cd ui-kit-preview
npm ci
npm run dev
# http://127.0.0.1:4174/
npm test
npm run build
```

开发与构建经过 `scripts/run-limited.mjs`：Node 堆上限 384 MiB、进程树采样上限 768 MiB、单 Rayon 线程；不要和宿主全量构建同时运行。

## 页面入口

- `/#/apps`：应用管理，网格／列表、搜索、状态筛选；「预览场景」切换真实空数据、加载与错误呈现。
- `/#/components`：Tokens、按钮、输入、Tabs、状态、技术数字和右侧面板的可交互展示。
- `/#/deploy`：页内来源选择、组件配置、即时校验与部署预览。
- `/#/overview`：可平移、缩放、选择组件的示例拓扑。
- `/#/gateway`：域名／路径列表与右侧配置。
- `/#/versions`：版本记录、差异展示与面板内回滚确认。

没有贯穿顶部的全局上下文栏或应用导航。主导航只有一列文字。列表未选中时不分配右列；选中对象或触发搜索／AI 时才展开。右侧配置与主区独立滚动，未保存时内联确认。Cmd/Ctrl+K 打开右侧搜索，Esc 返回。界面设置可模拟 macOS / Windows 安全区与切换密度；窗口控件只作视觉模拟，不控制操作系统窗口。

## 组件与样式

- `src/styles/tokens.css`：语义化颜色、字号、字体、列宽与圆角。
- `src/styles/workbench.css`：Tailwind 入口（扫描仅限本应用 src）、组件外观及响应式布局。
- `src/components/ui.jsx`：Button、IconButton、AppIcon、StatusDot、TechnicalValue、Tabs、Field、SearchInput、Badge、PanelHeader、InlineConfirm、Dropdown。
- `src/components/Inspector.jsx`：详情视图与编辑操作栏。
- `src/components/Tools.jsx`：搜索／AI 交互演示／宿主适配设置。
- `src/data.js`：显示样例，不是 API 响应或新增后端契约。

宽屏三列；1180px 以下主导航按需唤出；880px 以下详情切入主区。主列表保持挂载，关闭详情恢复滚动、筛选、排序、视图与触发按钮焦点。局部 Tabs 仅横向定位当前项，不滚动整页。支持 reduced-motion。

## 接入原项目时的边界

展示应用使用 React 18，组件采用 class 形式；现有业务仍是 React 16 / UMI / DVA / Antd 3。当前不修改其依赖和接口。后续需要将展示组件提取并经过 React 16 兼容验证，再由现有 DVA/services 提供数据与回调；保留原权限、国际化和表单提交。展示中的来源配置、环境变量和版本差异仅验证交互，不等同于全部生产业务能力。

## 组件标准 0.2

组件页现在包含 9 组可操作标准：颜色与尺度、分层 Tabs、操作与选择控件、分组表单、列表与批量操作、六类反馈状态、提示与菜单、右侧工作区、云原生技术内容。

颜色明确分工：白色 `#FFFFFF` 基底，石墨黑 `#25282E` 主操作，Rainbond 蓝 `#155AEF` 品牌与交互辅助。移除通用紫色强调。

### Tabs 层级

| 层级 | API | 外观 | 用途 |
|---|---|---|---|
| 一级 | `variant="primary"` | 40px，文字与底部指示线 | 当前对象的主要内容导航 |
| 二级 | `variant="secondary"` | 34px，灰底轨道与白色选中项 | 面板／区块的局部视图 |
| 三级 | `variant="tertiary"` | 28px，无轨道，轻量文字胶囊 | 确有必要的最后一级内容切换 |
| 筛选 | `ChoiceGroup` | 独立单选语义 | 状态、环境、日志级别，不伪装成新导航 |

一般最多两层 Tabs。超过两层优先使用筛选／选择器。组件页提供「组件 → 运行日志 → 标准／错误输出」嵌套示例，分支选择保持，一级与二级选中态不会互相覆盖。支持左右方向键、Home / End、跳过禁用项、roving tabindex；窄窗口仅横向定位当前项。传入 `idPrefix` 时，消费方提供对应 tabpanel ID 和 aria-labelledby。

表单示例有真实本地保存基线与脏状态；环境变量检查重复键；错误定位到字段。表格示例可搜索、排序、分页、多选并批量更新／删除本地样例；名称可打开实际右侧预览面板。反馈区域区分加载、空数据、无结果、失败、权限不足与完成。

边界：上传只读取本地文件名；日志、YAML 和差异为只读示例；日期使用浏览器原生控件；不调用生产接口，不冒充已完成实时日志、完整代码编辑器或生产业务集成。

## 组件标准 0.3：先确认规范，业务页保持不动

[完整标准](./COMPONENT-STANDARDS.md)明确了画布／业务表面／控件的关系、导航与筛选职责、三种内容列表、六类空与异常状态，以及右侧四类任务上下文。

新增 `src/pages/CatalogPatterns.jsx` 与只在规范页导入的 `src/styles/catalog-patterns.css`。资源表格、活动时间线和配置条目可以切换；配置条目支持内联编辑；前置条件起步区区分来源、权限与集群问题；右侧职责示例支持取消选中后收起。0.3 的灰白画布和白色表面只在组件展示页应用，未推广到应用列表、拓扑、部署、域名或版本示例页，也未继续修改正式 `src/` 页面。
