import React from 'react';
import { includes } from 'lodash';
import { scaleLog } from 'd3-scale';
import { format } from 'd3-format';
import { colors } from './color-utils';

const loadScale = scaleLog().domain([0.01, 100]).range([0, 1]);

function formatMetricSvg(value, metric) {
  if (value === null || value === undefined) return 'n/a';
  const fmt = metric && metric.format;
  if (fmt === 'percent') return `${format('.1f')(value)}%`;
  if (fmt === 'integer') return format(',d')(value);
  return format('.1f')(value);
}

export function getClipPathDefinition(clipId, height, radius) {
  const barHeight = 1 - (2 * height);
  return (
    <defs>
      <clipPath id={clipId} transform={`scale(${2 * radius})`}>
        <rect width={2} height={2} x={-1} y={barHeight} />
      </clipPath>
    </defs>
  );
}

export function getMetricValue(metric) {
  if (!metric) {
    return { height: 0, value: null, hasMetric: false, formattedValue: 'n/a' };
  }
  const m = typeof metric.toJS === 'function' ? metric.toJS() : metric;
  const value = m.value;
  let valuePercentage = value === 0 ? 0 : value / m.max;
  let max = m.max;
  if (includes(['load1', 'load5', 'load15'], m.id)) {
    valuePercentage = loadScale(value);
    max = null;
  }
  let displayedValue = Number(value).toFixed(1);
  if (displayedValue > 0 && (!max || displayedValue < max)) {
    const baseline = 0.1;
    displayedValue = (valuePercentage * (1 - (baseline * 2))) + baseline;
  } else if (displayedValue >= m.max && displayedValue > 0) {
    displayedValue = 1;
  }
  return {
    height: displayedValue,
    hasMetric: value !== null && value !== undefined,
    formattedValue: formatMetricSvg(value, m)
  };
}

export function getMetricColor(metric) {
  const metricId = metric && typeof metric.get === 'function' ? metric.get('id') : metric && metric.id;
  if (/mem/.test(metricId)) return 'steelBlue';
  if (/cpu/.test(metricId)) return colors('cpu');
  if (/files/.test(metricId)) return '#9467bd';
  if (/load/.test(metricId)) return colors('load');
  return 'steelBlue';
}
