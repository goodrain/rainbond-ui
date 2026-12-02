# Agent 独立页面 Demo 设计

## 一、项目背景
当前 rainbond-ui 的 React 16 AgentRootShell 渲染侧边栏；rainbond-agent-ui 是通过 RBDPlugin frontend_service 提供单个 AMD main.js 的管理插件。用户已批准实现 React 18 + Ant Design X 的独立聊天页面 Demo，参考智能体样板间，不接入真实聊天或 SSE。用户要求所有变更在原始本地仓库 rainbond-agent-dev 分支完成，禁止创建工作树。

## 二、整体架构设计
保持 rainbond-agent 的安装身份、元数据和静态代理。插件 main.js 同时提供旧 plugin 导出和新的 agentApp 导出。直接改造现有 rainbond-agent-ui 工程为 React 18，聊天实现位于 src/pages/other，自带 React/ReactDOM/Antd/X，不创建嵌套工程。宿主通过独立路由 /agent/:regionName 的 AgentPage 容器查安装状态、校验权限、SystemJS.import、agentApp.mount。宿主对 rainbond-agent 插件标识走专用逻辑，原管理路由也使用独立 mount，其他插件继续原有 React 16 协议。退出销毁独立根。宿主默认取消旧 AgentRootShell，已有请求入口导航到新页面。

## 三、数据模型设计
不变更数据库。Demo 会话、消息仅存在内存。宿主 context 包括当前用户、企业、团队、区域、语言、主题和初始草稿。bridge.actions 提供返回控制台、打开插件配置；bridge.api 可提供当前登录用户等非敏感只读数据。无模型密钥进入新模块。

## 四、API 设计
复用 GET /console/agent/access 和 GET /console/enterprise/{eid}/regions/{region}/plugins。只加载已安装、启用的 rainbond-agent（支持 ARM64/AMD64 架构后缀）真实 meta.name。静态入口继续为 /console/regions/{region}/static/plugins/{name}。模块契约如下：

```ts
export const agentApp = {
  protocolVersion: 1,
  pages: ['root', 'other'],
  mount(container: HTMLElement, options: { page: 'root' | 'other'; context: object; bridge: object; legacyProps?: object }): {
    update(nextOptions: object): void;
    unmount(): void;
  }
};
```

## 五、核心实现设计
专用加载器使用 SystemJS.resolve 和精确 format: amd metadata，不调用旧 plugin.init。成功模块由 SystemJS 缓存，失败或用户重试时清理对应 registry。加载竞争使用 generation 标记，区域/用户变化时销毁旧实例。插件缺失、停用、旧版本、权限不足、请求失败均提供明确页面和可用操作。Demo 不检查模型 API key，不调用会话、运行或流式接口。

聊天页 React 18 在 Shadow DOM 中挂载；现有管理页使用独立 React 18 根与原有作用域 Less，保留 dispatch/baseInfo 等 legacyProps。CSS-in-JS 与弹层保持在局部容器内，保护宿主 Antd 3。界面具有左侧会话列表、新对话、欢迎标题、渐变建议卡片、底部 Sender、本地完整消息回复、会话切换/删除、返回与配置入口。宿主与插件独立根只交换普通数据和函数。

## 六、实施计划
1. 插件：现有工程升级 React 18，src/pages/other 聊天页、可复现构建、生命周期与双导出、演示交互、发布说明。
2. 宿主：独立安全路由、入口切换、专用加载器、bridge、生命周期、加载与安装状态、双语文案。
3. 构建两个仓库；验证最终 AMD 双导出及 React 隔离；浏览器检查页面布局、操作、加载失败、旧插件与区域切换；核对调用方/被调用方契约；提交各自变更。

## 七、关键参考代码
| 文件 | 用途 |
| --- | --- |
| rainbond-ui/src/utils/importPlugins.js | 现有 SystemJS 与共享依赖 |
| rainbond-ui/src/components/GlobalHeader/index.js | 安装检查与旧入口 |
| rainbond-ui/src/layouts/SecurityLayout.js | 登录初始化 |
| rainbond-agent-ui/src/moudle.js | 旧 plugin 导出 |
| rainbond-agent-ui/build/webpack.prod.config.js | 最终 AMD 包 |
