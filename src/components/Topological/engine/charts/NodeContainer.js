import React from 'react';
import { omit } from 'lodash';
import { Motion, spring } from 'react-motion';
import { NODES_SPRING_ANIMATION_CONFIG } from '../constants';
import { TopologyRuntimeContext } from '../context';
import Node from './Node';

const transformedNode = (otherProps, { x, y, k, opacity }) => (
  <g transform={`translate(${x},${y}) scale(${k})`} style={{ opacity }}>
    <Node {...otherProps} />
  </g>
);

export default class NodeContainer extends React.PureComponent {
  static contextType = TopologyRuntimeContext;

  render() {
    const { dx, dy, isAnimated, scale, blurred, contrastMode, focused } = this.props;
    const runtime = this.context;
    const nodeBlurOpacity = contrastMode ? 0.6 : 0.25;
    const forwardedProps = omit(this.props, 'dx', 'dy', 'isAnimated', 'scale', 'blurred');
    const opacity = blurred ? nodeBlurOpacity : 1;
    // Match exact scale behavior: application mode scales focused node by 0.6, access mode uses full scale
    const targetScale = runtime && runtime.mode === 'application' && focused ? scale * 0.6 : scale;

    if (!isAnimated) {
      return transformedNode(forwardedProps, { x: dx, y: dy, k: targetScale, opacity });
    }

    return (
      <Motion
        style={{
          x: spring(dx, NODES_SPRING_ANIMATION_CONFIG),
          y: spring(dy, NODES_SPRING_ANIMATION_CONFIG),
          k: spring(targetScale, NODES_SPRING_ANIMATION_CONFIG),
          opacity: spring(opacity, NODES_SPRING_ANIMATION_CONFIG)
        }}
      >
        {interpolated => transformedNode(forwardedProps, interpolated)}
      </Motion>
    );
  }
}
