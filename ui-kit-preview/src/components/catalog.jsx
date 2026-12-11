import React, { PureComponent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  FileUp,
  Info,
  LockKeyhole,
  Search,
  X
} from 'lucide-react';
import { Button, IconButton } from './ui';
import { cx } from '../lib.mjs';

export class SpecSection extends PureComponent {
  state = { open: this.props.defaultOpen !== false };

  render() {
    const Icon = this.props.icon;
    const { collapsible, action } = this.props;
    const isOpen = collapsible ? this.state.open : true;

    return (
      <section
        className={cx(
          'spec-section catalog-section ds-island-block',
          collapsible && !isOpen && 'is-collapsed'
        )}
        id={this.props.id}
      >
        {collapsible ? (
          <button
            type="button"
            className="ds-island-head ds-island-head-btn"
            aria-expanded={isOpen}
            onClick={() => this.setState({ open: !isOpen })}
          >
            <div className="ds-island-title-wrap">
              {Icon && (
                <span className="ds-island-icon" aria-hidden="true">
                  <Icon size={17} strokeWidth={1.75} />
                </span>
              )}
              <div>
                <h2>{this.props.title}</h2>
                {this.props.note && (
                  <p className="ds-island-subtitle">{this.props.note}</p>
                )}
              </div>
            </div>
            <ChevronDown
              size={18}
              className={cx('ds-acc-chevron', isOpen && 'is-open')}
            />
          </button>
        ) : (
          <div className="ds-island-head">
            <div className="ds-island-title-wrap">
              {Icon && (
                <span className="ds-island-icon" aria-hidden="true">
                  <Icon size={17} strokeWidth={1.75} />
                </span>
              )}
              <div>
                <h2>{this.props.title}</h2>
                {this.props.note && (
                  <p className="ds-island-subtitle">{this.props.note}</p>
                )}
              </div>
            </div>
            {action && <div className="ds-island-action">{action}</div>}
          </div>
        )}
        {isOpen && <div className="ds-island-body">{this.props.children}</div>}
      </section>
    );
  }
}
export class SpecRule extends PureComponent {
  render() {
    return (
      <p className="spec-rule">
        <Info size={13} />
        {this.props.children}
      </p>
    );
  }
}
export class Toggle extends PureComponent {
  render() {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={this.props.checked}
        disabled={this.props.disabled}
        aria-label={this.props.label}
        className="catalog-toggle"
        onClick={() => this.props.onChange(!this.props.checked)}
      >
        <span />
      </button>
    );
  }
}
export class ChoiceGroup extends PureComponent {
  render() {
    return (
      <div
        className="choice-group"
        role="radiogroup"
        aria-label={this.props.label}
      >
        {this.props.items.map((item, index) => (
          <button
            type="button"
            key={item.value}
            role="radio"
            aria-checked={this.props.value === item.value}
            tabIndex={this.props.value === item.value ? 0 : -1}
            onKeyDown={(event) => {
              if (['ArrowRight', 'ArrowLeft'].includes(event.key)) {
                event.preventDefault();
                const next =
                  this.props.items[
                    (index +
                      (event.key === 'ArrowRight'
                        ? 1
                        : this.props.items.length - 1)) %
                      this.props.items.length
                  ];
                this.props.onChange(next.value);
                const group = event.currentTarget.parentElement;
                requestAnimationFrame(() =>
                  group?.querySelector('[aria-checked="true"]')?.focus()
                );
              }
            }}
            onClick={() => this.props.onChange(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>
    );
  }
}
export class InlineAlert extends PureComponent {
  render() {
    const icons = {
      info: Info,
      success: CheckCircle2,
      warning: AlertCircle,
      danger: AlertCircle
    };
    const Icon = icons[this.props.tone] || Info;
    return (
      <div
        className={cx('catalog-alert', `alert-${this.props.tone || 'info'}`)}
        role={this.props.tone === 'danger' ? 'alert' : 'status'}
      >
        <Icon size={16} />
        <div>
          <strong>{this.props.title}</strong>
          {this.props.children && <p>{this.props.children}</p>}
        </div>
        {this.props.onClose && (
          <IconButton
            icon={X}
            label="关闭内联提示"
            onClick={this.props.onClose}
          />
        )}
      </div>
    );
  }
}
export class FeedbackState extends PureComponent {
  render() {
    const kind = this.props.kind;
    if (kind === 'loading')
      return (
        <div className="catalog-loading" role="status" aria-label="数据加载中">
          {[1, 2, 3].map((i) => (
            <div className="catalog-loading-row" key={i}>
              <span className="skeleton" />
              <span className="skeleton" />
              <span className="skeleton" />
            </div>
          ))}
          <p>正在读取应用列表…</p>
        </div>
      );
    const content =
      {
        empty: [
          FileUp,
          '还没有部署应用',
          '连接源码或镜像，开始第一次交付。',
          '部署第一个应用'
        ],
        filtered: [
          Search,
          '没有匹配的结果',
          '试试其他关键词，或清除当前筛选。',
          '清除筛选'
        ],
        error: [
          AlertCircle,
          '应用暂时未能加载',
          '保留当前筛选和输入，重试无需从头开始。',
          '重新加载'
        ],
        forbidden: [
          LockKeyhole,
          '当前角色没有查看权限',
          '联系工作空间管理员申请相应权限。',
          '查看权限说明'
        ],
        success: [
          CheckCircle2,
          '配置已保存',
          '你的修改已保存，接下来可以继续工作。',
          '返回应用'
        ]
      }[kind] || [];
    const [Icon, title, description, action] = content;
    return (
      <div className={`feedback-state catalog-feedback feedback-${kind}`}>
        <Icon size={27} strokeWidth={1.4} />
        <h3>{title}</h3>
        <p>{description}</p>
        <Button onClick={this.props.onAction}>{action}</Button>
      </div>
    );
  }
}
export class Tooltip extends PureComponent {
  state = { open: false };
  render() {
    return (
      <span
        className="catalog-tooltip"
        onMouseEnter={() => this.setState({ open: true })}
        onMouseLeave={() => this.setState({ open: false })}
        onFocus={() => this.setState({ open: true })}
        onBlur={() => this.setState({ open: false })}
        onKeyDown={(event) => {
          if (event.key === 'Escape') this.setState({ open: false });
        }}
      >
        {this.props.children}
        {this.state.open && (
          <span className="tooltip-bubble" role="tooltip">
            {this.props.text}
          </span>
        )}
      </span>
    );
  }
}
export class FileDrop extends PureComponent {
  state = { name: '', dragging: false, error: '' };
  input = React.createRef();
  accept = (file) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.setState({ error: '示例限制文件大小为 2 MB。' });
      return;
    }
    this.setState({ name: file.name, error: '' });
  };
  render() {
    return (
      <div>
        <button
          type="button"
          className={cx('file-drop', this.state.dragging && 'dragging')}
          onClick={() => this.input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            this.setState({ dragging: true });
          }}
          onDragLeave={() => this.setState({ dragging: false })}
          onDrop={(event) => {
            event.preventDefault();
            this.setState({ dragging: false });
            this.accept(event.dataTransfer.files[0]);
          }}
        >
          <FileUp size={20} />
          <strong>{this.state.name || '选择或拖入配置文件'}</strong>
          <span>仅本地展示文件名，不上传 · 最大 2 MB</span>
        </button>
        <input
          type="file"
          ref={this.input}
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => this.accept(event.target.files[0])}
        />
        {this.state.error && (
          <p className="field-error" role="alert">
            {this.state.error}
          </p>
        )}
      </div>
    );
  }
}
