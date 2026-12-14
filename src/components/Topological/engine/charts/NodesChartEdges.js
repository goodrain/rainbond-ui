import React from 'react';
import { connectTopology } from '../context';
import { hasSelectedNode as hasSelectedNodeFn } from '../utils/topology-utils';
import EdgeContainer from './EdgeContainer';

class NodesChartEdges extends React.Component {
  constructor(props) {
    super(props);
    this.decorateEdge = this.decorateEdge.bind(this);
  }

  decorateEdge(edge) {
    const { selectedNodeId, hasSelectedNode, highlightedEdgeIds, selectedScale } = this.props;
    const id = edge.get('id');
    const sourceSelected = selectedNodeId === edge.get('source');
    const targetSelected = selectedNodeId === edge.get('target');
    const highlighted = highlightedEdgeIds.has(id);
    const focused = hasSelectedNode && (sourceSelected || targetSelected);
    const otherNodesSelected = hasSelectedNode && !sourceSelected && !targetSelected;
    const blurred = !highlighted && !focused && otherNodesSelected;
    const scale = focused ? selectedScale : 1;
    return edge.merge({ highlighted, focused, blurred, scale });
  }

  render() {
    const { layoutEdges, isAnimated } = this.props;
    const edgesToRender = layoutEdges.toIndexedSeq().map(this.decorateEdge);

    return (
      <g className="nodes-chart-edges">
        {edgesToRender.map(edge => (
          <EdgeContainer
            key={edge.get('id')}
            id={edge.get('id')}
            source={edge.get('source')}
            target={edge.get('target')}
            waypoints={edge.get('points')}
            highlighted={edge.get('highlighted')}
            focused={edge.get('focused')}
            blurred={edge.get('blurred')}
            scale={edge.get('scale')}
            isAnimated={isAnimated}
          />
        ))}
      </g>
    );
  }
}

export default connectTopology(state => ({
  hasSelectedNode: hasSelectedNodeFn(state),
  highlightedEdgeIds: state.get('highlightedEdgeIds'),
  selectedNodeId: state.get('selectedNodeId')
}))(NodesChartEdges);
