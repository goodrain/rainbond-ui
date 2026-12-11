export const cx = (...values) => values.filter(Boolean).join(' ');
export const statusMeta = (status) =>
  ({
    RUNNING: { label: '运行中', tone: 'success' },
    ABNORMAL: { label: '异常', tone: 'danger' },
    CLOSED: { label: '已停止', tone: 'neutral' },
    STARTING: { label: '启动中', tone: 'warning' }
  })[status] || { label: '未知', tone: 'neutral' };
export function filterApplications(
  apps,
  { query = '', status = 'all', sort = 'updated' }
) {
  const q = query.trim().toLowerCase();
  return apps
    .filter(
      (app) =>
        (!q || `${app.group_name} ${app.note}`.toLowerCase().includes(q)) &&
        (status === 'all' || app.status === status)
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.group_name.localeCompare(b.group_name)
        : new Date(b.update_time) - new Date(a.update_time)
    );
}
export function validateDeployment(values) {
  const errors = {};
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(values.service_cname.trim()))
    errors.service_cname = '使用 2–40 位小写字母、数字或连字符，以字母开头。';
  if (!values.image.trim()) errors.image = '请输入镜像地址。';
  else if (/\s/.test(values.image)) errors.image = '镜像地址不能包含空格。';
  if (
    !Number.isInteger(Number(values.container_port)) ||
    Number(values.container_port) < 1 ||
    Number(values.container_port) > 65535
  )
    errors.container_port = '端口应为 1–65535 之间的整数。';
  return errors;
}
export function parseEnvironment(text) {
  const pairs = [];
  text.split('\n').forEach((line, index) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const separator = line.indexOf('=');
    const key = line.slice(0, separator).trim();
    if (separator < 1 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key))
      throw new Error(`第 ${index + 1} 行需使用 KEY=value 格式。`);
    if (pairs.some((pair) => pair.name === key))
      throw new Error(`第 ${index + 1} 行的 ${key} 重复。`);
    pairs.push({ name: key, value: line.slice(separator + 1) });
  });
  return pairs;
}

export const formatCPU = (value) =>
  value == null
    ? '—'
    : value >= 1000
      ? `${(value / 1000).toFixed(2)} cores`
      : `${value} m`;
export const formatMemory = (value) =>
  value == null
    ? '—'
    : value >= 1024
      ? `${(value / 1024).toFixed(2)} GB`
      : `${value} MB`;
