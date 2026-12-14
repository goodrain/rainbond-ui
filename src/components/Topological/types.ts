import type React from 'react';

export type TopologyMode = 'application' | 'access';

export interface LegacyRequestOptions {
  url: string;
  method?: string;
  data?: unknown;
  timeout?: number;
  success?: (response: any) => void;
  error?: (error: any) => void;
}

export interface CancelableRequest<T = any> extends Promise<T> {
  abort: () => void;
}

export interface TopologyWeavescopeConfig {
  zoomDisabled?: boolean;
  getNodes?: () => TopologyDelta;
}

export interface TopologyBridge {
  getNodeUrl: () => string;
  getTopologyScope?: () => string;
  getNodeVisitUrl?: () => string;
  getAppName?: () => string;
  getTenantName?: () => string;
  getRegion?: () => string;
  getGroupId?: () => string | number;
  getMonitor?: (
    success: (response: any) => void,
    error?: (error: any) => void
  ) => void;
  getServiceAlias?: () => string;
  clickBackground?: () => void;
  clickNode?: (id: string, alias: string) => void;
  handleClickService?: (nodeDetails: any, isFlag?: boolean) => void;
  handleClickRelation?: (relation: any) => void;
  handleClickTerminal?: (nodeDetails: any) => void;
  handleClickVisit?: (nodeDetails: any) => void;
  handleClickBuild?: (action: string, nodeDetails: any) => void;
  handleClickUpdate?: (action: string, nodeDetails: any) => void;
  handleClickStart?: (action: string, nodeDetails: any) => void;
  handleClickCloses?: (action: string, nodeDetails: any) => void;
  handleClickDelete?: (action: string, nodeDetails: any) => void;
  onEdgeCreated?: (edgeData: Record<string, any>) => void;
  onEdgeDeleted?: (edgeData: Record<string, any>) => void;
  onNodesEmpty?: () => void;
  weavescope?: TopologyWeavescopeConfig;
  request?: (options: LegacyRequestOptions) => CancelableRequest;
}

export interface TopologyRawNode {
  service_id?: string;
  service_alias?: string;
  service_cname?: string;
  cur_status?: string;
  service_source?: string;
  lineTip?: string;
  is_internet?: boolean;
  node_num?: number;
  app_id?: string | number;
  app_name?: string;
  app_status?: string;
  app_type?: string;
  component_memory?: number | string;
  component_cpu?: number | string;
  component_disk?: number | string;
  pod?: any;
  kind?: string;
  runtime?: any;
  readyReplicas?: number;
}

export interface TopologyRawSnapshot {
  json_data?: Record<string, TopologyRawNode>;
  json_svg?: Record<string, string[]>;
}

export interface TopologyScopeNode {
  id: string;
  service_id?: string;
  service_alias?: string;
  service_cname?: string;
  label: string;
  labelMinor: string;
  cur_status?: string;
  component_status?: string;
  rank?: string;
  service_source?: string;
  lineTip?: string;
  shape: string;
  stack: boolean;
  stackNum: number;
  linkable: number | boolean;
  adjacency: string[];
  app_id?: string | number;
  is_flag?: boolean;
  component_memory?: number | string;
}

export interface TopologyDelta {
  add: TopologyScopeNode[] | null;
  update: TopologyScopeNode[] | null;
  remove: string[] | null;
}

export interface TopologyPoint {
  x: number;
  y: number;
}

export interface TopologyRuntime {
  instanceId: string;
  mode: TopologyMode;
  bridge: TopologyBridge;
  getContainer: () => HTMLDivElement | null;
  getSvg: () => SVGSVGElement | null;
  setSvg: (svg: SVGSVGElement | null) => void;
  getPointFromClient: (clientX: number, clientY: number) => TopologyPoint;
  getViewportSize: () => { width: number; height: number };
  request: (options: LegacyRequestOptions) => CancelableRequest;
  setTimeout: (callback: (...args: any[]) => void, delay?: number, ...args: any[]) => number;
  clearTimeout: (id: number) => void;
  setInterval: (callback: (...args: any[]) => void, delay?: number, ...args: any[]) => number;
  clearInterval: (id: number) => void;
  isDisposed: () => boolean;
  layoutCaches: Record<string, any>;
  previousNodesById: Map<string, TopologyScopeNode> | null;
  accessAppInfo: TopologyScopeNode[];
  pollingController: {
    refresh: () => void;
    stop: () => void;
  } | null;
  destroy: () => void;
}

export interface TopologyHostProps {
  bridge: TopologyBridge;
  mode?: TopologyMode;
  selectedServiceAlias?: string;
}

export interface TopologyHostHandle {
  refresh: () => void;
  clearSelection: () => void;
  selectServiceAlias: (alias?: string) => void;
}

export type TopologyContextValue = TopologyRuntime;
export type TopologyReactRef<T> = React.RefObject<T>;
