import React from 'react';
import { debounce, pick } from 'lodash';
import { fromJS } from 'immutable';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom, zoomIdentity, zoomTransform } from 'd3-zoom';

import { ZOOM_CACHE_DEBOUNCE_INTERVAL } from '../constants';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { cacheZoomState } from '../store/actions';
import {
  activeTopologyZoomCacheKeyPathSelector,
  canvasMarginsSelector,
  canvasWidthSelector,
  canvasHeightSelector
} from '../store/selectors';
import { transformToString } from '../utils/topology-utils';
import ZoomControl from '../components/ZoomControl';

class ZoomableCanvas extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props, context) {
    super(props, context);
    this.state = {
      minTranslateX: 0,
      maxTranslateX: 0,
      minTranslateY: 0,
      maxTranslateY: 0,
      translateX: 0,
      translateY: 0,
      minScale: 1,
      maxScale: 1,
      scaleX: 1,
      scaleY: 1
    };
    this.svgElement = null;
    this.debouncedCacheZoom = debounce(this.cacheZoom.bind(this), ZOOM_CACHE_DEBOUNCE_INTERVAL);
    this.handleZoomControlAction = this.handleZoomControlAction.bind(this);
    this.canChangeZoom = this.canChangeZoom.bind(this);
    this.zoomed = this.zoomed.bind(this);
    this.saveSvgRef = this.saveSvgRef.bind(this);
  }

  componentDidMount() {
    this.zoomRestored = false;
    this.zoom = zoom().on('zoom', this.zoomed);
    this.svg = this.svgElement ? select(this.svgElement) : null;
    this.setZoomTriggers(!this.props.disabled);
    this.updateZoomLimits(this.props);
    this.restoreZoomState(this.props);
  }

  componentDidUpdate(prevProps) {
    const layoutChanged = prevProps.layoutId !== this.props.layoutId;
    const disabledChanged = prevProps.disabled !== this.props.disabled;
    const limitsChanged = prevProps.layoutZoomLimits !== this.props.layoutZoomLimits;
    const zoomStateChanged = prevProps.layoutZoomState !== this.props.layoutZoomState;

    if (layoutChanged || this.props.forceRelayout) {
      this.debouncedCacheZoom.cancel();
      this.zoomRestored = false;
    }

    if (disabledChanged) {
      this.setZoomTriggers(!this.props.disabled);
    }

    if (limitsChanged || prevProps.width !== this.props.width || prevProps.height !== this.props.height) {
      this.updateZoomLimits(this.props);
    }

    if (!this.zoomRestored && (zoomStateChanged || limitsChanged || !this.props.layoutZoomState.isEmpty())) {
      this.restoreZoomState(this.props);
    }
  }

  componentWillUnmount() {
    this.setZoomTriggers(false);
    this.debouncedCacheZoom.cancel();
    if (this.context) {
      this.context.setSvg(null);
    }
  }

  saveSvgRef(el) {
    this.svgElement = el;
    if (this.context) {
      this.context.setSvg(el);
    }
    if (this.props.onSvgRef) {
      this.props.onSvgRef(el);
    }
  }

  handleZoomControlAction(scale) {
    if (!this.svg) return;
    this.svg.call(this.zoom.scaleTo, scale);
    this.setState(this.cachableState({ scaleX: scale, scaleY: scale }));
    this.debouncedCacheZoom();
  }

  setZoomTriggers(zoomingEnabled) {
    if (!this.svg) return;
    const runtime = this.context;
    const zoomDisabled = Boolean(
      runtime &&
      runtime.bridge &&
      runtime.bridge.weavescope &&
      runtime.bridge.weavescope.zoomDisabled
    );
    if (zoomDisabled) {
      this.svg.on('.zoom', null);
      return;
    }

    if (zoomingEnabled) {
      this.svg.call(this.zoom).on('dblclick.zoom', null);
    } else {
      this.svg.on('.zoom', null);
    }
  }

  cachableState(state = this.state) {
    const cachableFields = []
      .concat(this.props.fixHorizontal ? [] : ['scaleX', 'translateX'])
      .concat(this.props.fixVertical ? [] : ['scaleY', 'translateY']);
    return pick(state, cachableFields);
  }

  cacheZoom() {
    this.props.cacheZoomState(fromJS(this.cachableState()));
  }

  updateZoomLimits(props) {
    if (!this.zoom) return;
    const zoomLimits = props.layoutZoomLimits.toJS();
    if (zoomLimits.minScale && zoomLimits.maxScale) {
      this.zoom = this.zoom.scaleExtent([zoomLimits.minScale, zoomLimits.maxScale]);
    }
    if (props.bounded) {
      this.zoom = this.zoom
        .translateExtent([
          [zoomLimits.minTranslateX, zoomLimits.minTranslateY],
          [zoomLimits.maxTranslateX, zoomLimits.maxTranslateY]
        ])
        .extent([
          [props.canvasMargins.left, props.canvasMargins.top],
          [props.canvasMargins.left + props.width, props.canvasMargins.top + props.height]
        ]);
    }
    if (Object.keys(zoomLimits).length > 0) {
      this.setState(zoomLimits);
    }
  }

  restoreZoomState(props) {
    if (!this.svg || props.layoutZoomState.isEmpty()) return;
    const zoomState = props.layoutZoomState.toJS();
    this.svg.call(
      this.zoom.transform,
      zoomIdentity
        .translate(zoomState.translateX, zoomState.translateY)
        .scale(zoomState.scaleX, zoomState.scaleY)
    );
    this.setState(zoomState);
    this.zoomRestored = true;
  }

  canChangeZoom() {
    const { disabled, layoutZoomLimits } = this.props;
    return !disabled && !layoutZoomLimits.isEmpty();
  }

  zoomed() {
    if (this.canChangeZoom() && this.svgElement) {
      const transform = zoomTransform(this.svgElement);
      const updatedState = this.cachableState({
        scaleX: transform.k,
        scaleY: transform.k,
        translateX: transform.x,
        translateY: transform.y
      });
      this.setState(updatedState);
      this.debouncedCacheZoom();
    }
  }

  render() {
    const { children, onClick, onContextMenu, zoomContentRef } = this.props;
    const transform = transformToString(this.state);

    return (
      <div className="zoomable-canvas" style={{ width: '100%', height: '100%', position: 'relative' }}>
        <svg
          ref={this.saveSvgRef}
          className="topology-svg-canvas"
          width="100%"
          height="100%"
          onClick={onClick}
          onContextMenu={onContextMenu}
        >
          <g className="zoom-content" ref={zoomContentRef} transform={transform}>
            {children}
          </g>
        </svg>
        {this.canChangeZoom() && (
          <ZoomControl
            zoomAction={this.handleZoomControlAction}
            minScale={this.state.minScale}
            maxScale={this.state.maxScale}
            scale={this.state.scaleX}
          />
        )}
      </div>
    );
  }
}

export default connectTopology(
  (state, props) => ({
    width: canvasWidthSelector(state),
    height: canvasHeightSelector(state),
    canvasMargins: canvasMarginsSelector(state),
    layoutZoomState: props.zoomStateSelector(state),
    layoutZoomLimits: props.zoomLimitsSelector(state),
    layoutId: JSON.stringify(activeTopologyZoomCacheKeyPathSelector(state)),
    forceRelayout: state.get('forceRelayout')
  }),
  { cacheZoomState }
)(ZoomableCanvas);
