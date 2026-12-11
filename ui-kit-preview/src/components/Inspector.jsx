import { formatCPU, formatMemory } from '../lib.mjs';
import React, { PureComponent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  GitCompareArrows,
  History,
  Info,
  LockKeyhole,
  Play,
  RotateCcw,
  Settings2,
  Terminal
} from 'lucide-react';
import {
  AppIcon,
  Badge,
  Button,
  Field,
  IconButton,
  InlineConfirm,
  MiniChart,
  StatusDot,
  Tabs
} from './ui';
import { parseEnvironment } from '../lib.mjs';

export default class Inspector extends PureComponent {
  state = {
    tab: 'overview',
    draft: {},
    env: 'APP_ENV=production\nLOG_LEVEL=info',
    envError: '',
    edited: false,
    rollback: false
  };
  componentDidMount() {
    this.resetDraft();
  }
  componentDidUpdate(previous) {
    if (previous.panel !== this.props.panel) this.resetDraft();
  }
  resetDraft = () => {
    const data = this.props.panel?.data || {};
    this.setState({
      tab: 'overview',
      draft: { ...data },
      edited: false,
      envError: '',
      rollback: false
    });
  };
  change = (key, value) => {
    this.setState((state) => ({
      draft: { ...state.draft, [key]: value },
      edited: true
    }));
    this.props.onDirty(true);
  };
  save = (event) => {
    event?.preventDefault();
    try {
      parseEnvironment(this.state.env);
      this.setState({ edited: false, envError: '' });
      this.props.onDirty(false);
      this.props.onNotice('更改已保存在当前设计预览中。');
    } catch (error) {
      this.setState({ envError: error.message });
    }
  };
  render() {
    const { panel, onNavigate, onNotice } = this.props;
    if (!panel) return null;
    const { kind, data } = panel;
    const { tab, draft, edited, env, envError, rollback } = this.state;
    const name =
      data.group_name || data.service_cname || data.domain_name || data.version;
    const isRoute = kind === 'route';
    const isVersion = kind === 'version';
    const isComponent = kind === 'component';
    return (
      <div className="inspector-content">
        <div className="inspector-identity">
          <AppIcon
            name={
              isRoute ? 'globe' : isVersion ? 'layers' : data.icon || 'code'
            }
          />
          <div className="inspector-title">
            <div>
              <span>
                {isRoute
                  ? '访问规则'
                  : isVersion
                    ? '应用快照'
                    : isComponent
                      ? '组件'
                      : '应用'}
              </span>
              {!isRoute && !isVersion && <Badge>amd64</Badge>}
            </div>
            <h2 className={isRoute || isVersion ? 'mono' : ''}>{name}</h2>
          </div>
        </div>
        <div className="inspector-status">
          {isVersion ? (
            <>
              <Badge tone={data.current ? 'success' : undefined}>
                {data.current ? '当前版本' : '历史快照'}
              </Badge>
              <span className="mono">{data.create_time}</span>
            </>
          ) : (
            <>
              <StatusDot status={data.status} />
              <span className="mono">
                {isRoute ? data.protocol : '默认集群'}
              </span>
            </>
          )}
        </div>
        <Tabs
          segmented
          value={tab}
          onChange={(value) =>
            this.props.onTab(() => this.setState({ tab: value }))
          }
          label="右侧详情视图"
          items={
            isVersion
              ? [
                  { value: 'overview', label: '版本详情' },
                  { value: 'diff', label: '配置差异' }
                ]
              : [
                  { value: 'overview', label: '概览' },
                  { value: 'config', label: '配置' },
                  { value: 'logs', label: isRoute ? '访问说明' : '日志' }
                ]
          }
        />
        <div className="inspector-scroll">
          {tab === 'overview' &&
            (isVersion ? (
              <>
                <div className="panel-section">
                  <h3>快照信息</h3>
                  <p className="panel-description">{data.note}</p>
                  <dl className="facts">
                    <div>
                      <dt>版本号</dt>
                      <dd className="mono">{data.version}</dd>
                    </div>
                    <div>
                      <dt>组件数量</dt>
                      <dd className="mono">{data.components}</dd>
                    </div>
                    <div>
                      <dt>创建时间</dt>
                      <dd className="mono">{data.create_time}</dd>
                    </div>
                    <div>
                      <dt>操作人</dt>
                      <dd>{data.operator}</dd>
                    </div>
                  </dl>
                </div>
                <div className="panel-section">
                  <h3>版本操作</h3>
                  <p className="panel-description">
                    先查看配置差异，再决定是否恢复到这个版本。
                  </p>
                  <Button
                    icon={GitCompareArrows}
                    onClick={() => this.setState({ tab: 'diff' })}
                  >
                    查看差异
                  </Button>
                </div>
                {!data.current &&
                  (rollback ? (
                    <InlineConfirm
                      title={`回滚到 ${data.version}？`}
                      message="此处仅演示确认流程，不会修改运行环境。"
                      confirmLabel="确认预览回滚"
                      onCancel={() => this.setState({ rollback: false })}
                      onConfirm={() => {
                        this.setState({ rollback: false });
                        onNotice(
                          `已预览回滚到 ${data.version}，未提交真实操作。`
                        );
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="quiet-danger"
                      onClick={() => this.setState({ rollback: true })}
                    >
                      <RotateCcw size={14} />
                      回滚到此版本
                    </button>
                  ))}
              </>
            ) : isRoute ? (
              <>
                <div className="panel-section">
                  <h3>访问路径</h3>
                  <div className="endpoint">
                    <span className="mono">
                      {data.protocol.toLowerCase()}://{data.domain_name}
                      {data.domain_path}
                    </span>
                    <IconButton
                      icon={Copy}
                      label="复制示例访问地址"
                      onClick={() =>
                        this.props.onCopy(
                          `${data.protocol.toLowerCase()}://${data.domain_name}${data.domain_path}`
                        )
                      }
                    />
                  </div>
                  <div className="route-flow">
                    <GlobeSymbol />
                    <span className="flow-line" />
                    <AppIcon name="globe" small />
                    <span>{data.service_cname}</span>
                    <span className="mono">:{data.container_port}</span>
                  </div>
                </div>
                <dl className="facts">
                  <div>
                    <dt>协议</dt>
                    <dd className="mono">{data.protocol}</dd>
                  </div>
                  <div>
                    <dt>路径</dt>
                    <dd className="mono">{data.domain_path}</dd>
                  </div>
                  <div>
                    <dt>目标组件</dt>
                    <dd>{data.service_cname}</dd>
                  </div>
                  <div>
                    <dt>容器端口</dt>
                    <dd className="mono">{data.container_port}</dd>
                  </div>
                  <div>
                    <dt>证书</dt>
                    <dd>
                      <LockKeyhole size={12} />
                      {data.certificate}
                    </dd>
                  </div>
                </dl>
                <div className="panel-section">
                  <Button
                    icon={Settings2}
                    onClick={() => this.setState({ tab: 'config' })}
                  >
                    编辑访问规则
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="panel-section">
                  <div className="section-head">
                    <h3>资源使用</h3>
                    <span className="mono">样例</span>
                  </div>
                  <div className="resource-pair">
                    <div>
                      <span>CPU</span>
                      <strong className="mono">
                        {formatCPU(data.used_cpu)}
                      </strong>
                      <span className="resource-track">
                        <i style={{ width: '38%' }} />
                      </span>
                    </div>
                    <div>
                      <span>内存</span>
                      <strong className="mono">
                        {formatMemory(data.used_mem)}
                      </strong>
                      <span className="resource-track">
                        <i style={{ width: '56%' }} />
                      </span>
                    </div>
                  </div>
                </div>
                <div className="panel-section">
                  <h3>{isComponent ? '构建与运行' : '应用信息'}</h3>
                  <dl className="facts">
                    {isComponent ? (
                      <>
                        <div>
                          <dt>镜像</dt>
                          <dd className="mono break-all">{data.image}</dd>
                        </div>
                        <div>
                          <dt>容器端口</dt>
                          <dd className="mono">{data.container_port}</dd>
                        </div>
                        <div>
                          <dt>架构</dt>
                          <dd className="mono">amd64</dd>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <dt>组件数量</dt>
                          <dd className="mono">{data.services_num}</dd>
                        </div>
                        <div>
                          <dt>更新时间</dt>
                          <dd className="mono">
                            {data.update_time?.replace('T', ' ').slice(0, 16)}
                          </dd>
                        </div>
                        <div>
                          <dt>应用 ID</dt>
                          <dd className="mono">{data.group_id}</dd>
                        </div>
                      </>
                    )}
                  </dl>
                </div>
                {data.access && (
                  <div className="panel-section">
                    <h3>访问地址</h3>
                    <button
                      type="button"
                      className="endpoint endpoint-button"
                      onClick={() =>
                        this.props.onCopy(`https://${data.access}`)
                      }
                    >
                      <span className="mono">{data.access}</span>
                      <Copy size={14} />
                    </button>
                  </div>
                )}
                <div className="panel-section">
                  <div className="section-head">
                    <h3>最近活动</h3>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => this.setState({ tab: 'logs' })}
                    >
                      查看日志
                      <ArrowRight size={12} />
                    </button>
                  </div>
                  <div className="activity-list">
                    {[
                      { label: '健康检查通过', time: '10:42:08' },
                      { label: '组件运行中', time: '10:42:02' },
                      { label: '构建成功', time: '10:41:38' }
                    ].map((item, index) => (
                      <div key={item.label}>
                        <span
                          className={
                            index === 0
                              ? 'activity-dot success'
                              : 'activity-dot'
                          }
                        />
                        <span>{item.label}</span>
                        <time className="mono">{item.time}</time>
                      </div>
                    ))}
                  </div>
                </div>
                {!isComponent && (
                  <Button
                    className="w-full"
                    icon={ArrowUpRight}
                    onClick={() => onNavigate('overview')}
                  >
                    打开应用拓扑
                  </Button>
                )}
              </>
            ))}
          {tab === 'config' && (
            <form className="panel-form" onSubmit={this.save}>
              <div className="form-section">
                <h3>{isRoute ? '路由配置' : '基础配置'}</h3>
                <Field
                  id="panel-name"
                  label={
                    isRoute ? '域名' : isComponent ? '组件名称' : '应用名称'
                  }
                >
                  <input
                    id="panel-name"
                    value={
                      isRoute
                        ? draft.domain_name || ''
                        : isComponent
                          ? draft.service_cname || ''
                          : draft.group_name || ''
                    }
                    onChange={(event) =>
                      this.change(
                        isRoute
                          ? 'domain_name'
                          : isComponent
                            ? 'service_cname'
                            : 'group_name',
                        event.target.value
                      )
                    }
                    className={isRoute ? 'mono' : ''}
                  />
                </Field>
                {isRoute ? (
                  <>
                    <Field id="panel-path" label="访问路径">
                      <input
                        id="panel-path"
                        className="mono"
                        value={draft.domain_path || '/'}
                        onChange={(event) =>
                          this.change('domain_path', event.target.value)
                        }
                      />
                    </Field>
                    <Field id="panel-port" label="容器端口">
                      <input
                        id="panel-port"
                        className="mono"
                        type="number"
                        min="1"
                        max="65535"
                        value={draft.container_port || 80}
                        onChange={(event) =>
                          this.change('container_port', event.target.value)
                        }
                      />
                    </Field>
                  </>
                ) : (
                  <Field id="panel-memory" label="内存配额">
                    <div className="input-unit">
                      <input
                        id="panel-memory"
                        className="mono"
                        type="number"
                        min="128"
                        value={draft.memory || 512}
                        onChange={(event) =>
                          this.change('memory', event.target.value)
                        }
                      />
                      <span>MB</span>
                    </div>
                    <div className="preset-row">
                      {['256', '512', '1024'].map((value) => (
                        <button
                          key={value}
                          className="mono"
                          type="button"
                          aria-pressed={String(draft.memory || 512) === value}
                          onClick={() => this.change('memory', value)}
                        >
                          {value} MB
                        </button>
                      ))}
                    </div>
                  </Field>
                )}
              </div>
              {!isRoute && (
                <div className="form-section">
                  <h3>环境变量</h3>
                  <p className="panel-description">
                    每行一个 KEY=value，支持批量粘贴。
                  </p>
                  <Field id="panel-env" label="批量编辑" error={envError}>
                    <textarea
                      id="panel-env"
                      rows={5}
                      className="mono"
                      value={env}
                      spellCheck={false}
                      aria-invalid={!!envError}
                      onChange={(event) => {
                        this.setState({
                          env: event.target.value,
                          edited: true,
                          envError: ''
                        });
                        this.props.onDirty(true);
                      }}
                    />
                  </Field>
                </div>
              )}
            </form>
          )}
          {tab === 'logs' && (
            <div className="panel-section">
              <div className="section-head">
                <h3>{isRoute ? '规则说明' : '运行日志'}</h3>
                <Badge>样例</Badge>
              </div>
              {isRoute ? (
                <p className="panel-description">
                  请求通过域名与路径匹配后，转发到目标组件的容器端口。HTTPS
                  访问使用已配置的证书。
                </p>
              ) : (
                <div className="log-view mono">
                  <div>
                    <span>10:41:38</span> Build completed
                  </div>
                  <div>
                    <span>10:42:01</span> Starting application…
                  </div>
                  <div>
                    <span>10:42:02</span> Listening on :
                    {data.container_port || 8080}
                  </div>
                  <div>
                    <span>10:42:08</span>
                    <strong> Health check passed</strong>
                  </div>
                  <div>
                    <span>10:42:09</span> Ready to serve requests
                  </div>
                  <span className="log-cursor" />
                </div>
              )}
            </div>
          )}
          {tab === 'diff' && (
            <div className="panel-section">
              <h3>组件镜像差异</h3>
              <p className="panel-description">
                样例快照与上一版本的配置比较。
              </p>
              <div className="diff-view mono">
                <div className="diff-file">
                  <FileCode2 size={13} /> api-service / image
                </div>
                <div className="diff-removed">− example/api:1.3.2</div>
                <div className="diff-added">+ example/api:1.4.0</div>
                <div className="diff-file">
                  <FileCode2 size={13} /> web-frontend / image
                </div>
                <div className="diff-removed">− example/web:1.3.2</div>
                <div className="diff-added">+ example/web:1.4.0</div>
              </div>
              <p className="panel-description mt-4">
                其余组件与资源配置保持一致。
              </p>
            </div>
          )}
        </div>
        {tab === 'config' && (
          <div className="panel-actions">
            <span className={edited ? 'unsaved' : 'muted'}>
              {edited ? (
                <>
                  <span className="status-dot warning" />
                  未保存更改
                </>
              ) : (
                '配置已保存'
              )}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() =>
                  this.props.onDiscard(() => {
                    this.resetDraft();
                    this.props.onDirty(false);
                  })
                }
              >
                取消
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!edited}
                onClick={this.save}
              >
                保存更改
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }
}
const GlobeSymbol = () => (
  <span className="route-symbol small">
    <ArrowUpRight size={14} />
  </span>
);
