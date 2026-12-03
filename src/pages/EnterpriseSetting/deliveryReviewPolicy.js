import React, { PureComponent } from 'react';
import { connect } from 'dva';
import { Alert, Button, Card, Col, Row, Spin, Switch } from 'antd';
import { w } from '../../components/DeliveryWorkflow';
import styles from './index.less';

@connect()
export default class DeliveryReviewPolicy extends PureComponent {
  state = { enabled: undefined, loading: true, saving: false, failed: false };
  alive = false;
  ticket = 0;
  componentDidMount() { this.alive = true;this.load(); }
  componentWillUnmount() { this.alive = false;this.ticket += 1; }
  load = () => {
    const ticket = ++this.ticket;
    this.setState({ loading: true, failed: false });
    this.props.dispatch({ type: 'deliveryCenter/load', payload: { kind: 'reviewPolicy', enterpriseId: this.props.enterpriseId },
      callback: bean => {
        if (this.alive && ticket === this.ticket) this.setState({ enabled: bean.local_market_review_enabled,
          loading: false, failed: typeof bean.local_market_review_enabled !== 'boolean' });
      }, onError: () => { if (this.alive && ticket === this.ticket) this.setState({ loading: false, failed: true }); }
    });
  };
  save = enabled => {
    if (this.state.saving || this.state.loading || this.state.failed) return;
    const ticket = ++this.ticket;
    this.setState({ saving: true, failed: false });
    this.props.dispatch({ type: 'deliveryCenter/saveReviewPolicy', payload: { enterpriseId: this.props.enterpriseId, enabled },
      callback: bean => { if (this.alive && ticket === this.ticket) this.setState({ enabled: bean.local_market_review_enabled, saving: false }); },
      onError: () => { if (this.alive && ticket === this.ticket) this.setState({ saving: false, failed: true }); }
    });
  };
  render() {
    const { enabled, loading, saving, failed } = this.state;
    return <Card bordered={false} className={styles.infrastructureCard}>
      <Row type="flex" align="middle" gutter={16}>
        <Col span={5}><strong>{w('reviewPolicyTitle')}</strong></Col>
        <Col span={16}><p>{w('reviewPolicyHelp')}</p><p>{w('reviewPolicyPendingHelp')}</p></Col>
        <Col span={3}>{loading ? <Spin size="small" /> : <Switch aria-label={w('reviewPolicyTitle')}
          checked={enabled === true} disabled={failed || typeof enabled !== 'boolean'} loading={saving} onChange={this.save} />}</Col>
      </Row>
      {failed && <Alert type="error" showIcon message={w('reviewPolicyUnavailable')}
        description={<Button type="link" onClick={this.load}>{w('retry')}</Button>} />}
    </Card>;
  }
}
