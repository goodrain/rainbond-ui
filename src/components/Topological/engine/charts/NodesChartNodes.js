import React from 'react';
import { connectTopology } from '../context';
import { getAdjacentNodes } from '../utils/topology-utils';
import NodeContainer from './NodeContainer';

class NodesChartNodes extends React.Component {
  constructor(props) {
    super(props);
    this.nodeDisplayLayer = this.nodeDisplayLayer.bind(this);
    this.decorateNode = this.decorateNode.bind(this);
  }

  decorateNode(node) {
    const id = node.get('id');
    const selected = this.props.selectedNodeId === id;
    const highlighted = this.props.highlightedNodeIds.has(id) || selected;
    const focused = selected || this.props.neighborsOfSelectedNode.includes(id);
    const blurred = Boolean(this.props.selectedNodeId && !focused);
    const scale = focused ? this.props.selectedScale : 1;
    return node.merge({ highlighted, focused, blurred, scale });
  }

  nodeDisplayLayer(node) {
    if (node.get('id') === this.props.mouseOverNodeId) return 3;
    if (node.get('blurred') && !node.get('focused')) return 0;
    if (node.get('highlighted')) return 2;
    return 1;
  }

  render() {
    const { layoutNodes, isAnimated, contrastMode } = this.props;
    const nodesToRender = layoutNodes
      .toIndexedSeq()
      .map(this.decorateNode)
      .sortBy(this.nodeDisplayLayer);

    return (
      <g className="nodes-chart-nodes">
        {nodesToRender.map(node => (
          <NodeContainer
            key={node.get('id')}
            id={node.get('id')}
            blurred={node.get('blurred')}
            focused={node.get('focused')}
            highlighted={node.get('highlighted')}
            shape={node.get('shape')}
            stack={node.get('stack')}
            stackNum={node.get('stackNum')}
            serviceAlias={node.get('service_alias')}
            label={node.get('label')}
            labelMinor={node.get('labelMinor')}
            pseudo={node.get('pseudo')}
            rank={node.get('rank')}
            dx={node.get('x')}
            dy={node.get('y')}
            scale={node.get('scale')}
            isAnimated={isAnimated}
            contrastMode={contrastMode}
          />
        ))}
      </g>
    );
  }
}

export default connectTopology(state => ({
  neighborsOfSelectedNode: getAdjacentNodes(state),
  highlightedNodeIds: state.get('highlightedNodeIds'),
  mouseOverNodeId: state.get('mouseOverNodeId'),
  selectedNodeId: state.get('selectedNodeId'),
  contrastMode: state.get('contrastMode')
}))(NodesChartNodes);
