import React, { PureComponent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Database,
  FileCode2,
  GitBranch,
  PackageOpen,
  Plus,
  Sparkles,
  Terminal
} from 'lucide-react';
import { Badge, Button, Field, Tabs } from '../components/ui';
import { SourceJourney } from './Applications';
import { validateDeployment } from '../lib.mjs';

export default class Deploy extends PureComponent {
  state = {
    source: this.props.source || null,
    advanced: false,
    values: {
      service_cname: '',
      image: '',
      container_port: '8080',
      memory: '512',
      cpu: '500',
      git_url: ''
    },
    errors: {},
    step: 'config'
  };
  form = React.createRef();
  componentDidUpdate(previous) {
    if (previous.source !== this.props.source)
      this.setState({ source: this.props.source, step: 'config', errors: {} });
  }
  change = (key, value) => {
    this.setState((state) => ({
      values: { ...state.values, [key]: value },
      errors: { ...state.errors, [key]: undefined }
    }));
    this.props.onDirty(true);
  };
  preview = (event) => {
    event.preventDefault();
    const errors = validateDeployment(this.state.values);
    if (
      this.state.source === 'git' &&
      !/^https?:\/\/.+/.test(this.state.values.git_url)
    )
      errors.git_url = '请输入以 https:// 或 http:// 开头的仓库地址。';
    this.setState({ errors }, () => {
      if (Object.keys(errors).length)
        this.form.current?.querySelector('[aria-invalid="true"]')?.focus();
      else {
        this.props.onDirty(false);
        this.setState({ step: 'review' });
      }
    });
  };
  choose = (source) => {
    this.setState({ source, step: 'config' });
    this.props.onSource(source);
  };
  render() {
    const { source, advanced, values, errors, step } = this.state;
    const sourceInfo = {
      git: {
        label: '源码仓库',
        icon: GitBranch,
        desc: '连接 Git 仓库，每次提交都能成为下一次交付。'
      },
      image: {
        label: '容器镜像',
        icon: Box,
        desc: '使用已有镜像，配置资源与端口后即可开始。'
      },
      market: {
        label: '应用市场模板',
        icon: PackageOpen,
        desc: '从成熟的应用模板开始，快速搭建你的工作空间。'
      },
      database: {
        label: '数据库与中间件',
        icon: Database,
        desc: '为应用添加可靠的数据与缓存服务。'
      },
      ai: {
        label: 'AI 一句话部署',
        icon: Sparkles,
        desc: '描述你要部署的应用，梳理来源与配置。'
      },
      yaml: {
        label: 'YAML 编排',
        icon: FileCode2,
        desc: '在页内编辑与检查资源配置。'
      },
      helm: {
        label: 'Helm Chart',
        icon: PackageOpen,
        desc: '通过现有 Chart 安装应用。'
      },
      compose: {
        label: 'Docker Compose',
        icon: FileCode2,
        desc: '从多服务编排文件开始。'
      },
      package: {
        label: '软件包',
        icon: Box,
        desc: '上传软件包并配置运行环境。'
      }
    };
    const current = sourceInfo[source];
    return (
      <div className="page deployment-page">
        <button
          type="button"
          className="back-link"
          onClick={() => this.props.onExit()}
        >
          <ArrowLeft size={14} />
          返回应用管理
        </button>
        <div className="page-heading">
          <div>
            <div className="eyebrow">BUILD SOMETHING GREAT</div>
            <h1>{source ? '部署工作台' : '从哪里开始构建？'}</h1>
            <p>
              {source
                ? '确认来源、配置组件，在提交前看清每个细节。'
                : '带上你的代码或镜像，剩下的交给 Rainbond。'}
            </p>
          </div>
          <Badge>页内部署 · 示例</Badge>
        </div>
        <div className="deployment-steps">
          {['选择来源', '配置组件', '部署预览'].map((label, index) => (
            <React.Fragment key={label}>
              {index > 0 && <span className="step-line" />}
              <div
                className={
                  index === (source ? (step === 'review' ? 2 : 1) : 0)
                    ? 'active'
                    : ''
                }
              >
                <span className="step-number mono">
                  {index < (source ? (step === 'review' ? 2 : 1) : 0) ? (
                    <Check size={12} />
                  ) : (
                    String(index + 1).padStart(2, '0')
                  )}
                </span>
                {label}
              </div>
            </React.Fragment>
          ))}
        </div>
        {!source ? (
          <div className="source-selection">
            <div className="source-options">
              <button
                type="button"
                className="source-option ai-source"
                onClick={() => this.choose('ai')}
              >
                <span className="source-icon">
                  <Sparkles size={21} />
                </span>
                <div>
                  <strong>
                    AI 一句话部署 <Badge>预览</Badge>
                  </strong>
                  <span>描述你的想法，生成一份部署计划</span>
                </div>
                <ArrowUpRight size={17} />
              </button>
              {['git', 'image', 'market', 'database'].map((key) => {
                const item = sourceInfo[key];
                return (
                  <button
                    type="button"
                    className="source-option"
                    key={key}
                    onClick={() => this.choose(key)}
                  >
                    <span className="source-icon">
                      <item.icon size={21} strokeWidth={1.5} />
                    </span>
                    <div>
                      <strong>{item.label}</strong>
                      <span>{item.desc}</span>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                );
              })}
              <button
                type="button"
                className="advanced-toggle"
                aria-expanded={advanced}
                onClick={() => this.setState({ advanced: !advanced })}
              >
                高级与编排部署
                <ChevronDown
                  size={14}
                  className={advanced ? 'rotate-180' : ''}
                />
              </button>
              {advanced && (
                <div className="advanced-options">
                  {['yaml', 'helm', 'compose', 'package'].map((key) => (
                    <button
                      type="button"
                      key={key}
                      onClick={() => this.choose(key)}
                    >
                      <FileCode2 size={15} />
                      {sourceInfo[key].label}
                      <ArrowUpRight size={12} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="source-aside">
              <SourceJourney />
              <p>
                来源清晰，配置可控。
                <br />
                每一步都保留返回与重选的路径。
              </p>
            </div>
          </div>
        ) : step === 'review' ? (
          <div className="deployment-review">
            <span className="review-icon">
              <Check size={26} />
            </span>
            <h2>部署配置已就绪。</h2>
            <p>这是交互预览，不会向运行环境提交。</p>
            <dl className="facts">
              <div>
                <dt>组件名称</dt>
                <dd className="mono">{values.service_cname}</dd>
              </div>
              <div>
                <dt>来源</dt>
                <dd>{current.label}</dd>
              </div>
              <div>
                <dt>镜像</dt>
                <dd className="mono">{values.image}</dd>
              </div>
              <div>
                <dt>资源配额</dt>
                <dd className="mono">
                  {values.cpu} m / {values.memory} MB
                </dd>
              </div>
              <div>
                <dt>容器端口</dt>
                <dd className="mono">{values.container_port}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-3">
              <Button
                icon={ArrowLeft}
                onClick={() => this.setState({ step: 'config' })}
              >
                返回修改
              </Button>
              <Button
                variant="primary"
                icon={Check}
                onClick={() => this.props.onComplete()}
              >
                完成预览
              </Button>
            </div>
          </div>
        ) : (
          <div className="deployment-config">
            <aside className="source-summary">
              <span className="section-label">当前来源</span>
              <span className="source-icon">
                <current.icon size={22} />
              </span>
              <h2>{current.label}</h2>
              <p>{current.desc}</p>
              <button
                type="button"
                className="text-link"
                onClick={() =>
                  this.props.onReselect(() => this.setState({ source: null }))
                }
              >
                重新选择
                <ArrowUpRight size={13} />
              </button>
              <div className="config-note">
                <span className="status-dot" />
                默认集群已就绪<span className="mono">rainbond / amd64</span>
              </div>
            </aside>
            <form
              ref={this.form}
              className="deployment-form"
              onSubmit={this.preview}
              noValidate
            >
              <div className="form-section">
                <h2>组件信息</h2>
                <p>为这个服务设置一个清晰的名称。</p>
                <Field
                  id="deploy-name"
                  label="组件名称"
                  error={errors.service_cname}
                >
                  <input
                    id="deploy-name"
                    value={values.service_cname}
                    placeholder="例如 my-app"
                    aria-invalid={!!errors.service_cname}
                    aria-describedby={
                      errors.service_cname ? 'deploy-name-error' : undefined
                    }
                    onChange={(event) =>
                      this.change('service_cname', event.target.value)
                    }
                    autoComplete="off"
                  />
                </Field>
                {source === 'git' && (
                  <Field
                    id="deploy-git"
                    label="仓库地址"
                    error={errors.git_url}
                  >
                    <input
                      id="deploy-git"
                      value={values.git_url}
                      className="mono"
                      placeholder="https://github.com/your-team/your-app"
                      aria-invalid={!!errors.git_url}
                      onChange={(event) =>
                        this.change('git_url', event.target.value)
                      }
                    />
                  </Field>
                )}
                <Field
                  id="deploy-image"
                  label="镜像地址"
                  error={errors.image}
                  help="预览统一展示构建产物镜像；正式接入时使用各来源的原有业务表单。"
                >
                  <input
                    id="deploy-image"
                    value={values.image}
                    className="mono"
                    placeholder="例如 nginx:alpine"
                    aria-invalid={!!errors.image}
                    aria-describedby={
                      errors.image ? 'deploy-image-error' : undefined
                    }
                    onChange={(event) =>
                      this.change('image', event.target.value)
                    }
                  />
                </Field>
              </div>
              <div className="form-section">
                <h2>运行配置</h2>
                <p>从适合的资源开始，随后可以按需调整。</p>
                <Field id="deploy-memory" label="内存配额">
                  <div className="input-unit">
                    <input
                      id="deploy-memory"
                      value={values.memory}
                      type="number"
                      min="128"
                      className="mono"
                      onChange={(event) =>
                        this.change('memory', event.target.value)
                      }
                    />
                    <span>MB</span>
                  </div>
                  <div className="preset-row">
                    {['256', '512', '1024', '2048'].map((value) => (
                      <button
                        type="button"
                        key={value}
                        aria-pressed={values.memory === value}
                        onClick={() => this.change('memory', value)}
                        className="mono"
                      >
                        {Number(value) >= 1024
                          ? `${Number(value) / 1024} GB`
                          : `${value} MB`}
                      </button>
                    ))}
                  </div>
                </Field>
                <div className="form-columns">
                  <Field id="deploy-cpu" label="CPU 配额">
                    <div className="input-unit">
                      <input
                        id="deploy-cpu"
                        type="number"
                        min="100"
                        value={values.cpu}
                        className="mono"
                        onChange={(event) =>
                          this.change('cpu', event.target.value)
                        }
                      />
                      <span>m</span>
                    </div>
                  </Field>
                  <Field
                    id="deploy-port"
                    label="容器端口"
                    error={errors.container_port}
                  >
                    <input
                      id="deploy-port"
                      type="number"
                      min="1"
                      max="65535"
                      value={values.container_port}
                      className="mono"
                      aria-invalid={!!errors.container_port}
                      aria-describedby={
                        errors.container_port ? 'deploy-port-error' : undefined
                      }
                      onChange={(event) =>
                        this.change('container_port', event.target.value)
                      }
                    />
                  </Field>
                </div>
              </div>
              <div className="deployment-form-footer">
                <span className="muted">所有配置仅用于交互预览</span>
                <Button type="submit" variant="primary" icon={ArrowRight}>
                  预览部署
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }
}
