import ActionTypes from './action-types';
import {
  fetchAccessAppDetails,
  fetchDiskDetails,
  fetchNodeDetails,
  fetchPods,
  fetchUserPermission,
  fetchVisitInfo,
  startTopologyPolling
} from './api';

export function bootTopology() {
  return (dispatch, _getState, runtime) => {
    startTopologyPolling(runtime, dispatch);
  };
}

export function shutdown() {
  return (dispatch, _getState, runtime) => {
    if (runtime.pollingController) {
      runtime.pollingController.stop();
      runtime.pollingController = null;
    }
    dispatch({ type: ActionTypes.SHUTDOWN });
  };
}

export function setViewportDimensions(width, height) {
  return {
    type: ActionTypes.SET_VIEWPORT_DIMENSIONS,
    width,
    height
  };
}

export function cacheZoomState(zoomState) {
  return {
    type: ActionTypes.CACHE_ZOOM_STATE,
    zoomState
  };
}

export function enterEdge(edgeId) {
  return {
    type: ActionTypes.ENTER_EDGE,
    edgeId
  };
}

export function leaveEdge(edgeId) {
  return {
    type: ActionTypes.LEAVE_EDGE,
    edgeId
  };
}

export function enterNode(nodeId) {
  return {
    type: ActionTypes.ENTER_NODE,
    nodeId
  };
}

export function leaveNode(nodeId) {
  return {
    type: ActionTypes.LEAVE_NODE,
    nodeId
  };
}

export function setMonitorData(data) {
  return {
    type: ActionTypes.SET_MONITOR_DATA,
    data
  };
}

export function clickBackground() {
  return (dispatch, _getState, runtime) => {
    dispatch({ type: ActionTypes.CLICK_BACKGROUND });
    if (runtime.bridge && runtime.bridge.clickBackground) {
      runtime.bridge.clickBackground();
    }
  };
}

/**
 * Silent clear triggered by host (e.g. closing SlidePanel or changing URL back to overview)
 * so we NEVER loop back into `bridge.clickBackground()`.
 */
export function clearSelectionSilent() {
  return {
    type: ActionTypes.CLEAR_SELECTION_SILENT
  };
}

export function syncSelectedServiceAlias(serviceAlias) {
  return {
    type: ActionTypes.SYNC_SELECTED_SERVICE_ALIAS,
    serviceAlias
  };
}

export function clickCloseDetails(nodeId) {
  return {
    type: ActionTypes.CLICK_CLOSE_DETAILS,
    nodeId
  };
}

export function hitEsc() {
  return (dispatch, getState, runtime) => {
    const state = getState();
    if (state.getIn(['edgeCreation', 'isCreating'])) {
      dispatch(cancelEdgeCreate());
      return;
    }
    if (state.getIn(['nodeContextMenu', 'visible'])) {
      dispatch(hideNodeContextMenu());
      return;
    }
    if (state.getIn(['edgeContextMenu', 'visible'])) {
      dispatch(hideEdgeContextMenu());
      return;
    }
    if (state.get('nodeDetails').size > 0 || state.get('selectedNodeId')) {
      dispatch(clickBackground());
      return;
    }
    dispatch({ type: ActionTypes.HIT_ESC_KEY });
  };
}

export function clickNode(nodeId, label, origin, serviceAlias) {
  return (dispatch, getState, runtime) => {
    const currentSelectedNodeId = getState().get('selectedNodeId');
    const isDeselecting = currentSelectedNodeId === nodeId;

    dispatch({
      type: ActionTypes.CLICK_NODE,
      origin,
      label,
      nodeId
    });

    if (runtime.mode === 'application') {
      if (isDeselecting) {
        if (runtime.bridge && runtime.bridge.clickBackground) {
          runtime.bridge.clickBackground();
        }
      } else if (runtime.bridge && runtime.bridge.clickNode) {
        runtime.bridge.clickNode(nodeId, serviceAlias);
      }
      return;
    }

    // Access (JoinMode) mode opens in-graph DetailsCard and fetches details
    if (!isDeselecting) {
      const state = getState();
      const nodeMap = state.get('nodeDetails');
      const nodes = state.get('nodes');
      fetchNodeDetails(runtime, nodeMap, dispatch, serviceAlias);
      fetchDiskDetails(runtime, dispatch, serviceAlias);
      fetchPods(runtime, dispatch, serviceAlias);
      fetchVisitInfo(runtime, dispatch, serviceAlias);
      fetchUserPermission(runtime, dispatch);
      fetchAccessAppDetails(runtime, nodes, dispatch, nodeId);
    }
  };
}

export function startEdgeCreate(sourceNodeId, position) {
  return (dispatch, getState, runtime) => {
    const state = getState();
    const layoutNodes = runtime.selectors.layoutNodesSelector(state);
    const sourceNode = layoutNodes ? layoutNodes.get(sourceNodeId) : null;
    const sourcePosition = sourceNode
      ? { x: sourceNode.get('x'), y: sourceNode.get('y') }
      : (position || { x: 0, y: 0 });

    dispatch({
      type: ActionTypes.START_EDGE_CREATE,
      sourceNodeId,
      sourcePosition,
      currentMousePosition: sourcePosition
    });
  };
}

export function updateEdgeCreate(mousePosition) {
  return {
    type: ActionTypes.UPDATE_EDGE_CREATE,
    mousePosition
  };
}

export function finishEdgeCreate(targetNodeId, targetPosition) {
  return (dispatch, getState, runtime) => {
    const state = getState();
    const edgeCreation = state.get('edgeCreation');

    if (!edgeCreation || !edgeCreation.get('isCreating')) {
      dispatch({ type: ActionTypes.CANCEL_EDGE_CREATE });
      return;
    }

    const sourceNodeId = edgeCreation.get('sourceNodeId');
    const sourcePositionImmutable = edgeCreation.get('sourcePosition');

    if (!sourceNodeId || sourceNodeId === targetNodeId) {
      dispatch({ type: ActionTypes.CANCEL_EDGE_CREATE });
      return;
    }

    const sourceNode = state.getIn(['nodes', sourceNodeId]);
    const targetNode = state.getIn(['nodes', targetNodeId]);
    if (!sourceNode || !targetNode) {
      dispatch({ type: ActionTypes.CANCEL_EDGE_CREATE });
      return;
    }

    const edgeId = `${sourceNodeId}-${targetNodeId}`;
    const sourcePosition = {
      x: sourcePositionImmutable.get('x'),
      y: sourcePositionImmutable.get('y')
    };

    const edgeData = {
      edgeId,
      sourceNodeId,
      targetNodeId,
      sourceServiceAlias: sourceNode.get('service_alias'),
      targetServiceAlias: targetNode.get('service_alias'),
      sourceServiceCname: sourceNode.get('service_cname'),
      targetServiceCname: targetNode.get('service_cname'),
      sourceShape: sourceNode.get('shape'),
      targetShape: targetNode.get('shape'),
      sourceNode: sourceNode.toJS(),
      targetNode: targetNode.toJS()
    };

    dispatch({
      type: ActionTypes.FINISH_EDGE_CREATE,
      edgeId,
      sourceNodeId,
      targetNodeId,
      sourcePosition,
      targetPosition
    });

    runtime.setTimeout(() => {
      if (runtime.bridge && runtime.bridge.onEdgeCreated) {
        runtime.bridge.onEdgeCreated(edgeData);
      }
    }, 0);
  };
}

export function cancelEdgeCreate() {
  return { type: ActionTypes.CANCEL_EDGE_CREATE };
}

export function selectEdge(edgeId) {
  return { type: ActionTypes.SELECT_EDGE, edgeId };
}

export function deselectEdge() {
  return { type: ActionTypes.DESELECT_EDGE };
}

export function deleteEdge(edgeId) {
  return (dispatch, getState, runtime) => {
    const state = getState();
    const customEdges = state.get('customEdges');
    let edge = customEdges ? customEdges.get(edgeId) : null;
    const isCustomEdge = Boolean(edge);

    if (!edge) {
      const layoutEdges = runtime.selectors.layoutEdgesSelector(state);
      edge = layoutEdges ? layoutEdges.get(edgeId) : null;
    }
    if (!edge) return;

    const sourceNodeId = edge.get('source');
    const targetNodeId = edge.get('target');
    const sourceNode = state.getIn(['nodes', sourceNodeId]);
    const targetNode = state.getIn(['nodes', targetNodeId]);

    const edgeData = {
      edgeId,
      sourceNodeId,
      targetNodeId,
      sourceServiceAlias: sourceNode ? sourceNode.get('service_alias') : '',
      targetServiceAlias: targetNode ? targetNode.get('service_alias') : '',
      sourceServiceCname: sourceNode ? sourceNode.get('service_cname') : '',
      targetServiceCname: targetNode ? targetNode.get('service_cname') : '',
      sourceShape: sourceNode ? sourceNode.get('shape') : '',
      targetShape: targetNode ? targetNode.get('shape') : '',
      sourceNode: sourceNode ? sourceNode.toJS() : null,
      targetNode: targetNode ? targetNode.toJS() : null
    };

    if (isCustomEdge) {
      dispatch({ type: ActionTypes.DELETE_EDGE, edgeId });
    }

    if (runtime.bridge && runtime.bridge.onEdgeDeleted) {
      runtime.bridge.onEdgeDeleted(edgeData);
      runtime.setTimeout(() => {
        if (runtime.pollingController) {
          runtime.pollingController.refresh();
        }
      }, 500);
    }
  };
}

export function showNodeContextMenu(nodeId, nodeLabel, position) {
  return {
    type: ActionTypes.SHOW_NODE_CONTEXT_MENU,
    nodeId,
    nodeLabel,
    position
  };
}

export function hideNodeContextMenu() {
  return { type: ActionTypes.HIDE_NODE_CONTEXT_MENU };
}

export function showEdgeContextMenu(edgeId, position) {
  return dispatch => {
    dispatch({ type: ActionTypes.SELECT_EDGE, edgeId });
    dispatch({ type: ActionTypes.SHOW_EDGE_CONTEXT_MENU, edgeId, position });
  };
}

export function hideEdgeContextMenu() {
  return { type: ActionTypes.HIDE_EDGE_CONTEXT_MENU };
}
