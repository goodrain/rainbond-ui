import React, { PureComponent } from 'react';

// Keep all artwork on the same 24-unit grid. Non-scaling strokes retain their
// weight in both the 16px toolbar and the 18px navigation slot.
const paths = {
  overview: 'M3 4h8v9H3z M15 4h6v5h-6z M3 17h8v3H3z M15 13h6v7h-6z',
  team: 'M13 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M3 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M16 5a3 3 0 0 1 0 6 M18 14a5 5 0 0 1 3 4.6V20',
  apps: 'M3.5 3.5h6.5V10H3.5z M14 3.5h6.5V10H14z M3.5 14H10v6.5H3.5z M14 14h6.5v6.5H14z',
  component: 'M12 2.8 21 8v8l-9 5.2L3 16V8z M3 8l9 5 9-5 M12 13v8',
  cluster: 'M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4',
  gateway: 'M3 12h8 M8 9l3 3-3 3 M14 12V7a2 2 0 0 1 2-2h5 M18 2l3 3-3 3 M14 12v5a2 2 0 0 0 2 2h5 M18 16l3 3-3 3',
  plugin: 'M8 3v5 M16 3v5 M5 8h14v3a7 7 0 0 1-14 0z M12 18v3',
  market: 'M3 9l2-5h14l2 5v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z M5 13v7h14v-7 M9 20v-5h5v5',
  resources: 'M12 3 22 8l-10 5L2 8z M3 12l9 4.5 9-4.5 M3 16.5l9 4.5 9-4.5',
  logs: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5',
  terminal: 'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1z M7 9l3 3-3 3 M13 15h4',
  settings: 'M3 7h4m6 0h8 M3 17h10m6 0h2 M13 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M19 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z M15.5 15.5 21 21',
  refresh: 'M20 9a8.5 8.5 0 0 0-14.5-3L3 9 M3 4v5h5 M4 15a8.5 8.5 0 0 0 14.5 3l2.5-3 M21 20v-5h-5',
  plus: 'M12 4v16 M4 12h16',
  edit: 'M4 16 16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1z M14 6l4 4',
  trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  more: 'M5 12h.5 M11.75 12h.5 M18.5 12h.5',
  external: 'M14 3h7v7 M21 3 11 13 M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  close: 'M5 5l14 14 M19 5 5 19',
  agent: 'M10 4c.8 5.2 2.8 7.2 8 8-5.2.8-7.2 2.8-8 8-.8-5.2-2.8-7.2-8-8 5.2-.8 7.2-2.8 8-8z M19 2v5 M16.5 4.5h5',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  wallet: 'M20 8V4L5 6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16V8H5 M21 12h-5v5h5',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M9.5 9a2.6 2.6 0 1 1 4 2.2c-1.2.7-1.5 1.3-1.5 2.8 M12 17h.01',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M3 12h18 M12 3c5 5 5 13 0 18-5-5-5-13 0-18z',
  logout: 'M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5',
  chevron: 'M6 9l6 6 6-6',
  panel: 'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1z M9 4v16 M16 9l-3 3 3 3',
  check: 'M4 12l5.5 5.5L20 7',
  warning: 'M10.3 4.5a2 2 0 0 1 3.4 0l7.2 13a2 2 0 0 1-1.7 3H4.8a2 2 0 0 1-1.7-3z M12 9v4 M12 16.5h.01'
};

export default class ModernIcon extends PureComponent {
  render() {
    const { name, size = 16, color, className, style, title, ...rest } = this.props;
    if (!Object.prototype.hasOwnProperty.call(paths, name)) return null;
    return (
      <svg
        {...rest}
        data-rbd-icon={name}
        className={className}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{ verticalAlign: 'middle', flexShrink: 0, color, ...style }}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
        aria-hidden={title ? undefined : true}
        aria-label={title}
        role={title ? 'img' : undefined}
      >
        {title && <title>{title}</title>}
        <path d={paths[name]} vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
}
