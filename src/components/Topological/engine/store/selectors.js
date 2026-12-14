import { includes, without, pick } from 'lodash';
import { createSelector, createStructuredSelector } from 'reselect';
import { scaleThreshold } from 'd3-scale';
import { fromJS, Map as makeMap, Set as makeSet, List as makeList } from 'immutable';

import {
  CANVAS_MARGINS,
  DETAILS_PANEL_WIDTH,
  DETAILS_PANEL_MARGINS,
  GRAPH_VIEW_COMPLEXITY_THRESHOLD,
  GRAPH_VIEW_MODE,
  NODE_BASE_SIZE
} from '../constants';
import { initEdgesFromNodes } from '../utils/topology-utils';
import { doLayout } from '../layout/nodes-layout';

const circularOffsetAngle = Math.PI / 4;
const applicationRadiusDensity = scaleThreshold().domain([3, 6]).range([3.5, 4, 3.5]);
const accessRadiusDensity = scaleThreshold().domain([3, 6]).range([2.5, 3, 2.5]);

export const isGraphViewModeSelector = state => state.get('topologyViewMode') === GRAPH_VIEW_MODE;

export const activeTopologyOptionsSelector = () => makeMap();

export const shownNodesSelector = state => state.get('nodes').filter(node => !node.get('filtered'));

export const graphExceedsComplexityThreshSelector = createSelector(
  [shownNodesSelector],
  nodes => nodes.size > GRAPH_VIEW_COMPLEXITY_THRESHOLD
);

export const canvasMarginsSelector = createSelector(
  [state => state.get('topologyViewMode')],
  viewMode => CANVAS_MARGINS[viewMode] || { top: 0, left: 0, right: 0, bottom: 0 }
);

export const canvasWidthSelector = createSelector(
  [state => state.getIn(['viewport', 'width']), canvasMarginsSelector],
  (width, margins) => width - margins.left - margins.right
);

export const canvasHeightSelector = createSelector(
  [state => state.getIn(['viewport', 'height']), canvasMarginsSelector],
  (height, margins) => height - margins.top - margins.bottom
);

const canvasWithDetailsWidthSelector = createSelector(
  [canvasWidthSelector],
  width => width - DETAILS_PANEL_WIDTH - DETAILS_PANEL_MARGINS.right
);

export const canvasDetailsHorizontalCenterSelector = createSelector(
  [canvasWithDetailsWidthSelector, canvasMarginsSelector],
  (width, margins) => (width / 2) + margins.left
);

export const canvasDetailsVerticalCenterSelector = createSelector(
  [canvasHeightSelector, canvasMarginsSelector],
  (height, margins) => (height / 2) + margins.top
);

export const canvasCircularExpanseSelector = createSelector(
  [canvasWithDetailsWidthSelector, canvasHeightSelector],
  (width, height) => Math.min(width, height)
);

export const activeTopologyZoomCacheKeyPathSelector = createSelector(
  [
    state => state.get('topologyViewMode'),
    state => state.get('currentTopologyId'),
    state => JSON.stringify(activeTopologyOptionsSelector(state))
  ],
  (viewMode, topologyId, topologyOptions) => ['zoomCache', viewMode, topologyId, topologyOptions]
);

export const activeLayoutCachedZoomSelector = createSelector(
  [state => state.get('zoomCache'), activeTopologyZoomCacheKeyPathSelector],
  (zoomCache, keyPath) => zoomCache.getIn(keyPath.slice(1), makeMap())
);

/**
 * Factory creating per-instance memoized selectors bound to a specific runtime's
 * layoutCaches and mode (`application` vs `access`), avoiding all cross-instance cache leaks.
 */
export function createTopologySelectors(runtime) {
  const layoutOptionsSelector = createStructuredSelector({
    forceRelayout: state => state.get('forceRelayout'),
    topologyId: state => state.get('currentTopologyId'),
    topologyOptions: activeTopologyOptionsSelector,
    height: canvasHeightSelector,
    width: canvasWidthSelector
  });

  const graphLayoutSelector = createSelector(
    [shownNodesSelector, layoutOptionsSelector],
    (nodes, options) => {
      if (nodes.size === 0) {
        return { nodes: makeMap(), edges: makeMap() };
      }
      const edges = initEdgesFromNodes(nodes);
      return doLayout(nodes, edges, {
        ...options,
        cacheStore: runtime.layoutCaches
      });
    }
  );

  const graphNodesSelector = createSelector([graphLayoutSelector], graph => graph.nodes);
  const graphEdgesSelector = createSelector([graphLayoutSelector], graph => graph.edges);

  const graphBoundingRectangleSelector = createSelector([graphNodesSelector], graphNodes => {
    if (graphNodes.size === 0) return null;
    const xMin = graphNodes.map(n => n.get('x') - NODE_BASE_SIZE).min();
    const yMin = graphNodes.map(n => n.get('y') - NODE_BASE_SIZE).min();
    const xMax = graphNodes.map(n => n.get('x') + NODE_BASE_SIZE).max();
    const yMax = graphNodes.map(n => n.get('y') + NODE_BASE_SIZE).max();
    return makeMap({ xMin, yMin, xMax, yMax });
  });

  const maxScaleSelector = createSelector(
    [canvasWidthSelector, canvasHeightSelector],
    (width, height) => Math.min(width, height) / NODE_BASE_SIZE / 5
  );

  const graphDefaultZoomSelector = createSelector(
    [
      graphBoundingRectangleSelector,
      canvasMarginsSelector,
      canvasWidthSelector,
      canvasHeightSelector,
      maxScaleSelector
    ],
    (boundingRectangle, canvasMargins, width, height, maxScale) => {
      if (!boundingRectangle || width <= 0 || height <= 0) return makeMap();
      const { xMin, xMax, yMin, yMax } = boundingRectangle.toJS();
      const xFactor = width / (xMax - xMin);
      const yFactor = height / (yMax - yMin);
      const scale = Math.min(xFactor, yFactor, maxScale / 2) * 0.95;
      const translateX = ((width - ((xMax + xMin) * scale)) / 2) + canvasMargins.left;
      const translateY = ((height - ((yMax + yMin) * scale)) / 2) + canvasMargins.top;
      return makeMap({ translateX, translateY, scaleX: scale, scaleY: scale });
    }
  );

  const graphZoomLimitsSelector = createSelector(
    [graphDefaultZoomSelector, maxScaleSelector],
    (defaultZoom, maxScale) => {
      if (defaultZoom.isEmpty()) return makeMap();
      const minScale = defaultZoom.get('scaleX') / 5;
      return makeMap({ minScale, maxScale });
    }
  );

  const graphZoomStateSelector = createSelector(
    [graphDefaultZoomSelector, activeLayoutCachedZoomSelector],
    (graphDefaultZoom, cachedZoomState) => graphDefaultZoom.merge(cachedZoomState)
  );

  const translationToViewportCenterSelector = createSelector(
    [
      canvasDetailsHorizontalCenterSelector,
      canvasDetailsVerticalCenterSelector,
      graphZoomStateSelector
    ],
    (centerX, centerY, zoomState) => {
      const { scaleX = 1, scaleY = 1, translateX = 0, translateY = 0 } = zoomState.toJS();
      // Application mode shifts selected cluster slightly left for the host slide panel
      const horizontalCenter = runtime.mode === 'application' ? centerX * 0.5 : centerX;
      return {
        x: (-translateX + horizontalCenter) / scaleX,
        y: (-translateY + centerY) / scaleY
      };
    }
  );

  const selectedNodeIdSelector = createSelector(
    [graphNodesSelector, state => state.get('selectedNodeId')],
    (graphNodes, selectedNodeId) => (graphNodes.has(selectedNodeId) ? selectedNodeId : null)
  );

  const focusedNodesIdsSelector = createSelector(
    [selectedNodeIdSelector, state => state.get('nodes')],
    (selectedNodeId, nodes) => {
      if (!selectedNodeId || nodes.isEmpty()) {
        return [];
      }
      let focusedNodes = makeSet([selectedNodeId]);
      focusedNodes = focusedNodes.merge(nodes.getIn([selectedNodeId, 'adjacency']) || makeList());
      nodes.forEach((node, nodeId) => {
        const adjacency = node.get('adjacency') || makeList();
        if (adjacency.includes(selectedNodeId)) {
          focusedNodes = focusedNodes.add(nodeId);
        }
      });
      return focusedNodes.toArray();
    }
  );

  const circularLayoutScalarsSelector = createSelector(
    [
      state => graphZoomStateSelector(state).get('scaleX') || 1,
      state => focusedNodesIdsSelector(state).length - 1,
      canvasCircularExpanseSelector
    ],
    (scale, circularNodesCount, viewportExpanse) => {
      const maxScale = viewportExpanse / NODE_BASE_SIZE / 2;
      const shrinkFactor = Math.sqrt(circularNodesCount + 10);
      const selectedScale = maxScale / shrinkFactor / scale;
      const density = runtime.mode === 'application' ? applicationRadiusDensity : accessRadiusDensity;
      const circularRadius = viewportExpanse / density(circularNodesCount) / scale;
      const circularInnerAngle = circularNodesCount > 0 ? (2 * Math.PI) / circularNodesCount : 0;
      return { selectedScale, circularRadius, circularInnerAngle };
    }
  );

  const selectedScaleSelector = createSelector(
    [circularLayoutScalarsSelector],
    layout => layout.selectedScale
  );

  const layoutNodesSelector = createSelector(
    [
      selectedNodeIdSelector,
      focusedNodesIdsSelector,
      graphNodesSelector,
      translationToViewportCenterSelector,
      circularLayoutScalarsSelector
    ],
    (selectedNodeId, focusedNodesIds, graphNodes, translationToCenter, layoutScalars) => {
      const { circularRadius, circularInnerAngle } = layoutScalars;
      if (!selectedNodeId) {
        return graphNodes;
      }
      let layoutNodes = graphNodes.mergeIn([selectedNodeId], translationToCenter);
      const circularNodesIds = without(focusedNodesIds, selectedNodeId);
      layoutNodes = layoutNodes.map((node, nodeId) => {
        const index = circularNodesIds.indexOf(nodeId);
        if (index > -1) {
          const angle = circularOffsetAngle + (index * circularInnerAngle);
          return node.merge({
            x: translationToCenter.x + (circularRadius * Math.sin(angle)),
            y: translationToCenter.y + (circularRadius * Math.cos(angle))
          });
        }
        return node;
      });
      return layoutNodes;
    }
  );

  const layoutEdgesSelector = createSelector(
    [graphEdgesSelector, layoutNodesSelector, focusedNodesIdsSelector],
    (graphEdges, layoutNodes, focusedNodesIds) =>
      graphEdges.map(edge => {
        const source = edge.get('source');
        const target = edge.get('target');
        if (includes(focusedNodesIds, source) || includes(focusedNodesIds, target)) {
          const sourceNode = layoutNodes.get(source);
          const targetNode = layoutNodes.get(target);
          if (sourceNode && targetNode) {
            return edge.set('points', fromJS([
              pick(sourceNode.toJS(), ['x', 'y']),
              pick(targetNode.toJS(), ['x', 'y'])
            ]));
          }
        }
        return edge;
      })
  );

  return {
    graphLayoutSelector,
    graphNodesSelector,
    graphEdgesSelector,
    graphDefaultZoomSelector,
    graphZoomLimitsSelector,
    graphZoomStateSelector,
    selectedScaleSelector,
    layoutNodesSelector,
    layoutEdgesSelector
  };
}
