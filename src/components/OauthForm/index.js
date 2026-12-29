/* eslint-disable no-empty-pattern */
import { Button, Form, Input, Modal, Select, Switch } from 'antd';
import { connect } from 'dva';
import React, { PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import styles from './Index.less';
import {
  isIdentityType,
  callbackPath,
  callbackDomain,
  providerLabel,
  isValidHttpsOrigin,
  isValidCustomEndpointPath,
  extractCustomEndpointPath
} from '../../utils/identityOauth';

const { Option } = Select;

@connect(({ }) => ({}))
class CreateOAuthForm extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      oauthList: [],
      edit: false,
      privateList: [
        'github',
        'gitlab',
        'gitee',
        'gitea'
      ]
    };
  }
  componentDidMount() {
    this.fetchOauthType();
    const { oauthInfo } = this.props;
    if (oauthInfo) {
      this.setState({ edit: true });
    }
  }
  componentWillUpdate(props) {
    const { oauthInfo } = props;
    if (oauthInfo) {
      this.setState({ edit: true });
    }
  }

  fetchOauthType = () => {
    const { dispatch } = this.props;

    dispatch({
      type: 'user/fetchOauthType',
      callback: res => {
        if (res && res.status_code === 200) {
          this.setState({
            oauthList: res.bean && res.bean.oauth_type
          });
        }
      }
    });
  };

  handleSubmit = () => {
    this.props.form.validateFields((err, values) => {
      if (!err && this.props.onOk) {
        this.props.onOk({
          ...values,
          auto_create_user: this.props.type !== 'private' &&
            (values.oauth_type === 'gitlab' || values.oauth_type === 'custom' || isIdentityType(values.oauth_type)) && values.auto_create_user === true
        });
      }
    });
  };

  render() {
    const { getFieldDecorator, getFieldValue } = this.props.form;
    const { onCancel, loading, oauthInfo, title, type = 'public' } = this.props;
    const { edit, oauthList, privateList } = this.state;
    const formItemLayout = {
      labelCol: {
        span: 24
      },
      wrapperCol: {
        span: 24
      }
    };
    const oauthType = getFieldValue('oauth_type') || (oauthInfo && oauthInfo.oauth_type) || 'github';
    const identity = isIdentityType(oauthType);
    const isCustom = oauthType === 'custom';
    const customTypeLabel = formatMessage({ id: 'identity.custom.label' });
    const httpsOriginRule = {
      validator: (_rule, value, done) => {
        if (value === undefined || value === null || value === '') {
          done();
          return;
        }
        if (isValidHttpsOrigin(value)) {
          done();
          return;
        }
        done(formatMessage({ id: 'identity.httpsOrigin' }));
      }
    };
    const customPathRule = {
      validator: (_rule, value, done) => {
        if (value === undefined || value === null || value === '') {
          done();
          return;
        }
        if (isValidCustomEndpointPath(value)) {
          done();
          return;
        }
        done(formatMessage({ id: 'identity.custom.path.invalid' }));
      }
    };
    return (
      <Modal
        visible
        title={title || (edit ? formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.title.edit' }) : formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.title.add' }))}
        maskClosable={false}
        onOk={this.handleSubmit}
        onCancel={onCancel}
        width={600}
        footer={[
          <Button key="submit" type="primary" loading={loading} onClick={this.handleSubmit}>
            {formatMessage({ id: 'button.confirm' })}
          </Button>,
          <Button key="cancel" onClick={onCancel}> {formatMessage({ id: 'button.cancel' })}</Button>
        ]}
      >
        <Form layout="horizontal" hideRequiredMark onSubmit={this.handleSubmit}>
          <Form.Item
            className={styles.clearConform}
            {...formItemLayout}
            label={formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.oauth_type' })}
          >
            {getFieldDecorator('oauth_type', {
              initialValue: oauthInfo ? oauthInfo.oauth_type : 'github',
              rules: [{ required: true, message: formatMessage({ id: 'placeholder.oauth.oauth_type' }) }]
            })(
              <Select
                getPopupContainer={triggerNode => triggerNode.parentNode}
                disabled={edit}
                placeholder={formatMessage({ id: 'placeholder.oauth.oauth_type' })}
              >
                {type === 'private' ? (
                  oauthList &&
                  privateList.map(item => (
                    <Option key={item} value={item}>
                      {providerLabel(item, customTypeLabel)}
                    </Option>
                  ))
                ) : (
                  oauthList &&
                  oauthList.map(item => (
                    <Option key={item} value={item}>
                      {providerLabel(item, customTypeLabel)}
                    </Option>
                  ))
                )}
              </Select>
            )}
            {edit && (
              <div className={styles.conformDesc}>
                {formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.oauth_type.desc' })}
              </div>
            )}
          </Form.Item>
          <Form.Item
            className={styles.clearConform}
            {...formItemLayout}
            label={formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.name' })}
          >
            {getFieldDecorator('name', {
              initialValue: oauthInfo ? oauthInfo.name : '',
              rules: [
                { required: true, message: formatMessage({ id: 'placeholder.appShare.appPublish.name' }) },
                {
                  max: 16,
                  message: formatMessage({ id: 'placeholder.max16' })
                }
              ]
            })(<Input placeholder={formatMessage({ id: 'placeholder.appShare.appPublish.name' })} />)}
            <div className={styles.conformDesc}>{formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.name.desc' })}</div>
          </Form.Item>

          {oauthType !== 'github' &&
            oauthType !== 'aliyun' &&
            oauthType !== 'dingtalk' && oauthType !== 'feishu' && (
              <Form.Item
                className={styles.clearConform}
                {...formItemLayout}
                label={formatMessage({ id: oauthType === 'auth0' ? 'identity.auth0.domain' : 'enterpriseSetting.basicsSetting.serve.form.label.home_url' })}
              >
                {getFieldDecorator('home_url', {
                  initialValue: oauthInfo ? oauthInfo.home_url : '',
                  validateFirst: true,
                  rules: [
                    { required: true, message: formatMessage({ id: identity ? 'identity.httpsOrigin' : 'placeholder.oauth.home_url' }) },
                    identity ? httpsOriginRule : { type: 'url', message: formatMessage({ id: 'placeholder.oauth.not_url' }) },
                    {
                      max: 255,
                      message: formatMessage({ id: 'placeholder.max255' })
                    }
                  ]
                })(
                  <Input
                    disabled={edit && !identity && !isCustom}
                    placeholder={formatMessage({
                      id: oauthType === 'auth0'
                        ? 'identity.auth0.domain.placeholder'
                        : isCustom
                          ? 'identity.custom.home_url.placeholder'
                          : 'placeholder.oauth.home_url'
                    })}
                  />
                )}
                <div className={styles.conformDesc}>
                  {formatMessage({
                    id: oauthType === 'auth0'
                      ? 'identity.auth0.domain.help'
                      : isCustom
                        ? 'identity.custom.home_url.help'
                        : 'enterpriseSetting.basicsSetting.serve.form.label.home_url.desc'
                  })}
                </div>
              </Form.Item>
            )}

          {isCustom && (
            <>
              <Form.Item
                className={styles.clearConform}
                {...formItemLayout}
                label={formatMessage({ id: 'identity.custom.auth_path' })}
              >
                {getFieldDecorator('auth_path', {
                  initialValue: oauthInfo
                    ? extractCustomEndpointPath(oauthInfo.auth_url, oauthInfo.home_url, '/oauth/authorize')
                    : '',
                  validateFirst: true,
                  rules: [
                    { required: true, message: formatMessage({ id: 'identity.custom.auth_path.required' }) },
                    customPathRule,
                    { max: 200, message: formatMessage({ id: 'placeholder.max255' }) }
                  ]
                })(<Input placeholder={formatMessage({ id: 'identity.custom.auth_path.placeholder' })} />)}
                <div className={styles.conformDesc}>{formatMessage({ id: 'identity.custom.auth_path.help' })}</div>
              </Form.Item>

              <Form.Item
                className={styles.clearConform}
                {...formItemLayout}
                label={formatMessage({ id: 'identity.custom.token_path' })}
              >
                {getFieldDecorator('access_token_path', {
                  initialValue: oauthInfo
                    ? extractCustomEndpointPath(oauthInfo.access_token_url, oauthInfo.home_url, '/oauth/token')
                    : '',
                  validateFirst: true,
                  rules: [
                    { required: true, message: formatMessage({ id: 'identity.custom.token_path.required' }) },
                    customPathRule,
                    { max: 200, message: formatMessage({ id: 'placeholder.max255' }) }
                  ]
                })(<Input placeholder={formatMessage({ id: 'identity.custom.token_path.placeholder' })} />)}
                <div className={styles.conformDesc}>{formatMessage({ id: 'identity.custom.token_path.help' })}</div>
              </Form.Item>

              <Form.Item
                className={styles.clearConform}
                {...formItemLayout}
                label={formatMessage({ id: 'identity.custom.api_path' })}
              >
                {getFieldDecorator('api_path', {
                  initialValue: oauthInfo
                    ? extractCustomEndpointPath(oauthInfo.api_url, oauthInfo.home_url, '/oauth/userinfo')
                    : '',
                  validateFirst: true,
                  rules: [
                    { required: true, message: formatMessage({ id: 'identity.custom.api_path.required' }) },
                    customPathRule,
                    { max: 200, message: formatMessage({ id: 'placeholder.max255' }) }
                  ]
                })(<Input placeholder={formatMessage({ id: 'identity.custom.api_path.placeholder' })} />)}
                <div className={styles.conformDesc}>{formatMessage({ id: 'identity.custom.api_path.help' })}</div>
              </Form.Item>
            </>
          )}

          {oauthType === 'feishu' && (
            <Form.Item {...formItemLayout} label={formatMessage({ id: 'identity.feishu.tenant' })}>
              {getFieldDecorator('tenant_key', {
                initialValue: oauthInfo && oauthInfo.provider_config ? oauthInfo.provider_config.tenant_key : '',
                rules: [{ required: true, whitespace: true, message: formatMessage({ id: 'identity.feishu.tenant.required' }) }, { max: 255 }]
              })(<Input autoComplete="off" />)}
              <div className={styles.conformDesc}>{formatMessage({ id: 'identity.feishu.tenant.help' })}</div>
            </Form.Item>
          )}
          <Form.Item
            className={styles.clearConform}
            {...formItemLayout}
            label={formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.client_id' })}
          >
            {getFieldDecorator('client_id', {
              initialValue: oauthInfo ? oauthInfo.client_id : '',
              rules: [
                { required: true, message: formatMessage({ id: 'placeholder.oauth.client_id' }) },
                {
                  max: 255,
                  message: formatMessage({ id: 'placeholder.appShare.max255' })
                }
              ]
            })(<Input disabled={edit && !identity && !isCustom} placeholder={formatMessage({ id: 'placeholder.oauth.client_id' })} />)}
            <div className={styles.conformDesc}>{formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.client_id.desc' })}</div>
          </Form.Item>
          <Form.Item
            className={styles.clearConform}
            {...formItemLayout}
            label={formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.client_secret' })}
          >
            {getFieldDecorator('client_secret', {
              initialValue: identity ? '' : (oauthInfo ? oauthInfo.client_secret : ''),
              rules: [
                { required: !(identity && edit && oauthInfo.has_client_secret), message: formatMessage({ id: 'placeholder.oauth.client_secret' }) },
                {
                  max: 255,
                  message: formatMessage({ id: 'placeholder.appShare.max255' })
                }
              ]
            })(identity
              ? <Input.Password autoComplete="new-password" placeholder={formatMessage({ id: edit ? 'identity.secret.keep' : 'placeholder.oauth.client_secret' })} />
              : <Input disabled={edit && !isCustom} placeholder={formatMessage({ id: 'placeholder.oauth.client_secret' })} />)}
            <div className={styles.conformDesc}>{formatMessage({ id: identity ? 'identity.secret.help' : 'enterpriseSetting.basicsSetting.serve.form.label.client_secret.desc' })}</div>
          </Form.Item>
          <Form.Item
            className={styles.clearConform}
            {...formItemLayout}
            label={formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.redirect_domain' })}
          >
            {getFieldDecorator('redirect_domain', {
              initialValue: oauthInfo
                ? callbackDomain(oauthInfo.redirect_uri)
                : `${window.location.protocol}//${window.location.host}`,
              validateFirst: true,
              rules: [
                { required: true, message: formatMessage({ id: 'placeholder.oauth.redirect_domain' }) },
                ...(identity ? [httpsOriginRule] : []),
                {
                  max: 255,
                  message: formatMessage({ id: 'placeholder.max255' })
                }
              ]
            })(
              <Input
                placeholder={formatMessage({ id: 'placeholder.oauth.redirect_domains' })}
                addonAfter={callbackPath(oauthType)}
                disabled={type == 'private'}
              />
            )}

            <div className={styles.conformDesc}>
              {formatMessage({ id: identity ? 'identity.callback.help' : 'enterpriseSetting.basicsSetting.serve.form.label.redirect_domain.desc' })}
            </div>
          </Form.Item>
          {type !== 'private' && (oauthType === 'gitlab' || isCustom || identity) && (
            <Form.Item
              className={styles.clearConform}
              {...formItemLayout}
              label={formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.auto_create_user' })}
            >
              {getFieldDecorator('auto_create_user', {
                initialValue: !!(oauthInfo && oauthInfo.auto_create_user),
                valuePropName: 'checked'
              })(
                <Switch
                  checkedChildren={formatMessage({ id: 'button.switch.open' })}
                  unCheckedChildren={formatMessage({ id: 'button.switch.close' })}
                />
              )}
              <div className={styles.conformDesc}>
                {formatMessage({
                  id: identity
                    ? (oauthType === 'feishu' ? 'identity.feishu.provision.help' : 'identity.auth0.provision.help')
                    : isCustom
                      ? 'identity.custom.provision.help'
                      : 'enterpriseSetting.basicsSetting.serve.form.label.auto_create_user.desc'
                })}
              </div>
            </Form.Item>
          )}
          {type !== 'private' && (
            <Form.Item
              className={styles.clearConform}
              {...formItemLayout}
              label={formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.is_auto_login' })}
            >
              {getFieldDecorator('is_auto_login', {
                initialValue: oauthInfo ? oauthInfo.is_auto_login : false,
                rules: [{ required: true, message: formatMessage({ id: 'placeholder.oauth.is_auto_login' }) }]
              })(
                <Switch
                  checkedChildren={formatMessage({ id: 'button.switch.open' })}
                  unCheckedChildren={formatMessage({ id: 'button.switch.close' })}
                  defaultChecked={oauthInfo ? oauthInfo.is_auto_login : false}
                />
              )}
              <div className={styles.conformDesc}>
                {formatMessage({ id: 'enterpriseSetting.basicsSetting.serve.form.label.is_auto_login.desc' })}
              </div>
            </Form.Item>
          )}
        </Form>
      </Modal>
    );
  }
}
const creatOauth = Form.create()(CreateOAuthForm);
export default creatOauth;
