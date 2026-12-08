const assert = require('assert/strict');
const path = require('path');
const { buildSync } = require('esbuild');
const { renderToStaticMarkup } = require('react-dom/server');

// Render the same JSX adapter used by team, enterprise and application menus.
const build = buildSync({
  entryPoints: [path.join(__dirname, 'getMenuSvg.js')],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  loader: { '.js': 'jsx' },
  external: ['react']
});
const compiled = { exports: {} };
new Function('module', 'exports', 'require', build.outputFiles[0].text)(compiled, compiled.exports, require);
const { getSvg } = compiled.exports.default;

const agent = renderToStaticMarkup(getSvg('aiEngine', 16));
assert.match(agent, /data-rbd-icon="agent"/);
assert.match(agent, /width="16" height="16"/);
assert.match(agent, /stroke="currentColor"/);
assert.match(agent, /stroke-width="1.75"/);
assert.match(agent, /vector-effect="non-scaling-stroke"/);
assert.doesNotMatch(agent, /fill="(?!none")/);
assert.equal(getSvg('custom-plugin-icon'), 'custom-plugin-icon');
console.log('Navigation icons preserve menu keys, sizing and stroke inheritance');
