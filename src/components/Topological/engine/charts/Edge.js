import React from 'react';
import classNames from 'classnames';
import { NODE_BASE_SIZE } from '../constants';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { enterEdge, leaveEdge, setMonitorData, showEdgeContextMenu } from '../store/actions';

class Points extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props) {
    super(props);
    this.saveRef = this.saveRef.bind(this);
    this.points = [];
    this.state = { show: false };

    const monitor = this.props.monitor || [];
    this.maxTime = 0;
    this.minTime = 1000000;
    this.maxRequest = 0;
    this.minRequest = 10000;
    this.time = this.props.data.response_time;
    this.request = this.props.data.throughput_rate;

    for (let i = 0; i < monitor.length; i += 1) {
      const item = monitor[i] && monitor[i].data;
      if (!item) continue;
      if (item.response_time > this.maxTime) this.maxTime = item.response_time;
      if (item.response_time > 0 && item.response_time < this.minTime) this.minTime = item.response_time;
      if (item.throughput_rate > this.maxRequest) this.maxRequest = item.throughput_rate;
      if (item.throughput_rate > 0 && item.throughput_rate < this.minRequest) this.minRequest = item.throughput_rate;
    }

    this.middleTime = this.minTime + (this.maxTime - this.minTime) / 2;
    this.middleRequest = this.minRequest + (this.maxRequest - this.minRequest) / 2;
    this.vdist = 300;
  }

  componentDidMount() {
    this.mounted = true;
    const runtime = this.context;
    const schedule = runtime ? runtime.setTimeout : window.setTimeout.bind(window);
    schedule(() => {
      if (!this.mounted) return;
      this.setState({ show: true }, () => {
        this.addPoint();
      });
    }, 3000);
  }

  componentWillUnmount() {
    this.mounted = false;
    this.removeAllPoint();
  }

  saveRef(ref) {
    this.ref = ref;
  }

  removeAllPoint() {
    for (let i = 0; i < this.points.length; i += 1) {
      if (this.points[i].circle.parentNode) {
        this.points[i].circle.parentNode.removeChild(this.points[i].circle);
      }
    }
    this.points = [];
  }

  removePoint() {
    const time = Date.now();
    for (let i = 0; i < this.points.length; i += 1) {
      const t = Number(this.points[i].circle.getAttribute('time'));
      if (time - t > 25000) {
        if (this.points[i].circle.parentNode) {
          this.points[i].circle.parentNode.removeChild(this.points[i].circle);
        }
        this.points.splice(i, 1);
        i -= 1;
      }
    }
  }

  getTime() {
    const points = this.props.points || [];
    if (points.length > 1) {
      const startPoint = points[0];
      const endPoint = points[points.length - 1];
      const dist = Math.sqrt(
        (endPoint.x - startPoint.x) ** 2 + (endPoint.y - startPoint.y) ** 2
      );
      const computedDist = dist / this.vdist;
      const ratio = this.middleTime ? this.time / this.middleTime : 1;
      return (5 * ratio * computedDist) + 1.5;
    }
    return 5;
  }

  getDelayTime() {
    const points = this.props.points || [];
    if (points.length < 2) return 1000;
    const startPoint = points[0];
    const endPoint = points[points.length - 1];
    const length = Math.sqrt(
      (endPoint.x - startPoint.x) ** 2 + (endPoint.y - startPoint.y) ** 2
    );
    if (!length || !this.request) return 1000;
    const durationMs = this.getTime() * 1000;
    const dist = 80;
    const cRequest = this.middleRequest / this.request;
    const cDist = cRequest * dist;
    let r = (cDist / length) * durationMs;
    if (r > 5000) r = 5000;
    if (r < 200) r = 200;
    return r;
  }

  addPoint() {
    if (!this.mounted || !this.ref) return;
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '0');
    circle.setAttribute('cy', '0');
    circle.setAttribute('r', '5');
    circle.setAttribute('time', String(Date.now()));
    circle.setAttribute('style', 'stroke:none;fill:rgba(51, 153, 51, 0.5);');

    const animate = document.createElementNS('http://www.w3.org/2000/svg', 'animateMotion');
    animate.setAttribute('path', this.props.path);
    animate.setAttribute('dur', `${this.getTime()}s`);

    this.points.push({ circle, animate });
    this.ref.appendChild(circle);
    circle.appendChild(animate);
    if (typeof animate.beginElement === 'function') {
      animate.beginElement();
    }

    const runtime = this.context;
    const schedule = runtime ? runtime.setTimeout : window.setTimeout.bind(window);
    schedule(() => {
      this.addPoint();
      this.removePoint();
    }, this.getDelayTime());
  }

  render() {
    if (!this.state.show) {
      return null;
    }
    return <g ref={this.saveRef} />;
  }
}

class Edge extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props, context) {
    super(props, context);
    this.handleMouseEnter = this.handleMouseEnter.bind(this);
    this.handleMouseLeave = this.handleMouseLeave.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
  }

  getMonitorData() {
    const { target, nodes, nodeMonitorData } = this.props;
    const nodesObj = nodes ? nodes.toJSON() : {};
    const monitor = nodeMonitorData ? nodeMonitorData.toJSON() : [];
    const node = nodesObj[target];
    if (node) {
      const serviceAlias = node.service_alias;
      for (let i = 0; i < monitor.length; i += 1) {
        if (monitor[i] && monitor[i].service_name === serviceAlias) {
          return monitor[i].data;
        }
      }
    }
    return null;
  }

  handleMouseEnter(ev) {
    const runtime = this.context;
    const monitorData = this.getMonitorData();
    this.props.enterEdge(ev.currentTarget.id);
    if (monitorData && monitorData.throughput_rate && runtime) {
      const point = runtime.getPointFromClient(ev.clientX, ev.clientY);
      this.props.setMonitorData({ left: point.x, top: point.y, data: monitorData });
    }
  }

  handleMouseLeave(ev) {
    this.props.leaveEdge(ev.currentTarget.id);
    this.props.setMonitorData(null);
  }

  handleContextMenu(ev) {
    const runtime = this.context;
    if (!runtime || runtime.mode !== 'application') {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    const position = runtime.getPointFromClient(ev.clientX, ev.clientY);
    this.props.showEdgeContextMenu(this.props.id, position);
  }

  render() {
    const {
      id,
      path,
      highlighted,
      blurred,
      focused,
      scale,
      source,
      target,
      points,
      selectedNodeId,
      selectedEdgeId,
      nodes,
      nodeMonitorData
    } = this.props;
    const runtime = this.context;
    const isApplication = !runtime || runtime.mode === 'application';
    const markerId = `end-arrow-${runtime ? runtime.instanceId : 'topo'}`;
    const isSelected = isApplication && selectedEdgeId === id;
    const className = classNames('edge', { highlighted, blurred, focused, selected: isSelected });
    const thickness = scale * 0.01 * NODE_BASE_SIZE;
    const strokeWidth = focused ? thickness * 3 : thickness;
    const shouldRenderMarker = (focused || highlighted || isSelected) && source !== target;
    const nodesObj = nodes ? nodes.toJSON() : {};
    const nodeData = nodesObj[target];
    const monitor = nodeMonitorData ? nodeMonitorData.toJSON() : [];
    const monitorData = this.getMonitorData();

    const shadowStyle = isSelected
      ? { strokeWidth: 10 * strokeWidth, stroke: '#00b4ff', strokeOpacity: 0.4 }
      : { strokeWidth: 10 * strokeWidth };
    const linkStyle = isSelected
      ? { strokeWidth: strokeWidth * 1.5, stroke: '#00b4ff' }
      : { strokeWidth };

    return (
      <g
        id={id}
        className={className}
        onMouseEnter={this.handleMouseEnter}
        onMouseLeave={this.handleMouseLeave}
        onContextMenu={isApplication ? this.handleContextMenu : undefined}
      >
        {nodeData && nodeData.lineTip && points && points.length > 0 && (
          <foreignObject
            x={points[0].x}
            y={points[0].y}
            width="200"
            height="100"
            style={{ overflow: 'visible', pointerEvents: 'none' }}
          >
            <span
              style={{
                borderRadius: '6px',
                border: '1px solid #dedece',
                padding: '10px 20px',
                zIndex: 9999,
                background: '#fff'
              }}
            >
              {nodeData.lineTip}
            </span>
          </foreignObject>
        )}

        <path className="shadow" d={path} style={shadowStyle} />
        <path
          className="link"
          d={path}
          markerEnd={shouldRenderMarker ? `url(#${markerId})` : null}
          style={linkStyle}
        />
        {!selectedNodeId && monitorData && monitorData.throughput_rate && (
          <Points
            monitor={monitor}
            data={monitorData}
            target={target}
            nodes={nodes}
            points={points}
            path={path}
          />
        )}
      </g>
    );
  }
}

export default connectTopology(
  state => ({
    contrastMode: state.get('contrastMode'),
    nodes: state.get('nodes'),
    selectedNodeId: state.get('selectedNodeId'),
    selectedEdgeId: state.get('selectedEdgeId'),
    nodeMonitorData: state.get('nodeMonitorData')
  }),
  {
    enterEdge,
    leaveEdge,
    setMonitorData,
    showEdgeContextMenu
  }
)(Edge);
