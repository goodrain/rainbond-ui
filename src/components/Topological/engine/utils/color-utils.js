import { hsl } from 'd3-color';
import { scaleLinear, scaleOrdinal, schemeCategory10 } from 'd3-scale';

const PSEUDO_COLOR = '#b1b1cb';
const hueRange = [20, 330];
const hueScale = scaleLinear().range(hueRange);
const networkColorScale = scaleOrdinal(schemeCategory10);
const lightnessScale = scaleLinear().domain(hueRange).range([0.5, 0.7]);
const startLetterRange = 'A'.charCodeAt(0);
const endLetterRange = 'Z'.charCodeAt(0);
const letterRange = endLetterRange - startLetterRange;

export function text2degree(text = '') {
  const input = String(text).substr(0, 2).toUpperCase();
  let num = 0;
  for (let i = 0; i < input.length; i += 1) {
    const charCode = Math.max(Math.min(input.charCodeAt(i), endLetterRange), startLetterRange);
    num += Math.pow(letterRange, input.length - i - 1) * (charCode - startLetterRange);
  }
  hueScale.domain([0, Math.pow(letterRange, input.length)]);
  return hueScale(num);
}

export function colors(text, secondText) {
  let hue = text2degree(text);
  if (hue > 70 && hue < 150) {
    hue += 80;
  }
  const saturation = 0.6;
  let lightness = 0.5;
  if (secondText) {
    lightness = lightnessScale(text2degree(secondText));
  }
  return hsl(hue, saturation, lightness);
}

export function getNeutralColor() {
  return PSEUDO_COLOR;
}

export function getNodeColor(text = '', secondText = '', isPseudo = false) {
  if (isPseudo) {
    return PSEUDO_COLOR;
  }
  return colors(text, secondText).toString();
}

export function getNodeColorDark(text = '', secondText = '', isPseudo = false) {
  if (isPseudo) {
    return PSEUDO_COLOR;
  }
  let color = hsl(colors(text, secondText));
  if (color.h > 20 && color.h < 120) {
    color = color.darker(2);
  } else if (color.l > 0.7) {
    color = color.darker(1.5);
  } else {
    color = color.darker(1);
  }
  return color.toString();
}

export function getNetworkColor(text) {
  return networkColorScale(text);
}

export function brightenColor(c) {
  let color = hsl(c);
  if (color.l > 0.5) {
    color = color.brighter(0.5);
  } else {
    color = color.brighter(0.8);
  }
  return color.toString();
}

const statusColorMap = {
  running: 'rgb(0,215,119)',
  closed: 'rgb(0,0,33)',
  helm: 'rgb(0,215,119)',
  third_party: 'rgb(91,178,250)',
  undeploy: 'rgb(112,128,144)',
  creating: 'rgb(119,136,153)',
  waiting: 'rgb(246,157,74)',
  waitting: 'rgb(246,157,74)',
  starting: 'rgb(246,157,74)',
  startting: 'rgb(246,157,74)',
  checking: 'rgb(246,157,74)',
  stoping: 'rgb(32,18,74)',
  stopping: 'rgb(32,18,74)',
  upgrade: 'rgb(0,255,74)',
  unusual: 'rgb(205,2,0)',
  expired: 'rgb(205,2,0)',
  Expired: 'rgb(205,2,0)',
  internet: 'rgb(91,178,250)',
  'The Internet': 'rgb(91,178,250)',
  Unknow: 'rgb(205,2,0)',
  unknow: 'rgb(205,2,0)',
  abnormal: 'rgb(205,2,0)',
  some_abnormal: 'rgb(205,2,0)',
  building: 'rgb(0,119,16)',
  build_failure: 'rgb(205,2,0)',
  RUNNING: 'rgb(0,215,119)',
  STARTING: 'rgb(246,157,74)',
  CLOSED: 'rgb(0,0,33)',
  STOPPING: 'rgb(32,18,74)',
  ABNORMAL: 'rgb(205,2,0)',
  PARTIAL_ABNORMAL: 'rgb(205,2,0)',
  'not-configured': 'rgb(112,128,144)',
  unknown: 'rgb(205,2,0)',
  deployed: 'rgb(0,215,119)',
  succeeded: 'rgb(0,215,119)',
  operator: 'rgb(181,182,160)'
};

export function getStatusColor(status) {
  return statusColorMap[status] || statusColorMap.internet;
}
