import React from 'react';
import { connectTopology, TopologyRuntimeContext } from '../context';

class EdgeCreateOverlay extends React.Component {
  static contextType = TopologyRuntimeContext;

  renderPlusIcons() {
    const { layoutNodes, sourceNodeId, isCreating, nodes } = this.props;
    if (!isCreating || !layoutNodes || layoutNodes.size === 0) return null;
    const filterId = `drop-shadow-${this.context ? this.context.instanceId : 'topo'}`;

    return layoutNodes.map((node, nodeId) => {
      if (nodeId === sourceNodeId) return null;
      const nodeData = nodes ? nodes.get(nodeId) : null;
      if (nodeData && nodeData.get('service_alias') === 'internet') return null;

      const x = node.get('x');
      const y = node.get('y');
      if (x === undefined || y === undefined) return null;

      return (
        <g key={nodeId} transform={`translate(${x},${y - 10})`} pointerEvents="none">
          <circle r="25" fill="rgba(76, 175, 80, 0.15)" stroke="none">
            <animate attributeName="r" values="25;30;25" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.3;0.6;0.3" dur="2s" repeatCount="indefinite" />
          </circle>
          <circle r="20" fill="rgba(76, 175, 80, 0.25)" stroke="none">
            <animate attributeName="r" values="20;23;20" dur="1.5s" repeatCount="indefinite" />
          </circle>
          <circle
            r="18"
            fill="rgba(255, 255, 255, 0.98)"
            stroke="#4CAF50"
            strokeWidth="3"
            filter={`url(#${filterId})`}
          />
          <foreignObject x="-20" y="-20" width="40" height="40" style={{ overflow: 'visible' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '40px',
                height: '40px',
                pointerEvents: 'none'
              }}
            >
              <i
                className="iconfont icon-jiahao"
                style={{
                  fontSize: '36px',
                  lineHeight: '40px',
                  color: '#4CAF50',
                  fontWeight: 'bold',
                  display: 'block'
                }}
              />
            </div>
          </foreignObject>
        </g>
      );
    }).toArray();
  }

  render() {
    const { isCreating, sourcePosition, currentMousePosition } = this.props;
    if (!isCreating) return null;

    const sourceX = sourcePosition.get('x');
    const sourceY = sourcePosition.get('y');
    const targetX = currentMousePosition.get('x');
    const targetY = currentMousePosition.get('y');

    return (
      <g className="edge-create-overlay">
        <line
          x1={sourceX}
          y1={sourceY}
          x2={targetX}
          y2={targetY}
          stroke="#4CAF50"
          strokeWidth="2"
          strokeDasharray="5,5"
          pointerEvents="none"
        />
        <circle cx={sourceX} cy={sourceY} r="5" fill="#4CAF50" pointerEvents="none" />
        {this.renderPlusIcons()}
      </g>
    );
  }
}

export default connectTopology((state, ownProps) => {
  const edgeCreation = state.get('edgeCreation');
  return {
    isCreating: edgeCreation.get('isCreating'),
    sourceNodeId: edgeCreation.get('sourceNodeId'),
    sourcePosition: edgeCreation.get('sourcePosition'),
    currentMousePosition: edgeCreation.get('currentMousePosition'),
    layoutNodes: ownProps.selectors.layoutNodesSelector(state),
    nodes: state.get('nodes')
  };
})(EdgeCreateOverlay);
