import React, { PureComponent } from 'react';
import { Alert, Radio } from 'antd';
import { formatMessage } from '@/utils/intl';
import { isCnbPolicyVersionSupported, normalizeCnbPolicyVersion, resolveCnbPolicyVersion } from './cnbVersionPolicy';

class CnbVersionSelector extends PureComponent {
  componentDidMount() {
    this.syncAvailableVersion();
  }

  componentDidUpdate() {
    this.syncAvailableVersion();
  }

  syncAvailableVersion = () => {
    const { policyKey, versions, value, defaultVersion, onChange, disabled } = this.props;
    const available = resolveCnbPolicyVersion(policyKey, versions, value, defaultVersion);
    if (!disabled && available && available !== value && onChange) {
      onChange(available);
    }
  };

  render() {
    const { policyKey, versions = [], value, onChange, savedVersion, defaultVersion, disabled = false } = this.props;
    const previous = normalizeCnbPolicyVersion(policyKey, savedVersion);
    const selected = resolveCnbPolicyVersion(policyKey, versions, value, defaultVersion);
    const retired = previous && !isCnbPolicyVersionSupported(policyKey, versions, previous);
    return (
      <div>
        <Radio.Group value={selected} onChange={onChange} disabled={disabled}>
          {versions.map(version => <Radio key={version} value={version}>{version}</Radio>)}
        </Radio.Group>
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
