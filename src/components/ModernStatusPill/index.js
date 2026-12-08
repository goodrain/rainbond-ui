import React, { PureComponent } from 'react';
import styles from './index.less';

const tones = {
  running: 'running', succeeded: 'success',
  building: 'progress', starting: 'progress', upgrading: 'progress',
  restoring: 'progress', checking: 'progress', stoping: 'progress',
  error: 'error', abnormal: 'error', unusual: 'error', failed: 'error',
  owed: 'error', expired: 'error', unknow: 'error',
  closed: 'neutral', undeploy: 'neutral', warning: 'warning'
};

export default class ModernStatusPill extends PureComponent {
  render() {
    const { status, children } = this.props;
    const tone = tones[String(status).toLowerCase()] || 'neutral';
    return (
      <span className={`${styles.pill} ${styles[tone]}`}>
        <span className={styles.dot} aria-hidden="true" />
        {children}
      </span>
    );
  }
}
