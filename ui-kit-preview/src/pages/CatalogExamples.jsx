import React, { PureComponent } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Info,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Settings2,
  Trash2
} from 'lucide-react';
import {
  AppIcon,
  ListSurface,
  Badge,
  Button,
  Dropdown,
  Field,
  IconButton,
  InlineConfirm,
  SearchInput,
  StatusDot,
  Tabs
} from '../components/ui';
import {
  ChoiceGroup,
  FeedbackState,
  FileDrop,
  InlineAlert,
  SpecRule,
  Toggle,
  Tooltip
} from '../components/catalog';
import { applications } from '../data';
import { formatCPU, formatMemory, parseEnvironment } from '../lib.mjs';

export class ControlExamples extends PureComponent {
  state = {
    working: false,
    done: false,
    enabled: true,
    checked: true,
    scope: 'team',
    selected: ['运行中'],
    date: '2026-12-10',
    revealed: false,
    name: '',
    picker: false
  };
  timer = null;
  componentWillUnmount() {
    clearTimeout(this.timer);
  }
  render() {
    return (
      <>
        <div className="spec-two-columns">
          <div className="spec-example">
            <span className="section-label">操作优先级</span>
            <div className="catalog-control-row">
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => this.props.onNotice('主操作示例。')}
              >
                部署应用
              </Button>
              <Button onClick={() => this.props.onNotice('次级操作示例。')}>
                次级操作
              </Button>
              <Button
                variant="ghost"
                icon={ArrowRight}
                onClick={this.props.onInspect}
              >
                查看详情
              </Button>
              <Button
                variant="danger"
                icon={Trash2}
                onClick={() =>
                  this.props.onNotice('危险操作应先在对象所在面板内确认。')
                }
              >
                删除
              </Button>
            </div>
            <div className="catalog-control-row mt-4">
              <Button disabled>不可用</Button>
              <Button loading>处理中</Button>
              <Button
                loading={this.state.working}
                icon={this.state.done ? Check : RefreshCw}
                onClick={() => {
                  this.setState({ working: true, done: false });
                  this.timer = setTimeout(
                    () => this.setState({ working: false, done: true }),
                    850
                  );
                }}
              >
                {this.state.done ? '检查完成' : '体验异步反馈'}
              </Button>
              <Badge>同一视图只突出一个主操作</Badge>
            </div>
            <div className="catalog-state-strip">
              <span>默认</span>
              <span className="state-hover">悬停</span>
              <span className="state-focus">键盘焦点</span>
              <span className="state-disabled">禁用</span>
            </div>
          </div>
          <div className="spec-example">
            <Field
              id="catalog-input"
              label="输入与搜索"
              help="聚焦时显示蓝色边框与轻量焦点环。"
            >
              <input
                id="catalog-input"
                placeholder="例如 api-service"
                value={this.state.name}
                onChange={(event) =>
                  this.setState({ name: event.target.value })
                }
              />
            </Field>
            <div className="catalog-control-row mt-4">
              <input
                className="catalog-mini-input"
                aria-label="只读输入示例"
                value="rainbond / amd64"
                readOnly
              />
              <input
                className="catalog-mini-input"
                aria-label="禁用输入示例"
                value="暂不可编辑"
                disabled
                readOnly
              />
            </div>
          </div>
        </div>
        <div className="spec-two-columns catalog-subgrid">
          <div>
            <Field id="catalog-select" label="选择器">
              <select id="catalog-select" defaultValue="rainbond">
                <option value="rainbond">默认集群 · rainbond</option>
                <option value="staging">测试集群 · staging</option>
                <option disabled>不可用集群</option>
              </select>
            </Field>
            <div className="field">
              <label id="catalog-multi-label">多选筛选</label>
              <details className="catalog-multiselect">
                <summary aria-labelledby="catalog-multi-label">
                  {this.state.selected.length
                    ? this.state.selected.join('、')
                    : '选择状态'}
                  <ChevronRight size={13} />
                </summary>
                <div>
                  {['运行中', '异常', '已停止'].map((value) => (
                    <label key={value}>
                      <input
                        type="checkbox"
                        checked={this.state.selected.includes(value)}
                        onChange={(event) =>
                          this.setState((state) => ({
                            selected: event.target.checked
                              ? [...state.selected, value]
                              : state.selected.filter((item) => item !== value)
                          }))
                        }
                      />
                      {value}
                    </label>
                  ))}
                </div>
              </details>
            </div>
          </div>
          <div>
            <div className="catalog-setting-row">
              <div>
                <strong>自动构建</strong>
                <p>代码更新后触发构建。</p>
              </div>
              <Toggle
                label="自动构建"
                checked={this.state.enabled}
                onChange={(enabled) => this.setState({ enabled })}
              />
            </div>
            <div className="catalog-setting-row">
              <div>
                <strong>只读开关</strong>
                <p>不可用时保持状态可辨识。</p>
              </div>
              <Toggle label="不可用的开关" checked disabled />
            </div>
            <label className="catalog-checkbox">
              <input
                type="checkbox"
                checked={this.state.checked}
                onChange={(event) =>
                  this.setState({ checked: event.target.checked })
                }
              />
              启用健康检查
            </label>
            <fieldset className="catalog-radio">
              <legend>访问范围</legend>
              {[
                { value: 'team', label: '团队内可见' },
                { value: 'private', label: '仅自己' }
              ].map((item) => (
                <label key={item.value}>
                  <input
                    type="radio"
                    name="catalog-scope"
                    checked={this.state.scope === item.value}
                    onChange={() => this.setState({ scope: item.value })}
                  />
                  {item.label}
                </label>
              ))}
            </fieldset>
          </div>
        </div>
        <div className="spec-two-columns catalog-subgrid">
          <div>
            <div className="form-columns">
              <Field id="catalog-number" label="数值与单位">
                <div className="input-unit">
                  <input
                    id="catalog-number"
                    className="mono"
                    type="number"
                    min="128"
                    step="128"
                    defaultValue="512"
                  />
                  <span>MB</span>
                </div>
              </Field>
              <Field id="catalog-date" label="日期选择">
                <input
                  type="date"
                  id="catalog-date"
                  value={this.state.date}
                  onChange={(event) =>
                    this.setState({ date: event.target.value })
                  }
                />
              </Field>
            </div>
            <Field
              id="catalog-secret"
              label="Secret 显隐"
              help="此处为公开示例文本；默认遮蔽，不在列表直接展示。"
            >
              <div className="secret-control">
                <input
                  id="catalog-secret"
                  type={this.state.revealed ? 'text' : 'password'}
                  value="example-only"
                  readOnly
                />
                <IconButton
                  icon={this.state.revealed ? EyeOff : Eye}
                  label={this.state.revealed ? '隐藏示例值' : '显示示例值'}
                  onClick={() =>
                    this.setState({ revealed: !this.state.revealed })
                  }
                />
              </div>
            </Field>
          </div>
          <div>
            <span className="section-label">上传与拖放</span>
            <FileDrop />
          </div>
        </div>
        <SpecRule>
          常规高度 36px，紧凑高度 30px。控件有明确
          Label；只读内容允许复制；错误提示紧邻字段，不能只变红框。
        </SpecRule>
      </>
    );
  }
}
const initialForm = {
  name: 'api-service',
  port: '8080',
  memory: '512',
  env: 'APP_ENV=production\nLOG_LEVEL=info'
};
export class FormExamples extends PureComponent {
  state = {
    draft: { ...initialForm },
    saved: { ...initialForm },
    errors: {},
    confirm: false,
    success: false
  };
  form = React.createRef();
  change = (key, value) =>
    this.setState((state) => ({
      draft: { ...state.draft, [key]: value },
      errors: { ...state.errors, [key]: undefined },
      success: false
    }));
  save = (event) => {
    event.preventDefault();
    const { draft } = this.state;
    const errors = {};
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(draft.name))
      errors.name = '使用 2–40 位小写字母、数字或连字符。';
    if (
      !Number.isInteger(Number(draft.port)) ||
      Number(draft.port) < 1 ||
      Number(draft.port) > 65535
    )
      errors.port = '端口必须是 1–65535 之间的整数。';
    try {
      parseEnvironment(draft.env);
    } catch (error) {
      errors.env = error.message;
    }
    this.setState({ errors }, () => {
      if (Object.keys(errors).length) {
        if (errors.env) this.form.current.querySelector('details').open = true;
        this.form.current.querySelector('[aria-invalid="true"]')?.focus();
      } else this.setState({ saved: { ...draft }, success: true });
    });
  };
  render() {
    const { draft, saved, errors, confirm, success } = this.state;
    const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
    return (
      <div className="form-spec-layout">
        <div className="form-spec-context">
          <Badge>组合示例</Badge>
          <h3>
            一份配置，
            <br />
            一个明确的保存边界。
          </h3>
          <p>
            字段按业务分组。高级选项渐进展开，错误回到字段，操作栏始终可见。
          </p>
          <ul>
            <li>修改后才显示未保存状态。</li>
            <li>保存成功后解除提示。</li>
            <li>放弃前在表单内确认。</li>
          </ul>
        </div>
        <form
          className="catalog-form"
          ref={this.form}
          onSubmit={this.save}
          noValidate
        >
          <div className="catalog-form-scroll">
            <h3>基础配置</h3>
            <div className="form-columns">
              <Field id="spec-form-name" label="组件名称 *" error={errors.name}>
                <input
                  id="spec-form-name"
                  required
                  value={draft.name}
                  aria-invalid={!!errors.name}
                  aria-describedby={
                    errors.name ? 'spec-form-name-error' : undefined
                  }
                  onChange={(event) => this.change('name', event.target.value)}
                />
              </Field>
              <Field id="spec-form-port" label="容器端口 *" error={errors.port}>
                <input
                  id="spec-form-port"
                  required
                  className="mono"
                  type="number"
                  value={draft.port}
                  aria-invalid={!!errors.port}
                  aria-describedby={
                    errors.port ? 'spec-form-port-error' : undefined
                  }
                  onChange={(event) => this.change('port', event.target.value)}
                />
              </Field>
            </div>
            <Field id="spec-form-memory" label="内存配额">
              <div className="input-unit">
                <input
                  id="spec-form-memory"
                  type="number"
                  min="128"
                  className="mono"
                  value={draft.memory}
                  onChange={(event) =>
                    this.change('memory', event.target.value)
                  }
                />
                <span>MB</span>
              </div>
              <div className="preset-row">
                {['256', '512', '1024'].map((value) => (
                  <button
                    type="button"
                    key={value}
                    className="mono"
                    aria-pressed={draft.memory === value}
                    onClick={() => this.change('memory', value)}
                  >
                    {value} MB
                  </button>
                ))}
              </div>
            </Field>
            <details className="catalog-disclosure">
              <summary>
                环境变量与高级配置
                <ChevronRight size={14} />
              </summary>
              <Field
                id="spec-form-env"
                label="环境变量"
                help="支持批量粘贴，保留值中的等号并检查重复键。"
                error={errors.env}
              >
                <textarea
                  id="spec-form-env"
                  className="mono"
                  rows={4}
                  value={draft.env}
                  spellCheck={false}
                  aria-invalid={!!errors.env}
                  aria-describedby={
                    errors.env ? 'spec-form-env-error' : undefined
                  }
                  onChange={(event) => this.change('env', event.target.value)}
                />
              </Field>
            </details>
            {success && (
              <InlineAlert tone="success" title="配置已保存">
                示例状态已更新，未保存标记已清除。
              </InlineAlert>
            )}
            {confirm && (
              <InlineConfirm
                title="放弃当前修改？"
                message="只放弃尚未保存的编辑，保留最近一次保存的配置。"
                onCancel={() => this.setState({ confirm: false })}
                onConfirm={() =>
                  this.setState({
                    draft: { ...saved },
                    errors: {},
                    confirm: false,
                    success: false
                  })
                }
              />
            )}
          </div>
          <div className="panel-actions">
            <span className={dirty ? 'unsaved' : 'muted'}>
              {dirty ? (
                <>
                  <span className="status-dot warning" />
                  未保存更改
                </>
              ) : (
                '所有更改已保存'
              )}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={!dirty}
                onClick={() => this.setState({ confirm: true })}
              >
                放弃修改
              </Button>
              <Button
                size="sm"
                variant="primary"
                type="submit"
                disabled={!dirty}
              >
                保存更改
              </Button>
            </div>
          </div>
        </form>
      </div>
    );
  }
}
export class DataExamples extends PureComponent {
  state = {
    rows: applications.slice(0, 5),
    query: '',
    status: 'all',
    sampleCount: 'all',
    sort: 'asc',
    selected: [],
    page: 1,
    confirm: false
  };
  selectAll = (rows) =>
    this.setState((state) => ({
      selected: rows.every((row) => state.selected.includes(row.group_id))
        ? state.selected.filter(
            (id) => !rows.some((row) => row.group_id === id)
          )
        : [...new Set([...state.selected, ...rows.map((row) => row.group_id)])]
    }));
  render() {
    const { query, status, sampleCount, sort, selected, page, rows, confirm } = this.state;
    const baseRows =
      sampleCount === '0'
        ? []
        : sampleCount === '1'
          ? rows.slice(0, 1)
          : sampleCount === '2'
            ? rows.slice(0, 2)
            : rows;
    const filtered = baseRows
      .filter(
        (row) =>
          (status === 'all' || row.status === status) &&
          row.group_name.toLowerCase().includes(query.trim().toLowerCase())
      )
      .sort((a, b) =>
        sort === 'asc'
          ? a.group_name.localeCompare(b.group_name)
          : b.group_name.localeCompare(a.group_name)
      );
    const pages = Math.max(1, Math.ceil(filtered.length / 3));
    const current = Math.min(page, pages);
    const visible = filtered.slice((current - 1) * 3, current * 3);
    return (
      <>
        <ListSurface
          title="应用列表"
          count={filtered.length}
          label="应用列表示例"
          toolbar={
            <div className="catalog-table-controls">
              <SearchInput
                label="组件示例表格搜索"
                value={query}
                onChange={(event) =>
                  this.setState({ query: event.target.value, page: 1 })
                }
                onClear={() => this.setState({ query: '', page: 1 })}
              />
              <select
                aria-label="组件示例表格状态"
                value={status}
                onChange={(event) =>
                  this.setState({ status: event.target.value, page: 1 })
                }
              >
                <option value="all">全部状态</option>
                <option value="RUNNING">运行中</option>
                <option value="ABNORMAL">异常</option>
                <option value="CLOSED">已停止</option>
              </select>
              <select
                aria-label="表格数据量高度规范演示"
                value={sampleCount}
                onChange={(event) =>
                  this.setState({ sampleCount: event.target.value, page: 1 })
                }
              >
                <option value="all">完整数据（稳态高度）</option>
                <option value="2">2 条数据（防塌陷）</option>
                <option value="1">1 条数据（防塌陷）</option>
                <option value="0">0 条空状态（280px）</option>
              </select>
              <span className="muted">名称排序 · 多选 · 分页 · 右侧详情</span>
            </div>
          }
          footer={
            <div className="catalog-pagination">
              <span>
                共 <span className="mono">{filtered.length}</span> 项 · 每页 3
                项
              </span>
              <div>
                <IconButton
                  icon={ChevronLeft}
                  label="组件示例上一页"
                  disabled={current === 1}
                  onClick={() => this.setState({ page: current - 1 })}
                />
                <span className="mono">
                  {current} / {pages}
                </span>
                <IconButton
                  icon={ChevronRight}
                  label="组件示例下一页"
                  disabled={current === pages}
                  onClick={() => this.setState({ page: current + 1 })}
                />
              </div>
            </div>
          }
        >
          {selected.length > 0 && (
            <div
              className="batch-toolbar"
              role="region"
              aria-label="批量操作栏"
            >
              <span>
                已选择 <b className="mono">{selected.length}</b> 项
              </span>
              <Button
                size="sm"
                onClick={() =>
                  this.setState({
                    rows: rows.map((row) =>
                      selected.includes(row.group_id)
                        ? { ...row, status: 'RUNNING' }
                        : row
                    )
                  })
                }
              >
                启动
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  this.setState({
                    rows: rows.map((row) =>
                      selected.includes(row.group_id)
                        ? { ...row, status: 'CLOSED' }
                        : row
                    )
                  })
                }
              >
                停止
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => this.setState({ confirm: true })}
              >
                删除
              </Button>
              <button
                type="button"
                className="text-link"
                onClick={() => this.setState({ selected: [] })}
              >
                取消选择
              </button>
            </div>
          )}
          {confirm && (
            <InlineConfirm
              title={`删除所选 ${selected.length} 项？`}
              message="仅删除本组件示例中的行，不影响真实应用。"
              confirmLabel="删除示例行"
              onCancel={() => this.setState({ confirm: false })}
              onConfirm={() =>
                this.setState({
                  rows: rows.filter((row) => !selected.includes(row.group_id)),
                  selected: [],
                  confirm: false
                })
              }
            />
          )}
          <div className="data-table-wrap catalog-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="选择本页全部组件"
                      checked={
                        !!visible.length &&
                        visible.every((row) => selected.includes(row.group_id))
                      }
                      ref={(node) => {
                        if (node)
                          node.indeterminate =
                            visible.some((row) =>
                              selected.includes(row.group_id)
                            ) &&
                            !visible.every((row) =>
                              selected.includes(row.group_id)
                            );
                      }}
                      onChange={() => this.selectAll(visible)}
                    />
                  </th>
                  <th>
                    <button
                      type="button"
                      className="sort-button"
                      onClick={() =>
                        this.setState({ sort: sort === 'asc' ? 'desc' : 'asc' })
                      }
                    >
                      名称
                      <ArrowDown
                        size={12}
                        className={sort === 'desc' ? 'rotate-180' : ''}
                      />
                    </button>
                  </th>
                  <th>状态</th>
                  <th>CPU</th>
                  <th>内存</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr
                    key={row.group_id}
                    data-selected={selected.includes(row.group_id)}
                    onClick={() => this.props.onInspect(row)}
                  >
                    <td onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`选择 ${row.group_name}`}
                        checked={selected.includes(row.group_id)}
                        onChange={(event) =>
                          this.setState({
                            selected: event.target.checked
                              ? [...selected, row.group_id]
                              : selected.filter((id) => id !== row.group_id)
                          })
                        }
                      />
                    </td>
                    <td>
                      <div className="table-name">
                        <AppIcon name={row.icon} small />
                        <div>
                          <button
                            type="button"
                            className="text-link"
                            onClick={(event) => {
                              event.stopPropagation();
                              this.props.onInspect(row);
                            }}
                          >
                            {row.group_name}
                          </button>
                          <span>{row.services_num} 个组件</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <StatusDot status={row.status} />
                    </td>
                    <td className="mono">{formatCPU(row.used_cpu)}</td>
                    <td className="mono">{formatMemory(row.used_mem)}</td>
                    <td>
                      <div className="row-actions">
                        <IconButton
                          icon={ArrowUpRight}
                          label={`查看 ${row.group_name} 详情`}
                          onClick={(event) => {
                            event.stopPropagation();
                            this.props.onInspect(row);
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && (
              <FeedbackState
                kind={sampleCount === '0' ? 'empty' : 'filtered'}
                onAction={() =>
                  this.setState({ query: '', status: 'all', sampleCount: 'all' })
                }
              />
            )}
          </div>
        </ListSurface>
        <SpecRule>
          表格行高与容器稳态规范：表头固定 44px、标准单行 56px、抽屉紧凑行 48px、双行实体行 68px（一律垂直居中 `vertical-align: middle`）；页面主表最小内容高度锁定 320px、标准空态高度锁定 280px（弹窗/抽屉内 200px），保证 0 条、1 条与 2 条数据时卡片高度稳定不塌陷。
        </SpecRule>
      </>
    );
  }
}
export class FeedbackExamples extends PureComponent {
  state = { kind: 'loading', tone: 'info', progress: 42, show: true };
  render() {
    return (
      <>
        <ChoiceGroup
          label="反馈状态示例"
          value={this.state.kind}
          onChange={(kind) => this.setState({ kind })}
          items={[
            { value: 'loading', label: '加载中' },
            { value: 'empty', label: '真实空数据' },
            { value: 'filtered', label: '筛选无结果' },
            { value: 'error', label: '请求失败' },
            { value: 'forbidden', label: '权限不足' },
            { value: 'success', label: '完成' }
          ]}
        />
        <div className="feedback-preview">
          <FeedbackState
            kind={this.state.kind}
            onAction={() =>
              this.props.onNotice(
                '反馈组件的操作回调示例；正式接入时由业务页面处理。'
              )
            }
          />
        </div>
        <div className="spec-two-columns catalog-subgrid">
          <div>
            <span className="section-label">内联消息</span>
            <ChoiceGroup
              label="内联提示语义"
              value={this.state.tone}
              onChange={(tone) => this.setState({ tone, show: true })}
              items={[
                { value: 'info', label: '信息' },
                { value: 'success', label: '成功' },
                { value: 'warning', label: '警告' },
                { value: 'danger', label: '错误' }
              ]}
            />
            {this.state.show && (
              <InlineAlert
                tone={this.state.tone}
                title={
                  {
                    info: '配置更新说明',
                    success: '配置已保存',
                    warning: '当前配额接近上限',
                    danger: '配置保存失败'
                  }[this.state.tone]
                }
                onClose={() => this.setState({ show: false })}
              >
                提示说明紧邻相关内容，错误时保留用户输入。
              </InlineAlert>
            )}
            <Button
              size="sm"
              onClick={() =>
                this.props.onNotice('这是一条短暂、非阻塞的操作反馈。')
              }
            >
              触发 Toast
            </Button>
          </div>
          <div>
            <span className="section-label">进度与后台任务</span>
            <div className="progress-caption">
              <span>构建产物上传</span>
              <span className="mono">{this.state.progress}%</span>
            </div>
            <div
              className="catalog-progress"
              role="progressbar"
              aria-label="构建产物上传"
              aria-valuenow={this.state.progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${this.state.progress}%` }} />
            </div>
            <input
              type="range"
              aria-label="调节进度示例"
              min="0"
              max="100"
              value={this.state.progress}
              onChange={(event) =>
                this.setState({ progress: Number(event.target.value) })
              }
            />
            <p className="spec-example-caption">
              有实际百分比时使用确定进度；未知耗时使用加载指示，不展示虚假百分比。
            </p>
          </div>
        </div>
      </>
    );
  }
}
export class OverlayExamples extends PureComponent {
  state = { confirm: false, context: false };
  render() {
    return (
      <>
        <div className="spec-two-columns">
          <div>
            <span className="section-label">轻量辅助与操作菜单</span>
            <div className="catalog-control-row">
              <Tooltip text="复制当前配置；键盘聚焦时也会显示。">
                <IconButton
                  icon={Copy}
                  label="复制配置提示示例"
                  onClick={() => this.props.onNotice('复制操作反馈示例。')}
                />
              </Tooltip>
              <Tooltip text="配置只影响当前组件。">
                <IconButton icon={Info} label="查看配置帮助" />
              </Tooltip>
              <Dropdown
                label="更多操作"
                items={[
                  { label: '查看详情', action: this.props.onInspect },
                  {
                    label: '复制名称',
                    action: () => this.props.onCopy('java-demo')
                  },
                  {
                    label: '删除（示例）',
                    action: () => this.setState({ confirm: true })
                  }
                ]}
              />
              <details className="catalog-popover">
                <summary>
                  字段说明
                  <Info size={13} />
                </summary>
                <div>
                  <strong>CPU 配额</strong>
                  <p>
                    <span className="mono">1000 m = 1 core</span>
                    。保留单位，避免数值含义不清晰。
                  </p>
                </div>
              </details>
            </div>
            <div
              className="context-example"
              onContextMenu={(event) => {
                event.preventDefault();
                this.setState({ context: true });
              }}
            >
              <span>右键此区域，查看对象操作菜单</span>
              <Button
                size="sm"
                onClick={() => this.setState({ context: !this.state.context })}
              >
                键盘／触屏打开
              </Button>
              {this.state.context && (
                <div
                  className="context-inline"
                  role="menu"
                  onKeyDown={(event) => {
                    if (event.key === 'Escape')
                      this.setState({ context: false });
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      this.setState({ context: false });
                      this.props.onInspect();
                    }}
                  >
                    查看 java-demo 详情
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => this.setState({ context: false })}
                  >
                    关闭菜单
                  </button>
                </div>
              )}
            </div>
          </div>
          <div>
            <span className="section-label">危险操作内联确认</span>
            {this.state.confirm ? (
              <InlineConfirm
                title="删除 java-demo？"
                message="确认区域就近呈现，明确对象与影响；此处只演示交互，不执行删除。"
                confirmLabel="确认删除示例"
                onCancel={() => this.setState({ confirm: false })}
                onConfirm={() => {
                  this.setState({ confirm: false });
                  this.props.onNotice('已完成内联确认示例，未删除真实应用。');
                }}
              />
            ) : (
              <div className="catalog-danger-action">
                <span>
                  java-demo <Badge>样例对象</Badge>
                </span>
                <Button
                  variant="danger"
                  icon={Trash2}
                  onClick={() => this.setState({ confirm: true })}
                >
                  删除应用
                </Button>
              </div>
            )}
          </div>
        </div>
        <SpecRule>
          提示不承载关键业务信息。菜单用于短操作；配置放在页内或右侧工作区；不通过层层居中弹窗完成任务。
        </SpecRule>
      </>
    );
  }
}
