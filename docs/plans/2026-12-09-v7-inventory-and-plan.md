# V7 项目现状与系统重构计划（待确认）

基线：goodrain/codex/v7-console @ 33a8f6ea5；工作分支 feat/v7-content-refresh。旧 rainbond-modern-ui 工作区不纳入本计划。

## 现状
- React 16.8 / UMI 3.5，默认 hash 路由，DVA effects 与 services/request.js 请求链，Antd 3.19；Class/装饰器为项目规范，部分存量组件已有 hooks。
- Less + config/theme.js + styles/design-tokens.less + styles/modern-antd3-skin.less；已有 CSS 变量和全站皮肤，不引入第二套全局 reset，也不升级 Antd。Tailwind/Radix 只有在确有收益且 React16 兼容验证后才按局部模块评估。
- TeamLayout / GlobalHeader / GlobalRouter 构成现有导航，保留左侧主导航与应用二级导航；SlidePanel 是现有右侧组件详情/网关容器，当前固定 68% 宽、绝对定位、600ms 位移动效，需响应式与独立滚动。
- 未发现真实 Electron/Tauri 运行时、平台检测、窗口控制或 app-region 适配；electron_mirror 只是用户应用构建配置，不是控制台桌面环境检测。

## 页面与真实业务边界
| 模块 | 来源 | 数据与能力 |
|---|---|---|
| 工作台首页 | TeamDashboard/Workbench | 团队/集群上下文、最近应用、真实 getTeamAppList |
| 应用管理 | TeamDashboard/TeamBasicInfo | group_id/group_name/status/services_num/used_mem/used_cpu/accesses/update_time；Grid/List、搜索、排序、分页、访问、启停、删除 |
| 创建应用/组件 | CreateComponentModal + Create/* | 源码、镜像、市场、软件包、YAML、Helm、Compose、第三方、数据库、VM、LLM 等原能力，保留表单校验和提交导航 |
| 应用/组件详情 | Group/Overview + SlidePanel + Component/* | 拓扑、service_alias/service_cname、运行状态、日志、监控、伸缩、配置、依赖、高级功能；保留轮询、订阅清理、批量操作和权限 |
| K8S 原生资源 | ResourceCenter + models/teamResources | 原资源对象、metadata/spec/status；资源 CRUD、YAML、Helm install/upgrade/rollback/history、日志与终端 |
| 应用市场 | Explore/index、Detail、AppCard | appKeyID、name/app_name、logo、models/versions；版本选择、目标团队/应用、安装 |
| 团队与平台 | Team + EnterpriseTeams + EnterpriseSetting | team_alias/team_name、region_list、配额、运行应用数；成员、角色、仓库凭据、团队退出/删除与权限 |
| AI/监控等插件 | RbdPlugins + RBDPluginsCom + importPlugins | 动态 SystemJS 加载；宿主只负责容器与主题契约，外部插件内部不可在本仓库宣称完成重构 |
| 回收站 | 当前 router 未发现独立页面 | services/app.js 仍有 is_force 语义；要核对当前部署/插件归属，不擅自补造页面或删除能力 |

现有 teamMenu.js 启用了 ENABLE_DEMO_TEAM_PLUGINS，RbdPlugins 中存在 demo-vm/demo-database。必须区分已安装真实插件和演示入口，不能把演示当成可用生产能力。

## Modal 分类与目标
完整静态候选列表见 2026-12-09-v7-modal-inventory.md。先处理高频主链，不全局替换 Modal 标签。
- 新建应用/组件、市场安装、Helm安装/升级：路由化页内工作台，阶段为选来源/配置/预览/提交；提交结果仍服从原接口，不伪造进度。
- 组件详情、日志、K8S资源/Release详情：已有右侧详情面板内切换，不嵌套新抽屉。
- 环境变量、端口、探针、构建参数、配额：详情右侧的内联编辑区，保存/放弃与未保存关闭提示，原重启提示保留。
- YAML编辑、Helm values/预览/回滚：右侧配置工作台或全宽页内编辑器，保留diff、版本、源类型与校验。
- 镜像仓库/OAuth/团队成员与角色：页内列表+侧边编辑，不丢失密钥处理与授权流程。
- 启停/删除/卸载/回滚/退出团队：当前行或面板内二次确认区；保留影响范围、资源明细、权限和二次确认。
- Shell/日志/终端：右侧面板或页面内可扩展区域，保留会话连接/断开与流清理。
- 外部登录、浏览器文件选择、原生授权、插件内部弹窗：按实际边界处理，不能用宿主 CSS 强行隐藏。

## 分阶段实施与验收
1. 全局与桌面适配：完善既有 Token（白/极浅白、细边框、技术数值等宽）；主内容/右侧详情独立滚动，减少动效，响应式；保留导航壳。桌面桥接与安全区只在真实宿主信息明确后实现，不伪造控制按钮。
2. 导航与列表：应用、K8S、市场、团队列表统一 toolbar、分页、空/错/加载状态和密度；复用原排序分页参数。仅对现有可执行动作提供批量入口，不新增猜测 API。
3. 创建与右侧详情：页面化创建，保留团队/应用上下文、返回行为、各来源表单；完善 SlidePanel 宽度、URL状态、局部Tabs、焦点恢复；危险操作在所属上下文内确认。
4. 表单与关联页面：变量、端口、配额、YAML、Helm、版本、网关、团队权限逐模块迁移，保持字段/校验/提交行为。插件宿主与插件内页分开验收。

每模块先审需求符合度，再审代码质量；执行相关原测试与 Webpack 开发编译，浏览器验证后记录证据。生产构建未通过前不提交。禁止读取、输出或保存真实密钥至规划文件。

验证矩阵：浏览器1440/1024/768/390宽度；无全局横向滚动，Tabs允许局部水平滑动；右侧面板可独立滚动，窄屏可关闭/返回；键盘焦点、Enter/Esc、未保存保存/放弃；空/加载/失败/无权限/少量/多页数据；不重复提交、不丢失参数、现有状态流转与创建成功导航不回归。桌面原生窗口控制需要真实Electron/Tauri运行环境单独验收。

## 本轮状态
按用户最新要求，本轮只做盘点和方案。此前新分支的页面化创建尝试保留在工作树，未作为已验收实现，尚有一项原请求链测试待核对。后续产品修改以本计划确认后的分模块实施为准。本地开发使用Node堆1GiB、进程树RSS1.5GiB硬上限和串行编译；旧分支服务已停止。
