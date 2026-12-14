import React from 'react';
import {
  DETAILS_PANEL_MARGINS as MARGINS,
  DETAILS_PANEL_OFFSET as OFFSET,
  DETAILS_PANEL_WIDTH as WIDTH
} from '../constants';
import { TopologyRuntimeContext } from '../context';
import NodeDetails from './NodeDetails';

export default class DetailsCard extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props) {
    super(props);
    this.state = { mounted: false };
  }

  componentDidMount() {
    const runtime = this.context;
    const schedule = runtime ? runtime.setTimeout : window.setTimeout.bind(window);
    schedule(() => {
      this.setState({ mounted: true });
    }, 0);
  }

  render() {
    const runtime = this.context;
    const viewport = runtime
      ? runtime.getViewportSize()
      : { width: window.innerWidth, height: window.innerHeight };
    const panelHeight = Math.max(200, viewport.height - MARGINS.bottom - MARGINS.top);
    const { origin, index, cardCount } = this.props;

    let transform;
    if (origin && !this.state.mounted && runtime) {
      const containerPoint = runtime.getPointFromClient(origin.left, origin.top);
      const scaleY = origin.height / panelHeight / 2;
      const scaleX = origin.width / WIDTH / 2;
      const centerX = viewport.width - MARGINS.right - (WIDTH / 2);
      const centerY = (panelHeight / 2) + MARGINS.top;
      const dx = (containerPoint.x + (origin.width / 2)) - centerX;
      const dy = (containerPoint.y + (origin.height / 2)) - centerY;
      transform = `translate(${dx}px, ${dy}px) scale(${scaleX},${scaleY})`;
    } else {
      const shiftX = -1 * index * OFFSET;
      const position = cardCount - index - 1;
      const scaleY = position === 0 ? 1 : (panelHeight - (2 * OFFSET * position)) / panelHeight;
      transform = scaleY !== 1
        ? `translateX(${shiftX}px) scaleY(${scaleY})`
        : `translateX(${shiftX}px)`;
    }

    return (
      <div className="details-wrapper" style={{ transform, width: WIDTH }}>
        <NodeDetails
          key={this.props.id}
          nodeId={this.props.id}
          mounted={this.state.mounted}
          {...this.props}
        />
      </div>
    );
  }
}
