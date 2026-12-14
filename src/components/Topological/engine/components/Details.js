import React from 'react';
import { connectTopology, TopologyRuntimeContext } from '../context';
import DetailsCard from './DetailsCard';

class Details extends React.Component {
  static contextType = TopologyRuntimeContext;

  render() {
    const runtime = this.context;
    // Application mode uses the host SlidePanel instead of the in-graph DetailsCard
    if (!runtime || runtime.mode !== 'access') {
      return null;
    }

    const { controlStatus, details } = this.props;
    return (
      <div className="details">
        {details.toIndexedSeq().map((obj, index) => (
          <DetailsCard
            key={obj.id}
            index={index}
            cardCount={details.size}
            nodeControlStatus={controlStatus.get(obj.id)}
            {...obj}
          />
        ))}
      </div>
    );
  }
}

export default connectTopology(state => ({
  controlStatus: state.get('controlStatus'),
  details: state.get('nodeDetails')
}))(Details);
