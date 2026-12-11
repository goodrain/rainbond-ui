import React, { PureComponent } from 'react';
import { Button, Icon, Input, Spin } from 'antd';
import PluginUtils from '@/utils/pulginUtils';
import { formatMessage } from '@/utils/intl';
import { categories } from './navigation';
import { label, sourcesFor } from './sources';
import styles from './index.less';

const extensions = { database: 'rainbond-databases', vm: 'rainbond-vm', llm: 'rainbond-ai-engine' };

const STUDIO_GUIDES = {
  code: {
    title: '从源码仓库构建',
    tips: [
      '自动识别 Java、Node.js、Python、Go、PHP 及 Dockerfile 项目',
      '支持公开与私有 Git 仓库，可指定分支、Tag 或子目录构建',
      '创建后自动进入源码检测，可按需调整端口与构建参数'
    ]
  },
  jwar: {
    title: '上传软件包直接部署',
    tips: [
      '支持 Jar、War、Zip 与 Tar 压缩包，免去手动编写镜像',
      '超过 100MB 的大包建议切换为分片上传，支持断点续传',
      '上传完成后自动识别运行环境并生成对应启动命令'
    ]
  },
  image: {
    title: '容器镜像快速运行',
    tips: [
      '支持公有镜像地址、Docker Run 命令以及本地 .tar 镜像包',
      '私有镜像仓库可勾选认证填写账号密码，或直接绑定团队仓库',
      '支持自动解析镜像暴露端口、环境变量与挂载目录'
    ]
  },
  compose: {
    title: 'Docker Compose 多服务编排',
    tips: [
      '上传包含 docker-compose.yml 的项目压缩包即可一键解析',
      '自动将多个服务转换为独立组件并建立内部通信依赖',
      '若配置文件不在根目录，可指定相对路径精准读取'
    ]
  },
  yaml: {
    title: '导入 Kubernetes YAML',
    tips: [
      '支持一次上传多个 .yaml / .yml 资源清单文件',
      '自动识别 Deployment、StatefulSet、Service、ConfigMap 等资源',
      '导入后统一纳入当前应用拓扑，支持可视化运维与监控'
    ]
  },
  helm: {
    title: '通过 Helm Chart 部署',
    tips: [
      '支持直接粘贴 helm install 命令或上传本地 Chart 压缩包',
      '可关联已对接的 Helm 商店仓库并自定义 Values 配置',
      '部署后的工作负载与服务可在应用视图内统一管理'
    ]
  },
  'third-party': {
    title: '接入外部第三方组件',
    tips: [
      '支持通过静态 IP/域名或同集群 Kubernetes Service 接入',
      '接入后可为外部服务配置统一健康检查、治理网关与依赖关系',
      '无需迁移原有服务即可与平台内组件安全互通'
    ]
  },
  marketInstall: {
    title: '应用市场一键安装',
    tips: [
      '选择目标应用版本，自动预览推荐 CPU 与内存资源规格',
      '支持新建独立应用，或直接作为组件追加到已有应用中',
      '安装完成后自动拉起全部关联组件与默认访问策略'
    ]
  },
  extension: {
    title: '扩展能力与云原生组件',
    tips: [
      '按需选择数据库引擎、虚拟机或 AI 大模型等扩展运行形态',
      '未安装对应扩展插件时，管理员可在功能扩展中心一键启用',
      '创建后与其他应用组件共享同一团队网络与治理体系'
    ]
  }
};

function getGuideForStudio({ tab, sourceKey, install }) {
  if (install) return STUDIO_GUIDES.marketInstall;
  if (STUDIO_GUIDES[sourceKey]) return STUDIO_GUIDES[sourceKey];
  if (STUDIO_GUIDES[tab]) return STUDIO_GUIDES[tab];
  return STUDIO_GUIDES.code;
}

class Hero extends PureComponent {
  render() {
    const { icon, title, description, children } = this.props;
    return (
      <div className={styles.hero}>
        <span className={styles.heroIcon}><Icon type={icon} /></span>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
        {children && <div className={styles.actions}>{children}</div>}
      </div>
    );
  }
}

export default class StudioCanvas extends PureComponent {
  state = { engine: '' };

  componentDidMount() {
    this.activateSelection();
  }

  componentDidUpdate() {
    this.activateSelection();
  }

  selection() {
    const { studio, pluginsList, databaseItems } = this.props;
    const sources = sourcesFor(this.props);
    const source = sources.find(item => item.key === studio.sub) || sources[0];
    const missing = extensions[source.key] && !PluginUtils.isInstallPlugin(pluginsList, extensions[source.key]);
    const link = source.path || source.navigateToResourceCenterHelm || source.navigateToResourceCenterWorkloadCreate;
    const engine = databaseItems.find(item => item.key === this.state.engine) || databaseItems[0];
    const item = source.key === 'database' ? engine : source;
    return { sources, source, missing, link, engine, item };
  }

  activateSelection() {
    const { studio, activate, waitingForStores } = this.props;
    if (waitingForStores) return;
    const { source, missing, link, item } = this.selection();
    const selection = [studio.tab, source.key, item?.key, !!missing, this.props.enterpriseId].join('/');
    if (selection === this.activeSelection) return;
    this.activeSelection = selection;
    if (!missing && !link && item && item.key !== 'connect') activate(item);
  }

  render() {
    const { studio, componentMode, view, addOauth, addRegistry, onAgent,
      backToList, dialogs, loadingDatabase, databaseItems, currentUser } = this.props;
    const { tab, navigate } = studio;
    const { sources, source, missing, link, engine } = this.selection();
    const install = view === 'marketInstall' || view === 'localMarketInstall';
    const connect = source.key === 'connect';
    const database = source.key === 'database';
    const llm = source.key === 'llm';
    const isGuide = missing || link || connect || (database && !engine);
    const footer = !this.props.waitingForStores && !isGuide && (llm ? this.props.llmFooter : this.props.footer);
    const wide = !install && (tab === 'market' || source.plugin);
    const addAction = tab === 'code' ? addOauth : tab === 'image' && addRegistry;
    const addLabel = tab === 'code' ? label('connect') : label('addRegistry');
    const admin = currentUser?.is_enterprise_admin && currentUser?.enterprise_id;

    let content = llm ? this.props.llmContent : this.props.children;
    if (this.props.waitingForStores) {
      content = <div className={styles.hero}><Spin /></div>;
    } else if (missing) {
      content = <Hero icon="api" title={source.title} description={label(admin ? 'installHelp' : 'adminHelp')}>
        {admin && <Button type="primary" onClick={this.props.onExtensions}>{label('extensions')}</Button>}
      </Hero>;
    } else if (connect) {
      content = <Hero icon="branches" title={label('connectTitle')} description={label('connectHelp')}>
        <Button icon="plus" type="primary" onClick={addOauth}>{label('connect')}</Button>
        <Button icon="link" onClick={() => navigate('code', 'custom')}>{label('gitUrl')}</Button>
      </Hero>;
    } else if (link) {
      content = <Hero icon={source.icon} title={source.title}>
        <Button icon="export" onClick={() => this.props.onLink(source)}>{label('open')}</Button>
      </Hero>;
    } else if (database && !engine) {
      content = loadingDatabase ? <Spin /> : <Hero icon="database" title={label('noEngines')} />;
    }

    return (
      <main className={styles.studio}>
        <header className={styles.sheetHeader}>
          <div className={styles.sheetHeaderLeft}>
            {componentMode ? (
              <>
                <span className={styles.sheetTitle}>{label('component')}</span>
                {studio.appName && (
                  <span className={styles.sheetBadge}>{studio.appName}</span>
                )}
              </>
            ) : (
              <>
                <span className={styles.sheetTitle}>{label('app')}</span>
                <div className={styles.appNameInput}>
                  <Input
                    allowClear
                    value={studio.customAppName || ''}
                    onChange={e => studio.onCustomAppNameChange && studio.onCustomAppNameChange(e.target.value)}
                    placeholder={formatMessage({
                      id: 'studio.appName.placeholder',
                      defaultMessage: '应用名称（可选，留空自动按首个组件命名）'
                    })}
                  />
                </div>
              </>
            )}
          </div>
          <div className={styles.actions}>
            {onAgent && (
              <Button icon="robot" onClick={onAgent}>
                {formatMessage({ id: 'componentOverview.body.CreateComponentModal.agent_guide.action' })}
              </Button>
            )}
            <Button icon="arrow-left" onClick={studio.leave}>
              {label(componentMode ? 'backApp' : 'back')}
            </Button>
          </div>
        </header>
        <nav aria-label={label('category')} className={styles.tabs}>
          {categories.map(([key, icon]) => (
            <button type="button" key={key} aria-pressed={key === tab}
              onClick={() => navigate(key)}><Icon type={icon} />
              {label(key === 'native' && componentMode ? 'thirdParty' : key)}
            </button>
          ))}
        </nav>
        <div className={wide ? styles.studioFull : styles.studioSplit}>
          <section className={styles.card}>
            {!(tab === 'native' && sources.length === 1) && (
              <nav aria-label={label('source')} className={styles.sources}>
                {sources.map(item => (
                  <button type="button" key={item.key} aria-pressed={source.key === item.key}
                    data-testid={item.testid} onClick={() => navigate(tab, item.key)}>{item.title}</button>
                ))}
                {addAction && <button type="button" aria-label={addLabel} title={addLabel} onClick={addAction}><Icon type="plus" /></button>}
              </nav>
            )}
            <div className={wide ? styles.wide : styles.form}>
              {install && tab === 'market' && <Button type="link" icon="arrow-left" onClick={backToList}>{label('backList')}</Button>}
              {tab === 'code' && this.props.repositoryDetails && <Button type="link" icon="arrow-left" onClick={backToList}>{label('backRepos')}</Button>}
              {database && !missing && engine && (
                <div className={styles.engines}>
                  {databaseItems.map(item => (
                    <button type="button" aria-pressed={item.key === engine.key} key={item.key}
                      onClick={() => this.setState({ engine: item.key })}>
                      {item.iconSrc && <img alt="" src={item.iconSrc} />}{item.title}
                    </button>
                  ))}
                </div>
              )}
              {content}
            </div>
            {footer && <footer className={styles.footer}>{footer}</footer>}
          </section>

          {!wide && (() => {
            const guide = getGuideForStudio({ tab, sourceKey: source.key, install });
            return (
              <aside className={styles.asideRail} aria-label="创建指引">
                <div className={styles.asideCard}>
                  <div className={styles.asideSection}>
                    <div className={styles.asideEyebrow}>部署流程</div>
                    <ol className={styles.asideSteps}>
                      <li className={styles.asideStepActive}>
                        <span className={styles.asideStepNum}>1</span>
                        <div>
                          <div className={styles.asideStepTitle}>填写部署来源</div>
                          <div className={styles.asideStepSub}>配置名称与构建方式</div>
                        </div>
                      </li>
                      <li>
                        <span className={styles.asideStepNum}>2</span>
                        <div>
                          <div className={styles.asideStepTitle}>自动检测识别</div>
                          <div className={styles.asideStepSub}>解析端口、语言与依赖</div>
                        </div>
                      </li>
                      <li>
                        <span className={styles.asideStepNum}>3</span>
                        <div>
                          <div className={styles.asideStepTitle}>构建并启动</div>
                          <div className={styles.asideStepSub}>一键发布至集群运行</div>
                        </div>
                      </li>
                    </ol>
                  </div>

                  <div className={styles.asideSection}>
                    <div className={styles.asideEyebrow}>{guide.title}</div>
                    <ul className={styles.asideTips}>
                      {guide.tips.map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>

                  {onAgent && (
                    <div className={styles.asideAgentBox}>
                      <div className={styles.asideAgentTitle}>
                        <Icon type="robot" />
                        <span>不确定参数怎么填？</span>
                      </div>
                      <p className={styles.asideAgentDesc}>
                        用自然语言描述你想部署的服务，AI 助手将自动为你完成配置与上线。
                      </p>
                      <Button size="small" block onClick={onAgent}>
                        {formatMessage({ id: 'componentOverview.body.CreateComponentModal.agent_guide.action' })}
                      </Button>
                    </div>
                  )}
                </div>
              </aside>
            );
          })()}
        </div>
        {dialogs}
      </main>
    );
  }
}
