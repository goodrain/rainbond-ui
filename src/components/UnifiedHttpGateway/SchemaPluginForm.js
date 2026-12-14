import React from 'react';
import { Input, InputNumber, Select, Switch, Tooltip, Icon } from 'antd';
import styles from './index.less';

const { Option } = Select;

// 通用 JSON Schema 字段渲染器：前端只维护 5 种受控基础控件（string/integer/boolean/select/multiselect），
// 任何网关插件（APISIX / Traefik / Envoy / Higress）只需下发 Schema 即可自动渲染同款 UI。
export default function SchemaPluginForm({ schema, value = {}, onChange }) {
  if (!schema || !Array.isArray(schema.fields)) return null;

  const handleFieldChange = (fieldName, nextVal) => {
    onChange({
      ...value,
      [fieldName]: nextVal
    });
  };

  return (
    <div className={styles.schemaFieldGrid}>
      {schema.fields.map(field => {
        const currentVal =
          value[field.name] !== undefined ? value[field.name] : field.default;

        if (field.type === 'boolean') {
          return (
            <div key={field.name} className={styles.schemaSwitchField}>
              <div className={styles.schemaFieldLabelWrap}>
                <span className={styles.schemaFieldLabel}>{field.label}</span>
                {field.description && (
                  <Tooltip title={field.description}>
                    <Icon type="question-circle" className={styles.helpIcon} />
                  </Tooltip>
                )}
              </div>
              <Switch
                size="small"
                checked={!!currentVal}
                onChange={checked => handleFieldChange(field.name, checked)}
              />
            </div>
          );
        }

        return (
          <div key={field.name} className={styles.schemaField}>
            <div className={styles.schemaFieldLabelWrap}>
              <span className={styles.schemaFieldLabel}>
                {field.label}
                {field.required && <span className={styles.required}>*</span>}
              </span>
              {field.description && (
                <Tooltip title={field.description}>
                  <Icon type="question-circle" className={styles.helpIcon} />
                </Tooltip>
              )}
            </div>

            {field.type === 'integer' && (
              <InputNumber
                size="small"
                min={field.min !== undefined ? field.min : 0}
                max={field.max !== undefined ? field.max : undefined}
                placeholder={field.placeholder}
                value={currentVal}
                onChange={v => handleFieldChange(field.name, v)}
                style={{ width: '100%' }}
              />
            )}

            {field.type === 'select' && (
              <Select
                size="small"
                placeholder={field.placeholder || '请选择'}
                value={currentVal}
                onChange={v => handleFieldChange(field.name, v)}
                style={{ width: '100%' }}
                allowClear={!field.required}
              >
                {(field.options || []).map(opt => {
                  const optVal = typeof opt === 'object' ? opt.value : opt;
                  const optLabel = typeof opt === 'object' ? opt.label : opt;
                  return (
                    <Option key={optVal} value={optVal}>
                      {optLabel}
                    </Option>
                  );
                })}
              </Select>
            )}

            {field.type === 'multiselect' && (
              <Select
                size="small"
                mode="multiple"
                placeholder={field.placeholder || '可多选'}
                value={Array.isArray(currentVal) ? currentVal : []}
                onChange={v => handleFieldChange(field.name, v)}
                style={{ width: '100%' }}
                allowClear
              >
                {(field.options || []).map(opt => {
                  const optVal = typeof opt === 'object' ? opt.value : opt;
                  const optLabel = typeof opt === 'object' ? opt.label : opt;
                  return (
                    <Option key={optVal} value={optVal}>
                      {optLabel}
                    </Option>
                  );
                })}
              </Select>
            )}

            {(!field.type || field.type === 'string') && (
              <Input
                size="small"
                placeholder={field.placeholder}
                value={currentVal || ''}
                onChange={e => handleFieldChange(field.name, e.target.value)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// 基于同一份 Schema 自动生成列表下拉只读查看区的摘要文案（零硬编码）
export function formatExtensionSummary(schema, value = {}) {
  if (!schema || !Array.isArray(schema.fields)) return '';
  const parts = [];
  schema.fields.forEach(field => {
    const val = value[field.name] !== undefined ? value[field.name] : field.default;
    if (val === undefined || val === '' || val === null) return;
    if (field.type === 'boolean') {
      if (val) parts.push(`${field.label}: 开启`);
      return;
    }
    if (Array.isArray(val)) {
      if (val.length > 0) parts.push(`${field.label}: ${val.join(', ')}`);
      return;
    }
    parts.push(`${field.label}: ${val}`);
  });
  return parts.length > 0 ? parts.join(' · ') : '使用默认参数';
}
