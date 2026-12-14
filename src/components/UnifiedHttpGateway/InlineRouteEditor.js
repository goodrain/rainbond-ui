import React, { useState, useEffect } from 'react';
import {
  Input,
  Select,
  Switch,
  Checkbox,
  InputNumber,
  Button,
  Icon,
  Dropdown,
  Menu,
  message
} from 'antd';
import { MOCK_CERTS } from './mockScenarios';
import SchemaPluginForm from './SchemaPluginForm';
import styles from './index.less';

const { Option } = Select;

// 紧凑内联编辑器：添加与编辑 100% 同款卡片；高级扩展按当前网关入口下发的 JSON Schema 动态渲染
export default function InlineRouteEditor({
  mode = 'create',
  route,
  entrypoints,
  components,
  onCancel,
  onSave
}) {
  const [draft, setDraft] = useState(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    if (route) {
      setDraft(JSON.parse(JSON.stringify(route)));
      setAdvancedOpen(false);
    }
  }, [route, mode]);

  if (!draft) return null;

  const selectedEp =
    (entrypoints || []).find(ep => ep.id === draft.entrypointId) ||
    (entrypoints && entrypoints[0]) ||
    null;

  const features = (selectedEp && selectedEp.features) || { trafficSplit: false, httpFilters: false };
  const extensionSchemas = (selectedEp && selectedEp.extensionSchemas) || [];
  const hasMultipleEntrypoints = (entrypoints || []).length > 1;
  const hasAnyAdvanced =
    features.httpFilters || extensionSchemas.length > 0 || hasMultipleEntrypoints;

  const extensions = draft.extensions || {};
  const addedExtKeys = Object.keys(extensions).filter(k =>
    extensionSchemas.some(s => s.key === k)
  );
  const availableToAdd = extensionSchemas.filter(s => !addedExtKeys.includes(s.key));

  const firstBackend = (draft.backends && draft.backends[0]) || {
    serviceName: components[0] ? components[0].serviceName : '',
    displayName: components[0] ? components[0].displayName : '',
    port: (components[0] && components[0].ports && components[0].ports[0]) || 80,
    weight: 100
  };
  const firstCompObj = components.find(c => c.serviceName === firstBackend.serviceName);
  const firstCompPorts = (firstCompObj && firstCompObj.ports) || [firstBackend.port || 80];

  const handleEntrypointChange = epId => {
    const nextEp = entrypoints.find(e => e.id === epId);
    setDraft(prev => ({
      ...prev,
      entrypointId: epId,
      backends:
        nextEp && !nextEp.features.trafficSplit && prev.backends.length > 1
          ? [prev.backends[0]]
          : prev.backends
    }));
  };

  const handleBackendChange = (index, patch) => {
    setDraft(prev => {
      const next = [...prev.backends];
      next[index] = { ...next[index], ...patch };
      return { ...prev, backends: next };
    });
  };

  const handleAddBackend = () => {
    const candidate =
      components.find(c => !draft.backends.some(b => b.serviceName === c.serviceName)) ||
      components[0];
    if (!candidate) return;
    setDraft(prev => ({
      ...prev,
      backends: [
        ...prev.backends,
        {
          serviceName: candidate.serviceName,
          displayName: candidate.displayName,
          port: (candidate.ports && candidate.ports[0]) || 80,
          weight: 20
        }
      ]
    }));
  };

  const handleRemoveBackend = idx => {
    setDraft(prev => ({
      ...prev,
      backends: prev.backends.filter((_, i) => i !== idx)
    }));
  };

  const handleAddHeader = () => {
    setDraft(prev => ({
      ...prev,
      headers: [...(prev.headers || []), { name: '', value: '' }]
    }));
  };

  const handleHeaderChange = (idx, field, val) => {
    setDraft(prev => {
      const list = [...(prev.headers || [])];
      list[idx] = { ...list[idx], [field]: val };
      return { ...prev, headers: list };
    });
  };

  const handleRemoveHeader = idx => {
    setDraft(prev => ({
      ...prev,
      headers: (prev.headers || []).filter((_, i) => i !== idx)
    }));
  };

  // 基于插件 Schema 默认值初始化一个新挂载的网关插件
  const handleAddExtension = schema => {
    const initial = { enabled: true };
    (schema.fields || []).forEach(f => {
      if (f.default !== undefined) initial[f.name] = f.default;
    });
    setDraft(prev => ({
      ...prev,
      extensions: {
        ...(prev.extensions || {}),
        [schema.key]: initial
      }
    }));
  };

  const handleUpdateExtension = (extKey, nextVal) => {
    setDraft(prev => ({
      ...prev,
      extensions: {
        ...(prev.extensions || {}),
        [extKey]: nextVal
      }
    }));
  };

  const handleRemoveExtension = extKey => {
    setDraft(prev => {
      const next = { ...(prev.extensions || {}) };
      delete next[extKey];
      return { ...prev, extensions: next };
    });
  };

  const handleSubmit = () => {
    if (!draft.host || !draft.host.trim()) {
      message.warning('请输入域名');
      return;
    }
    if (!draft.path || !draft.path.startsWith('/')) {
      message.warning('路径请以 / 开头');
      return;
    }
    if (draft.https && !draft.certId) {
      message.warning('开启 HTTPS 请选择证书');
      return;
    }
    // 校验必填插件 Schema 字段
    for (let i = 0; i < addedExtKeys.length; i += 1) {
      const key = addedExtKeys[i];
      const schema = extensionSchemas.find(s => s.key === key);
      const val = extensions[key] || {};
      if (schema && val.enabled !== false) {
        const missing = (schema.fields || []).find(
          f => f.required && (val[f.name] === undefined || val[f.name] === '' || val[f.name] === null)
        );
        if (missing) {
          message.warning(`请填写「${schema.title}」中的 ${missing.label}`);
          setAdvancedOpen(true);
          return;
        }
      }
    }
    onSave(draft);
  };

  const isMultiBackend = features.trafficSplit && (draft.backends || []).length > 1;
  const activeAdvancedCount =
    (draft.rewritePrefix ? 1 : 0) +
    ((draft.headers || []).filter(h => h.name).length > 0 ? 1 : 0) +
    addedExtKeys.filter(k => extensions[k] && extensions[k].enabled !== false).length;

  const addPluginMenu = (
    <Menu
      onClick={({ key }) => {
        const target = extensionSchemas.find(s => s.key === key);
        if (target) handleAddExtension(target);
      }}
    >
      {availableToAdd.map(s => (
        <Menu.Item key={s.key}>
          <div style={{ display: 'flex', flexDirection: 'column', padding: '2px 0' }}>
            <span style={{ fontWeight: 500, color: '#111827' }}>
              {s.title} <span style={{ fontSize: 12, color: '#6b7280', fontWeight: 400 }}>({s.pluginName})</span>
            </span>
            <span style={{ fontSize: 11.5, color: '#9ca3af' }}>{s.description}</span>
          </div>
        </Menu.Item>
      ))}
    </Menu>
  );

  return (
    <div className={styles.createCard}>
      {/* 第一行：最核心 3 要素横向平铺 */}
      <div className={styles.primaryRow}>
        <div className={styles.primaryFieldDomain}>
          <div className={styles.miniLabel}>
            域名<span className={styles.required}>*</span>
          </div>
          <Input
            placeholder="例如：shop.example.com"
            value={draft.host}
            onChange={e => setDraft({ ...draft, host: e.target.value })}
            onPressEnter={handleSubmit}
          />
        </div>

        <div className={styles.primaryFieldTarget}>
          <div className={styles.miniLabelRow}>
            <span className={styles.miniLabel}>
              目标组件与端口<span className={styles.required}>*</span>
            </span>
            {features.trafficSplit && (
              <a style={{ fontSize: 12 }} onClick={handleAddBackend}>
                + 分流
              </a>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Select
              value={firstBackend.serviceName}
              style={{ flex: 1, minWidth: 130 }}
              onChange={svc => {
                const found = components.find(c => c.serviceName === svc);
                handleBackendChange(0, {
                  serviceName: svc,
                  displayName: found ? found.displayName : svc,
                  port: found && found.ports && found.ports[0] ? found.ports[0] : 80
                });
              }}
            >
              {components.map(c => (
                <Option key={c.serviceName} value={c.serviceName}>
                  {c.displayName}
                </Option>
              ))}
            </Select>
            <Select
              value={firstBackend.port}
              style={{ width: 82 }}
              onChange={p => handleBackendChange(0, { port: p })}
            >
              {firstCompPorts.map(p => (
                <Option key={p} value={p}>{p}</Option>
              ))}
            </Select>
            {isMultiBackend && (
              <InputNumber
                min={1}
                max={100}
                value={firstBackend.weight}
                formatter={v => `${v}%`}
                parser={v => Number(String(v).replace('%', '')) || 100}
                style={{ width: 72 }}
                onChange={v => handleBackendChange(0, { weight: v || 100 })}
              />
            )}
          </div>
        </div>

        <div className={styles.primaryActions}>
          <Button type="primary" onClick={handleSubmit}>
            {mode === 'create' ? '添加' : '保存'}
          </Button>
          <Button onClick={onCancel}>取消</Button>
        </div>
      </div>

      {/* 额外分流后端行 */}
      {isMultiBackend && (
        <div className={styles.extraBackends}>
          {draft.backends.slice(1).map((b, i) => {
            const idx = i + 1;
            const compObj = components.find(c => c.serviceName === b.serviceName);
            const compPorts = (compObj && compObj.ports) || [b.port || 80];
            return (
              <div key={idx} className={styles.extraBackendRow}>
                <span className={styles.extraBackendTag}>分流 #{idx + 1}</span>
                <Select
                  size="small"
                  value={b.serviceName}
                  style={{ width: 180 }}
                  onChange={svc => {
                    const found = components.find(c => c.serviceName === svc);
                    handleBackendChange(idx, {
                      serviceName: svc,
                      displayName: found ? found.displayName : svc,
                      port: found && found.ports && found.ports[0] ? found.ports[0] : 80
                    });
                  }}
                >
                  {components.map(c => (
                    <Option key={c.serviceName} value={c.serviceName}>
                      {c.displayName}
                    </Option>
                  ))}
                </Select>
                <Select
                  size="small"
                  value={b.port}
                  style={{ width: 78 }}
                  onChange={p => handleBackendChange(idx, { port: p })}
                >
                  {compPorts.map(p => (
                    <Option key={p} value={p}>{p}</Option>
                  ))}
                </Select>
                <InputNumber
                  size="small"
                  min={1}
                  max={100}
                  value={b.weight}
                  formatter={v => `${v}%`}
                  parser={v => Number(String(v).replace('%', '')) || 20}
                  style={{ width: 70 }}
                  onChange={v => handleBackendChange(idx, { weight: v || 20 })}
                />
                <a style={{ color: '#dc2626', fontSize: 12 }} onClick={() => handleRemoveBackend(idx)}>
                  移除
                </a>
              </div>
            );
          })}
        </div>
      )}

      {/* 第二行：路径 + HTTPS + 高级设置折叠开关 */}
      <div className={styles.secondaryRow}>
        <div className={styles.secondaryLeft}>
          <div className={styles.inlineOption}>
            <span className={styles.inlineOptionLabel}>路径</span>
            <Input
              size="small"
              value={draft.path}
              onChange={e => setDraft({ ...draft, path: e.target.value })}
              style={{ width: 110 }}
              placeholder="/"
            />
          </div>

          <div className={styles.inlineOption}>
            <Switch
              size="small"
              checked={!!draft.https}
              onChange={checked => setDraft({ ...draft, https: checked })}
            />
            <span className={styles.inlineOptionLabel}>HTTPS</span>
          </div>

          {draft.https && (
            <>
              <Select
                size="small"
                placeholder="选择 SSL 证书"
                value={draft.certId || undefined}
                onChange={v => setDraft({ ...draft, certId: v })}
                style={{ width: 200 }}
              >
                {MOCK_CERTS.map(c => (
                  <Option key={c.id} value={c.id}>
                    {c.name}
                  </Option>
                ))}
              </Select>
              {features.httpFilters && (
                <Checkbox
                  checked={!!draft.forceHttps}
                  onChange={e => setDraft({ ...draft, forceHttps: e.target.checked })}
                  style={{ fontSize: 12.5 }}
                >
                  自动跳 HTTPS
                </Checkbox>
              )}
            </>
          )}
        </div>

        {hasAnyAdvanced && (
          <button
            type="button"
            className={styles.advancedTrigger}
            onClick={() => setAdvancedOpen(!advancedOpen)}
          >
            <Icon type={advancedOpen ? 'down' : 'right'} style={{ fontSize: 10 }} />
            <span>高级设置{activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}</span>
          </button>
        )}
      </div>

      {/* 第三区：默认折叠的高级设置（含标准规则 + JSON Schema 动态插件扩展） */}
      {hasAnyAdvanced && advancedOpen && (
        <div className={styles.advancedBox}>
          <div className={styles.advancedGrid}>
            {features.httpFilters && (
              <div>
                <div className={styles.miniLabel}>路径改写</div>
                <Input
                  size="small"
                  placeholder="可选，如将匹配前缀改写为 /"
                  value={draft.rewritePrefix || ''}
                  onChange={e => setDraft({ ...draft, rewritePrefix: e.target.value })}
                />
              </div>
            )}

            {hasMultipleEntrypoints && (
              <div>
                <div className={styles.miniLabel}>网关入口</div>
                <Select
                  size="small"
                  value={draft.entrypointId}
                  onChange={handleEntrypointChange}
                  style={{ width: '100%' }}
                >
                  {entrypoints.map(ep => (
                    <Option key={ep.id} value={ep.id}>
                      {ep.name}
                    </Option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          {features.httpFilters && (
            <div style={{ marginTop: 12 }}>
              <div className={styles.miniLabelRow}>
                <span className={styles.miniLabel}>自定义请求头</span>
                <a style={{ fontSize: 12 }} onClick={handleAddHeader}>+ 添加 Header</a>
              </div>
              {(draft.headers || []).map((h, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                  <Input
                    size="small"
                    placeholder="Header 名"
                    value={h.name}
                    onChange={e => handleHeaderChange(i, 'name', e.target.value)}
                    style={{ width: 160 }}
                  />
                  <Input
                    size="small"
                    placeholder="值"
                    value={h.value}
                    onChange={e => handleHeaderChange(i, 'value', e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <a style={{ color: '#dc2626', fontSize: 12 }} onClick={() => handleRemoveHeader(i)}>
                    删除
                  </a>
                </div>
              ))}
            </div>
          )}

          {/* 网关扩展插件区（完全由后端下发的 JSON Schema 动态驱动，支持 APISIX jwt-auth 等任意插件） */}
          {extensionSchemas.length > 0 && (
            <div className={styles.extensionSection}>
              <div className={styles.miniLabelRow} style={{ marginBottom: 10 }}>
                <span className={styles.miniLabel}>扩展策略</span>
                {availableToAdd.length > 0 && (
                  <Dropdown overlay={addPluginMenu} trigger={['click']}>
                    <a style={{ fontSize: 12.5, fontWeight: 500 }}>
                      + 添加策略 <Icon type="down" style={{ fontSize: 10 }} />
                    </a>
                  </Dropdown>
                )}
              </div>

              {addedExtKeys.length === 0 ? (
                <div className={styles.emptyExtensionHint}>
                  暂未添加扩展策略，点击右上角「+ 添加策略」按需启用（如 JWT 认证、漏桶限流、CORS 等）
                </div>
              ) : (
                <div className={styles.extensionCardList}>
                  {addedExtKeys.map(extKey => {
                    const schema = extensionSchemas.find(s => s.key === extKey);
                    if (!schema) return null;
                    const extVal = extensions[extKey] || { enabled: true };
                    const isEnabled = extVal.enabled !== false;
                    return (
                      <div key={extKey} className={styles.extensionCard}>
                        <div className={styles.extensionCardHeader}>
                          <div className={styles.extensionCardTitleWrap}>
                            <Switch
                              size="small"
                              checked={isEnabled}
                              onChange={c => handleUpdateExtension(extKey, { ...extVal, enabled: c })}
                            />
                            <span className={styles.extensionCardTitle}>{schema.title}</span>
                            <span className={styles.extensionPluginSlug}>{schema.pluginName}</span>
                          </div>
                          <a
                            style={{ color: '#9ca3af', fontSize: 12 }}
                            onClick={() => handleRemoveExtension(extKey)}
                          >
                            移除
                          </a>
                        </div>

                        {isEnabled && (
                          <div className={styles.extensionCardBody}>
                            <SchemaPluginForm
                              schema={schema}
                              value={extVal}
                              onChange={nextVal => handleUpdateExtension(extKey, nextVal)}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
