import React, { useState, useEffect, useMemo } from 'react';
import { connect } from 'dva';
import {
  Button,
  Input,
  Tag,
  Icon,
  Popconfirm,
  notification
} from 'antd';
import ModernIcon from '../ModernIcon';
import globalUtil from '../../utils/global';
import InlineRouteEditor from './InlineRouteEditor';
import { formatExtensionSummary } from './SchemaPluginForm';
import {
  GATEWAY_PROFILES,
  MOCK_CERTS,
  MOCK_COMPONENTS_FALLBACK,
  getActiveProfileKey,
  createInitialRoutes
} from './mockScenarios';
import styles from './index.less';

function UnifiedHttpGateway({
  dispatch,
  appID,
  focusComponent,
  focusComponentName,
  focusPort,
  onClearFocus
}) {
  const [profileKey, setProfileKey] = useState(() => getActiveProfileKey());
  const [routes, setRoutes] = useState(() => createInitialRoutes(getActiveProfileKey()));
  const [searchKey, setSearchKey] = useState('');
  const [creatingRoute, setCreatingRoute] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [expandedDetailId, setExpandedDetailId] = useState(null);
  const [realComponents, setRealComponents] = useState([]);

  const profile = GATEWAY_PROFILES[profileKey] || GATEWAY_PROFILES.traefik;
  const entrypoints = profile.entrypoints || [];
  const defaultEp =
    entrypoints.find(e => e.id === profile.defaultEntrypointId) || entrypoints[0] || null;

  useEffect(() => {
    const teamName = globalUtil.getCurrTeamName();
    const regionName = globalUtil.getCurrRegionName();
    if (!dispatch || !teamName || !regionName || !appID) return;
    dispatch({
      type: 'application/fetchApps',
      payload: {
        team_name: teamName,
        region_name: regionName,
        group_id: appID,
        page: 1,
        page_size: 100
      },
      callback: res => {
        const list = (res && res.list) || [];
        if (list.length > 0) {
          setRealComponents(
            list.map(item => ({
              serviceName: item.k8s_component_name || item.service_alias,
              displayName: item.service_cname || item.service_alias,
              ports: [80, 8080]
            }))
          );
        }
      },
      handleError: () => {}
    });
  }, [dispatch, appID]);

  const components = useMemo(() => {
    const base = realComponents.length > 0 ? [...realComponents] : [...MOCK_COMPONENTS_FALLBACK];
    if (focusComponent && !base.some(c => c.serviceName === focusComponent)) {
      base.unshift({
        serviceName: focusComponent,
        displayName: focusComponentName || focusComponent,
        ports: [focusPort || 80]
      });
    }
    return base;
  }, [realComponents, focusComponent, focusComponentName, focusPort]);

  useEffect(() => {
    if (!focusComponent || !defaultEp) return;
    const matched = routes.find(r =>
      (r.backends || []).some(
        b => b.serviceName === focusComponent && (!focusPort || Number(b.port) === Number(focusPort))
      )
    );
    if (matched) {
      setCreatingRoute(null);
      setExpandedDetailId(null);
      setEditingId(matched.id);
    } else {
      setEditingId(null);
      setExpandedDetailId(null);
      setCreatingRoute({
        id: '',
        entrypointId: defaultEp.id,
        host: `${focusComponent}.${profile.defaultDomain}`,
        path: '/',
        https: false,
        forceHttps: false,
        certId: '',
        backends: [
          {
            serviceName: focusComponent,
            displayName: focusComponentName || focusComponent,
            port: focusPort || 80,
            weight: 100
          }
        ],
        rewritePrefix: '',
        headers: [],
        extensions: {},
        status: 'running'
      });
    }
  }, [focusComponent, focusComponentName, focusPort]);

  const handleToggleCreate = () => {
    if (creatingRoute) {
      setCreatingRoute(null);
      return;
    }
    if (!defaultEp) return;
    const firstComp = components[0];
    setEditingId(null);
    setCreatingRoute({
      id: '',
      entrypointId: defaultEp.id,
      host: `app.${profile.defaultDomain}`,
      path: '/',
      https: false,
      forceHttps: false,
      certId: '',
      backends: firstComp
        ? [
            {
              serviceName: firstComp.serviceName,
              displayName: firstComp.displayName,
              port: (firstComp.ports && firstComp.ports[0]) || 80,
              weight: 100
            }
          ]
        : [],
      rewritePrefix: '',
      headers: [],
      extensions: {},
      status: 'running'
    });
  };

  const handleToggleDetail = id => {
    setExpandedDetailId(prev => (prev === id ? null : id));
  };

  const handleStartEdit = id => {
    setCreatingRoute(null);
    setExpandedDetailId(null);
    setEditingId(id);
  };

  const handleCreateSave = saved => {
    setRoutes(prev => [{ ...saved, id: `rt-${Date.now()}` }, ...prev]);
    setCreatingRoute(null);
    notification.success({ message: '已添加访问域名' });
  };

  const handleEditSave = saved => {
    setRoutes(prev => prev.map(r => (r.id === saved.id ? saved : r)));
    setEditingId(null);
    notification.success({ message: '域名配置已更新' });
  };

  const handleDelete = id => {
    setRoutes(prev => prev.filter(r => r.id !== id));
    if (editingId === id) setEditingId(null);
    if (expandedDetailId === id) setExpandedDetailId(null);
    notification.success({ message: '已删除' });
  };

  const filteredRoutes = useMemo(() => {
    return routes.filter(r => {
      if (focusComponent) {
        const hit = (r.backends || []).some(
          b => b.serviceName === focusComponent && (!focusPort || Number(b.port) === Number(focusPort))
        );
        if (!hit) return false;
      }
      if (!searchKey.trim()) return true;
      const q = searchKey.trim().toLowerCase();
      return (
        (r.host || '').toLowerCase().includes(q) ||
        (r.path || '').toLowerCase().includes(q) ||
        (r.backends || []).some(
          b =>
            (b.displayName || '').toLowerCase().includes(q) ||
            (b.serviceName || '').toLowerCase().includes(q)
        )
      );
    });
  }, [routes, searchKey, focusComponent, focusPort]);

  if (entrypoints.length === 0) {
    return (
      <div className={styles.emptyBox}>
        <ModernIcon name="gateway" size={28} />
        <div style={{ fontSize: 15, fontWeight: 600, color: '#111827' }}>
          当前集群尚未开启域名访问网关
        </div>
        <div style={{ fontSize: 13, color: '#6b7280', maxWidth: 420 }}>
          开启默认网关后即可为应用配置自定义域名与 HTTPS 证书，也可先通过 TCP/UDP 端口访问。
        </div>
        <Button
          type="primary"
          onClick={() => {
            setProfileKey('traefik');
            setRoutes(createInitialRoutes('traefik'));
          }}
        >
          启用默认网关
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      {/* 极简顶部工具栏 */}
      <div className={styles.toolbar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Input.Search
            placeholder="搜索域名或组件"
            value={searchKey}
            onChange={e => setSearchKey(e.target.value)}
            style={{ width: 220 }}
            allowClear
          />
          {focusComponent && (
            <Tag
              color="blue"
              closable
              onClose={onClearFocus}
              style={{ margin: 0, height: 28, lineHeight: '26px', borderRadius: 8 }}
            >
              仅看组件：{focusComponentName || focusComponent}
              {focusPort ? ` : ${focusPort}` : ''}
            </Tag>
          )}
        </div>
        <Button type="primary" onClick={handleToggleCreate}>
          {creatingRoute ? '收起添加' : '+ 添加域名'}
        </Button>
      </div>

      {/* 顶部快捷创建卡 */}
      {creatingRoute && (
        <InlineRouteEditor
          mode="create"
          route={creatingRoute}
          entrypoints={entrypoints}
          components={components}
          onCancel={() => setCreatingRoute(null)}
          onSave={handleCreateSave}
        />
      )}

      {/* 极简三列表格：点击左侧箭头展开只读详情，点编辑原地变为与「添加域名」100% 一致的卡片 */}
      <div className={styles.listSurface}>
        <div className={styles.listHead}>
          <div className={styles.colExpand} />
          <div className={styles.colAddress}>访问地址</div>
          <div className={styles.colTarget}>目标组件</div>
          <div className={styles.colActions}>操作</div>
        </div>

        {filteredRoutes.length === 0 ? (
          <div className={styles.emptyListBody}>
            暂无访问域名，点击右上角「+ 添加域名」即可配置
          </div>
        ) : (
          filteredRoutes.map(row => {
            const url = `${row.https ? 'https' : 'http'}://${row.host}${row.path === '/' ? '' : row.path}`;
            const isEditing = editingId === row.id;
            const isExpanded = expandedDetailId === row.id;

            // 编辑态与添加态使用完全一致的蓝边白卡
            if (isEditing) {
              return (
                <div key={row.id} className={styles.editingSlot}>
                  <InlineRouteEditor
                    mode="edit"
                    route={row}
                    entrypoints={entrypoints}
                    components={components}
                    onCancel={() => setEditingId(null)}
                    onSave={handleEditSave}
                  />
                </div>
              );
            }

            const ep = entrypoints.find(e => e.id === row.entrypointId);
            const epSchemas = (ep && ep.extensionSchemas) || [];
            const certObj = MOCK_CERTS.find(c => c.id === row.certId);
            const activeExtensions = Object.entries(row.extensions || {})
              .filter(([, v]) => v && v.enabled !== false)
              .map(([k, v]) => {
                const schema = epSchemas.find(s => s.key === k);
                if (!schema) return null;
                return {
                  key: k,
                  title: schema.title,
                  pluginName: schema.pluginName,
                  summary: formatExtensionSummary(schema, v)
                };
              })
              .filter(Boolean);

            return (
              <div key={row.id} className={styles.listRowBlock}>
                <div className={styles.listRow}>
                  <div className={styles.colExpand}>
                    <button
                      type="button"
                      className={styles.expandBtn}
                      title={isExpanded ? '收起详情' : '查看详情'}
                      onClick={() => handleToggleDetail(row.id)}
                    >
                      <Icon type={isExpanded ? 'down' : 'right'} style={{ fontSize: 10 }} />
                    </button>
                  </div>

                  <div className={styles.colAddress}>
                    <div className={styles.addressLine}>
                      <span className={styles.liveDot} title="运行正常" />
                      <a
                        className={styles.domainLink}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {url}
                      </a>
                    </div>
                  </div>

                  <div className={styles.colTarget}>
                    {(row.backends || []).map((b, i) => (
                      <div key={i} className={styles.targetItem}>
                        <span>{b.displayName || b.serviceName}</span>
                        <span className={styles.portDivider}>:</span>
                        <span className={styles.portNum}>{b.port}</span>
                        {row.backends.length > 1 && (
                          <span className={styles.weightBadge}>{b.weight}%</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className={styles.colActions}>
                    <a onClick={() => handleStartEdit(row.id)}>编辑</a>
                    <Popconfirm
                      title={`确认删除域名 ${row.host}？`}
                      onConfirm={() => handleDelete(row.id)}
                    >
                      <a style={{ color: '#dc2626' }}>删除</a>
                    </Popconfirm>
                  </div>
                </div>

                {/* 下拉只读详情查看区（轻量 Key-Value，不误改） */}
                {isExpanded && (
                  <div className={styles.detailPanel}>
                    <div className={styles.detailGrid}>
                      <div className={styles.detailItem}>
                        <span className={styles.detailKey}>匹配路径</span>
                        <span className={styles.detailVal}>{row.path || '/'}</span>
                      </div>
                      <div className={styles.detailItem}>
                        <span className={styles.detailKey}>HTTPS</span>
                        <span className={styles.detailVal}>
                          {row.https
                            ? `已开启 · ${certObj ? certObj.name : row.certId || '默认证书'}${row.forceHttps ? '（自动跳转 HTTPS）' : ''}`
                            : '未开启'}
                        </span>
                      </div>
                      <div className={styles.detailItem}>
                        <span className={styles.detailKey}>路径改写</span>
                        <span className={styles.detailVal}>{row.rewritePrefix || '未设置'}</span>
                      </div>
                      {(row.headers || []).filter(h => h.name).length > 0 && (
                        <div className={styles.detailItem}>
                          <span className={styles.detailKey}>请求头</span>
                          <span className={styles.detailVal}>
                            {row.headers
                              .filter(h => h.name)
                              .map(h => `${h.name}: ${h.value}`)
                              .join('，')}
                          </span>
                        </div>
                      )}
                      {entrypoints.length > 1 && ep && (
                        <div className={styles.detailItem}>
                          <span className={styles.detailKey}>网关入口</span>
                          <span className={styles.detailVal}>{ep.name}</span>
                        </div>
                      )}
                    </div>

                    {activeExtensions.length > 0 && (
                      <div className={styles.detailExtensions}>
                        <div className={styles.detailKey} style={{ marginBottom: 6 }}>
                          已启用扩展策略
                        </div>
                        {activeExtensions.map(ext => (
                          <div key={ext.key} className={styles.detailExtRow}>
                            <span className={styles.detailExtTitle}>
                              {ext.title}
                              <span className={styles.extensionPluginSlug}>{ext.pluginName}</span>
                            </span>
                            <span className={styles.detailExtSummary}>{ext.summary}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default connect()(UnifiedHttpGateway);
