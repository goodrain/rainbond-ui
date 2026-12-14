import type {
  TopologyDelta,
  TopologyMode,
  TopologyRawNode,
  TopologyRawSnapshot,
  TopologyScopeNode
} from '../types';

function getSafeObject<T extends Record<string, any>>(value: unknown): T {
  return (value && typeof value === 'object' ? value : {}) as T;
}

function getSafeArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function areArraysEqual(a: string[], b: string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function isNodeEqual(prev: TopologyScopeNode, next: TopologyScopeNode): boolean {
  return (
    prev.id === next.id &&
    prev.label === next.label &&
    prev.cur_status === next.cur_status &&
    prev.component_status === next.component_status &&
    prev.rank === next.rank &&
    prev.service_alias === next.service_alias &&
    prev.service_cname === next.service_cname &&
    prev.service_source === next.service_source &&
    prev.lineTip === next.lineTip &&
    prev.shape === next.shape &&
    prev.stack === next.stack &&
    prev.stackNum === next.stackNum &&
    prev.linkable === next.linkable &&
    prev.app_id === next.app_id &&
    prev.is_flag === next.is_flag &&
    prev.component_memory === next.component_memory &&
    areArraysEqual(prev.adjacency, next.adjacency)
  );
}

export interface TransformSnapshotOptions {
  mode: TopologyMode;
  groupId?: string | number;
  onNodesEmpty?: () => void;
}

export interface TransformSnapshotResult {
  nodes: TopologyScopeNode[];
  accessAppInfo: TopologyScopeNode[];
}

/**
 * Pure conversion from Rainbond console topology snapshot (`json_data` + `json_svg`)
 * to normalized scope nodes for both application and access (JoinMode) views.
 */
export function buildScopeNodes(
  data: TopologyRawSnapshot | null | undefined,
  options: TransformSnapshotOptions
): TransformSnapshotResult {
  const normalizedData = getSafeObject<TopologyRawSnapshot>(data);
  const jsonData = getSafeObject<Record<string, TopologyRawNode>>(normalizedData.json_data);
  const jsonSvg = getSafeObject<Record<string, string[]>>(normalizedData.json_svg);
  const keys = Object.keys(jsonData);

  if (!keys.length && options.onNodesEmpty) {
    options.onNodesEmpty();
  }

  const cloud: TopologyScopeNode = {
    id: 'The Internet',
    service_alias: 'internet',
    service_cname: 'The Internet',
    label: '网关',
    labelMinor: '',
    shape: 'cloud',
    stack: true,
    stackNum: 1,
    linkable: true,
    rank: 'internet',
    cur_status: 'running',
    adjacency: []
  };

  if (options.mode === 'access') {
    cloud.app_id = options.groupId;
  }

  const rawNodes: TopologyScopeNode[] = [];
  const groupId = options.groupId;

  keys.forEach(k => {
    if (!Object.prototype.hasOwnProperty.call(jsonData, k)) return;
    const item = getSafeObject<TopologyRawNode>(jsonData[k]);
    const adjacency = getSafeArray(jsonSvg[k]);
    let node: TopologyScopeNode;

    if (options.mode === 'access') {
      let label = item.service_cname || '';
      let stackNum = 1;
      let isFlag = false;
      let curStatus = item.cur_status;
      let componentStatus: string | undefined;

      // Preserve exact JoinMode aggregation semantics for cross-app / helm / third_party / operator
      // eslint-disable-next-line eqeqeq
      if (item.app_id == groupId && item.cur_status !== 'third_party' && item.app_type !== 'helm') {
        label = item.service_cname || '';
        stackNum = 1;
        isFlag = false;
        curStatus = item.cur_status;
        // eslint-disable-next-line eqeqeq
      } else if (item.app_id != groupId && item.cur_status !== 'third_party' && item.app_type !== 'helm' && item.cur_status !== 'operator') {
        label = item.app_name || item.service_cname || '';
        stackNum = 3;
        isFlag = true;
        curStatus = item.app_status;
        componentStatus = item.cur_status;
      } else if (item.app_type !== 'helm' && item.cur_status === 'third_party') {
        label = item.service_cname || '';
        stackNum = 1;
        isFlag = false;
        curStatus = item.cur_status;
      } else if (item.app_type === 'helm' && item.cur_status !== 'operator') {
        curStatus = 'helm';
        label = item.app_name || item.service_cname || '';
        stackNum = 3;
        isFlag = true;
        // eslint-disable-next-line eqeqeq
      } else if (item.app_id != groupId && item.cur_status === 'operator') {
        label = item.service_cname || '';
        stackNum = 1;
        isFlag = false;
        curStatus = item.cur_status;
      }

      node = {
        id: String(item.service_id || k),
        service_id: item.service_id,
        service_cname: item.service_cname,
        service_alias: item.service_alias,
        app_id: item.app_id,
        component_memory: item.component_memory,
        component_status: componentStatus,
        cur_status: curStatus,
        label,
        labelMinor: '',
        lineTip: item.lineTip,
        rank: curStatus,
        service_source: item.service_source,
        shape: 'hexagon',
        stack: true,
        stackNum,
        is_flag: isFlag,
        linkable: curStatus === 'running' ? 1 : 0,
        adjacency
      };
    } else {
      node = {
        id: String(item.service_id || k),
        service_id: item.service_id,
        service_cname: item.service_cname,
        service_alias: item.service_alias,
        cur_status: item.cur_status,
        label: item.service_cname || '',
        labelMinor: '',
        lineTip: item.lineTip,
        rank: item.cur_status,
        service_source: item.service_source,
        shape: 'hexagon',
        stack: true,
        stackNum: 1,
        linkable: item.cur_status === 'running' ? 1 : 0,
        adjacency
      };
    }

    rawNodes.push(node);
    if (item.is_internet) {
      cloud.adjacency.push(k);
    }
  });

  if (rawNodes.length && cloud.adjacency.length) {
    rawNodes.unshift(cloud);
  }

  if (options.mode !== 'access') {
    return { nodes: rawNodes, accessAppInfo: [] };
  }

  const kept: TopologyScopeNode[] = [];
  const groupedByApp = new Map<string | number | undefined, TopologyScopeNode[]>();
  const accessAppInfo: TopologyScopeNode[] = [];

  rawNodes.forEach(node => {
    if (
      // eslint-disable-next-line eqeqeq
      node.app_id != groupId &&
      node.cur_status !== 'third_party' &&
      node.cur_status !== 'helm' &&
      node.cur_status !== 'operator'
    ) {
      const list = groupedByApp.get(node.app_id) || [];
      list.push(node);
      groupedByApp.set(node.app_id, list);
    } else {
      kept.push(node);
    }
  });

  groupedByApp.forEach(list => {
    if (list.length > 0) {
      kept.push(list[0]);
      accessAppInfo.push(...list);
    }
  });

  return { nodes: kept, accessAppInfo };
}

/**
 * O(V + E) incremental diff by node ID.
 * - Unchanged snapshots produce an empty delta (`add: null, update: null, remove: null`)
 * - Removed nodes are always reported regardless of gateway connectivity
 * - Only genuinely changed nodes enter `update`
 */
export function diffScopeNodes(
  previousById: Map<string, TopologyScopeNode> | null,
  nextNodes: TopologyScopeNode[]
): { delta: TopologyDelta; nextById: Map<string, TopologyScopeNode> | null } {
  if (nextNodes.length === 0) {
    const removed = previousById && previousById.size > 0
      ? Array.from(previousById.keys())
      : null;
    return {
      delta: { add: null, update: null, remove: removed },
      nextById: null
    };
  }

  const nextById = new Map<string, TopologyScopeNode>();
  nextNodes.forEach(node => {
    nextById.set(node.id, node);
  });

  if (!previousById || previousById.size === 0) {
    return {
      delta: { add: nextNodes, update: null, remove: null },
      nextById
    };
  }

  const added: TopologyScopeNode[] = [];
  const updated: TopologyScopeNode[] = [];
  const removed: string[] = [];

  nextNodes.forEach(nextNode => {
    const prevNode = previousById.get(nextNode.id);
    if (!prevNode) {
      added.push(nextNode);
    } else if (!isNodeEqual(prevNode, nextNode)) {
      updated.push(nextNode);
    }
  });

  previousById.forEach((_, prevId) => {
    if (!nextById.has(prevId)) {
      removed.push(prevId);
    }
  });

  return {
    delta: {
      add: added.length > 0 ? added : null,
      update: updated.length > 0 ? updated : null,
      remove: removed.length > 0 ? removed : null
    },
    nextById
  };
}

export function extractOperatorNodes(data: TopologyRawSnapshot | null | undefined) {
  const normalizedData = getSafeObject<TopologyRawSnapshot>(data);
  const jsonData = getSafeObject<Record<string, TopologyRawNode>>(normalizedData.json_data);
  const jsonSvg = getSafeObject<Record<string, string[]>>(normalizedData.json_svg);
  const operators: any[] = [];

  Object.keys(jsonData).forEach(k => {
    if (!Object.prototype.hasOwnProperty.call(jsonData, k)) return;
    const item = getSafeObject<TopologyRawNode>(jsonData[k]);
    if (item.cur_status === 'operator') {
      operators.push({
        cur_status: item.cur_status,
        service_cname: item.service_cname,
        service_id: item.service_id,
        service_alias: item.service_alias,
        component_cpu: item.component_cpu,
        component_disk: item.component_disk,
        component_memory: item.component_memory,
        id: item.service_id,
        label: item.service_cname,
        lineTip: item.lineTip,
        pod: item.pod,
        kind: item.kind,
        labelMinor: '',
        shape: 'hexagon',
        service_source: item.service_source,
        stack: true,
        stackNum: 1,
        runtime: item.runtime,
        readyReplicas: item.readyReplicas,
        linkable: 0,
        adjacency: getSafeArray(jsonSvg[k])
      });
    }
  });

  return operators;
}
