import dagre from 'dagre';
import { fromJS, Map as makeMap, Set as ImmSet } from 'immutable';
import { NODE_BASE_SIZE, EDGE_WAYPOINTS_CAP, EDGE_ID_SEPARATOR } from '../constants';
import { buildTopologyCacheId, updateNodeDegrees, uniformSelect } from '../utils/topology-utils';

export const DEFAULT_MARGINS = { top: 0, left: 0 };
const NODE_SIZE_FACTOR = 1.5 * NODE_BASE_SIZE;
const NODE_SEPARATION_FACTOR = 1 * NODE_BASE_SIZE;
const RANK_SEPARATION_FACTOR = 2 * NODE_BASE_SIZE;

function graphNodeId(id) {
  return id.replace('.', '<DOT>');
}

function fromGraphNodeId(encodedId) {
  return encodedId.replace('<DOT>', '.');
}

function correctedEdgePath(waypoints, source, target) {
  const sourcePoint = fromJS({ x: source.get('x'), y: source.get('y') });
  const targetPoint = fromJS({ x: target.get('x'), y: target.get('y') });
  const entrancePoint = waypoints.last();

  if (target !== source) {
    let result = fromJS(uniformSelect(waypoints.butLast().toJS(), EDGE_WAYPOINTS_CAP - 4));
    result = result.unshift(sourcePoint);
    result = result.push(entrancePoint);
    result = result.push(entrancePoint);
    result = result.push(targetPoint);
    return result;
  }

  let loopResult = fromJS(uniformSelect(waypoints.toJS(), EDGE_WAYPOINTS_CAP));
  loopResult = loopResult.set(0, sourcePoint);
  loopResult = loopResult.set(loopResult.size - 1, targetPoint);
  return loopResult;
}

function runLayoutEngine(graph, imNodes, imEdges) {
  let nodes = imNodes;
  let edges = imEdges;

  const ranksep = RANK_SEPARATION_FACTOR;
  const nodesep = NODE_SEPARATION_FACTOR;
  const nodeWidth = NODE_SIZE_FACTOR;
  const nodeHeight = NODE_SIZE_FACTOR;

  graph.setGraph({ nodesep, ranksep });

  nodes.forEach(node => {
    const gNodeId = graphNodeId(node.get('id'));
    if (!graph.hasNode(gNodeId)) {
      graph.setNode(gNodeId, { width: nodeWidth, height: nodeHeight });
    }
  });

  graph.nodes().forEach(gNodeId => {
    const nodeId = fromGraphNodeId(gNodeId);
    if (!nodes.has(nodeId) || nodes.get(nodeId).get('degree') === 0) {
      graph.removeNode(gNodeId);
    }
  });

  edges.forEach(edge => {
    const s = graphNodeId(edge.get('source'));
    const t = graphNodeId(edge.get('target'));
    if (!graph.hasEdge(s, t)) {
      const virtualNodes = s === t ? 1 : 0;
      graph.setEdge(s, t, { id: edge.get('id'), minlen: virtualNodes });
    }
  });

  graph.edges().forEach(edgeObj => {
    const edgeId = [fromGraphNodeId(edgeObj.v), fromGraphNodeId(edgeObj.w)].join(EDGE_ID_SEPARATOR);
    if (!edges.has(edgeId)) {
      graph.removeEdge(edgeObj.v, edgeObj.w);
    }
  });

  dagre.layout(graph, { debugTiming: false });
  const layout = graph.graph();

  graph.nodes().forEach(gNodeId => {
    const graphNode = graph.node(gNodeId);
    const nodeId = fromGraphNodeId(gNodeId);
    nodes = nodes.setIn([nodeId, 'x'], graphNode.x);
    nodes = nodes.setIn([nodeId, 'y'], graphNode.y);
  });

  graph.edges().forEach(graphEdge => {
    const graphEdgeMeta = graph.edge(graphEdge);
    const edge = edges.get(graphEdgeMeta.id);
    if (!edge) return;
    const source = nodes.get(fromGraphNodeId(edge.get('source')));
    const target = nodes.get(fromGraphNodeId(edge.get('target')));
    const waypoints = correctedEdgePath(fromJS(graphEdgeMeta.points), source, target);
    edges = edges.setIn([graphEdgeMeta.id, 'points'], waypoints);
  });

  return {
    graphWidth: layout.width,
    graphHeight: layout.height,
    width: layout.width,
    height: layout.height,
    nodes,
    edges
  };
}

function setSimpleEdgePoints(edge, nodeCache) {
  const source = nodeCache.get(edge.get('source'));
  const target = nodeCache.get(edge.get('target'));
  return edge.set('points', fromJS([
    { x: source.get('x'), y: source.get('y') },
    { x: target.get('x'), y: target.get('y') }
  ]));
}

function layoutSingleNodes(layout, opts) {
  const result = Object.assign({}, layout);
  const options = opts || {};
  const margins = options.margins || DEFAULT_MARGINS;
  const ranksep = RANK_SEPARATION_FACTOR / 2;
  const nodesep = NODE_SEPARATION_FACTOR;
  const nodeWidth = NODE_SIZE_FACTOR;
  const nodeHeight = NODE_SIZE_FACTOR;
  const graphHeight = layout.graphHeight || layout.height;
  const graphWidth = layout.graphWidth || layout.width;
  const aspectRatio = graphHeight ? graphWidth / graphHeight : 1;

  let nodes = layout.nodes;
  const singleNodes = nodes.filter(node => node.get('degree') === 0);

  if (singleNodes.size) {
    let offsetX;
    let offsetY;
    const nonSingleNodes = nodes.filter(node => node.get('degree') !== 0);
    if (nonSingleNodes.size > 0) {
      if (aspectRatio < 1) {
        offsetX = nonSingleNodes.maxBy(node => node.get('x')).get('x');
        offsetY = nonSingleNodes.minBy(node => node.get('y')).get('y');
        if (offsetX) {
          offsetX += nodeWidth + nodesep;
        }
      } else {
        offsetX = nonSingleNodes.minBy(node => node.get('x')).get('x');
        offsetY = nonSingleNodes.maxBy(node => node.get('y')).get('y');
        if (offsetY) {
          offsetY += nodeHeight + ranksep;
        }
      }
    }

    offsetX = offsetX || (margins.left + nodeWidth) / 2;
    offsetY = offsetY || (margins.top + nodeHeight) / 2;

    const columns = Math.ceil(Math.sqrt(singleNodes.size));
    let row = 0;
    let col = 0;
    let singleX;
    let singleY;

    nodes = nodes.sortBy(node => node.get('rank')).map(node => {
      if (singleNodes.has(node.get('id'))) {
        if (col === columns) {
          col = 0;
          row += 1;
        }
        singleX = (col * (nodesep + nodeWidth)) + offsetX;
        singleY = (row * (ranksep + nodeHeight)) + offsetY;
        col += 1;
        return node.merge({ x: singleX, y: singleY });
      }
      return node;
    });

    result.width = Math.max(layout.width || 0, singleX + (nodeWidth / 2) + nodesep);
    result.height = Math.max(layout.height || 0, singleY + (nodeHeight / 2) + ranksep);
    result.nodes = nodes;
  }

  return result;
}

/**
 * Pure structural comparison: checks only node IDs and edge IDs.
 * Status/rank/label updates do NOT invalidate cached layout coordinates.
 */
export function hasStructureChanged(nodes, edges, cachedLayout) {
  if (!cachedLayout || !cachedLayout.nodes || !cachedLayout.edges) {
    return true;
  }
  const prevNodes = cachedLayout.nodes;
  const prevEdges = cachedLayout.edges;
  if (nodes.size !== prevNodes.size || edges.size !== prevEdges.size) {
    return true;
  }
  if (!ImmSet.fromKeys(nodes).equals(ImmSet.fromKeys(prevNodes))) {
    return true;
  }
  if (!ImmSet.fromKeys(edges).equals(ImmSet.fromKeys(prevEdges))) {
    return true;
  }
  return false;
}

function hasSameEndpoints(cachedEdge, nodes) {
  const oldPoints = cachedEdge.get('points');
  if (!oldPoints || oldPoints.size < 2) return false;
  const oldSourcePoint = oldPoints.first();
  const oldTargetPoint = oldPoints.last();
  const newSource = nodes.get(cachedEdge.get('source'));
  const newTarget = nodes.get(cachedEdge.get('target'));
  return Boolean(
    oldSourcePoint && oldTargetPoint && newSource && newTarget &&
    oldSourcePoint.get('x') === newSource.get('x') &&
    oldSourcePoint.get('y') === newSource.get('y') &&
    oldTargetPoint.get('x') === newTarget.get('x') &&
    oldTargetPoint.get('y') === newTarget.get('y')
  );
}

/**
 * Copies ONLY geometric layout coordinates (`x`, `y`, `degree`) from cache so
 * updated visual attributes (`cur_status`, `rank`, `label`, etc.) are never overwritten.
 */
function copyLayoutCoordinates(layout, nodeCache, edgeCache) {
  const result = Object.assign({}, layout);
  result.nodes = layout.nodes.map(node => {
    const cached = nodeCache.get(node.get('id'));
    if (!cached) return node;
    return node.merge({
      x: cached.get('x'),
      y: cached.get('y'),
      degree: cached.get('degree')
    });
  });
  result.edges = layout.edges.map(edge => {
    const cachedEdge = edgeCache.get(edge.get('id'));
    if (cachedEdge && hasSameEndpoints(cachedEdge, result.nodes)) {
      return edge.set('points', cachedEdge.get('points'));
    }
    if (result.nodes.get(edge.get('source')) && result.nodes.get(edge.get('target'))) {
      return setSimpleEdgePoints(edge, result.nodes);
    }
    return edge;
  });
  return result;
}

/**
 * Computes or reuses dagre 0.7.4 layout for the given nodes & edges.
 * Pass `options.cacheStore` (per-instance object) to avoid cross-instance cache leaks.
 */
export function doLayout(immNodes, immEdges, opts) {
  const options = opts || {};
  const cacheStore = options.cacheStore || {};
  const cacheId = buildTopologyCacheId(options.topologyId, options.topologyOptions);

  if (options.noCache || !cacheStore[cacheId]) {
    cacheStore[cacheId] = {
      cachedLayout: null,
      nodeCache: makeMap(),
      edgeCache: makeMap(),
      graph: new dagre.graphlib.Graph({}),
      dagreRuns: 0
    };
  }

  const cache = cacheStore[cacheId];
  const cachedLayout = options.cachedLayout || cache.cachedLayout;
  const nodeCache = options.nodeCache || cache.nodeCache;
  const edgeCache = options.edgeCache || cache.edgeCache;
  const useCache = !options.forceRelayout && cachedLayout && nodeCache && edgeCache;

  let layout;
  if (useCache && !hasStructureChanged(immNodes, immEdges, cachedLayout)) {
    layout = Object.assign({}, cachedLayout, { nodes: immNodes, edges: immEdges });
    layout = copyLayoutCoordinates(layout, nodeCache, edgeCache);
  } else {
    const nodesWithDegrees = updateNodeDegrees(immNodes, immEdges);
    layout = runLayoutEngine(cache.graph, nodesWithDegrees, immEdges);
    if (!layout) {
      return layout;
    }
    cache.dagreRuns += 1;
    layout = layoutSingleNodes(layout, opts);
  }

  if (layout) {
    cache.cachedLayout = layout;
    cache.nodeCache = layout.nodes;
    cache.edgeCache = layout.edges;
  }

  return layout;
}
