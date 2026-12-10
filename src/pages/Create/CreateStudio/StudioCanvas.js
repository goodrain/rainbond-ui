import React, { PureComponent } from 'react';
import { Button, Icon, Input, Spin } from 'antd';
import PluginUtils from '@/utils/pulginUtils';
import { formatMessage } from '@/utils/intl';
import { categories } from './navigation';
import { label, sourcesFor } from './sources';
import styles from './index.less';

const extensions = { database: 'rainbond-databases', vm: 'rainbond-vm', llm: 'rainbond-ai-engine' };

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

        <div className={styles.topTabsBar}>
          <nav
            aria-label={label('category')}
            className={styles.topTabsRail}
            role="tablist"
            aria-orientation="horizontal"
          >
            {categories.map(([key, icon]) => {
              const isActive = key === tab;
              return (
                <button
                  type="button"
                  key={key}
                  role="tab"
                  aria-selected={isActive}
                  aria-pressed={isActive}
                  className={`${styles.topTabItem} ${isActive ? styles.topTabItemActive : ''}`}
                  onClick={() => navigate(key)}
                >
                  <Icon type={icon} className={styles.topTabIcon} />
                  <span className={styles.topTabLabel}>
                    {label(key === 'native' && componentMode ? 'thirdParty' : key)}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className={styles.sheetBody}>
          <section className={styles.sheetMain}>
            {!(tab === 'native' && sources.length === 1) && (
              <nav aria-label={label('source')} className={styles.sources}>
                {sources.map(item => (
                  <button
                    type="button"
                    key={item.key}
                    aria-pressed={source.key === item.key}
                    data-testid={item.testid}
                    onClick={() => navigate(tab, item.key)}
                  >
                    {item.title}
                  </button>
                ))}
                {addAction && (
                  <button type="button" aria-label={addLabel} title={addLabel} onClick={addAction}>
                    <Icon type="plus" />
                  </button>
                )}
              </nav>
            )}

            <div className={styles.contentScroll}>
              <div className={wide ? styles.wide : styles.form}>
                {install && tab === 'market' && (
                  <Button type="link" icon="arrow-left" onClick={backToList}>{label('backList')}</Button>
                )}
                {tab === 'code' && this.props.repositoryDetails && (
                  <Button type="link" icon="arrow-left" onClick={backToList}>{label('backRepos')}</Button>
                )}
                {database && !missing && engine && (
                  <div className={styles.engines}>
                    {databaseItems.map(item => (
                      <button
                        type="button"
                        aria-pressed={item.key === engine.key}
                        key={item.key}
                        onClick={() => this.setState({ engine: item.key })}
                      >
                        {item.iconSrc && <img alt="" src={item.iconSrc} />}
                        {item.title}
                      </button>
                    ))}
                  </div>
                )}
                {content}
              </div>
            </div>

            {footer && <footer className={styles.footer}>{footer}</footer>}
          </section>
        </div>

        {dialogs}
      </main>
    );
  }
}
