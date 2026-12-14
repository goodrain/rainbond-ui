import React, { PureComponent } from 'react';
import { Alert, Button, Form, Icon, Input, Modal, Select, Tooltip } from 'antd';
import { GIT_PROVIDER_OPTIONS, getGitProviderMeta } from '../../utils/gitRepoMock';

const { Option } = Select;
const FormItem = Form.Item;

@Form.create()
class AddOrEditGitRepo extends PureComponent {
  constructor(props) {
    super(props);
    const initialProvider = (props.data && props.data.oauth_type) || 'gitlab';
    this.state = {
      provider: initialProvider
    };
  }

  componentDidUpdate(prevProps) {
    const { nameErrorKey, nameErrorMessage } = this.props;
    if (nameErrorKey && nameErrorKey !== prevProps.nameErrorKey) {
      const { form } = this.props;
      form.setFields({
        name: {
          value: form.getFieldValue('name'),
          errors: [new Error(nameErrorMessage || '连接名称已存在')]
        }
      });
    }
  }

  handleProviderChange = value => {
    const { form, data } = this.props;
    const meta = getGitProviderMeta(value);
    this.setState({ provider: value });
    if (!data) {
      form.setFieldsValue({
        home_url: meta.defaultUrl || ''
      });
    }
  };

  handleSubmit = () => {
    const { form, onOk } = this.props;
    form.validateFields((err, values) => {
      if (!err && onOk) {
        onOk({
          ...values,
          home_url: String(values.home_url || '').trim().replace(/\/+$/, '')
        });
      }
    });
  };

  getModalTitle = () => {
    const { data, scopeMode = 'team', title } = this.props;
    if (title) return title;
    if (data) {
      return data.scope === 'global' ? '编辑全局 Git 仓库' : '编辑团队 Git 仓库';
    }
    return scopeMode === 'global' ? '对接全局 Git 仓库' : '对接团队 Git 仓库';
  };

  render() {
    const { form, data, loading, onCancel, scopeMode = 'team', teamAlias } = this.props;
    const { getFieldDecorator } = form;
    const { provider } = this.state;
    const providerMeta = getGitProviderMeta(provider);
    const effectiveScope = data ? data.scope || scopeMode : scopeMode;
    const scopeHint =
      effectiveScope === 'global'
        ? '使用访问令牌直接对接代码仓库，无需配置 OAuth 回调。保存后，所有团队在创建源码组件时均可直接选择该仓库。'
        : `归属当前团队${teamAlias ? `（${teamAlias}）` : ''}，仅本团队成员可见与共享，无需 OAuth 登录授权，可在「团队设置 → Git 仓库」中管理。`;

    return (
      <Modal
        visible
        title={this.getModalTitle()}
        maskClosable={false}
        onCancel={onCancel}
        width={560}
        footer={
          <div>
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" loading={loading} onClick={this.handleSubmit}>
              确认保存
            </Button>
          </div>
        }
      >
        <Form layout="vertical" hideRequiredMark onSubmit={this.handleSubmit}>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 8 }}
            message={scopeHint}
          />

          <FormItem label="Git 平台类型">
            {getFieldDecorator('oauth_type', {
              initialValue: (data && data.oauth_type) || provider,
              rules: [{ required: true, message: '请选择 Git 平台类型' }]
            })(
              <Select disabled={Boolean(data)} onChange={this.handleProviderChange}>
                {GIT_PROVIDER_OPTIONS.map(item => (
                  <Option key={item.value} value={item.value}>
                    {item.label}
                  </Option>
                ))}
              </Select>
            )}
          </FormItem>

          <FormItem label="连接名称">
            {getFieldDecorator('name', {
              initialValue: (data && data.name) || '',
              rules: [
                { required: true, message: '请输入连接名称' },
                { max: 32, message: '最多输入 32 个字符' }
              ]
            })(<Input placeholder="例如：company-gitlab、team-github" />)}
          </FormItem>

          <FormItem label="服务地址">
            {getFieldDecorator('home_url', {
              initialValue: (data && data.home_url) || providerMeta.defaultUrl || '',
              rules: [
                { required: true, message: '请输入 Git 服务地址' },
                {
                  pattern: /^https?:\/\/.+/,
                  message: '请以 http:// 或 https:// 开头'
                }
              ]
            })(<Input placeholder={providerMeta.urlPlaceholder} />)}
          </FormItem>

          <FormItem
            label={
              <span>
                访问令牌（Access Token）
                <Tooltip title="用于读取代码仓库列表、分支/Tag 以及拉取私有仓库代码（如 GitHub PAT、GitLab Private Token）">
                  <Icon type="question-circle" style={{ marginLeft: 6, color: '#8c8c8c' }} />
                </Tooltip>
              </span>
            }
          >
            {getFieldDecorator('access_token', {
              initialValue: '',
              rules: data
                ? [{ max: 255, message: '令牌长度过长' }]
                : [
                    { required: true, message: '请输入访问令牌' },
                    { max: 255, message: '令牌长度过长' }
                  ]
            })(
              <Input
                type="password"
                placeholder={data ? '留空则保持当前访问令牌不变' : providerMeta.tokenPlaceholder}
              />
            )}
          </FormItem>

          <FormItem
            label={
              <span>
                默认组织 / 群组（可选）
                <Tooltip title="填写后将优先展示该组织或群组下的代码仓库">
                  <Icon type="question-circle" style={{ marginLeft: 6, color: '#8c8c8c' }} />
                </Tooltip>
              </span>
            }
          >
            {getFieldDecorator('namespace', {
              initialValue: (data && data.namespace) || ''
            })(<Input placeholder="例如：goodrain 或 platform-team（留空展示全部可见仓库）" />)}
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

export default AddOrEditGitRepo;
