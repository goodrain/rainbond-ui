import React from 'react';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { graphExceedsComplexityThreshSelector } from '../store/selectors';
import { showEdgeContextMenu } from '../store/actions';
import NodesChartEdges from './NodesChartEdges';
import NodesChartNodes from './NodesChartNodes';

class NodesChartElements extends React.Component {
  static contextType = TopologyRuntimeContext;

  renderCustomEdgesVisual() {
    const { customEdges, layoutNodes, selectedEdgeId } = this.props;
    if (!customEdges || customEdges.size === 0) return null;

    return customEdges.map((edge, edgeId) => {
      const sourceNode = layoutNodes.get(edge.get('source'));
      const targetNode = layoutNodes.get(edge.get('target'));
      if (!sourceNode || !targetNode) return null;
      const sourceX = sourceNode.get('x');
      const sourceY = sourceNode.get('y');
      const targetX = targetNode.get('x');
      const targetY = targetNode.get('y');
      if (sourceX === undefined || sourceY === undefined || targetX === undefined || targetY === undefined) {
        return null;
      }

      const path = `M${sourceX},${sourceY}L${targetX},${targetY}`;
      const isSelected = edgeId === selectedEdgeId;
      const edgeColor = isSelected ? '#FF5722' : '#2196F3';
      const edgeWidth = isSelected ? '3' : '2';

      return (
        <g key={edgeId} className="custom-edge-visual">
          <path d={path} stroke={edgeColor} strokeWidth={edgeWidth} fill="none" pointerEvents="none" />
          {isSelected && (
            <g>
              <circle cx={sourceX} cy={sourceY} r="4" fill={edgeColor} pointerEvents="none" />
              <circle cx={targetX} cy={targetY} r="4" fill={edgeColor} pointerEvents="none" />
            </g>
          )}
        </g>
      );
    }).toArray();
  }

  renderCustomEdgesInteractive() {
    const { customEdges, layoutNodes, onEdgeContextMenu } = this.props;
    const runtime = this.context;
    if (!runtime || runtime.mode !== 'application' || !customEdges || customEdges.size === 0) {
      return null;
    }

    return customEdges.map((edge, edgeId) => {
      const sourceNode = layoutNodes.get(edge.get('source'));
      const targetNode = layoutNodes.get(edge.get('target'));
      if (!sourceNode || !targetNode) return null;
      const sourceX = sourceNode.get('x');
      const sourceY = sourceNode.get('y');
      const targetX = targetNode.get('x');
      const targetY = targetNode.get('y');
      if (sourceX === undefined || sourceY === undefined || targetX === undefined || targetY === undefined) {
        return null;
      }

      const path = `M${sourceX},${sourceY}L${targetX},${targetY}`;
      return (
        <path
          key={edgeId}
          className="custom-edge-interactive"
          d={path}
          stroke="transparent"
          strokeWidth="20"
          fill="none"
          style={{ cursor: 'pointer' }}
          onContextMenu={e => {
            e.preventDefault();
            e.stopPropagation();
            const position = runtime.getPointFromClient(e.clientX, e.clientY);
            onEdgeContextMenu(edgeId, position);
          }}
        />
      );
    }).toArray();
  }

  render() {
    const { layoutNodes, layoutEdges, selectedScale, isAnimated } = this.props;
    return (
      <g className="nodes-chart-elements">
        <NodesChartEdges layoutEdges={layoutEdges} selectedScale={selectedScale} isAnimated={isAnimated} />
        {this.renderCustomEdgesVisual()}
        <NodesChartNodes layoutNodes={layoutNodes} selectedScale={selectedScale} isAnimated={isAnimated} />
        {this.renderCustomEdgesInteractive()}
      </g>
    );
  }
}

export default connectTopology(
  (state, ownProps) => ({
    layoutNodes: ownProps.selectors.layoutNodesSelector(state),
    layoutEdges: ownProps.selectors.layoutEdgesSelector(state),
    selectedScale: ownProps.selectors.selectedScaleSelector(state),
    isAnimated: !graphExceedsComplexityThreshSelector(state),
    customEdges: state.get('customEdges'),
    selectedEdgeId: state.get('selectedEdgeId')
  }),
  dispatch => ({
    onEdgeContextMenu: (edgeId, position) => dispatch(showEdgeContextMenu(edgeId, position))
  })
)(NodesChartElements);
