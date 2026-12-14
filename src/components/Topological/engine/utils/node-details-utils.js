function isPortActive(port) {
  const domain = port.domain_list || [];
  return Boolean(domain.length || port.is_inner_service || port.is_outer_service);
}

function filterNodePort(node) {
  const portMap = node.port_map || {};
  Object.keys(portMap).forEach(key => {
    if (!isPortActive(portMap[key])) {
      delete portMap[key];
    }
  });
}

export function getNodeList(nodeDetails = {}) {
  const nodeList = nodeDetails.result_list || [];
  const res = [];
  for (let i = 0; i < nodeList.length; i += 1) {
    const node = { ...nodeList[i], port_map: { ...(nodeList[i].port_map || {}) } };
    filterNodePort(node);
    if (Object.keys(node.port_map).length) {
      res.push(node);
    }
  }
  return res;
}

export function showDetailContent(nodeDetails) {
  return (
    nodeDetails.id === 'The Internet' ||
    nodeDetails.cur_status === 'running' ||
    nodeDetails.cur_status === 'closed'
  );
}

export function statusCN(nodeDetails) {
  const map = {
    running: '运行中',
    closed: '已关闭',
    undeploy: '未部署',
    starting: '开启中',
    startting: '开启中',
    checking: '检测中',
    stoping: '关闭中',
    stopping: '关闭中',
    abnormal: '运行异常',
    some_abnormal: '部分异常',
    third_party: '第三方组件',
    helm: 'helm'
  };
  return map[nodeDetails.cur_status] || '未知状态';
}

export function componentStatusCN(nodeDetails) {
  const map = {
    running: '运行中',
    closed: '已关闭',
    undeploy: '未部署',
    starting: '开启中',
    startting: '开启中',
    checking: '检测中',
    stoping: '关闭中',
    stopping: '关闭中',
    abnormal: '运行异常',
    third_party: '第三方组件',
    helm: 'helm',
    some_abnormal: '部分异常'
  };
  return map[nodeDetails.component_status] || '未知状态';
}

export function appStatusCN(status) {
  const map = {
    RUNNING: '运行中',
    STARTING: '启动中',
    CLOSED: '已关闭',
    STOPPING: '关闭中',
    ABNORMAL: '异常',
    PARTIAL_ABNORMAL: '部分异常',
    'not-configured': '未配置',
    unknown: '未知',
    deployed: '已部署',
    superseded: '可升级',
    failed: '失败',
    uninstalled: '已卸载',
    uninstalling: '卸载中',
    'pending-install': '安装中',
    'pending-upgrade': '升级中',
    'pending-rollback': '回滚中'
  };
  return map[status] || '未知状态';
}

export function getContainerMemory(nodeDetails) {
  if (nodeDetails.cur_status !== 'running') {
    return '0M';
  }
  return `${nodeDetails.container_memory || 0}M`;
}

export function getPodNum(nodeDetails) {
  return (nodeDetails.pod_list || []).length;
}

export function getPodMemory(nodeDetails) {
  const memory = nodeDetails.container_memory || 0;
  const totalPod = (nodeDetails.pod_list || []).length;
  return totalPod ? (memory / totalPod).toFixed(0) : memory;
}
