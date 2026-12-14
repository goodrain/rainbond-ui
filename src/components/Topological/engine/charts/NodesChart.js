import React from 'react';
import { connectTopology, TopologyRuntimeContext } from '../context';
import {
  clickBackground,
  updateEdgeCreate,
  cancelEdgeCreate,
  hideNodeContextMenu,
  hideEdgeContextMenu
} from '../store/actions';
import ZoomableCanvas from './ZoomableCanvas';
import NodesChartElements from './NodesChartElements';
import NodeContextMenu from '../components/NodeContextMenu';
import EdgeContextMenu from '../components/EdgeContextMenu';
import EdgeCreateOverlay from '../components/EdgeCreateOverlay';

function EdgeMarkerDefinition({ selectedNodeId, instanceId, isApplication }) {
  const markerOffset = selectedNodeId ? '35' : '40';
  const markerSize = selectedNodeId ? '10' : '30';
  return (
    <defs>
      <marker
        className="edge-marker"
        id={`end-arrow-${instanceId}`}
        viewBox="1 0 10 10"
        refX={markerOffset}
        refY="3.5"
        markerWidth={markerSize}
        markerHeight={markerSize}
        orient="auto"
      >
        <polygon className="link" points="0 0, 10 3.5, 0 7" />
      </marker>
      {isApplication && (
        <filter id={`drop-shadow-${instanceId}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="2" />
          <feOffset dx="0" dy="2" result="offsetblur" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.3" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      )}
    </defs>
  );
}

class NodesChart extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props, context) {
    super(props, context);
    this.svgEl = null;
    this.zoomContentEl = null;
    this.pendingRaf = null;
    this.pendingPoint = null;
    this.handleMouseClick = this.handleMouseClick.bind(this);
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleMouseUp = this.handleMouseUp.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.handleSvgRef = this.handleSvgRef.bind(this);
    this.handleZoomContentRef = this.handleZoomContentRef.bind(this);
  }

  componentWillUnmount() {
    this.detachSvgListeners();
    if (this.pendingRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.pendingRaf);
      this.pendingRaf = null;
    }
  }

  handleSvgRef(el) {
    if (this.svgEl === el) return;
    this.detachSvgListeners();
    this.svgEl = el;
    if (this.svgEl) {
      this.svgEl.addEventListener('mousemove', this.handleMouseMove);
      this.svgEl.addEventListener('mouseup', this.handleMouseUp);
    }
  }

  handleZoomContentRef(el) {
    this.zoomContentEl = el;
  }

  detachSvgListeners() {
    if (this.svgEl) {
      this.svgEl.removeEventListener('mousemove', this.handleMouseMove);
      this.svgEl.removeEventListener('mouseup', this.handleMouseUp);
    }
  }

  handleMouseMove(e) {
    const { edgeCreation } = this.props;
    if (!edgeCreation || !edgeCreation.get('isCreating') || !this.svgEl || !this.zoomContentEl) {
      return;
    }
    // Use getScreenCTM() so mouse clientX/clientY maps accurately even when embedded next to sidebar/header
    const ctm = this.zoomContentEl.getScreenCTM();
    if (!ctm) return;
    const pt = this.svgEl.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const transformedPoint = pt.matrixTransform(ctm.inverse());
    this.pendingPoint = { x: transformedPoint.x, y: transformedPoint.y };

    if (this.pendingRaf === null) {
      if (typeof requestAnimationFrame === 'function') {
        this.pendingRaf = requestAnimationFrame(() => {
          this.pendingRaf = null;
          if (this.pendingPoint) {
            this.props.updateEdgeCreate(this.pendingPoint);
          }
        });
      } else {
        this.props.updateEdgeCreate(this.pendingPoint);
      }
    }
  }

  handleMouseUp() {
    const { edgeCreation } = this.props;
    if (edgeCreation && edgeCreation.get('isCreating')) {
      this.props.cancelEdgeCreate();
    }
  }

  handleMouseClick() {
    const { selectedNodeId, edgeCreation } = this.props;
    this.props.hideNodeContextMenu();
    this.props.hideEdgeContextMenu();

    if (edgeCreation && edgeCreation.get('isCreating')) {
      this.props.cancelEdgeCreate();
      return;
    }

    if (selectedNodeId) {
      this.props.clickBackground();
    }
  }

  handleContextMenu(e) {
    const runtime = this.context;
    if (runtime && runtime.mode === 'application') {
      e.preventDefault();
    }
  }

  render() {
    const { selectedNodeId } = this.props;
    const runtime = this.context;
    const isApplication = !runtime || runtime.mode === 'application';
    const instanceId = runtime ? runtime.instanceId : 'topo';
    const selectors = runtime.selectors;

    return (
      <div className="nodes-chart">
        <ZoomableCanvas
          onClick={this.handleMouseClick}
          onContextMenu={this.handleContextMenu}
          onSvgRef={this.handleSvgRef}
          zoomContentRef={this.handleZoomContentRef}
          zoomLimitsSelector={selectors.graphZoomLimitsSelector}
          zoomStateSelector={selectors.graphZoomStateSelector}
          disabled={Boolean(selectedNodeId)}
        >
          <EdgeMarkerDefinition
            selectedNodeId={selectedNodeId}
            instanceId={instanceId}
            isApplication={isApplication}
          />
          <NodesChartElements selectors={selectors} />
          {isApplication && <EdgeCreateOverlay selectors={selectors} />}
        </ZoomableCanvas>
        {isApplication && <NodeContextMenu />}
        {isApplication && <EdgeContextMenu />}
      </div>
    );
  }
}

export default connectTopology(
  state => ({
    selectedNodeId: state.get('selectedNodeId'),
    edgeCreation: state.get('edgeCreation')
  }),
  {
    clickBackground,
    updateEdgeCreate,
    cancelEdgeCreate,
    hideNodeContextMenu,
    hideEdgeContextMenu
  }
)(NodesChart);
