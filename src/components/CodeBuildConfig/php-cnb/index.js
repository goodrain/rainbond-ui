import React, { PureComponent } from 'react';
import { Alert, Form, Icon, Input, Radio, Switch, Tooltip } from 'antd';
import { formatMessage } from '@/utils/intl';
import { getCnbSelectableVersions, createCnbArchitectureValidator, createCnbPolicyVersionValidator, getCnbArchitectureState, resolveCnbPolicyVersion } from '../cnbVersionPolicy';
import CnbVersionSelector from '../CnbVersionSelector';
import buildEnvHelpers from '../buildEnvHelpers';

const { isBuildEnvTruthy } = buildEnvHelpers;

const RadioGroup = Radio.Group;

const renderLabelWithTip = (label, tip) => (
  <span>
    {label}
    <Tooltip title={tip}>
      <Icon type="question-circle-o" style={{ marginLeft: 8, color: '#8d9bad' }} />
    </Tooltip>
  </span>
);

const firstNonEmptyEnv = (envs = {}, keys = []) => {
  for (let i = 0; i < keys.length; i += 1) {
    const value = envs[keys[i]];
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
    if (value) {
      return value;
    }
  }
  return '';
};

const getPHPVersions = (policy = {}) => getCnbSelectableVersions(policy?.php?.php || {});

const getPHPDefaultVersion = (policy = {}, currentValue = '') => {
  const versions = getPHPVersions(policy);
  return resolveCnbPolicyVersion(
    'php',
    versions,
    currentValue,
    policy?.php?.php?.default_version || '',
    policy?.php?.php || {}
  );
};

class PHPCNBConfig extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      startMode: this.getStartMode(props.envs)
    };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.envs !== this.props.envs) {
      const nextStartMode = this.getStartMode(this.props.envs);
      if (nextStartMode !== this.state.startMode) {
        this.setState({ startMode: nextStartMode });
      }
    }
  }

  getStartMode = envs => {
    const procfile = firstNonEmptyEnv(envs, ['BUILD_PROCFILE']);
    return procfile ? 'custom' : 'default';
  };

  handleStartModeChange = e => {
    const mode = e.target.value;
    const { setFieldsValue } = this.props.form;
    this.setState({ startMode: mode });
    if (mode === 'default') {
      setFieldsValue({ BUILD_PROCFILE: '' });
    }
  };

  render() {
    const formItemLayout = {
      labelCol: { xs: { span: 24 }, sm: { span: 4 } },
      wrapperCol: { xs: { span: 24 }, sm: { span: 20 } }
    };
    const { envs = {}, form, cnbVersionPolicy } = this.props;
    const { getFieldDecorator } = form;
    const versions = getPHPVersions(cnbVersionPolicy);
    const runtimePolicy = cnbVersionPolicy?.php?.php || {};
    const architectureState = getCnbArchitectureState(runtimePolicy, this.props.architecture);
    const architectureMessage = formatMessage({ id: 'componentOverview.body.CNBVersion.unsupported_architecture' }, {
      architecture: architectureState.targetArchitecture || formatMessage({ id: 'componentOverview.body.CNBVersion.unknown_architecture' }),
      supported: architectureState.supportedArchitectures.join(', ') || formatMessage({ id: 'componentOverview.body.CNBVersion.no_supported_architectures' })
    });
    const { startMode } = this.state;

    return (
      <div>
        {architectureState.unsupported && <Alert type="error" showIcon message={architectureMessage} />}
        <Form.Item
          {...formItemLayout}
          label={renderLabelWithTip(
            formatMessage({ id: 'componentOverview.body.GoConfig.Disable' }),
            formatMessage({ id: 'componentOverview.body.GoConfig.remove' })
          )}
        >
          {getFieldDecorator('BUILD_NO_CACHE', {
            valuePropName: 'checked',
            initialValue: isBuildEnvTruthy(envs.BUILD_NO_CACHE)
          })(<Switch />)}
        </Form.Item>

        <Form.Item
          {...formItemLayout}
          label={renderLabelWithTip(
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.version' }),
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.version_tip' })
          )}
        >
          {getFieldDecorator('BP_PHP_VERSION', {
            rules: [
              { validator: createCnbArchitectureValidator(runtimePolicy, this.props.architecture, architectureMessage) },
              { validator: createCnbPolicyVersionValidator('php', versions, formatMessage({ id: 'componentOverview.body.CNBVersion.select_supported' })) }
            ],
            initialValue: getPHPDefaultVersion(
              cnbVersionPolicy,
              firstNonEmptyEnv(envs, ['BP_PHP_VERSION', 'BUILD_RUNTIMES', 'RUNTIMES'])
            )
          })(
            <CnbVersionSelector
              form={this.props.form}
              versionSource={envs?.CNB_RUNTIME_VERSION_SOURCE || envs?.BUILD_NODE_VERSION_SOURCE || envs?.BUILD_RUNTIMES_SOURCE || envs?.runtime_info?.version_source || ''}
              policyKey="php"
              runtimePolicy={cnbVersionPolicy?.php?.php || {}}
              versions={versions}
              savedVersion={firstNonEmptyEnv(envs, ['BP_PHP_VERSION', 'BUILD_RUNTIMES', 'RUNTIMES'])}
              defaultVersion={cnbVersionPolicy?.php?.php?.default_version || ''}
              disabled={architectureState.unsupported}
            />
          )}
        </Form.Item>

        <Form.Item
          {...formItemLayout}
          label={renderLabelWithTip(
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.composer_install_options' }),
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.composer_install_options_tip' })
          )}
        >
          {getFieldDecorator('BP_COMPOSER_INSTALL_OPTIONS', {
            initialValue: firstNonEmptyEnv(envs, ['BP_COMPOSER_INSTALL_OPTIONS', 'BUILD_COMPOSER_INSTALL_OPTIONS'])
          })(<Input placeholder="--no-dev --optimize-autoloader" />)}
        </Form.Item>

        <Form.Item
          {...formItemLayout}
          label={renderLabelWithTip(
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.web_dir' }),
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.web_dir_tip' })
          )}
        >
          {getFieldDecorator('BP_PHP_WEB_DIR', {
            initialValue: firstNonEmptyEnv(envs, ['BP_PHP_WEB_DIR', 'BUILD_PHP_WEB_DIR'])
          })(<Input placeholder="public" />)}
        </Form.Item>

        <Form.Item
          {...formItemLayout}
          label={renderLabelWithTip(
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.start_mode' }),
            formatMessage({ id: 'componentOverview.body.PHPCNBConfig.start_mode_tip' })
          )}
        >
          {getFieldDecorator('PHP_START_MODE', {
            initialValue: startMode
          })(
            <RadioGroup onChange={this.handleStartModeChange}>
              <Radio value="default">{formatMessage({ id: 'componentOverview.body.PHPCNBConfig.start_mode_default' })}</Radio>
              <Radio value="custom">{formatMessage({ id: 'componentOverview.body.PHPCNBConfig.start_mode_custom' })}</Radio>
            </RadioGroup>
          )}
        </Form.Item>

        {startMode === 'custom' && (
          <Form.Item
            {...formItemLayout}
            label={renderLabelWithTip(
              formatMessage({ id: 'componentOverview.body.PHPCNBConfig.start_command' }),
              formatMessage({ id: 'componentOverview.body.PHPCNBConfig.start_command_tip' })
            )}
          >
            {getFieldDecorator('BUILD_PROCFILE', {
              initialValue: envs.BUILD_PROCFILE || ''
            })(<Input placeholder={formatMessage({ id: 'componentOverview.body.PHPCNBConfig.start_command_placeholder' })} />)}
          </Form.Item>
        )}
      </div>
    );
  }
}

export default PHPCNBConfig;
