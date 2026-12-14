import { Map as makeMap, Set as makeSet } from 'immutable';
import { range } from 'lodash';
import { EDGE_ID_SEPARATOR } from '../constants';

export function uniformSelect(array, size) {
  if (size > array.length) {
    return array;
  }
  return range(size).map(index =>
    array[parseInt(index * (array.length / (size - (1 - 1e-9))), 10)]
  );
}

export function constructEdgeId(source, target) {
  return [source, target].join(EDGE_ID_SEPARATOR);
}

export function initEdgesFromNodes(nodes) {
  let edges = makeMap();
  nodes.forEach((node, nodeId) => {
    (node.get('adjacency') || []).forEach(adjacentId => {
      const source = nodeId;
      const target = adjacentId;
      if (nodes.has(target)) {
        const edgeId = constructEdgeId(source, target);
        edges = edges.set(edgeId, makeMap({ id: edgeId, value: 1, source, target }));
      }
    });
  });
  return edges;
}

export function buildTopologyCacheId(topologyId, topologyOptions) {
  let id = '';
  if (topologyId) {
    id = topologyId;
    if (topologyOptions) {
      id += JSON.stringify(topologyOptions);
    }
  }
  return id;
}

export function updateNodeDegrees(nodes, edges) {
  return nodes.map(node => {
    const nodeId = node.get('id');
    const degree = edges.count(edge => edge.get('source') === nodeId || edge.get('target') === nodeId);
    return node.set('degree', degree);
  });
}

export function getAdjacentNodes(state, originNodeId) {
  let adjacentNodes = makeSet();
  const nodeId = originNodeId || state.get('selectedNodeId');
  if (nodeId && state.hasIn(['nodes', nodeId])) {
    adjacentNodes = makeSet(state.getIn(['nodes', nodeId, 'adjacency']));
    state.get('nodes').forEach((node, id) => {
      if (node.get('adjacency') && node.get('adjacency').includes(nodeId)) {
        adjacentNodes = adjacentNodes.add(id);
      }
    });
  }
  return adjacentNodes;
}

export function hasSelectedNode(state) {
  const selectedNodeId = state.get('selectedNodeId');
  return state.hasIn(['nodes', selectedNodeId]);
}

export const transformToString = ({ translateX = 0, translateY = 0, scaleX = 1, scaleY = 1 }) => (
  `translate(${translateX},${translateY}) scale(${scaleX},${scaleY})`
);
