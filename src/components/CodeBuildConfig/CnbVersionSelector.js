import React, { PureComponent } from 'react';
import { Alert, Radio } from 'antd';
import { formatMessage } from '@/utils/intl';
import { isCnbPolicyVersionSupported, normalizeCnbPolicyVersion } from './cnbVersionPolicy';

class CnbVersionSelector extends PureComponent {
  render() {
    const { policyKey, versions = [], value, onChange, disabled = false } = this.props;
    const selected = normalizeCnbPolicyVersion(policyKey, value);
    const unsupported = selected && !isCnbPolicyVersionSupported(policyKey, versions, selected);
    return (
      <div>
        <Radio.Group value={selected} onChange={onChange} disabled={disabled}>
          {unsupported && (
            <Radio value={selected} disabled>
              {selected} ({formatMessage({ id: 'componentOverview.body.CNBVersion.unavailable' })})
            </Radio>
          )}
          {versions.map(version => <Radio key={version} value={version}>{version}</Radio>)}
        </Radio.Group>
        {unsupported && (
          <Alert
            type="warning"
            showIcon
            message={formatMessage({ id: 'componentOverview.body.CNBVersion.retired' }, { version: selected })}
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
