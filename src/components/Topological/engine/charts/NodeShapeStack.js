import React from 'react';
import { NODE_BASE_SIZE } from '../constants';

export default function NodeShapeStack(props) {
  const verticalDistance = NODE_BASE_SIZE * (props.contrastMode ? 0.12 : 0.1);
  const verticalTranslate = t => `translate(0, ${t * verticalDistance})`;
  const Shape = props.shape;
  const stackNum = props.stackNum - 1;

  const layers = [];
  if (stackNum === 1) {
    layers.push(
      <g key="layer-1" transform={verticalTranslate(2)}>
        <Shape {...props} highlighted={false} />
      </g>
    );
    layers.push(
      <g key="layer-2" transform={verticalTranslate(0.4)}>
        <Shape {...props} highlighted={false} />
      </g>
    );
  } else if (stackNum === 2) {
    layers.push(
      <g key="layer-1" transform={verticalTranslate(2)}>
        <Shape {...props} highlighted={false} />
      </g>
    );
    layers.push(
      <g key="layer-2" transform={verticalTranslate(1)}>
        <Shape {...props} highlighted={false} />
      </g>
    );
    layers.push(
      <g key="layer-3" transform={verticalTranslate(0)}>
        <Shape {...props} highlighted={false} />
      </g>
    );
  }

  return (
    <g transform={verticalTranslate(-2.5)} className="stack">
      <g transform={`${verticalTranslate(1)} scale(1, 1.14)`}>
        <Shape className="highlight-only" {...props} />
      </g>
      {layers}
    </g>
  );
}
