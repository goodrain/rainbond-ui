import React, { PureComponent } from 'react';
import ModernIcon from '../ModernIcon';
import styles from './index.less';

const tones = {
  running: 'running', succeeded: 'success',
  building: 'progress', starting: 'progress', upgrading: 'progress',
  restoring: 'progress', checking: 'progress', stoping: 'progress',
  error: 'error', abnormal: 'error', unusual: 'error', failed: 'error',
  owed: 'error', expired: 'error', unknow: 'error',
  closed: 'neutral', undeploy: 'neutral', warning: 'warning'
};

const icons = {
  running: 'check', success: 'check', progress: 'refresh',
  error: 'warning', neutral: 'close', warning: 'warning'
};

export default class ModernStatusPill extends PureComponent {
  render() {
    const { status, children } = this.props;
    const tone = tones[String(status).toLowerCase()] || 'neutral';
    return (
      <span className={`${styles.pill} ${styles[tone]}`}>
        <span className={styles.indicator} aria-hidden="true">
          <ModernIcon name={icons[tone]} size={12} />
        </span>
        {children}
      </span>
    );
  }
}
