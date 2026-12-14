import React from 'react';
import { ESC_KEY_CODE } from '../constants';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { bootTopology, hitEsc, shutdown } from '../store/actions';
import NodesChart from '../charts/NodesChart';
import Details from './Details';

class TopologyApp extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props) {
    super(props);
    this.handleKeyUp = this.handleKeyUp.bind(this);
  }

  componentDidMount() {
    this.props.bootTopology();
  }

  componentWillUnmount() {
    this.props.shutdown();
  }

  handleKeyUp(ev) {
    if (ev.keyCode === ESC_KEY_CODE) {
      this.props.hitEsc();
    }
  }

  render() {
    const { showingDetails, monitorData } = this.props;
    const runtime = this.context;
    const isApplication = !runtime || runtime.mode === 'application';
    const mData = monitorData ? monitorData.data || {} : {};

    return (
      <div className="scope-app" onKeyUp={this.handleKeyUp}>
        {showingDetails && <Details />}
        <div className="nodes-wrapper">
          <NodesChart />
        </div>
        {monitorData && (
          <span
            className="topology-monitor-tooltip"
            style={{
              borderRadius: '6px',
              border: '1px solid #dedece',
              padding: '10px 20px',
              position: 'absolute',
              left: monitorData.left,
              top: Math.max(8, monitorData.top - 60),
              zIndex: 9999,
              background: isApplication ? 'black' : '#fff',
              color: isApplication ? '#fff' : '#3c3c5a',
              pointerEvents: 'none'
            }}
          >
            吞吐率 - 点密度表示: {mData.throughput_rate || '-'} dps <br />
            响应时间 - 点速度表示: {mData.response_time || '-'} ms
          </span>
        )}
      </div>
    );
  }
}

export default connectTopology(
  state => ({
    showingDetails: state.get('nodeDetails').size > 0,
    monitorData: state.get('monitorData')
  }),
  {
    bootTopology,
    hitEsc,
    shutdown
  }
)(TopologyApp);
