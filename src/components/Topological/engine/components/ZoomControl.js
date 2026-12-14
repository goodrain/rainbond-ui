import React from 'react';
import Slider from 'topology-rc-slider';
import { scaleLog } from 'd3-scale';

const SLIDER_STEP = 0.001;
const CLICK_STEP = 0.05;

const getSliderScale = ({ minScale, maxScale }) =>
  scaleLog()
    .domain([minScale, maxScale])
    .range([0, 1])
    .clamp(true);

export default class ZoomControl extends React.Component {
  constructor(props) {
    super(props);
    this.handleChange = this.handleChange.bind(this);
    this.handleZoomOut = this.handleZoomOut.bind(this);
    this.handleZoomIn = this.handleZoomIn.bind(this);
  }

  getSliderValue() {
    const toSliderValue = getSliderScale(this.props);
    return toSliderValue(this.props.scale);
  }

  toZoomScale(sliderValue) {
    const toSliderValue = getSliderScale(this.props);
    return toSliderValue.invert(sliderValue);
  }

  handleChange(sliderValue) {
    this.props.zoomAction(this.toZoomScale(sliderValue));
  }

  handleZoomOut() {
    this.props.zoomAction(this.toZoomScale(this.getSliderValue() - CLICK_STEP));
  }

  handleZoomIn() {
    this.props.zoomAction(this.toZoomScale(this.getSliderValue() + CLICK_STEP));
  }

  render() {
    const value = this.getSliderValue();
    return (
      <div className="zoom-control">
        <a className="zoom-in" onClick={this.handleZoomIn}>
          <span className="fa fa-plus" />
        </a>
        <Slider value={value} max={1} step={SLIDER_STEP} vertical onChange={this.handleChange} />
        <a className="zoom-out" onClick={this.handleZoomOut}>
          <span className="fa fa-minus" />
        </a>
      </div>
    );
  }
}
