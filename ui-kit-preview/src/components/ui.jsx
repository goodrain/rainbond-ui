import React, { PureComponent } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Code2,
  Copy,
  Database,
  Box,
  FileCode2,
  Globe2,
  Layers2,
  Loader2,
  MoreHorizontal,
  Search,
  Terminal,
  Workflow,
  X
} from 'lucide-react';
import { nextEnabledTab } from '../tab-navigation.mjs';
import { cx, statusMeta } from '../lib.mjs';

const iconMap = {
  code: Code2,
  database: Database,
  box: Box,
  globe: Globe2,
  layers: Layers2,
  file: FileCode2,
  workflow: Workflow,
  terminal: Terminal
};
export class AppIcon extends PureComponent {
  render() {
    const Icon = iconMap[this.props.name] || Box;
    return (
      <span
        className={cx(
          'app-icon',
          this.props.small && 'small',
          `icon-${this.props.name || 'box'}`
        )}
      >
        <Icon size={this.props.small ? 16 : 21} strokeWidth={1.6} />
      </span>
    );
  }
}
export class Button extends PureComponent {
  render() {
    const {
      children,
      variant = 'secondary',
      size,
      icon: Icon,
      className,
      loading,
      ...props
    } = this.props;
    return (
      <button
        type="button"
        className={cx(
          'btn',
          `btn-${variant}`,
          size && `btn-${size}`,
          className
        )}
        {...props}
        disabled={props.disabled || loading}
      >
        {loading ? (
          <Loader2 size={15} className="spin" />
        ) : (
          Icon && <Icon size={15} strokeWidth={1.7} />
        )}
        {children}
      </button>
    );
  }
}
export class IconButton extends PureComponent {
  render() {
    const { icon: Icon, label, className, ...props } = this.props;
    return (
      <button
        type="button"
        title={label}
        aria-label={label}
        className={cx('icon-button', className)}
        {...props}
      >
        <Icon size={17} strokeWidth={1.6} />
      </button>
    );
  }
}
export class StatusDot extends PureComponent {
  render() {
    const { label, tone } = statusMeta(this.props.status);
    return (
      <span className={cx('status', `status-${tone}`)}>
        <span
          className={cx(
            'status-dot',
            this.props.status === 'STARTING' && 'pulse'
          )}
        />
        {this.props.compact ? null : label}
      </span>
    );
  }
}
export class TechnicalValue extends PureComponent {
  render() {
    return (
      <span className={cx('mono', this.props.className)}>
        {this.props.children}
      </span>
    );
  }
}
export class Badge extends PureComponent {
  render() {
    return (
      <span
        className={cx('badge', this.props.tone && `badge-${this.props.tone}`)}
      >
        {this.props.children}
      </span>
    );
  }
}
export class Tabs extends PureComponent {
  container = React.createRef();
  componentDidMount() {
    this.reveal();
  }
  componentDidUpdate() {
    this.reveal();
  }
  reveal() {
    const nav = this.container.current;
    const current = nav?.querySelector('[aria-selected="true"]');
    if (!current) return;
    const bounds = nav.getBoundingClientRect();
    const active = current.getBoundingClientRect();
    if (active.left < bounds.left) nav.scrollLeft -= bounds.left - active.left;
    if (active.right > bounds.right)
      nav.scrollLeft += active.right - bounds.right;
  }
  render() {
    const {
      items,
      value,
      onChange,
      label = '局部视图',
      segmented,
      variant,
      idPrefix
    } = this.props;
    return (
      <div
        ref={this.container}
        className={cx(
          'tabs',
          `tabs-${variant || (segmented ? 'secondary' : 'primary')}`,
          (segmented || variant === 'secondary') && 'segmented'
        )}
        role="tablist"
        aria-label={label}
        onKeyDown={(event) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key))
            return;
          event.preventDefault();
          event.stopPropagation();
          const next = nextEnabledTab(items, value, event.key);
          if (!next) return;
          onChange(next.value);
          requestAnimationFrame(() =>
            this.container.current
              ?.querySelector(`[data-tab="${next.value}"]`)
              ?.focus()
          );
        }}
      >
        {items.map((item) => (
          <button
            type="button"
            role="tab"
            id={idPrefix ? `${idPrefix}-tab-${item.value}` : undefined}
            aria-controls={
              idPrefix && !item.disabled
                ? `${idPrefix}-panel-${item.value}`
                : undefined
            }
            disabled={item.disabled}
            tabIndex={value === item.value ? 0 : -1}
            aria-selected={value === item.value}
            data-tab={item.value}
            key={item.value}
            onClick={() => onChange(item.value)}
          >
            {item.label}
            {item.count != null && (
              <span className="tab-count mono">{item.count}</span>
            )}
          </button>
        ))}
      </div>
    );
  }
}
export class Field extends PureComponent {
  render() {
    const { id, label, help, error, children, optional } = this.props;
    return (
      <div className="field">
        <label htmlFor={id}>
          {label}
          {optional && <span className="muted font-normal">可选</span>}
        </label>
        {children}
        {error ? (
          <p id={`${id}-error`} className="field-error" role="alert">
            {error}
          </p>
        ) : (
          help && <p className="field-help">{help}</p>
        )}
      </div>
    );
  }
}
export class SearchInput extends PureComponent {
  render() {
    return (
      <div className="search-input">
        <Search size={15} />
        <input
          aria-label={this.props.label || '搜索应用'}
          placeholder={this.props.placeholder || '搜索应用…'}
          value={this.props.value}
          onChange={this.props.onChange}
        />
        {this.props.value && (
          <button
            type="button"
            aria-label="清空搜索"
            onClick={this.props.onClear}
          >
            <X size={13} />
          </button>
        )}
      </div>
    );
  }
}
export class PanelHeader extends PureComponent {
  render() {
    return (
      <div className="panel-header">
        <div className="panel-context">
          <span className="mini-dot" />
          {this.props.title}
        </div>
        <div className="flex items-center gap-1">
          {this.props.children}
          <IconButton
            icon={X}
            label="关闭右侧工作区"
            onClick={this.props.onClose}
          />
        </div>
      </div>
    );
  }
}
export class InlineConfirm extends PureComponent {
  render() {
    return (
      <div className="inline-confirm" role="alert">
        <strong>{this.props.title || '有未保存的更改'}</strong>
        <p>{this.props.message || '保存当前更改，或放弃更改后继续。'}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={this.props.onCancel}>
            继续编辑
          </Button>
          <Button size="sm" variant="primary" onClick={this.props.onConfirm}>
            {this.props.confirmLabel || '放弃并继续'}
          </Button>
        </div>
      </div>
    );
  }
}
export class MiniChart extends PureComponent {
  render() {
    const points = this.props.values
      .map((v, i) => `${i * 6},${21 - v}`)
      .join(' ');
    return (
      <svg
        className={cx('mini-chart', this.props.tone)}
        viewBox="0 0 66 24"
        aria-hidden="true"
      >
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    );
  }
}
export class Breadcrumb extends PureComponent {
  render() {
    return (
      <div className="local-context">
        <span className="tiny-square" />
        {this.props.children}
      </div>
    );
  }
}
export class Dropdown extends PureComponent {
  state = { open: false };
  root = React.createRef();
  componentDidMount() {
    document.addEventListener('pointerdown', this.dismiss);
  }
  componentWillUnmount() {
    document.removeEventListener('pointerdown', this.dismiss);
  }
  dismiss = (event) => {
    if (!this.root.current?.contains(event.target))
      this.setState({ open: false });
  };
  render() {
    return (
      <div
        ref={this.root}
        className="dropdown"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            this.setState({ open: false });
            this.root.current?.querySelector('button')?.focus();
          }
        }}
      >
        <button
          type="button"
          className={this.props.iconOnly ? 'icon-button' : 'dropdown-trigger'}
          aria-label={this.props.label}
          aria-expanded={this.state.open}
          onClick={(event) => {
            event.stopPropagation();
            this.setState(({ open }) => ({ open: !open }));
          }}
        >
          {this.props.iconOnly ? (
            <MoreHorizontal size={17} />
          ) : (
            <>
              {this.props.label}
              <ChevronDown size={13} />
            </>
          )}
        </button>
        {this.state.open && (
          <div className="dropdown-menu" role="menu">
            {this.props.items.map((item) => (
              <button
                role="menuitem"
                type="button"
                key={item.label}
                onClick={(event) => {
                  event.stopPropagation();
                  this.setState({ open: false });
                  item.action();
                }}
              >
                {item.icon && <item.icon size={14} />}
                {item.label}
                {item.checked && <Check size={13} className="ml-auto" />}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
}

export class ListSurface extends PureComponent {
  render() {
    const {
      title,
      count,
      toolbar,
      footer,
      children,
      label = '资源列表'
    } = this.props;
    return (
      <section className="list-surface" aria-label={label}>
        {title && (
          <div className="list-surface-heading">
            <h3>{title}</h3>
            {count != null && <Badge>{count}</Badge>}
            <span>名称与状态 · 资源配额 · 对象操作</span>
          </div>
        )}
        {toolbar && <div className="list-surface-toolbar">{toolbar}</div>}
        <div className="list-surface-content">{children}</div>
        {footer && <div className="list-surface-footer">{footer}</div>}
      </section>
    );
  }
}
