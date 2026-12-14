export const GRAPH_VIEW_MODE = 'topo';
export const TABLE_VIEW_MODE = 'grid';
export const RESOURCE_VIEW_MODE = 'resource';

export const EDGE_ID_SEPARATOR = '---';
export const TOPOLOGY_ID_SEPARATOR = '-$-';

export const NODES_SPRING_ANIMATION_CONFIG = { stiffness: 100, damping: 20, precision: 0.01 };

export const ESC_KEY_CODE = 27;
export const BACKSPACE_KEY_CODE = 8;

export const GRAPH_VIEW_COMPLEXITY_THRESHOLD = 100;

export const VIEWPORT_RESIZE_DEBOUNCE_INTERVAL = 200;
export const ZOOM_CACHE_DEBOUNCE_INTERVAL = 500;

export const DETAILS_PANEL_WIDTH = 420;
export const DETAILS_PANEL_OFFSET = 8;
export const DETAILS_PANEL_MARGINS = {
  top: 24,
  bottom: 48,
  right: 36
};

export const UNIT_CLOUD_PATH =
  'M-1.25 0.233Q-1.25 0.44-1.104 0.587-0.957 0.733-0.75 0.733H0.667Q' +
  '0.908 0.733 1.079 0.562 1.25 0.391 1.25 0.15 1.25-0.022 1.158-0.164 1.065-0.307 0.914-0.377q' +
  '0.003-0.036 0.003-0.056 0-0.276-0.196-0.472-0.195-0.195-0.471-0.195-0.206 0-0.373 0.115-0.167' +
  ' 0.115-0.244 0.299-0.091-0.081-0.216-0.081-0.138 0-0.236 0.098-0.098 0.098-0.098 0.236 0 0.098' +
  ' 0.054 0.179-0.168 0.039-0.278 0.175-0.109 0.136-0.109 0.312z';

export const NODE_BASE_SIZE = 100;
export const EDGE_WAYPOINTS_CAP = 10;

export const CANVAS_MARGINS = {
  [GRAPH_VIEW_MODE]: { top: 0, left: 0, right: 0, bottom: 0 },
  [TABLE_VIEW_MODE]: { top: 160, left: 40, right: 40, bottom: 30 },
  [RESOURCE_VIEW_MODE]: { top: 140, left: 210, right: 40, bottom: 150 }
};

export const NODE_DETAILS_TABLE_CW = {
  XS: '32px',
  S: '50px',
  M: '70px',
  L: '85px',
  XL: '120px',
  XXL: '140px',
  XXXL: '170px'
};
