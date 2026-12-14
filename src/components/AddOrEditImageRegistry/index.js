import { Form, Input, Modal, Select, Button, Spin, Tooltip, Icon, Radio, Alert } from 'antd';
import { connect } from 'dva';
import React, { PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import cookie from '../../utils/cookie';
import handleAPIError from '../../utils/error';
import {
  getHubTypeRules,
  getSecretIdRules,
  getDomainRules,
  getAccessKeyRules,
  getAccessSecretRules,
  getUsernameRules,
  getPasswordRules
} from './validations';
import {
  getImageRegistryDomainPlaceholder,
  getImageRegistryTypeLabel,
  isCloudImageRegistryType,
  normalizeImageRegistryType
} from '../../utils/imageRegistry';

const { Option } = Select;
const FormItem = Form.Item;

@Form.create()
@connect()
class ConfirmModal extends PureComponent {
  constructor(arg) {
    super(arg);
    const initialScope =
      (arg.data && arg.data.scope) ||
      arg.defaultScope ||
      (arg.scopeMode === 'global' ? 'global' : 'team');
    this.state = {
      language: cookie.get('language') === 'zh-CN',
      checking: true,
      checkLoading: false,
      hubType: normalizeImageRegistryType(arg.data && arg.data.hub_type),
      scope: initialScope
    };
  }
  componentDidUpdate(prevProps) {
    const { secretIdErrorKey, secretIdErrorMessage } = this.props;
    if (secretIdErrorKey && secretIdErrorKey !== prevProps.secretIdErrorKey) {
      this.setSecretIdError(secretIdErrorMessage);
    }
  }
  // 检查仓库链接状态
  handleCheckImageHub = (values) => {
    const { dispatch, clusters, onOk } = this.props;
    this.setState({ checkLoading: true });
    dispatch({
      type: 'global/checkHubLink',
      payload: {
        regionName: clusters[0].region_name,
        domain: values.domain,
        username: values.username,
        password: values.password
      },
      callback: res => {
        if (res) {
          this.setState({
            checking: false,
            checkLoading: false
          });
          onOk(values);
        }
      },
      handleError: err => {
        handleAPIError(err);
        this.setState({
          checking: true,
          checkLoading: false
        });
      }
    });
  };

  renderLabel = (labelId, tipId) => (
    <span>
      {formatMessage({ id: labelId })}
      <Tooltip title={formatMessage({ id: tipId })}>
        <Icon type="question-circle" style={{ marginLeft: 6, color: '#8c8c8c' }} />
      </Tooltip>
    </span>
  );

  handleSubmit = () => {
    const { form, onOk, scopeMode } = this.props;
    const { scope } = this.state;
    form.validateFields((err, values) => {
      if (!err && onOk) {
        // 删除域名末尾的斜杠
        if (values.domain && values.domain.endsWith('/')) {
          values.domain = values.domain.slice(0, -1);
        }
        values.hub_type = normalizeImageRegistryType(values.hub_type);
        values.scope = scopeMode === 'global' ? 'global' : (values.scope || scope || 'team');
        onOk(values);
      }
    });
  };

  setSecretIdError = message => {
    const { form } = this.props;
    form.setFields({
      secret_id: {
        value: form.getFieldValue('secret_id'),
        errors: [new Error(message || formatMessage({ id: 'placeholder.warehouse_exist' }))]
      }
    });
  };

  getModalTitle = () => {
    const { data, scopeMode, title } = this.props;
    if (title) {
      return title;
    }
    if (data) {
      return data.scope === 'global' ? '编辑全局镜像仓库' : '编辑团队镜像仓库';
    }
    if (scopeMode === 'global') {
      return '添加全局镜像仓库';
    }
    if (scopeMode === 'team') {
      return '添加团队镜像仓库';
    }
    return formatMessage({ id: 'confirmModal.add.common.image.title' });
  };

  render() {
    const { onCancel, data, form, loading, scopeMode = 'team', teamAlias } = this.props;
    const { getFieldDecorator } = form;
    const { language, checkLoading, scope } = this.state;

    const formItemLayout = {
      labelCol: { span: 24 },
      wrapperCol: { span: 24 }
    };
    const en_formItemLayout = {
      labelCol: { span: 24 },
      wrapperCol: { span: 24 }
    };
    const is_language = language ? formItemLayout : en_formItemLayout;
    const hubType = normalizeImageRegistryType(
      this.state.hubType || (data && data.hub_type) || form.getFieldValue('hub_type')
    );
    const isCloudRegistry = isCloudImageRegistryType(hubType);
    const effectiveScope = data ? (data.scope || 'team') : scope;
    const scopeHint =
      effectiveScope === 'global'
        ? '全局镜像仓库由平台统一维护，所有团队在创建组件时均可直接使用，也可设为默认构建与发布仓库。'
        : `归属当前团队${teamAlias ? `（${teamAlias}）` : ''}，仅本团队成员可见与共享，可在「团队设置 → 镜像仓库」中统一管理。`;

    return (
      <Modal
        title={this.getModalTitle()}
        visible
        onCancel={onCancel}
        bodyStyle={{
          overflowY: 'auto',
          maxHeight: 'calc(100vh - 200px)',
          scrollbarWidth: 'thin'
        }}
        footer={
          <div>
            <Button onClick={onCancel}>{formatMessage({ id: 'button.cancel' })}</Button>
            <Button type="primary" loading={loading} onClick={this.handleSubmit}>
              {formatMessage({ id: 'button.confirm' })}
            </Button>
          </div>
        }
      >

        <Form onSubmit={this.handleSubmit} layout="vertical" hideRequiredMark>
          <Spin spinning={checkLoading} tip={formatMessage({ id: 'status.checking' })}>
            {!data && scopeMode === 'selectable' ? (
              <FormItem {...is_language} label="保存位置">
                {getFieldDecorator('scope', {
                  initialValue: scope
                })(
                  <Radio.Group
                    onChange={e => this.setState({ scope: e.target.value })}
                    buttonStyle="solid"
                  >
                    <Radio.Button value="team">当前团队（推荐）</Radio.Button>
                    <Radio.Button value="global">平台全局共享</Radio.Button>
                  </Radio.Group>
                )}
              </FormItem>
            ) : null}

            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16, borderRadius: 8 }}
              message={scopeHint}
            />

            <FormItem
              {...is_language}
              label={this.renderLabel('versionUpdata_6_1.hub_type', 'confirmModal.common.image.tip.hub_type')}
            >
              {getFieldDecorator('hub_type', {
                initialValue: normalizeImageRegistryType(data && data.hub_type),
                rules: getHubTypeRules()
              })(
                <Select
                  placeholder={formatMessage({ id: 'placeholder.warehouse_name' })}
                  disabled={!!data}
                  onChange={value => this.setState({ hubType: normalizeImageRegistryType(value) })}
                >
                  <Option value="Docker">{getImageRegistryTypeLabel('Docker')}</Option>
                  <Option value="Harbor">{getImageRegistryTypeLabel('Harbor')}</Option>
                  <Option value="AliyunACR">{getImageRegistryTypeLabel('AliyunACR')}</Option>
                  <Option value="TencentTCR">{getImageRegistryTypeLabel('TencentTCR')}</Option>
                  <Option value="HuaweiSWR">{getImageRegistryTypeLabel('HuaweiSWR')}</Option>
                  <Option value="VolcanoCR">{getImageRegistryTypeLabel('VolcanoCR')}</Option>
                </Select>
              )}
            </FormItem>
            {!data && (
              <FormItem
                {...is_language}
                label={this.renderLabel('confirmModal.common.image.lable.name', 'confirmModal.common.image.tip.name')}
              >
                {getFieldDecorator('secret_id', {
                  initialValue: (data && data.secret_id) || '',
                  rules: getSecretIdRules(this.props.imageList),
                  getValueFromEvent: event => event.target.value.replace(/(^\s*)|(\s*$)/g, '')
                })(
                  <Input placeholder="例如：company-harbor、team-acr" disabled={!!data} />
                )}
              </FormItem>
            )}
            {!data && (
              <FormItem
                {...is_language}
                label={this.renderLabel('confirmModal.common.image.lable.domain', 'confirmModal.common.image.tip.domain')}
              >
                {getFieldDecorator('domain', {
                  initialValue: (data && data.domain) || '',
                  rules: getDomainRules(),
                  getValueFromEvent: event => event.target.value.replace(/(^\s*)|(\s*$)/g, '')
                })(
                  <Input placeholder={getImageRegistryDomainPlaceholder(hubType)} />
                )}
              </FormItem>
            )}
            <FormItem
              {...is_language}
              label={
                <span>
                  默认命名空间 / 项目（可选）
                  <Tooltip title="作为构建推送或浏览镜像时的默认命名空间（如 library、rainbond）">
                    <Icon type="question-circle" style={{ marginLeft: 6, color: '#8c8c8c' }} />
                  </Tooltip>
                </span>
              }
            >
              {getFieldDecorator('namespace', {
                initialValue: (data && data.namespace) || ''
              })(
                <Input placeholder="例如：library 或 rainbond（留空则按需选择）" />
              )}
            </FormItem>
            {isCloudRegistry && (
              <FormItem
                {...is_language}
                label={this.renderLabel(
                  'confirmModal.common.image.lable.access_key',
                  'confirmModal.common.image.tip.access_key'
                )}
              >
                {getFieldDecorator('access_key', {
                  initialValue: (data && data.access_key) || '',
                  rules: getAccessKeyRules()
                })(
                  <Input placeholder={formatMessage({ id: 'placeholder.access_key' })} />
                )}
              </FormItem>
            )}
            {isCloudRegistry && (
              <FormItem
                {...is_language}
                label={this.renderLabel(
                  'confirmModal.common.image.lable.access_secret',
                  'confirmModal.common.image.tip.access_secret'
                )}
              >
                {getFieldDecorator('access_secret', {
                  initialValue: '',
                  rules: getAccessSecretRules(!data)
                })(
                  <Input
                    placeholder={formatMessage({
                      id: data ? 'placeholder.secret_keep_current' : 'placeholder.access_secret'
                    })}
                    type="password"
                  />
                )}
              </FormItem>
            )}
            <FormItem
              {...is_language}
              label={this.renderLabel('confirmModal.common.image.lable.username', 'confirmModal.common.image.tip.username')}
            >
              {getFieldDecorator('username', {
                initialValue: (data && data.username) || '',
                rules: getUsernameRules()
              })(
                <Input placeholder={formatMessage({ id: 'placeholder.userName' })} />
              )}
            </FormItem>
            <FormItem
              {...is_language}
              label={this.renderLabel('confirmModal.common.image.lable.password', 'confirmModal.common.image.tip.password')}
            >
              {getFieldDecorator('password', {
                initialValue: '',
                rules: getPasswordRules(!data)
              })(
                <Input
                  placeholder={formatMessage({
                    id: data ? 'placeholder.secret_keep_current' : 'placeholder.password_1'
                  })}
                  type="password"
                />
              )}
            </FormItem>
          </Spin>
        </Form>
      </Modal>
    );
  }
}

export default ConfirmModal;
