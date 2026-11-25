// Rainbond v6 service contract over the v7 console session and scoped API.
const segment = encodeURIComponent;

export function applicationPath(team, cluster, app) {
  const base = `/api/teams/${segment(team)}/clusters/${segment(cluster)}/applications`;
  return app ? `${base}/${segment(app)}` : base;
}

function group(app) {
  return {
    group_id: app.group_id, region_app_id: app.id,
    group_name: app.name, app_name: app.name,
    k8s_app: app.k8s_name, region_name: app.cluster_id, team_name: app.team_id,
    app_type: app.kind, governance_mode: app.governance_mode,
    service_num: app.component_count, service_count: app.component_count,
    status: 'UNKNOWN', accesses: [],
    create_time: app.created_at, update_time: app.updated_at,
  };
}

function service(component, app) {
  const runtime = component.runtime || {};
  return {
    service_id: component.id, service_alias: component.alias,
    service_cname: component.display_name, k8s_component_name: component.k8s_name,
    service_region: component.cluster_id, service_source: component.source_kind,
    group_id: app.group_id, group_name: app.name,
    create_status: (component.source_kind === 'docker_image' && component.creation_state === 'creating' || ['created', 'ready', 'complete'].includes(component.creation_state)) ? 'complete' : component.creation_state,
    extend_method: runtime.workload_kind, arch: runtime.architecture,
    min_node: runtime.replicas, min_cpu: runtime.cpu_milli, min_memory: runtime.memory_mib,
    build_upgrade: component.build_upgrade !== false, image: component.image_ref, deploy_version: component.version, language: component.language,
    desc: component.description, code_from: component.code_from,
  };
}

export function adaptConsoleRequest(url, options, scope, send) {
  const path = url.split('?')[0];
  const method = (options.method || 'get').toLowerCase();
  const params = options.params || {};
  const data = options.data || {};
  const bean = value => ({ bean: value, status_code: 200, _code: 200 });
  const list = (value, fields = {}) => ({ list: value, status_code: 200, _code: 200, ...fields });
  const fetchAPI = (path, map, settings = {}) =>
    send(path, { ...options, params: undefined, data: undefined, method: 'get', native: true, ...settings })
      .then(value => value && map(value));

  // Keep the monitor Tab and iframe callback data contracts with no curve requests.
  if (/\/monitor(?:\/|$)/.test(path) && method === 'get') {
    return Promise.resolve(list([], { bean: { result: [], data: { result: [] } } }));
  }
  if (path === '/console/users/logout') {
    return send(path, { ...options, method: 'post' });
  }
  if (/\/kclusters$/.test(path) && path.startsWith('/console/proxy/enterprise-server/') && method === 'post' && data.provider_name === 'custom') {
    return send(path, { ...options, data: { name: data.name, kubeconfig: data.kubeconfig, provider_name: 'custom' } });
  }
  const enterprise = path.match(/^\/console\/enterprise\/([^/]+)\/(info|regions)$/);
  if (enterprise && method === 'get') {
    const [, id, resource] = enterprise;
    if (resource === 'regions') {
      return send(`/console/proxy/enterprise-server/api/v1/enterprises/${id}/kclusters`, options)
        .then(response => {
          if (!response) return response;
          const clusters = response.list || (response.bean && response.bean.clusters) || [];
          return list(clusters.map(c => ({
            ...c, enterprise_id: id, region_id: c.region_id || c.cluster_id || c.id,
            region_name: c.region_name || c.name, region_alias: c.region_alias || c.name,
          })));
        });
    }
    return send('/console/enterprises', options).then(response => {
      const item = response && (response.list || []).find(e => e.enterprise_id === id);
      return item ? bean(item) : undefined;
    });
  }
  if (['/console/custom_configs', '/console/users/custom_configs'].includes(path) && ['get', 'put'].includes(method)) {
    // The original topology guide records dismissal through this service.
    const key = 'rainbond-v7.guide.' + path;
    let flags = {};
    try { flags = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (_) {}
    if (method === 'put' && Array.isArray(data)) {
      data.forEach(entry => { if (entry && typeof entry.key === 'string') flags[entry.key] = Boolean(entry.value); });
      localStorage.setItem(key, JSON.stringify(flags));
    }
    return Promise.resolve(list(Object.entries(flags).map(([key, value]) => ({ key, value }))));
  }

  const teamRequest = path.match(/^\/console\/teams\/([^/]+)\/(.+)$/);
  if (!teamRequest) return undefined;
  const [, team, resource] = teamRequest;
  const cluster = params.region_name || scope.cluster;
  if (method === 'get' && ['overview/groups', 'apps'].includes(resource)) {
    const query = { search: params.query, page: params.page, page_size: params.page_size || (resource === 'overview/groups' ? 100 : 20) };
    return fetchAPI(applicationPath(team, cluster), value => list(value.applications.map(group), { bean: { total: value.total } }), { params: query });
  }
  if (method === 'get' && ['detail', 'region/query', 'overview'].includes(resource)) {
    return send('/console/users/details', { ...options, params: { team_name: team } }).then(response => {
      if (!response) return response;
      const selected = (response.bean.teams || []).find(item => item.team_name === team);
      if (resource === 'region/query') return list(selected ? selected.region : []);
      if (!selected) return undefined;
      return bean({ ...selected, eid: response.bean.enterprise_id });
    });
  }
  if (method === 'get' && ['service/group', 'regions/' + cluster + '/components'].includes(resource) && scope.app && params.group_id !== '-1') {
    return fetchAPI(applicationPath(team, cluster, params.group_id || scope.app), app => {
      const members = (app.members || []).map(c => service(c, app));
      return list(members, { bean: { total: members.length } });
    });
  }
  const groupRead = resource.match(/^groups\/([^/]+)(?:\/(status|services))?$/);
  if (groupRead && groupRead[2] && method === 'get') {
    const [, id, type] = groupRead;
    return fetchAPI(applicationPath(team, cluster, id), app => {
      if (type === 'services') return list((app.members || []).map(c => service(c, app)));
      if (type === 'status') return list({ status: 'UNKNOWN', memory: 0, cpu: 0, disk: 0 });
    });
  }

  return undefined;
}
