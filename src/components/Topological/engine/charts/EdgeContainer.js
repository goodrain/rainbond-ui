import React from 'react';
import { Motion, spring } from 'react-motion';
import { Map as makeMap } from 'immutable';
import { line, curveBasis } from 'd3-shape';
import { each, omit, times, constant } from 'lodash';
import { NODES_SPRING_ANIMATION_CONFIG, EDGE_WAYPOINTS_CAP } from '../constants';
import Edge from './Edge';

const spline = line()
  .curve(curveBasis)
  .x(d => d.x)
  .y(d => d.y);

const transformedEdge = (props, path, target) => (
  <Edge {...props} target={target} points={path} path={spline(path)} />
);

const waypointsMapToArray = waypointsMap => {
  const waypointsArray = times(EDGE_WAYPOINTS_CAP, () => ({}));
  each(waypointsMap, (value, key) => {
    const [axis, index] = [key[0], key.slice(1)];
    waypointsArray[index][axis] = value;
  });
  return waypointsArray;
};

const waypointsArrayToMap = waypointsArray => {
  let waypointsMap = makeMap();
  waypointsArray.forEach((point, index) => {
    waypointsMap = waypointsMap.set(`x${index}`, spring(point.x, NODES_SPRING_ANIMATION_CONFIG));
    waypointsMap = waypointsMap.set(`y${index}`, spring(point.y, NODES_SPRING_ANIMATION_CONFIG));
  });
  return waypointsMap;
};

function normalizeWaypoints(waypoints) {
  let list = waypoints && typeof waypoints.toJS === 'function' ? waypoints.toJS() : (waypoints || []);
  if (!list.length) return [];
  const missing = EDGE_WAYPOINTS_CAP - list.length;
  if (missing > 0) {
    list = times(missing, constant(list[0])).concat(list);
  }
  return list;
}

export default class EdgeContainer extends React.PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      waypointsMap: props.isAnimated
        ? waypointsArrayToMap(normalizeWaypoints(props.waypoints))
        : makeMap()
    };
  }

  componentDidUpdate(prevProps) {
    if (this.props.isAnimated && prevProps.waypoints !== this.props.waypoints) {
      this.setState({
        waypointsMap: waypointsArrayToMap(normalizeWaypoints(this.props.waypoints))
      });
    }
  }

  render() {
    const { isAnimated, waypoints, target } = this.props;
    const forwardedProps = omit(this.props, 'isAnimated', 'waypoints');
    if (!isAnimated) {
      const rawPoints = waypoints && typeof waypoints.toJS === 'function' ? waypoints.toJS() : (waypoints || []);
      return transformedEdge(forwardedProps, rawPoints, target);
    }

    return (
      <Motion style={this.state.waypointsMap.toJS()}>
        {interpolated => transformedEdge(forwardedProps, waypointsMapToArray(interpolated), target)}
      </Motion>
    );
  }
}
