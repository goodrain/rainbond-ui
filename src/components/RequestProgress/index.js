import React, { PureComponent } from 'react';
import { connect } from 'dva';
import styles from './index.less';

@connect(({ global }) => ({ busy: global.apploadingnum > 0 }))
export default class RequestProgress extends PureComponent {
  render() {
    return <div aria-hidden="true" className={`${styles.bar} ${this.props.busy ? styles.busy : ''}`} />;
  }
}
