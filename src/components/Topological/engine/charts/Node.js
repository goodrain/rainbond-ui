import React from 'react';
import classnames from 'classnames';
import { NODE_BASE_SIZE } from '../constants';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { clickNode, enterNode, leaveNode, showNodeContextMenu, finishEdgeCreate } from '../store/actions';
import { getStatusColor } from '../utils/color-utils';
import NodeShapeStack from './NodeShapeStack';
import {
  NodeShapeCircle,
  NodeShapeCloud,
  NodeShapeHeptagon,
  NodeShapeHexagon,
  NodeShapeSquare
} from './NodeShapes';

const labelWidth = 1.2 * NODE_BASE_SIZE;
const nodeShapes = {
  circle: NodeShapeCircle,
  hexagon: NodeShapeHexagon,
  heptagon: NodeShapeHeptagon,
  square: NodeShapeSquare,
  cloud: NodeShapeCloud
};

function renderNodeShape(props, instanceId) {
  const Shape = nodeShapes[props.shape];
  if (!Shape) {
    throw new Error(`Unknown shape: ${props.shape}!`);
  }
  const shapeProps = {
    id: props.id,
    instanceId,
    highlighted: props.highlighted,
    color: props.color,
    metric: props.metric,
    isVirtualMachine: props.isVirtualMachine,
    contrastMode: props.contrastMode
  };
  if (props.stack) {
    return <NodeShapeStack {...shapeProps} shape={Shape} stackNum={props.stackNum} />;
  }
  return <Shape {...shapeProps} />;
}

class Node extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props, context) {
    super(props, context);
    this.state = { hovered: false };
    this.handleMouseClick = this.handleMouseClick.bind(this);
    this.handleMouseEnter = this.handleMouseEnter.bind(this);
    this.handleMouseLeave = this.handleMouseLeave.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.saveShapeRef = this.saveShapeRef.bind(this);
  }

  saveShapeRef(ref) {
    this.shapeRef = ref;
  }

  handleMouseClick(ev) {
    const { edgeCreation } = this.props;
    const runtime = this.context;

    if (runtime && runtime.mode === 'application' && edgeCreation && edgeCreation.get('isCreating')) {
      ev.stopPropagation();
      const targetPosition = runtime.getPointFromClient(ev.clientX, ev.clientY);
      this.props.finishEdgeCreate(this.props.id, targetPosition);
      return;
    }

    ev.stopPropagation();
    const originRect = this.shapeRef ? this.shapeRef.getBoundingClientRect() : null;
    this.props.clickNode(this.props.id, this.props.label, originRect, this.props.serviceAlias);
  }

  handleMouseEnter() {
    this.props.enterNode(this.props.id);
    this.setState({ hovered: true });
  }

  handleMouseLeave() {
    this.props.leaveNode(this.props.id);
    this.setState({ hovered: false });
  }

  handleContextMenu(ev) {
    const runtime = this.context;
    if (!runtime || runtime.mode !== 'application') {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();

    if (this.props.serviceAlias === 'internet') {
      return;
    }

    const position = runtime.getPointFromClient(ev.clientX, ev.clientY);
    this.props.showNodeContextMenu(this.props.id, this.props.label, position);
  }

  render() {
    const {
      focused,
      highlighted,
      pseudo,
      rank,
      label,
      labelMinor,
      transform,
      id,
      metric,
      shape,
      stack,
      stackNum,
      isVirtualMachine,
      contrastMode
    } = this.props;
    const { hovered } = this.state;
    const runtime = this.context;
    const instanceId = runtime ? runtime.instanceId : 'topo';

    const color = getStatusColor(rank);
    const truncate = !focused && !hovered;
    const labelOffsetY = 28;

    const nodeClassName = classnames('node', { highlighted, hovered, pseudo });
    const labelClassName = classnames('node-label', { truncate });
    const labelMinorClassName = classnames('node-label-minor', { truncate });

    const mouseEvents = {
      onClick: this.handleMouseClick,
      onMouseEnter: this.handleMouseEnter,
      onMouseLeave: this.handleMouseLeave,
      onContextMenu: this.handleContextMenu
    };

    return (
      <g className={nodeClassName} transform={transform}>
        <foreignObject
          className="node-labels-container"
          y={labelOffsetY}
          x={-0.5 * labelWidth}
          width={labelWidth}
          height="5em"
        >
          <div className="node-label-wrapper" {...mouseEvents}>
            <div className={labelClassName}>
              <span>{label}</span>
            </div>
            {labelMinor && (
              <div className={labelMinorClassName}>
                <span>{labelMinor}</span>
              </div>
            )}
          </div>
        </foreignObject>

        <g {...mouseEvents} ref={this.saveShapeRef} style={{ pointerEvents: 'bounding-box' }}>
          {renderNodeShape(
            {
              id,
              shape,
              stack,
              stackNum,
              highlighted,
              color,
              metric,
              isVirtualMachine: runtime && runtime.mode === 'application' ? isVirtualMachine : false,
              contrastMode
            },
            instanceId
          )}
        </g>
      </g>
    );
  }
}

function mapStateToProps(state, ownProps) {
  const serviceSource = state.getIn(['nodes', ownProps.id, 'service_source']);
  return {
    isVirtualMachine: serviceSource === 'vm_run' || serviceSource === 'vm',
    contrastMode: state.get('contrastMode'),
    edgeCreation: state.get('edgeCreation')
  };
}

export default connectTopology(mapStateToProps, {
  clickNode,
  enterNode,
  leaveNode,
  showNodeContextMenu,
  finishEdgeCreate
})(Node);
