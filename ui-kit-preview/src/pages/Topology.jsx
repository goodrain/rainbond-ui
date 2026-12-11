import { formatCPU, formatMemory } from '../lib.mjs';
import React, { PureComponent } from 'react';
import {
  ArrowUpRight,
  Box,
  ChevronDown,
  ExternalLink,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  RotateCcw,
  Waypoints
} from 'lucide-react';
import {
  AppIcon,
  Badge,
  Button,
  IconButton,
  StatusDot
} from '../components/ui';
import { services } from '../data';
import { cx } from '../lib.mjs';

export default class Topology extends PureComponent {
  state = { zoom: 0.9, x: 0, y: 0, dragging: false };
  viewport = React.createRef();
  drag = null;
  componentDidMount() {
    this.fit();
  }
  fit = () => {
    const width = this.viewport.current?.clientWidth || 900;
    this.setState({ zoom: Math.min(0.95, (width - 56) / 800), x: 0, y: 0 });
  };
  startDrag = (event) => {
    if (event.target.closest('button')) return;
    this.drag = {
      x: event.clientX,
      y: event.clientY,
      startX: this.state.x,
      startY: this.state.y
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    this.setState({ dragging: true });
  };
  move = (event) => {
    if (this.drag)
      this.setState({
        x: this.drag.startX + event.clientX - this.drag.x,
        y: this.drag.startY + event.clientY - this.drag.y
      });
  };
  end = () => {
    this.drag = null;
    this.setState({ dragging: false });
  };
  render() {
    const { zoom, x, y, dragging } = this.state;
    return (
      <div className="topology-page">
        <div className="page-heading topology-heading">
          <div>
            <div className="eyebrow">APPLICATION / ARCHITECTURE</div>
            <h1>
              Rainhome-Phase1 <Badge>amd64</Badge>
            </h1>
            <p>
              <StatusDot status="RUNNING" />
              <span className="inline-divider" />
              <span className="mono">4</span> 个组件
              <span className="inline-divider" />
              依赖关系，一目了然。
            </p>
          </div>
          <div className="heading-actions">
            <Button onClick={this.props.onApplication}>应用详情</Button>
            <Button icon={Plus} variant="primary" onClick={this.props.onDeploy}>
              添加组件
            </Button>
          </div>
        </div>
        <div
          className={cx('topology-canvas', dragging && 'is-dragging')}
          ref={this.viewport}
          onPointerDown={this.startDrag}
          onPointerMove={this.move}
          onPointerUp={this.end}
          onPointerCancel={this.end}
        >
          <div className="canvas-label">
            <span className="status-dot" />
            默认集群<span className="mono">rainbond</span>
          </div>
          <div
            className="graph-world"
            style={{ transform: `translate(${x}px, ${y}px) scale(${zoom})` }}
          >
            <svg
              className="graph-edges"
              viewBox="0 0 820 680"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="graph-arrow"
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path
                    d="M0 1L6 3.5L0 6"
                    fill="none"
                    stroke="var(--edge)"
                    strokeWidth="1.2"
                  />
                </marker>
              </defs>
              <path d="M402 205L402 267" markerEnd="url(#graph-arrow)" />
              <path
                d="M402 385C402 427 247 425 247 467"
                markerEnd="url(#graph-arrow)"
              />
              <path
                d="M402 385C402 427 557 425 557 467"
                markerEnd="url(#graph-arrow)"
              />
              <text x="416" y="240">
                HTTP :8080
              </text>
              <text x="252" y="438">
                TCP :5432
              </text>
              <text x="520" y="438">
                TCP :6379
              </text>
            </svg>
            {services.map((service) => (
              <button
                type="button"
                className={cx(
                  'service-node',
                  this.props.selected === service.service_alias && 'selected'
                )}
                style={{ left: service.x, top: service.y }}
                key={service.service_alias}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => this.props.onSelect(service, event)}
              >
                <div className="service-node-name">
                  <AppIcon name={service.icon} small />
                  <strong>{service.service_cname}</strong>
                  <StatusDot status={service.status} compact />
                </div>
                <span className="service-node-image mono">{service.image}</span>
                <div className="service-node-resources mono">
                  <span>{formatCPU(service.used_cpu)}</span>
                  <span>{formatMemory(service.used_mem)}</span>
                  <ArrowUpRight size={12} />
                </div>
              </button>
            ))}
          </div>
          <div className="canvas-bottom">
            <span>
              <MousePointer2 size={13} />
              拖拽平移 · 点击组件查看详情
            </span>
            <div className="canvas-controls">
              <IconButton
                icon={Minus}
                label="缩小拓扑"
                onClick={() =>
                  this.setState({ zoom: Math.max(0.4, zoom - 0.1) })
                }
              />
              <span className="mono">{Math.round(zoom * 100)}%</span>
              <IconButton
                icon={Plus}
                label="放大拓扑"
                onClick={() =>
                  this.setState({ zoom: Math.min(1.6, zoom + 0.1) })
                }
              />
              <span className="control-divider" />
              <IconButton
                icon={Maximize}
                label="重置画布视角"
                onClick={this.fit}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }
}
