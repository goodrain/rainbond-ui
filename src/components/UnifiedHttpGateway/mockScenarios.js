// 模拟后端 GET /api/v1/.../gateway/capabilities 返回的网关入口与插件 JSON Schema。
// 前端主代码完全不硬编码 APISIX / Traefik / Envoy 私有表单，全部通过 extensionSchemas 动态渲染。

export const APISIX_EXTENSION_SCHEMAS = [
  {
    key: 'apisix.jwt-auth',
    title: 'JWT 认证',
    pluginName: 'jwt-auth',
    description: '基于 APISIX jwt-auth 插件在网关层校验请求的 JWT 令牌',
    fields: [
      {
        name: 'header',
        label: 'Header 字段',
        type: 'string',
        default: 'authorization',
        placeholder: 'authorization',
        description: '从哪个请求头读取 JWT 令牌，默认为 authorization'
      },
      {
        name: 'query',
        label: 'Query 参数名',
        type: 'string',
        default: 'jwt',
        placeholder: 'jwt',
        description: '从 URL 查询参数读取 JWT 时的参数名（优先级低于 Header）'
      },
      {
        name: 'cookie',
        label: 'Cookie 名称',
        type: 'string',
        default: 'jwt',
        placeholder: 'jwt',
        description: '从 Cookie 读取 JWT 时的键名'
      },
      {
        name: 'claims_to_verify',
        label: '校验声明 (Claims)',
        type: 'multiselect',
        default: ['exp'],
        options: [
          { value: 'exp', label: 'exp（过期时间）' },
          { value: 'nbf', label: 'nbf（生效时间）' }
        ],
        placeholder: '选择需要校验的 JWT 声明',
        description: '指定校验的 JWT 标准声明字段'
      },
      {
        name: 'anonymous_consumer',
        label: '匿名消费者',
        type: 'string',
        placeholder: '可选，校验失败时回退的匿名 Consumer',
        description: '配置后允许未携带令牌的请求以指定匿名身份放行'
      },
      {
        name: 'hide_credentials',
        label: '向上游隐藏凭据',
        type: 'boolean',
        default: false,
        description: '开启后，校验通过转发至上游组件前移除请求中的 JWT 凭据'
      },
      {
        name: 'store_in_ctx',
        label: '令牌写入上下文',
        type: 'boolean',
        default: false,
        description: '将解析后的 JWT Payload 写入 APISIX ctx 供下游插件使用'
      }
    ]
  },
  {
    key: 'apisix.limit-req',
    title: '漏桶限流',
    pluginName: 'limit-req',
    description: '按指定速率与突发量限制每秒请求数，超出返回拒绝状态码',
    fields: [
      {
        name: 'rate',
        label: '速率 (次/秒)',
        type: 'integer',
        required: true,
        min: 1,
        default: 100,
        placeholder: '例如 100',
        description: '允许的平均每秒请求速率'
      },
      {
        name: 'burst',
        label: '突发上限',
        type: 'integer',
        required: true,
        min: 0,
        default: 200,
        placeholder: '例如 200',
        description: '超过 rate 后允许延迟处理的突发请求数'
      },
      {
        name: 'key',
        label: '限流维度',
        type: 'select',
        default: 'remote_addr',
        options: [
          { value: 'remote_addr', label: '客户端 IP (remote_addr)' },
          { value: 'http_x_forwarded_for', label: '代理透传 IP (X-Forwarded-For)' },
          { value: 'consumer_name', label: '消费者名称 (consumer_name)' }
        ],
        description: '按什么维度统计限流计数'
      },
      {
        name: 'rejected_code',
        label: '拒绝状态码',
        type: 'integer',
        min: 200,
        max: 599,
        default: 503,
        placeholder: '503'
      },
      {
        name: 'nodelay',
        label: '突发请求不延迟',
        type: 'boolean',
        default: false,
        description: '开启后突发范围内的请求立即放行，不排队等待'
      }
    ]
  },
  {
    key: 'apisix.cors',
    title: 'CORS 跨域',
    pluginName: 'cors',
    description: '为路由统一注入浏览器跨域响应头',
    fields: [
      {
        name: 'allow_origins',
        label: '允许的 Origin',
        type: 'string',
        default: '*',
        placeholder: '如 https://app.example.com 或 *'
      },
      {
        name: 'allow_methods',
        label: '允许的 HTTP 方法',
        type: 'multiselect',
        default: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        options: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']
      },
      {
        name: 'max_age',
        label: '预检缓存时间 (秒)',
        type: 'integer',
        min: 0,
        default: 600,
        placeholder: '600'
      },
      {
        name: 'allow_credential',
        label: '允许携带 Cookie 凭据',
        type: 'boolean',
        default: false
      }
    ]
  },
  {
    key: 'apisix.ip-restriction',
    title: 'IP 访问控制',
    pluginName: 'ip-restriction',
    description: '基于 CIDR 网段设置允许或禁止访问的客户端 IP',
    fields: [
      {
        name: 'whitelist',
        label: '白名单网段',
        type: 'string',
        placeholder: '多个用逗号分隔，如 10.0.0.0/8, 192.168.1.0/24'
      },
      {
        name: 'blacklist',
        label: '黑名单网段',
        type: 'string',
        placeholder: '多个用逗号分隔，如 203.0.113.0/24'
      },
      {
        name: 'message',
        label: '拒绝提示文案',
        type: 'string',
        default: 'Your IP address is not allowed',
        placeholder: '拒绝访问时返回的提示信息'
      }
    ]
  }
];

export const TRAEFIK_EXTENSION_SCHEMAS = [
  {
    key: 'traefik.ratelimit',
    title: '请求限流',
    pluginName: 'RateLimit Middleware',
    description: '基于 Traefik Middleware 限制平均请求速率',
    fields: [
      { name: 'average', label: '平均速率 (次/秒)', type: 'integer', required: true, min: 1, default: 100 },
      { name: 'burst', label: '突发上限', type: 'integer', min: 1, default: 200 }
    ]
  },
  {
    key: 'traefik.ipallowlist',
    title: 'IP 白名单',
    pluginName: 'IPAllowList Middleware',
    description: '仅放行指定网段的客户端请求',
    fields: [
      { name: 'sourceRange', label: '允许网段 (CIDR)', type: 'string', placeholder: '10.0.0.0/8, 192.168.1.0/24' }
    ]
  }
];

export const GATEWAY_PROFILES = {
  // 默认展示：集群已启用 APISIX 网关插件（同时也支持 Traefik / Ingress 入口切换），
  // 打开「高级设置 → 网关扩展」即可直接体验 jwt-auth、limit-req、cors、ip-restriction 的 JSON Schema 动态渲染！
  apisix: {
    defaultEntrypointId: 'gw-apisix',
    defaultDomain: '127.0.0.1.sslip.io',
    entrypoints: [
      {
        id: 'gw-apisix',
        kind: 'gateway',
        name: 'APISIX 网关 (Gateway API)',
        managedByRainbond: true,
        features: { trafficSplit: true, httpFilters: true },
        extensionSchemas: APISIX_EXTENSION_SCHEMAS
      },
      {
        id: 'gw-traefik',
        kind: 'gateway',
        name: 'Traefik 默认网关 (Gateway API)',
        managedByRainbond: true,
        features: { trafficSplit: true, httpFilters: true },
        extensionSchemas: TRAEFIK_EXTENSION_SCHEMAS
      },
      {
        id: 'ing-nginx',
        kind: 'ingress',
        name: '集群内置 Ingress (nginx)',
        managedByRainbond: false,
        features: { trafficSplit: false, httpFilters: false },
        extensionSchemas: []
      }
    ]
  },
  traefik: {
    defaultEntrypointId: 'gw-traefik',
    defaultDomain: '127.0.0.1.sslip.io',
    entrypoints: [
      {
        id: 'gw-traefik',
        kind: 'gateway',
        name: 'Traefik 默认网关 (Gateway API)',
        managedByRainbond: true,
        features: { trafficSplit: true, httpFilters: true },
        extensionSchemas: TRAEFIK_EXTENSION_SCHEMAS
      }
    ]
  },
  ingress: {
    defaultEntrypointId: 'ing-nginx',
    defaultDomain: 'example.com',
    entrypoints: [
      {
        id: 'ing-nginx',
        kind: 'ingress',
        name: 'nginx',
        managedByRainbond: false,
        features: { trafficSplit: false, httpFilters: false },
        extensionSchemas: []
      }
    ]
  },
  none: {
    defaultEntrypointId: '',
    defaultDomain: '127.0.0.1.sslip.io',
    entrypoints: []
  }
};

export const MOCK_CERTS = [
  { id: 'tls-wildcard-default', name: '默认泛域名证书 (*.127.0.0.1.sslip.io)' },
  { id: 'tls-prod-site', name: '官网生产证书 (shop.example.com)' }
];

export const MOCK_COMPONENTS_FALLBACK = [
  { serviceName: 'web-frontend', displayName: '商城前端 Web', ports: [80, 3000] },
  { serviceName: 'order-api', displayName: '订单核心 API', ports: [8080] },
  { serviceName: 'payment-svc', displayName: '支付服务', ports: [9000] }
];

export function getActiveProfileKey() {
  try {
    const hash = window.location.hash || '';
    const queryStr = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
    const gw = new URLSearchParams(queryStr).get('gw');
    if (gw && GATEWAY_PROFILES[gw]) return gw;
  } catch (e) {
    // ignore
  }
  return 'apisix';
}

export function createInitialRoutes(profileKey) {
  const profile = GATEWAY_PROFILES[profileKey] || GATEWAY_PROFILES.apisix;
  if (!profile.entrypoints.length) return [];
  const defaultEp = profile.entrypoints[0];

  if (profileKey === 'ingress') {
    return [
      {
        id: 'rt-1',
        entrypointId: defaultEp.id,
        host: `shop.${profile.defaultDomain}`,
        path: '/',
        https: true,
        forceHttps: false,
        certId: 'tls-wildcard-default',
        backends: [{ serviceName: 'web-frontend', displayName: '商城前端 Web', port: 80, weight: 100 }],
        rewritePrefix: '',
        headers: [],
        extensions: {},
        status: 'running'
      }
    ];
  }

  return [
    {
      id: 'rt-1',
      entrypointId: defaultEp.id,
      host: `api.${profile.defaultDomain}`,
      path: '/v1',
      https: true,
      forceHttps: true,
      certId: 'tls-wildcard-default',
      backends: [{ serviceName: 'order-api', displayName: '订单核心 API', port: 8080, weight: 100 }],
      rewritePrefix: '/',
      headers: [],
      extensions:
        profileKey === 'apisix'
          ? {
              'apisix.jwt-auth': {
                enabled: true,
                header: 'authorization',
                query: 'jwt',
                cookie: 'jwt',
                claims_to_verify: ['exp'],
                hide_credentials: true,
                store_in_ctx: false
              },
              'apisix.limit-req': {
                enabled: true,
                rate: 120,
                burst: 200,
                key: 'remote_addr',
                rejected_code: 503,
                nodelay: false
              }
            }
          : {},
      status: 'running'
    },
    {
      id: 'rt-2',
      entrypointId: defaultEp.id,
      host: `shop.${profile.defaultDomain}`,
      path: '/',
      https: false,
      forceHttps: false,
      certId: '',
      backends: [{ serviceName: 'web-frontend', displayName: '商城前端 Web', port: 80, weight: 100 }],
      rewritePrefix: '',
      headers: [],
      extensions: {},
      status: 'running'
    }
  ];
}
