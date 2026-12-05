import React, { PureComponent } from 'react';
import { Alert, Radio } from 'antd';
import { formatMessage } from '@/utils/intl';
import { normalizeCnbPolicyVersion, resolveCnbPolicyVersion } from './cnbVersionPolicy';

class CnbVersionSelector extends PureComponent {
  componentDidMount() {
    this.syncAvailableVersion();
  }

  componentDidUpdate() {
    this.syncAvailableVersion();
  }

  syncAvailableVersion = () => {
    const { policyKey, versions, value, defaultVersion, onChange, disabled, runtimePolicy } = this.props;
    const available = resolveCnbPolicyVersion(policyKey, versions, value, defaultVersion, runtimePolicy);
    if (!disabled && available && available !== value && onChange) {
      onChange(available);
    }
  };

  render() {
    const { policyKey, versions = [], value, onChange, savedVersion, defaultVersion, disabled = false, runtimePolicy = {} } = this.props;
    const previous = normalizeCnbPolicyVersion(policyKey, savedVersion);
    const selected = resolveCnbPolicyVersion(policyKey, versions, value, defaultVersion, runtimePolicy);
    const available = Array.isArray(runtimePolicy.available_versions) ? runtimePolicy.available_versions : runtimePolicy.visible_versions || versions;
    const retired = previous && !available.includes(previous);
    const forbidden = selected && available.includes(selected) && !versions.includes(selected);
    return (
      <div>
        <Radio.Group value={selected} onChange={onChange} disabled={disabled}>
          {forbidden && <Radio value={selected} disabled>{selected} ({formatMessage({ id: 'componentOverview.body.CNBVersion.unavailable' })})</Radio>}
          {versions.map(version => <Radio key={version} value={version}>{version}</Radio>)}
        </Radio.Group>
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
