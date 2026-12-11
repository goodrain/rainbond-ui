// Explicit display fixtures. Keys follow existing Rainbond application-list fields.
export const applications = [
  {
    group_id: 949,
    group_name: 'java-demo',
    note: 'Spring Boot 示例应用',
    status: 'RUNNING',
    services_num: 1,
    used_cpu: 500,
    used_mem: 1024,
    update_time: '2026-12-09T10:42:00',
    icon: 'code',
    access: 'java-demo.example.com',
    activity: [3, 5, 4, 7, 6, 9, 8, 12, 9, 11, 10, 13]
  },
  {
    group_id: 950,
    group_name: 'Rainhome-Phase1',
    note: '前后端与数据服务，一处编排',
    status: 'RUNNING',
    services_num: 4,
    used_cpu: 1500,
    used_mem: 2048,
    update_time: '2026-12-09T10:28:00',
    icon: 'layers',
    access: 'rainhome.example.com',
    activity: [2, 4, 3, 5, 4, 6, 5, 8, 6, 9, 8, 10]
  },
  {
    group_id: 951,
    group_name: 'web-frontend',
    note: 'Web 前端服务',
    status: 'RUNNING',
    services_num: 1,
    used_cpu: 250,
    used_mem: 256,
    update_time: '2026-12-09T09:18:00',
    icon: 'globe',
    access: 'web.example.com',
    activity: [7, 8, 6, 9, 7, 8, 10, 8, 7, 9, 8, 9]
  },
  {
    group_id: 952,
    group_name: 'api-service',
    note: '业务接口服务',
    status: 'ABNORMAL',
    services_num: 2,
    used_cpu: 500,
    used_mem: 512,
    update_time: '2026-12-09T08:42:00',
    icon: 'terminal',
    access: '',
    activity: [8, 8, 9, 7, 9, 6, 5, 3, 4, 2, 1, 2]
  },
  {
    group_id: 953,
    group_name: 'postgresql',
    note: 'PostgreSQL 数据库',
    status: 'RUNNING',
    services_num: 1,
    used_cpu: 500,
    used_mem: 1024,
    update_time: '2026-12-08T17:20:00',
    icon: 'database',
    access: '',
    activity: [4, 5, 5, 4, 6, 5, 5, 6, 5, 6, 5, 5]
  },
  {
    group_id: 954,
    group_name: 'redis-cache',
    note: 'Redis 缓存服务',
    status: 'RUNNING',
    services_num: 1,
    used_cpu: 100,
    used_mem: 128,
    update_time: '2026-12-08T16:40:00',
    icon: 'box',
    access: '',
    activity: [3, 4, 3, 3, 4, 3, 4, 4, 3, 4, 3, 4]
  },
  {
    group_id: 955,
    group_name: 'worker',
    note: '异步任务处理',
    status: 'CLOSED',
    services_num: 1,
    used_cpu: null,
    used_mem: null,
    update_time: '2026-12-08T14:30:00',
    icon: 'workflow',
    access: '',
    activity: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]
  },
  {
    group_id: 956,
    group_name: 'docs-site',
    note: '团队文档与使用指南',
    status: 'RUNNING',
    services_num: 1,
    used_cpu: 100,
    used_mem: 128,
    update_time: '2026-12-08T11:20:00',
    icon: 'file',
    access: 'docs.example.com',
    activity: [2, 3, 3, 4, 3, 5, 4, 4, 5, 4, 4, 5]
  }
];
export const services = [
  {
    service_alias: 'web',
    service_cname: 'web-frontend',
    status: 'RUNNING',
    image: 'nginx:1.27-alpine',
    container_port: 80,
    used_cpu: 250,
    used_mem: 256,
    x: 300,
    y: 95,
    icon: 'globe'
  },
  {
    service_alias: 'api',
    service_cname: 'api-service',
    status: 'RUNNING',
    image: 'example/api:1.4.0',
    container_port: 8080,
    used_cpu: 500,
    used_mem: 512,
    x: 300,
    y: 275,
    icon: 'terminal'
  },
  {
    service_alias: 'db',
    service_cname: 'postgresql',
    status: 'RUNNING',
    image: 'postgres:16-alpine',
    container_port: 5432,
    used_cpu: 500,
    used_mem: 1024,
    x: 145,
    y: 475,
    icon: 'database'
  },
  {
    service_alias: 'redis',
    service_cname: 'redis-cache',
    status: 'RUNNING',
    image: 'redis:7-alpine',
    container_port: 6379,
    used_cpu: 100,
    used_mem: 128,
    x: 455,
    y: 475,
    icon: 'box'
  }
];
export const routes = [
  {
    id: 'route-1',
    domain_name: 'rainhome.example.com',
    domain_path: '/',
    service_id: 'web',
    service_cname: 'web-frontend',
    container_port: 80,
    protocol: 'HTTPS',
    certificate: '自动签发',
    status: 'RUNNING'
  },
  {
    id: 'route-2',
    domain_name: 'api.example.com',
    domain_path: '/api',
    service_id: 'api',
    service_cname: 'api-service',
    container_port: 8080,
    protocol: 'HTTPS',
    certificate: '自动签发',
    status: 'RUNNING'
  },
  {
    id: 'route-3',
    domain_name: 'preview.example.com',
    domain_path: '/',
    service_id: 'web',
    service_cname: 'web-frontend',
    container_port: 80,
    protocol: 'HTTP',
    certificate: '未配置',
    status: 'CLOSED'
  }
];
export const versions = [
  {
    version_id: 'v140',
    version: 'v1.4.0',
    create_time: '2026-12-09 10:28',
    note: '更新 API 服务与前端镜像',
    operator: 'admin',
    components: 4,
    current: true
  },
  {
    version_id: 'v132',
    version: 'v1.3.2',
    create_time: '2026-12-08 16:42',
    note: '调整资源配额与环境变量',
    operator: 'admin',
    components: 4
  },
  {
    version_id: 'v131',
    version: 'v1.3.1',
    create_time: '2026-12-06 11:06',
    note: '修复健康检查配置',
    operator: 'admin',
    components: 4
  },
  {
    version_id: 'v130',
    version: 'v1.3.0',
    create_time: '2026-12-03 09:15',
    note: '添加 Redis 缓存服务',
    operator: 'admin',
    components: 4
  },
  {
    version_id: 'v120',
    version: 'v1.2.0',
    create_time: '2026-11-28 14:30',
    note: '首次发布应用快照',
    operator: 'admin',
    components: 3
  }
];
