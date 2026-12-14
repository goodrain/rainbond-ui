import { each, includes } from 'lodash';
import { fromJS, Map as makeMap, Set as makeSet, OrderedMap as makeOrderedMap } from 'immutable';
import { GRAPH_VIEW_MODE } from '../constants';
import { activeTopologyZoomCacheKeyPathSelector } from './selectors';
import ActionTypes from './action-types';

function createInitialState() {
  return makeMap({
    contrastMode: false,
    controlPipes: makeOrderedMap(),
    controlStatus: makeMap(),
    currentTopology: makeMap({ id: 'services', url: '/api/topology/services' }),
    currentTopologyId: 'services',
    errorUrl: null,
    forceRelayout: false,
    highlightedEdgeIds: makeSet(),
    highlightedNodeIds: makeSet(),
    initialNodesLoaded: false,
    monitorData: null,
    mouseOverEdgeId: null,
    mouseOverNodeId: null,
    nodeDetails: makeOrderedMap(),
    nodeMonitorData: fromJS([]),
    nodes: makeOrderedMap(),
    nodesLoaded: false,
    operatorInfo: makeMap(),
    searchQuery: '',
    selectedNetwork: null,
    selectedNodeId: null,
    showingNetworks: false,
    topologyViewMode: GRAPH_VIEW_MODE,
    viewport: makeMap({ width: 0, height: 0 }),
    zoomCache: makeMap(),
    customEdges: makeMap(),
    edgeCreation: makeMap({
      isCreating: false,
      sourceNodeId: null,
      sourcePosition: makeMap({ x: 0, y: 0 }),
      currentMousePosition: makeMap({ x: 0, y: 0 })
    }),
    selectedEdgeId: null,
    nodeContextMenu: makeMap({
      visible: false,
      nodeId: null,
      nodeLabel: '',
      position: makeMap({ x: 0, y: 0 })
    }),
    edgeContextMenu: makeMap({
      visible: false,
      edgeId: null,
      position: makeMap({ x: 0, y: 0 })
    }),
    // Access-mode details state
    tenantName: '',
    diskDetail: {},
    podsList: [],
    visitInfo: {},
    userPermission: {},
    appVisitInfo: [],
    appModuleInfo: {},
    newAppInfo: [],
    appInfo: [],
    podDetails: []
  });
}

function selectByServiceAlias(state, serviceAlias) {
  if (!serviceAlias) {
    return state
      .set('selectedNodeId', null)
      .set('nodeDetails', state.get('nodeDetails').clear());
  }
  const nodes = state.get('nodes');
  if (!nodes || nodes.size === 0) {
    return state;
  }
  let matchedId = '';
  let matchedLabel = '';
  nodes.forEach(node => {
    if (node.get('service_alias') === serviceAlias) {
      matchedId = node.get('id');
      matchedLabel = node.get('label');
    }
  });
  if (!matchedId) {
    return state;
  }
  let next = state.set('selectedNodeId', matchedId);
  next = next.set('nodeDetails', makeOrderedMap({
    [matchedId]: {
      id: matchedId,
      label: matchedLabel,
      topologyId: state.get('currentTopologyId')
    }
  }));
  return next;
}

export function createRootReducer(runtime) {
  const initialState = createInitialState();

  return function rootReducer(state = initialState, action) {
    if (!action || !action.type) {
      return state;
    }

    switch (action.type) {
      case ActionTypes.CACHE_ZOOM_STATE: {
        const keyPath = activeTopologyZoomCacheKeyPathSelector(state);
        return state.setIn(keyPath, action.zoomState);
      }

      case ActionTypes.CLICK_BACKGROUND:
      case ActionTypes.CLEAR_SELECTION_SILENT: {
        return state
          .set('nodeDetails', state.get('nodeDetails').clear())
          .set('selectedNodeId', null)
          .set('selectedEdgeId', null)
          .setIn(['nodeContextMenu', 'visible'], false)
          .setIn(['edgeContextMenu', 'visible'], false);
      }

      case ActionTypes.SYNC_SELECTED_SERVICE_ALIAS: {
        return selectByServiceAlias(state, action.serviceAlias);
      }

      case ActionTypes.CLICK_CLOSE_DETAILS: {
        let next = state.deleteIn(['nodeDetails', action.nodeId]);
        if (next.get('nodeDetails').size === 0) {
          next = next.set('selectedNodeId', null);
        }
        return next;
      }

      case ActionTypes.CLICK_NODE: {
        const prevSelectedNodeId = state.get('selectedNodeId');
        if (prevSelectedNodeId === action.nodeId) {
          return state
            .set('selectedNodeId', null)
            .set('nodeDetails', state.get('nodeDetails').clear());
        }
        let next = state
          .set('selectedNodeId', action.nodeId)
          .set('nodeDetails', makeOrderedMap())
          .setIn(['nodeContextMenu', 'visible'], false)
          .setIn(['edgeContextMenu', 'visible'], false);
        next = next.setIn(['nodeDetails', action.nodeId], {
          id: action.nodeId,
          label: action.label,
          origin: action.origin,
          topologyId: state.get('currentTopologyId')
        });
        return next;
      }

      case ActionTypes.ENTER_EDGE: {
        let next = state
          .update('highlightedEdgeIds', set => set.clear().add(action.edgeId))
          .update('highlightedNodeIds', set => set.clear().union(action.edgeId.split('---')))
          .set('mouseOverEdgeId', action.edgeId);
        return next;
      }

      case ActionTypes.LEAVE_EDGE: {
        return state
          .update('highlightedEdgeIds', set => set.clear())
          .update('highlightedNodeIds', set => set.clear())
          .set('mouseOverEdgeId', null);
      }

      case ActionTypes.ENTER_NODE: {
        const nodeId = action.nodeId;
        const adjacentNodes = makeSet(state.getIn(['nodes', nodeId, 'adjacency']));
        let highlightedNodeIds = makeSet([nodeId]).union(adjacentNodes);
        let highlightedEdgeIds = makeSet();

        state.get('nodes').forEach((node, id) => {
          const adj = node.get('adjacency');
          if (adj && adj.includes(nodeId)) {
            highlightedNodeIds = highlightedNodeIds.add(id);
            highlightedEdgeIds = highlightedEdgeIds.add(`${id}---${nodeId}`);
          }
        });
        adjacentNodes.forEach(adjId => {
          highlightedEdgeIds = highlightedEdgeIds.add(`${nodeId}---${adjId}`);
        });

        return state
          .set('highlightedNodeIds', highlightedNodeIds)
          .set('highlightedEdgeIds', highlightedEdgeIds)
          .set('mouseOverNodeId', nodeId);
      }

      case ActionTypes.LEAVE_NODE: {
        return state
          .update('highlightedNodeIds', set => set.clear())
          .update('highlightedEdgeIds', set => set.clear())
          .set('mouseOverNodeId', null);
      }

      case ActionTypes.SET_MONITOR_DATA: {
        return state.set('monitorData', action.data);
      }

      case ActionTypes.RECEIVE_NODE_MONITOR: {
        return state.set('nodeMonitorData', fromJS(action.monitor || []));
      }

      case ActionTypes.RECEIVE_NODE_DETAILS: {
        let next = state.set('errorUrl', null);
        if (next.hasIn(['nodeDetails', action.details.id])) {
          next = next.updateIn(['nodeDetails', action.details.id], obj => ({
            ...obj,
            notFound: false,
            details: action.details
          }));
        }
        return next;
      }

      case ActionTypes.RECEIVE_NOT_FOUND: {
        if (state.hasIn(['nodeDetails', action.nodeId])) {
          return state.updateIn(['nodeDetails', action.nodeId], obj => ({
            ...obj,
            notFound: true
          }));
        }
        return state;
      }

      case ActionTypes.RECEIVE_ERROR: {
        return state.set('errorUrl', action.errorUrl);
      }

      case ActionTypes.SET_RECEIVED_NODES_DELTA: {
        let next = state;
        if (!next.get('initialNodesLoaded') && !next.get('nodesLoaded')) {
          next = next.set('initialNodesLoaded', true);
          const serviceAlias = runtime.bridge && runtime.bridge.getServiceAlias
            ? runtime.bridge.getServiceAlias()
            : '';
          if (serviceAlias) {
            next = selectByServiceAlias(next, serviceAlias);
          }
        }
        return next.set('nodesLoaded', true);
      }

      case ActionTypes.RECEIVE_NODES_DELTA: {
        let next = state.set('errorUrl', null);
        const delta = action.delta || {};

        each(delta.remove, nodeId => {
          if (next.get('mouseOverNodeId') === nodeId) {
            next = next.set('mouseOverNodeId', null);
          }
          if (next.hasIn(['nodes', nodeId]) && includes(next.get('mouseOverEdgeId'), nodeId)) {
            next = next.set('mouseOverEdgeId', null);
          }
          if (next.get('selectedNodeId') === nodeId) {
            next = next.set('selectedNodeId', null).deleteIn(['nodeDetails', nodeId]);
          }
          next = next.deleteIn(['nodes', nodeId]);
        });

        each(delta.update, node => {
          if (next.hasIn(['nodes', node.id])) {
            next = next.setIn(['nodes', node.id], fromJS(node));
          }
        });

        each(delta.add, node => {
          next = next.setIn(['nodes', node.id], fromJS({ ...node }));
        });

        // Clear any temporary custom edge that is now present in backend adjacency
        const customEdges = next.get('customEdges');
        if (customEdges && customEdges.size > 0) {
          customEdges.forEach((edge, edgeId) => {
            const src = edge.get('source');
            const tgt = edge.get('target');
            const adj = next.getIn(['nodes', src, 'adjacency']);
            if (adj && adj.includes(tgt)) {
              next = next.deleteIn(['customEdges', edgeId]);
            }
          });
        }

        return next;
      }

      case ActionTypes.SET_VIEWPORT_DIMENSIONS: {
        return state.mergeIn(['viewport'], {
          width: action.width,
          height: action.height
        });
      }

      case ActionTypes.START_EDGE_CREATE: {
        return state
          .mergeIn(['edgeCreation'], {
            isCreating: true,
            sourceNodeId: action.sourceNodeId,
            sourcePosition: fromJS(action.sourcePosition),
            currentMousePosition: fromJS(action.currentMousePosition || action.sourcePosition)
          })
          .setIn(['nodeContextMenu', 'visible'], false);
      }

      case ActionTypes.UPDATE_EDGE_CREATE: {
        return state.setIn(['edgeCreation', 'currentMousePosition'], fromJS(action.mousePosition));
      }

      case ActionTypes.FINISH_EDGE_CREATE: {
        return state
          .setIn(['customEdges', action.edgeId], makeMap({
            id: action.edgeId,
            source: action.sourceNodeId,
            target: action.targetNodeId,
            sourcePosition: fromJS(action.sourcePosition),
            targetPosition: fromJS(action.targetPosition)
          }))
          .mergeIn(['edgeCreation'], {
            isCreating: false,
            sourceNodeId: null
          })
          .update('highlightedNodeIds', ids => ids.clear())
          .update('highlightedEdgeIds', ids => ids.clear());
      }

      case ActionTypes.CANCEL_EDGE_CREATE: {
        return state
          .update('highlightedNodeIds', ids => ids.clear())
          .mergeIn(['edgeCreation'], {
            isCreating: false,
            sourceNodeId: null
          });
      }

      case ActionTypes.SELECT_EDGE: {
        return state.set('selectedEdgeId', action.edgeId);
      }

      case ActionTypes.DESELECT_EDGE: {
        return state.set('selectedEdgeId', null);
      }

      case ActionTypes.DELETE_EDGE: {
        return state
          .deleteIn(['customEdges', action.edgeId])
          .set('selectedEdgeId', null);
      }

      case ActionTypes.SHOW_NODE_CONTEXT_MENU: {
        return state
          .mergeIn(['nodeContextMenu'], {
            visible: true,
            nodeId: action.nodeId,
            nodeLabel: action.nodeLabel,
            position: fromJS(action.position)
          })
          .setIn(['edgeContextMenu', 'visible'], false);
      }

      case ActionTypes.HIDE_NODE_CONTEXT_MENU: {
        return state.setIn(['nodeContextMenu', 'visible'], false);
      }

      case ActionTypes.SHOW_EDGE_CONTEXT_MENU: {
        return state
          .set('selectedEdgeId', action.edgeId)
          .mergeIn(['edgeContextMenu'], {
            visible: true,
            edgeId: action.edgeId,
            position: fromJS(action.position)
          })
          .setIn(['nodeContextMenu', 'visible'], false);
      }

      case ActionTypes.HIDE_EDGE_CONTEXT_MENU: {
        return state
          .set('selectedEdgeId', null)
          .setIn(['edgeContextMenu', 'visible'], false);
      }

      case ActionTypes.OPERATOR_INFO:
        return state.set('operatorInfo', { data: action.data });
      case ActionTypes.TEAM_NAME:
        return state.set('tenantName', action.tenantName || '');
      case ActionTypes.DISK_DETAIL:
        return state.set('diskDetail', action.data || {});
      case ActionTypes.GET_PODS:
        return state.set('podsList', action.data || []);
      case ActionTypes.VISIT_INFO:
        return state.set('visitInfo', action.data || {});
      case ActionTypes.USER_PERMISSION:
        return state.set('userPermission', action.data || {});
      case ActionTypes.APP_VISIT_INFO:
        return state.set('appVisitInfo', action.data || []);
      case ActionTypes.APP_MODULE_INFO:
        return state.set('appModuleInfo', action.data || {});
      case ActionTypes.NEW_APP_INFO:
        return state.set('newAppInfo', action.data || []);
      case ActionTypes.APP_INFO:
        return state.set('appInfo', action.data || []);
      case ActionTypes.POD_DETAILS:
        return state.set('podDetails', action.data || []);

      case ActionTypes.SHUTDOWN:
      case ActionTypes.HIT_ESC_KEY:
      default:
        return state;
    }
  };
}
