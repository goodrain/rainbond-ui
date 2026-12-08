import React, { PureComponent } from 'react';
import { Alert, Input, Radio } from 'antd';
import { formatMessage } from '@/utils/intl';
import { needsCnbDefaultSelection, normalizeCnbPolicyVersion, resolveCnbPolicyVersion } from './cnbVersionPolicy';

class CnbVersionSelector extends PureComponent {
  state = { selectionSource: '' };

  componentDidMount() {
    this.syncAvailableVersion();
  }

  componentDidUpdate() {
    this.syncAvailableVersion();
  }

  syncAvailableVersion = () => {
    const { policyKey, versions, value, defaultVersion, onChange, disabled, runtimePolicy } = this.props;
    const available = resolveCnbPolicyVersion(policyKey, versions, value, defaultVersion, this.getRuntimePolicy());
    if (!disabled && available && runtimePolicy?.runtime_state === 'verified' && this.needsDefaultSelection(value) && this.getVersionSource() !== 'default') {
      this.setState({ selectionSource: 'default' });
      if (this.props.form) this.props.form.setFieldsValue({ CNB_RUNTIME_VERSION_SOURCE: 'default' });
    }
    if (!disabled && available && available !== value && onChange) {
      onChange(available);
    }
  };

  getVersionSource = () => this.state.selectionSource || this.props.form?.getFieldValue('CNB_RUNTIME_VERSION_SOURCE') || this.props.versionSource || '';

  getRuntimePolicy = () => ({ ...this.props.runtimePolicy, version_source: this.getVersionSource() });

  needsDefaultSelection = value => needsCnbDefaultSelection(
    this.props.policyKey, this.props.runtimePolicy, this.props.savedVersion, value, this.state.selectionSource === 'user'
  );

  handleChange = event => {
    this.setState({ selectionSource: 'user' });
    if (this.props.form) {
      this.props.form.setFieldsValue({ CNB_RUNTIME_VERSION_SOURCE: 'user' });
    }
    if (this.props.onChange) this.props.onChange(event);
  };

  render() {
    const { policyKey, versions = [], value, savedVersion, defaultVersion, disabled = false, runtimePolicy = {}, form } = this.props;
    const previous = normalizeCnbPolicyVersion(policyKey, savedVersion);
    const selected = resolveCnbPolicyVersion(policyKey, versions, value, defaultVersion, this.getRuntimePolicy());
    const available = Array.isArray(runtimePolicy.available_versions) ? runtimePolicy.available_versions : runtimePolicy.visible_versions || versions;
    const retired = previous && !available.includes(previous);
    const forbidden = selected && available.includes(selected) && !versions.includes(selected);
    return (
      <div>
        {form && form.getFieldDecorator('CNB_RUNTIME_VERSION_SOURCE', {
          initialValue: this.props.versionSource || '',
          rules: [{ validator: (rule, value, callback) => callback(this.needsDefaultSelection(this.props.value) && runtimePolicy.runtime_state !== 'verified'
            ? formatMessage({ id: 'componentOverview.body.CNBVersion.automatic_unknown' }) : undefined) }]
        })(<Input type="hidden" />)}
        <Radio.Group value={selected} onChange={this.handleChange} disabled={disabled}>
          {forbidden && <Radio value={selected} disabled>{selected} ({formatMessage({ id: 'componentOverview.body.CNBVersion.unavailable' })})</Radio>}
          {versions.map(version => <Radio key={version} value={version} onClick={() => {
            if (version === selected && this.state.selectionSource !== 'user') this.handleChange(version);
          }}>{version}</Radio>)}
        </Radio.Group>
        {this.needsDefaultSelection(value) && runtimePolicy.runtime_state !== 'verified' && (
          <Alert type="warning" showIcon message={formatMessage({ id: 'componentOverview.body.CNBVersion.automatic_unknown' })} />
        )}
        {forbidden && <Alert type="warning" showIcon message={formatMessage({ id: 'componentOverview.body.CNBVersion.forbidden' }, { version: selected })} />}
        {retired && !disabled && (
          <Alert
            type="warning"
            showIcon
            message={formatMessage({
              id: selected ? 'componentOverview.body.CNBVersion.fallback' : 'componentOverview.body.CNBVersion.retired'
            }, { version: previous, replacement: selected })}
          />
        )}
        {!versions.length && (
          <Alert type="warning" showIcon message={formatMessage({ id: 'componentOverview.body.CNBVersion.no_versions' })} />
        )}
      </div>
    );
  }
}

export default CnbVersionSelector;
